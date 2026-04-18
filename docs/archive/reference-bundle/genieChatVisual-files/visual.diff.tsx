// visual.tsx — DIFF / integration guide
// These are the exact changes to make. Surrounding code stays the same.
// Search for each ─── marker and apply the change.

// ─── 1. IMPORTS ───────────────────────────────────────────────────────────────
import { computeLayout, createResizeHandler, VisualLayout } from "./viewport";

// ─── 2. STATE — add layout to React state ─────────────────────────────────────
interface IState {
  // ... your existing state fields ...
  layout: VisualLayout;
}

// ─── 3. CLASS — add root ref and resize handler ───────────────────────────────
export class GenieVisual extends React.Component<IProps, IState> {
  private rootRef = React.createRef<HTMLDivElement>();

  // Debounce: 200ms feels instant but avoids 60 repaints per drag
  private resizeHandler = createResizeHandler(200, (layout) => {
    this.setState({ layout });
  });

  constructor(props: IProps) {
    super(props);
    this.state = {
      // ... your existing defaults ...
      layout: computeLayout({ width: 400, height: 500 }), // safe initial
    };
  }

  // ─── 4. UPDATE — wire resize into PBI lifecycle ────────────────────────────
  public update(options: VisualUpdateOptions): void {
    // REMOVE any existing: this.setState({ width: ..., height: ... })
    // REPLACE WITH:
    this.resizeHandler(options.viewport, this.rootRef.current);

    // ... rest of your update() logic (data mapping, settings, etc.) ...
  }

  // ─── 5. RENDER — attach rootRef and pass layout as data attributes ──────────
  public render(): JSX.Element {
    const { layout } = this.state;

    return (
      <div
        ref={this.rootRef}
        className="rx-genie-root"
        data-bp-w={layout.widthBP}   // used by LESS for breakpoint styles
        data-bp-h={layout.heightBP}
      >
        {/* ── Header ── always shown, compact padding when small */}
        <div className="rx-hdr">
          <div className="rx-hdr-logo">G</div>
          <span className="rx-hdr-name">Genie AI</span>
          <div className="rx-conn-badge">
            <div className="rx-conn-dot" />
            Connected
          </div>
          <button className="rx-hdr-icon">⚙</button>
        </div>

        {/* ── Context bar — hides when height < 300px ── */}
        {layout.showContextBar && (
          <div className="rx-ctx-bar">
            <span className="rx-ctx-label">Context</span>
            {/* render active filter pills from this.props.dataViews */}
          </div>
        )}

        {/* ── Thread — flex:1 fills all remaining space ── */}
        <div className="rx-thread">
          {/* message rendering here */}
        </div>

        {/* ── Suggested questions — hides at xs width or compact height ── */}
        {layout.showSuggestBar && !layout.suggestInline && (
          <div className="rx-sug-bar">
            {/* suggested chips */}
          </div>
        )}

        {/* ── Compose ── */}
        <div className="rx-compose">
          <div className="rx-compose-box">
            <textarea
              className="rx-cta"
              placeholder="Ask a question about your data..."
            />
            {/* suggested chips inline when lg+tall */}
            {layout.suggestInline && (
              <div className="rx-sug-inline">
                {/* chips */}
              </div>
            )}
            <button className="rx-send-btn">↑</button>
          </div>
          <div className="rx-compose-foot">
            <div className="rx-mode-grp">
              <button className="rx-mpill rx-mpill--on">Chat</button>
              <button className="rx-mpill">Agent</button>
            </div>
            {/* hide keyboard hint at xs */}
            {layout.widthBP !== "xs" && (
              <span className="rx-hint">Enter ↵ to send</span>
            )}
          </div>
        </div>
      </div>
    );
  }
}
