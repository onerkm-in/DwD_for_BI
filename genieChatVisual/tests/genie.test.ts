/**
 * genie.test.ts
 *
 * Unit tests for genieChatVisual/src/genie.ts — refactored implementation.
 *
 * The GenieClient stores all config in this.config and routes via getBaseUrl().
 * All XHR is stubbed via vi.stubGlobal so no real network calls are made.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GenieClient, type GenieConfig } from '../src/genie';

// ── XHR mock factory ──────────────────────────────────────────────────────────

type XHRHandler = (status: number, body: any, isError?: boolean) => void;

function makeMockXHR() {
    let lastInstance: any = null;

    class MockXHR {
        method = '';
        url = '';
        headers: Record<string, string> = {};
        body: string | null = null;
        readyState = 0;
        status = 200;
        responseText = '';
        onreadystatechange: (() => void) | null = null;
        onerror: (() => void) | null = null;

        open(method: string, url: string) {
            this.method = method;
            this.url = url;
            lastInstance = this;
        }
        setRequestHeader(name: string, value: string) {
            this.headers[name] = value;
        }
        send(body: string | null) {
            this.body = body;
            lastInstance = this;
        }
        abort() {}
    }

    const trigger: XHRHandler = (status, body, isError = false) => {
        if (!lastInstance) throw new Error('No XHR instance — did you call a method?');
        if (isError) {
            lastInstance.onerror?.();
        } else {
            lastInstance.status = status;
            lastInstance.responseText = typeof body === 'string' ? body : JSON.stringify(body);
            lastInstance.readyState = 4;
            lastInstance.onreadystatechange?.();
        }
    };

    return { MockXHR, trigger, getInstance: () => lastInstance };
}

// ── Client factories ──────────────────────────────────────────────────────────

function makeClient(overrides: Partial<GenieConfig> = {}): GenieClient {
    return new GenieClient({
        host: 'https://workspace.azuredatabricks.net',
        token: 'dapi-test-token',
        spaceId: 'space-abc123',
        ...overrides,
    });
}

function makeProxyClient(overrides: Partial<GenieConfig> = {}): GenieClient {
    return new GenieClient({
        host: 'https://workspace.azuredatabricks.net',
        apiBaseUrl: 'http://localhost:8787',
        assistantProfile: 'default',
        token: '',
        spaceId: '',
        connectionMode: 'proxy',
        ...overrides,
    });
}

function makeSupervisorClient(overrides: Partial<GenieConfig> = {}): GenieClient {
    return new GenieClient({
        host: '',
        apiBaseUrl: 'http://localhost:8787',
        assistantProfile: 'supervisor',
        token: '',
        spaceId: '',
        connectionMode: 'supervisor',
        proxyKey: 'shared-secret',
        ...overrides,
    });
}

function makeDirectClient(overrides: Partial<GenieConfig> = {}): GenieClient {
    return new GenieClient({
        host: 'https://workspace.azuredatabricks.net',
        apiBaseUrl: '',
        token: 'dapi-direct-token',
        spaceId: 'space-direct-xyz',
        connectionMode: 'direct',
        ...overrides,
    });
}

// ── GenieClient constructor ───────────────────────────────────────────────────

describe('GenieClient constructor', () => {
    it('stores config as-is', () => {
        const client = makeClient({ host: 'https://ws.azuredatabricks.net/' });
        expect((client as any).config.host).toBe('https://ws.azuredatabricks.net/');
    });

    it('is created with supervisor connectionMode', () => {
        const client = makeSupervisorClient();
        expect((client as any).config.connectionMode).toBe('supervisor');
    });

    it('isSupervisorMode returns true for supervisor connectionMode', () => {
        const client = makeSupervisorClient();
        expect((client as any).isSupervisorMode()).toBe(true);
    });

    it('isSupervisorMode returns false for proxy connectionMode', () => {
        const client = makeProxyClient();
        expect((client as any).isSupervisorMode()).toBe(false);
    });

    it('isSupervisorMode returns false for direct mode (no connectionMode set)', () => {
        const client = makeClient();
        expect((client as any).isSupervisorMode()).toBe(false);
    });

    it('getBaseUrl returns /assistant path for proxy mode', () => {
        const client = makeProxyClient({ apiBaseUrl: 'http://localhost:8787' });
        expect((client as any).getBaseUrl()).toBe('http://localhost:8787/assistant');
    });

    it('getBaseUrl returns /supervisor path for supervisor mode', () => {
        const client = makeSupervisorClient({ apiBaseUrl: 'http://localhost:8787' });
        expect((client as any).getBaseUrl()).toBe('http://localhost:8787/supervisor');
    });

    it('getBaseUrl strips trailing slash from apiBaseUrl', () => {
        const client = makeProxyClient({ apiBaseUrl: 'http://localhost:8787/' });
        expect((client as any).getBaseUrl()).toBe('http://localhost:8787/assistant');
    });
});

// ── testConnection ────────────────────────────────────────────────────────────

describe('testConnection — proxy mode', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('calls /assistant/capabilities in proxy mode', async () => {
        const client = makeProxyClient({ assistantProfile: 'analytics' });
        client.testConnection();
        const instance = mock.getInstance();
        expect(instance.url).toContain('/assistant/capabilities');
        expect(instance.url).toContain('assistantProfile=analytics');
    });

    it('returns ok:true with profile in detail', async () => {
        const client = makeProxyClient({ assistantProfile: 'analytics' });
        const promise = client.testConnection();
        mock.trigger(200, { assistantProfile: 'analytics', ok: true });
        const result = await promise;
        expect(result.ok).toBe(true);
        expect(result.detail).toContain('analytics');
    });

    it('returns ok:false on HTTP 404', async () => {
        const client = makeProxyClient({ assistantProfile: 'missing' });
        const promise = client.testConnection();
        mock.trigger(404, { error: 'No matching profile configured' });
        const result = await promise;
        expect(result.ok).toBe(false);
    });

    it('sets X-Genie-Key header when proxyKey provided', async () => {
        const client = makeProxyClient({ proxyKey: 'secret-key' });
        client.testConnection();
        const instance = mock.getInstance();
        expect(instance.headers['X-Genie-Key']).toBe('secret-key');
    });
});

// ── supervisor testConnection ─────────────────────────────────────────────────

describe('testConnection — supervisor mode', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('calls /supervisor/health without forwarding token', async () => {
        const client = makeSupervisorClient({ assistantProfile: 'dwd-supervisor' });
        const promise = client.testConnection();
        const instance = mock.getInstance();
        expect(instance.method).toBe('GET');
        expect(instance.url).toBe('http://localhost:8787/supervisor/health');
        expect(instance.headers['X-Assistant-Profile']).toBe('dwd-supervisor');
        expect(instance.headers['X-Genie-Key']).toBe('shared-secret');
        expect(instance.headers['Authorization']).toBeUndefined();

        mock.trigger(200, { ok: true, agentName: 'DwD Supervisor', profile: 'dwd-supervisor' });
        const result = await promise;
        expect(result.ok).toBe(true);
        expect(result.detail).toContain('DwD Supervisor');
    });

    it('returns ok:false when supervisor health fails', async () => {
        const client = makeSupervisorClient();
        const promise = client.testConnection();
        mock.trigger(404, { error: 'No supervisor profile configured' });
        const result = await promise;
        expect(result.ok).toBe(false);
    });
});

describe('testQuestion', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('runs a proxy start-and-poll validation question', async () => {
        const client = makeProxyClient({ assistantProfile: 'analytics' });
        const promise = client.testQuestion();

        let instance = mock.getInstance();
        expect(instance.method).toBe('POST');
        expect(instance.url).toContain('/assistant/conversations/start');
        expect(instance.headers['X-Assistant-Profile']).toBe('analytics');
        expect(JSON.parse(instance.body!).content).toContain('SELECT 1');

        mock.trigger(200, { conversation_id: 'conv-test', message_id: 'msg-test' });
        await Promise.resolve();
        await Promise.resolve();

        instance = mock.getInstance();
        expect(instance.method).toBe('GET');
        expect(instance.url).toContain('/assistant/conversations/conv-test/messages/msg-test');

        mock.trigger(200, { id: 'msg-test', status: 'COMPLETED', sqlQuery: 'SELECT 1 AS dwd_validation_check' });
        const result = await promise;
        expect(result.ok).toBe(true);
        expect(result.detail).toContain('Test question completed');
    });

    it('runs a direct validation question through Databricks REST', async () => {
        const client = makeDirectClient();
        const promise = client.testQuestion();

        let instance = mock.getInstance();
        expect(instance.method).toBe('POST');
        expect(instance.url).toBe('https://workspace.azuredatabricks.net/api/2.0/genie/spaces/space-direct-xyz/start-conversation');
        expect(instance.headers['Authorization']).toBe('Bearer dapi-direct-token');
        expect(JSON.parse(instance.body!)).toEqual({
            content: 'Run this validation query and return the single result: SELECT 1 AS dwd_validation_check.'
        });

        mock.trigger(200, { conversation_id: 'conv-direct', message_id: 'msg-direct' });
        await Promise.resolve();
        await Promise.resolve();

        instance = mock.getInstance();
        expect(instance.url).toBe('https://workspace.azuredatabricks.net/api/2.0/genie/spaces/space-direct-xyz/conversations/conv-direct/messages/msg-direct');

        mock.trigger(200, {
            id: 'msg-direct',
            status: 'COMPLETED',
            attachments: [{ text: { content: 'Validation returned 1.' } }]
        });
        const result = await promise;
        expect(result.ok).toBe(true);
    });

    it('returns ok:false when the validation question fails', async () => {
        const client = makeProxyClient();
        const promise = client.testQuestion();
        mock.trigger(200, { conversation_id: 'conv-test', message_id: 'msg-test' });
        await Promise.resolve();
        await Promise.resolve();
        mock.trigger(200, { id: 'msg-test', status: 'FAILED', error: 'Warehouse unavailable' });
        const result = await promise;
        expect(result.ok).toBe(false);
        expect(result.detail).toContain('Warehouse unavailable');
    });

    it('refuses proxy validation without an API Base URL', async () => {
        const client = makeProxyClient({ apiBaseUrl: '' });
        const result = await client.testQuestion();
        expect(result.ok).toBe(false);
        expect(result.detail).toMatch(/proxy API Base URL/i);
        expect(mock.getInstance()).toBeNull();
    });
});

describe('checkProxyHealth (BUG-002 + IDEA-015)', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('returns ok=true with profiles + configSource on a healthy proxy', async () => {
        const client = makeProxyClient();
        const promise = client.checkProxyHealth();
        const instance = mock.getInstance()!;
        expect(instance.method).toBe('GET');
        expect(instance.url).toMatch(/\/health$/);
        mock.trigger(200, { ok: true, profiles: ['default', 'sales'], configSource: 'config.json', port: 8787, databricksApp: false });
        const info = await promise;
        expect(info.ok).toBe(true);
        expect(info.mode).toBe('proxy');
        expect(info.profiles).toEqual(['default', 'sales']);
        expect(info.configSource).toBe('config.json');
        expect(info.port).toBe(8787);
    });

    it('returns ok=false with a friendly error when the proxy is unreachable (status 0)', async () => {
        const client = makeProxyClient();
        const promise = client.checkProxyHealth();
        mock.trigger(0, '');
        const info = await promise;
        expect(info.ok).toBe(false);
        expect(info.mode).toBe('proxy');
        expect(info.error).toMatch(/Proxy is not reachable|Ensure the UniBridge AI Proxy is running/i);
    });

    it('returns ok=false with the HTTP status when /health returns 5xx', async () => {
        const client = makeProxyClient();
        const promise = client.checkProxyHealth();
        mock.trigger(503, 'Service Unavailable');
        const info = await promise;
        expect(info.ok).toBe(false);
        expect(info.error).toMatch(/503/);
    });

    it('short-circuits to ok=true mode=direct in Direct mode (no XHR fired)', async () => {
        const client = makeDirectClient();
        const info = await client.checkProxyHealth();
        expect(info.ok).toBe(true);
        expect(info.mode).toBe('direct');
        expect(mock.getInstance()).toBeNull();
    });

    it('returns ok=false when the proxy URL is not configured', async () => {
        const client = makeProxyClient({ apiBaseUrl: '' });
        const info = await client.checkProxyHealth();
        expect(info.ok).toBe(false);
        expect(info.error).toMatch(/proxy URL/i);
        expect(mock.getInstance()).toBeNull();
    });
});

// ── startConversation — proxy mode ────────────────────────────────────────────

describe('startConversation — proxy mode', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs to /assistant/conversations/start', async () => {
        const client = makeProxyClient({ assistantProfile: 'default' });
        const promise = client.startConversation('What is profit?', { intent: 'performance' });
        const instance = mock.getInstance();
        expect(instance.method).toBe('POST');
        expect(instance.url).toContain('/assistant/conversations/start');
        const sent = JSON.parse(instance.body!);
        expect(sent.content).toBe('What is profit?');
        expect(sent.intent).toBe('performance');
        expect(sent.assistantProfile).toBe('default');
        mock.trigger(200, { conversation_id: 'c2', message_id: 'm2' });
        const result = await promise;
        expect(result.conversationId).toBe('c2');
        expect(result.messageId).toBe('m2');
    });

    it('includes contextText in body when provided', async () => {
        const client = makeProxyClient();
        const promise = client.startConversation('What is revenue?', { contextText: 'Region: West' });
        const instance = mock.getInstance();
        const sent = JSON.parse(instance.body!);
        expect(sent.contextText).toBe('Region: West');
        mock.trigger(200, { conversation_id: 'c', message_id: 'm' });
        await promise;
    });

    it('returns conversationId and messageId from response', async () => {
        const client = makeProxyClient();
        const promise = client.startConversation('Hello?');
        mock.trigger(200, { conversation_id: 'conv-abc', message_id: 'msg-xyz' });
        const result = await promise;
        expect(result.conversationId).toBe('conv-abc');
        expect(result.messageId).toBe('msg-xyz');
    });
});

// ── startConversation — supervisor mode ───────────────────────────────────────

describe('startConversation — supervisor mode', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs to /supervisor/conversations/start', async () => {
        const client = makeSupervisorClient();
        const promise = client.startConversation('What changed?', { contextText: 'Report context' });
        const instance = mock.getInstance();
        expect(instance.url).toBe('http://localhost:8787/supervisor/conversations/start');
        const sent = JSON.parse(instance.body!);
        expect(sent.assistantProfile).toBe('supervisor');
        mock.trigger(200, {
            conversation_id: 'sv-1', message_id: 'sv-msg-1',
            status: 'COMPLETED', content: 'Unified answer',
            route: { assistantProfile: 'supervisor', routeLabel: 'DwD Supervisor' }
        });
        const start = await promise;
        expect(start.conversationId).toBe('sv-1');
        // Supervisor packs the full response in messageId for sync unpack
        const msg = await client.waitForMessageWithProgress(start.conversationId, start.messageId);
        expect(msg.status).toBe('COMPLETED');
        expect(msg.content).toBe('Unified answer');
        expect(msg.route?.routeLabel).toBe('DwD Supervisor');
    });
});

// ── sendMessage ───────────────────────────────────────────────────────────────

describe('sendMessage — proxy mode', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs to /assistant/conversations/:id/messages', async () => {
        const client = makeProxyClient({ assistantProfile: 'default' });
        const promise = client.sendMessage('conv-001', 'Follow-up question');
        const instance = mock.getInstance();
        expect(instance.method).toBe('POST');
        expect(instance.url).toContain('/assistant/conversations/conv-001/messages');
        const sent = JSON.parse(instance.body!);
        expect(sent.content).toBe('Follow-up question');
        mock.trigger(200, { conversation_id: 'conv-001', message_id: 'm2' });
        const result = await promise;
        expect(result.conversationId).toBe('conv-001');
        expect(result.messageId).toBe('m2');
    });
});

describe('sendMessage — supervisor mode', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs follow-up to /supervisor/conversations/:id/messages', async () => {
        const client = makeSupervisorClient();
        const promise = client.sendMessage('sv-1', 'And why?');
        const instance = mock.getInstance();
        expect(instance.url).toBe('http://localhost:8787/supervisor/conversations/sv-1/messages');
        const sent = JSON.parse(instance.body!);
        expect(sent.content).toBe('And why?');
        mock.trigger(200, { conversation_id: 'sv-1', message_id: 'sv-msg-2', status: 'COMPLETED', content: 'Follow-up answer' });
        const result = await promise;
        expect(result.conversationId).toBe('sv-1');
        const msg = await client.waitForMessageWithProgress(result.conversationId, result.messageId);
        expect(msg.content).toBe('Follow-up answer');
    });
});

// ── waitForMessageWithProgress ────────────────────────────────────────────────

describe('waitForMessageWithProgress — JSON packed messageId (sync modes)', () => {
    it('unpacks a COMPLETED JSON payload from messageId without polling', async () => {
        const client = makeProxyClient();
        const packed = JSON.stringify({ id: 'msg-sv', status: 'COMPLETED', content: 'Sync answer', route: { routeLabel: 'Supervisor' } });
        const msg = await client.waitForMessageWithProgress('conv-sv', packed);
        expect(msg.status).toBe('COMPLETED');
        expect(msg.content).toBe('Sync answer');
        expect(msg.route?.routeLabel).toBe('Supervisor');
    });

    it('unpacks a FAILED JSON payload without polling', async () => {
        const client = makeProxyClient();
        const packed = JSON.stringify({ id: 'msg-fail', status: 'FAILED', content: 'Error occurred' });
        const msg = await client.waitForMessageWithProgress('conv-x', packed);
        expect(msg.status).toBe('FAILED');
    });

    it('falls through to polling when messageId is a plain ID string', async () => {
        const mock = makeMockXHR();
        vi.stubGlobal('XMLHttpRequest', mock.MockXHR);
        vi.useFakeTimers();

        const client = makeProxyClient();
        const pollPromise = client.waitForMessageWithProgress('conv-1', 'plain-msg-id');

        // First poll — still running
        await vi.advanceTimersByTimeAsync(2000);
        mock.trigger(200, { id: 'plain-msg-id', status: 'ASKING_AI' });

        // Second poll — completed
        await vi.advanceTimersByTimeAsync(2000);
        mock.trigger(200, { id: 'plain-msg-id', status: 'COMPLETED', content: 'Final answer' });

        const msg = await pollPromise;
        expect(msg.status).toBe('COMPLETED');
        expect(msg.content).toBe('Final answer');

        vi.useRealTimers();
        vi.unstubAllGlobals();
    });
});

describe('waitForMessageWithProgress — polling', () => {
    it('resolves on first COMPLETED poll', async () => {
        const mock = makeMockXHR();
        vi.stubGlobal('XMLHttpRequest', mock.MockXHR);
        vi.useFakeTimers();

        const client = makeProxyClient();
        const pollPromise = client.waitForMessageWithProgress('c1', 'plain-msg-id');

        await vi.advanceTimersByTimeAsync(2000);
        mock.trigger(200, { id: 'plain-msg-id', status: 'COMPLETED', content: 'Done!' });

        const msg = await pollPromise;
        expect(msg.status).toBe('COMPLETED');
        expect(msg.content).toBe('Done!');

        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('calls onProgress with each status update', async () => {
        const mock = makeMockXHR();
        vi.stubGlobal('XMLHttpRequest', mock.MockXHR);
        vi.useFakeTimers();

        const statuses: string[] = [];
        const client = makeProxyClient();
        const pollPromise = client.waitForMessageWithProgress('c1', 'plain-msg-id', s => statuses.push(s));

        await vi.advanceTimersByTimeAsync(2000);
        mock.trigger(200, { id: 'plain-msg-id', status: 'ASKING_AI' });
        await vi.advanceTimersByTimeAsync(2000);
        mock.trigger(200, { id: 'plain-msg-id', status: 'COMPLETED', content: 'Answer' });

        await pollPromise;
        expect(statuses).toContain('ASKING_AI');
        expect(statuses).toContain('COMPLETED');

        vi.useRealTimers();
        vi.unstubAllGlobals();
    });
});

// ── submitFeedback ────────────────────────────────────────────────────────────

describe('submitFeedback', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs to /assistant/feedback and returns true on success', async () => {
        const client = makeProxyClient();
        const promise = client.submitFeedback({ rating: 'down', comment: 'Wrong answer' });
        const instance = mock.getInstance();
        expect(instance.url).toContain('/feedback');
        const sent = JSON.parse(instance.body!);
        expect(sent.rating).toBe('down');
        mock.trigger(200, { ok: true });
        const result = await promise;
        expect(result).toBe(true);
    });

    it('returns false when request fails', async () => {
        const client = makeProxyClient();
        const promise = client.submitFeedback({ rating: 'up' });
        mock.trigger(500, { error: 'Server error' });
        const result = await promise;
        expect(result).toBe(false);
    });

    it('returns false on network error', async () => {
        const client = makeProxyClient();
        const promise = client.submitFeedback({ rating: 'up' });
        mock.trigger(0, null, true);
        const result = await promise;
        expect(result).toBe(false);
    });
});

// ── saveHistory / getHistory ──────────────────────────────────────────────────

describe('saveHistory', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs to /assistant/history', async () => {
        const client = makeProxyClient();
        const entry = { id: 'h1', ts: '2026-04-25T00:00:00Z', viewerUserKey: 'user@example.com', viewerRole: 'viewer' };
        const promise = client.saveHistory(entry as any);
        const instance = mock.getInstance();
        expect(instance.url).toContain('/history');
        expect(instance.method).toBe('POST');
        mock.trigger(200, { ok: true });
        await promise;
    });
});

describe('getHistory', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('GETs /assistant/history with query params', async () => {
        const client = makeProxyClient({ assistantProfile: 'sales' });
        const promise = client.getHistory({ viewerUserKey: 'user@example.com', limit: 20 });
        const instance = mock.getInstance();
        expect(instance.url).toContain('/history');
        expect(instance.url).toContain('viewerUserKey=user%40example.com');
        expect(instance.url).toContain('limit=20');
        mock.trigger(200, []);
        const result = await promise;
        expect(Array.isArray(result)).toBe(true);
    });
});

// ── XHR error handling ────────────────────────────────────────────────────────

describe('request — XHR error handling', () => {
    let mock: ReturnType<typeof makeMockXHR>;

    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('rejects startConversation on HTTP 500', async () => {
        const client = makeProxyClient();
        const promise = client.startConversation('test?');
        mock.trigger(500, { error: 'Internal Server Error' });
        await expect(promise).rejects.toThrow();
    });

    it('rejects on network error (onerror)', async () => {
        const client = makeProxyClient();
        const promise = client.startConversation('test?');
        mock.trigger(0, null, true);
        await expect(promise).rejects.toThrow(/Network error/i);
    });

    it('handles non-JSON 200 response by rejecting', async () => {
        const client = makeProxyClient();
        const promise = client.startConversation('test?');
        const instance = mock.getInstance();
        instance.status = 200;
        instance.responseText = 'not json at all';
        instance.readyState = 4;
        instance.onreadystatechange?.();
        await expect(promise).rejects.toThrow();
    });
});

// ── cancel ────────────────────────────────────────────────────────────────────

describe('cancel', () => {
    it('aborts in-flight XHRs and clears the list', () => {
        const mock = makeMockXHR();
        vi.stubGlobal('XMLHttpRequest', mock.MockXHR);

        const client = makeProxyClient();
        // Fire a request without triggering it so XHR is in-flight
        client.startConversation('pending?');

        const aborted: boolean[] = [];
        const instance = mock.getInstance();
        instance.abort = () => aborted.push(true);

        client.cancel();
        expect(aborted.length).toBe(1);
        expect((client as any).activeXhrs.length).toBe(0);

        vi.unstubAllGlobals();
    });
});

// ── Direct mode — BUG-012 / Plan B implementation ─────────────────────────────

describe('Direct mode helpers', () => {
    it('isDirectMode true only for connectionMode==="direct"', () => {
        expect((makeDirectClient() as any).isDirectMode()).toBe(true);
        expect((makeProxyClient() as any).isDirectMode()).toBe(false);
        expect((makeSupervisorClient() as any).isDirectMode()).toBe(false);
        expect((makeClient() as any).isDirectMode()).toBe(false);
    });

    it('getDirectBase strips trailing slash from host', () => {
        const client = makeDirectClient({ host: 'https://workspace.azuredatabricks.net/' });
        expect((client as any).getDirectBase()).toBe('https://workspace.azuredatabricks.net');
    });

    it('extractAnswerText pulls text.content from object-form attachments', () => {
        const client = makeDirectClient();
        const out = (client as any).extractAnswerText({
            content: 'leaked prompt',
            attachments: [{ text: { content: '## HEADLINE\nAnswer.' } }]
        });
        expect(out).toBe('## HEADLINE\nAnswer.');
    });

    it('extractAnswerText pulls string-form text attachments', () => {
        const client = makeDirectClient();
        const out = (client as any).extractAnswerText({
            content: 'leaked',
            attachments: [{ text: 'plain answer' }]
        });
        expect(out).toBe('plain answer');
    });

    it('extractAnswerText joins multiple text attachments', () => {
        const client = makeDirectClient();
        const out = (client as any).extractAnswerText({
            attachments: [
                { text: { content: 'first' } },
                { text: { content: 'second' } }
            ]
        });
        expect(out).toBe('first\n\nsecond');
    });

    it('extractAnswerText returns empty string for no text attachments', () => {
        const client = makeDirectClient();
        expect((client as any).extractAnswerText({ attachments: [{ query: { query: 'SELECT 1' } }] })).toBe('');
        expect((client as any).extractAnswerText({})).toBe('');
        expect((client as any).extractAnswerText(null)).toBe('');
    });
});

describe('Direct mode — testConnection', () => {
    let mock: ReturnType<typeof makeMockXHR>;
    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('hits Databricks workspace directly with Bearer header', async () => {
        const client = makeDirectClient();
        const promise = client.testConnection();
        const instance = mock.getInstance();
        expect(instance.method).toBe('GET');
        expect(instance.url).toBe('https://workspace.azuredatabricks.net/api/2.0/genie/spaces/space-direct-xyz');
        expect(instance.headers['Authorization']).toBe('Bearer dapi-direct-token');
        expect(instance.headers['X-Genie-Key']).toBeUndefined();
        expect(instance.headers['X-Assistant-Profile']).toBeUndefined();
        mock.trigger(200, { id: 'space-direct-xyz', title: 'Test space' });
        const res = await promise;
        expect(res.ok).toBe(true);
        expect(res.detail).toContain('space-direct-xyz');
    });

    it('refuses up front when host/token/spaceId is missing', async () => {
        const client = makeDirectClient({ token: '' });
        const res = await client.testConnection();
        expect(res.ok).toBe(false);
        expect(res.detail).toMatch(/host, token .*spaceId/i);
    });
});

describe('Direct mode — startConversation / sendMessage', () => {
    let mock: ReturnType<typeof makeMockXHR>;
    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('POSTs start-conversation with bare {content} body to Databricks', async () => {
        const client = makeDirectClient();
        const promise = client.startConversation('What is profit?', { intent: 'performance' });
        const instance = mock.getInstance();
        expect(instance.method).toBe('POST');
        expect(instance.url).toBe('https://workspace.azuredatabricks.net/api/2.0/genie/spaces/space-direct-xyz/start-conversation');
        const sent = JSON.parse(instance.body!);
        expect(sent).toEqual({ content: 'What is profit?' });
        expect(instance.headers['Authorization']).toBe('Bearer dapi-direct-token');
        mock.trigger(200, { conversation_id: 'c-direct', message_id: 'm-direct' });
        const out = await promise;
        expect(out.conversationId).toBe('c-direct');
        expect(out.messageId).toBe('m-direct');
    });

    it('POSTs sendMessage to per-conversation Databricks endpoint', async () => {
        const client = makeDirectClient();
        const promise = client.sendMessage('c-direct', 'follow up?');
        const instance = mock.getInstance();
        expect(instance.url).toBe('https://workspace.azuredatabricks.net/api/2.0/genie/spaces/space-direct-xyz/conversations/c-direct/messages');
        expect(JSON.parse(instance.body!)).toEqual({ content: 'follow up?' });
        mock.trigger(200, { conversation_id: 'c-direct', message_id: 'm-2' });
        const out = await promise;
        expect(out.messageId).toBe('m-2');
    });
});

describe('Direct mode — waitForMessageWithProgress', () => {
    let mock: ReturnType<typeof makeMockXHR>;
    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('polls Databricks message endpoint and rewrites content from attachments', async () => {
        const client = makeDirectClient();
        const promise = client.waitForMessageWithProgress('c-direct', 'm-direct');
        const instance = mock.getInstance();
        expect(instance.method).toBe('GET');
        expect(instance.url).toBe('https://workspace.azuredatabricks.net/api/2.0/genie/spaces/space-direct-xyz/conversations/c-direct/messages/m-direct');
        // URL must NOT include proxy-only query params
        expect(instance.url).not.toContain('assistantProfile=');
        mock.trigger(200, {
            id: 'm-direct',
            status: 'COMPLETED',
            content: 'leaked user prompt',
            attachments: [{ text: { content: '## HEADLINE\nGenie answer.' } }]
        });
        const msg = await promise;
        expect(msg.status).toBe('COMPLETED');
        expect(msg.content).toBe('## HEADLINE\nGenie answer.');
    });

    it('returns FAILED messages without rewriting (still strips prompt)', async () => {
        const client = makeDirectClient();
        const promise = client.waitForMessageWithProgress('c-direct', 'm-direct');
        mock.trigger(200, {
            id: 'm-direct',
            status: 'FAILED',
            content: 'leaked prompt',
            attachments: []
        });
        const msg = await promise;
        expect(msg.status).toBe('FAILED');
        expect(msg.content).toBe('');
    });
});

describe('Direct mode — feedback / history / confidence are no-ops', () => {
    let mock: ReturnType<typeof makeMockXHR>;
    beforeEach(() => { mock = makeMockXHR(); vi.stubGlobal('XMLHttpRequest', mock.MockXHR); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('submitFeedback returns false without making a network call', async () => {
        const client = makeDirectClient();
        const ok = await client.submitFeedback({ rating: 'up' });
        expect(ok).toBe(false);
        expect(mock.getInstance()).toBeNull();
    });

    it('saveHistory resolves without making a network call', async () => {
        const client = makeDirectClient();
        await client.saveHistory({ id: 'x', ts: '', viewerUserKey: 'u' });
        expect(mock.getInstance()).toBeNull();
    });

    it('getHistory returns empty array without making a network call', async () => {
        const client = makeDirectClient();
        const out = await client.getHistory({});
        expect(out).toEqual([]);
        expect(mock.getInstance()).toBeNull();
    });

    it('evaluateConfidence does nothing in direct mode', () => {
        const client = makeDirectClient();
        let phase1Called = false;
        client.evaluateConfidence(
            { attachments: [], profileName: '', conversationId: null, question: '' },
            () => { phase1Called = true; }
        );
        expect(phase1Called).toBe(false);
        expect(mock.getInstance()).toBeNull();
    });
});
