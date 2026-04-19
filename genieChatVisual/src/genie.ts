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

export interface GenieConfig {
    host: string;
    apiBaseUrl?: string;
    assistantProfile?: string;
    token: string;
    spaceId?: string;
    userMode?: UserMode;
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
    question?: string;
    answer?: string;
    sql?: string;
    trace?: string[];
    scope?: string;
    assistantProfile?: string;
    routeLabel?: string;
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
    private host: string;
    private apiBaseUrl: string;
    private assistantProfile: string;
    private token: string;
    private spaceId: string;
    private userMode: UserMode;

    constructor(config: GenieConfig) {
        this.host = config.host.replace(/\/$/, "");
        this.apiBaseUrl = (config.apiBaseUrl ?? "").replace(/\/$/, "");
        this.assistantProfile = (config.assistantProfile ?? "").trim();
        this.token = config.token;
        this.spaceId = (config.spaceId ?? "").trim();
        this.userMode = config.userMode ?? "manager";
    }

    private isProxyMode(): boolean {
        return this.apiBaseUrl.length > 0;
    }

    private genieBaseUrl(): string {
        const root = this.apiBaseUrl || this.host;
        return `${root}/api/2.0/genie/spaces/${this.spaceId}`;
    }

    private assistantBaseUrl(): string {
        return `${this.apiBaseUrl}/assistant`;
    }

    private request(method: "GET" | "POST", url: string, body?: object): Promise<any> {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open(method, url, true);
            if (this.apiBaseUrl && this.host) {
                xhr.setRequestHeader("X-Genie-Target-Host", this.host);
            }
            if (this.token.trim()) {
                xhr.setRequestHeader("Authorization", `Bearer ${this.token}`);
            }
            xhr.setRequestHeader("Content-Type", "application/json");
            xhr.timeout = 30000;

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        resolve(JSON.parse(xhr.responseText));
                    } catch {
                        resolve({ raw: xhr.responseText });
                    }
                    return;
                }

                reject(new Error(
                    `Databricks API returned ${xhr.status}: ${xhr.responseText.substring(0, 300)}`
                ));
            };

            xhr.onerror = () => {
                reject(new Error(
                    "Power BI Desktop blocked the browser request before Databricks returned an HTTP response. " +
                    "This is usually a custom-visual WebAccess, TLS, proxy, or CORS/preflight restriction rather than a bad assistant profile. " +
                    "If the host is reachable outside Power BI, use a backend proxy/service instead of direct browser calls."
                ));
            };

            xhr.ontimeout = () => {
                reject(new Error("Request timed out after 30 seconds. Check your network and Databricks host URL."));
            };

            xhr.send(body ? JSON.stringify(body) : null);
        });
    }

    async testConnection(): Promise<{ ok: boolean; detail: string }> {
        try {
            if (this.isProxyMode()) {
                const data = await this.request(
                    "GET",
                    `${this.assistantBaseUrl()}/capabilities?assistantProfile=${encodeURIComponent(this.assistantProfile || "default")}`
                );
                return {
                    ok: true,
                    detail: `Connected through assistant profile ${(data.assistantProfile ?? this.assistantProfile) || "default"}.`
                };
            }

            const data = await this.request("GET", `${this.genieBaseUrl()}/conversations`);
            return {
                ok: true,
                detail: `Connected. ${(data.conversations || []).length} existing conversation(s) found.`
            };
        } catch (err: any) {
            return { ok: false, detail: err?.message ?? "Unknown error" };
        }
    }

    async getHome(reportContext: unknown): Promise<AssistantHomePayload | null> {
        if (!this.isProxyMode()) {
            return null;
        }

        return this.request("POST", `${this.assistantBaseUrl()}/home`, {
            assistantProfile: this.assistantProfile,
            userMode: this.userMode,
            spaceId: this.spaceId,
            reportContext
        });
    }

    async startConversation(content: string, options?: SendOptions): Promise<ConversationStartResult> {
        if (this.isProxyMode()) {
            const data = await this.request("POST", `${this.assistantBaseUrl()}/conversations/start`, {
                assistantProfile: this.assistantProfile,
                userMode: this.userMode,
                spaceId: this.spaceId,
                content,
                intent: options?.intent,
                contextText: options?.contextText
            });
            return this.parseConversationResult(data);
        }

        const data = await this.request("POST", `${this.genieBaseUrl()}/start-conversation`, { content });
        return this.parseConversationResult(data);
    }

    async sendMessage(conversationId: string, content: string, options?: SendOptions): Promise<ConversationStartResult> {
        if (this.isProxyMode()) {
            const data = await this.request(
                "POST",
                `${this.assistantBaseUrl()}/conversations/${conversationId}/messages`,
                {
                    assistantProfile: this.assistantProfile,
                    userMode: this.userMode,
                    content,
                    intent: options?.intent,
                    contextText: options?.contextText
                }
            );
            return this.parseConversationResult({ ...data, conversation_id: conversationId });
        }

        const data = await this.request(
            "POST",
            `${this.genieBaseUrl()}/conversations/${conversationId}/messages`,
            { content }
        );
        return this.parseConversationResult({ ...data, conversation_id: conversationId });
    }

    async waitForMessageWithProgress(
        conversationId: string,
        messageId: string,
        onProgress?: (status: string, raw: any) => void
    ): Promise<GenieMessage> {
        const maxAttempts = 40;
        for (let i = 0; i < maxAttempts; i++) {
            await sleep(1500);
            try {
                const pollUrl = this.isProxyMode()
                    ? `${this.assistantBaseUrl()}/conversations/${conversationId}/messages/${messageId}` +
                      `?assistantProfile=${encodeURIComponent(this.assistantProfile)}&spaceId=${encodeURIComponent(this.spaceId)}`
                    : `${this.genieBaseUrl()}/conversations/${conversationId}/messages/${messageId}`;
                const data = await this.request("GET", pollUrl);

                const status: string = (data.status ?? "").toUpperCase();
                onProgress?.(status, data);
                if (status === "COMPLETED" || status === "FAILED" || status === "CANCELLED") {
                    return this.parseMessage(data);
                }
            } catch {
                // Ignore transient polling failures and continue waiting.
            }
        }

        throw new Error("Genie response timed out after 60 seconds.");
    }

    async submitFeedback(payload: GenieFeedbackPayload): Promise<boolean> {
        if (!this.apiBaseUrl) {
            return false;
        }

        await this.request("POST", `${this.apiBaseUrl}/feedback`, payload);
        return true;
    }

    private parseConversationResult(data: any): ConversationStartResult {
        return {
            conversationId: data.conversation_id ?? data.conversation?.id ?? "",
            messageId: data.message_id ?? data.message?.id ?? data.id ?? "",
            route: parseRouteMeta(data)
        };
    }

    private parseMessage(data: any): GenieMessage {
        const msg: GenieMessage = {
            id: data.id ?? data.message_id ?? "",
            status: data.status ?? "UNKNOWN",
            trace: data.assistant_meta?.trace ?? data.trace,
            route: parseRouteMeta(data),
            suggestedActions: data.suggested_actions ?? data.assistant_meta?.suggestedActions
        };

        if (data.attachments) {
            for (const att of data.attachments) {
                if (att.text?.content) {
                    msg.content = att.text.content;
                }
                if (att.query?.query) {
                    msg.sqlQuery = att.query.query;
                }
                if (att.query?.result?.data_table && att.query?.result?.columns) {
                    msg.queryResult = {
                        columns: att.query.result.columns.map((c: any) => c.name || c),
                        rows: att.query.result.data_table
                    };
                }
            }
        }

        if (!msg.content && data.content) {
            msg.content = data.content;
        }

        if (!msg.queryResult && data.query_result?.rows && data.query_result?.columns) {
            msg.queryResult = {
                columns: data.query_result.columns,
                rows: data.query_result.rows
            };
        }

        if (!msg.sqlQuery && data.sql_query) {
            msg.sqlQuery = data.sql_query;
        }

        if (data.status === "FAILED") {
            msg.error = data.error ?? "Genie returned an error.";
        }

        return msg;
    }
}

function parseRouteMeta(data: any): AssistantRouteMeta | undefined {
    const raw = data.assistant_meta ?? data.route ?? {};
    if (!raw || Object.keys(raw).length === 0) {
        return undefined;
    }

    return {
        assistantProfile: raw.assistantProfile ?? raw.assistant_profile,
        routedSpaceId: raw.routedSpaceId ?? raw.routed_space_id ?? raw.spaceId,
        routedIntent: raw.routedIntent ?? raw.routed_intent,
        routeLabel: raw.routeLabel ?? raw.route_label,
        source: raw.source
    };
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}
