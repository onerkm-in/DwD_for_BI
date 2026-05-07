// Wave 42 — userMode resolution precedence tests.
//
// Bug context: when an author binds a DAX measure (e.g.
// `View User = USERPRINCIPALNAME()`) to the `userIdentity` data role,
// contextBuilder reads the value into `props.context.dataUserId`. Before
// this fix, `buildActiveSpaces` ignored `dataUserId` and passed only the
// manual Section A role selector (`roleMode`) into `GenieConfig.userMode`.
// Result: the "Inject viewer role into prompt" toggle silently used the
// (often empty / default) manual selector instead of the actual bound
// viewer identity, so the role hint either no-op'd or referenced the
// wrong scope.
//
// `resolveUserMode(roleMode, boundUserId)` is the precedence helper that
// `buildActiveSpaces` now delegates to. These tests pin its contract so
// the precedence chain cannot regress unnoticed.
//
// Sanitization note: `resolveUserMode` does NOT strip special chars. Wave
// 22's `sanitizeTemplateValue` in `genie.ts` is the canonical sanitizer
// and runs downstream when the value is interpolated into the prompt.
// Decoupling lets the resolver stay pure (string in, string out) while
// the sanitizer remains the single source of truth for prompt safety.

import { describe, it, expect } from 'vitest';
import { resolveUserMode } from '../src/visual';
import { __wave22_internals } from '../src/genie';

const { sanitizeTemplateValue } = __wave22_internals;

describe('Wave 42 — resolveUserMode precedence chain', () => {
    it('bound measure value wins over manual roleMode', () => {
        // Author bound USERPRINCIPALNAME() => "alice@org.com".
        // Manual selector defaults to "manager". Bound wins.
        const out = resolveUserMode('manager', 'alice@org.com');
        expect(out).toBe('alice@org.com');
    });

    it('empty bound measure falls back to roleMode', () => {
        // Measure not bound (undefined) => fall back to manual selector.
        const undefOut = resolveUserMode('analyst', undefined);
        expect(undefOut).toBe('analyst');

        // Measure bound but evaluated to "" (e.g. blank user) => fall back.
        const emptyOut = resolveUserMode('analyst', '');
        expect(emptyOut).toBe('analyst');
    });

    it('whitespace-only bound measure falls back to roleMode', () => {
        // Trimming protects against measures that emit "  " or "\t\n".
        // Without trimming, sanitizeTemplateValue downstream would emit a
        // benign empty role hint, but the toggle would still claim a role
        // is bound, which is misleading. Falling back to the manual
        // selector is the correct and least-surprising behaviour.
        expect(resolveUserMode('viewer', '   ')).toBe('viewer');
        expect(resolveUserMode('viewer', '\t\n  \n')).toBe('viewer');
    });

    it('both empty results in empty userMode (genie.ts then no-ops the role hint)', () => {
        // genie.ts buildRuntimeScopePrefix has the guard:
        //   if (config.sqlRlsHintEnabled && config.userMode) { ... }
        // so an empty userMode means the role hint line is not emitted at
        // all — the safest possible behaviour when nothing is configured.
        // We assert that resolveUserMode propagates emptiness rather than
        // substituting a placeholder like "viewer" or "manager".
        expect(resolveUserMode('', undefined)).toBe('');
        expect(resolveUserMode('', '')).toBe('');
        expect(resolveUserMode('', '   ')).toBe('');
    });

    it('special chars in bound measure are NOT sanitized at this layer', () => {
        // Decoupling pin: resolveUserMode is a pure precedence selector.
        // Sanitization is the dedicated responsibility of
        // sanitizeTemplateValue in genie.ts (Wave 22 prompt-injection moat).
        // Mixing them here would create two independent escape paths and
        // make security review harder.
        const hostile = "alice'; DROP TABLE users; --";
        const resolved = resolveUserMode('manager', hostile);
        expect(resolved).toBe(hostile);

        // But the downstream sanitizer DOES neutralize it before the value
        // is interpolated into the SQL hint. We assert the sanitizer is
        // wired up and effective so this test doubles as a defense-in-depth
        // contract anchor.
        const safe = sanitizeTemplateValue(resolved);
        expect(safe).not.toContain("'");
        expect(safe).not.toContain(';');
        expect(safe).not.toContain('--');
        expect(safe.toUpperCase()).not.toContain('DROP');
    });

    it('precedence chain is deterministic and order-independent for non-empty inputs', () => {
        // Documented contract anchor: bound (when truthy after trim) ALWAYS
        // wins, regardless of roleMode value. Two non-empty inputs do not
        // produce a merge — the bound value is the sole output. This pins
        // the jsdoc on resolveUserMode against future "smart merge" drift.
        expect(resolveUserMode('analyst', 'bob@org.com')).toBe('bob@org.com');
        expect(resolveUserMode('admin', 'carol@org.com')).toBe('carol@org.com');
        expect(resolveUserMode('viewer', 'dave@org.com')).toBe('dave@org.com');

        // And when bound is whitespace-only, manual is the sole output —
        // same determinism, opposite direction.
        expect(resolveUserMode('analyst', '   ')).toBe('analyst');
        expect(resolveUserMode('admin', '\n')).toBe('admin');
    });
});
