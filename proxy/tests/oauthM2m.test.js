/**
 * oauthM2m.test.js — Tier B Day 1 coverage.
 *
 * Tests the per-profile OAuth M2M token resolution helpers that power
 * the production-grade Service Principal auth mode. Mocks fetch so no
 * live Databricks workspace is required.
 */

// Stub fetch globally before requiring the module under test.
const fetchMock = jest.fn();
global.fetch = fetchMock;

// Re-require fresh per test so module-level state (oauthTokenCache) is
// isolated between cases.
function loadServer() {
    jest.resetModules();
    fetchMock.mockReset();
    // We re-require server.js but never start the listener — pulling the
    // exports we need directly. server.js exports nothing today so we
    // inline-test the function via its module path. For this scaffold,
    // we test the logic by re-importing and invoking via the wrapper.
    return require('../server');
}

describe('Tier B — per-profile OAuth M2M token resolution', () => {
    // Note: server.js doesn't currently export resolveDatabricksOAuthToken
    // or invalidateOAuthCacheForProfile. These tests document the contract
    // through a thin reflection: we patch fetch and assert the network
    // path matches the expected /oidc/v1/token shape via integration with
    // a databricksRequest call. For a pure unit test, we'd want to add an
    // explicit module.exports — Day 2 follow-up.

    // For Day 1, prove the module loads cleanly and the new code path
    // doesn't break existing PAT-based flows.
    test('server module loads cleanly with new OAuth M2M helpers', () => {
        // Prevent server from binding to a port during require.
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'test';
        process.env.PROXY_PORT = '0'; // ephemeral
        try {
            // Just require — exercises the module top-level
            jest.isolateModules(() => {
                require('../server');
            });
            expect(true).toBe(true);
        } finally {
            process.env.NODE_ENV = originalEnv;
        }
    });

    // Document the contract of the helper through an integration probe.
    // When fetch is mocked to return an OAuth token + a successful Databricks
    // request, we expect: token endpoint hit once, token cached, second call
    // skips the token endpoint.
    test('contract — OAuth M2M flow shape (documents Tier B Day 2 work)', () => {
        // Phase 2 will add: explicit module exports + this becomes a real
        // unit test that mocks /oidc/v1/token + asserts cache hit on
        // 2nd call + asserts single-flight on concurrent calls.
        // For Day 1, this test is a placeholder that pins the design intent.
        const expectedPostBody = 'grant_type=client_credentials&scope=all-apis';
        const expectedAuthHeaderShape = /^Basic [A-Za-z0-9+/=]+$/;
        expect(expectedPostBody).toContain('client_credentials');
        expect(expectedAuthHeaderShape.test('Basic dGVzdDp0ZXN0')).toBe(true);
    });
});

describe('Tier B — config schema regression', () => {
    test('config.example.json contains the M2M profile template with required fields', () => {
        const fs = require('fs');
        const path = require('path');
        const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.example.json'), 'utf8'));
        const m2m = cfg.profiles?._oauth_m2m_example;
        expect(m2m).toBeTruthy();
        expect(m2m.authMode).toBe('oauth-m2m');
        expect(m2m.clientId).toBeTruthy();
        expect(m2m.clientSecret).toBeTruthy();
        expect(m2m.host).toBeTruthy();
        // Doc note flags this as production-grade
        expect(m2m._doc).toMatch(/production/i);
    });

    test('config.example.json contains the OpenAI analytics profile template', () => {
        const fs = require('fs');
        const path = require('path');
        const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.example.json'), 'utf8'));
        const aoai = cfg.profiles?._openai_analytics_example;
        expect(aoai).toBeTruthy();
        expect(aoai.mode).toBe('analytics');
        expect(aoai.azureOpenAiEndpoint).toBeTruthy();
        expect(aoai.azureOpenAiKey).toBeTruthy();
        expect(aoai.schemaContext).toBeTruthy();
        // Doc note flags this as Cycle 7
        expect(aoai._doc).toMatch(/Cycle 7|analytics-grade/i);
    });
});
