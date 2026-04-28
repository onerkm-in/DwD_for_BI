/**
 * genieSpaceSync.test.ts
 *
 * Validates the Genie space serialised payload shape + parse/stringify
 * round-trip + diff helpers. Network calls (fetchSpace) are mocked at
 * the XHR level; live integration testing happens in 48.17 against the
 * HSE space.
 */

import { describe, it, expect } from "vitest";
import {
    SerializedSpace,
    parseSerializedSpace,
    stringifySerializedSpace,
    generateGenieHexId,
    isValidGenieHexId,
    extractParameterKeywords,
    countInstructionSlots,
} from "../src/genieSpaceTypes";
import { computeDiff } from "../src/genieSpaceSync";

const exampleSerializedJson = JSON.stringify({
    version: 2,
    config: {
        sample_questions: [
            { id: "a".repeat(32), question: ["What is total revenue?"] },
        ],
    },
    data_sources: {
        tables: [
            { identifier: "main.sales.orders", description: ["Order line items"] },
        ],
    },
    instructions: {
        text_instructions: [
            { id: "b".repeat(32), content: ["Use FISCAL_YEAR not CALENDAR_YEAR."] },
        ],
        example_question_sqls: [
            {
                id: "c".repeat(32),
                question: "Top customers by revenue",
                sql: "SELECT customer_id FROM orders WHERE order_date >= :start_date LIMIT 10",
                parameters: [{ keyword: "start_date", display_name: "Start date", type: "DATE" }],
            },
        ],
    },
});

describe("genieSpaceTypes — parse / stringify (A)", () => {
    it("parseSerializedSpace returns a typed shape for a valid v2 blob", () => {
        const s = parseSerializedSpace(exampleSerializedJson);
        expect(s).not.toBeNull();
        expect(s!.version).toBe(2);
        expect(s!.data_sources.tables).toHaveLength(1);
        expect(s!.instructions.text_instructions).toHaveLength(1);
        expect(s!.instructions.example_question_sqls).toHaveLength(1);
    });

    it("parseSerializedSpace returns null for malformed JSON", () => {
        expect(parseSerializedSpace("{not json")).toBeNull();
    });

    it("parseSerializedSpace rejects non-v2 versions", () => {
        const v1 = JSON.stringify({ version: 1, data_sources: {}, instructions: {} });
        expect(parseSerializedSpace(v1)).toBeNull();
    });

    it("stringify -> parse round-trips structurally", () => {
        const s = parseSerializedSpace(exampleSerializedJson)!;
        const json = stringifySerializedSpace(s);
        const reparsed = parseSerializedSpace(json);
        expect(reparsed).toEqual(s);
    });

    it("defensive parse fills in missing top-level arrays", () => {
        const minimal = JSON.stringify({ version: 2 });
        const s = parseSerializedSpace(minimal);
        expect(s).not.toBeNull();
        expect(s!.data_sources.tables).toEqual([]);
        expect(s!.instructions.text_instructions).toEqual([]);
        expect(s!.instructions.example_question_sqls).toEqual([]);
    });
});

describe("genieSpaceTypes — id helpers (B)", () => {
    it("generateGenieHexId produces 32-char lowercase hex", () => {
        for (let i = 0; i < 10; i++) {
            const id = generateGenieHexId();
            expect(id).toMatch(/^[0-9a-f]{32}$/);
        }
    });

    it("isValidGenieHexId accepts only 32-char lowercase hex", () => {
        expect(isValidGenieHexId("a".repeat(32))).toBe(true);
        expect(isValidGenieHexId("A".repeat(32))).toBe(false); // uppercase
        expect(isValidGenieHexId("a".repeat(31))).toBe(false); // too short
        expect(isValidGenieHexId("a-b" + "0".repeat(28))).toBe(false); // bad char
    });
});

describe("extractParameterKeywords (C)", () => {
    it("extracts simple :name tokens from SQL", () => {
        const sql = "SELECT * FROM orders WHERE order_date >= :start_date AND customer_id = :customer_id";
        expect(extractParameterKeywords(sql)).toEqual(["start_date", "customer_id"]);
    });

    it("does not double-count repeated parameters", () => {
        const sql = "WHERE date >= :d AND date <= :d";
        expect(extractParameterKeywords(sql)).toEqual(["d"]);
    });

    it("ignores ::cast type annotations", () => {
        const sql = "SELECT col::DATE FROM t WHERE x > :threshold";
        expect(extractParameterKeywords(sql)).toEqual(["threshold"]);
    });

    it("returns empty array when no parameters present", () => {
        expect(extractParameterKeywords("SELECT 1")).toEqual([]);
    });
});

describe("countInstructionSlots (D)", () => {
    it("sums text_instructions and example_question_sqls", () => {
        const s = parseSerializedSpace(exampleSerializedJson)!;
        expect(countInstructionSlots(s)).toBe(2); // 1 text + 1 example
    });

    it("returns 0 for an empty space", () => {
        const s = parseSerializedSpace(JSON.stringify({ version: 2 }))!;
        expect(countInstructionSlots(s)).toBe(0);
    });
});

describe("computeDiff (E)", () => {
    const upstream = parseSerializedSpace(exampleSerializedJson)!;

    it("reports zero diffs when comparing a space to itself", () => {
        const diff = computeDiff(upstream, upstream);
        expect(diff.counts).toEqual({ added: 0, removed: 0, modified: 0 });
        expect(diff.entries).toEqual([]);
    });

    it("detects added text_instructions", () => {
        const draft: SerializedSpace = JSON.parse(JSON.stringify(upstream));
        draft.instructions.text_instructions!.push({ id: "d".repeat(32), content: ["New rule."] });
        const diff = computeDiff(upstream, draft);
        expect(diff.counts.added).toBe(1);
        expect(diff.entries[0].op).toBe("added");
        expect(diff.entries[0].kind).toBe("text_instruction");
    });

    it("detects modified example_question_sqls", () => {
        const draft: SerializedSpace = JSON.parse(JSON.stringify(upstream));
        draft.instructions.example_question_sqls![0].sql = "SELECT 'changed'";
        const diff = computeDiff(upstream, draft);
        expect(diff.counts.modified).toBe(1);
        expect(diff.entries[0].op).toBe("modified");
    });

    it("detects removed sample_questions", () => {
        const draft: SerializedSpace = JSON.parse(JSON.stringify(upstream));
        draft.config.sample_questions = [];
        const diff = computeDiff(upstream, draft);
        expect(diff.counts.removed).toBe(1);
        expect(diff.entries[0].op).toBe("removed");
        expect(diff.entries[0].kind).toBe("sample_question");
    });
});
