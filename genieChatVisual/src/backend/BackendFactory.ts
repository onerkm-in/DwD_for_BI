/**
 * BackendFactory — IDEA-023 phase 3 dispatch layer.
 *
 * The visual no longer instantiates GenieClient directly. Callers ask the
 * factory for a backend and receive whichever adapter matches the config's
 * `connectionMode`. Today every mode resolves to GenieClient (it switches
 * internally on connectionMode); tomorrow this is where Bedrock / OpenAI /
 * Fabric / future-cloud-AI backends slot in.
 *
 * Adding a new backend in the future is a 3-step change:
 *   1. Add a `case "<mode>": return new BedrockBackend(config);` here
 *   2. Implement that backend file conforming to SingleSpaceBackend / SupervisorBackend
 *   3. Add the mode to the `connectionMode` union in settings.ts
 *
 * No visual.tsx changes needed — the factory contract returns AnyBackend
 * which has every method the visual already calls on GenieClient (plus
 * the Extras for proxy-only operations).
 *
 * Why we keep GenieClient as the dispatcher for `direct` / `proxy` /
 * `gateway` / `supervisor` / `azure-openai` / `bedrock` modes today:
 *   - GenieClient already implements all of these via its internal
 *     `connectionMode` switch. Splitting them into separate adapter
 *     files now would be a big bang refactor with no behaviour change.
 *   - Future commits can carve modes out of GenieClient one at a time
 *     (e.g. extract BedrockSingleSpaceBackend with a real implementation
 *     when IDEA-019 lands) without touching the factory's caller-side
 *     surface.
 */

import { GenieClient, GenieConfig } from "../genie";
import { AnyBackend, ConnectorKind } from "./BackendAdapter";

/**
 * Decide whether a config wants a single-space or supervisor connector.
 * Used by callers that need to know in advance (e.g. UI affordances that
 * differ between the two shapes).
 */
export function connectorKindFor(config: GenieConfig): ConnectorKind {
    return config.connectionMode === "supervisor" ? "supervisor" : "single-space";
}

/**
 * Create a backend adapter for the given config. The returned object
 * conforms to AnyBackend — the visual can call any of the SingleSpaceBackend,
 * SupervisorBackend, or BackendExtras methods on it without further
 * type narrowing for the current set of GenieClient-backed modes.
 */
export function createBackend(config: GenieConfig): AnyBackend {
    // Future per-mode dispatch slots in here. Today every mode resolves
    // to GenieClient because the modes share the same XHR plumbing and
    // connectionMode-driven branches.
    //
    // Example future expansion:
    //   if (config.connectionMode === "bedrock-direct") {
    //       return new BedrockBackend(config) as unknown as AnyBackend;
    //   }
    //   if (config.connectionMode === "openai-direct") {
    //       return new OpenAIBackend(config) as unknown as AnyBackend;
    //   }
    return new GenieClient(config) as unknown as AnyBackend;
}
