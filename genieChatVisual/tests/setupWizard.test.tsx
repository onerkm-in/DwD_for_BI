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
    WizardValidationResult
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

        // Step 1 — Backend cards visible. Pick "proxy".
        const cards = handle.container.querySelectorAll('[data-backend-id]');
        expect(cards.length, "all 5 backend cards must render").toBe(WIZARD_BACKENDS.length);
        const proxyCard = handle.container.querySelector('[data-backend-id="proxy"]') as HTMLButtonElement;
        expect(proxyCard).not.toBeNull();
        act(() => { proxyCard.click(); });

        // Step 2 — Connect form visible with 3 fields. Next disabled until all filled.
        const hostInput = handle.container.querySelector('[data-field="host"]') as HTMLInputElement;
        const tokenInput = handle.container.querySelector('[data-field="token"]') as HTMLInputElement;
        const spaceInput = handle.container.querySelector('[data-field="spaceId"]') as HTMLInputElement;
        expect(hostInput).not.toBeNull();
        expect(tokenInput).not.toBeNull();
        expect(spaceInput).not.toBeNull();

        const nextBtn = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(nextBtn.disabled, "Next must be disabled until all 3 fields are filled").toBe(true);

        // Fill all three fields. React's controlled-input round-trip needs each
        // change wrapped in act() so the reducer dispatch flushes before we
        // inspect the next render.
        const setInput = (input: HTMLInputElement, value: string) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
            setter.call(input, value);
            input.dispatchEvent(new Event("input", { bubbles: true }));
        };
        act(() => { setInput(hostInput, "adb-1234.azuredatabricks.net"); });
        act(() => { setInput(tokenInput, "dapi-test-token"); });
        act(() => { setInput(spaceInput, "01ef0123abcd"); });

        const nextBtn2 = handle.container.querySelector('[data-action="next"]') as HTMLButtonElement;
        expect(nextBtn2.disabled, "Next must enable once all 3 fields are filled").toBe(false);

        // Click Next → enters validate step and fires the (resolved) probe.
        await act(async () => {
            nextBtn2.click();
        });
        // Drain the resolved promise + the dispatch it triggers.
        await act(async () => { await Promise.resolve(); });

        // Step 4 — Done banner with the finish button.
        const finishBtn = handle.container.querySelector('[data-action="finish"]') as HTMLButtonElement | null;
        expect(finishBtn, "Finish (Open Chat) button must render once validation passes").not.toBeNull();

        act(() => { finishBtn!.click(); });
        expect(onCommit).toHaveBeenCalledTimes(1);
        const committedDraft = onCommit.mock.calls[0][0];
        expect(committedDraft).toMatchObject({
            connectionMode: "proxy",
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
