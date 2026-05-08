/**
 * setupWizard.test.tsx — Wave 32 Phase 1
 *
 * Five-test suite covering the structural skeleton + state machine + mount
 * gating for the first-time setup wizard. Real validate-flow / persistence
 * round-trip tests land in Phase 2 alongside the live `genie.ts` probes.
 *
 * Coverage map:
 *   1. Zero-config shows the wizard           → shouldShowWizard predicate
 *   2. Partial-config skips to Setup          → predicate edge case
 *   3. Dismissed flag respected               → predicate hard stop
 *   4. Skip transitions back to Setup         → onSkip callback fires
 *   5. Full happy-path advances through 4     → reducer + render snapshot
 *
 * Tests use the pure reducer where possible; only the gating + skip + happy
 * path tests render the component (via react-dom/client + act). This keeps
 * test runtime negligible — no fake timers needed for the validate stub
 * because we override onValidate with a synchronous resolved Promise.
 */

import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";

import {
    SetupWizard,
    shouldShowWizard,
    wizardReducer,
    INITIAL_WIZARD_STATE,
    WIZARD_BACKENDS,
    WizardState,
    WizardValidationResult,
    // Phase 2 exports
    draftFromSettings,
    inferFailureHint,
    WIZARD_FIELD_KEYS,
    WIZARD_CONNECTOR_REGISTRY
} from "../src/setupWizard";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mount(ui: React.ReactElement): { container: HTMLDivElement; root: Root; unmount: () => void } {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
        root.render(ui);
    });
    return {
        container,
        root,
        unmount: () => {
            act(() => {
                root.unmount();
            });
            container.remove();
        }
    };
}

// Resolves immediately so the wizard advances to "done" without a real timer.
const fastValidate = async (): Promise<WizardValidationResult> => ({
    connectivity: "pass",
    question: "pass",
    detail: "test"
});

// ─── 1. Zero-config shows the wizard ──────────────────────────────────────────

describe("shouldShowWizard — gating", () => {
    it("zero-config visual shows the wizard", () => {
        const settings = { wizardDismissed: false, host: "", token: "", spaceId: "" };
        const activeGenieConfig = { host: "", token: "", spaceId: "" };
        expect(shouldShowWizard(settings, activeGenieConfig)).toBe(true);
    });

    // ─── 2. Partial-config skips to Setup ────────────────────────────────────

    it("partial-config (host+token already set) skips the wizard so the author keeps their progress", () => {
        // Spec: "Existing configured visuals never see the wizard." The
        // belt-and-braces clause inside shouldShowWizard means a half-set
        // visual (host + token but no spaceId) goes to the legacy SetupPanel.
        const settings = {
            wizardDismissed: false,
            host: "adb-1234.azuredatabricks.net",
            token: "dapi-test-token",
            spaceId: ""
        };
        const activeGenieConfig = { host: settings.host, token: settings.token, spaceId: "" };
        expect(shouldShowWizard(settings, activeGenieConfig)).toBe(false);
    });

    // ─── 3. Dismissed flag respected ─────────────────────────────────────────

    it("wizardDismissed=true hard-stops the wizard even with zero config", () => {
        const settings = { wizardDismissed: true, host: "", token: "", spaceId: "" };
        const activeGenieConfig = { host: "", token: "", spaceId: "" };
        expect(shouldShowWizard(settings, activeGenieConfig)).toBe(false);
    });

    it("fully-configured visual (spaceId set) skips the wizard", () => {
        const settings = {
            wizardDismissed: false,
            host: "adb-1234.azuredatabricks.net",
            token: "dapi-test-token",
            spaceId: "01ef0123abcd"
        };
        const activeGenieConfig = { host: settings.host, token: settings.token, spaceId: settings.spaceId };
        expect(shouldShowWizard(settings, activeGenieConfig)).toBe(false);
    });
});

// ─── 4. Skip callback ─────────────────────────────────────────────────────────

describe("SetupWizard — Skip path", () => {
    it("clicking Skip fires onSkip exactly once so the host can persist wizardDismissed=true", () => {
        const onSkip = vi.fn();
        const onCommit = vi.fn();
        const handle = mount(
            <SetupWizard onCommit={onCommit} onSkip={onSkip} onValidate={fastValidate} />
        );

        const skipBtn = handle.container.querySelector('[data-action="skip"]') as HTMLButtonElement | null;
        expect(skipBtn, "Skip button must render in the wizard header").not.toBeNull();
        act(() => {
            skipBtn!.click();
        });

        expect(onSkip).toHaveBeenCalledTimes(1);
        expect(onCommit).not.toHaveBeenCalled();
        handle.unmount();
    });
});

// ─── 5. Full happy path through all 4 steps ───────────────────────────────────

describe("SetupWizard — happy path", () => {
    it("walks Backend → Connect → Validate → Done and fires onCommit with the draft", async () => {
        const onCommit = vi.fn();
        const onSkip = vi.fn();
        const handle = mount(
            <SetupWizard onCommit={onCommit} onSkip={onSkip} onValidate={fastValidate} />
        );

        // Step 1 — Backend cards visible. Pick "direct" — Phase 2 wires the
        // Connect form to the connectorRegistry, and the direct descriptor's
        // required fields are host + token (spaceId + warehouseId are
        // optional in the registry but the test fills them anyway to exercise
        // the full draft round-trip).
        const cards = handle.container.querySelectorAll('[data-backend-id]');
        expect(cards.length, "all 5 backend cards must render").toBe(WIZARD_BACKENDS.length);
        const directCard = handle.container.querySelector('[data-backend-id="direct"]') as HTMLButtonElement;
        expect(directCard).not.toBeNull();
        act(() => { directCard.click(); });

        // Step 2 — Connect form visible with the direct backend's fields.
        // Next disabled until all REQUIRED fields are filled (host + token).
        const hostInput = handle.container.querySelector('[data-field="host"]') as HTMLInputElement;
        const tokenInput = handle.container.querySelector('[data-field="token"]') as HTMLInputElement;
        const spaceInput = handle.container.querySelector('[data-field="spaceId"]') as HTMLInputElement;
        expect(hostInput).not.toBeNull();
        expect(tokenInput).not.toBeNull();
        expect(spaceInput).not.toBeNull();

        const nextBtn = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(nextBtn.disabled, "Next must be disabled until required fields are filled").toBe(true);

        // Fill the required fields plus spaceId so the committed draft has
        // a populated space too. React's controlled-input round-trip needs
        // each change wrapped in act() so the reducer dispatch flushes
        // before we inspect the next render.
        const setInput = (input: HTMLInputElement, value: string) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
            setter.call(input, value);
            input.dispatchEvent(new Event("input", { bubbles: true }));
        };
        act(() => { setInput(hostInput, "adb-1234.azuredatabricks.net"); });
        act(() => { setInput(tokenInput, "dapi-test-token"); });
        act(() => { setInput(spaceInput, "01ef0123abcd"); });

        const nextBtn2 = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(nextBtn2.disabled, "Next must enable once required fields are filled").toBe(false);

        // Click Next → enters validate step and fires the (resolved) probe.
        await act(async () => {
            nextBtn2.click();
        });
        // Drain the resolved promise + the dispatch it triggers.
        await act(async () => { await Promise.resolve(); });

        // Step 4 — Done banner with the finish buttons (Wave 32 cycle 16
        // split the single "Open Chat" finish into two destination-aware
        // buttons: "Open AI Insights" + "Open Chat").
        const finishBtn = handle.container.querySelector('[data-action="finish-insights"]') as HTMLButtonElement | null;
        expect(finishBtn, "Finish (Open AI Insights) button must render once validation passes").not.toBeNull();

        act(() => { finishBtn!.click(); });
        expect(onCommit).toHaveBeenCalledTimes(1);
        const committedDraft = onCommit.mock.calls[0][0];
        expect(committedDraft).toMatchObject({
            connectionMode: "direct",
            host: "adb-1234.azuredatabricks.net",
            token: "dapi-test-token",
            spaceId: "01ef0123abcd"
        });
        expect(onSkip).not.toHaveBeenCalled();

        handle.unmount();
    });
});

// ─── Reducer micro-tests (bonus — keeps Phase 2 honest) ──────────────────────

describe("wizardReducer — pure state machine", () => {
    it("SELECT_BACKEND advances backend → connect and stamps the chosen mode", () => {
        const next = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_BACKEND", mode: "direct" });
        expect(next.step).toBe("connect");
        expect(next.draft.connectionMode).toBe("direct");
    });

    it("UPDATE_FIELD writes the field without changing step", () => {
        const seed: WizardState = {
            ...INITIAL_WIZARD_STATE,
            step: "connect",
            draft: { ...INITIAL_WIZARD_STATE.draft, connectionMode: "proxy" }
        };
        const next = wizardReducer(seed, { type: "UPDATE_FIELD", field: "host", value: "adb-1.net" });
        expect(next.draft.host).toBe("adb-1.net");
        expect(next.step).toBe("connect");
    });

    it("RUN_VALIDATION advances to done only on two passes", () => {
        const seed: WizardState = { ...INITIAL_WIZARD_STATE, step: "validate" };
        const passed = wizardReducer(seed, { type: "RUN_VALIDATION", result: { connectivity: "pass", question: "pass" } });
        expect(passed.step).toBe("done");
        const failed = wizardReducer(seed, { type: "RUN_VALIDATION", result: { connectivity: "fail", question: "pass" } });
        expect(failed.step).toBe("validate");
    });
});

// ─── Phase 2 — per-backend field rendering ────────────────────────────────────

describe("Phase 2 — per-backend field rendering (StepConnect)", () => {
    /**
     * The StepConnect form should ask only for the fields the chosen backend
     * actually needs. `direct` mode wants host + token + spaceId + warehouseId
     * (per the connectorRegistry's DIRECT_DESCRIPTOR), whereas `proxy` mode
     * wants apiBaseUrl + assistantProfile + proxyKey + spaceId + warehouseId.
     * The two backends' field counts must therefore differ — this test
     * exercises that contract end-to-end without depending on exact field
     * names (which the registry owns and may rebalance).
     */
    it("renders different field counts for different backends (proxy vs direct)", () => {
        const onCommit = vi.fn();
        const onSkip = vi.fn();

        // proxy backend — fields are apiBaseUrl + assistantProfile + proxyKey + spaceId + warehouseId
        const handleA = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={fastValidate}
                initialDraft={{ connectionMode: "proxy" }}
                initialStep="connect"
            />
        );
        const proxyForm = handleA.container.querySelector('[data-backend-mode="proxy"]') as HTMLDivElement;
        expect(proxyForm, "proxy form must render with backend-mode marker").not.toBeNull();
        const proxyCount = Number(proxyForm.getAttribute("data-field-count"));
        expect(proxyCount, "proxy descriptor declares >=3 fields").toBeGreaterThanOrEqual(3);
        // proxy form must NOT show a token field (no PAT in proxy mode)
        expect(handleA.container.querySelector('[data-field="token"]'), "proxy mode never asks for a PAT").toBeNull();
        // proxy form MUST show apiBaseUrl
        expect(handleA.container.querySelector('[data-field="apiBaseUrl"]')).not.toBeNull();
        handleA.unmount();

        // direct backend — fields are host + token + spaceId + warehouseId
        const handleB = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={fastValidate}
                initialDraft={{ connectionMode: "direct" }}
                initialStep="connect"
            />
        );
        const directForm = handleB.container.querySelector('[data-backend-mode="direct"]') as HTMLDivElement;
        expect(directForm).not.toBeNull();
        const directCount = Number(directForm.getAttribute("data-field-count"));
        expect(directCount).toBeGreaterThanOrEqual(2);
        // direct mode MUST ask for host + token (these are required for PAT auth)
        expect(handleB.container.querySelector('[data-field="host"]')).not.toBeNull();
        expect(handleB.container.querySelector('[data-field="token"]')).not.toBeNull();
        // direct mode MUST NOT ask for apiBaseUrl (no proxy involvement)
        expect(handleB.container.querySelector('[data-field="apiBaseUrl"]')).toBeNull();
        handleB.unmount();

        // The two backends must render distinct field shapes — guards against
        // a regression where StepConnect falls back to a hardcoded uniform list.
        expect(proxyCount === directCount && handleA.container.innerHTML === handleB.container.innerHTML)
            .toBe(false);
    });

    it("renders Azure OpenAI fields without host/token (proxy-routed)", () => {
        const onCommit = vi.fn();
        const onSkip = vi.fn();
        const handle = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={fastValidate}
                initialDraft={{ connectionMode: "azure-openai" }}
                initialStep="connect"
            />
        );
        // Azure OpenAI in this codebase is proxy-routed (descriptor uses
        // apiBaseUrl + profile + proxyKey). The wizard must not ask for a
        // raw Azure endpoint or key — those live in proxy/config.json.
        expect(handle.container.querySelector('[data-field="apiBaseUrl"]')).not.toBeNull();
        expect(handle.container.querySelector('[data-field="host"]')).toBeNull();
        expect(handle.container.querySelector('[data-field="token"]')).toBeNull();
        handle.unmount();
    });

    it("Next button reflects the descriptor's required-field gate", () => {
        const onCommit = vi.fn();
        const onSkip = vi.fn();
        const handle = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={fastValidate}
                initialDraft={{ connectionMode: "direct" }}
                initialStep="connect"
            />
        );
        const nextBtn = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(nextBtn.disabled, "direct: empty draft → Next disabled").toBe(true);

        const setInput = (input: HTMLInputElement, value: string) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
            setter.call(input, value);
            input.dispatchEvent(new Event("input", { bubbles: true }));
        };
        const hostInput = handle.container.querySelector('[data-field="host"]') as HTMLInputElement;
        const tokenInput = handle.container.querySelector('[data-field="token"]') as HTMLInputElement;
        act(() => { setInput(hostInput, "adb-x.net"); });
        // Only host filled — Next still disabled because token is required.
        const next1 = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(next1.disabled, "direct: only host filled → Next still disabled").toBe(true);
        act(() => { setInput(tokenInput, "dapi-test"); });
        const next2 = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(next2.disabled, "direct: required (host+token) filled → Next enabled").toBe(false);
        handle.unmount();
    });
});

// ─── Phase 2 — validation failure UI ──────────────────────────────────────────

describe("Phase 2 — validation failure UI", () => {
    /** A validate fn that resolves with a failed connectivity check. The
     *  wizard should keep the user on the Validate step and surface a
     *  failure block + a Back-to-Connect button that retries. */
    const failingValidate = async (): Promise<WizardValidationResult> => ({
        connectivity: "fail",
        question: "pending",
        detail: "Connection timed out after 8000 ms"
    });

    it("shows the failure UI + Back-to-Connect retry button on probe failure", async () => {
        const onCommit = vi.fn();
        const onSkip = vi.fn();
        const handle = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={failingValidate}
                initialDraft={{
                    connectionMode: "direct",
                    host: "adb-1.net",
                    token: "dapi-x"
                }}
                initialStep="validate"
            />
        );
        // Drain the failingValidate promise + the dispatched RUN_VALIDATION.
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        // Failure block should render with the detail + a hint inferred from
        // the timeout substring.
        const failureBlock = handle.container.querySelector('[data-validation-state="fail"]');
        expect(failureBlock, "validation failure block must render").not.toBeNull();
        const detail = handle.container.querySelector('[data-test-id="failure-detail"]');
        expect(detail?.textContent).toContain("timed out");
        const hint = handle.container.querySelector('[data-test-id="failure-hint"]');
        expect(hint?.textContent ?? "").toMatch(/cold-starting/i);

        const retryBtn = handle.container.querySelector('[data-action="retry"]') as HTMLButtonElement | null;
        expect(retryBtn, "Back-to-Connect retry button must render on failure").not.toBeNull();
        expect(retryBtn!.textContent).toMatch(/back to connect/i);

        // Should NOT auto-advance to "done"
        expect(handle.container.querySelector('[data-action="finish"]')).toBeNull();
        handle.unmount();
    });

    it("retry preserves the draft (Back-to-Connect doesn't wipe inputs)", async () => {
        const onCommit = vi.fn();
        const onSkip = vi.fn();
        const handle = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={failingValidate}
                initialDraft={{
                    connectionMode: "direct",
                    host: "adb-keepme.azuredatabricks.net",
                    token: "dapi-keepme",
                    spaceId: "01ef-keepme"
                }}
                initialStep="validate"
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        const retryBtn = handle.container.querySelector('[data-action="retry"]') as HTMLButtonElement;
        expect(retryBtn).not.toBeNull();
        act(() => { retryBtn.click(); });

        // We're back on Connect with the original values intact.
        const hostInput = handle.container.querySelector('[data-field="host"]') as HTMLInputElement;
        const tokenInput = handle.container.querySelector('[data-field="token"]') as HTMLInputElement;
        const spaceInput = handle.container.querySelector('[data-field="spaceId"]') as HTMLInputElement;
        expect(hostInput).not.toBeNull();
        expect(hostInput.value).toBe("adb-keepme.azuredatabricks.net");
        expect(tokenInput.value).toBe("dapi-keepme");
        expect(spaceInput.value).toBe("01ef-keepme");
        handle.unmount();
    });
});

// ─── Phase 2 — prefill from existing settings ─────────────────────────────────

describe("Phase 2 — prefill from existing settings", () => {
    it("draftFromSettings copies non-empty fields and skips blanks", () => {
        const partial = draftFromSettings({
            connectionMode: "proxy",
            host: "",
            token: "  ",          // whitespace counts as empty
            spaceId: "01ef-abc",
            apiBaseUrl: "http://127.0.0.1:8787",
            assistantProfile: "",
            warehouseId: undefined as unknown as string,
            proxyKey: "shared-secret"
        });
        expect(partial.connectionMode).toBe("proxy");
        expect(partial.spaceId).toBe("01ef-abc");
        expect(partial.apiBaseUrl).toBe("http://127.0.0.1:8787");
        expect(partial.proxyKey).toBe("shared-secret");
        expect(partial.host).toBeUndefined();
        expect(partial.token).toBeUndefined();
        expect(partial.assistantProfile).toBeUndefined();
        expect(partial.warehouseId).toBeUndefined();
    });

    it("draftFromSettings returns an empty object for null/undefined input", () => {
        expect(draftFromSettings(null)).toEqual({});
        expect(draftFromSettings(undefined)).toEqual({});
    });

    it("wizard mounts on Connect (skipping Backend) when settings already pin a connectionMode", () => {
        // When the format pane already wrote settings, the wizard's prefill
        // should drop the user straight into the Connect form with the
        // existing values populated. Going through Backend → Connect again
        // would feel like the wizard threw their work away.
        const onCommit = vi.fn();
        const onSkip = vi.fn();
        const handle = mount(
            <SetupWizard
                onCommit={onCommit}
                onSkip={onSkip}
                onValidate={fastValidate}
                settings={{
                    connectionMode: "direct",
                    host: "adb-prefill.azuredatabricks.net",
                    token: "dapi-prefill",
                    spaceId: ""
                }}
            />
        );
        // We should NOT see backend cards (we should be on Connect already).
        expect(handle.container.querySelectorAll('[data-backend-id]').length).toBe(0);
        // Connect form should be populated.
        const hostInput = handle.container.querySelector('[data-field="host"]') as HTMLInputElement;
        const tokenInput = handle.container.querySelector('[data-field="token"]') as HTMLInputElement;
        expect(hostInput).not.toBeNull();
        expect(hostInput.value).toBe("adb-prefill.azuredatabricks.net");
        expect(tokenInput.value).toBe("dapi-prefill");
        handle.unmount();
    });
});

// ─── Phase 2 — failure-hint mapper ────────────────────────────────────────────

describe("Phase 2 — inferFailureHint", () => {
    it("returns a cold-starting hint for timeout messages", () => {
        expect(inferFailureHint("Network error: ETIMEDOUT")).toMatch(/cold-starting/i);
        expect(inferFailureHint("Timeout (8000ms) reaching /health")).toMatch(/cold-starting/i);
    });

    it("returns a PAT hint for 401/403 messages", () => {
        expect(inferFailureHint("HTTP 401 unauthorized")).toMatch(/PAT/);
        expect(inferFailureHint("Forbidden by upstream")).toMatch(/PAT/);
    });

    it("returns a CORS hint for cross-origin failures", () => {
        expect(inferFailureHint("CORS preflight blocked")).toMatch(/allowlist/i);
    });

    it("returns empty string for unrecognised error text", () => {
        expect(inferFailureHint("")).toBe("");
        expect(inferFailureHint(undefined)).toBe("");
        expect(inferFailureHint("something we've never seen before")).toBe("");
    });
});

// ─── Phase 2 — registry coverage smoke ────────────────────────────────────────

describe("Phase 2 — registry coverage smoke", () => {
    it("WIZARD_FIELD_KEYS covers every field id used by every connector descriptor", () => {
        // Defensive test: if a future descriptor adds a new field id (e.g.
        // "region"), the wizard will silently drop it. This test fails loudly
        // so the author remembers to widen WizardDraft + WIZARD_FIELD_KEYS.
        const declared = new Set<string>(WIZARD_FIELD_KEYS as readonly string[]);
        const seen = new Set<string>();
        WIZARD_CONNECTOR_REGISTRY.forEach(d => d.fields.forEach(f => seen.add(f.id)));
        const missing = Array.from(seen).filter(id => !declared.has(id));
        expect(missing, `WizardDraft is missing keys: ${missing.join(", ")}`).toEqual([]);
    });
});
