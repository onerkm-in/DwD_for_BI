/**
 * BedrockBackend — STUB for IDEA-019 + IDEA-023.
 *
 * Future SingleSpaceBackend implementation that talks to AWS Bedrock
 * (via the proxy's `/bedrock/*` routes which today proxy RetrieveAndGenerate
 * calls to Bedrock Knowledge Bases).
 *
 * **Status:** not implemented. Calling any method throws. Wired only as a
 * placeholder so the BackendFactory pattern has a concrete shape to slot
 * the real implementation into later.
 *
 * **What's needed to ship this:**
 *   1. Real AWS credentials in proxy/config.json (or env vars)
 *   2. A Bedrock Knowledge Base configured with the same data the visual
 *      currently asks Genie about
 *   3. Adapt the proxy's `/bedrock/conversations/start` to return a
 *      Genie-shaped envelope (conversation_id, message_id, attachments[])
 *      so the visual's existing render path works without changes
 *   4. Replace the constructor body below with real wiring
 *   5. Add vitest cases (envelope round-trip, error mapping, retry)
 */

import {
    AssistantHomePayload,
    GenieConfig,
    GenieMessage,
} from "../genie";
import {
    ConversationOptions,
    ConversationResult,
    SingleSpaceBackend,
    WaitOptions,
} from "./BackendAdapter";

const NOT_IMPLEMENTED = "BedrockBackend is not yet implemented. See IDEA-019 in docs/FEEDBACK_TRACKER.md for the gating requirements.";

export class BedrockBackend implements SingleSpaceBackend {
    constructor(_config: GenieConfig) {
        // Constructor accepts the same shape as GenieClient so the future
        // BackendFactory can pick this without any caller change.
        throw new Error(NOT_IMPLEMENTED);
    }
    startConversation(_request: string | { content: string }, _options?: ConversationOptions): Promise<ConversationResult> {
        return Promise.reject(new Error(NOT_IMPLEMENTED));
    }
    sendMessage(_conversationId: string, _request: string | { content: string }, _options?: ConversationOptions): Promise<ConversationResult> {
        return Promise.reject(new Error(NOT_IMPLEMENTED));
    }
    waitForMessageWithProgress(_conversationId: string, _messageId: string, _options?: WaitOptions): Promise<GenieMessage> {
        return Promise.reject(new Error(NOT_IMPLEMENTED));
    }
    cancel(): void { /* no-op until implemented */ }
    testConnection(): Promise<{ ok: boolean; detail: string }> {
        return Promise.resolve({ ok: false, detail: NOT_IMPLEMENTED });
    }
    testQuestion(_question?: string): Promise<{ ok: boolean; detail: string }> {
        return Promise.resolve({ ok: false, detail: NOT_IMPLEMENTED });
    }
    getHome(_context: unknown): Promise<AssistantHomePayload> {
        // Bedrock has no equivalent of Genie home payload; resolve to empty.
        return Promise.resolve({ cards: [], suggestedQuestions: [], landingMessage: "" } as unknown as AssistantHomePayload);
    }
}
