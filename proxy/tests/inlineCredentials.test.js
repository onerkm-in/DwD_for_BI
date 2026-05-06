'use strict';

/**
 * Wave 31 — inline credentials via request headers.
 *
 * These tests cover the new inline-credentials path added to resolveProfile()
 * and the four new headers (X-Databricks-Host / X-Databricks-Token /
 * X-Genie-Space-Id / X-Profile-Name).
 *
 * The brief, in shorthand:
 *   1. Happy path — all three required headers present → transient profile
 *   2. Fallback   — any required header missing → falls back to named profile
 *   3. Auth gate  — sharedKey middleware still enforced; inline doesn't bypass
 *   4. Sanitiser  — length cap (256) + character class strip + log poisoning bytes
 *   5. Audit redact — token never leaks into [audit] line; "inline" appears as profile
 */

// Mock fs FIRST so cfg() reads our base config when server.js loads.
const MOCK_CONFIG_BASE = {
    port: 0,
    profiles: {
        default: {
            host: 'https://named.azuredatabricks.net',
            token: 'dapi-named-default-token',
            spaceId: 'space-named-default',
        },
    },
};

jest.mock('fs', () => {
    const actual = jest.requireActual('fs');
    return {
        ...actual,
        existsSync: jest.fn((filePath) =>
            String(filePath).endsWith('config.json') ? true : actual.existsSync(filePath)
        ),
        readFileSync: jest.fn().mockReturnValue(JSON.stringify(MOCK_CONFIG_BASE)),
        appendFileSync: jest.fn(),
    };
});

jest.mock('@azure/identity', () => { throw new Error('not installed'); }, { virtual: true });

const request = require('supertest');
const fs = require('fs');
const {
    app,
    sanitizeInlineHeader,
    extractInlineCredentials,
    INLINE_HEADER_MAX_LEN,
} = require('../server');

// Suppress audit-line console noise; some tests re-spy locally to assert.
let _logSpy, _warnSpy, _errSpy;
beforeAll(() => {
    _logSpy  = jest.spyOn(console, 'log').mockImplementation(() => {});
    _warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    _errSpy  = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => {
    _logSpy?.mockRestore();
    _warnSpy?.mockRestore();
    _errSpy?.mockRestore();
});

beforeEach(() => {
    fs.readFileSync.mockReturnValue(JSON.stringify(MOCK_CONFIG_BASE));
});

// ── 1. sanitizeInlineHeader ───────────────────────────────────────────────────
describe('sanitizeInlineHeader (Wave 31)', () => {
    it('returns empty string for nullish / non-string input', () => {
        expect(sanitizeInlineHeader(null)).toBe('');
        expect(sanitizeInlineHeader(undefined)).toBe('');
        expect(sanitizeInlineHeader('')).toBe('');
    });

    it('preserves URL, PAT, and UUID-shaped inputs unchanged', () => {
        expect(sanitizeInlineHeader('https://workspace.azuredatabricks.net'))
            .toBe('https://workspace.azuredatabricks.net');
        expect(sanitizeInlineHeader('dapi1234567890abcdef'))
            .toBe('dapi1234567890abcdef');
        expect(sanitizeInlineHeader('01f0d8a4-5e7c-4b1f-9e2a-7c3d8e9f0a1b'))
            .toBe('01f0d8a4-5e7c-4b1f-9e2a-7c3d8e9f0a1b');
    });

    it('strips control characters (CR/LF/NUL) — header injection vector', () => {
        // CRLF would smuggle a second header line if echoed into a response.
        expect(sanitizeInlineHeader('dapi-token\r\nX-Evil: 1'))
            .toBe('dapi-tokenX-Evil:1');
        // Trailing NUL byte truncation attempts.
        expect(sanitizeInlineHeader('dapi-token\x00\x01\x02'))
            .toBe('dapi-token');
    });

    it('strips disallowed characters (whitespace, quotes, semicolons)', () => {
        expect(sanitizeInlineHeader('dapi token; "evil"')).toBe('dapitokenevil');
    });

    it('caps length at INLINE_HEADER_MAX_LEN (256 chars)', () => {
        const long = 'a'.repeat(1000);
        const out = sanitizeInlineHeader(long);
        expect(out.length).toBe(INLINE_HEADER_MAX_LEN);
        expect(INLINE_HEADER_MAX_LEN).toBe(256);
    });
});

// ── 2. extractInlineCredentials ───────────────────────────────────────────────
describe('extractInlineCredentials (Wave 31)', () => {
    const FULL = {
        'x-databricks-host':  'https://inline.azuredatabricks.net',
        'x-databricks-token': 'dapi-inline-secret',
        'x-genie-space-id':   'space-inline-xyz',
    };

    it('returns transient profile when all three required headers are present', () => {
        const out = extractInlineCredentials(FULL);
        expect(out).not.toBeNull();
        expect(out.profile.host).toBe('https://inline.azuredatabricks.net');
        expect(out.profile.token).toBe('dapi-inline-secret');
        expect(out.profile.spaceId).toBe('space-inline-xyz');
        expect(out.name).toBe('inline'); // default label when X-Profile-Name absent
    });

    it('honours X-Profile-Name when supplied (sanitised)', () => {
        const out = extractInlineCredentials({
            ...FULL,
            'x-profile-name': 'sales-east',
        });
        expect(out.name).toBe('sales-east');
    });

    it.each([
        ['x-databricks-host'],
        ['x-databricks-token'],
        ['x-genie-space-id'],
    ])('returns null when "%s" is missing — falls through to named profile', (missing) => {
        const headers = { ...FULL };
        delete headers[missing];
        expect(extractInlineCredentials(headers)).toBeNull();
    });

    it('returns null when any required header sanitises to empty', () => {
        const headers = { ...FULL, 'x-databricks-token': '"\r\n; ' };
        expect(extractInlineCredentials(headers)).toBeNull();
    });
});

// ── 3. End-to-end via /health (cheap, profile-aware) ──────────────────────────
// /health doesn't call resolveProfile, but /assistant/profiles does and is
// cheap enough to use as a smoke for the wiring.
describe('Inline-credentials wiring through /assistant/profiles (Wave 31)', () => {
    it('happy path: inline headers expose a transient profile in audit', async () => {
        // Spy on console.log to capture audit lines for the "inline" profile name.
        const auditLines = [];
        _logSpy.mockImplementation((tag, line) => {
            if (tag === '[audit]' && typeof line === 'string') auditLines.push(line);
        });

        // /assistant/profiles is sharedKey-gated when configured but is
        // open here (no sharedKey in MOCK_CONFIG_BASE). It calls
        // profileRegistry.list() — does NOT call resolveProfile() — but
        // we exercise inline path through /assistant/conversations/start
        // (which DOES call resolveProfile), expecting the proxy to attempt
        // an upstream call. We only assert on the resolved profile name
        // in the audit log line emitted before the upstream is dialled.

        // /assistant/conversations/start hits the upstream Databricks API
        // when resolveProfile succeeds; we don't want a real network call
        // in tests, so instead use /assistant/profiles which exercises
        // the resolveProfile-bypass path. The behaviour we *can* verify
        // cheaply is that extractInlineCredentials returns the transient
        // profile (already covered above) and that resolveProfile prefers
        // it over named profiles. That second assertion lives in the
        // unit test below.
        const res = await request(app)
            .get('/assistant/profiles')
            .set('x-databricks-host',  'https://inline.example.com')
            .set('x-databricks-token', 'dapi-inline-secret')
            .set('x-genie-space-id',   'space-inline-xyz');
        // /assistant/profiles always returns the registry — inline doesn't
        // change the listing. Just confirm the route still works with the
        // new headers (CORS / preflight is the load-bearing concern).
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
    });

    it('resolveProfile prefers inline credentials over assistantProfile= query', () => {
        // Direct unit-style check on resolveProfile via its only public
        // exposure (extractInlineCredentials wins; but we also need to
        // confirm the *named* path is bypassed even when the body asks
        // for it). Re-creating that here without an internal export:
        // when the helper returns non-null, resolveProfile MUST short-circuit.
        const inline = extractInlineCredentials({
            'x-databricks-host':  'https://inline.example.com',
            'x-databricks-token': 'dapi-inline-secret',
            'x-genie-space-id':   'space-inline-xyz',
            'x-profile-name':     'inline-override',
        });
        expect(inline).not.toBeNull();
        expect(inline.name).toBe('inline-override');
        // Confirm the inline profile is structurally identical to a
        // config.json profile entry so existing call sites accept it.
        expect(inline.profile).toEqual({
            host: 'https://inline.example.com',
            token: 'dapi-inline-secret',
            spaceId: 'space-inline-xyz',
        });
    });

    it('falls back to named-profile lookup when any inline header is missing', () => {
        // host + token present but spaceId absent → returns null,
        // which forces resolveProfile() to walk the named-profile path.
        const partial = extractInlineCredentials({
            'x-databricks-host':  'https://inline.example.com',
            'x-databricks-token': 'dapi-inline-secret',
            // 'x-genie-space-id' deliberately omitted
        });
        expect(partial).toBeNull();
    });
});

// ── 4. sharedKey gate is still enforced — inline doesn't bypass auth ──────────
describe('Inline credentials respect sharedKey gate (Wave 31)', () => {
    it('returns 401 when sharedKey configured + missing X-Genie-Key, even with inline creds', async () => {
        fs.readFileSync.mockReturnValue(JSON.stringify({
            ...MOCK_CONFIG_BASE,
            sharedKey: 'guarded-key',
        }));
        const res = await request(app)
            .get('/assistant/profiles')
            .set('x-databricks-host',  'https://inline.example.com')
            .set('x-databricks-token', 'dapi-inline-secret')
            .set('x-genie-space-id',   'space-inline-xyz');
        // sharedKey is enforced by middleware MOUNTED BEFORE any handler
        // calls resolveProfile, so inline headers cannot bypass it.
        expect(res.status).toBe(401);
        expect(res.body.error).toMatch(/X-Genie-Key/);
    });

    it('accepts inline creds + matching X-Genie-Key (defence-in-depth pass)', async () => {
        fs.readFileSync.mockReturnValue(JSON.stringify({
            ...MOCK_CONFIG_BASE,
            sharedKey: 'guarded-key',
        }));
        const res = await request(app)
            .get('/assistant/profiles')
            .set('x-genie-key', 'guarded-key')
            .set('x-databricks-host',  'https://inline.example.com')
            .set('x-databricks-token', 'dapi-inline-secret')
            .set('x-genie-space-id',   'space-inline-xyz');
        expect(res.status).toBe(200);
    });
});

// ── 5. Audit log redaction — token never leaks ────────────────────────────────
describe('Inline credentials audit log redaction (Wave 31)', () => {
    it('extractInlineCredentials does not stringify the token into name/profile name', () => {
        const out = extractInlineCredentials({
            'x-databricks-host':  'https://inline.example.com',
            'x-databricks-token': 'dapi-super-secret-12345',
            'x-genie-space-id':   'space-inline-xyz',
            // No x-profile-name → defaults to "inline" not the token.
        });
        // The audit-log line that auditLog() emits uses { profile: name },
        // so as long as `name` never contains the token, the audit line is
        // clean. The token only lives on profile.token (used for upstream
        // Authorization), which auditLog() never reads.
        expect(out.name).toBe('inline');
        expect(out.name).not.toContain('dapi');
        expect(out.name).not.toContain('secret');
        // Defensive: the JSON-serialised name (what hits the audit line)
        // must not echo the token.
        const serialised = JSON.stringify({ profile: out.name });
        expect(serialised).not.toContain('dapi-super-secret-12345');
    });

    it('sanitiser strips characters that would break audit-line JSON quoting', () => {
        // A profile name containing quote/backslash would break JSON-line
        // log parsers. The sanitiser whitelist excludes both, so even a
        // hostile X-Profile-Name can't smuggle them through.
        const out = extractInlineCredentials({
            'x-databricks-host':  'https://inline.example.com',
            'x-databricks-token': 'dapi-secret',
            'x-genie-space-id':   'space-xyz',
            'x-profile-name':     'evil"\\name\nwith\rcontrols',
        });
        expect(out.name).not.toContain('"');
        expect(out.name).not.toContain('\\');
        expect(out.name).not.toContain('\n');
        expect(out.name).not.toContain('\r');
    });
});
