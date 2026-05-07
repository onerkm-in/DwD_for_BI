/**
 * setupAccessControl.test.ts — Wave 38 Phase 1
 *
 * Pins the contract for the Setup tab access allowlist gate. The gate is a
 * UX-only filter (server-side enforcement is deferred Phase 2 work) and
 * MUST behave identically to today's `showSetupAccess` toggle when the
 * allowlist is empty. Every assertion below maps to a property in
 * setupAccessControl.ts that downstream code (visual.tsx) depends on.
 */

import { describe, it, expect } from "vitest";
import {
    parseAllowedUsers,
    isUserAllowed,
    getViewerIdentity,
    shouldShowSetupTab,
} from "../src/setupAccessControl";

describe("parseAllowedUsers", () => {
    it("comma-splits, trims, lowercases, and dedupes the raw textarea value", () => {
        const raw = " Alice@Org.com , bob@org.com , ALICE@org.com,  GenieAuthors , ";
        expect(parseAllowedUsers(raw)).toEqual([
            "alice@org.com",
            "bob@org.com",
            "genieauthors",
        ]);
    });

    it("returns an empty array for blank / whitespace / null / non-string input", () => {
        expect(parseAllowedUsers("")).toEqual([]);
        expect(parseAllowedUsers("   ")).toEqual([]);
        expect(parseAllowedUsers(", , ,")).toEqual([]);
        // Defensive: callers may pass values from format-pane round-trip
        // that are momentarily undefined / null during hydration.
        expect(parseAllowedUsers(undefined as unknown as string)).toEqual([]);
        expect(parseAllowedUsers(null as unknown as string)).toEqual([]);
    });
});

describe("isUserAllowed", () => {
    it("returns true when the allowlist is empty (legacy behaviour preserved)", () => {
        // The whole point of the empty-list short-circuit: callers fall
        // back to the legacy showSetupAccess toggle and nothing changes
        // for existing reports that don't opt in.
        expect(isUserAllowed("anyone@anywhere.com", [])).toBe(true);
        expect(isUserAllowed("", [])).toBe(true);
    });

    it("returns true for an exact email match (case-insensitive on both sides)", () => {
        const list = parseAllowedUsers("Alice@Org.com, bob@org.com");
        expect(isUserAllowed("alice@org.com", list)).toBe(true);
        expect(isUserAllowed("ALICE@ORG.COM", list)).toBe(true);
        expect(isUserAllowed("  Bob@Org.com  ", list)).toBe(true);
    });

    it("returns false when the viewer is not on a non-empty allowlist", () => {
        const list = parseAllowedUsers("alice@org.com, bob@org.com");
        expect(isUserAllowed("eve@org.com", list)).toBe(false);
        // Empty viewer identity against a populated list ⇒ deny (the
        // editing-author bypass is handled one layer up, not here).
        expect(isUserAllowed("", list)).toBe(false);
    });

    it("matches mixed-case UPN entries against the same identity", () => {
        const list = parseAllowedUsers("Carol.Stein@CONTOSO.OnMicrosoft.com");
        expect(isUserAllowed("carol.stein@contoso.onmicrosoft.com", list)).toBe(true);
        expect(isUserAllowed("Carol.Stein@CONTOSO.OnMicrosoft.com", list)).toBe(true);
    });
});

describe("getViewerIdentity", () => {
    it("returns empty string when no User Identity / User Role measure is bound", () => {
        // Brand-new visual with nothing wired — author hasn't connected the
        // dataUserId/dataUserRole roles yet. Caller treats "" as unknown.
        expect(getViewerIdentity({ context: {} })).toBe("");
        expect(getViewerIdentity({} as any)).toBe("");
        expect(getViewerIdentity({ context: { dataUserId: "", dataUserRole: "" } })).toBe("");
        expect(getViewerIdentity({ context: { dataUserId: "   " } })).toBe("");
    });

    it("returns the lowercase email/UPN from a bound User Identity measure", () => {
        // contextBuilder already lowercases dataUserId — the helper re-trims
        // defensively so a stale uppercase fixture still normalises.
        expect(getViewerIdentity({
            context: { dataUserId: "Alice@Org.com" }
        })).toBe("alice@org.com");

        // User Identity wins over a role label when both are bound — it's
        // the more specific signal.
        expect(getViewerIdentity({
            context: { dataUserId: "alice@org.com", dataUserRole: "GenieAuthors" }
        })).toBe("alice@org.com");

        // Role-label fallback when only dataUserRole is bound.
        expect(getViewerIdentity({
            context: { dataUserRole: "GenieAuthors" }
        })).toBe("genieauthors");
    });
});

describe("shouldShowSetupTab — end-to-end gate composition", () => {
    it("denies the Setup tab when the viewer's role does not match a non-empty allowlist (legacy toggle ignored)", () => {
        // This is the headline new behaviour: a viewer who is NOT on the
        // allowlist sees the Setup tab hidden REGARDLESS of the legacy
        // showSetupAccess toggle being ON. Mirrors what the visual
        // renders by tying setupPanelVisible to this composed gate.
        const result = shouldShowSetupTab({
            showSetupAccess: true,                   // legacy ON
            allowlistRaw: "alice@org.com, bob@org.com",
            viewerIdentity: "eve@org.com",          // NOT on the list
            isAuthorEditing: false,                  // viewer in published report
        });
        expect(result).toBe(false);
    });

    it("preserves the legacy showSetupAccess toggle when the allowlist is empty", () => {
        expect(shouldShowSetupTab({
            showSetupAccess: false,
            allowlistRaw: "",
            viewerIdentity: "alice@org.com",
            isAuthorEditing: false,
        })).toBe(false);

        expect(shouldShowSetupTab({
            showSetupAccess: true,
            allowlistRaw: "",
            viewerIdentity: "alice@org.com",
            isAuthorEditing: false,
        })).toBe(true);
    });

    it("ALWAYS allows authors editing in PBI Desktop (so a typo'd allowlist can't lock them out)", () => {
        // Even though the author's identity is empty AND the allowlist is
        // populated AND the legacy toggle is OFF, edit mode wins.
        expect(shouldShowSetupTab({
            showSetupAccess: false,
            allowlistRaw: "alice@org.com",
            viewerIdentity: "",
            isAuthorEditing: true,
        })).toBe(true);
    });

    it("permits an allowlisted viewer when the legacy toggle is OFF (allowlist is the new gate)", () => {
        // Symmetric to the deny case — proves the allowlist OVERRIDES the
        // toggle in both directions, not just one. Authors who want a
        // narrow viewer set explicitly can keep showSetupAccess OFF.
        expect(shouldShowSetupTab({
            showSetupAccess: false,
            allowlistRaw: "alice@org.com",
            viewerIdentity: "alice@org.com",
            isAuthorEditing: false,
        })).toBe(true);
    });
});
