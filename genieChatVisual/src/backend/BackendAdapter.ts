/**
 * BackendAdapter — Session 53 spike for IDEA-023.
 *
 * Purpose: define a connector-agnostic interface so the visual can talk to
 * any analytics backend (Databricks Genie today, Azure OpenAI / AWS Bedrock
 * tomorrow) through the same surface. The product vision is plug-and-play:
 * an author drops in a connector + credentials and the AI Insights / Chat
 * tabs work without any visual code change.
 *
 * Two connector shapes match how the existing code is organised:
 *
 *   SingleSpaceBackend  — one upstream backend (one Genie space, one
 *                         OpenAI deployment, one Bedrock model). The visual
 *                         orchestrates the multi-stage Insights pipeline
 *                         by issuing N sequential conversations to this
 *                         backend.
 *
 *   SupervisorBackend   — server-side orchestrator that fans out to multiple
 *                         SingleSpaceBackends and returns ONE synthesized
 *                         answer per conversation. The visual issues the
 *                         same call shape but receives a pre-merged result.
 *
 * **Current state (Session 53):** GenieClient in `../genie.ts` already
 * implements both shapes (Direct / Proxy / Supervisor / Gateway / Azure
 * OpenAI / Bedrock connection modes via `connectionMode` discriminator).
 * This file extracts the contract those public methods conform to so:
 *   - future connectors can ship as separate files without touching genie.ts
 *   - the visual can type-check against the interface, not the concrete class
 *   - we can stub / mock backends in tests
 *
 * **Migration plan:**
 *   1. (this commit) Add the interface + stub files. No runtime change.
 *   2. (next session) Make GenieClient `implements SingleSpaceBackend` /
 *      `SupervisorBackend` so the compiler enforces conformance.
 *   3. (next session) Wire a BackendFactory that picks the right adapter
 *      based on `connectionMode` instead of GenieClient's internal switching.
 *   4. (later) Implement BedrockBackend / OpenAIBackend / FabricBackend as
 *      separate files conforming to the same interface.
 *
 * **Why we don't refactor GenieClient now:** the existing class works,
 * tests cover it (via vitest), and a big-bang refactor under live testing
 * pressure would risk regressions. The interface lets future connectors
 * land alongside the Genie one rather than replacing it.
 */

import {
    AssistantIntent,
    AssistantHomePayload,
    AssistantProfileMetadata,
    ConfidenceRequest,
    ConfidenceResult,
    GenieFeedbackPayload,
    GenieHistoryEntry,
    GenieHistoryPayload,
    GenieMessage,
    InsightsConfigSuggestion,
    ProxyHealthInfo,
    SupervisorStreamCallbacks,
    SupervisorStreamResult,
    UserMode,
} from "../genie";

/**
 * Result of starting or continuing a conversation. Backends MUST normalize
 * to this shape regardless of upstream API. For supervisor responses that
 * are synchronous (return a final answer on start), the synthesized result
 * is JSON-packed into messageId so the visual's polling loop can unpack
 * without an extra round-trip.
 */
export interface ConversationResult {
    conversationId: string;
    messageId: string;
    /** Optional route metadata describing which downstream backend(s) handled the request (supervisor connectors). */
    route?: { type: string; profile?: string; spaces?: string[] };
}

export interface ConversationOptions {
    intent?: AssistantIntent;
    /** PBI DataView-derived context (dimensions, measures, filter values, governance posture). */
    contextText?: string;
}

/** Pluggable progress callback invoked once per poll interval. */
export interface ProgressCallback {
    (status: { state: string; detail?: string; pollCount: number; elapsedMs: number }): void;
}

export interface WaitOptions {
    pollIntervalMs?: number;
    timeoutMs?: number;
    onProgress?: ProgressCallback;
}

/**
 * SINGLE-SPACE CONNECTOR — one upstream backend. The visual orchestrates
 * multi-stage Insights pipelines by issuing N sequential calls.
 *
 * Implemented today by GenieClient when `connectionMode` is one of:
 *   - "proxy" (route through UniBridge proxy)
 *   - "direct" (browser → Databricks REST with PAT, dev only)
 *   - "gateway" (Databricks AI Gateway / MCP — wired but not end-to-end)
 *   - "azure-openai" (proxy → Azure OpenAI Chat Completions)
 *   - "bedrock" (proxy → AWS Bedrock RetrieveAndGenerate)
 *
 * Future SingleSpaceBackend implementations can sit in their own file
 * (e.g. `BedrockBackend.ts`) and be selected by a BackendFactory.
 */
export interface SingleSpaceBackend {
    /** Start a new conversation thread. Returns conversation + first message ID. */
    startConversation(request: string | { content: string }, options?: ConversationOptions): Promise<ConversationResult>;
    /** Continue an existing conversation thread. */
    sendMessage(conversationId: string, request: string | { content: string }, options?: ConversationOptions): Promise<ConversationResult>;
    /** Poll until the message reaches a terminal state (COMPLETED / FAILED / CANCELLED). */
    waitForMessageWithProgress(conversationId: string, messageId: string, options?: WaitOptions): Promise<GenieMessage>;
    /** Abort all in-flight requests. */
    cancel(): void;
    /** Cheap connectivity probe — usually a /health-style call. */
    testConnection(): Promise<{ ok: boolean; detail: string }>;
    /** End-to-end probe — small known-answer query. */
    testQuestion(question?: string): Promise<{ ok: boolean; detail: string }>;
    /** Optional: fetch suggested questions / capability cards (Genie home payload). Implementations that don't support this should resolve to an empty payload. */
    getHome(context: unknown): Promise<AssistantHomePayload>;
}

/**
 * SUPERVISOR CONNECTOR — server-side orchestrator that fans out to multiple
 * upstream backends and returns one synthesized answer per conversation.
 *
 * Implemented today by GenieClient when `connectionMode === "supervisor"`,
 * routing to the proxy's `/supervisor/*` endpoints which run a Mosaic AI
 * meta-agent that calls multiple Genie spaces.
 *
 * Future SupervisorBackend implementations could route to:
 *   - A custom Bedrock Agent that orchestrates other Bedrock models
 *   - Azure AI Foundry's Agent service
 *   - A homegrown LangGraph / LlamaIndex orchestrator
 */
export interface SupervisorBackend extends Omit<SingleSpaceBackend, "getHome"> {
    /** Streaming variant — receive per-helper progress events as the supervisor fans out. */
    startSupervisorStream(content: string, options: ConversationOptions, callbacks: SupervisorStreamCallbacks): Promise<SupervisorStreamResult>;
    /** List of downstream profiles/spaces this supervisor can route to. */
    getProfiles(): Promise<AssistantProfileMetadata[]>;
}

/**
 * EXTRAS — capabilities optional for any backend. Most are proxy-only
 * (feedback log, history persistence, confidence evaluation). Direct mode
 * and pure cloud-AI backends silently no-op these.
 */
export interface BackendExtras {
    submitFeedback?(payload: GenieFeedbackPayload): Promise<boolean>;
    saveHistory?(entry: GenieHistoryEntry): Promise<void>;
    getHistory?(payload: GenieHistoryPayload): Promise<GenieHistoryEntry[]>;
    evaluateConfidence?(req: ConfidenceRequest): Promise<ConfidenceResult>;
    suggestInsightsConfig?(args: { dims: string[]; meas: string[]; sampleRows?: unknown; userMode?: UserMode }): Promise<InsightsConfigSuggestion>;
    checkProxyHealth?(): Promise<ProxyHealthInfo>;
}

/** Convenience union — any backend the visual can talk to. */
export type AnyBackend = (SingleSpaceBackend | SupervisorBackend) & BackendExtras;

/**
 * Connector kind discriminator. Used by future BackendFactory to pick
 * the right implementation. The current `connectionMode` enum in
 * `settings.ts` MAPS into this:
 *   "proxy" / "direct" / "azure-openai" / "bedrock" / "gateway" → "single-space"
 *   "supervisor" → "supervisor"
 */
export type ConnectorKind = "single-space" | "supervisor";
