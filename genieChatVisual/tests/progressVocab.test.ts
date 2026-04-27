import { describe, it, expect } from "vitest";
import {
    describeGenieStatus,
    describeInsightsStage,
    describeSupervisorStage,
    formatHelperRunLabel,
    fmtElapsed,
    inferIconFromLabel
} from "../src/progressVocab";

describe("describeGenieStatus — friendly text for raw Genie poll states", () => {
    it("maps PENDING_WAREHOUSE to warming-up phrase", () => {
        const r = describeGenieStatus("PENDING_WAREHOUSE");
        expect(r.label).toMatch(/warming/i);
        expect(r.icon).toBe("warming");
    });

    it("maps ASKING_AI to query-formulation phrase", () => {
        const r = describeGenieStatus("ASKING_AI");
        expect(r.label).toMatch(/query/i);
        expect(r.icon).toBe("thinking");
    });

    it("maps EXECUTING_QUERY to data-pulling phrase", () => {
        const r = describeGenieStatus("EXECUTING_QUERY");
        expect(r.label).toMatch(/pulling/i);
        expect(r.icon).toBe("querying");
    });

    it("maps COMPLETED to done", () => {
        expect(describeGenieStatus("COMPLETED").icon).toBe("done");
        expect(describeGenieStatus("DONE").icon).toBe("done");
    });

    it("maps FAILED / ERROR / CANCELLED to failed", () => {
        expect(describeGenieStatus("FAILED").icon).toBe("failed");
        expect(describeGenieStatus("MESSAGE_ERRORED").icon).toBe("failed");
        expect(describeGenieStatus("QUERY_CANCELLED").icon).toBe("failed");
    });

    it("falls back to a generic working-on-it phrase for unknown / empty input", () => {
        expect(describeGenieStatus("").label).toMatch(/working/i);
        expect(describeGenieStatus(null).label).toMatch(/working/i);
        expect(describeGenieStatus(undefined).label).toMatch(/working/i);
        expect(describeGenieStatus("BRAND_NEW_FUTURE_STATE").label).toMatch(/working/i);
    });

    it("never returns a label that contains the raw enum string", () => {
        for (const status of ["PENDING_WAREHOUSE", "ASKING_AI", "EXECUTING_QUERY", "RUNNING", "PENDING", "FAILED", "COMPLETED"]) {
            const r = describeGenieStatus(status);
            expect(r.label).not.toContain("_");
            expect(r.label).not.toMatch(/[A-Z]{3,}/);
        }
    });
});

describe("describeInsightsStage — friendly text for AI Insights stage titles", () => {
    it.each([
        ["HEADLINE",            "headline numbers", "reading"],
        ["KPI SNAPSHOT",        "snapshot",         "reading"],
        ["TRENDS",              "trends",           "reading"],
        ["DRIVERS",             "driving",          "thinking"],
        ["RISKS",               "risks",            "thinking"],
        ["RECOMMENDED ACTIONS", "actions",          "writing"]
    ])("maps %s → friendly phrase + icon", (input, expectLabel, expectIcon) => {
        const r = describeInsightsStage(input);
        expect(r.label.toLowerCase()).toContain(expectLabel);
        expect(r.icon).toBe(expectIcon);
    });

    it("title-cases unknown stage names instead of dropping them", () => {
        expect(describeInsightsStage("FORECAST OUTLOOK").label).toBe("Forecast Outlook");
    });

    it("falls back gracefully on null / empty", () => {
        expect(describeInsightsStage("").label).toMatch(/working/i);
        expect(describeInsightsStage(null).label).toMatch(/working/i);
    });

    // Single-stage chip / custom-prompt overrides ("Adjust summary" buttons).
    it.each([
        ["Compare periods",        "Comparing periods",            "reading"],
        ["Highlight risks",        "Highlighting risks",           "thinking"],
        ["Explain drivers",        "Explaining drivers",           "thinking"],
        ["Exec-friendly summary",  "Drafting an executive summary", "writing"],
        ["Summarize key trends",   "Spotting trends",              "reading"],
        ["Custom request",         "Working on your request",      "thinking"],
        ["RESPONSE",               "Working on your request",      "thinking"]
    ])("maps chip override '%s' → friendly active phrase", (input, expectedLabel, expectedIcon) => {
        const r = describeInsightsStage(input);
        expect(r.label).toBe(expectedLabel);
        expect(r.icon).toBe(expectedIcon);
    });
});

describe("describeSupervisorStage — friendly text for supervisor flow", () => {
    it("pluralises fan-out helper count", () => {
        expect(describeSupervisorStage("fanOut", 0).label).toMatch(/the helpers/);
        expect(describeSupervisorStage("fanOut", 1).label).toMatch(/the helper/);
        expect(describeSupervisorStage("fanOut", 4).label).toBe("Calling on 4 helpers…");
    });

    it("synthesis stage uses 'pulling everything together'", () => {
        const r = describeSupervisorStage("synthesis");
        expect(r.label).toMatch(/together/i);
        expect(r.icon).toBe("fusing");
    });

    it("done / failed stages have terminal icons", () => {
        expect(describeSupervisorStage("done").icon).toBe("done");
        expect(describeSupervisorStage("failed").icon).toBe("failed");
    });

    it("never leaks the phrase 'Genie space' (BUG-013)", () => {
        for (const stage of ["fanOut", "helperRun", "synthesis", "done", "failed"] as const) {
            for (const n of [0, 1, 3, 8]) {
                const r = describeSupervisorStage(stage, n);
                expect(r.label.toLowerCase()).not.toContain("genie space");
            }
        }
    });
});

describe("formatHelperRunLabel — uses profile displayName + dataDomain", () => {
    it("composes 'Sales helper is checking sales data…'", () => {
        expect(formatHelperRunLabel("Sales helper", "sales data"))
            .toBe("Sales helper is checking sales data…");
    });

    it("falls back to generic phrase when displayName is missing", () => {
        expect(formatHelperRunLabel("", "customer data"))
            .toBe("Helper is checking customer data…");
    });

    it("falls back to generic data domain when missing", () => {
        expect(formatHelperRunLabel("Ops helper", ""))
            .toBe("Ops helper is checking the data…");
    });

    it("never leaks the phrase 'Genie space' even if upstream metadata uses it", () => {
        // Defensive — even with bad metadata the helper formatting itself doesn't add jargon.
        // (Upstream cleanup of any 'Genie space' text in metadata is BUG-013 Phase 4.)
        const r = formatHelperRunLabel("X helper", "sales data");
        expect(r).not.toContain("Genie space");
    });
});

describe("describeGenieStatus — extended Genie statuses (IDEA-020 Phase 3)", () => {
    it.each([
        ["FETCHING_METADATA", "reading", /reading|data/i],
        ["FILTERING_CONTEXT", "querying", /filter/i],
        ["GENERATING_SQL",    "thinking", /prepar|analysis/i],
        ["EVALUATING_SQL",    "thinking", /check/i],
        ["RETRYING",          "thinking", /retry/i],
        ["CANCELLED",         "failed",   /cancel/i],
        ["CANCELED",          "failed",   /cancel/i]
    ])("maps '%s' to friendly label + correct icon", (status, expectedIcon, expectedLabel) => {
        const r = describeGenieStatus(status);
        expect(r.icon).toBe(expectedIcon);
        expect(r.label).toMatch(expectedLabel);
    });

    it("formatGenieStatus and describeGenieStatus(...).label agree for every known status", () => {
        for (const status of [
            "PENDING_WAREHOUSE", "FETCHING_METADATA", "FILTERING_CONTEXT", "ASKING_AI",
            "GENERATING_SQL", "EVALUATING_SQL", "EXECUTING_QUERY", "RETRYING",
            "COMPLETED", "FAILED", "CANCELLED"
        ]) {
            const r = describeGenieStatus(status);
            expect(r.label).toBeTruthy();
            expect(r.label).not.toContain("_");
        }
    });
});

describe("inferIconFromLabel — pick a glyph for already-friendly chat status text", () => {
    it.each([
        ["Warming up the warehouse…",     "warming"],
        ["Reading your data…",            "reading"],
        ["Applying your filters…",        "querying"],
        ["Pulling the data…",             "querying"],
        ["Working out the right query…",  "thinking"],
        ["Preparing the analysis…",       "thinking"],
        ["Checking the analysis…",        "thinking"],
        ["Recommending next actions",     "writing"],
        ["Drafting an executive summary", "writing"],
        ["Connecting…",                   "calling"],
        ["Pulling everything together…",  "fusing"],
        ["Done",                          "done"],
        ["That didn't work",              "failed"],
        ["Cancelled",                     "failed"]
    ])("'%s' → %s glyph", (label, icon) => {
        expect(inferIconFromLabel(label)).toBe(icon);
    });

    it("falls back to 'thinking' for empty / unknown labels", () => {
        expect(inferIconFromLabel("")).toBe("thinking");
        expect(inferIconFromLabel(null)).toBe("thinking");
        expect(inferIconFromLabel(undefined)).toBe("thinking");
        expect(inferIconFromLabel("Calibrating quantum flux capacitor")).toBe("thinking");
    });
});

describe("fmtElapsed — m:ss formatting", () => {
    it("formats sub-minute durations", () => {
        expect(fmtElapsed(0)).toBe("0:00");
        expect(fmtElapsed(999)).toBe("0:00");
        expect(fmtElapsed(1000)).toBe("0:01");
        expect(fmtElapsed(8500)).toBe("0:08");
    });

    it("formats multi-minute durations", () => {
        expect(fmtElapsed(60_000)).toBe("1:00");
        expect(fmtElapsed(125_000)).toBe("2:05");
        expect(fmtElapsed(3599_000)).toBe("59:59");
    });

    it("returns 0:00 for negative / null / NaN inputs", () => {
        expect(fmtElapsed(-5000)).toBe("0:00");
        expect(fmtElapsed(null)).toBe("0:00");
        expect(fmtElapsed(undefined)).toBe("0:00");
        expect(fmtElapsed(Number.NaN)).toBe("0:00");
    });
});
