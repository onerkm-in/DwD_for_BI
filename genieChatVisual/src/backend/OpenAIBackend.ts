/**
 * OpenAIBackend — STUB for IDEA-019 + IDEA-023.
 *
 * Future SingleSpaceBackend implementation that talks to Azure OpenAI
 * Chat Completions (via the proxy's `/openai/*` routes).
 *
 * **Status:** not implemented. Calling any method throws. See BedrockBackend
 * for the same pattern + gating list.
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

const NOT_IMPLEMENTED = "OpenAIBackend is not yet implemented. See IDEA-019 in docs/FEEDBACK_TRACKER.md for the gating requirements.";

export class OpenAIBackend implements SingleSpaceBackend {
    constructor(_config: GenieConfig) {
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
        return Promise.resolve({ cards: [], suggestedQuestions: [], landingMessage: "" } as unknown as AssistantHomePayload);
    }
}
