import powerbi from "powerbi-visuals-api";
import IFilter = powerbi.IFilter;
import * as React from "react";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";

import "../style/visual.less";

import { buildContext, buildGovernancePosture, ContextSummary, FilterDimension, safeContextText } from "./contextBuilder";
import {
    AssistantAction,
    AssistantHomePayload,
    AssistantIntent,
    AssistantProfileMetadata,
    ConfidenceLevel,
    ConfidenceResult,
    GenieClient,
    GenieConfig,
    GenieHistoryEntry,
    GenieMessage,
    OutputMode,
    ProxyHealthInfo,
    UserMode
} from "./genie";
import {
    GenieVisualSettings,
    toGenieVisualSettings,
    VisualFormattingSettingsModel
} from "./settings";
import { getKBSystemPrompt, getKBChatHint, parseOrgRules, getSupervisorSystemPrompt } from "./knowledgeBase";
import { buildInsightsCacheKey, readInsightsCache, writeInsightsCache, clearInsightsCache, pruneInsightsCache } from "./insightsCache";
import {
    Backend,
    BACKEND_LABELS,
    BACKENDS,
    decode as decodeConnection,
    encode as encodeConnection,
    isSupported as isConnectionPairSupported,
    requiredFields as requiredConnectionFields,
    Transport,
    TRANSPORT_LABELS,
    TRANSPORTS
} from "./connectionMatrix";
import { ProgressIndicator } from "./progressIndicator";
import { describeGenieStatus, describeInsightsStage, formatHelperRunLabel, HelperChipView, inferIconFromLabel, ProgressStep, StepState } from "./progressVocab";
import {
    ALL_FILTER_VALUE,
    AREA_PROMPTS,
    areFilterSelectionsEqual,
    analyzeDataShape,
    buildBasicFilter,
    buildBarStyle,
    buildFullContext,
    buildGenieRequest,
    buildHomeContextPayload,
    buildInsightsPrompt,
    buildInsightsStagePrompts,
    buildLinePoints,
    buildLocalHomeModel,
    CHART_OPTIONS,
    ChartKind,
    ChartRange,
    detectViewIntent,
    ChartSeriesPoint,
    ClusteredSeriesPoint,
    collectHighlights,
    computePointY,
    copyText,
    createLocalId,
    createRiskInsights,
    createOpportunityInsights,
    createChangeInsights,
    DataShape,
    dedupeActions,
    describeScope,
    detectNumericColumns,
    extractChartSeries,
    extractClarifyingActions,
    formatCell,
    formatChartDate,
    formatCellForTooltip,
    formatGenieStatus,
    formatNumber,
    formatRelativeTime,
    formatTableAsCsv,
    formatTableNumber,
    getAvailableMessageViews,
    getChartRange,
    getConfigIssues,
    getConfigWarnings,
    computeConnectionStatus,
    getDefaultViewMode,
    getRoleSubtitle,
    getYAxisTicks,
    GuidedArea,
    highlightSql,
    INSIGHTS_PROMPT_SUGGESTIONS,
    isClarifyingQuestion,
    ISO_DATE_RE,
    isNumericString,
    mapAreaToIntent,
    mergeHomePayload,
    normalizeText,
    normalizeUserMode,
    parseFormatRules,
    pickGuidedFilters,
    pruneUnavailableFilters,
    setActiveFormatRules,
    STATIC_ACTIONS,
    extractAndStripClarifiers,
    titleCase,
    validateAssignedFields,
} from "./visualHelpers";
import { buildThemeFromHost, buildThemeStyle, mergeTheme, ThemeName } from "./themeConfig";

import IViewport = powerbi.IViewport;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
type MessageRole = "assistant" | "user" | "system";
type StageStatus = "idle" | "pending" | "running" | "done" | "error";

// ─── Multi-space types & utility ──────────────────────────────────────────────

type SpaceKey = "space1" | "space2" | "space3" | "space4" | "space5" | "space6" | "space7" | "space8" | "space9" | "space10";

interface ActiveSpaceConfig {
    key: SpaceKey;
    label: string;
    genieConfig: GenieConfig;
}

function buildActiveSpaces(settings: GenieVisualSettings, roleMode: UserMode): ActiveSpaceConfig[] {
    const base = {
        host:             settings.host,
        apiBaseUrl:       settings.connectionMode === "gateway" ? "" : settings.apiBaseUrl,
        assistantProfile: settings.connectionMode === "supervisor"
            ? (settings.assistantProfile.trim() || "supervisor")
            : settings.assistantProfile,
        token:            settings.token,
        spaceId:          settings.spaceId,
        warehouseId:      settings.warehouseId,
        proxyKey:         settings.proxyKey,
        userMode:         roleMode,
        connectionMode:   settings.connectionMode
    };

    if (settings.connectionMode === "supervisor") {
        return [{
            key: "space1",
            label: settings.supervisorAgentName.trim() || "Supervisor",
            genieConfig: { ...base, spaceId: "" }
        }];
    }

    const spaces: ActiveSpaceConfig[] = [{ key: "space1", label: "Primary", genieConfig: base }];
    if (!settings.multiSpaceEnabled) return spaces;

    // IDEA-011: 9 additional slots are persisted on disk but only the
    // first `multiSpaceCount` slots are honoured at runtime. Slots beyond
    // the count are effectively dormant — even if their fields are
    // populated they don't appear as tabs or get queried by the
    // supervisor. Toggling the count up or down doesn't lose the
    // persisted slot data.
    const allExtras: { key: SpaceKey; label: string; profile: string; spaceId: string; host: string; token: string }[] = [
        { key: "space2",  label: settings.space2Label,  profile: settings.space2AssistantProfile,  spaceId: settings.space2SpaceId,  host: settings.space2Host,  token: settings.space2Token },
        { key: "space3",  label: settings.space3Label,  profile: settings.space3AssistantProfile,  spaceId: settings.space3SpaceId,  host: settings.space3Host,  token: settings.space3Token },
        { key: "space4",  label: settings.space4Label,  profile: settings.space4AssistantProfile,  spaceId: settings.space4SpaceId,  host: settings.space4Host,  token: settings.space4Token },
        { key: "space5",  label: settings.space5Label,  profile: settings.space5AssistantProfile,  spaceId: settings.space5SpaceId,  host: settings.space5Host,  token: settings.space5Token },
        { key: "space6",  label: settings.space6Label,  profile: settings.space6AssistantProfile,  spaceId: settings.space6SpaceId,  host: settings.space6Host,  token: settings.space6Token },
        { key: "space7",  label: settings.space7Label,  profile: settings.space7AssistantProfile,  spaceId: settings.space7SpaceId,  host: settings.space7Host,  token: settings.space7Token },
        { key: "space8",  label: settings.space8Label,  profile: settings.space8AssistantProfile,  spaceId: settings.space8SpaceId,  host: settings.space8Host,  token: settings.space8Token },
        { key: "space9",  label: settings.space9Label,  profile: settings.space9AssistantProfile,  spaceId: settings.space9SpaceId,  host: settings.space9Host,  token: settings.space9Token },
        { key: "space10", label: settings.space10Label, profile: settings.space10AssistantProfile, spaceId: settings.space10SpaceId, host: settings.space10Host, token: settings.space10Token },
    ];
    const cap = Math.min(9, Math.max(1, settings.multiSpaceCount || 3));
    const extras = allExtras.slice(0, cap);
    for (const s of extras) {
        if (!s.label.trim()) continue;
        spaces.push({
            key: s.key,
            label: s.label.trim(),
            genieConfig: {
                ...base,
                assistantProfile: s.profile.trim() || base.assistantProfile,
                spaceId:          s.spaceId.trim()  || base.spaceId,
                host:             s.host.trim()     || base.host,
                token:            s.token.trim()    || base.token,
            }
        });
    }
    return spaces;
}

interface ChatMessageViewModel extends GenieMessage {
    role: MessageRole;
    viewMode?: OutputMode;
    feedback?: "up" | "down";
    feedbackComment?: string;
    feedbackReason?: string;
    sourceQuestion?: string;
    statusSteps?: string[];
    currentStatus?: string;
    /** Wall-clock when this message entered RUNNING state. Used by the
     * unified ProgressIndicator to show elapsed time. */
    startedAt?: number;
    /** Per-helper chips (supervisor streaming, IDEA-020 Phase 5). One chip
     * per Genie helper the supervisor fans out to; state transitions
     * pending → active → done/failed as NDJSON events arrive. */
    helperChips?: HelperChipView[];
    /** Forced chart type derived from the user's question intent
     * ("show me a bar chart of …"). When set, the chart renderer uses
     * this instead of the auto-recommended chart kind. */
    forcedChartType?: ChartKind;
}

interface AppProps {
    settings: GenieVisualSettings;
    context: ContextSummary;
    host: IVisualHost;
    viewport: IViewport;
    configIssues: string[];
    configWarnings: string[];
    hostPalette: Record<string, any> | null;
}

export class Visual implements IVisual {
    private readonly host: IVisualHost;
    private readonly root: Root;
    private readonly formattingSettingsService: FormattingSettingsService;
    private formattingSettingsModel: VisualFormattingSettingsModel;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.root = createRoot(options.element);
        this.formattingSettingsService = new FormattingSettingsService(this.host.createLocalizationManager());
        this.formattingSettingsModel = new VisualFormattingSettingsModel();
    }

    public update(options: VisualUpdateOptions): void {
        const dataView = options.dataViews?.[0];
        if (dataView) {
            this.formattingSettingsModel = this.formattingSettingsService.populateFormattingSettingsModel(
                VisualFormattingSettingsModel,
                dataView
            );
        }

        const settings = toGenieVisualSettings(this.formattingSettingsModel);
        const context = buildContext(dataView, collectHighlights(dataView));
        // Prepend the author-declared governance posture so Genie sees the
        // same trust boundary the header badge advertises. Emits nothing for
        // the default Shared-PAT + UC-off state, keeping the prompt lean.
        const governanceText = buildGovernancePosture({
            ucRowFiltersEnforced: settings.ucRowFiltersEnforced,
            ucColumnMasksEnforced: settings.ucColumnMasksEnforced,
            authMode: settings.authMode
        });
        if (governanceText) {
            context.contextText = [governanceText, context.contextText].filter(Boolean).join("\n\n");
            context.safeContextText = safeContextText(context.contextText);
        }
        const configIssues = getConfigIssues(settings);
        // Field-binding mismatches are informational: the visual still works,
        // but the author should either add the names to the override list or
        // clear it to re-enable auto-sync. Route as a warning (amber pill) not
        // a blocking error (red pill).
        const configWarnings = [
            ...getConfigWarnings(settings),
            ...validateAssignedFields(context, settings.genieFields)
        ];
        // Capture host colour palette for "Use Report Theme" mode.
        // colorPalette may be undefined in older SDK versions — guard safely.
        const palette = (this.host as any).colorPalette ?? null;

        const props: AppProps = {
            settings,
            context,
            host: this.host,
            viewport: options.viewport,
            configIssues,
            configWarnings,
            hostPalette: palette
        };

        this.root.render(<VisualErrorBoundary><App {...props} /></VisualErrorBoundary>);
    }

    public getFormattingModel() {
        return this.formattingSettingsService.buildFormattingModel(this.formattingSettingsModel);
    }

    public destroy(): void {
        this.root.unmount();
    }
}

// Catches render-time exceptions anywhere in the tree so a single bad
// state shape (e.g. a malformed Genie response that triggers an unexpected
// null) doesn't blank the whole visual in Power BI. Without this, any
// render throw unmounts <App /> and the host shows an empty pane with no
// error path back.
class VisualErrorBoundary extends React.Component<
    { children: React.ReactNode },
    { error: Error | null }
> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { error: null };
    }
    static getDerivedStateFromError(error: Error) {
        return { error };
    }
    componentDidCatch(error: Error, info: React.ErrorInfo) {
        // eslint-disable-next-line no-console
        console.error("[gn-visual] render error:", error, info?.componentStack);
    }
    render() {
        if (this.state.error) {
            return (
                <div style={{ padding: 24, fontFamily: "Segoe UI, sans-serif", color: "#444" }}>
                    <h3 style={{ marginTop: 0, color: "#a00" }}>UniBridge AI hit an unexpected error</h3>
                    <p>The visual stopped rendering because of a runtime issue. Reload the report or refresh the page to try again.</p>
                    <details style={{ marginTop: 12 }}>
                        <summary style={{ cursor: "pointer" }}>Technical detail</summary>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: 11, marginTop: 8 }}>{this.state.error.message}</pre>
                    </details>
                    <button
                        style={{ marginTop: 12, padding: "6px 12px", cursor: "pointer" }}
                        onClick={() => this.setState({ error: null })}
                    >
                        Try again
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

function App(props: AppProps) {
    const roleMode = normalizeUserMode(props.context.dataUserRole || "manager");
    const viewerUserKey = (props.context.dataUserId || "").trim().toLowerCase();
    const canViewAllHistory = /^(author|admin|administrator|owner|superuser|super-user|developer)$/i.test(roleMode);
    // Compact header layout. The viewport breakpoint stays at 600 px for the
    // historical "auto" behaviour; settings.compactMode lets a report author
    // force-on (always compact) or force-off (never compact) regardless of width.
    const compactMode = props.settings.compactMode || "auto";
    const compact = compactMode === "on" || (compactMode !== "off" && props.viewport.width < 600);
    const canShowSql = props.settings.showSql || roleMode === "analyst";
    const canShowTrace = props.settings.showTrace || props.settings.devMode || roleMode === "analyst";

    const kbFlags = useMemo(() => ({
        enabled: props.settings.kbEnabled,
        charts: props.settings.kbChartRules,
        stats: props.settings.kbStatRules,
        reporting: props.settings.kbReportingRules
    }), [
        props.settings.kbEnabled,
        props.settings.kbChartRules,
        props.settings.kbStatRules,
        props.settings.kbReportingRules
    ]);

    const themeStyle = useMemo(() => {
        if (props.settings.useReportTheme && props.hostPalette) {
            return buildThemeStyle(buildThemeFromHost(props.hostPalette));
        }
        const tokens = mergeTheme(props.settings.themeName as ThemeName, {
            accent: props.settings.brandAccentColor,
            text: props.settings.brandTextColor,
            bg: props.settings.brandBgColor,
            fontFamily: props.settings.brandFontFamily
        });
        return buildThemeStyle(tokens);
    }, [
        props.settings.useReportTheme,
        props.hostPalette,
        props.settings.themeName,
        props.settings.brandAccentColor,
        props.settings.brandTextColor,
        props.settings.brandBgColor,
        props.settings.brandFontFamily
    ]);

    const guidedFilters = useMemo(
        () => pickGuidedFilters(props.context.availableFilters),
        [props.context.availableFilters]
    );
    // ── Multi-space client map ────────────────────────────────────────────────
    const [activeSpaceKey, setActiveSpaceKey] = useState<SpaceKey>("space1");
    const activeSpaces = useMemo(() => buildActiveSpaces(props.settings, roleMode), [props.settings, roleMode]);
    const clientMap = useMemo(() => {
        const map = new Map<SpaceKey, GenieClient>();
        activeSpaces.forEach(space => map.set(space.key, new GenieClient(space.genieConfig)));
        return map;
    }, [activeSpaces]);
    const activeSpace = activeSpaces.find(space => space.key === activeSpaceKey) ?? activeSpaces[0];
    const activeClient = clientMap.get(activeSpace?.key ?? "space1") ?? null;

    // ── Per-space conversation + message state ────────────────────────────────
    const [conversationMap, setConversationMap] = useState<Record<string, string>>({});
    const [messageMap,      setMessageMap]      = useState<Record<string, ChatMessageViewModel[]>>({});
    const messages             = messageMap[activeSpaceKey] ?? [];

    // Reset the conversation map when the user switches connection mode or
    // changes the upstream host. Conversation IDs are scoped to a specific
    // (host, space) pair — reusing one issued under proxy mode against a
    // different direct-mode host produces a 404. The message history stays
    // (the user can still scroll back); only the routing key resets so the
    // next message starts a fresh conversation in the new context.
    const connectionContextKey = `${props.settings.connectionMode}|${props.settings.host}|${props.settings.apiBaseUrl}`;
    useEffect(() => {
        setConversationMap({});
    }, [connectionContextKey]);

    // ── Per-space insights state ──────────────────────────────────────────────
    const [insightsResultMap,    setInsightsResultMap]    = useState<Record<string, ChatMessageViewModel | null>>({});
    const [insightsBusyMap,      setInsightsBusyMap]      = useState<Record<string, boolean>>({});
    const [stageStatusesMap,     setStageStatusesMap]     = useState<Record<string, StageStatus[]>>({});
    const [insightsGeneratedAtMap, setInsightsGeneratedAtMap] = useState<Record<string, number | null>>({});
    // IDEA-008: clarifying follow-up questions extracted from Insights stage
    // content. Accumulated across stages, deduplicated, and rendered as a
    // chip strip at the bottom of the Insights view + injected into the
    // Chat tab's compose suggestion area when the user clicks one.
    const [insightsFollowUps, setInsightsFollowUps] = useState<Record<string, string[]>>({});
    // Live Genie poll status per stage — keyed `${spaceKey}:${stageIdx}` →
    // friendly label ("Pulling the data…"). Drives the (sub-status) shown
    // in parens after the active stage's polished label.
    const [insightsStageLiveStatus, setInsightsStageLiveStatus] = useState<Record<string, string>>({});
    const insightsResult    = insightsResultMap[activeSpaceKey]    ?? null;
    const insightsBusy      = insightsBusyMap[activeSpaceKey]      ?? false;
    const stageStatuses     = stageStatusesMap[activeSpaceKey]     ?? [];
    const insightsGeneratedAt = insightsGeneratedAtMap[activeSpaceKey] ?? null;
    const activeFollowUps   = insightsFollowUps[activeSpaceKey]    ?? [];

    const appliedFiltersRef = useRef<Record<string, IFilter>>({});
    const chatRef = useRef<HTMLDivElement | null>(null);
    const [area, setArea] = useState<GuidedArea>("performance");
    const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});
    const [showFilters, setShowFilters] = useState(true);
    const [home, setHome] = useState<AssistantHomePayload>(() => buildLocalHomeModel(props.context, roleMode));
    const [question, setQuestion] = useState("");
    const [busy, setBusy] = useState(false);
    const [devPanel, setDevPanel] = useState<"" | "diagnostics" | "session" | "setup">("");
    const [showDevModal, setShowDevModal] = useState(false);
    const [activeTab, setActiveTab] = useState<"insights" | "chat">("insights");
    const [insightsCustomPrompt, setInsightsCustomPrompt] = useState("");
    const [insightsActivePromptId, setInsightsActivePromptId] = useState<string | null>(null);
    const [showHistory, setShowHistory] = useState(false);
    const [historyItems, setHistoryItems] = useState<GenieHistoryEntry[]>([]);
    const [historyBusy, setHistoryBusy] = useState(false);
    const [historyError, setHistoryError] = useState("");
    const [historyIncludeAll, setHistoryIncludeAll] = useState(false);
    const setupPanelVisible = props.settings.showSetupAccess && devPanel === "setup";

    // Setup panel state lifted to App so it survives tab switches inside the
    // Developer Tools modal (Diagnostics ↔ Session Log ↔ Setup). Otherwise the
    // SetupPanel would unmount on every tab change and lose any in-progress
    // edits the user hadn't yet applied.
    const [setupIsEditing, setSetupIsEditing] = useState(false);
    const [setupDraft, setSetupDraft] = useState<SetupDraft>(() => setupDraftFromSettings(props.settings));
    // When NOT editing, keep draft in sync with the persisted settings so the
    // summary view always shows the latest applied values after PBI's
    // persistProperties round-trip propagates back through props. Watching the
    // entire settings object would re-run on every unrelated theme/header
    // tweak, so we explicitly depend on the snapshot signature instead.
    const settingsSignature = JSON.stringify(props.settings);
    useEffect(() => {
        if (setupIsEditing) return;
        setSetupDraft(setupDraftFromSettings(props.settings));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [setupIsEditing, settingsSignature]);

    // Confidence scoring — async, fires after answer renders
    const [confidenceLog, setConfidenceLog] = useState<ConfidenceResult[]>([]);
    const [confidencePending, setConfidencePending] = useState(false);
    const [showConfidencePanel, setShowConfidencePanel] = useState(false);

    // Copy-button feedback — Power BI Desktop's WebView2 sandbox blocks the
    // Clipboard API and execCommand can succeed silently; the user needs a
    // visible signal that the click took. Each Copy button writes its key
    // (e.g. "insights") into copiedFlash for ~1.5 s so the label can render
    // "✓ Copied!" in place of the icon.
    const [copiedFlash, setCopiedFlash] = useState<Record<string, boolean>>({});
    const flashCopy = useCallback((key: string, text: string) => {
        if (!text) return;
        copyText(text);
        setCopiedFlash(prev => ({ ...prev, [key]: true }));
        setTimeout(() => setCopiedFlash(prev => ({ ...prev, [key]: false })), 1500);
    }, []);

    // ── Cross-space sync + fusion ─────────────────────────────────────────────
    // syncMode: when on, every chat question is broadcast to ALL active spaces
    //           in parallel; each space answer is stored in its own bucket.
    // fusionPending: true while the synthesis call is in flight.
    // fusionResult: the synthesised answer rendered above the normal chat area.
    const [syncMode, setSyncMode] = useState(false);
    const [fusionPending, setFusionPending] = useState(false);
    const [fusionResult, setFusionResult] = useState<ChatMessageViewModel | null>(null);
    // Progressive load: one Genie call per section. Statuses are now per-space
    // (stageStatusesMap above). Titles are global because the stage structure
    // follows the active prompt set and is refreshed on each run.
    const [pendingStageTitles, setPendingStageTitles] = useState<string[]>([]);
    // Tick every 15s so the "N seconds ago" label in the insights header
    // stays fresh without burning CPU. A faster 1s tick is layered on top
    // (see the busy-tick effect below) only while a chat / fusion run is
    // in flight, so the unified ProgressIndicator's `m:ss` timer updates
    // smoothly without paying that cost when the visual is idle.
    const [nowTick, setNowTick] = useState(Date.now());
    useEffect(() => {
        const id = window.setInterval(() => setNowTick(Date.now()), 15000);
        return () => window.clearInterval(id);
    }, []);

    // Prune stale localStorage Insights cache entries on mount. Without this
    // the cache grows monotonically (every new key adds an entry, expiry
    // only happens at read time for the SAME key). After heavy use the
    // 5MB localStorage quota fills up and writes silently fail — so we
    // sweep once per visual lifetime to keep it bounded.
    useEffect(() => {
        try {
            pruneInsightsCache();
        } catch {
            /* best-effort housekeeping; never fail the mount */
        }
    }, []);
    // Faster 1s tick — only mounted while something is in flight so the
    // ProgressIndicator timer updates smoothly during chat / fusion runs.
    const fastTickActive = busy || (fusionResult?.status === "RUNNING");
    useEffect(() => {
        if (!fastTickActive) return;
        const id = window.setInterval(() => setNowTick(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [fastTickActive]);

    // Proactive proxy health probe state — declared here; the probe
    // function + auto-fire effect are wired AFTER logSession is defined
    // (search "probeProxyHealth =").
    const [proxyHealth, setProxyHealth] = useState<ProxyHealthInfo | null>(null);
    const [proxyHealthProbing, setProxyHealthProbing] = useState(false);
    const [insightsElapsedMap, setInsightsElapsedMap] = useState<Record<string, number>>({});
    const insightsElapsed = insightsElapsedMap[activeSpaceKey] ?? 0;
    const insightsStartTimeRef = useRef<Record<string, number>>({});
    useEffect(() => {
        if (!insightsBusy) {
            setInsightsElapsedMap(prev => ({ ...prev, [activeSpaceKey]: 0 }));
            return;
        }
        insightsStartTimeRef.current[activeSpaceKey] = Date.now();
        const id = window.setInterval(() => {
            setInsightsElapsedMap(prev => ({
                ...prev,
                [activeSpaceKey]: Math.floor((Date.now() - (insightsStartTimeRef.current[activeSpaceKey] ?? Date.now())) / 1000)
            }));
        }, 1000);
        return () => window.clearInterval(id);
    }, [insightsBusy, activeSpaceKey]);

    // Drive the unified <ProgressIndicator> from the existing per-stage
    // status array. State machine: idle/pending → "pending", running →
    // "active", done → "done", error → "failed". Friendly text comes from
    // describeInsightsStage so we never show raw HEADLINE/KPI strings.
    const insightsProgressSteps = useMemo<ProgressStep[]>(() => {
        return stageStatuses.map((status, i) => {
            const title = pendingStageTitles[i] ?? `Stage ${i + 1}`;
            const friendly = describeInsightsStage(title);
            const state: StepState =
                status === "running" ? "active" :
                status === "done"    ? "done"   :
                status === "error"   ? "failed" : "pending";
            // Surface the live Genie poll status for the running stage as
            // a parenthetical sub-label ("Spotting trends (Pulling the data…)").
            const sub = state === "active"
                ? insightsStageLiveStatus[`${activeSpaceKey}:${i}`]
                : undefined;
            return { id: `insights-${i}`, label: friendly.label, icon: friendly.icon, state, subLabel: sub };
        });
    }, [stageStatuses, pendingStageTitles, insightsStageLiveStatus, activeSpaceKey]);
    const insightsAllDone = stageStatuses.length > 0 && stageStatuses.every(s => s === "done" || s === "error");
    const insightsAnyError = stageStatuses.some(s => s === "error");

    const insightsFiredRef = useRef<Record<string, boolean>>({});
    const computeInsightsCacheKey = useCallback((spaceKey: SpaceKey): string => {
        const space = activeSpaces.find(s => s.key === spaceKey);
        return buildInsightsCacheKey({
            spaceKey,
            assistantProfile: space?.genieConfig.assistantProfile || "",
            spaceId: space?.genieConfig.spaceId || "",
            connectionMode: space?.genieConfig.connectionMode || "",
            roleMode,
            selectedFilters,
            customPromptId: insightsActivePromptId,
            customPromptText: insightsCustomPrompt,
            kbFlags
        });
    }, [activeSpaces, roleMode, selectedFilters, insightsActivePromptId, insightsCustomPrompt, kbFlags]);
    const sessionLogRef = useRef<string[]>([]);
    const [sessionLogVersion, setSessionLogVersion] = useState(0);
    const logSession = useCallback((level: "INFO" | "ERROR" | "WARN", message: string) => {
        const ts = new Date().toISOString().slice(11, 23);
        sessionLogRef.current.push(`[${ts}] ${level}: ${message}`);
        if (sessionLogRef.current.length > 200) sessionLogRef.current.splice(0, 50);
        setSessionLogVersion(v => v + 1);
    }, []);
    const copySessionLog = useCallback(() => {
        const text = sessionLogRef.current.join("\n");
        // Goes through the shared copyText helper so we pick up the
        // execCommand fallback that the PBI Desktop sandbox actually accepts.
        copyText(text);
    }, []);

    // Proactive proxy health probe (BUG-002 + IDEA-015). Fires once on
    // mount and again whenever proxy URL or auth fields change. Surfaces
    // "Proxy offline" before the first request, instead of waiting for
    // a chat / insights call to fail. The probe is a cheap GET /health
    // with a 5s timeout; failures resolve gracefully (no thrown error).
    const probeProxyHealth = useCallback(async () => {
        if (props.settings.connectionMode === "direct") {
            setProxyHealth({ ok: true, mode: "direct" });
            return;
        }
        if (!props.settings.apiBaseUrl.trim()) {
            setProxyHealth({ ok: false, mode: "proxy", error: "Proxy URL is not configured." });
            return;
        }
        setProxyHealthProbing(true);
        try {
            const client = new GenieClient(props.settings);
            const info = await client.checkProxyHealth();
            setProxyHealth(info);
            if (info.ok) {
                logSession("INFO", `Proxy /health: OK (${info.profiles?.length ?? 0} profiles, source: ${info.configSource ?? "unknown"}).`);
            } else {
                logSession("WARN", `Proxy /health: ${info.error || "unreachable"}`);
            }
        } finally {
            setProxyHealthProbing(false);
        }
    }, [props.settings.connectionMode, props.settings.apiBaseUrl, props.settings.token, props.settings.proxyKey, logSession, props.settings]);
    useEffect(() => {
        void probeProxyHealth();
    }, [probeProxyHealth]);
    const currentScope = describeScope(selectedFilters, guidedFilters);
    const promptContextPreview = useMemo(
        () => buildFullContext(
            props.context,
            selectedFilters,
            props.settings.domainGuidance,
            props.settings.sendContextToGenie
        ),
        [
            props.context,
            selectedFilters,
            props.settings.domainGuidance,
            props.settings.sendContextToGenie
        ]
    );

    const formatRules = useMemo(
        () => parseFormatRules(props.settings.domainGuidance),
        [props.settings.domainGuidance]
    );

    const setActiveMessages = useCallback<React.Dispatch<React.SetStateAction<ChatMessageViewModel[]>>>((next) => {
        const spaceKey = activeSpaceKey;
        setMessageMap(previous => ({
            ...previous,
            [spaceKey]: typeof next === "function"
                ? (next as (value: ChatMessageViewModel[]) => ChatMessageViewModel[])(previous[spaceKey] ?? [])
                : next
        }));
    }, [activeSpaceKey]);

    const setSpaceMessages = useCallback((
        spaceKey: SpaceKey,
        next: React.SetStateAction<ChatMessageViewModel[]>
    ) => {
        setMessageMap(previous => ({
            ...previous,
            [spaceKey]: typeof next === "function"
                ? (next as (value: ChatMessageViewModel[]) => ChatMessageViewModel[])(previous[spaceKey] ?? [])
                : next
        }));
    }, []);

    const setSpaceInsightsResult = useCallback((
        spaceKey: SpaceKey,
        next: React.SetStateAction<ChatMessageViewModel | null>
    ) => {
        setInsightsResultMap(previous => ({
            ...previous,
            [spaceKey]: typeof next === "function"
                ? (next as (value: ChatMessageViewModel | null) => ChatMessageViewModel | null)(previous[spaceKey] ?? null)
                : next
        }));
    }, []);

    const setSpaceStageStatuses = useCallback((
        spaceKey: SpaceKey,
        next: React.SetStateAction<StageStatus[]>
    ) => {
        setStageStatusesMap(previous => ({
            ...previous,
            [spaceKey]: typeof next === "function"
                ? (next as (value: StageStatus[]) => StageStatus[])(previous[spaceKey] ?? [])
                : next
        }));
    }, []);

    // Apply parsed format rules as an effect (not during render) so that
    // React's concurrent rendering / Strict Mode double-invocation does not
    // corrupt the module-scoped rules state in visualHelpers.
    useEffect(() => {
        setActiveFormatRules(formatRules);
    }, [formatRules]);

    useEffect(() => {
        if (!activeSpaces.some(space => space.key === activeSpaceKey)) {
            setActiveSpaceKey("space1");
        }
    }, [activeSpaces, activeSpaceKey]);

    useEffect(() => {
        return () => {
            clientMap.forEach(client => client.cancel?.());
        };
    }, [clientMap]);

    // Prune any filter selections that reference dimensions no longer available.
    // Separated from the home-fetch effect so it doesn't re-fire on every
    // selectedFilters change (which would otherwise be a dependency loop).
    useEffect(() => {
        setSelectedFilters(previous => {
            const next = pruneUnavailableFilters(previous, guidedFilters);
            return areFilterSelectionsEqual(previous, next) ? previous : next;
        });
    }, [guidedFilters]);

    // Fetch (or rebuild) the Home snapshot payload whenever inputs change.
    useEffect(() => {
        const localHome = buildLocalHomeModel(props.context, roleMode);
        startTransition(() => setHome(localHome));

        if (!props.settings.apiBaseUrl.trim() || !props.settings.sendContextToGenie) {
            return;
        }

        const client = activeClient;
        if (!client) {
            return;
        }

        let cancelled = false;
        client.getHome({
            ...buildHomeContextPayload(
                props.context,
                selectedFilters,
                guidedFilters,
                roleMode,
                currentScope,
                promptContextPreview
            )
        }).then(remoteHome => {
            if (!cancelled && remoteHome) {
                startTransition(() => setHome(mergeHomePayload(localHome, remoteHome)));
            }
        }).catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, [
        props.context,
        guidedFilters,
        promptContextPreview,
        props.settings.apiBaseUrl,
        props.settings.sendContextToGenie,
        roleMode,
        selectedFilters,
        currentScope,
        activeClient,
        activeSpaceKey
    ]);

    useEffect(() => {
        const node = chatRef.current;
        if (node) {
            node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
        }
    }, [messages.length]);

    const activeGenieConfig = activeSpace?.genieConfig;
    const isSupervisorMode = props.settings.connectionMode === "supervisor";
    const isConfigured = activeGenieConfig
        ? isSupervisorMode
            ? props.settings.apiBaseUrl.trim().length > 0
            : props.settings.apiBaseUrl.trim().length > 0
                ? Boolean(activeGenieConfig.host.trim() && (activeGenieConfig.assistantProfile.trim().length > 0 || activeGenieConfig.spaceId.trim().length > 0))
                : Boolean(activeGenieConfig.host.trim() && activeGenieConfig.token.trim() && activeGenieConfig.spaceId.trim())
        : false;

    const runAssistant = async (input: string, intent: AssistantIntent) => {
        const trimmed = input.trim();
        const client = activeClient;
        const spaceKey = activeSpaceKey;
        const conversationId = conversationMap[spaceKey] ?? "";

        // Client-side short-circuit for empty questions to prevent unnecessary proxy calls.
        if (!trimmed) {
            return;
        }

        if (!client || !isConfigured || busy) {
            return;
        }

        const userMessage: ChatMessageViewModel = {
            id: createLocalId("user"),
            role: "user",
            status: "COMPLETED",
            content: trimmed
        };
        const pendingId = createLocalId("pending");

        setBusy(true);
        logSession("INFO", `Question: ${trimmed.slice(0, 120)}${trimmed.length > 120 ? "..." : ""}`);
        setSpaceMessages(spaceKey, previous => [...previous, userMessage, {
            id: pendingId,
            role: "assistant",
            status: "RUNNING",
            content: "Looking into your question…",
            viewMode: "narrative",
            sourceQuestion: trimmed,
            currentStatus: "Getting started…",
            statusSteps: ["Getting started…"],
            startedAt: Date.now()
        }]);

        try {
            const request = buildGenieRequest(
                trimmed,
                intent,
                props.context,
                selectedFilters,
                props.settings.domainGuidance,
                props.settings.sendContextToGenie,
                {
                    omitDomainGuidance: !!conversationId,
                    kbFlags
                }
            );

            // Supervisor mode (IDEA-020 Phase 5): use the NDJSON streaming
            // endpoint so per-helper chips light up as each Genie helper
            // returns. Falls through to the legacy non-streaming path on
            // any error so older proxies (without /start-stream) keep
            // working — the catch is silent and the standard path takes over.
            if (isSupervisorMode) {
                try {
                    const streamResult = await client.startSupervisorStream(
                        request,
                        {
                            onFanoutStart: (helpers) => {
                                const chips: HelperChipView[] = helpers.map(h => ({
                                    id: h.name,
                                    displayName: h.displayName,
                                    state: "pending"
                                }));
                                setSpaceMessages(spaceKey, prev => prev.map(m => m.id === pendingId
                                    ? { ...m, helperChips: chips, currentStatus: `Calling on ${helpers.length} helper${helpers.length === 1 ? "" : "s"}…`, statusSteps: [...(m.statusSteps ?? []), `Calling on ${helpers.length} helper${helpers.length === 1 ? "" : "s"}…`] }
                                    : m));
                            },
                            onHelperStart: (helper) => {
                                setSpaceMessages(spaceKey, prev => prev.map(m => {
                                    if (m.id !== pendingId) return m;
                                    const chips = (m.helperChips ?? []).map(c => c.id === helper.name ? { ...c, state: "active" as StepState } : c);
                                    const stepLabel = formatHelperRunLabel(helper.displayName, helper.dataDomain);
                                    const steps = m.statusSteps ?? [];
                                    const nextSteps = steps.includes(stepLabel) ? steps : [...steps, stepLabel];
                                    return { ...m, helperChips: chips, currentStatus: stepLabel, statusSteps: nextSteps };
                                }));
                            },
                            onHelperDone: (helper, ok, elapsedMs) => {
                                setSpaceMessages(spaceKey, prev => prev.map(m => m.id === pendingId
                                    ? { ...m, helperChips: (m.helperChips ?? []).map(c => c.id === helper.name ? { ...c, state: ok ? "done" as StepState : "failed" as StepState, elapsedMs } : c) }
                                    : m));
                            },
                            onSynthesisStart: () => {
                                setSpaceMessages(spaceKey, prev => prev.map(m => {
                                    if (m.id !== pendingId) return m;
                                    const label = "Pulling everything together…";
                                    const steps = m.statusSteps ?? [];
                                    return { ...m, currentStatus: label, statusSteps: steps.includes(label) ? steps : [...steps, label] };
                                }));
                            }
                        }
                    );
                    setSpaceMessages(spaceKey, prev => prev.map(m => m.id === pendingId
                        ? {
                            ...m,
                            id: streamResult.message_id || streamResult.messageId || m.id,
                            status: "COMPLETED",
                            content: streamResult.content,
                            attachments: streamResult.attachments,
                            route: streamResult.route,
                            currentStatus: "Done",
                            // Mark all chips done if synthesis succeeded — the proxy
                            // already emitted helper.done for each, but defensive.
                            helperChips: (m.helperChips ?? []).map(c => c.state === "active" || c.state === "pending" ? { ...c, state: "done" as StepState } : c)
                        }
                        : m));
                    if (streamResult.conversation_id || streamResult.conversationId) {
                        setConversationMap(prev => ({ ...prev, [spaceKey]: (streamResult.conversation_id || streamResult.conversationId) as string }));
                    }
                    setBusy(false);
                    return;
                } catch (streamErr: any) {
                    logSession("WARN", `Supervisor stream unavailable, falling back to non-streaming: ${streamErr?.message || streamErr}`);
                    // fall through to the standard path below
                }
            }

            // contextText is intentionally empty: buildGenieRequest already embeds
            // context + guidance into `content`. Sending it again via the proxy's
            // contextText field would double the prompt (and the token bill).
            const start = conversationId
                ? await client.sendMessage(conversationId, request, { intent, contextText: "" })
                : await client.startConversation(request, { intent, contextText: "" });
            const resolvedConversationId = start.conversationId || conversationId;
            if (resolvedConversationId) {
                setConversationMap(previous => ({ ...previous, [spaceKey]: resolvedConversationId }));
            }

            const response = await client.waitForMessageWithProgress(
                resolvedConversationId,
                start.messageId,
                (progress) => {
                    setSpaceMessages(spaceKey, prev => prev.map(m => {
                        if (m.id !== pendingId) return m;
                        const steps = m.statusSteps ?? [];
                        const label = formatGenieStatus(progress);
                        if (!steps.includes(label)) {
                            return { ...m, currentStatus: label, statusSteps: [...steps, label] };
                        }
                        return { ...m, currentStatus: label };
                    }));
                }
            );

            setSpaceMessages(spaceKey, previous => previous.map(message => {
                if (message.id !== pendingId) return message;
                const baseActions = (response.suggestedActions?.length)
                    ? response.suggestedActions
                    : isClarifyingQuestion(response)
                        ? extractClarifyingActions(response.content || "", trimmed)
                        : undefined;
                // IDEA-008: also surface trailing clarifiers from a non-pure
                // answer ("Sales were X. Would you like to compare across
                // regions?") as clickable chips. Append to whatever Genie or
                // the pure-clarifier path produced. Capped at 4 chips so the
                // suggestion strip stays compact.
                const trailingClarifiers = extractAndStripClarifiers(response.content || "").clarifiers
                    .slice(0, 4)
                    .map((q, i) => ({
                        id: `trailing-clarify-${i}`,
                        label: q.length > 60 ? q.slice(0, 57) + "…" : q,
                        kind: "ask" as const,
                        prompt: q,
                        intent: "summary" as AssistantIntent
                    }));
                const merged = [...(baseActions ?? []), ...trailingClarifiers];
                // Deduplicate by lowercased prompt so a Genie-supplied action
                // doesn't get repeated as a trailing clarifier chip.
                const seen = new Set<string>();
                const enrichedActions = merged.filter(a => {
                    const k = (a.prompt || a.label || "").toLowerCase().replace(/\s+/g, " ");
                    if (seen.has(k)) return false;
                    seen.add(k);
                    return true;
                });
                // Detect chart-type / view intent from the user's question
                // ("show me a bar chart of sales by region", "pie of profit
                // by category"). When the user asked for a specific view
                // and that view is actually available for the response,
                // honour it instead of the auto-default. Otherwise fall
                // back to the recommended view.
                const intent = detectViewIntent(trimmed);
                const available = getAvailableMessageViews(response, canShowSql, canShowTrace);
                const intentView = intent.viewMode && available.includes(intent.viewMode)
                    ? intent.viewMode
                    : null;
                const defaultView = getDefaultViewMode(response, canShowSql, canShowTrace);
                return {
                    ...response,
                    id: response.id || pendingId,
                    role: "assistant" as MessageRole,
                    viewMode: intentView ?? defaultView,
                    forcedChartType: intent.chartType,
                    sourceQuestion: trimmed,
                    suggestedActions: enrichedActions.length ? enrichedActions : response.suggestedActions
                };
            }));
            if (viewerUserKey) {
                void client.saveHistory({
                    id: createLocalId("hist"),
                    ts: new Date().toISOString(),
                    viewerUserKey,
                    viewerRole: roleMode,
                    assistantProfile: response.route?.assistantProfile ?? activeGenieConfig?.assistantProfile ?? props.settings.assistantProfile,
                    spaceLabel: activeSpace?.label,
                    conversationId: resolvedConversationId,
                    messageId: response.id || pendingId,
                    question: trimmed,
                    answer: response.content ?? "",
                    sql: response.sqlQuery,
                    trace: response.trace,
                    scope: currentScope,
                    routeLabel: response.route?.routeLabel
                }).then(() => {
                    if (showHistory) void loadHistory();
                }).catch((err: any) => logSession("WARN", `Chat history save failed: ${err?.message || "unknown error"}. Common causes: dwd_ai_chat_history table missing in workspace, viewer lacks INSERT permission, or no warehouseId on the active profile (BUG-009 fix routes supervisor saves to the default profile's warehouse — confirm one exists).`));
            }

            // Fire confidence evaluation async — answer already rendered, this never blocks
            const confProfile = response.route?.assistantProfile ?? activeGenieConfig?.assistantProfile ?? props.settings.assistantProfile ?? "";
            const confAttachments = response.sqlQuery
                ? [{ query: { query: response.sqlQuery, result: { columns: response.queryResult?.columns ?? [], data_table: response.queryResult?.rows ?? [] } } }]
                : [];
            if (confProfile) {
                setConfidencePending(true);
                client.evaluateConfidence(
                    { attachments: confAttachments, profileName: confProfile, conversationId: resolvedConversationId, question: trimmed },
                    (phase1) => {
                        setConfidencePending(false);
                        setConfidenceLog(prev => [...prev, phase1]);
                    },
                    (phase2) => {
                        setConfidenceLog(prev => {
                            const next = [...prev];
                            if (next.length > 0) next[next.length - 1] = phase2;
                            return next;
                        });
                    }
                );
            }

            logSession("INFO", `Response received (conv=${resolvedConversationId})`);
            setQuestion("");
        } catch (error: any) {
            const errMsg = error?.message ?? "The assistant request failed.";
            logSession("ERROR", errMsg);
            setSpaceMessages(spaceKey, previous => previous.map(message =>
                message.id === pendingId
                    ? {
                        id: pendingId,
                        role: "system",
                        status: "FAILED",
                        content: errMsg
                    }
                    : message
            ));
            // BUG-006: a stale "Checking…" pending flag from this failed run would
            // otherwise outlive the request and display alongside the error.
            setConfidencePending(false);
        } finally {
            setBusy(false);
        }
    };

    // Broadcast one question to every active space in parallel.
    // Each space writes into its own messageMap bucket — no answer is lost.
    // Returns a map of spaceKey → final assistant answer text for fusion.
    const runSyncedAssistant = async (input: string, intent: AssistantIntent): Promise<Partial<Record<SpaceKey, string>>> => {
        const trimmed = input.trim();
        if (!trimmed || !isConfigured || busy) return {} as Partial<Record<SpaceKey, string>>;

        setBusy(true);
        setFusionResult(null);
        logSession("INFO", `[Sync] Broadcasting to ${activeSpaces.length} spaces: ${trimmed.slice(0, 80)}`);

        const results: Partial<Record<SpaceKey, string>> = {};

        await Promise.allSettled(activeSpaces.map(async (space) => {
            const client = clientMap.get(space.key);
            if (!client) return;
            const spaceKey = space.key;
            const convId = conversationMap[spaceKey] ?? "";
            const pendingId = createLocalId(`sync-${spaceKey}`);

            setSpaceMessages(spaceKey, prev => [...prev,
                { id: createLocalId("user"), role: "user", status: "COMPLETED", content: trimmed },
                { id: pendingId, role: "assistant", status: "RUNNING", content: `[${space.label}] Thinking…`, viewMode: "narrative", sourceQuestion: trimmed, currentStatus: "Connecting…", statusSteps: ["Connecting…"], startedAt: Date.now() }
            ]);

            try {
                const request = buildGenieRequest(
                    trimmed, intent, props.context, selectedFilters,
                    props.settings.domainGuidance, props.settings.sendContextToGenie,
                    { omitDomainGuidance: !!convId, kbFlags }
                );
                const start = convId
                    ? await client.sendMessage(convId, request, { intent, contextText: "" })
                    : await client.startConversation(request, { intent, contextText: "" });
                const resolvedConvId = start.conversationId || convId;
                if (resolvedConvId) setConversationMap(prev => ({ ...prev, [spaceKey]: resolvedConvId }));

                const response = await client.waitForMessageWithProgress(
                    resolvedConvId, start.messageId,
                    (progress) => {
                        const label = `[${space.label}] ${formatGenieStatus(progress)}`;
                        setSpaceMessages(spaceKey, prev => prev.map(m => {
                            if (m.id !== pendingId) return m;
                            const steps = m.statusSteps ?? [];
                            return steps.includes(label) ? { ...m, currentStatus: label } : { ...m, currentStatus: label, statusSteps: [...steps, label] };
                        }));
                    }
                );

                setSpaceMessages(spaceKey, prev => prev.map(m => {
                    if (m.id !== pendingId) return m;
                    return { ...response, id: response.id || pendingId, role: "assistant" as MessageRole, viewMode: getDefaultViewMode(response, canShowSql, canShowTrace), sourceQuestion: trimmed };
                }));
                results[spaceKey] = response.content ?? "";
                logSession("INFO", `[Sync] ${space.label} responded (${(response.content ?? "").length} chars)`);
            } catch (err: any) {
                const msg = err?.message ?? "Request failed";
                logSession("ERROR", `[Sync] ${space.label}: ${msg}`);
                setSpaceMessages(spaceKey, prev => prev.map(m => m.id === pendingId
                    ? { id: pendingId, role: "system", status: "FAILED", content: `[${space.label}] ${msg}` }
                    : m
                ));
            }
        }));

        setBusy(false);
        setQuestion("");

        // Auto-fuse if enabled
        if (props.settings.supervisorAutoFusion && Object.keys(results).length > 1) {
            void runFusion(trimmed, results);
        }

        return results as Partial<Record<SpaceKey, string>>;
    };

    // After sync, synthesise all space answers into one fused narrative via
    // a single follow-up Genie call to the primary space.
    const runFusion = async (question: string, spaceAnswers: Partial<Record<SpaceKey, string>>) => {
        // Synthesis profile can be a specific profile name or space key
        const synthProfile = props.settings.supervisorSynthesisProfile || "space1";
        const primaryClient = clientMap.get(synthProfile as SpaceKey) || clientMap.get("space1");
        if (!primaryClient) return;

        const entries = activeSpaces
            .filter(s => spaceAnswers[s.key])
            .map(s => `### ${s.label}\n${spaceAnswers[s.key]}`);
        if (entries.length < 2) return;

        setFusionPending(true);
        const fusionId = createLocalId("fusion");
        setFusionResult({ id: fusionId, role: "assistant", status: "RUNNING", content: "", viewMode: "narrative", currentStatus: "Synthesising…", statusSteps: ["Synthesising…"], startedAt: Date.now() });

        const synthPrompt = [
            getSupervisorSystemPrompt(props.settings.supervisorSynthesisPrompt),
            "",
            `The user asked: "${question}"`,
            "",
            "SOURCE ANSWERS:",
            ...entries
        ].join("\n");

        try {
            const req = buildGenieRequest(synthPrompt, "summary", props.context, selectedFilters, "", false, { kbFlags });
            const start = await primaryClient.startConversation(req, { intent: "summary", contextText: "" });
            const response = await primaryClient.waitForMessageWithProgress(
                start.conversationId, start.messageId,
                (progress) => {
                    setFusionResult(prev => {
                        if (!prev) return prev;
                        const label = formatGenieStatus(progress);
                        const steps = prev.statusSteps ?? [];
                        return steps.includes(label) ? { ...prev, currentStatus: label } : { ...prev, currentStatus: label, statusSteps: [...steps, label] };
                    });
                }
            );
            setFusionResult({
                ...response,
                id: response.id || fusionId,
                role: "assistant",
                status: "COMPLETED",
                viewMode: "narrative",
                sourceQuestion: question
            });
            logSession("INFO", `[Fusion] Synthesis complete (${(response.content ?? "").length} chars)`);
        } catch (err: any) {
            logSession("ERROR", `[Fusion] Synthesis failed: ${err?.message}`);
            setFusionResult({ id: fusionId, role: "system", status: "FAILED", content: `Fusion synthesis failed: ${err?.message ?? "unknown error"}` });
        } finally {
            setFusionPending(false);
        }
    };

    const handleFilterChange = (filter: FilterDimension, value: string) => {
        setSelectedFilters(previous => ({ ...previous, [filter.key]: value }));
        if (!props.settings.allowReportActions || !filter.target) {
            return;
        }

        if (value === ALL_FILTER_VALUE) {
            const existing = appliedFiltersRef.current[filter.key];
            if (existing) {
                props.host.applyJsonFilter(existing, "general", "filter", powerbi.FilterAction.remove);
                delete appliedFiltersRef.current[filter.key];
            }
            return;
        }

        const basicFilter = buildBasicFilter(filter.target, value);
        appliedFiltersRef.current[filter.key] = basicFilter;
        props.host.applyJsonFilter(basicFilter, "general", "filter", powerbi.FilterAction.merge);
    };

    const clearFilters = () => {
        Object.values(appliedFiltersRef.current).forEach(filter =>
            props.host.applyJsonFilter(filter, "general", "filter", powerbi.FilterAction.remove)
        );
        appliedFiltersRef.current = {};
        setSelectedFilters({});
    };

    const handleSuggestedAction = (action: AssistantAction) => {
        if (action.kind === "mode") {
            const latestAssistant = [...messages].reverse().find(message => message.role === "assistant");
            if (!latestAssistant || !action.viewMode) {
                return;
            }
            setActiveMessages(previous => previous.map(message =>
                message.id === latestAssistant.id ? { ...message, viewMode: action.viewMode } : message
            ));
            return;
        }

        void runAssistant(action.prompt ?? action.label, action.intent ?? mapAreaToIntent(area));
    };

    const loadHistory = useCallback(async () => {
        const client = activeClient;
        if (!client || !isConfigured) return;
        if (!viewerUserKey && !(canViewAllHistory && historyIncludeAll)) {
            setHistoryError("Bind a User Identity measure (for example USERPRINCIPALNAME()) to retrieve personal chat history.");
            return;
        }
        setHistoryBusy(true);
        setHistoryError("");
        try {
            const items = await client.getHistory({
                viewerUserKey,
                viewerRole: roleMode,
                includeAll: canViewAllHistory && historyIncludeAll,
                assistantProfile: activeGenieConfig?.assistantProfile ?? props.settings.assistantProfile,
                limit: 50
            });
            setHistoryItems(items);
        } catch (error: any) {
            setHistoryError(error?.message ?? "Could not load chat history.");
        } finally {
            setHistoryBusy(false);
        }
    }, [activeClient, activeGenieConfig?.assistantProfile, canViewAllHistory, historyIncludeAll, isConfigured, props.settings.assistantProfile, roleMode, viewerUserKey]);

    useEffect(() => {
        if (showHistory) {
            void loadHistory();
        }
    }, [showHistory, loadHistory]);

    const handleFeedback = async (message: ChatMessageViewModel, rating: "up" | "down", comment?: string) => {
        const spaceKey = activeSpaceKey;
        const feedbackComment = rating === "up" ? (comment ?? "") : "";
        const feedbackReason = rating === "down" ? (comment ?? "") : "";
        setSpaceMessages(spaceKey, previous => previous.map(entry =>
            entry.id === message.id ? { ...entry, feedback: rating, feedbackComment, feedbackReason } : entry
        ));

        const client = activeClient;
        if (!client) {
            return;
        }

        try {
            const stored = await client.submitFeedback({
                conversationId: (conversationMap[spaceKey] ?? "") || null,
                messageId: message.id || null,
                rating,
                comment: comment ?? "",
                feedbackComment,
                feedbackReason,
                question: message.sourceQuestion,
                answer: message.content,
                sql: message.sqlQuery,
                trace: message.trace,
                scope: currentScope,
                assistantProfile: message.route?.assistantProfile ?? activeGenieConfig?.assistantProfile ?? props.settings.assistantProfile,
                routeLabel: message.route?.routeLabel
                    ?? activeSpace?.label,
                viewerUserKey,
                viewerRole: roleMode,
                spaceLabel: activeSpace?.label
            });
            logSession("INFO", stored ? "Feedback saved to proxy log." : "Feedback capture is available when the proxy is enabled.");
            if (viewerUserKey) {
                void client.saveHistory({
                    id: createLocalId("fb"),
                    ts: new Date().toISOString(),
                    viewerUserKey,
                    viewerRole: roleMode,
                    assistantProfile: message.route?.assistantProfile ?? activeGenieConfig?.assistantProfile ?? props.settings.assistantProfile,
                    spaceLabel: activeSpace?.label,
                    conversationId: (conversationMap[spaceKey] ?? "") || null,
                    messageId: message.id || null,
                    question: message.sourceQuestion,
                    answer: message.content,
                    sql: message.sqlQuery,
                    trace: message.trace,
                    scope: currentScope,
                    rating,
                    feedbackComment,
                    feedbackReason,
                    routeLabel: message.route?.routeLabel ?? activeSpace?.label
                }).then(() => {
                    if (showHistory) void loadHistory();
                }).catch((err: any) => logSession("WARN", `Feedback history save failed: ${err?.message || "unknown error"}.`));
            }
            if (showHistory) void loadHistory();
        } catch {
            logSession("WARN", "Feedback could not be saved.");
        }
    };

    const latestAssistantMsg = [...messages].reverse().find(m => m.role === "assistant");
    const contextActions = latestAssistantMsg?.suggestedActions?.length
        ? latestAssistantMsg.suggestedActions
        : [];
    const latestActions = contextActions.length > 0
        ? dedupeActions(contextActions)
        : dedupeActions([...STATIC_ACTIONS, ...(home.suggestedActions ?? [])]);

    const handleSpaceSwitch = useCallback((key: SpaceKey) => {
        if (key === activeSpaceKey) return;
        setActiveSpaceKey(key);
        logSession("INFO", `Switched Genie Space: ${key}`);
    }, [activeSpaceKey, logSession]);

    // ── AI Insights runner ────────────────────────────────────────────────────
    // Three-stage progressive load for sub-6s first paint:
    //   Stage 1 — HEADLINE + KPI SNAPSHOT   (what happened)
    //   Stage 2 — TRENDS + DRIVERS          (why)
    //   Stage 3 — RISKS + RECOMMENDED ACTIONS (so what)
    //
    // Each stage is an independent Genie call; as each returns its content is
    // appended to insightsResult.content (already uses `## HEADING` splitter
    // in renderInsightsSections) and the corresponding stageNStatus flips to
    // "done". Pending stages render as skeleton cards.
    //
    // `overridePrompt` (chip or custom prompt) collapses to a single Stage 1
    // call — the chips don't follow the fixed section structure.
    const runInsights = useCallback((overridePrompt?: string, overrideTitle?: string) => {
        const client = activeClient;
        const spaceKey = activeSpaceKey;
        if (!client || !isConfigured) return;

        setInsightsBusyMap(previous => ({ ...previous, [spaceKey]: true }));
        setSpaceInsightsResult(spaceKey, {
            id: createLocalId("insights"),
            role: "assistant",
            status: "RUNNING",
            content: "",
            viewMode: "narrative",
            currentStatus: "Connecting to Genie…",
            statusSteps: ["Connecting to Genie…"]
        });

        const hasOverride = !!(overridePrompt && overridePrompt.trim());
        const stagePrompts = buildInsightsStagePrompts(props.context, roleMode, kbFlags);
        const prompts: string[] = hasOverride
            ? [buildInsightsPrompt(props.context, overridePrompt, roleMode)]
            : stagePrompts.stages;
        // For chip / custom-prompt overrides, use the chip's friendly label as
        // the stage title so the unified ProgressIndicator can show
        // "Comparing periods…" instead of a generic "Response". progressVocab
        // maps common chip phrases to friendly icon + verb forms.
        const titles: string[] = hasOverride
            ? [overrideTitle?.trim() || "Custom request"]
            : stagePrompts.titles;

        // Initialise per-stage status. Stage 0 starts "running", the rest
        // "pending" so skeleton cards render immediately.
        const initialStatuses: StageStatus[] = prompts.map((_, i) => i === 0 ? "running" : "pending");
        setSpaceStageStatuses(spaceKey, initialStatuses);
        setPendingStageTitles(titles);
        // Reset accumulated follow-ups for this space so a fresh run starts
        // with an empty chip strip (clarifiers from a previous run shouldn't
        // bleed through). IDEA-008.
        setInsightsFollowUps(prev => ({ ...prev, [spaceKey]: [] }));
        // Clear any stale live-status entries from a previous run.
        setInsightsStageLiveStatus(prev => {
            const next: Record<string, string> = {};
            for (const k of Object.keys(prev)) {
                if (!k.startsWith(`${spaceKey}:`)) next[k] = prev[k];
            }
            return next;
        });

        // Local mirror of stage statuses so the error handler can find the
        // running stage without waiting for React state to flush.
        const statusesRef: StageStatus[] = [...initialStatuses];
        const updateStatus = (index: number, next: StageStatus) => {
            statusesRef[index] = next;
            setSpaceStageStatuses(spaceKey, prev => {
                const copy = [...prev];
                copy[index] = next;
                return copy;
            });
        };

        // contentParts holds one slot per stage. Stages write to their own
        // slot independently so parallel calls never clobber each other.
        // After each write we join non-empty parts in index order so the
        // rendered sections always appear in the correct sequence regardless
        // of which stage finishes first.
        const contentParts: string[] = new Array(prompts.length).fill("");
        const joinParts = () => contentParts.filter(Boolean).join("\n\n");
        let lastResponse: GenieMessage | null = null;

        const runStage = async (index: number): Promise<void> => {
            updateStatus(index, "running");
            // Only the first stage of each batch carries domain guidance —
            // later stages are fresh conversations anyway so the guidance
            // is not needed again (saves tokens per call).
            const includeGuidance = index === 0;
            const req = buildGenieRequest(
                prompts[index],
                "summary",
                props.context,
                selectedFilters,
                includeGuidance ? props.settings.domainGuidance : "",
                props.settings.sendContextToGenie,
                { kbFlags }
            );
            const start = await client.startConversation(req, { intent: "summary", contextText: "" });
            const response = await client.waitForMessageWithProgress(
                start.conversationId,
                start.messageId,
                (progress) => {
                    const label = formatGenieStatus(progress);
                    // Capture the live Genie sub-status for this stage so
                    // <ProgressIndicator> can render it in parens after the
                    // polished stage verb (e.g. "Spotting trends (Pulling
                    // the data…)").
                    setInsightsStageLiveStatus(prev => ({ ...prev, [`${spaceKey}:${index}`]: label }));
                    setSpaceInsightsResult(spaceKey, prev => {
                        if (!prev) return prev;
                        const elapsed = Math.floor((Date.now() - (insightsStartTimeRef.current[spaceKey] ?? Date.now())) / 1000);
                        const stageLabel = prompts.length > 1 ? `Stage ${index + 1} — ${elapsed}s: ${label}` : label;
                        const steps = prev.statusSteps ?? [];
                        if (!steps.includes(stageLabel)) {
                            return { ...prev, currentStatus: stageLabel, statusSteps: [...steps, stageLabel] };
                        }
                        return { ...prev, currentStatus: stageLabel };
                    });
                }
            );
            // IDEA-008: extract clarifiers from each stage's content and
            // route them to the chat follow-up suggestion strip instead of
            // dropping them. The narrative cards still render the cleaned
            // content; the questions land below as clickable chips.
            {
                const sc = extractAndStripClarifiers((response.content ?? "").trim());
                contentParts[index] = sc.cleaned;
                if (sc.clarifiers.length > 0) {
                    setInsightsFollowUps(prevMap => {
                        const prevList = prevMap[spaceKey] ?? [];
                        const seen = new Set(prevList.map(q => q.toLowerCase().replace(/\s+/g, " ")));
                        const merged = [...prevList];
                        for (const q of sc.clarifiers) {
                            const k = q.toLowerCase().replace(/\s+/g, " ");
                            if (!seen.has(k)) { seen.add(k); merged.push(q); }
                        }
                        return { ...prevMap, [spaceKey]: merged };
                    });
                }
            }
            lastResponse = response;
            const assembled = joinParts();
            setSpaceInsightsResult(spaceKey, prev => ({
                ...(prev ?? { id: createLocalId("insights"), role: "assistant" } as ChatMessageViewModel),
                id: prev?.id || response.id,
                role: "assistant",
                // Mark COMPLETED only when the last stage slot is filled
                status: contentParts.every(p => p !== "") ? (response.status || "COMPLETED") : "RUNNING",
                content: assembled,
                viewMode: getDefaultViewMode(response, canShowSql, canShowTrace),
                sqlQuery: prev?.sqlQuery || response.sqlQuery,
                queryResult: prev?.queryResult || response.queryResult,
                trace: prev?.trace || response.trace
            }));
            updateStatus(index, "done");
        };

        (async () => {
            try {
                if (prompts.length <= 1) {
                    // Single-stage path (override prompts, chips) — no batching needed.
                    await runStage(0);
                } else {
                    // 1-2-2 batch strategy:
                    //   Stage 0 (HEADLINE + KPI SNAPSHOT) fires alone first — one cold-start,
                    //   first visible content as soon as it lands (~15-20s).
                    //   Remaining stages fire in pairs with 2s inter-batch pause to stay
                    //   well under the 5 req/min/workspace rate limit.
                    const INTER_BATCH_DELAY_MS = 2000;
                    await runStage(0);
                    await new Promise(r => setTimeout(r, INTER_BATCH_DELAY_MS));
                    for (let b = 1; b < prompts.length; b += 2) {
                        const batch = [runStage(b)];
                        if (b + 1 < prompts.length) batch.push(runStage(b + 1));
                        await Promise.all(batch);
                        if (b + 2 < prompts.length) {
                            await new Promise(r => setTimeout(r, INTER_BATCH_DELAY_MS));
                        }
                    }
                }
                const generatedAt = Date.now();
                setInsightsGeneratedAtMap(previous => ({ ...previous, [spaceKey]: generatedAt }));
                logSession("INFO", `AI Insights generated (${prompts.length} stage${prompts.length > 1 ? "s" : ""}, 1-2-2 batch).`);
                if (lastResponse && contentParts.every(p => p !== "")) {
                    try {
                        const ttlMs = (props.settings.insightsCacheTtlMinutes ?? 30) * 60 * 1000;
                        writeInsightsCache(computeInsightsCacheKey(spaceKey), {
                            content: joinParts(),
                            status: "COMPLETED",
                            sqlQuery: lastResponse.sqlQuery,
                            queryResult: lastResponse.queryResult,
                            trace: lastResponse.trace,
                            viewMode: getDefaultViewMode(lastResponse, canShowSql, canShowTrace),
                            stageTitles: titles,
                            stageStatuses: contentParts.map(p => p ? "done" : "error"),
                            generatedAt
                        }, ttlMs);
                    } catch { /* cache write best-effort */ }
                }
            } catch (error: any) {
                // Mark any still-running stage as errored; completed stages
                // keep their content visible so the user sees partial results.
                statusesRef.forEach((s, i) => { if (s === "running") updateStatus(i, "error"); });
                setSpaceInsightsResult(spaceKey, prev => prev && prev.content
                    ? { ...prev, status: "COMPLETED" } // keep partial
                    : {
                        id: prev?.id ?? createLocalId("insights"),
                        role: "system",
                        status: "FAILED",
                        content: error?.message ?? "Failed to generate AI Insights."
                    });
                logSession("ERROR", `AI Insights failed: ${error?.message ?? "Unknown error"}`);
            } finally {
                setInsightsBusyMap(previous => ({ ...previous, [spaceKey]: false }));
            }
        })();
    }, [activeClient, activeSpaceKey, isConfigured, props.context, props.settings, selectedFilters, roleMode, canShowSql, canShowTrace, setSpaceInsightsResult, setSpaceStageStatuses, kbFlags, computeInsightsCacheKey, logSession]);

    // ── AI Insights auto-fire ─────────────────────────────────────────────────
    // PBI re-mounts the visual on page-switch and theme-apply, blowing away
    // React state. Before triggering a fresh run, try the persistent cache so
    // the user doesn't pay 5 stages of Genie latency for an unchanged scope.
    useEffect(() => {
        if (insightsFiredRef.current[activeSpaceKey] || !isConfigured || insightsBusy) return;
        if (!activeClient) return;

        const cacheKey = computeInsightsCacheKey(activeSpaceKey);
        const ttlMs = (props.settings.insightsCacheTtlMinutes ?? 30) * 60 * 1000;
        const cached = readInsightsCache(cacheKey, undefined, ttlMs);
        if (cached && cached.status === "COMPLETED") {
            setSpaceInsightsResult(activeSpaceKey, {
                id: createLocalId("insights"),
                role: "assistant",
                status: cached.status,
                content: cached.content,
                sqlQuery: cached.sqlQuery,
                queryResult: cached.queryResult as ChatMessageViewModel["queryResult"],
                trace: cached.trace,
                viewMode: (cached.viewMode as OutputMode) || "narrative"
            });
            setInsightsGeneratedAtMap(prev => ({ ...prev, [activeSpaceKey]: cached.generatedAt }));
            setSpaceStageStatuses(activeSpaceKey, cached.stageStatuses as StageStatus[]);
            setPendingStageTitles(cached.stageTitles);
            insightsFiredRef.current[activeSpaceKey] = true;
            const ageMin = Math.max(0, Math.round((Date.now() - cached.generatedAt) / 60000));
            logSession("INFO", `AI Insights restored from cache (generated ${ageMin}m ago).`);
            return;
        }

        insightsFiredRef.current[activeSpaceKey] = true;
        runInsights();
    }, [activeClient, activeSpaceKey, isConfigured, insightsBusy, runInsights, computeInsightsCacheKey, setSpaceInsightsResult, setSpaceStageStatuses, logSession]);

    // Apply / Refresh pulse — re-run AI Insights when the author actually
    // edits a Genie setting. We can't gate on render count because PBI fires
    // a SECOND update() after mount with the real persisted settings (the
    // first call sometimes has defaults), and that second-call dep change
    // would otherwise clear the cache + re-fire on every page-switch
    // (insights cache was useless across page navigation).
    //
    // Strategy: track the cache key per active space. The first time a key
    // is observed, record it and bail (initial settling). When the key
    // genuinely changes for a space we've already seen, treat it as an
    // edit and clear+refire. The `refreshInsights` format-pane toggle is
    // tracked separately because it's designed to force a refire even when
    // no other setting changed.
    const lastCacheKeyRef = useRef<Record<string, string>>({});
    const lastRefreshTokenRef = useRef<boolean | undefined>(undefined);
    useEffect(() => {
        const newKey = computeInsightsCacheKey(activeSpaceKey);
        const seenForSpace = lastCacheKeyRef.current[activeSpaceKey];
        const refreshChanged = lastRefreshTokenRef.current !== undefined
            && lastRefreshTokenRef.current !== props.settings.refreshInsights;
        lastRefreshTokenRef.current = props.settings.refreshInsights;

        if (seenForSpace === undefined) {
            // First settled key for this space — record and let the auto-fire
            // effect / cache hydration handle it without a clear pulse.
            lastCacheKeyRef.current[activeSpaceKey] = newKey;
            return;
        }
        if (seenForSpace === newKey && !refreshChanged) {
            // No semantic change — don't bust the cache.
            return;
        }
        lastCacheKeyRef.current[activeSpaceKey] = newKey;
        clearInsightsCache(seenForSpace); // clear under the OLD key
        insightsFiredRef.current[activeSpaceKey] = false;
        setSpaceInsightsResult(activeSpaceKey, null);
        setSpaceStageStatuses(activeSpaceKey, []);
        setPendingStageTitles([]);
        logSession("INFO", "Apply/Refresh pulse — re-running AI Insights.");
    }, [
        activeSpaceKey,
        computeInsightsCacheKey,
        setSpaceInsightsResult,
        setSpaceStageStatuses,
        logSession,
        props.settings.refreshInsights,
        props.settings.connectionMode,
        props.settings.host,
        props.settings.apiBaseUrl,
        props.settings.assistantProfile,
        props.settings.token,
        props.settings.spaceId,
        props.settings.multiSpaceEnabled,
        props.settings.space2Label,
        props.settings.space2AssistantProfile,
        props.settings.space2SpaceId,
        props.settings.space2Host,
        props.settings.space2Token,
        props.settings.space3Label,
        props.settings.space3AssistantProfile,
        props.settings.space3SpaceId,
        props.settings.space3Host,
        props.settings.space3Token,
        props.settings.space4Label,
        props.settings.space4AssistantProfile,
        props.settings.space4SpaceId,
        props.settings.space4Host,
        props.settings.space4Token,
        // IDEA-011 — additional slot fields. Listing each Label is enough
        // for cache-bust detection in practice; the other per-slot fields
        // change less often. We include all five for safety.
        props.settings.multiSpaceCount,
        props.settings.space5Label, props.settings.space5AssistantProfile, props.settings.space5SpaceId, props.settings.space5Host, props.settings.space5Token,
        props.settings.space6Label, props.settings.space6AssistantProfile, props.settings.space6SpaceId, props.settings.space6Host, props.settings.space6Token,
        props.settings.space7Label, props.settings.space7AssistantProfile, props.settings.space7SpaceId, props.settings.space7Host, props.settings.space7Token,
        props.settings.space8Label, props.settings.space8AssistantProfile, props.settings.space8SpaceId, props.settings.space8Host, props.settings.space8Token,
        props.settings.space9Label, props.settings.space9AssistantProfile, props.settings.space9SpaceId, props.settings.space9Host, props.settings.space9Token,
        props.settings.space10Label, props.settings.space10AssistantProfile, props.settings.space10SpaceId, props.settings.space10Host, props.settings.space10Token,
        props.settings.insightsPrompt
    ]);

    return (
        <div
            className={`gn-shell${props.settings.darkMode ? " gn-shell--dark" : ""}${compact ? " gn-compact" : ""}`}
            style={themeStyle}
        >
            <div className="gn-header">
                <div className="gn-header-left">
                    <span className="gn-logo"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 3h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4l-3 3v-3H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="#fff"/><path d="M10 5l.9 2.1L13 8l-2.1.9L10 11l-.9-2.1L7 8l2.1-.9L10 5z" fill="currentColor"/></svg></span>
                    {(() => {
                        // BUG-007: Power BI's standard Visual Container Title/Subtitle are
                        // host-rendered ABOVE the visual frame — they live in
                        // `visualContainerObjects` (not `dataView.metadata.objects`) and are
                        // not reachable from a custom visual sandbox. Rendering an internal
                        // title duplicates that host title. Default to no internal title so
                        // the host title stands alone; settings.headerTitle/Subtitle remain
                        // as optional overrides for reports that hide the host title.
                        const title = (props.settings.headerTitle || "").trim() || "UniBridge AI";
                        const subtitle = (props.settings.headerSubtitle || "").trim() || (activeSpace?.label === "Primary" ? "" : activeSpace?.label);

                        if (!title && !subtitle) return null;
                        return (
                            <div className="gn-header-titles">
                                {title && <span className="gn-header-title">{title}</span>}
                                {subtitle && <span className="gn-header-subtitle">{subtitle}</span>}
                            </div>
                        );
                    })()}
                </div>
                {props.settings.multiSpaceEnabled && activeSpaces.length > 1 && (
                    <div className="gn-space-tabs" role="group" aria-label="Genie Space">
                        {compact ? (
                            <select
                                className="gn-space-select"
                                value={activeSpaceKey}
                                onChange={e => handleSpaceSwitch(e.target.value as SpaceKey)}
                                aria-label="Select Genie Space"
                            >
                                {activeSpaces.map(space => (
                                    <option key={space.key} value={space.key}>{space.label}</option>
                                ))}
                            </select>
                        ) : (
                            activeSpaces.map(space => (
                                <button
                                    key={space.key}
                                    type="button"
                                    className={`gn-space-tab${activeSpaceKey === space.key ? " gn-space-tab--active" : ""}`}
                                    onClick={() => handleSpaceSwitch(space.key)}
                                    aria-pressed={activeSpaceKey === space.key}
                                >
                                    {space.label}
                                </button>
                            ))
                        )}
                    </div>
                )}
                <div className="gn-header-tabs">
                    <button
                        className={`gn-header-tab${activeTab === "insights" ? " gn-header-tab--active" : ""}`}
                        onClick={() => setActiveTab("insights")}
                    >
                        ✨ AI Insights
                    </button>
                    <button
                        className={`gn-header-tab${activeTab === "chat" ? " gn-header-tab--active" : ""}`}
                        onClick={() => setActiveTab("chat")}
                    >
                        💬 Chat
                    </button>
                </div>
                <div className="gn-header-right">
                    {(() => {
                        // Compose the security-posture badge from the author's
                        // declarations. Tiers:
                        //   Shared PAT + UC off          -> 🛡 Scope-only (default, honest)
                        //   Shared PAT + UC row/mask on  -> 🔒 UC-enforced (service)
                        //   OAuth OBO + UC row/mask on   -> 🔐 UC-enforced (per-user)
                        // Anything else falls back to Scope-only so the badge
                        // never overpromises.
                        const s = props.settings;
                        const ucAny = s.ucRowFiltersEnforced || s.ucColumnMasksEnforced;
                        const obo = s.authMode === "oauthObo";
                        let icon = "🛡";
                        let label = "Scope-only";
                        let tooltip = "🛡 Genie answers respect your active report filters (page filters, slicers, and cross-filters).\n\nGenie does not apply row-level or column-level security rules — it uses a shared data connection. If your data has sensitivity restrictions, ask your report author to enable additional data governance settings.";
                        if (obo && ucAny) {
                            icon = "🔐";
                            label = "UC-enforced (per-user)";
                            tooltip = "🔐 Genie answers are personalised to you — only data you are permitted to see will be included in any analysis or summary.\n\nYour active report filters also apply.";
                        } else if (ucAny) {
                            icon = "🔒";
                            label = "UC-enforced (service)";
                            tooltip = "🔒 Genie answers are governed — data access rules set by your organisation are applied before any analysis is shown.\n\nYour active report filters also apply.";
                        }
                        return (
                            <button
                                type="button"
                                className="gn-security-badge"
                                title={tooltip}
                                aria-label={`Data access — ${label}. Click for details.`}
                                onClick={() => setShowDevModal(true)}
                            >
                                <span aria-hidden="true">{icon}</span>
                                <span className="gn-security-badge-label">{label}</span>
                            </button>
                        );
                    })()}
                    {/* IDEA-003: gn-info-btn removed; the diagnostics modal is reachable
                        from the security badge above and the connection status pill below.
                        The status pill's tooltip already says 'Click for diagnostics.' */}
                    {(() => {
                        const status = computeConnectionStatus(
                            props.settings,
                            props.configIssues,
                            props.configWarnings
                        );
                        return (
                            <button
                                type="button"
                                className={`gn-status gn-status--${status.level}`}
                                title={status.tooltip}
                                aria-label={`Connection status: ${status.label} — ${status.modeLabel}. Click for diagnostics.`}
                                onClick={() => setShowDevModal(true)}
                            >
                                <span className="gn-status-dot" aria-hidden="true" />
                                <span className="gn-status-label">{status.label}</span>
                                <span className="gn-status-mode">{status.modeLabel}</span>
                            </button>
                        );
                    })()}
                    {/* Confidence indicator — always shown once at least one answer exists.
                        BUG-006: suppressed when the latest chat message is a system FAILED, so a
                        stale score from an earlier successful answer doesn't render alongside an error. */}
                    {(() => {
                        const latest = messages[messages.length - 1];
                        const latestFailed = !!latest && latest.role === "system" && latest.status === "FAILED";
                        return !latestFailed && (confidencePending || confidenceLog.length > 0);
                    })() && (() => {
                        const sessionLevel: ConfidenceLevel = (() => {
                            if (confidencePending && confidenceLog.length === 0) return "high";
                            const avg = confidenceLog.reduce((s, r) => s + r.score, 0) / (confidenceLog.length || 1);
                            return avg >= 80 ? "high" : avg >= 50 ? "medium" : "low";
                        })();
                        const sessionScore = confidenceLog.length
                            ? Math.round(confidenceLog.reduce((s, r) => s + r.score, 0) / confidenceLog.length)
                            : null;
                        const lastEntry = confidenceLog[confidenceLog.length - 1];
                        const tooltipLines: string[] = [];
                        if (confidencePending) tooltipLines.push("Evaluating confidence…");
                        if (lastEntry) {
                            tooltipLines.push(`Latest answer: ${lastEntry.score}% confidence`);
                            if (lastEntry.businessReason) tooltipLines.push(lastEntry.businessReason);
                            else lastEntry.signals.slice(0, 2).forEach(s => tooltipLines.push(`• ${s}`));
                        }
                        if (confidenceLog.length > 1) tooltipLines.push(`Session average: ${sessionScore}%`);
                        tooltipLines.push("Click for full details");
                        return (
                            <button
                                type="button"
                                className={`gn-confidence gn-confidence--${sessionLevel}${confidencePending ? " gn-confidence--pending" : ""}`}
                                title={tooltipLines.join("\n")}
                                aria-label={`Data confidence: ${sessionLevel}${sessionScore !== null ? ` (${sessionScore}%)` : ""}. Click for details.`}
                                onClick={() => setShowConfidencePanel(p => !p)}
                            >
                                <span className="gn-confidence-dot" aria-hidden="true" />
                                <span className="gn-confidence-label">
                                    {confidencePending && confidenceLog.length === 0
                                        ? "Checking…"
                                        : sessionScore !== null
                                            ? `${sessionScore}% confidence`
                                            : "Confidence"}
                                </span>
                            </button>
                        );
                    })()}
                </div>
            </div>

            {activeTab === "insights" && (
                <div className="gn-insights-pane" ref={activeTab === "insights" ? chatRef : undefined}>
                    {/* Copilot-style suggested prompt chips — always visible when the
                        connection is ready. Clicking a chip re-runs the narrative
                        with the chip's prompt as the override. */}
                    {isConfigured && (
                        <div className="gn-insights-toolbar" role="toolbar" aria-label="AI Insights controls">
                            <div className="gn-insights-suggestions">
                                <span className="gn-insights-suggestions-label">Adjust summary:</span>
                                {INSIGHTS_PROMPT_SUGGESTIONS.map(sug => (
                                    <button
                                        key={sug.id}
                                        type="button"
                                        className={`gn-pill gn-pill--compact${insightsActivePromptId === sug.id ? " gn-pill--active" : ""}`}
                                        disabled={insightsBusy}
                                        title={sug.prompt}
                                        onClick={() => {
                                            setInsightsActivePromptId(sug.id);
                                            setInsightsCustomPrompt("");
                                            runInsights(sug.prompt, sug.label);
                                        }}
                                    >
                                        {sug.label}
                                    </button>
                                ))}
                            </div>
                            <div className="gn-insights-meta">
                                {insightsGeneratedAt && (
                                    <span
                                        className="gn-insights-timestamp"
                                        title={new Date(insightsGeneratedAt).toLocaleString()}
                                    >
                                        Generated {formatRelativeTime(insightsGeneratedAt, nowTick)}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className={`gn-pill gn-pill--compact${copiedFlash["insights"] ? " gn-pill--copied" : ""}`}
                                    disabled={insightsBusy || !insightsResult?.content}
                                    title="Copy the narrative text to the clipboard"
                                    onClick={() => {
                                        if (insightsResult?.content) {
                                            flashCopy("insights", insightsResult.content);
                                            logSession("INFO", "AI Insights copied to clipboard.");
                                        }
                                    }}
                                >
                                    {copiedFlash["insights"] ? "✓ Copied!" : "📋 Copy"}
                                </button>
                                <button
                                    type="button"
                                    className="gn-pill gn-pill--compact"
                                    disabled={insightsBusy}
                                    title="Re-run the narrative with the current filters"
                                    onClick={() => {
                                        clearInsightsCache(computeInsightsCacheKey(activeSpaceKey));
                                        setInsightsActivePromptId(null);
                                        setInsightsCustomPrompt("");
                                        runInsights();
                                    }}
                                >
                                    ↻ Refresh
                                </button>
                            </div>
                        </div>
                    )}
                    {!insightsResult && !insightsBusy ? (
                        <div className="gn-insights-placeholder">
                            <span className="gn-insights-icon">✨</span>
                            <h3>AI Insights</h3>
                            <p>{isConfigured ? "Generating insights…" : "Connect to Databricks to generate AI Insights."}</p>
                        </div>
                    ) : (!insightsResult || (insightsResult.status === "RUNNING" && !(insightsResult.content || "").trim())) ? (
                        // No content yet — show the unified progress widget on
                        // its own (IDEA-020 Phase 2). Once stage 1 content
                        // arrives, the same widget continues to render at the
                        // top of the content branch below, just above the
                        // narrative cards.
                        <div className="gn-insights-loading">
                            {stageStatuses.length > 0 ? (
                                <ProgressIndicator
                                    className="gn-insights-progress"
                                    steps={insightsProgressSteps}
                                    elapsedMs={insightsElapsed * 1000}
                                    isComplete={false}
                                    activeOverride={insightsResult?.currentStatus ? describeGenieStatus(insightsResult.currentStatus).label : undefined}
                                />
                            ) : (
                                <ProgressIndicator
                                    className="gn-insights-progress"
                                    steps={[{ id: "warming", label: describeGenieStatus(insightsResult?.currentStatus || "PENDING").label, icon: describeGenieStatus(insightsResult?.currentStatus || "PENDING").icon, state: "active" }]}
                                    elapsedMs={insightsElapsed * 1000}
                                    isComplete={false}
                                />
                            )}
                        </div>
                    ) : insightsResult.status === "FAILED" ? (
                        <div className="gn-insights-placeholder">
                            <span className="gn-insights-icon">⚠️</span>
                            <h3>Insights Unavailable</h3>
                            <p>{insightsResult.content}</p>
                            <button className="gn-pill" onClick={() => {
                                clearInsightsCache(computeInsightsCacheKey(activeSpaceKey));
                                insightsFiredRef.current[activeSpaceKey] = false;
                                setSpaceInsightsResult(activeSpaceKey, null);
                            }}>Retry</button>
                        </div>
                    ) : (
                        <div className="gn-insights-content">
                            <div className="gn-msg gn-msg--assistant">
                                <div className="gn-bubble">
                                    <div className="gn-msg-header">
                                        <span className="gn-msg-avatar">G</span>
                                        <span className="gn-msg-sender">Genie</span>
                                        <span className="gn-msg-time">just now</span>
                                        <span className="gn-ai-badge">AI-generated</span>
                                        {canShowSql && insightsResult.sqlQuery && (
                                            <button
                                                type="button"
                                                className="gn-pill gn-pill--compact gn-insights-sql-toggle"
                                                title="Toggle the SQL query used to generate this snapshot"
                                                onClick={() => setSpaceInsightsResult(activeSpaceKey, prev => prev ? {
                                                    ...prev,
                                                    viewMode: prev.viewMode === "sql" ? "narrative" : "sql"
                                                } : prev)}
                                            >
                                                {insightsResult.viewMode === "sql" ? "← Back" : "View SQL"}
                                            </button>
                                        )}
                                    </div>
                                    {insightsResult.viewMode === "sql" && insightsResult.sqlQuery ? (
                                        <pre className="gn-code" dangerouslySetInnerHTML={{ __html: highlightSql(insightsResult.sqlQuery) }} />
                                    ) : (
                                        <>
                                            {/* Unified progress indicator (IDEA-020 Phase 2).
                                                Replaces the old per-stage skeleton/error cards —
                                                a single playful widget at the top tells the user
                                                exactly what step is running and how long it's
                                                been going. Collapses on completion with a
                                                "View steps" toggle so the timeline can be
                                                re-expanded for review. */}
                                            {stageStatuses.length > 0 && (
                                                <ProgressIndicator
                                                    className="gn-insights-progress"
                                                    steps={insightsProgressSteps}
                                                    elapsedMs={insightsElapsed * 1000}
                                                    isComplete={!insightsBusy && insightsAllDone}
                                                    isFailed={insightsAnyError && !insightsBusy && insightsAllDone}
                                                />
                                            )}
                                            {renderInsightsSections(insightsResult.content || "")}
                                        </>
                                    )}
                                </div>
                            </div>
                            {/* IDEA-008: clarifying follow-ups extracted from
                                Insights stages. Click a chip → switch to
                                Chat tab and submit the question as the next
                                user message. Empty when Genie didn't surface
                                any clarifiers, so the strip shows only when
                                there's something useful to offer. */}
                            {activeFollowUps.length > 0 && (
                                <div className="gn-insights-followups">
                                    <span className="gn-insights-followups-label">💬 Continue in Chat:</span>
                                    {activeFollowUps.slice(0, 6).map((q, i) => (
                                        <button
                                            key={`fu-${i}`}
                                            type="button"
                                            className="gn-pill gn-pill--compact"
                                            title={q}
                                            onClick={() => {
                                                setActiveTab("chat");
                                                void runAssistant(q, "summary");
                                            }}
                                        >
                                            {q.length > 80 ? q.slice(0, 77) + "…" : q}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="gn-insights-actions">
                                <button className="gn-pill" onClick={() => setActiveTab("chat")}>
                                    💬 Ask a follow-up
                                </button>
                            </div>
                            {/* Copilot-style custom prompt compose box. Sends a free-form
                                instruction as the new insights prompt, letting the user
                                tune tone or focus without leaving the Insights tab. */}
                            {isConfigured && (
                                <form
                                    className="gn-insights-compose"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const trimmed = insightsCustomPrompt.trim();
                                        if (!trimmed || insightsBusy) return;
                                        setInsightsActivePromptId(null);
                                        runInsights(trimmed, "Custom request");
                                    }}
                                >
                                    <input
                                        type="text"
                                        className="gn-insights-compose-input"
                                        placeholder="Adjust the summary with your own instructions…"
                                        value={insightsCustomPrompt}
                                        onChange={(e) => setInsightsCustomPrompt(e.target.value)}
                                        disabled={insightsBusy}
                                        aria-label="Custom summary prompt"
                                    />
                                    <button
                                        type="submit"
                                        className="gn-pill gn-pill--primary"
                                        disabled={insightsBusy || !insightsCustomPrompt.trim()}
                                    >
                                        Apply
                                    </button>
                                </form>
                            )}
                        </div>
                    )}
                </div>
            )}

            {activeTab === "chat" && (
                <>
                    <div className="gn-history-bar">
                        <button
                            type="button"
                            className="gn-pill gn-pill--compact"
                            disabled={!isConfigured}
                            onClick={() => setShowHistory(prev => !prev)}
                        >
                            {showHistory ? "Hide history" : "Show history"}
                        </button>
                        {canViewAllHistory && (
                            <label className="gn-history-toggle">
                                <input
                                    type="checkbox"
                                    checked={historyIncludeAll}
                                    onChange={e => setHistoryIncludeAll(e.target.checked)}
                                />
                                <span>Author view: all users</span>
                            </label>
                        )}
                        {!viewerUserKey && (
                            <span className="gn-history-hint">Bind User Identity to enable per-user retrieval.</span>
                        )}
                    </div>
                    {showHistory && (
                        <div className="gn-history-panel">
                            <div className="gn-history-panel-head">
                                <strong>Chat History</strong>
                                <button className="gn-pill gn-pill--compact" disabled={historyBusy} onClick={() => void loadHistory()}>
                                    Refresh
                                </button>
                            </div>
                            {historyError && <div className="gn-history-error">{historyError}</div>}
                            {historyBusy ? (
                                <div className="gn-history-empty">Loading history...</div>
                            ) : historyItems.length === 0 && !historyError ? (
                                <div className="gn-history-empty">No saved history for this scope yet.</div>
                            ) : (
                                <div className="gn-history-list">
                                    {historyItems.map(item => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className="gn-history-item"
                                            onClick={() => {
                                                const restored: ChatMessageViewModel[] = [
                                                    {
                                                        id: `${item.id}-q`,
                                                        role: "user",
                                                        status: "COMPLETED",
                                                        content: item.question ?? ""
                                                    },
                                                    {
                                                        id: item.messageId || `${item.id}-a`,
                                                        role: "assistant",
                                                        status: "COMPLETED",
                                                        content: item.answer ?? "",
                                                        viewMode: "narrative",
                                                        sourceQuestion: item.question,
                                                        feedback: item.rating,
                                                        feedbackComment: item.feedbackComment,
                                                        feedbackReason: item.feedbackReason,
                                                        route: {
                                                            assistantProfile: item.assistantProfile,
                                                            routeLabel: item.spaceLabel
                                                        }
                                                    }
                                                ];
                                                setActiveMessages(restored);
                                            }}
                                        >
                                            <span className="gn-history-meta">
                                                {item.spaceLabel || item.assistantProfile || "Assistant"} · {item.ts ? new Date(item.ts).toLocaleString() : ""}
                                            </span>
                                            <span className="gn-history-question">{item.question}</span>
                                            {item.rating && <span className={`gn-history-rating gn-history-rating--${item.rating}`}>{item.rating === "up" ? "Liked" : "Disliked"}</span>}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    {showConfidencePanel && confidenceLog.length > 0 && (
                        <div className="gn-confidence-panel">
                            <div className="gn-confidence-panel-head">
                                <strong>Data Confidence — This Session</strong>
                                <button
                                    type="button"
                                    className="gn-pill gn-pill--compact"
                                    onClick={() => setShowConfidencePanel(false)}
                                >
                                    Close
                                </button>
                            </div>
                            <div className="gn-confidence-panel-body">
                                {confidenceLog.slice().reverse().map((entry, idx) => (
                                    <div key={idx} className={`gn-confidence-entry gn-confidence-entry--${entry.level}`}>
                                        <div className="gn-confidence-entry-head">
                                            <span className="gn-confidence-entry-dot" aria-hidden="true" />
                                            <span className="gn-confidence-entry-score">{entry.score}% confidence</span>
                                            <span className="gn-confidence-entry-level">{entry.level.charAt(0).toUpperCase() + entry.level.slice(1)}</span>
                                        </div>
                                        {entry.businessReason ? (
                                            <p className="gn-confidence-entry-reason">{entry.businessReason}</p>
                                        ) : entry.signals.length > 0 ? (
                                            <ul className="gn-confidence-entry-signals">
                                                {entry.signals.map((s, i) => <li key={i}>{s}</li>)}
                                            </ul>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="gn-chat-area" ref={activeTab === "chat" ? chatRef : undefined}>
                        {syncMode && activeSpaces.length > 1 ? (
                            // ── Multi-pane: one column per space, side-by-side ──
                            <div className="gn-multi-pane">
                                {activeSpaces.map(space => {
                                    const spaceMessages = messageMap[space.key] ?? [];
                                    return (
                                        <div key={space.key} className={`gn-pane${space.key === activeSpaceKey ? " gn-pane--active" : ""}`}>
                                            <div className="gn-pane-header">
                                                <span className="gn-pane-label">{space.label}</span>
                                                <button
                                                    type="button"
                                                    className="gn-pane-focus"
                                                    title="Focus this space"
                                                    onClick={() => handleSpaceSwitch(space.key)}
                                                >
                                                    {space.key === activeSpaceKey ? "● Active" : "○ Focus"}
                                                </button>
                                            </div>
                                            <div className="gn-pane-body">
                                                {spaceMessages.length === 0
                                                    ? <div className="gn-pane-empty">No messages yet — send a question above.</div>
                                                    : spaceMessages.map(message => (
                                                        <MessageCard
                                                            key={message.id}
                                                            canShowSql={canShowSql}
                                                            canShowTrace={canShowTrace}
                                                            message={message}
                                                            settings={props.settings}
                                                            onFeedback={handleFeedback}
                                                            setMessages={(next) => setSpaceMessages(space.key, next)}
                                                            submit={(input, intent) => void runAssistant(input, intent)}
                                                            nowTick={nowTick}
                                                        />
                                                    ))
                                                }
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : messages.length === 0 ? (
                            <WelcomeSection
                                home={home}
                                roleMode={roleMode}
                                isConfigured={isConfigured}
                                busy={busy}
                                area={area}
                                setArea={setArea}
                                latestActions={latestActions}
                                onRunArea={() => void runAssistant(AREA_PROMPTS[area], mapAreaToIntent(area))}
                                onAction={handleSuggestedAction}
                            />
                        ) : (
                            messages.map(message => (
                                <MessageCard
                                    key={message.id}
                                    canShowSql={canShowSql}
                                    canShowTrace={canShowTrace}
                                    message={message}
                                    settings={props.settings}
                                    onFeedback={handleFeedback}
                                    setMessages={setActiveMessages}
                                    submit={(input, intent) => void runAssistant(input, intent)}
                                    nowTick={nowTick}
                                />
                            ))
                        )}

                        {messages.length > 0 && (
                            <div className="gn-suggestions">
                                <span className="gn-suggestions-label">Try asking</span>
                                <div className="gn-suggestion-pills">
                                    {latestActions.slice(0, 3).map(action => (
                                        <button
                                            key={action.id}
                                            className="gn-pill"
                                            disabled={!isConfigured || busy}
                                            onClick={() => handleSuggestedAction(action)}
                                        >
                                            {action.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {props.settings.showGuidedFilters && guidedFilters.length > 0 && (
                            <div className="gn-filters-section">
                                <button className="gn-filters-toggle" onClick={() => setShowFilters(prev => !prev)}>
                                    <span className={`gn-filters-chevron${showFilters ? " gn-filters-chevron--open" : ""}`}>▸</span>
                                    Filters
                                </button>
                                {showFilters && (
                                    <div className="gn-filters">
                                        {guidedFilters.map(filter => (
                                            <select
                                                key={filter.key}
                                                className="gn-filter-select"
                                                value={selectedFilters[filter.key] ?? ALL_FILTER_VALUE}
                                                onChange={event => handleFilterChange(filter, event.target.value)}
                                            >
                                                <option value={ALL_FILTER_VALUE}>{filter.displayName}: All</option>
                                                {filter.values.map(value => (
                                                    <option key={value} value={value}>{value}</option>
                                                ))}
                                            </select>
                                        ))}
                                        <button className="gn-filter-clear" onClick={clearFilters}>Clear</button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {props.settings.multiSpaceEnabled && activeSpaces.length > 1 && (
                        <div className="gn-sync-bar">
                            <label className="gn-sync-toggle" title="Broadcast every question to all spaces simultaneously">
                                <input
                                    type="checkbox"
                                    checked={syncMode}
                                    onChange={e => {
                                        setSyncMode(e.target.checked);
                                        if (!e.target.checked) setFusionResult(null);
                                    }}
                                />
                                <span>Sync all spaces</span>
                            </label>
                            {syncMode && fusionResult && fusionResult.status === "COMPLETED" && (
                                <button
                                    type="button"
                                    className={`gn-pill gn-pill--compact gn-fusion-copy${copiedFlash["fusion"] ? " gn-pill--copied" : ""}`}
                                    onClick={() => fusionResult.content && flashCopy("fusion", fusionResult.content)}
                                    title="Copy fused answer"
                                >
                                    {copiedFlash["fusion"] ? "✓ Copied!" : "📋 Copy fusion"}
                                </button>
                            )}
                            {syncMode && messages.length > 0 && !fusionPending && (
                                <button
                                    type="button"
                                    className="gn-pill gn-pill--compact gn-fusion-btn"
                                    disabled={busy || fusionPending}
                                    title="Synthesise all space answers into one fused response"
                                    onClick={() => {
                                        const lastQ = [...(messageMap[activeSpaceKey] ?? [])].reverse().find(m => m.role === "user")?.content ?? "";
                                        const answers = Object.fromEntries(
                                            activeSpaces.map(s => [s.key, [...(messageMap[s.key] ?? [])].reverse().find(m => m.role === "assistant")?.content ?? ""])
                                        ) as Partial<Record<SpaceKey, string>>;
                                        void runFusion(lastQ, answers);
                                    }}
                                >
                                    ⚡ Fuse answers
                                </button>
                            )}
                            {fusionPending && <span className="gn-fusion-pending">Synthesising…</span>}
                        </div>
                    )}

                    {syncMode && fusionResult && (
                        <div className={`gn-fusion-result${fusionResult.status === "RUNNING" ? " gn-fusion-result--loading" : fusionResult.status === "FAILED" ? " gn-fusion-result--error" : ""}`}>
                            <div className="gn-fusion-result-head">
                                <span className="gn-fusion-badge">⚡ Fused Answer</span>
                                <span className="gn-fusion-spaces">{activeSpaces.map(s => s.label).join(" + ")}</span>
                                <button className="gn-pill gn-pill--compact" onClick={() => setFusionResult(null)}>✕</button>
                            </div>
                            {fusionResult.status === "RUNNING"
                                ? (() => {
                                    // Unified ProgressIndicator for the supervisor fusion run
                                    // (IDEA-020 Phase 3). Same widget shape as the rest of
                                    // the visual; helper-chip slot will be wired in Phase 5.
                                    const fusionSteps = (fusionResult.statusSteps ?? []).map((label, i, arr) => ({
                                        id: `fusion-${i}`,
                                        label,
                                        icon: inferIconFromLabel(label),
                                        state: (i === arr.length - 1 ? "active" : "done") as StepState
                                    }));
                                    const elapsed = fusionResult.startedAt ? Math.max(0, nowTick - fusionResult.startedAt) : 0;
                                    return (
                                        <ProgressIndicator
                                            className="gn-fusion-progress"
                                            steps={fusionSteps.length ? fusionSteps : [{
                                                id: "fusion-0",
                                                label: fusionResult.currentStatus ?? "Synthesising…",
                                                icon: "fusing",
                                                state: "active"
                                            }]}
                                            elapsedMs={elapsed}
                                            isComplete={false}
                                            activeOverride={fusionResult.currentStatus}
                                        />
                                    );
                                })()
                                : <div className="gn-fusion-body">{fusionResult.content}</div>
                            }
                        </div>
                    )}

                    <div className="gn-compose">
                        <div className="gn-compose-input-wrap" title="Enter to send · Shift+Enter for new line">
                            <textarea
                                className="gn-input"
                                value={question}
                                onChange={event => setQuestion(event.target.value)}
                                onKeyDown={event => {
                                    if (event.key === "Enter" && !event.shiftKey) {
                                        event.preventDefault();
                                        if (question.trim() && isConfigured && !busy) {
                                            if (syncMode && activeSpaces.length > 1) {
                                                void runSyncedAssistant(question, mapAreaToIntent(area));
                                            } else {
                                                void runAssistant(question, mapAreaToIntent(area));
                                            }
                                        }
                                    }
                                }}
                                placeholder={syncMode && activeSpaces.length > 1 ? "Ask all spaces simultaneously…" : "Ask a question about your data..."}
                                rows={1}
                            />
                            <button
                                className="gn-send"
                                disabled={busy || !question.trim() || !isConfigured}
                                onClick={() => {
                                    if (syncMode && activeSpaces.length > 1) {
                                        void runSyncedAssistant(question, mapAreaToIntent(area));
                                    } else {
                                        void runAssistant(question, mapAreaToIntent(area));
                                    }
                                }}
                                aria-label="Send"
                            >
                                ↑
                            </button>
                        </div>
                    </div>
                </>
            )}

            {showDevModal && (
                <div className="gn-modal-overlay" onClick={() => setShowDevModal(false)}>
                    <div className={`gn-modal${setupPanelVisible ? " gn-modal--setup" : ""}`} onClick={e => e.stopPropagation()}>
                        <div className="gn-modal-header">
                            <span className="gn-modal-title">Developer Tools</span>
                            <button className="gn-modal-close" onClick={() => setShowDevModal(false)}>✕</button>
                        </div>
                        <div className="gn-dev-bar-buttons">
                            <button
                                className={`gn-dev-btn${devPanel === "diagnostics" ? " gn-dev-btn--active" : ""}`}
                                onClick={() => setDevPanel(prev => prev === "diagnostics" ? "" : "diagnostics")}
                            >
                                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 12.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zM7.25 5h1.5v1.5h-1.5V5zm0 3h1.5v3h-1.5V8z"/></svg>
                                Diagnostics
                            </button>
                            <button
                                className={`gn-dev-btn${devPanel === "session" ? " gn-dev-btn--active" : ""}`}
                                onClick={() => setDevPanel(prev => prev === "session" ? "" : "session")}
                            >
                                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2 2h12v1H2V2zm0 3h12v1H2V5zm0 3h9v1H2V8zm0 3h10v1H2v-1z"/></svg>
                                Session Log ({sessionLogRef.current.length})
                            </button>
                            {props.settings.showSetupAccess && (
                                <button
                                    className={`gn-dev-btn${devPanel === "setup" ? " gn-dev-btn--active" : ""}`}
                                    onClick={() => setDevPanel(prev => prev === "setup" ? "" : "setup")}
                                >
                                    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M7 1h2l.35 1.65c.36.12.7.26 1.02.43l1.42-.91 1.42 1.42-.91 1.42c.17.32.31.66.43 1.02L14.38 6v2l-1.65.35c-.12.36-.26.7-.43 1.02l.91 1.42-1.42 1.42-1.42-.91c-.32.17-.66.31-1.02.43L9 13.38H7l-.35-1.65a5.5 5.5 0 0 1-1.02-.43l-1.42.91-1.42-1.42.91-1.42a5.5 5.5 0 0 1-.43-1.02L1.62 8V6l1.65-.35c.12-.36.26-.7.43-1.02l-.91-1.42 1.42-1.42 1.42.91c.32-.17.66-.31 1.02-.43L7 1zm1 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>
                                    Setup
                                </button>
                            )}
                        </div>
                        <div className="gn-modal-body">
                            {devPanel === "diagnostics" && (
                                <pre className="gn-dev-pre">{promptContextPreview}</pre>
                            )}
                            {devPanel === "session" && (
                                <>
                                    <div className="gn-dev-panel-actions">
                                        <button
                                            className={`gn-copy-log${copiedFlash["log"] ? " gn-copy-log--copied" : ""}`}
                                            onClick={() => flashCopy("log", sessionLogRef.current.join("\n"))}
                                        >
                                            {copiedFlash["log"] ? "✓ Copied!" : "Copy"}
                                        </button>
                                    </div>
                                    <pre className="gn-dev-pre">{sessionLogRef.current.join("\n") || "No entries yet."}</pre>
                                </>
                            )}
                            {setupPanelVisible && (
                                <SetupPanel
                                    settings={props.settings}
                                    status={computeConnectionStatus(props.settings, props.configIssues, props.configWarnings)}
                                    host={props.host}
                                    isEditing={setupIsEditing}
                                    setIsEditing={setSetupIsEditing}
                                    draft={setupDraft}
                                    setDraft={setSetupDraft}
                                    proxyHealth={proxyHealth}
                                    proxyHealthProbing={proxyHealthProbing}
                                    onProbeProxyHealth={probeProxyHealth}
                                />
                            )}
                            {(!devPanel || (devPanel === "setup" && !props.settings.showSetupAccess)) && (
                                <p className="gn-modal-hint">
                                    Select Diagnostics, Session Log{props.settings.showSetupAccess ? ", or Setup" : ""} above.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

type SetupDraft = {
    // Step 1-3 — Connection
    connectionMode: GenieVisualSettings["connectionMode"];
    apiBaseUrl: string;
    assistantProfile: string;
    host: string;
    spaceId: string;
    warehouseId: string;
    token: string;
    proxyKey: string;
    // Step 5A — AI Behaviour
    genieFields: string;
    domainGuidance: string;
    sendContextToGenie: boolean;
    insightsPrompt: string;
    insightsCacheTtlMinutes: number;
    refreshInsights: boolean;
    // Step 5B — Knowledge Base
    kbEnabled: boolean;
    kbChartRules: boolean;
    kbStatRules: boolean;
    kbReportingRules: boolean;
    // Step 5C — Security & access
    authMode: GenieVisualSettings["authMode"];
    ucRowFiltersEnforced: boolean;
    ucColumnMasksEnforced: boolean;
    // Step 5D — Multi-space
    multiSpaceEnabled: boolean;
    multiSpaceCount: number;
    space2Label: string; space2AssistantProfile: string; space2SpaceId: string; space2Host: string; space2Token: string;
    space3Label: string; space3AssistantProfile: string; space3SpaceId: string; space3Host: string; space3Token: string;
    space4Label: string; space4AssistantProfile: string; space4SpaceId: string; space4Host: string; space4Token: string;
    space5Label: string; space5AssistantProfile: string; space5SpaceId: string; space5Host: string; space5Token: string;
    space6Label: string; space6AssistantProfile: string; space6SpaceId: string; space6Host: string; space6Token: string;
    space7Label: string; space7AssistantProfile: string; space7SpaceId: string; space7Host: string; space7Token: string;
    space8Label: string; space8AssistantProfile: string; space8SpaceId: string; space8Host: string; space8Token: string;
    space9Label: string; space9AssistantProfile: string; space9SpaceId: string; space9Host: string; space9Token: string;
    space10Label: string; space10AssistantProfile: string; space10SpaceId: string; space10Host: string; space10Token: string;
    // Step 5E — Supervisor
    supervisorEndpoint: string;
    supervisorAgentName: string;
    supervisorSynthesisProfile: string;
    supervisorAutoFusion: boolean;
    supervisorSynthesisPrompt: string;
    // Step 5F — Header & Display
    headerTitle: string;
    headerSubtitle: string;
    uiScale: GenieVisualSettings["uiScale"];
    compactMode: GenieVisualSettings["compactMode"];
    showSetupAccess: boolean;
    // Step 5G — Developer surface
    devMode: boolean;
    showSql: boolean;
    showTrace: boolean;
    showGuidedFilters: boolean;
    allowReportActions: boolean;
};

// Build a fully-populated SetupDraft from the persisted settings. Keeps
// the App-level init and the useEffect re-sync in lockstep — if a new
// field is added to SetupDraft, it must also be added here, otherwise
// the field will silently default to undefined and Power BI will store
// it as a blank.
function setupDraftFromSettings(s: GenieVisualSettings): SetupDraft {
    return {
        connectionMode: s.connectionMode,
        apiBaseUrl: s.apiBaseUrl,
        assistantProfile: s.assistantProfile,
        host: s.host,
        spaceId: s.spaceId,
        warehouseId: s.warehouseId,
        token: s.token,
        proxyKey: s.proxyKey,
        genieFields: s.genieFields,
        domainGuidance: s.domainGuidance,
        sendContextToGenie: s.sendContextToGenie,
        insightsPrompt: s.insightsPrompt,
        insightsCacheTtlMinutes: s.insightsCacheTtlMinutes,
        refreshInsights: s.refreshInsights,
        kbEnabled: s.kbEnabled,
        kbChartRules: s.kbChartRules,
        kbStatRules: s.kbStatRules,
        kbReportingRules: s.kbReportingRules,
        authMode: s.authMode,
        ucRowFiltersEnforced: s.ucRowFiltersEnforced,
        ucColumnMasksEnforced: s.ucColumnMasksEnforced,
        multiSpaceEnabled: s.multiSpaceEnabled,
        multiSpaceCount: s.multiSpaceCount,
        space2Label: s.space2Label, space2AssistantProfile: s.space2AssistantProfile, space2SpaceId: s.space2SpaceId, space2Host: s.space2Host, space2Token: s.space2Token,
        space3Label: s.space3Label, space3AssistantProfile: s.space3AssistantProfile, space3SpaceId: s.space3SpaceId, space3Host: s.space3Host, space3Token: s.space3Token,
        space4Label: s.space4Label, space4AssistantProfile: s.space4AssistantProfile, space4SpaceId: s.space4SpaceId, space4Host: s.space4Host, space4Token: s.space4Token,
        space5Label: s.space5Label, space5AssistantProfile: s.space5AssistantProfile, space5SpaceId: s.space5SpaceId, space5Host: s.space5Host, space5Token: s.space5Token,
        space6Label: s.space6Label, space6AssistantProfile: s.space6AssistantProfile, space6SpaceId: s.space6SpaceId, space6Host: s.space6Host, space6Token: s.space6Token,
        space7Label: s.space7Label, space7AssistantProfile: s.space7AssistantProfile, space7SpaceId: s.space7SpaceId, space7Host: s.space7Host, space7Token: s.space7Token,
        space8Label: s.space8Label, space8AssistantProfile: s.space8AssistantProfile, space8SpaceId: s.space8SpaceId, space8Host: s.space8Host, space8Token: s.space8Token,
        space9Label: s.space9Label, space9AssistantProfile: s.space9AssistantProfile, space9SpaceId: s.space9SpaceId, space9Host: s.space9Host, space9Token: s.space9Token,
        space10Label: s.space10Label, space10AssistantProfile: s.space10AssistantProfile, space10SpaceId: s.space10SpaceId, space10Host: s.space10Host, space10Token: s.space10Token,
        supervisorEndpoint: s.supervisorEndpoint,
        supervisorAgentName: s.supervisorAgentName,
        supervisorSynthesisProfile: s.supervisorSynthesisProfile,
        supervisorAutoFusion: s.supervisorAutoFusion,
        supervisorSynthesisPrompt: s.supervisorSynthesisPrompt,
        headerTitle: s.headerTitle,
        headerSubtitle: s.headerSubtitle,
        uiScale: s.uiScale,
        compactMode: s.compactMode,
        showSetupAccess: s.showSetupAccess,
        devMode: s.devMode,
        showSql: s.showSql,
        showTrace: s.showTrace,
        showGuidedFilters: s.showGuidedFilters,
        allowReportActions: s.allowReportActions,
    };
}

function SetupPanel(props: {
    settings: GenieVisualSettings;
    status: ReturnType<typeof computeConnectionStatus>;
    host: IVisualHost;
    isEditing: boolean;
    setIsEditing: (v: boolean) => void;
    draft: SetupDraft;
    setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>;
    /** Latest proxy /health snapshot — drives the auto Proxy Status card. */
    proxyHealth: ProxyHealthInfo | null;
    proxyHealthProbing: boolean;
    onProbeProxyHealth: () => void;
}) {
    const { isEditing, setIsEditing, draft, setDraft } = props;

    const [profiles, setProfiles] = useState<AssistantProfileMetadata[]>([]);
    const [isFetchingProfiles, setIsFetchingProfiles] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [healthCheck, setHealthCheck] = useState<{ kind: "idle" | "running" | "ok" | "error"; label: string }>({ kind: "idle", label: "" });
    const [testQuestion, setTestQuestion] = useState<{ kind: "idle" | "running" | "ok" | "error"; label: string }>({ kind: "idle", label: "" });

    const [revealToken, setRevealToken] = useState(false);

    useEffect(() => {
        if (!isEditing || draft.connectionMode === "direct" || draft.connectionMode === "supervisor") {
            setProfiles([]);
            return;
        }

        const fetchProfiles = async () => {
            setIsFetchingProfiles(true);
            setFetchError(null);
            try {
                const client = new GenieClient({
                    connectionMode: draft.connectionMode,
                    apiBaseUrl: draft.apiBaseUrl,
                    host: draft.host,
                    token: draft.token,
                    proxyKey: draft.proxyKey
                });
                const list = await client.getProfiles();
                setProfiles(list);
            } catch (err: any) {
                console.error("Failed to fetch profiles", err);
                setFetchError(err?.message || "Connection failed");
            } finally {
                setIsFetchingProfiles(false);
            }
        };

        const timer = setTimeout(fetchProfiles, 800); // debounce
        return () => clearTimeout(timer);
    }, [isEditing, draft.connectionMode, draft.apiBaseUrl, draft.proxyKey, draft.host, draft.token]);

    const masked = (value: string, visibleStart = 4, visibleEnd = 4) => {
        const trimmed = (value || "").trim();
        if (!trimmed) return "Not set";
        if (trimmed.length <= visibleStart + visibleEnd) return "Set";
        return `${trimmed.slice(0, visibleStart)}...${trimmed.slice(-visibleEnd)}`;
    };

    const handleApply = () => {
        props.host.persistProperties({
            merge: [{
                objectName: "genieSettings",
                selector: null,
                properties: draft
            }]
        });
        setIsEditing(false);
    };

    // Connectivity + Test Question buttons run against the IN-PROGRESS draft
    // when the user is editing, so they can validate a new connection
    // BEFORE clicking Apply Changes (IDEA-015 follow-up). When not editing,
    // they fall back to the persisted settings as before.
    const targetConfig = (): GenieVisualSettings => isEditing
        ? { ...props.settings, ...draft }
        : props.settings;
    const runConnectivityCheck = async () => {
        setHealthCheck({ kind: "running", label: "Checking connection..." });
        const client = new GenieClient(targetConfig());
        const res = await client.testConnection();
        setHealthCheck({ kind: res.ok ? "ok" : "error", label: res.detail });
    };

    const runTestQuestion = async () => {
        setTestQuestion({ kind: "running", label: "Running a lightweight validation question..." });
        const client = new GenieClient(targetConfig());
        const res = await client.testQuestion();
        setTestQuestion({ kind: res.ok ? "ok" : "error", label: res.detail });
    };

    if (isEditing) {
        return (
            <SetupEditFlow
                draft={draft}
                setDraft={setDraft}
                profiles={profiles}
                isFetchingProfiles={isFetchingProfiles}
                fetchError={fetchError}
                revealToken={revealToken}
                setRevealToken={setRevealToken}
                onCancel={() => setIsEditing(false)}
                onApply={handleApply}
                runConnectivityCheck={runConnectivityCheck}
                runTestQuestion={runTestQuestion}
                healthCheck={healthCheck}
                testQuestion={testQuestion}
                proxyHealth={props.proxyHealth}
                proxyHealthProbing={props.proxyHealthProbing}
                onProbeProxyHealth={props.onProbeProxyHealth}
            />
        );
    }

    return (
        <div className="gn-setup-panel">
            <div className="gn-setup-hero">
                <div>
                    <span className="gn-setup-kicker">Author setup</span>
                    <h3>Connection Summary</h3>
                    <p>Operational Genie settings have moved from the Power BI format pane into this setup flow. Click Edit to update the connection configuration.</p>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" }}>
                    <span className={`gn-setup-status gn-setup-status--${props.status.level}`}>{props.status.label}</span>
                    <button className="gn-btn gn-btn--outline" onClick={() => setIsEditing(true)}>Edit Configuration</button>
                </div>
            </div>

            <div className="gn-setup-summary" aria-label="Current setup summary">
                <div><span>Mode</span><strong>{props.status.modeLabel}</strong></div>
                <div><span>Proxy URL</span><strong>{props.settings.apiBaseUrl || "Not set"}</strong></div>
                <div><span>Profile</span><strong>{props.settings.assistantProfile || "default"}</strong></div>
                <div><span>Workspace</span><strong>{masked(props.settings.host, 12, 10)}</strong></div>
                <div><span>Space ID</span><strong>{masked(props.settings.spaceId, 6, 6)}</strong></div>
                <div><span>Warehouse</span><strong>{masked(props.settings.warehouseId, 5, 5)}</strong></div>
            </div>

            {/* Proxy status banner — auto-runs on visual load (BUG-002 +
                IDEA-015). Tells the user immediately whether the proxy
                is reachable, with config source + profile count, before
                any chat/insights call has fired. */}
            <ProxyStatusBanner
                health={props.proxyHealth}
                probing={props.proxyHealthProbing}
                onRetry={props.onProbeProxyHealth}
                connectionMode={props.settings.connectionMode}
            />

            <div className="gn-setup-note">
                <strong>Connection Health</strong><br/>
                <div className="gn-setup-check-actions">
                    <button
                        className="gn-btn gn-btn--compact"
                        disabled={healthCheck.kind === "running"}
                        onClick={runConnectivityCheck}
                    >
                        {healthCheck.kind === "running" ? "Checking..." : "Run Connectivity Check"}
                    </button>
                    <button
                        className="gn-btn gn-btn--compact gn-btn--primary"
                        disabled={testQuestion.kind === "running"}
                        onClick={runTestQuestion}
                    >
                        {testQuestion.kind === "running" ? "Testing..." : "Test Question"}
                    </button>
                </div>
                {healthCheck.kind !== "idle" && (
                    <div className={`gn-setup-check-result gn-setup-check-result--${healthCheck.kind}`}>
                        <strong>Connectivity:</strong> {healthCheck.label}
                    </div>
                )}
                {testQuestion.kind !== "idle" && (
                    <div className={`gn-setup-check-result gn-setup-check-result--${testQuestion.kind}`}>
                        <strong>Test question:</strong> {testQuestion.label}
                    </div>
                )}
            </div>
        </div>
    );
}

// ────────────────────────────────────────────────────────────────────────────
// SetupEditFlow — process-driven 4-step Setup edit form.
//
//   Step 1 · Transport   (parent)        — How does this visual reach the backend?
//   Step 2 · Backend     (child of 1)    — What sits on the other end?
//   Step 3 · Details     (child of 1+2)  — Only fields the chosen pair needs
//   Step 4 · Validate    (terminal)      — Connectivity check + Test question
//
// The on-disk shape is still `connectionMode` (a single enum). Encode/decode
// in connectionMatrix.ts maps between (transport, backend) and the enum so
// existing PBIP files keep working unchanged. Apply Changes is gated on the
// chosen pair being supported by the validity matrix.
// ────────────────────────────────────────────────────────────────────────────

type CheckResult = { kind: "idle" | "running" | "ok" | "error"; label: string };

// ────────────────────────────────────────────────────────────────────────────
// ProxyStatusBanner — auto-running proxy /health probe surface.
//
// Renders a single coloured row at the top of the Setup screen telling the
// user immediately whether the proxy is reachable, with config source and
// profile count visible before they touch any field. In Direct mode the
// banner short-circuits to a dev-only notice. The "Retry" button kicks
// off another probe; the parent owns the actual probe function so the
// state stays single-source-of-truth (App's proxyHealth).
// ────────────────────────────────────────────────────────────────────────────
function ProxyStatusBanner(props: {
    health: ProxyHealthInfo | null;
    probing: boolean;
    onRetry: () => void;
    connectionMode: GenieVisualSettings["connectionMode"];
}) {
    if (props.connectionMode === "direct") {
        return (
            <div className="gn-proxy-banner gn-proxy-banner--neutral" role="status">
                <span className="gn-proxy-banner-dot gn-proxy-banner-dot--neutral" aria-hidden="true" />
                <div className="gn-proxy-banner-text">
                    <strong>Direct mode (dev/demo)</strong>
                    <span>No proxy in the loop — the visual calls Databricks Genie directly with the configured PAT.</span>
                </div>
            </div>
        );
    }

    if (props.probing && !props.health) {
        return (
            <div className="gn-proxy-banner gn-proxy-banner--probing" role="status" aria-live="polite">
                <span className="gn-proxy-banner-dot gn-proxy-banner-dot--probing" aria-hidden="true" />
                <div className="gn-proxy-banner-text">
                    <strong>Checking proxy…</strong>
                    <span>Probing the UniBridge AI Proxy at the configured URL.</span>
                </div>
            </div>
        );
    }

    if (!props.health) {
        // No probe has run yet (mount race) — render nothing rather than
        // a misleading offline state.
        return null;
    }

    if (!props.health.ok) {
        return (
            <div className="gn-proxy-banner gn-proxy-banner--error" role="alert">
                <span className="gn-proxy-banner-dot gn-proxy-banner-dot--error" aria-hidden="true" />
                <div className="gn-proxy-banner-text">
                    <strong>Proxy offline</strong>
                    <span>{props.health.error || "The UniBridge AI Proxy is not reachable at the configured URL."}</span>
                    <span className="gn-proxy-banner-help">
                        To start it locally, open a terminal at the project root and run
                        <code> node proxy/server.js</code>, then click Retry.
                    </span>
                </div>
                <button
                    type="button"
                    className="gn-btn gn-btn--compact"
                    onClick={props.onRetry}
                    disabled={props.probing}
                >
                    {props.probing ? "Retrying…" : "Retry"}
                </button>
            </div>
        );
    }

    const profileCount = props.health.profiles?.length ?? 0;
    const configSource = props.health.configSource || "unknown";
    const authLabel = props.health.authMode === "sharedKey"
        ? "shared-key auth"
        : props.health.authMode === "anonymous"
            ? "anonymous (local)"
            : null;
    return (
        <div className="gn-proxy-banner gn-proxy-banner--ok" role="status">
            <span className="gn-proxy-banner-dot gn-proxy-banner-dot--ok" aria-hidden="true" />
            <div className="gn-proxy-banner-text">
                <strong>Proxy connected</strong>
                <span>
                    {profileCount} profile{profileCount === 1 ? "" : "s"} available · config source: <code>{configSource}</code>
                    {authLabel ? ` · ${authLabel}` : ""}
                    {props.health.databricksApp ? " · Databricks Apps" : ""}
                    {props.health.port ? ` · port ${props.health.port}` : ""}
                </span>
            </div>
            <button
                type="button"
                className="gn-btn gn-btn--compact"
                onClick={props.onRetry}
                disabled={props.probing}
                title="Re-run the proxy /health probe"
            >
                {props.probing ? "…" : "Refresh"}
            </button>
        </div>
    );
}

function SetupEditFlow(props: {
    draft: SetupDraft;
    setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>;
    profiles: AssistantProfileMetadata[];
    isFetchingProfiles: boolean;
    fetchError: string | null;
    revealToken: boolean;
    setRevealToken: (v: boolean) => void;
    onCancel: () => void;
    onApply: () => void;
    runConnectivityCheck: () => void;
    runTestQuestion: () => void;
    healthCheck: CheckResult;
    testQuestion: CheckResult;
    proxyHealth: ProxyHealthInfo | null;
    proxyHealthProbing: boolean;
    onProbeProxyHealth: () => void;
}) {
    const { draft, setDraft, profiles, isFetchingProfiles, fetchError, revealToken, setRevealToken } = props;
    const view = decodeConnection(draft.connectionMode);
    const transport = view.transport;
    const backend = view.backend;
    const fields = requiredConnectionFields(transport, backend);
    const pairSupport = isConnectionPairSupported(transport, backend);
    const fieldByName = new Map(fields.map(f => [f.name, f]));

    const updatePair = (next: { transport?: Transport; backend?: Backend }) => {
        const t = next.transport ?? transport;
        let b = next.backend ?? backend;
        // If the user picked a Transport that doesn't support the current
        // Backend, snap Backend back to "genie-single" — the only universally
        // supported choice. Avoids leaving the form in an invalid state the
        // user has to fix manually.
        if (next.transport && !isConnectionPairSupported(t, b).ok) {
            b = "genie-single";
        }
        setDraft(prev => ({ ...prev, connectionMode: encodeConnection(t, b) }));
    };

    const setField = (name: keyof SetupDraft, value: string) => {
        setDraft(prev => ({ ...prev, [name]: value }));
    };
    const setBool = (name: keyof SetupDraft, value: boolean) => {
        setDraft(prev => ({ ...prev, [name]: value }));
    };
    const setNum = (name: keyof SetupDraft, value: number) => {
        setDraft(prev => ({ ...prev, [name]: value }));
    };

    return (
        <div className="gn-setup-panel gn-setup-flow">
            <div className="gn-setup-hero">
                <div>
                    <span className="gn-setup-kicker">Edit configuration</span>
                    <h3>Configure connection — guided flow</h3>
                    <p>Walk through each step below. The form reveals only the fields the chosen pair needs. Apply Changes writes to this visual instance — Save the report to persist for other viewers.</p>
                </div>
            </div>

            {/* Proxy status banner — auto-runs whenever the proxy URL or
                auth fields change. Confirms reachability + config source +
                profile count BEFORE the user fills in any field they
                might otherwise blame for failure (BUG-002 + IDEA-015). */}
            <ProxyStatusBanner
                health={props.proxyHealth}
                probing={props.proxyHealthProbing}
                onRetry={props.onProbeProxyHealth}
                connectionMode={props.draft.connectionMode}
            />

            {/* Step 1 — Transport */}
            <section className="gn-setup-step">
                <header className="gn-setup-step-header">
                    <span className="gn-setup-step-number">1</span>
                    <div>
                        <h4>Transport</h4>
                        <p>How does this visual reach the AI backend?</p>
                    </div>
                </header>
                <div className="gn-setup-cards" role="radiogroup" aria-label="Transport">
                    {TRANSPORTS.map(t => {
                        const meta = TRANSPORT_LABELS[t];
                        const selected = transport === t;
                        return (
                            <button
                                key={t}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                className={`gn-setup-card${selected ? " gn-setup-card--selected" : ""}`}
                                onClick={() => updatePair({ transport: t })}
                            >
                                <span className="gn-setup-card-title">{meta.label}{t === "proxy" && <span className="gn-setup-card-badge">Recommended</span>}</span>
                                <span className="gn-setup-card-hint">{meta.hint}</span>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Step 2 — Backend (child of Transport) */}
            <section className="gn-setup-step">
                <header className="gn-setup-step-header">
                    <span className="gn-setup-step-number">2</span>
                    <div>
                        <h4>Backend</h4>
                        <p>What sits on the other end of the chosen Transport?</p>
                    </div>
                </header>
                <div className="gn-setup-cards" role="radiogroup" aria-label="Backend">
                    {BACKENDS.map(b => {
                        const meta = BACKEND_LABELS[b];
                        const support = isConnectionPairSupported(transport, b);
                        const selected = backend === b;
                        return (
                            <button
                                key={b}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                disabled={!support.ok}
                                className={`gn-setup-card${selected ? " gn-setup-card--selected" : ""}${!support.ok ? " gn-setup-card--disabled" : ""}`}
                                onClick={() => support.ok && updatePair({ backend: b })}
                                title={support.ok ? undefined : support.reason}
                            >
                                <span className="gn-setup-card-title">{meta.label}</span>
                                <span className="gn-setup-card-hint">{support.ok ? meta.hint : support.reason}</span>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Step 3 — Details (child of Transport + Backend) */}
            <section className="gn-setup-step">
                <header className="gn-setup-step-header">
                    <span className="gn-setup-step-number">3</span>
                    <div>
                        <h4>Connection details</h4>
                        <p>Fill in the fields the chosen pair needs. Required fields are marked with <span className="gn-setup-required">*</span>.</p>
                    </div>
                </header>
                <div className="gn-setup-form">
                    {fieldByName.has("apiBaseUrl") && (
                        <div className="gn-setup-field">
                            <label>Proxy URL{fieldByName.get("apiBaseUrl")!.required && <span className="gn-setup-required"> *</span>}</label>
                            <input
                                type="text"
                                value={draft.apiBaseUrl}
                                onChange={e => setField("apiBaseUrl", e.target.value)}
                                placeholder={"http" + "://127.0.0.1:8787"}
                            />
                            <span className="gn-setup-field-hint">Where the UniBridge AI Proxy is listening. Local default is <code>127.0.0.1:8787</code>.</span>
                        </div>
                    )}

                    {fieldByName.has("host") && (
                        <div className="gn-setup-field">
                            <label>Databricks Workspace URL{fieldByName.get("host")!.required && <span className="gn-setup-required"> *</span>}</label>
                            <input
                                type="text"
                                value={draft.host}
                                onChange={e => setField("host", e.target.value)}
                                placeholder="https://adb-123.4.azuredatabricks.net"
                            />
                            <span className="gn-setup-field-hint">Full HTTPS URL of your Databricks workspace, no trailing slash.</span>
                        </div>
                    )}

                    {fieldByName.has("assistantProfile") && (
                        <div className="gn-setup-field">
                            <label>Assistant Profile{fieldByName.get("assistantProfile")!.required && <span className="gn-setup-required"> *</span>}</label>
                            {profiles.length > 0 ? (
                                <select
                                    value={draft.assistantProfile}
                                    onChange={e => setField("assistantProfile", e.target.value)}
                                >
                                    <option value="">Select a profile…</option>
                                    {profiles.map(p => {
                                        // displayName is the friendly label from proxy config.json
                                        // (BUG-013 fix). Falls back to the raw key only when the
                                        // proxy hasn't published a displayName for this profile.
                                        const label = (p.displayName && p.displayName.trim()) || p.name;
                                        return (
                                            <option key={p.name} value={p.name}>{label}{p.description ? ` (${p.description})` : ""}</option>
                                        );
                                    })}
                                </select>
                            ) : (
                                <input
                                    type="text"
                                    value={draft.assistantProfile}
                                    onChange={e => setField("assistantProfile", e.target.value)}
                                    placeholder="default"
                                />
                            )}
                            {isFetchingProfiles && <span className="gn-setup-field-hint">Discovering profiles from the proxy…</span>}
                            {fetchError && <span className="gn-setup-field-hint" style={{ color: "var(--gn-error)" }}>{fetchError}</span>}
                            {!isFetchingProfiles && !fetchError && profiles.length === 0 && (
                                <span className="gn-setup-field-hint">Profile name from the proxy's <code>config.json</code>.</span>
                            )}
                            {profiles.length > 0 && (
                                <span className="gn-setup-field-hint">Found {profiles.length} profiles on the proxy.</span>
                            )}
                        </div>
                    )}

                    {fieldByName.has("spaceId") && (
                        <div className="gn-setup-field">
                            <label>Genie Space ID{fieldByName.get("spaceId")!.required && <span className="gn-setup-required"> *</span>}</label>
                            <input
                                type="text"
                                value={draft.spaceId}
                                onChange={e => setField("spaceId", e.target.value)}
                                placeholder="01f1••••••••••••••••••••••••••••"
                            />
                        </div>
                    )}

                    {fieldByName.has("token") && (
                        <div className="gn-setup-field">
                            <label>Databricks Access Token (PAT){fieldByName.get("token")!.required && <span className="gn-setup-required"> *</span>}</label>
                            <div style={{ display: "flex", gap: "8px" }}>
                                <input
                                    type={revealToken ? "text" : "password"}
                                    value={draft.token}
                                    onChange={e => setField("token", e.target.value)}
                                    style={{ flex: 1 }}
                                    placeholder="dapi••••••••••••••••••••••••••••"
                                />
                                <button type="button" className="gn-btn gn-btn--compact" onClick={() => setRevealToken(!revealToken)}>
                                    {revealToken ? "Hide" : "Reveal"}
                                </button>
                            </div>
                            <span className="gn-setup-field-hint">⚠ The PAT is stored in the .pbix file in this transport. Use Proxy for production.</span>
                        </div>
                    )}

                    {fieldByName.has("warehouseId") && (
                        <div className="gn-setup-field">
                            <label>SQL Warehouse ID{fieldByName.get("warehouseId")!.required && <span className="gn-setup-required"> *</span>}</label>
                            <input
                                type="text"
                                value={draft.warehouseId}
                                onChange={e => setField("warehouseId", e.target.value)}
                                placeholder="6510da50329f1e85"
                            />
                            <span className="gn-setup-field-hint">Optional. Pre-warms your SQL warehouse so first questions don't pay cold-start latency.</span>
                        </div>
                    )}

                    {fieldByName.has("proxyKey") && (
                        <div className="gn-setup-field">
                            <label>Proxy Shared Secret{fieldByName.get("proxyKey")!.required && <span className="gn-setup-required"> *</span>}</label>
                            <input
                                type={revealToken ? "text" : "password"}
                                value={draft.proxyKey}
                                onChange={e => setField("proxyKey", e.target.value)}
                                placeholder="(leave blank for local proxy)"
                            />
                            <span className="gn-setup-field-hint">Optional. Sent as <code>X-Genie-Key</code> when the proxy enforces an API key.</span>
                        </div>
                    )}
                </div>
            </section>

            {/* Step 4 — Validate */}
            <section className="gn-setup-step">
                <header className="gn-setup-step-header">
                    <span className="gn-setup-step-number">4</span>
                    <div>
                        <h4>Validate</h4>
                        <p>Run a quick check before saving. Apply Changes first to validate the new values.</p>
                    </div>
                </header>
                <div className="gn-setup-check-actions">
                    <button
                        className="gn-btn gn-btn--compact"
                        disabled={props.healthCheck.kind === "running"}
                        onClick={props.runConnectivityCheck}
                    >
                        {props.healthCheck.kind === "running" ? "Checking…" : "Run Connectivity Check"}
                    </button>
                    <button
                        className="gn-btn gn-btn--compact gn-btn--primary"
                        disabled={props.testQuestion.kind === "running"}
                        onClick={props.runTestQuestion}
                    >
                        {props.testQuestion.kind === "running" ? "Testing…" : "Test Question"}
                    </button>
                </div>
                {props.healthCheck.kind !== "idle" && (
                    <div className={`gn-setup-check-result gn-setup-check-result--${props.healthCheck.kind}`}>
                        <strong>Connectivity:</strong> {props.healthCheck.label}
                    </div>
                )}
                {props.testQuestion.kind !== "idle" && (
                    <div className={`gn-setup-check-result gn-setup-check-result--${props.testQuestion.kind}`}>
                        <strong>Test question:</strong> {props.testQuestion.label}
                    </div>
                )}
            </section>

            {/* Step 5 — Advanced (operational fields previously only set via PBIP visual.json).
                Each sub-section is a collapsible <details> so the form stays scrollable in
                Power BI's height-constrained Setup pane. Sub-sections fill in across commits
                47.2 → 47.6; this commit lands the scaffolding only. */}
            <section className="gn-setup-step gn-setup-step--advanced">
                <header className="gn-setup-step-header">
                    <span className="gn-setup-step-number">5</span>
                    <div>
                        <h4>Advanced configuration</h4>
                        <p>Operational settings the visual uses at runtime — AI behaviour, knowledge base, security, multi-space, supervisor, header, and developer toggles. Optional in basic deployments; required when the bundled PBIP demo's defaults aren't right for your data.</p>
                    </div>
                </header>

                <details className="gn-setup-advanced-section" open>
                    <summary>A · AI behaviour <span className="gn-setup-advanced-summary-hint">domain guidance · AI Insights prompt · column hints · cache TTL</span></summary>
                    <div className="gn-setup-advanced-body">

                        <div className="gn-setup-field">
                            <label>Genie Space Fields  <span className="gn-setup-field-optional">(optional)</span></label>
                            <textarea
                                rows={3}
                                value={draft.genieFields}
                                onChange={e => setField("genieFields", e.target.value)}
                                placeholder="Country, Region, Sales, Profit, Quantity"
                            />
                            <span className="gn-setup-field-hint">Comma- or line-separated field names from your Genie metric view. The visual checks Power BI bindings against this list and shows an amber badge if they diverge. Leave blank to skip validation.</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>Domain-specific instructions  <span className="gn-setup-field-optional">(optional)</span></label>
                            <textarea
                                rows={8}
                                value={draft.domainGuidance}
                                onChange={e => setField("domainGuidance", e.target.value)}
                                placeholder={"## Business Rules\n- Revenue = Net Sales after returns\n- Use FISCAL_YEAR not CALENDAR_YEAR\n\n## Formatting Standards\n| Range | Format | Example |\n|---|---|---|\n| < 1 000 | #,###.## | 567.89 |\n| ≥ 1 000 | #,### | 12 345 |"}
                            />
                            <span className="gn-setup-field-hint">Business rules, KPI definitions, and query hints sent to Genie on the first turn of each session. Supports a <code>## Formatting Standards</code> markdown table to control number formatting in charts and tables. Cap ~8 000 characters. For longer or report-spanning guidance, prefer the Genie Space's own General Instructions in Databricks.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.sendContextToGenie}
                                    onChange={e => setBool("sendContextToGenie", e.target.checked)}
                                />
                                <span>Send Power BI report context to Genie</span>
                            </label>
                            <span className="gn-setup-field-hint">ON: Power BI dimensions, measures, and active filter values are included in every Genie prompt — enables scope-aware answers. OFF: only the typed question + your Domain Instructions are sent. Turn OFF for stricter privacy.</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>Custom AI Insights prompt  <span className="gn-setup-field-optional">(optional)</span></label>
                            <textarea
                                rows={4}
                                value={draft.insightsPrompt}
                                onChange={e => setField("insightsPrompt", e.target.value)}
                                placeholder="e.g. Summarise key KPIs, highlight trends, and flag any risks or anomalies."
                            />
                            <span className="gn-setup-field-hint">Override the auto-generated prompt for the AI Insights tab. Leave blank to let the visual build a default descriptive summary from bound fields.</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>AI Insights cache TTL</label>
                            <select
                                value={String(draft.insightsCacheTtlMinutes)}
                                onChange={e => setNum("insightsCacheTtlMinutes", parseInt(e.target.value, 10))}
                            >
                                <option value="0">Disabled — always re-run</option>
                                <option value="5">5 minutes</option>
                                <option value="15">15 minutes</option>
                                <option value="30">30 minutes  (default)</option>
                                <option value="60">1 hour</option>
                                <option value="120">2 hours</option>
                            </select>
                            <span className="gn-setup-field-hint">How long a generated Insights run is cached in memory + localStorage so page-switches don't re-trigger the 5-stage pipeline. Disable for fast-moving data; extend for stable scopes.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.refreshInsights}
                                    onChange={e => setBool("refreshInsights", e.target.checked)}
                                />
                                <span>↺ Manual refresh trigger</span>
                            </label>
                            <span className="gn-setup-field-hint">Flip this toggle (ON ↔ OFF) after changing any setting to re-run AI Insights immediately. Acts as a manual refresh — any state change re-fires the analysis with the current configuration.</span>
                        </div>

                    </div>
                </details>

                <details className="gn-setup-advanced-section">
                    <summary>B · Knowledge base <span className="gn-setup-advanced-summary-hint">analytics intelligence · chart · stat · reporting standards</span></summary>
                    <div className="gn-setup-advanced-body">

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.kbEnabled}
                                    onChange={e => setBool("kbEnabled", e.target.checked)}
                                />
                                <span>Enable analytics intelligence</span>
                            </label>
                            <span className="gn-setup-field-hint">Master toggle. When ON, the visual injects analytics best-practice rules (chart selection, statistical standards, reporting principles) into every Genie prompt. Turn OFF to send only your Domain Instructions + report context — useful when your guidance already covers these rules or you want to minimise token cost.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.kbChartRules}
                                    disabled={!draft.kbEnabled}
                                    onChange={e => setBool("kbChartRules", e.target.checked)}
                                />
                                <span>Chart selection rules</span>
                            </label>
                            <span className="gn-setup-field-hint">Inject chart-type decision rules — which chart to use for comparison, composition, distribution, correlation, flow. Helps Genie recommend the right visualisation when asked. Requires <em>Enable analytics intelligence</em> ON.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.kbStatRules}
                                    disabled={!draft.kbEnabled}
                                    onChange={e => setBool("kbStatRules", e.target.checked)}
                                />
                                <span>Statistical standards</span>
                            </label>
                            <span className="gn-setup-field-hint">Inject statistical best practices — mean vs median, outlier detection, YoY calculation, percentage-point vs %, moving averages. Reduces common data-communication errors. Requires master toggle ON.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.kbReportingRules}
                                    disabled={!draft.kbEnabled}
                                    onChange={e => setBool("kbReportingRules", e.target.checked)}
                                />
                                <span>Reporting &amp; storytelling standards</span>
                            </label>
                            <span className="gn-setup-field-hint">Inject reporting principles — BLUF (bottom line up front), KPI context requirements, precision rules, annotation standards. Improves AI Insights structure and actionability. Requires master toggle ON.</span>
                        </div>

                    </div>
                </details>

                <details className="gn-setup-advanced-section">
                    <summary>C · Security &amp; access <span className="gn-setup-advanced-summary-hint">auth mode · UC row filters · UC column masks</span></summary>
                    <div className="gn-setup-advanced-body">

                        <div className="gn-setup-field">
                            <label>Authentication model</label>
                            <select
                                value={draft.authMode}
                                onChange={e => setField("authMode", e.target.value)}
                            >
                                <option value="sharedPat">Shared PAT  —  single service identity (default)</option>
                                <option value="oauthObo">OAuth on-behalf-of  —  per-viewer identity (proxy v2)</option>
                            </select>
                            <span className="gn-setup-field-hint"><strong>Shared PAT:</strong> one Databricks identity serves all report viewers — fastest to set up, suitable when all viewers should see the same data. <strong>OAuth OBO:</strong> each request carries the viewer's Power BI identity, Unity Catalog row filters and column masks apply per user. Requires a proxy configured for token exchange (see Report Author Guide).</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.ucRowFiltersEnforced}
                                    onChange={e => setBool("ucRowFiltersEnforced", e.target.checked)}
                                />
                                <span>Unity Catalog row filters active</span>
                            </label>
                            <span className="gn-setup-field-hint">Turn ON when the Unity Catalog tables Genie reads have ROW FILTER functions applied (e.g. keyed on <code>current_user()</code>). Updates the header badge from <em>Scope-only</em> to <em>Row-filtered</em> and adds a per-user data-access hint to every Genie prompt. <strong>This is a declaration, not enforcement</strong> — actual access is governed by Unity Catalog.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.ucColumnMasksEnforced}
                                    onChange={e => setBool("ucColumnMasksEnforced", e.target.checked)}
                                />
                                <span>Unity Catalog column masks active</span>
                            </label>
                            <span className="gn-setup-field-hint">Turn ON when Unity Catalog column masks hide or redact restricted columns for non-privileged users. Updates the header badge and adds a column-governance hint to Genie prompts. Same caveat — this is a declaration, Unity Catalog still does the enforcement.</span>
                        </div>

                    </div>
                </details>

                <details className="gn-setup-advanced-section">
                    <summary>D · Multi-space <span className="gn-setup-advanced-summary-hint">enable · slot count · per-slot label/profile/space-id (up to 9 additional)</span></summary>
                    <div className="gn-setup-advanced-body">

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.multiSpaceEnabled}
                                    onChange={e => setBool("multiSpaceEnabled", e.target.checked)}
                                />
                                <span>Enable multiple spaces</span>
                            </label>
                            <span className="gn-setup-field-hint">When ON, a space selector tab strip appears in the visual header. Each space maintains its own conversation history. Turn OFF to restore single-space mode without losing the slot configuration below.</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>Additional space count</label>
                            <select
                                value={String(draft.multiSpaceCount)}
                                onChange={e => setNum("multiSpaceCount", parseInt(e.target.value, 10))}
                                disabled={!draft.multiSpaceEnabled}
                            >
                                {[1,2,3,4,5,6,7,8,9].map(n => (
                                    <option key={n} value={n}>{n} additional ({n + 1} total)</option>
                                ))}
                            </select>
                            <span className="gn-setup-field-hint">How many additional spaces to reveal below — primary is always present and configured in Steps 1–3. Slots above this count are ignored at runtime even if their fields are populated, so reducing the count doesn't lose data.</span>
                        </div>

                        {draft.multiSpaceEnabled && (() => {
                            // Render only the slots up to multiSpaceCount. Each slot is a
                            // 5-field block (label, profile, spaceId, host, token) — host
                            // and token inherit from the primary when blank, so they're
                            // marked optional in the field hints.
                            const slotIdx = Array.from({ length: Math.min(Math.max(draft.multiSpaceCount, 1), 9) }, (_, i) => i + 2);
                            const slotFieldNames = (n: number) => ({
                                label: `space${n}Label` as keyof SetupDraft,
                                profile: `space${n}AssistantProfile` as keyof SetupDraft,
                                spaceId: `space${n}SpaceId` as keyof SetupDraft,
                                host: `space${n}Host` as keyof SetupDraft,
                                token: `space${n}Token` as keyof SetupDraft,
                            });
                            return (
                                <div className="gn-setup-multispace-slots">
                                    {slotIdx.map(n => {
                                        const fns = slotFieldNames(n);
                                        return (
                                            <fieldset key={n} className="gn-setup-multispace-slot">
                                                <legend>Space {n}</legend>
                                                <div className="gn-setup-field">
                                                    <label>Label</label>
                                                    <input
                                                        type="text"
                                                        value={String(draft[fns.label] ?? "")}
                                                        onChange={e => setField(fns.label, e.target.value)}
                                                        placeholder={n === 2 ? "e.g. Customer" : n === 3 ? "e.g. HSE" : n === 4 ? "e.g. Operations" : `e.g. Space ${n}`}
                                                    />
                                                    <span className="gn-setup-field-hint">Short tab name. Leave blank to disable this slot at runtime.</span>
                                                </div>
                                                <div className="gn-setup-field">
                                                    <label>Proxy profile  <span className="gn-setup-field-optional">(optional)</span></label>
                                                    <input
                                                        type="text"
                                                        value={String(draft[fns.profile] ?? "")}
                                                        onChange={e => setField(fns.profile, e.target.value)}
                                                        placeholder="default"
                                                    />
                                                    <span className="gn-setup-field-hint">Profile name from the proxy's <code>config.json</code>. Leave blank to use the proxy's default profile.</span>
                                                </div>
                                                <div className="gn-setup-field">
                                                    <label>Genie Space ID  <span className="gn-setup-field-optional">(Direct/Gateway only)</span></label>
                                                    <input
                                                        type="text"
                                                        value={String(draft[fns.spaceId] ?? "")}
                                                        onChange={e => setField(fns.spaceId, e.target.value)}
                                                        placeholder="01f1••••••••••••••••••••••••••••"
                                                    />
                                                    <span className="gn-setup-field-hint">Required for Direct and Gateway transports. In Proxy mode the profile resolves this server-side.</span>
                                                </div>
                                                <div className="gn-setup-field">
                                                    <label>Workspace URL  <span className="gn-setup-field-optional">(inherits primary if blank)</span></label>
                                                    <input
                                                        type="text"
                                                        value={String(draft[fns.host] ?? "")}
                                                        onChange={e => setField(fns.host, e.target.value)}
                                                        placeholder="(inherits primary)"
                                                    />
                                                    <span className="gn-setup-field-hint">Override only for cross-workspace setups. Leave blank to share the primary connection's host.</span>
                                                </div>
                                                <div className="gn-setup-field">
                                                    <label>Access token  <span className="gn-setup-field-optional">(Direct mode only · inherits if blank)</span></label>
                                                    <input
                                                        type="password"
                                                        value={String(draft[fns.token] ?? "")}
                                                        onChange={e => setField(fns.token, e.target.value)}
                                                        placeholder="(inherits primary)"
                                                    />
                                                    <span className="gn-setup-field-hint">Direct mode only. Leave blank to share the primary connection's PAT. ⚠ Stored in the .pbix file — prefer Proxy mode for production.</span>
                                                </div>
                                            </fieldset>
                                        );
                                    })}
                                </div>
                            );
                        })()}

                    </div>
                </details>

                <details className="gn-setup-advanced-section">
                    <summary>E · Supervisor <span className="gn-setup-advanced-summary-hint">endpoint · display name · synthesis profile · auto-fusion · synthesis prompt</span></summary>
                    <div className="gn-setup-advanced-body">

                        <div className="gn-setup-field">
                            <label>Supervisor agent endpoint  <span className="gn-setup-field-optional">(supervisor mode only)</span></label>
                            <input
                                type="text"
                                value={draft.supervisorEndpoint}
                                onChange={e => setField("supervisorEndpoint", e.target.value)}
                                placeholder="https://dbc-xxx.cloud.databricks.com/serving-endpoints/dwd-supervisor/invocations"
                            />
                            <span className="gn-setup-field-hint">Databricks Mosaic AI serving endpoint URL that acts as the supervisor orchestrator. The proxy forwards questions here; the supervisor queries the appropriate Genie spaces server-side and returns a unified answer. Used only when Connection Mode is "Supervisor".</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>Supervisor display name</label>
                            <input
                                type="text"
                                value={draft.supervisorAgentName}
                                onChange={e => setField("supervisorAgentName", e.target.value)}
                                placeholder="Supervisor"
                            />
                            <span className="gn-setup-field-hint">Name shown in the visual header and progress text for the supervisor agent. Defaults to "Supervisor" when blank.</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>Synthesis profile / space ID  <span className="gn-setup-field-optional">(local supervisor)</span></label>
                            <input
                                type="text"
                                value={draft.supervisorSynthesisProfile}
                                onChange={e => setField("supervisorSynthesisProfile", e.target.value)}
                                placeholder="space1"
                            />
                            <span className="gn-setup-field-hint">For the proxy-side local supervisor (multi-space cross-source fusion). The proxy profile or Genie space ID that performs the synthesis call. Defaults to the primary space ("space1"). Using a more capable model here can improve fusion quality.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.supervisorAutoFusion}
                                    onChange={e => setBool("supervisorAutoFusion", e.target.checked)}
                                />
                                <span>Auto-fuse synchronised answers</span>
                            </label>
                            <span className="gn-setup-field-hint">When ON, the visual automatically triggers the "⚡ Fuse answers" step after all spaces in a sync-broadcast have responded. When OFF, the user clicks Fuse manually. Only applies when sync mode is on and 2+ spaces have answered.</span>
                        </div>

                        <div className="gn-setup-field">
                            <label>Synthesis / fusion system prompt  <span className="gn-setup-field-optional">(optional override)</span></label>
                            <textarea
                                rows={5}
                                value={draft.supervisorSynthesisPrompt}
                                onChange={e => setField("supervisorSynthesisPrompt", e.target.value)}
                                placeholder={"Synthesise these answers into a single complete response. Lead with the unified conclusion, highlight agreements, flag discrepancies, and preserve all numbers."}
                            />
                            <span className="gn-setup-field-hint">Instructions guiding the supervisor when synthesising multiple space answers. Controls tone, structure, and detail of the fused response. Leave blank to use the visual's bundled default prompt (which already covers cross-source reconciliation rules).</span>
                        </div>

                    </div>
                </details>

                {/* Section F (Header & display) intentionally not exposed here. The
                    Power BI format pane "Header & Layout" group already provides edit
                    UIs for headerTitle, headerSubtitle, uiScale, compactMode, and
                    showSetupAccess. Per the agreed direction (CLAUDE.md tripwire),
                    presentation belongs in the format pane; the Setup tab focuses on
                    operational config. The fields stay in SetupDraft so a draft Apply
                    doesn't inadvertently null them out. */}

                <details className="gn-setup-advanced-section">
                    <summary>F · Developer surface <span className="gn-setup-advanced-summary-hint">developer mode · SQL · trace · guided filters · report actions</span></summary>
                    <div className="gn-setup-advanced-body">

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.devMode}
                                    onChange={e => setBool("devMode", e.target.checked)}
                                />
                                <span>Developer mode</span>
                            </label>
                            <span className="gn-setup-field-hint">Shows the on-canvas diagnostics panel (setup guidance, context payload preview, routing info, orchestration trace). Essential while building or debugging. <strong>Turn OFF before publishing to end users.</strong></span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.showSql}
                                    onChange={e => setBool("showSql", e.target.checked)}
                                />
                                <span>Show generated SQL</span>
                            </label>
                            <span className="gn-setup-field-hint">Displays the SQL query Genie generated for each answer beneath the response. Useful for analysts and developers verifying query accuracy. Has no effect for Azure OpenAI or AWS Bedrock connection modes (no SQL is generated).</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.showTrace}
                                    onChange={e => setBool("showTrace", e.target.checked)}
                                />
                                <span>Show routing trace</span>
                            </label>
                            <span className="gn-setup-field-hint">Surfaces proxy routing and orchestration trace details alongside each response. Only meaningful in Proxy mode — ignored in Direct mode.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.showGuidedFilters}
                                    onChange={e => setBool("showGuidedFilters", e.target.checked)}
                                />
                                <span>Show guided filter bar</span>
                            </label>
                            <span className="gn-setup-field-hint">Displays a filter selector bar below the chat area letting authors scope questions by dimension (region, time, segment). Intended for authoring + testing — consider hiding for end users.</span>
                        </div>

                        <div className="gn-setup-field gn-setup-field--toggle">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={draft.allowReportActions}
                                    onChange={e => setBool("allowReportActions", e.target.checked)}
                                />
                                <span>Allow visual to apply report filters</span>
                            </label>
                            <span className="gn-setup-field-hint">When ON, guided filter selections inside the visual can push filters to the surrounding Power BI report page. When OFF, filters affect only the Genie question context — the report page stays unchanged.</span>
                        </div>

                    </div>
                </details>

                <div className="gn-setup-advanced-footnote">
                    <strong>Header &amp; display settings</strong> (visual title / subtitle / UI scale / compact mode / Show Setup access toggle) live in the Power BI <strong>Format pane → Header &amp; Layout</strong> group. They're presentation, not operational, so the Setup tab keeps focused on AI behaviour and infrastructure.
                </div>
            </section>

            <div className="gn-setup-actions">
                <button className="gn-btn" onClick={props.onCancel}>Cancel</button>
                <button
                    className="gn-btn gn-btn--primary"
                    onClick={props.onApply}
                    disabled={!pairSupport.ok}
                    title={pairSupport.ok ? undefined : pairSupport.reason}
                >
                    Apply Changes
                </button>
            </div>
        </div>
    );
}

function WelcomeSection(props: {
    home: AssistantHomePayload;
    roleMode: UserMode;
    isConfigured: boolean;
    busy: boolean;
    area: GuidedArea;
    setArea: (area: GuidedArea) => void;
    latestActions: AssistantAction[];
    onRunArea: () => void;
    onAction: (action: AssistantAction) => void;
}) {
    return (
        <div className="gn-welcome">
            {/* IDEA-004: hero logo + product name + role subtitle removed —
                they duplicated the header content. The data-first snapshot
                is now the primary landing element. The role subtitle moves
                to a small caption only when no snapshot data is available
                (so the cold-start state still has at least one line of
                context). */}
            {props.home.snapshot.length > 0 ? (
                <div className="gn-welcome-snapshot">
                    {props.home.snapshot.slice(0, 4).map(card => (
                        <div key={`${card.label}-${card.value}`} className="gn-snapshot-pill">
                            <span className="gn-snapshot-label">{card.label}</span>
                            <span className="gn-snapshot-value">{card.value}</span>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="gn-welcome-caption">{getRoleSubtitle(props.roleMode)}</p>
            )}

            <div className="gn-welcome-section">
                <span className="gn-welcome-section-label">Quick start</span>
                <div className="gn-suggestion-pills" style={{ justifyContent: "center" }}>
                    {(["performance", "issue", "risk", "opportunity"] as GuidedArea[]).map(item => (
                        <button
                            key={item}
                            className={`gn-pill${props.area === item ? " gn-pill--active" : ""}`}
                            onClick={() => props.setArea(item)}
                        >
                            {titleCase(item)}
                        </button>
                    ))}
                </div>
                <div className="gn-suggestion-pills" style={{ justifyContent: "center" }}>
                    <button
                        className="gn-pill gn-pill--active"
                        disabled={!props.isConfigured || props.busy}
                        onClick={props.onRunArea}
                    >
                        Run {titleCase(props.area)} View
                    </button>
                </div>
            </div>

            <div className="gn-welcome-section">
                <span className="gn-welcome-section-label">Try asking</span>
                <div className="gn-suggestion-pills" style={{ justifyContent: "center" }}>
                    {props.latestActions.slice(0, 3).map(action => (
                        <button
                            key={action.id}
                            className="gn-pill"
                            disabled={!props.isConfigured || props.busy}
                            onClick={() => props.onAction(action)}
                        >
                            {action.label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

function MessageCard(props: {
    canShowSql: boolean;
    canShowTrace: boolean;
    message: ChatMessageViewModel;
    settings: GenieVisualSettings;
    onFeedback: (message: ChatMessageViewModel, rating: "up" | "down", comment?: string) => void;
    setMessages: React.Dispatch<React.SetStateAction<ChatMessageViewModel[]>>;
    submit: (input: string, intent: AssistantIntent) => void;
    /** Wall-clock tick from App so the embedded ProgressIndicator timer
     * can update without each MessageCard owning its own interval. */
    nowTick: number;
}) {
    const availableViews = getAvailableMessageViews(props.message, props.canShowSql, props.canShowTrace);
    const activeView = props.message.viewMode && availableViews.includes(props.message.viewMode)
        ? props.message.viewMode
        : availableViews[0];
    const [feedbackDraft, setFeedbackDraft] = useState(props.message.feedbackComment || props.message.feedbackReason || "");

    if (props.message.role === "user") {
        return (
            <div className="gn-msg gn-msg--user">
                <div className="gn-bubble">{props.message.content}</div>
            </div>
        );
    }

    if (props.message.role === "system") {
        return (
            <div className="gn-msg gn-msg--system">
                <div className="gn-bubble">{props.message.content || "Request failed."}</div>
            </div>
        );
    }

    return (
        <div className="gn-msg gn-msg--assistant">
            <div className="gn-bubble">
                <div className="gn-msg-header">
                    <span className="gn-msg-avatar">G</span>
                    <span className="gn-msg-sender">Genie</span>
                    <span className="gn-msg-time">just now</span>
                    <span className="gn-ai-badge">AI-generated</span>
                    {props.message.route?.routeLabel && (
                        <span className="gn-route-label">{props.message.route.routeLabel}</span>
                    )}
                </div>

                {renderMessageBody(props.message, activeView, availableViews, props.settings, viewId =>
                    props.setMessages(previous => previous.map(message =>
                        message.id === props.message.id ? { ...message, viewMode: viewId } : message
                    )),
                    props.nowTick
                )}

                {props.message.suggestedActions?.length ? (
                    <div className="gn-actions">
                        {props.message.suggestedActions.slice(0, 4).map(action => (
                            <button
                                key={action.id}
                                className="gn-action-pill"
                                onClick={() => props.submit(action.prompt ?? action.label, action.intent ?? "summary")}
                            >
                                {action.label}<span className="gn-action-arrow">&nbsp;→</span>
                            </button>
                        ))}
                    </div>
                ) : null}

                {props.message.status === "COMPLETED" && (
                    <div className="gn-feedback">
                        <span className="gn-feedback-label">Helpful?</span>
                        <button
                            className={`gn-feedback-btn${props.message.feedback === "up" ? " gn-feedback-btn--active" : ""}`}
                            onClick={() => props.onFeedback(props.message, "up", feedbackDraft)}
                        >
                            👍
                        </button>
                        <button
                            className={`gn-feedback-btn${props.message.feedback === "down" ? " gn-feedback-btn--active" : ""}`}
                            onClick={() => props.onFeedback(props.message, "down", feedbackDraft)}
                        >
                            👎
                        </button>
                        <button className="gn-copy-btn" onClick={() => {
                            const v = activeView;
                            if (v === "sql" && props.message.sqlQuery) copyText(props.message.sqlQuery);
                            else if (v === "table" && props.message.queryResult) copyText(formatTableAsCsv(props.message.queryResult.columns, props.message.queryResult.rows));
                            else copyText(props.message.content ?? "");
                        }}>
                            ⎘ Copy answer
                        </button>
                        {props.message.feedback && (
                            <div className="gn-feedback-comment">
                                <input
                                    type="text"
                                    value={feedbackDraft}
                                    onChange={event => setFeedbackDraft(event.target.value)}
                                    placeholder={props.message.feedback === "down" ? "Optional: what went wrong?" : "Optional: add a comment"}
                                    aria-label={props.message.feedback === "down" ? "Optional dislike reason" : "Optional like comment"}
                                />
                                <button
                                    type="button"
                                    className="gn-pill gn-pill--compact"
                                    onClick={() => props.onFeedback(props.message, props.message.feedback!, feedbackDraft)}
                                >
                                    Save
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* Supervisor breadcrumbs — show which spaces were consulted */}
                {props.message.route?.spaceResults && props.message.route.spaceResults.length > 0 && (
                    <div className="gn-breadcrumbs">
                        {/* Partial-answer banner. Iterative-load smoke showed
                            helpers occasionally drop out (Genie 5 req/min cap)
                            and the synthesis happily produces an answer from
                            N-1 sources without the user noticing. Surface it. */}
                        {(() => {
                            const sr = props.message.route?.spaceResults ?? [];
                            const failed = sr.filter(s => !s.ok);
                            if (failed.length === 0) return null;
                            return (
                                <div className="gn-breadcrumbs-partial" role="status">
                                    ⚠ This answer is based on {sr.length - failed.length} of {sr.length} sources — {failed.map(f => f.profileName).join(", ")} {failed.length === 1 ? "was" : "were"} unavailable. Retry for a full cross-source answer.
                                </div>
                            );
                        })()}
                        <span className="gn-breadcrumbs-label">Sources consulted:</span>
                        <div className="gn-breadcrumbs-chips">
                            {props.message.route.spaceResults.map(sr => (
                                <span
                                    key={sr.profileName}
                                    className={`gn-breadcrumb-chip gn-breadcrumb-chip--${sr.ok ? "ok" : "err"}`}
                                    title={sr.ok ? `${sr.profileName} responded (${sr.status})` : `${sr.profileName} unavailable (${sr.status})`}
                                >
                                    {sr.ok ? "✓" : "✕"} {sr.profileName}
                                </span>
                            ))}
                        </div>
                        {/* Fallback banner: synthesis model was unavailable */}
                        {(props.message.content ?? "").startsWith("Supervisor synthesis model was unavailable") && (
                            <div className="gn-breadcrumbs-fallback">
                                ⚠ Synthesis model unavailable — showing raw space results below.
                            </div>
                        )}
                    </div>
                )}

                {/* Standard single-space route metadata */}
                {!props.message.route?.spaceResults && (props.message.route?.assistantProfile || props.message.route?.routedSpaceId) && (
                    <div className="gn-route-meta">
                        {props.message.route?.assistantProfile && <span>Profile: {props.message.route.assistantProfile}</span>}
                        {props.message.route?.routedSpaceId && <span>Space: {props.message.route.routedSpaceId}</span>}
                    </div>
                )}
            </div>
        </div>
    );
}

function renderMessageBody(
    message: ChatMessageViewModel,
    view: OutputMode,
    availableViews: OutputMode[],
    settings: GenieVisualSettings,
    onViewChange: (view: OutputMode) => void,
    nowTick: number
) {
    if (message.status === "RUNNING") {
        // Unified ProgressIndicator (IDEA-020 Phase 3 + 5). The chat poll
        // path already runs every status through formatGenieStatus →
        // friendly text, so we infer an icon for each entry from the label
        // rather than carrying the raw enum through. The active step is
        // the last one; everything before it is rendered as ✓ done.
        // Helper chips (Phase 5) populate when the supervisor stream is
        // active — empty for single-space chat.
        const steps = message.statusSteps ?? [];
        const current = message.currentStatus ?? "Starting…";
        const indicatorSteps: ProgressStep[] = steps.length > 0
            ? steps.map((label, i) => ({
                id: `chat-step-${i}`,
                label,
                icon: inferIconFromLabel(label),
                state: i === steps.length - 1 ? "active" : "done"
            }))
            : [{ id: "chat-step-0", label: current, icon: inferIconFromLabel(current), state: "active" }];
        const elapsedMs = message.startedAt ? Math.max(0, nowTick - message.startedAt) : 0;
        return (
            <div className="gn-msg-body">
                <ProgressIndicator
                    className="gn-chat-progress"
                    steps={indicatorSteps}
                    elapsedMs={elapsedMs}
                    isComplete={false}
                    activeOverride={current}
                    helperChips={message.helperChips}
                />
            </div>
        );
    }

    const hasData = Boolean(message.queryResult?.rows?.length);

    const toggles = availableViews.length > 1 ? (
        <div className="gn-chart-toggles" style={{ marginBottom: 8 }}>
            {availableViews.map(v => (
                <button
                    key={v}
                    className={`gn-toggle${view === v ? " gn-toggle--active" : ""}`}
                    onClick={() => onViewChange(v)}
                >
                    {titleCase(v)}
                </button>
            ))}
        </div>
    ) : null;

    if ((view === "chart" || view === "table") && message.queryResult) {
        return (
            <div className="gn-chart-wrap">
                {toggles}
                {view === "chart"
                    ? <GenieChart columns={message.queryResult.columns} rows={message.queryResult.rows} preferredChart={message.forcedChartType} />
                    : <GenieTable columns={message.queryResult.columns} rows={message.queryResult.rows} />
                }
                <div className="gn-chart-meta">
                    <span>{message.queryResult.rows.length} row{message.queryResult.rows.length !== 1 ? "s" : ""} returned</span>
                    <div className="gn-export-btns">
                        <button className="gn-export-btn" onClick={() => copyText(formatTableAsCsv(message.queryResult!.columns, message.queryResult!.rows))}>Export data</button>
                    </div>
                </div>
            </div>
        );
    }

    if (view === "sql" && message.sqlQuery) {
        return (
            <>
                {toggles}
                <pre className="gn-code" dangerouslySetInnerHTML={{ __html: highlightSql(message.sqlQuery) }} />
            </>
        );
    }

    if (view === "trace" && message.trace?.length) {
        return (
            <>
                {toggles}
                <pre className="gn-code">{message.trace.join("\n")}</pre>
            </>
        );
    }

    return (
        <>
            {toggles}
            <div className="gn-msg-body">{renderNarrative(message.content || "No response returned.")}</div>
        </>
    );
}

function GenieTable(props: { columns: string[]; rows: any[][] }) {
    const rows = props.rows.slice(0, 25);
    const numericColumns = detectNumericColumns(props.columns, props.rows);
    return (
        <div className="gn-table-wrap">
            <div className="gn-table-container">
                <table className="gn-table">
                    <thead>
                        <tr>
                            {props.columns.map((column, ci) => (
                                <th key={column} className={numericColumns.has(ci) ? "gn-cell-numeric" : ""}>{column}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, rowIndex) => (
                            <tr key={`row-${rowIndex}`}>
                                {props.columns.map((column, columnIndex) => (
                                    <td key={`${column}-${rowIndex}`} className={numericColumns.has(columnIndex) ? "gn-cell-numeric" : ""}>
                                        {formatCell(row[columnIndex])}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {props.rows.length > rows.length && (
                <div className="gn-table-footer">Showing {rows.length} of {props.rows.length} rows.</div>
            )}
        </div>
    );
}

function GenieChart(props: { columns: string[]; rows: any[][]; preferredChart?: ChartKind }) {
    const dataShape = useMemo(() => analyzeDataShape(props.columns, props.rows), [props.columns, props.rows]);
    const recommended = dataShape.recommended;
    // If the question carried an explicit chart-type cue ("show me a bar
    // chart of …") the parent passes preferredChart, which beats the
    // auto-recommendation. Otherwise we use the recommendation.
    const initial: ChartKind = props.preferredChart ?? recommended;
    const [chartType, setChartType] = useState<ChartKind>(initial);

    // Reset chart type when recommendation OR the preferred override
    // changes (new query, or a different question with a different
    // explicit chart ask).
    useEffect(() => { setChartType(initial); }, [initial]);

    if (!dataShape.series.length && !dataShape.clustered.length) {
        return <div className="gn-msg-body">This result does not contain a chartable series. Switch to table or narrative view.</div>;
    }

    const series = dataShape.series;
    const clustered = dataShape.clustered;
    const chartRange = getChartRange(series.length ? series : clustered.flatMap(c => c.values.map(v => ({ label: v.name, value: v.value }))));

    return (
        <div className="gn-chart-container">
            <div className="gn-chart-type-bar">
                <select
                    className="gn-chart-type-select"
                    value={chartType}
                    onChange={e => setChartType(e.target.value as ChartKind)}
                >
                    {CHART_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value} disabled={!opt.supported}>
                            {opt.label}{opt.value === recommended ? " ★" : ""}{!opt.supported ? " (coming soon)" : ""}
                        </option>
                    ))}
                </select>
            </div>
            {renderChartBody(chartType, series, clustered, chartRange, dataShape)}
        </div>
    );
}

function renderChartBody(
    chartType: ChartKind,
    series: ChartSeriesPoint[],
    clustered: ClusteredSeriesPoint[],
    chartRange: ChartRange,
    dataShape: DataShape
): React.ReactNode {
    const CAP = 12;
    const visibleSeries = series.slice(0, CAP);
    const capWarning = series.length > CAP
        ? <div className="gn-chart-cap-warning">Showing first {CAP} of {series.length} data points</div>
        : null;

    if (chartType === "clustered-bar" && clustered.length > 0) {
        return <ClusteredBarChart clustered={clustered} />;
    }

    if (chartType === "donut" && visibleSeries.length > 0) {
        return <>{capWarning}<DonutChart series={visibleSeries} /></>;
    }

    if (chartType === "area" && visibleSeries.length > 0) {
        return <>{capWarning}<LineAreaChart series={visibleSeries} chartRange={chartRange} filled={true} /></>;
    }

    if (chartType === "line" && visibleSeries.length > 0) {
        return <>{capWarning}<LineAreaChart series={visibleSeries} chartRange={chartRange} filled={false} /></>;
    }

    // Default: bar
    return (
        <>
            {capWarning}
            <div className="gn-chart-bars">
                {visibleSeries.map(point => (
                    <div key={point.label} className="gn-bar-row">
                        <div className="gn-bar-label">{point.label}</div>
                        <div className="gn-bar-track">
                            <div className="gn-bar-axis" style={{ left: `${chartRange.zeroRatio * 100}%` }} />
                            <div className="gn-bar-fill" style={buildBarStyle(point.value, chartRange)}>
                                <span className="gn-bar-fill-label">{formatNumber(point.value)}</span>
                            </div>
                        </div>
                        <div className="gn-bar-value">{formatNumber(point.value)}</div>
                    </div>
                ))}
            </div>
        </>
    );
}

const CLUSTERED_COLORS = ["#4793f8", "#f97316", "#22c55e", "#ef4444", "#a855f7", "#eab308"];

function ClusteredBarChart(props: { clustered: ClusteredSeriesPoint[] }) {
    const allValues = props.clustered.flatMap(c => c.values.map(v => v.value));
    const maxVal = Math.max(...allValues, 0);
    const seriesNames = props.clustered[0]?.values.map(v => v.name) ?? [];

    return (
        <div className="gn-clustered-chart">
            <div className="gn-clustered-legend">
                {seriesNames.map((name, i) => (
                    <span key={name} className="gn-legend-item">
                        <span className="gn-legend-swatch" style={{ background: CLUSTERED_COLORS[i % CLUSTERED_COLORS.length] }} />
                        {name}
                    </span>
                ))}
            </div>
            <div className="gn-chart-bars">
                {props.clustered.map(group => (
                    <div key={group.label} className="gn-clustered-group">
                        <div className="gn-bar-label">{group.label}</div>
                        <div className="gn-clustered-bars">
                            {group.values.map((v, i) => {
                                const pct = maxVal > 0 ? (v.value / maxVal) * 100 : 0;
                                const isNarrow = pct < 15;
                                return (
                                    <div key={v.name} className="gn-clustered-bar-row" title={`${v.name}: ${formatNumber(v.value)}`}>
                                        <span className="gn-clustered-series-name">{v.name}</span>
                                        <div className="gn-clustered-track">
                                            <div
                                                className="gn-clustered-fill"
                                                style={{ width: `${pct}%`, background: CLUSTERED_COLORS[i % CLUSTERED_COLORS.length] }}
                                            >
                                                {!isNarrow && <span className="gn-bar-fill-label">{formatNumber(v.value)}</span>}
                                            </div>
                                        </div>
                                        {isNarrow && <span className="gn-bar-value">{formatNumber(v.value)}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function DonutChart(props: { series: ChartSeriesPoint[] }) {
    const total = props.series.reduce((sum, p) => sum + Math.abs(p.value), 0);
    const RADIUS = 60;
    const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
    let offset = 0;

    return (
        <div className="gn-donut-wrap">
            <svg viewBox="0 0 180 180" width="180" height="180" aria-hidden="true">
                {props.series.map((point, i) => {
                    const pct = total > 0 ? Math.abs(point.value) / total : 0;
                    const dash = pct * CIRCUMFERENCE;
                    const gap = CIRCUMFERENCE - dash;
                    const currentOffset = offset;
                    offset += dash;
                    return (
                        <circle
                            key={point.label}
                            cx="90" cy="90" r={RADIUS}
                            fill="none"
                            stroke={CLUSTERED_COLORS[i % CLUSTERED_COLORS.length]}
                            strokeWidth="24"
                            strokeDasharray={`${dash} ${gap}`}
                            strokeDashoffset={-currentOffset}
                            transform="rotate(-90 90 90)"
                        />
                    );
                })}
                <text x="90" y="90" textAnchor="middle" dominantBaseline="middle" className="gn-donut-total">
                    {formatNumber(total)}
                </text>
            </svg>
            <div className="gn-donut-legend">
                {props.series.map((point, i) => (
                    <span key={point.label} className="gn-legend-item">
                        <span className="gn-legend-swatch" style={{ background: CLUSTERED_COLORS[i % CLUSTERED_COLORS.length] }} />
                        {point.label}: {formatNumber(point.value)}
                    </span>
                ))}
            </div>
        </div>
    );
}

function LineAreaChart(props: { series: ChartSeriesPoint[]; chartRange: ChartRange; filled: boolean }) {
    const { series, chartRange, filled } = props;
    const count = series.length;
    const LEFT = 60, TOP = 20, BOTTOM = 160, LABEL_ZONE = 50;
    // Scale width to fit points — min 420, grows with data count
    const WIDTH = Math.max(420, LEFT + count * 28 + 20);
    const RIGHT = WIDTH - 20;
    const HEIGHT = BOTTOM + LABEL_ZONE;
    const xStep = (RIGHT - LEFT) / Math.max(count - 1, 1);

    const [hover, setHover] = React.useState<{ x: number; y: number; text: string } | null>(null);

    const linePoints = series.map((p, i) => {
        const x = LEFT + (i * xStep);
        const y = chartRange.range === 0 ? 90 : BOTTOM - (((p.value - chartRange.minValue) / chartRange.range) * (BOTTOM - TOP));
        return `${x},${y}`;
    }).join(" ");

    const yTicks = getYAxisTicks(chartRange);
    const zeroY = chartRange.range === 0 ? BOTTOM : BOTTOM - (((0 - chartRange.minValue) / chartRange.range) * (BOTTOM - TOP));

    const areaPoints = filled
        ? `${linePoints} ${LEFT + ((count - 1) * xStep)},${zeroY} ${LEFT},${zeroY}`
        : "";

    // Thin x-axis labels when too dense — show every Nth label
    const labelStep = count <= 12 ? 1 : count <= 24 ? 2 : Math.ceil(count / 12);

    // Build tooltip string from tooltipParts
    const tooltipText = (point: ChartSeriesPoint): string => {
        if (point.tooltipParts?.length) {
            return point.tooltipParts.map(p => `${p.col}: ${p.val}`).join("\n");
        }
        return `${point.label}: ${formatNumber(point.value)}`;
    };

    return (
        <><svg className="gn-line-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img">
            {yTicks.map((tick, i) => {
                const y = chartRange.range === 0 ? 90 : BOTTOM - (((tick - chartRange.minValue) / chartRange.range) * (BOTTOM - TOP));
                return (
                    <g key={`yt-${i}`}>
                        <line x1={LEFT} x2={RIGHT} y1={y} y2={y} className="gn-line-chart-axis" />
                        <text x={LEFT - 6} y={y + 4} className="gn-axis-label" textAnchor="end">{formatNumber(tick)}</text>
                    </g>
                );
            })}
            {series.map((point, i) => {
                if (i % labelStep !== 0) return null;
                const x = LEFT + (i * xStep);
                const lbl = point.label;
                const display = lbl.length > 14 ? lbl.slice(0, 12) + "\u2026" : lbl;
                return (
                    <text key={`xl-${i}`} x={x} y={BOTTOM + 12} className="gn-axis-label" textAnchor="end"
                        transform={`rotate(-35 ${x} ${BOTTOM + 12})`}>
                        {display}
                    </text>
                );
            })}
            {filled && <polygon fill="currentColor" opacity="0.15" points={areaPoints} />}
            <polyline fill="none" stroke="currentColor" strokeWidth="2.5" points={linePoints} />
            {series.map((point, i) => {
                const x = LEFT + (i * xStep);
                const y = chartRange.range === 0 ? 90 : BOTTOM - (((point.value - chartRange.minValue) / chartRange.range) * (BOTTOM - TOP));
                return (
                    <circle key={`dot-${i}`} cx={x} cy={y} r="5" className="gn-chart-dot"
                        onMouseEnter={(e) => {
                            const svg = (e.target as SVGElement).closest('svg');
                            const rect = svg?.getBoundingClientRect();
                            if (rect) {
                                const scaleX = rect.width / WIDTH;
                                const scaleY = rect.height / HEIGHT;
                                setHover({ x: x * scaleX + rect.left, y: y * scaleY + rect.top, text: tooltipText(point) });
                            }
                        }}
                        onMouseLeave={() => setHover(null)}
                    />
                );
            })}
        </svg>
        {hover && (
            <div className="gn-chart-tooltip" style={{ left: hover.x, top: hover.y }}>
                {hover.text.split("\n").map((line, i) => <div key={i}>{line}</div>)}
            </div>
        )}
    </> );
}

function renderNarrative(text: string): React.ReactNode {
    const lines = text.split("\n");
    const elements: React.ReactNode[] = [];
    let listItems: React.ReactNode[] = [];
    let i = 0;

    const flushList = () => {
        if (listItems.length > 0) {
            elements.push(<ul key={`ul-${elements.length}`} className="gn-narrative-list">{listItems}</ul>);
            listItems = [];
        }
    };

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) { flushList(); i++; continue; }

        // ## / ### headings
        if (/^###\s+/.test(trimmed)) {
            flushList();
            elements.push(<h3 key={`h3-${i}`} className="gn-narrative-h3">{inlineFormat(trimmed.replace(/^###\s+/, ""))}</h3>);
            i++; continue;
        }
        if (/^##\s+/.test(trimmed)) {
            flushList();
            elements.push(<h2 key={`h2-${i}`} className="gn-narrative-h2">{inlineFormat(trimmed.replace(/^##\s+/, ""))}</h2>);
            i++; continue;
        }

        // Pipe table: current line is a header row, next is a separator
        if (/^\|.+\|$/.test(trimmed) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
            flushList();
            const headerCells = trimmed.split("|").slice(1, -1).map(c => c.trim());
            i += 2; // skip header + separator
            const tableRows: React.ReactNode[] = [];
            while (i < lines.length && /^\|.+\|$/.test(lines[i].trim())) {
                const cells = lines[i].trim().split("|").slice(1, -1).map(c => c.trim());
                tableRows.push(
                    <tr key={`tr-${i}`}>
                        {cells.map((c, ci) => <td key={ci} className="gn-narrative-td">{inlineFormat(c)}</td>)}
                    </tr>
                );
                i++;
            }
            elements.push(
                <div key={`tbl-${elements.length}`} className="gn-narrative-table-wrap">
                    <table className="gn-narrative-table">
                        <thead><tr>{headerCells.map((h, hi) => <th key={hi} className="gn-narrative-th">{inlineFormat(h)}</th>)}</tr></thead>
                        <tbody>{tableRows}</tbody>
                    </table>
                </div>
            );
            continue;
        }

        // Bullet list item
        if (/^[-*•]\s+/.test(trimmed)) {
            listItems.push(<li key={`li-${i}`}>{inlineFormat(trimmed.replace(/^[-*•]\s+/, ""))}</li>);
            i++; continue;
        }

        flushList();
        elements.push(<p key={`p-${i}`} className="gn-narrative-p">{inlineFormat(trimmed)}</p>);
        i++;
    }

    flushList();
    return <>{elements}</>;
}

function TrendPyramid(props: { direction: "up" | "down" }) {
    const isUp = props.direction === "up";
    return (
        <svg className="gn-trend-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
            <path d={isUp ? "M6 1 L11 11 L1 11 Z" : "M6 11 L1 1 L11 1 Z"} />
        </svg>
    );
}

function inlineFormat(text: string): React.ReactNode {
    // Process trend indicators (bold-safe), standalone signed %, and bold (**text**)
    // Trend patterns come FIRST so **number** trend-word matches before generic bold.
    const TREND = "increased|increases|increase|decreased|decreases|decrease|growth|declined|declines|decline|dropped|drops|drop|rises|risen|rise|rose|up|down|higher|lower|gained|gains|gain|loss|grew|fallen|fell|reduced|improved|stagnation|rebounded|rebound";
    const POS_RE = /^(increased?|increases?|growth|rises?|risen|rose|up|higher|gained?|gains?|grew|improved|rebounded?)$/i;
    const inlineRegex = new RegExp(
        // G1,G2: [**]number[**] trend-word
        `\\*{0,2}([+-]?\\d[\\d,.]*%?)\\*{0,2}\\s+(${TREND})\\b` +
        // G3,G4: trend-word of/by [**]number[**]
        `|(${TREND})\\s+(?:of|by)\\s+\\*{0,2}([+-]?\\d[\\d,.]*%?)\\*{0,2}` +
        // G5: standalone signed percentage (possibly bold)
        `|\\*{0,2}([+-]\\d[\\d,.]*%)\\*{0,2}` +
        // G6: generic bold (fallback)
        `|\\*\\*(.+?)\\*\\*`,
        "gi"
    );
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = inlineRegex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }

        if (match[2] !== undefined) {
            // number + trend word (e.g. **-5.35%** drop)
            const dir = POS_RE.test(match[2]) ? "up" : "down";
            const cls = `gn-trend-pill gn-trend-${dir}`;
            parts.push(<span key={match.index} className={cls}><TrendPyramid direction={dir} />{match[1]} {match[2]}</span>);
        } else if (match[4] !== undefined) {
            // trend word of/by number (e.g. increased by **7,916.78**)
            const dir = POS_RE.test(match[3]) ? "up" : "down";
            const cls = `gn-trend-pill gn-trend-${dir}`;
            const display = match[0].replace(/\*\*/g, "");
            parts.push(<span key={match.index} className={cls}><TrendPyramid direction={dir} />{display}</span>);
        } else if (match[5] !== undefined) {
            // standalone signed percentage (+33.42% or -0.22%)
            const dir = match[5].startsWith("+") ? "up" : "down";
            const cls = `gn-trend-pill gn-trend-${dir}`;
            parts.push(<span key={match.index} className={cls}><TrendPyramid direction={dir} />{match[5]}</span>);
        } else if (match[6] !== undefined) {
            // generic bold
            parts.push(<strong key={match.index}>{match[6]}</strong>);
        }

        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
        parts.push(text.slice(lastIndex));
    }

    return parts.length > 0 ? <>{parts}</> : text;
}

/**
 * Renders the AI Insights narrative as a sequence of independent cards,
 * one per `## Heading` section. Each card fades in with a staggered delay
 * so the user perceives progressive loading even though all sections come
 * from a single Genie call. Pipe tables (`| a | b |`) are rendered as
 * proper HTML tables rather than raw pipe characters.
 *
 * Kept deliberately in this file (not visualHelpers) because it couples
 * to renderNarrative / inlineFormat which live here.
 */
function renderInsightsSections(content: string): React.ReactNode {
    const text = content.trim();
    if (!text) return <div className="gn-msg-body">{renderNarrative("No response returned.")}</div>;

    // Split on `## ` headings. If the response has no headings at all, fall
    // back to a single untitled card so the output still looks sectioned.
    const parts = text.split(/^##\s+/m);
    const sections: { title: string; body: string }[] = [];
    const preamble = parts.shift();
    if (preamble && preamble.trim()) {
        const preText = preamble.trim();
        // Genie sometimes responds to stage-1 with a clarifying question
        // instead of the requested headline. Drop pure clarifying questions
        // (text that ends with "?" and contains no newlines) so they don't
        // appear as a bare floating paragraph above the section cards.
        const isClarifying = preText.endsWith("?") && !preText.includes("\n");
        if (!isClarifying) {
            // Treat substantial preamble as a HEADLINE card so it gets the
            // same visual treatment as a proper ## section.
            sections.push({ title: "HEADLINE", body: preText });
        }
    }
    for (const chunk of parts) {
        const nl = chunk.indexOf("\n");
        const title = (nl === -1 ? chunk : chunk.slice(0, nl)).trim();
        const body = nl === -1 ? "" : chunk.slice(nl + 1).trim();
        sections.push({ title, body });
    }

    return (
        <div className="gn-insights-sections">
            {sections.map((s, i) => (
                <section
                    key={`sec-${i}`}
                    className="gn-insights-section"
                    style={{ animationDelay: `${i * 140}ms` }}
                >
                    {s.title && <h3 className="gn-insights-section-title">{s.title}</h3>}
                    <div className="gn-insights-section-body">{renderSectionBody(s.body)}</div>
                </section>
            ))}
        </div>
    );
}

/**
 * Section body renderer. Detects pipe tables (2+ consecutive rows starting
 * and ending with `|`, with a `|---|---|` separator on line 2) and renders
 * them as proper tables. Everything else falls back to renderNarrative.
 */
function renderSectionBody(body: string): React.ReactNode {
    if (!body) return null;
    const lines = body.split("\n");
    const blocks: React.ReactNode[] = [];
    let buffer: string[] = [];
    let i = 0;

    const flushParagraph = () => {
        if (buffer.length > 0) {
            blocks.push(
                <div key={`p-${blocks.length}`} className="gn-msg-body">
                    {renderNarrative(buffer.join("\n"))}
                </div>
            );
            buffer = [];
        }
    };

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();
        const isTableStart =
            /^\|.*\|$/.test(trimmed) &&
            i + 1 < lines.length &&
            /^\|[\s:|-]+\|$/.test(lines[i + 1].trim());

        if (isTableStart) {
            flushParagraph();
            const header = trimmed.slice(1, -1).split("|").map(c => c.trim());
            i += 2; // skip header + separator
            const rows: string[][] = [];
            while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
                rows.push(lines[i].trim().slice(1, -1).split("|").map(c => c.trim()));
                i += 1;
            }
            // Identify the Status column (if any) so we can render status chips
            // instead of raw emoji / keyword cells. Fall back to plain inline
            // format for every other column.
            const statusColIdx = header.findIndex(h => /^status$/i.test(h.trim()));
            blocks.push(
                <table key={`t-${blocks.length}`} className="gn-insights-table">
                    <thead>
                        <tr>{header.map((h, hi) => <th key={hi}>{inlineFormat(h)}</th>)}</tr>
                    </thead>
                    <tbody>
                        {rows.map((r, ri) => (
                            <tr key={ri}>
                                {r.map((c, ci) => (
                                    <td key={ci}>
                                        {ci === statusColIdx ? renderStatusChip(c) : inlineFormat(c)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            );
            continue;
        }

        buffer.push(line);
        i += 1;
    }
    flushParagraph();
    return <>{blocks}</>;
}

/**
 * Maps a free-text Status cell ("on track", "🟢 Good", "AT RISK", "critical")
 * to a coloured chip. Unrecognised text falls back to a neutral chip so the
 * column still looks consistent.
 */
function renderStatusChip(raw: string): React.ReactNode {
    const clean = raw.replace(/[*`]/g, "").trim();
    if (!clean) return null;
    const lower = clean.toLowerCase();

    let tone: "good" | "warn" | "bad" | "neutral" = "neutral";
    if (
        /🟢|✅|✔|green/.test(clean) ||
        /\b(on[-\s]?track|good|healthy|positive|strong|improving|up)\b/.test(lower)
    ) {
        tone = "good";
    } else if (
        /🟡|⚠|amber|yellow/.test(clean) ||
        /\b(at[-\s]?risk|watch|caution|flat|stable|neutral)\b/.test(lower)
    ) {
        tone = "warn";
    } else if (
        /🔴|❌|✖|red/.test(clean) ||
        /\b(off[-\s]?track|bad|critical|declining|weak|down|alert|breach)\b/.test(lower)
    ) {
        tone = "bad";
    }

    // Strip the colour emoji from the display text — the chip colour carries
    // that signal already, and leaving it in makes the chip look noisy.
    const display = clean.replace(/[🟢🟡🔴✅❌✔✖⚠]/g, "").trim() || clean;
    return <span className={`gn-status-chip gn-status-chip--${tone}`}>{display}</span>;
}
