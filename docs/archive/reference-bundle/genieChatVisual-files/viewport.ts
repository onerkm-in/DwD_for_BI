// viewport.ts
// Drop into src/ — handles all PBI resize events, debouncing, and breakpoint logic.
// Wire into visual.tsx update() method.

import { IViewport } from "powerbi-visuals-api";

// ─── Breakpoint definitions ───────────────────────────────────────────────────
export type WidthBP  = "xs" | "sm" | "md" | "lg";
export type HeightBP = "compact" | "normal" | "tall";

export interface VisualLayout {
  widthBP:  WidthBP;
  heightBP: HeightBP;
  width:    number;
  height:   number;
  // Derived flags — use these in JSX, not raw px comparisons
  showSuggestBar:   boolean;  // suggested questions strip
  showFollowUpChips: boolean; // post-answer follow-up chips
  showContextBar:   boolean;  // active filter pills strip
  showFeedback:     boolean;  // hover-reveal feedback row
  showAxisToggle:   boolean;  // "Customize axes" link in chart footer
  compactPadding:   boolean;  // reduce all padding ~40%
  chartTypePills:   "inline" | "dropdown"; // pill row vs single <select>
  suggestInline:    boolean;  // suggest bar beside compose (wide only)
}

export function computeLayout(vp: IViewport): VisualLayout {
  const w = Math.round(vp.width);
  const h = Math.round(vp.height);

  const widthBP: WidthBP =
    w < 320 ? "xs" :
    w < 480 ? "sm" :
    w < 640 ? "md" : "lg";

  const heightBP: HeightBP =
    h < 300 ? "compact" :
    h < 500 ? "normal"  : "tall";

  return {
    widthBP,
    heightBP,
    width:  w,
    height: h,
    showSuggestBar:    widthBP !== "xs" && heightBP !== "compact",
    showFollowUpChips: widthBP !== "xs",
    showContextBar:    heightBP !== "compact",
    showFeedback:      heightBP !== "compact",
    showAxisToggle:    widthBP !== "xs",
    compactPadding:    heightBP === "compact" || widthBP === "xs",
    chartTypePills:    widthBP === "xs" ? "dropdown" : "inline",
    suggestInline:     widthBP === "lg" && heightBP === "tall",
  };
}

// ─── CSS variable injection ───────────────────────────────────────────────────
// Call once per layout change. Sets CSS vars on the root element so the
// browser handles reflow — no React re-render needed for spacing changes.
export function applyCSSLayout(root: HTMLElement, layout: VisualLayout): void {
  const p = layout.compactPadding;
  root.style.setProperty("--genie-pad-x",    p ? "8px"  : "12px");
  root.style.setProperty("--genie-pad-y",    p ? "5px"  : "8px");
  root.style.setProperty("--genie-gap",      p ? "3px"  : "6px");
  root.style.setProperty("--genie-font-sm",  p ? "10px" : "11px");
  root.style.setProperty("--genie-font-md",  p ? "11px" : "12px");
  root.style.setProperty("--genie-font-lg",  p ? "12px" : "13px");
  root.style.setProperty("--genie-radius",   p ? "6px"  : "10px");
  root.style.setProperty("--genie-hdr-h",    p ? "28px" : "38px");
  root.style.setProperty("--genie-ctx-h",    layout.showContextBar ? (p ? "24px" : "30px") : "0px");
  root.style.setProperty("--genie-sug-h",    layout.showSuggestBar ? (p ? "40px" : "52px") : "0px");
  root.style.setProperty("--genie-compose-h",p ? "52px" : "68px");

  // Width on root so LESS can use it
  root.setAttribute("data-bp-w",  layout.widthBP);
  root.setAttribute("data-bp-h",  layout.heightBP);
}

// ─── Debounced resize hook ────────────────────────────────────────────────────
// Use inside visual.tsx — replaces direct setState calls in update().
//
// Usage:
//   private resizeHandler = createResizeHandler(300, (layout) => {
//     this.setState({ layout });
//   });
//
//   public update(options: VisualUpdateOptions) {
//     this.resizeHandler(options.viewport, this.rootRef.current);
//     // ... rest of update()
//   }

export function createResizeHandler(
  debounceMs: number,
  onLayout: (layout: VisualLayout) => void
): (vp: IViewport, root: HTMLElement | null) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastKey = "";

  return (vp: IViewport, root: HTMLElement | null) => {
    // Compute layout immediately for CSS vars (no React needed)
    const layout = computeLayout(vp);
    if (root) applyCSSLayout(root, layout);

    // Only trigger React re-render when breakpoint actually changes
    const key = `${layout.widthBP}-${layout.heightBP}`;
    if (key === lastKey) return; // same breakpoint, no re-render needed

    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      lastKey = key;
      onLayout(layout);
    }, debounceMs);
  };
}
