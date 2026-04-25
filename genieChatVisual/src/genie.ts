/**
 * genie.ts - Databricks-native assistant client
 *
 * IMPORTANT: Uses XMLHttpRequest instead of fetch() because Power BI Desktop
 * custom visuals often block fetch() inside the sandboxed iframe while still
 * allowing XHR when WebAccess is declared in capabilities.json.
 */

export type UserMode = string;
export type AssistantIntent =
    | "performance"
    | "issue"
    | "risk"
    | "opportunity"
    | "drivers"
    | "leadership"
    | "scenario"
    | "summary";
export type OutputMode = "narrative" | "chart" | "table" | "sql" | "trace";

export type ConnectionMode = "auto" | "proxy" | "direct" | "gateway" | "azure-openai" | "bedrock" | "supervisor";

export interface GenieConfig {
    host: string;
    apiBaseUrl?: string;
    assistantProfile?: string;
    token: string;
    spaceId?: string;
    userMode?: UserMode;
    /** How the visual should reach Databricks. Defaults to "auto". */
    connectionMode?: ConnectionMode;
    /**
     * Optional SQL warehouse ID. When provided in direct mode the visual will
     * auto-start a stopped/terminated warehouse before sending questions, so
     * users aren't stuck waiting on "Statement is waiting for compute".
     */
    warehouseId?: string;
    /**
     * Optional shared secret sent to the proxy as X-Genie-Key. When the proxy
     * is configured to require it, missing/wrong values are rejected with 401.
     * Ignored in direct mode.
     */
    proxyKey?: string;
}

export interface AssistantAction {
    id: string;
    label: string;
    kind: "ask" | "mode";
    prompt?: string;
    intent?: AssistantIntent;
    viewMode?: OutputMode;
}

export interface AssistantHomeCard {
    label: string;
    value: string;
    detail?: string;
    tone?: "neutral" | "risk" | "opportunity";
}

export interface AssistantHomePayload {
    snapshot: AssistantHomeCard[];
    risks: string[];
    opportunities: string[];
    changes: string[];
    suggestedActions: AssistantAction[];
    generatedBy?: "proxy" | "local";
    assistantProfile?: string;
}

export interface AssistantRouteMeta {
    assistantProfile?: string;
    routedSpaceId?: string;
    routedIntent?: string;
    routeLabel?: string;
    source?: string;
    /** Metadata from supervisor agent explaining which spaces were queried */
    spaceResults?: Array<{
        profileName: string;
        ok: boolean;
        status: string;
    }>;
}

export interface GenieMessage {
    id: string;
    status: string;
    content?: string;
    sqlQuery?: string;
    queryResult?: { columns: string[]; rows: any[][] };
    error?: string;
    trace?: string[];
    route?: AssistantRouteMeta;
    suggestedActions?: AssistantAction[];
}

export interface GenieFeedbackPayload {
    conversationId?: string | null;
    messageId?: string | null;
    rating: "up" | "down";
    comment?: string;
    feedbackComment?: string;
    feedbackReason?: string;
    question?: string;
    answer?: string;
    sql?: string;
    trace?: string[];
    scope?: string;
    assistantProfile?: string;
    routeLabel?: string;
    viewerUserKey?: string;
    viewerRole?: string;
    spaceLabel?: string;
}

export interface GenieHistoryEntry {
    id: string;
    ts: string;
    viewerUserKey: string;
    viewerRole?: string;
    assistantProfile?: string;
    spaceLabel?: string;
    conversationId?: string | null;
    messageId?: string | null;
    question?: string;
    answer?: string;
    sql?: string;
    trace?: string[];
    rating?: "up" | "down";
    feedbackComment?: string;
    feedbackReason?: string;
    scope?: string;
    routeLabel?: string;
}

export interface GenieHistoryPayload {
    viewerUserKey?: string;
    viewerRole?: string;
    includeAll?: boolean;
    assistantProfile?: string;
    limit?: number;
}

export type ConfidenceLevel = "high" | "medium" | "low";

export interface ConfidenceResult {
    score: number;
    level: ConfidenceLevel;
    signals: string[];
    businessReason?: string;
}

export interface ConfidenceRequest {
    attachments: any[];
    profileName: string;
    conversationId: string | null;
    question: string;
}

interface ConversationStartResult {
    conversationId: string;
    messageId: string;
    route?: AssistantRouteMeta;
}

interface SendOptions {
    intent?: AssistantIntent;
    contextText?: string;
}

export class GenieClient {
    private config: GenieConfig;
    private activeXhrs: XMLHttpRequest[] = [];

    constructor(config: GenieConfig) {
        this.config = config;
    }

    public cancel(): void {
        this.activeXhrs.forEach(xhr => xhr.abort());
        this.activeXhrs = [];
    }

    private isSupervisorMode(): boolean {
        return this.config.connectionMode === "supervisor";
    }

    private getBaseUrl(): string {
        const base = (this.config.apiBaseUrl || "").replace(/\/$/, "");
        if (this.isSupervisorMode()) {
            return `${base}/supervisor`;
        }
        return `${base}/assistant`;
    }

    private request<T>(method: string, path: string, body?: any): Promise<T> {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            this.activeXhrs.push(xhr);
            
            const url = `${this.getBaseUrl()}${path}`;
            xhr.open(method, url, true);
            xhr.setRequestHeader("Content-Type", "application/json");
            
            if (this.config.proxyKey) {
                xhr.setRequestHeader("X-Genie-Key", this.config.proxyKey);
            }
            if (this.config.assistantProfile) {
                xhr.setRequestHeader("X-Assistant-Profile", this.config.assistantProfile);
            }

            xhr.onreadystatechange = () => {
                if (xhr.readyState === 4) {
                    this.activeXhrs = this.activeXhrs.filter(x => x !== xhr);
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try {
                            resolve(JSON.parse(xhr.responseText));
                        } catch (e) {
                            reject(new Error("Failed to parse response"));
                        }
                    } else {
                        try {
                            const error = JSON.parse(xhr.responseText);
                            reject(new Error(error.error || `Request failed with status ${xhr.status}`));
                        } catch (e) {
                            reject(new Error(`Request failed with status ${xhr.status}`));
                        }
                    }
                }
            };

            xhr.onerror = () => {
                this.activeXhrs = this.activeXhrs.filter(x => x !== xhr);
                reject(new Error("Network error"));
            };

            xhr.send(body ? JSON.stringify(body) : null);
        });
    }

    public async testConnection(): Promise<{ ok: boolean; detail: string }> {
        try {
            if (this.isSupervisorMode()) {
                const data = await this.request<any>("GET", "/health");
                return { ok: true, detail: `Connected to Supervisor Agent: ${data.agentName ?? "Supervisor"} (profile: ${data.profile ?? "supervisor"}).` };
            }
            const profile = this.config.assistantProfile || "default";
            const data = await this.request<any>("GET", `/capabilities?assistantProfile=${encodeURIComponent(profile)}`);
            return { ok: true, detail: `Connected. Profile: ${data.assistantProfile ?? profile}.` };
        } catch (err: any) {
            const msg: string = err?.message ?? String(err);
            if (msg.includes("Network error")) {
                return { ok: false, detail: "Power BI Desktop blocked the request. Check WebAccess permissions in capabilities.json." };
            }
            return { ok: false, detail: msg };
        }
    }

    public async getHome(context: any): Promise<AssistantHomePayload> {
        return this.request<AssistantHomePayload>("POST", "/home", context);
    }

    private normalizeConversationResult(raw: any): ConversationStartResult {
        return {
            conversationId: raw.conversationId || raw.conversation_id || raw.conversation?.id || "",
            messageId:      raw.messageId      || raw.message_id      || raw.message?.id      || raw.id || "",
            route:          raw.route          || raw.assistant_meta  || undefined
        };
    }

    public async startConversation(request: any, options?: SendOptions): Promise<ConversationStartResult> {
        // request may be a plain string (from buildGenieRequest) or an object
        const base = typeof request === "string" ? { content: request } : { ...request };
        const body = {
            ...base,
            intent: options?.intent,
            contextText: options?.contextText,
            assistantProfile: this.config.assistantProfile,
            spaceId: this.config.spaceId
        };
        const raw = await this.request<any>("POST", "/conversations/start", body);
        const normalized = this.normalizeConversationResult(raw);
        // Supervisor responses are synchronous (COMPLETED on start).
        // Pack the full response into messageId so waitForMessageWithProgress
        // can unpack it immediately without polling.
        if (this.isSupervisorMode() && raw.status === "COMPLETED") {
            normalized.messageId = JSON.stringify(raw);
        }
        return normalized;
    }

    public async sendMessage(conversationId: string, request: any, options?: SendOptions): Promise<ConversationStartResult> {
        const base = typeof request === "string" ? { content: request } : { ...request };
        const body = {
            ...base,
            intent: options?.intent,
            contextText: options?.contextText,
            assistantProfile: this.config.assistantProfile,
            spaceId: this.config.spaceId
        };
        const raw = await this.request<any>("POST", `/conversations/${conversationId}/messages`, body);
        const normalized = this.normalizeConversationResult(raw);
        if (this.isSupervisorMode() && raw.status === "COMPLETED") {
            normalized.messageId = JSON.stringify(raw);
        }
        return normalized;
    }

    public async waitForMessageWithProgress(
        conversationId: string,
        messageId: string,
        onProgress?: (status: string) => void
    ): Promise<GenieMessage> {
        // If messageId is a full JSON payload (common in supervisor/sync modes), parse it immediately
        if (messageId && messageId.startsWith("{")) {
            try {
                const parsed = JSON.parse(messageId);
                if (parsed.status === "COMPLETED" || parsed.status === "FAILED") {
                    return parsed;
                }
            } catch (e) {
                // Not a JSON payload, proceed to polling
            }
        }

        const poll = async (): Promise<GenieMessage> => {
            const res = await this.request<GenieMessage>("GET", `/conversations/${conversationId}/messages/${messageId}?assistantProfile=${this.config.assistantProfile || ""}&spaceId=${this.config.spaceId || ""}`);
            if (onProgress) onProgress(res.status);
            
            if (res.status === "COMPLETED" || res.status === "FAILED" || res.status === "CANCELLED") {
                return res;
            }
            
            await new Promise(r => setTimeout(r, 2000));
            return poll();
        };

        return poll();
    }

    public async submitFeedback(payload: GenieFeedbackPayload): Promise<boolean> {
        try {
            await this.request<any>("POST", "/feedback", payload);
            return true;
        } catch (e) {
            return false;
        }
    }

    public async saveHistory(entry: GenieHistoryEntry): Promise<void> {
        await this.request<any>("POST", "/history", entry);
    }

    public async getHistory(payload: GenieHistoryPayload): Promise<GenieHistoryEntry[]> {
        const query = `?viewerUserKey=${encodeURIComponent(payload.viewerUserKey || "")}&includeAll=${!!payload.includeAll}&limit=${payload.limit || 50}&assistantProfile=${encodeURIComponent(payload.assistantProfile || "")}`;
        return this.request<GenieHistoryEntry[]>("GET", `/history${query}`);
    }

    // Fires after the answer renders — never blocks the answer.
    // Calls POST /confidence and reads the NDJSON stream: Phase 1 (structural
    // score, sync) followed by Phase 2 (business reason, async LLM follow-up).
    // onPhase1 fires immediately with score+level; onPhase2 fires when the LLM
    // reason arrives. Both callbacks are optional.
    public evaluateConfidence(
        payload: ConfidenceRequest,
        onPhase1: (result: ConfidenceResult) => void,
        onPhase2?: (result: ConfidenceResult) => void
    ): void {
        const base = (this.config.apiBaseUrl || "").replace(/\/$/, "");
        const url = `${base}/confidence`;

        const xhr = new XMLHttpRequest();
        this.activeXhrs.push(xhr);
        xhr.open("POST", url, true);
        xhr.setRequestHeader("Content-Type", "application/json");
        if (this.config.token) xhr.setRequestHeader("Authorization", `Bearer ${this.config.token}`);

        let phase1Result: ConfidenceResult | null = null;
        let byteOffset = 0;

        xhr.onreadystatechange = () => {
            // LOADING (3) fires repeatedly as chunks arrive
            if (xhr.readyState < 3) return;

            const chunk = xhr.responseText.slice(byteOffset);
            byteOffset = xhr.responseText.length;

            for (const line of chunk.split("\n")) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                try {
                    const parsed = JSON.parse(trimmed);
                    if (parsed.phase === 1) {
                        phase1Result = {
                            score: parsed.score,
                            level: parsed.level,
                            signals: parsed.signals || [],
                        };
                        onPhase1(phase1Result);
                    } else if (parsed.phase === 2 && phase1Result && onPhase2) {
                        onPhase2({ ...phase1Result, businessReason: parsed.businessReason });
                    }
                } catch { /* partial chunk — wait for next firing */ }
            }
        };

        xhr.onerror = () => { /* confidence failure is silent */ };

        xhr.send(JSON.stringify(payload));
    }
}
