'use strict';

const express = require('express');
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

let azureIdentity = null;
try {
    azureIdentity = require('@azure/identity');
} catch {
    // @azure/identity not installed — PAT-only mode
}

const CONFIG_PATH = path.join(__dirname, 'config.json');

// Re-read config on every request so profile changes take effect without restart.
function cfg() {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

// ── In-memory conversation → context mapping ──────────────────────────────────
// Populated when a conversation starts so polling GETs can resolve the right
// space and profile even without a request body.
const conversationMap = new Map(); // conversationId → { spaceId, profileName }

function storeConversation(conversationId, spaceId, profileName) {
    if (conversationId) {
        conversationMap.set(String(conversationId), { spaceId, profileName });
    }
}

// ── Profile resolution ────────────────────────────────────────────────────────
function profileByName(name) {
    const c = cfg();
    if (!name) return c.profiles?.['default'] ? { profile: c.profiles['default'], name: 'default' } : null;
    const p = c.profiles?.[name] ?? null;
    return p ? { profile: p, name } : null;
}

function profileByHost(targetHost) {
    if (!targetHost) return null;
    const c = cfg();
    const needle = targetHost.replace(/\/$/, '').toLowerCase();
    return Object.values(c.profiles ?? {}).find(
        p => p.host.replace(/\/$/, '').toLowerCase() === needle
    ) ?? null;
}

// Returns { profile, name } or null.
function resolveProfile(body, query, headers) {
    const name = body?.assistantProfile || query?.assistantProfile;
    const byName = profileByName(name);
    if (byName) return byName;

    const byHost = profileByHost(headers?.['x-genie-target-host']);
    if (byHost) return { profile: byHost, name: 'host-matched' };

    return null;
}

// ── Token resolution ──────────────────────────────────────────────────────────
// Uses PAT if configured. Otherwise falls back to Azure Identity
// (Managed Identity / Service Principal / az login) to obtain an OAuth token.
const DATABRICKS_SCOPE = '2ff814a6-3304-4ab8-85cb-cd0e6f879c1d/.default'; // Databricks resource ID
let azureCredential = null;
const tokenCache = new Map(); // host → { token, expiresAt }

async function resolveToken(profile) {
    // If a PAT is explicitly configured, use it
    if (profile.token && profile.token.trim() && !profile.token.includes('YOUR_')) {
        return profile.token.trim();
    }

    // Try Azure Identity
    if (!azureIdentity) {
        throw new Error(
            'No access token configured and @azure/identity is not installed. '
            + 'Either set a PAT in config.json or run: npm install @azure/identity'
        );
    }

    const host = profile.host.replace(/\/$/, '').toLowerCase();
    const cached = tokenCache.get(host);
    if (cached && cached.expiresAt > Date.now() + 60000) {
        return cached.token;
    }

    if (!azureCredential) {
        azureCredential = new azureIdentity.DefaultAzureCredential();
        console.log('[auth] Using Azure Identity (DefaultAzureCredential) for token acquisition');
    }

    const accessToken = await azureCredential.getToken(DATABRICKS_SCOPE);
    tokenCache.set(host, {
        token: accessToken.token,
        expiresAt: accessToken.expiresOnTimestamp
    });
    console.log(`[auth] Acquired Azure token for ${host} (expires ${new Date(accessToken.expiresOnTimestamp).toISOString()})`);
    return accessToken.token;
}

// ── Databricks HTTP ───────────────────────────────────────────────────────────
function databricksRequest(profile, method, urlPath, body) {
    return new Promise(async (resolve, reject) => {
        let token;
        try {
            token = await resolveToken(profile);
        } catch (err) {
            return reject(err);
        }

        const base = profile.host.replace(/\/$/, '');
        let fullUrl;
        try {
            fullUrl = new URL(base + urlPath);
        } catch {
            return reject(new Error(`Invalid target URL: ${base + urlPath}`));
        }

        const isHttps = fullUrl.protocol === 'https:';
        const lib = isHttps ? https : http;
        const bodyStr = body ? JSON.stringify(body) : null;

        const options = {
            hostname: fullUrl.hostname,
            port: fullUrl.port || (isHttps ? 443 : 80),
            path: fullUrl.pathname + fullUrl.search,
            method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {})
            },
            timeout: 35000
        };

        const req = lib.request(options, resp => {
            const chunks = [];
            resp.on('data', c => chunks.push(c));
            resp.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf8');
                try {
                    const json = JSON.parse(raw);
                    if (resp.statusCode >= 200 && resp.statusCode < 300) {
                        resolve(json);
                    } else {
                        reject(new Error(`Databricks ${resp.statusCode}: ${raw.slice(0, 400)}`));
                    }
                } catch {
                    reject(new Error(`Non-JSON from Databricks (${resp.statusCode}): ${raw.slice(0, 200)}`));
                }
            });
        });

        req.on('error', reject);
        req.on('timeout', () => req.destroy(new Error('Databricks request timed out after 35s')));
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
}

// ── App ───────────────────────────────────────────────────────────────────────
const app = express();
app.use(express.json({ limit: '4mb' }));

// CORS — Power BI Desktop WebView requires permissive headers.
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Genie-Target-Host');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
    const c = cfg();
    res.json({ ok: true, profiles: Object.keys(c.profiles ?? {}), port: c.port });
});

// ── Capabilities (visual connection test) ─────────────────────────────────────
app.get('/assistant/capabilities', (req, res) => {
    const resolved = resolveProfile({}, req.query, req.headers);
    if (!resolved) return res.status(404).json({ error: 'No matching profile configured. Check config.json.' });
    res.json({ assistantProfile: req.query.assistantProfile || 'default', spaceId: resolved.profile.spaceId, ok: true });
});

// ── Home (welcome screen snapshot) ───────────────────────────────────────────
// Returns an empty payload so the visual falls back to its local home model.
// Extend this route to call an LLM or Genie to generate richer home content.
app.post('/assistant/home', (req, res) => {
    const resolved = resolveProfile(req.body, {}, req.headers);
    res.json({
        snapshot: [],
        risks: [],
        opportunities: [],
        changes: [],
        suggestedActions: [],
        generatedBy: 'proxy',
        assistantProfile: resolved?.name || 'default'
    });
});

// ── Start conversation ────────────────────────────────────────────────────────
app.post('/assistant/conversations/start', async (req, res) => {
    const resolved = resolveProfile(req.body, {}, req.headers);
    if (!resolved) return res.status(400).json({ error: 'No matching profile configured' });

    const { spaceId, content, contextText } = req.body;
    const targetSpaceId = spaceId || resolved.profile.spaceId;
    const fullContent = [contextText, content].filter(Boolean).join('\n\n');

    try {
        const data = await databricksRequest(
            resolved.profile, 'POST',
            `/api/2.0/genie/spaces/${targetSpaceId}/start-conversation`,
            { content: fullContent }
        );
        const convId = data.conversation_id ?? data.conversation?.id;
        storeConversation(convId, targetSpaceId, resolved.name);
        console.log(`[start] profile=${resolved.name} space=${targetSpaceId} conv=${convId}`);
        res.json(data);
    } catch (err) {
        console.error('[start-conversation]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ── Send message ──────────────────────────────────────────────────────────────
app.post('/assistant/conversations/:conversationId/messages', async (req, res) => {
    const { conversationId } = req.params;
    const resolved = resolveProfile(req.body, {}, req.headers);
    if (!resolved) return res.status(400).json({ error: 'No matching profile configured' });

    const stored = conversationMap.get(conversationId);
    const targetSpaceId = stored?.spaceId || req.body.spaceId || resolved.profile.spaceId;
    const { content, contextText } = req.body;
    const fullContent = [contextText, content].filter(Boolean).join('\n\n');

    try {
        const data = await databricksRequest(
            resolved.profile, 'POST',
            `/api/2.0/genie/spaces/${targetSpaceId}/conversations/${conversationId}/messages`,
            { content: fullContent }
        );
        storeConversation(conversationId, targetSpaceId, resolved.name);
        console.log(`[send] profile=${resolved.name} space=${targetSpaceId} conv=${conversationId}`);
        res.json(data);
    } catch (err) {
        console.error('[send-message]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ── Poll message status ───────────────────────────────────────────────────────
// The visual sends ?assistantProfile and ?spaceId as query params (see genie.ts)
// so this works even after a proxy restart clears the in-memory map.
app.get('/assistant/conversations/:conversationId/messages/:messageId', async (req, res) => {
    const { conversationId, messageId } = req.params;

    const stored = conversationMap.get(conversationId);
    const profileName = stored?.profileName || req.query.assistantProfile;
    const profile = profileByName(profileName) || profileByHost(req.headers['x-genie-target-host']);

    if (!profile) return res.status(400).json({ error: 'Cannot resolve profile for this conversation' });

    const targetSpaceId = stored?.spaceId || req.query.spaceId || profile.spaceId;

    try {
        const data = await databricksRequest(
            profile, 'GET',
            `/api/2.0/genie/spaces/${targetSpaceId}/conversations/${conversationId}/messages/${messageId}`
        );
        res.json(data);
    } catch (err) {
        console.error('[poll]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ── Feedback log ──────────────────────────────────────────────────────────────
app.post('/feedback', (req, res) => {
    try {
        const c = cfg();
        if (c.feedbackLog) {
            const safeName = path.basename(c.feedbackLog);
            const logPath = path.resolve(__dirname, safeName);
            fs.appendFileSync(logPath, JSON.stringify({ ts: new Date().toISOString(), ...req.body }) + '\n', 'utf8');
        }
    } catch (err) {
        console.warn('[feedback] log write failed:', err.message);
    }
    res.json({ ok: true });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const config = cfg();
const port = config.port || 8787;
app.listen(port, '127.0.0.1', () => {
    console.log(`\nGenie for Power BI proxy  →  http://localhost:${port}`);
    console.log(`Profiles     →  ${Object.keys(config.profiles ?? {}).join(', ')}`);
    console.log(`Auth         →  ${azureIdentity ? 'PAT + Azure Identity fallback' : 'PAT only (install @azure/identity for managed identity)'}`);
    console.log(`Health check →  http://localhost:${port}/health\n`);
});
