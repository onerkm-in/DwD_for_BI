/**
 * setupStep5SectionG.tsx
 *
 * Section G editor — the upstream Genie space sync surface.
 *
 * Three nested editors (G.1, G.2, G.3) operate on JSON-string fields
 * persisted in SetupDraft. Each editor parses its JSON on render, edits
 * the in-memory array, then re-serialises back to the draft on every
 * change so the standard Apply path persists cleanly.
 *
 * Phase A (this commit + 48.14-48.15):
 *   - G.1 text_instructions editor (list of textareas, add/remove/reorder)
 *   - G.2 sample_questions editor (list of plain inputs)
 *   - G.3 example_question_sqls editor (48.14 — full card with parameter table)
 *   - "Load from Genie" / "Show diff" buttons that hit the read-only
 *     /assistant/space-fetch passthrough.
 *
 * Phase B (48.16):
 *   - "Push to Genie space" with auth gate + confirm dialog + audit field.
 */

import * as React from "react";
import { ReactNode } from "react";
import { SetupDraft } from "./setupDraft";
import {
    TextInstruction,
    SampleQuestion,
    ExampleQuestionSQL,
    generateGenieHexId,
    isValidGenieHexId,
} from "./genieSpaceTypes";

// ────────────────────────────────────────────────────────────────────────
// Helpers — parse / mutate / re-serialise the JSON-string fields
// ────────────────────────────────────────────────────────────────────────

function safeParseArray<T>(raw: string): T[] {
    if (!raw || !raw.trim()) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function serialiseArray<T>(arr: T[]): string {
    return arr.length === 0 ? "" : JSON.stringify(arr);
}

// ────────────────────────────────────────────────────────────────────────
// Section G editor
// ────────────────────────────────────────────────────────────────────────

export interface SectionGEditorProps {
    draft: SetupDraft;
    setField: (name: keyof SetupDraft, value: string) => void;
    setNum: (name: keyof SetupDraft, value: number) => void;
}

export function SectionGEditor(props: SectionGEditorProps) {
    const { draft, setField } = props;

    // Parse on every render — cheap enough for the data sizes involved
    // (Databricks caps at 100 instructions per space). Keeps the JSON
    // strings as single source of truth so persistProperties round-trips
    // cleanly via the existing Apply path.
    const textInstructions = safeParseArray<TextInstruction>(draft.genieTextInstructionsJson);
    const sampleQuestions = safeParseArray<SampleQuestion>(draft.genieSampleQuestionsJson);
    const exampleSqls = safeParseArray<ExampleQuestionSQL>(draft.genieExampleSqlsJson);

    const slotCount = textInstructions.length + exampleSqls.length;
    const SLOT_LIMIT = 100;
    const SLOT_WARN = 80;

    // ── G.1 mutators ────────────────────────────────────────────────────
    const updateTextInstructions = (next: TextInstruction[]) => {
        setField("genieTextInstructionsJson", serialiseArray(next));
    };
    const addTextInstruction = () => {
        updateTextInstructions([
            ...textInstructions,
            { id: generateGenieHexId(), content: [""] },
        ]);
    };
    const removeTextInstruction = (idx: number) => {
        updateTextInstructions(textInstructions.filter((_, i) => i !== idx));
    };
    const editTextInstruction = (idx: number, content: string) => {
        const next = textInstructions.map((ti, i) =>
            i === idx ? { ...ti, content: content ? [content] : [] } : ti
        );
        updateTextInstructions(next);
    };
    const moveTextInstruction = (idx: number, dir: -1 | 1) => {
        const next = [...textInstructions];
        const target = idx + dir;
        if (target < 0 || target >= next.length) return;
        [next[idx], next[target]] = [next[target], next[idx]];
        updateTextInstructions(next);
    };

    // ── G.2 mutators ────────────────────────────────────────────────────
    const updateSampleQuestions = (next: SampleQuestion[]) => {
        setField("genieSampleQuestionsJson", serialiseArray(next));
    };
    const addSampleQuestion = () => {
        updateSampleQuestions([
            ...sampleQuestions,
            { id: generateGenieHexId(), question: [""] },
        ]);
    };
    const removeSampleQuestion = (idx: number) => {
        updateSampleQuestions(sampleQuestions.filter((_, i) => i !== idx));
    };
    const editSampleQuestion = (idx: number, q: string) => {
        const next = sampleQuestions.map((sq, i) =>
            i === idx ? { ...sq, question: [q] } : sq
        );
        updateSampleQuestions(next);
    };

    return (
        <div className="gn-setup-section-g">

            {/* Slot limit indicator — Genie caps total instructions at 100 */}
            <div className={`gn-setup-section-g-slots${slotCount >= SLOT_LIMIT ? " gn-setup-section-g-slots--full" : slotCount >= SLOT_WARN ? " gn-setup-section-g-slots--warn" : ""}`}>
                <strong>{slotCount}</strong> of {SLOT_LIMIT} instruction slots used
                {slotCount >= SLOT_LIMIT && <> · <em>limit reached — remove entries to add more</em></>}
                {slotCount >= SLOT_WARN && slotCount < SLOT_LIMIT && <> · <em>approaching the limit</em></>}
            </div>

            {/* G.1 — Text instructions */}
            <details className="gn-setup-section-g-area" open>
                <summary>
                    G.1 · Text instructions <span className="gn-setup-advanced-summary-hint">{textInstructions.length} entr{textInstructions.length === 1 ? "y" : "ies"}</span>
                </summary>
                <div className="gn-setup-section-g-body">
                    <p className="gn-setup-field-hint">
                        Free-form domain guidance pushed to the upstream Genie space's
                        <code> instructions.text_instructions[]</code>. Each entry is sent verbatim as a system-level
                        instruction on every Genie session for this space.
                    </p>
                    {textInstructions.length === 0 && (
                        <div className="gn-setup-section-g-empty">No text instructions yet. Use <strong>Load from Genie</strong> in the toolbar above to pull existing entries, or <strong>Add instruction</strong> below to author one locally.</div>
                    )}
                    {textInstructions.map((ti, idx) => (
                        <SectionGCard
                            key={ti.id}
                            id={ti.id}
                            valid={isValidGenieHexId(ti.id)}
                            onMoveUp={idx > 0 ? () => moveTextInstruction(idx, -1) : undefined}
                            onMoveDown={idx < textInstructions.length - 1 ? () => moveTextInstruction(idx, 1) : undefined}
                            onRemove={() => removeTextInstruction(idx)}
                        >
                            <textarea
                                rows={4}
                                value={(ti.content || []).join("\n")}
                                onChange={e => editTextInstruction(idx, e.target.value)}
                                placeholder={"e.g. Use FISCAL_YEAR not CALENDAR_YEAR.\nNet sales = SUM(sales) − SUM(returned_sales)."}
                            />
                        </SectionGCard>
                    ))}
                    <button
                        type="button"
                        className="gn-btn gn-btn--compact"
                        onClick={addTextInstruction}
                        disabled={slotCount >= SLOT_LIMIT}
                        title={slotCount >= SLOT_LIMIT ? "Instruction slot limit reached" : "Add a new text instruction"}
                    >
                        + Add instruction
                    </button>
                </div>
            </details>

            {/* G.2 — Sample questions */}
            <details className="gn-setup-section-g-area">
                <summary>
                    G.2 · Sample questions <span className="gn-setup-advanced-summary-hint">{sampleQuestions.length} entr{sampleQuestions.length === 1 ? "y" : "ies"}</span>
                </summary>
                <div className="gn-setup-section-g-body">
                    <p className="gn-setup-field-hint">
                        Curated suggestions surfaced in the Databricks Genie UI as
                        <code> config.sample_questions[]</code>. Also used as starter prompts in this visual's
                        Welcome pane when present (IDEA-006).
                    </p>
                    {sampleQuestions.length === 0 && (
                        <div className="gn-setup-section-g-empty">No sample questions yet. Add starter questions that demonstrate what the space can answer.</div>
                    )}
                    {sampleQuestions.map((sq, idx) => (
                        <SectionGCard
                            key={sq.id}
                            id={sq.id}
                            valid={isValidGenieHexId(sq.id)}
                            onRemove={() => removeSampleQuestion(idx)}
                        >
                            <input
                                type="text"
                                value={(sq.question || [""])[0] || ""}
                                onChange={e => editSampleQuestion(idx, e.target.value)}
                                placeholder="e.g. What is total sales by region for the last quarter?"
                            />
                        </SectionGCard>
                    ))}
                    <button type="button" className="gn-btn gn-btn--compact" onClick={addSampleQuestion}>
                        + Add sample question
                    </button>
                </div>
            </details>

            {/* G.3 — Trusted SQL examples (placeholder; full editor in 48.14) */}
            <details className="gn-setup-section-g-area">
                <summary>
                    G.3 · Trusted SQL examples <span className="gn-setup-advanced-summary-hint">{exampleSqls.length} entr{exampleSqls.length === 1 ? "y" : "ies"} · the strongest hallucination-reducer Genie offers</span>
                </summary>
                <div className="gn-setup-section-g-body">
                    <p className="gn-setup-field-hint">
                        Parameterised SQL templates Genie can run directly (when the user's question matches exactly)
                        or use as few-shot exemplars (for similar questions). Editor with parameter table lands in 48.14.
                    </p>
                    {exampleSqls.length === 0 ? (
                        <div className="gn-setup-section-g-empty">
                            No trusted SQL examples yet. The full G.3 editor (with parameter table, SQL syntax highlighting, and per-example Validate) lands in 48.14.
                        </div>
                    ) : (
                        <ul className="gn-setup-section-g-stub-list">
                            {exampleSqls.map(eq => (
                                <li key={eq.id}>
                                    <strong>{eq.question}</strong>
                                    <code>{(eq.sql || "").slice(0, 80)}{(eq.sql || "").length > 80 ? "…" : ""}</code>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </details>

            {/* Last sync timestamp — informational. Updated by the Push button (48.16). */}
            {draft.lastSpaceSyncAt > 0 && (
                <div className="gn-setup-section-g-sync-info">
                    Last pushed to Genie: <strong>{new Date(draft.lastSpaceSyncAt).toLocaleString()}</strong>
                </div>
            )}

        </div>
    );
}

// ────────────────────────────────────────────────────────────────────────
// SectionGCard — generic wrapper for an editable instruction entry.
// Renders the entry's id (truncated), reorder/remove controls, and
// passes children for the editor surface (textarea / input / SQL block).
// ────────────────────────────────────────────────────────────────────────

function SectionGCard(props: {
    id: string;
    valid: boolean;
    onMoveUp?: () => void;
    onMoveDown?: () => void;
    onRemove: () => void;
    children: ReactNode;
}) {
    const idPreview = props.id.length === 32 ? props.id.slice(0, 8) + "…" : props.id;
    return (
        <fieldset className="gn-setup-section-g-card">
            <legend>
                <code title={props.id}>{idPreview}</code>
                {!props.valid && (
                    <span className="gn-setup-section-g-card-warning" title="ID is not a valid 32-char lowercase hex — Genie will reject this entry on Push">
                        ⚠ malformed id
                    </span>
                )}
                <span className="gn-setup-section-g-card-actions">
                    {props.onMoveUp && (
                        <button type="button" className="gn-btn gn-btn--compact" onClick={props.onMoveUp} aria-label="Move up">↑</button>
                    )}
                    {props.onMoveDown && (
                        <button type="button" className="gn-btn gn-btn--compact" onClick={props.onMoveDown} aria-label="Move down">↓</button>
                    )}
                    <button type="button" className="gn-btn gn-btn--compact" onClick={props.onRemove} aria-label="Remove">✕</button>
                </span>
            </legend>
            {props.children}
        </fieldset>
    );
}
