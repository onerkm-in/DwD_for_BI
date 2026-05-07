/**
 * insightsSectionVisibility.test.ts — Wave 37
 *
 * Coverage for the viewer-side AI Insights section visibility module
 * (`src/insightsSectionVisibility.ts`). The helper layers a per-report
 * localStorage preference on top of the existing renderer pipeline.
 *
 * Tests cover:
 *   1.  empty localStorage → null (= all visible)
 *   2.  storeVisibility round-trip
 *   3.  Hidden section persists across "module reloads"
 *   4.  resetVisibility clears the stored entry
 *   5.  localStorage write throw → in-memory fallback + single WARN
 *   6.  localStorage read throw → memory fallback (no crash)
 *   7.  Per-report scoping: independent reportKeys persist independently
 *   8.  Title normalization (mixed-case round-trip stays UPPER)
 *   9.  isSectionVisible default-render contract (null → true)
 *  10.  isSectionVisible respects stored set
 *  11.  defaultVisibleSet drops empties + uppercases
 *  12.  Corrupt JSON → null + does not throw
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    __resetVisibilityForTests,
    defaultVisibleSet,
    getStoredVisibility,
    isSectionVisible,
    resetVisibility,
    storeVisibility,
} from '../src/insightsSectionVisibility';

const REPORT_A = 'space-1|profile-finance';
const REPORT_B = 'space-2|profile-ops';
const STORAGE_KEY_A = `dwd-ai-insights-visibility:${REPORT_A}`;

beforeEach(() => {
    // Always start each test from a clean slate — the helper has module-level
    // state for the in-memory fallback that would otherwise leak between cases.
    try { window.localStorage.clear(); } catch { /* ignore */ }
    __resetVisibilityForTests();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('Wave 37 — insightsSectionVisibility', () => {
    it('1. returns null when localStorage has no entry for the report', () => {
        expect(getStoredVisibility(REPORT_A)).toBeNull();
    });

    it('2. round-trips a stored visibility set', () => {
        const initial = new Set(['HEADLINE', 'TRENDS', 'CUSTOMER PULSE']);
        storeVisibility(REPORT_A, initial);
        const round = getStoredVisibility(REPORT_A);
        expect(round).not.toBeNull();
        expect(round!.has('HEADLINE')).toBe(true);
        expect(round!.has('TRENDS')).toBe(true);
        expect(round!.has('CUSTOMER PULSE')).toBe(true);
        expect(round!.size).toBe(3);
    });

    it('3. persists across simulated module reloads (clear in-memory only)', () => {
        const set = new Set(['HEADLINE', 'KPI SNAPSHOT']);
        storeVisibility(REPORT_A, set);
        // Simulate a fresh module load — the in-memory mirror is wiped, so
        // the read MUST come back from localStorage.
        __resetVisibilityForTests();
        const round = getStoredVisibility(REPORT_A);
        expect(round).not.toBeNull();
        expect(round!.has('HEADLINE')).toBe(true);
        expect(round!.has('KPI SNAPSHOT')).toBe(true);
    });

    it('4. resetVisibility clears the stored entry (subsequent read = null)', () => {
        storeVisibility(REPORT_A, new Set(['HEADLINE']));
        expect(getStoredVisibility(REPORT_A)).not.toBeNull();
        resetVisibility(REPORT_A);
        // Also clear the memory fallback so we exercise localStorage's
        // post-reset state cleanly.
        __resetVisibilityForTests();
        expect(getStoredVisibility(REPORT_A)).toBeNull();
        expect(window.localStorage.getItem(STORAGE_KEY_A)).toBeNull();
    });

    it('5. localStorage setItem throw → falls back to in-memory + logs single WARN', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const setItemSpy = vi
            .spyOn(Storage.prototype, 'setItem')
            .mockImplementation(() => { throw new Error('QuotaExceededError'); });

        storeVisibility(REPORT_A, new Set(['HEADLINE']));
        // Second write should not log a second warn (deduped).
        storeVisibility(REPORT_A, new Set(['HEADLINE', 'TRENDS']));

        // The in-memory fallback must still serve reads.
        const round = getStoredVisibility(REPORT_A);
        expect(round).not.toBeNull();
        expect(round!.has('TRENDS')).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain('Wave 37');
        setItemSpy.mockRestore();
    });

    it('6. localStorage getItem throw → falls back to memory store, no crash', () => {
        // First, prime the memory store via a successful write.
        storeVisibility(REPORT_A, new Set(['HEADLINE']));
        // Now make subsequent reads throw.
        const getItemSpy = vi
            .spyOn(Storage.prototype, 'getItem')
            .mockImplementation(() => { throw new Error('SecurityError'); });
        const round = getStoredVisibility(REPORT_A);
        expect(round).not.toBeNull();
        expect(round!.has('HEADLINE')).toBe(true);
        getItemSpy.mockRestore();
    });

    it('7. per-report scoping: switching reports yields independent sets', () => {
        storeVisibility(REPORT_A, new Set(['HEADLINE']));
        storeVisibility(REPORT_B, new Set(['HEADLINE', 'TRENDS', 'RISKS']));
        const a = getStoredVisibility(REPORT_A)!;
        const b = getStoredVisibility(REPORT_B)!;
        expect(a.size).toBe(1);
        expect(b.size).toBe(3);
        expect(a.has('TRENDS')).toBe(false);
        expect(b.has('TRENDS')).toBe(true);
    });

    it('8. mixed-case section titles round-trip as UPPER CASE', () => {
        storeVisibility(REPORT_A, new Set(['Customer Pulse', 'inventory watch']));
        const round = getStoredVisibility(REPORT_A)!;
        expect(round.has('CUSTOMER PULSE')).toBe(true);
        expect(round.has('INVENTORY WATCH')).toBe(true);
        expect(round.has('Customer Pulse')).toBe(false);
    });

    it('9. isSectionVisible returns true for any title when stored is null (default render)', () => {
        expect(isSectionVisible(null, 'HEADLINE')).toBe(true);
        expect(isSectionVisible(null, 'unknown')).toBe(true);
    });

    it('10. isSectionVisible respects the stored set (case-insensitive)', () => {
        const stored = new Set(['HEADLINE', 'CUSTOMER PULSE']);
        expect(isSectionVisible(stored, 'HEADLINE')).toBe(true);
        expect(isSectionVisible(stored, 'headline')).toBe(true);
        expect(isSectionVisible(stored, 'Customer Pulse')).toBe(true);
        expect(isSectionVisible(stored, 'TRENDS')).toBe(false);
    });

    it('11. defaultVisibleSet drops empties and uppercases', () => {
        const set = defaultVisibleSet(['HEADLINE', '  ', 'Customer Pulse', '']);
        expect(set.size).toBe(2);
        expect(set.has('HEADLINE')).toBe(true);
        expect(set.has('CUSTOMER PULSE')).toBe(true);
    });

    it('12. corrupt localStorage JSON → returns null, does not throw', () => {
        window.localStorage.setItem(STORAGE_KEY_A, '{not json');
        expect(() => getStoredVisibility(REPORT_A)).not.toThrow();
        expect(getStoredVisibility(REPORT_A)).toBeNull();
        // Non-array JSON should also yield null.
        window.localStorage.setItem(STORAGE_KEY_A, '{"a":1}');
        expect(getStoredVisibility(REPORT_A)).toBeNull();
    });
});
