import powerbi from "powerbi-visuals-api";
import * as React from "react";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";

import { buildContext, ContextSummary, FilterDimension, FilterTarget } from "./contextBuilder";
import {
    AssistantAction,
    AssistantHomePayload,
    AssistantIntent,
    GenieClient,
    GenieMessage,
    OutputMode,
    UserMode
} from "./genie";
import {
    GenieVisualSettings,
    toGenieVisualSettings,
    VisualFormattingSettingsModel
} from "./settings";

import DataView = powerbi.DataView;
import PrimitiveValue = powerbi.PrimitiveValue;
import IFilter = powerbi.IFilter;
import IViewport = powerbi.IViewport;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;

type GuidedArea = "performance" | "issue" | "risk" | "opportunity";
type MessageRole = "assistant" | "user" | "system";

interface ChatMessageViewModel extends GenieMessage {
    role: MessageRole;
    viewMode?: OutputMode;
    feedback?: "up" | "down";
    sourceQuestion?: string;
}

interface AppProps {
    settings: GenieVisualSettings;
    context: ContextSummary;
    host: IVisualHost;
    viewport: IViewport;
    configIssues: string[];
}

interface ChartSeriesPoint {
    label: string;
    value: number;
}

interface ChartRange {
    minValue: number;
    maxValue: number;
    range: number;
    zeroRatio: number;
}

const ALL_FILTER_VALUE = "__all__";
const BASIC_FILTER_SCHEMA = "http" + "://powerbi.com/product/schema#basic";
let localIdCounter = 0;
const AREA_PROMPTS: Record<GuidedArea, string> = {
    performance: "Summarize the current performance snapshot, top risks, top opportunities, and what changed recently.",
    issue: "Identify the biggest issue in the current scope, explain the root causes, and show where it is concentrated.",
    risk: "Highlight the top risks in the current scope, explain why they matter, and suggest what to fix first.",
    opportunity: "Highlight the top opportunities in the current scope, explain the strongest drivers, and suggest where to act first."
};

const STATIC_ACTIONS: AssistantAction[] = [
    { id: "drivers", label: "Rank key drivers", kind: "ask", prompt: "Rank the key drivers behind the current result and explain the largest contributors.", intent: "drivers" },
    { id: "leadership", label: "Summarize for leadership", kind: "ask", prompt: "Summarize this analysis for leadership with key points, risks, actions, and impact.", intent: "leadership" },
    { id: "scenario", label: "Run what-if", kind: "ask", prompt: "Run a simple what-if analysis and explain the likely trade-offs and impact.", intent: "scenario" }
];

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
        const configIssues = [...getConfigIssues(settings), ...validateAssignedFields(context, settings.genieFields)];
        const props: AppProps = {
            settings,
            context,
            host: this.host,
            viewport: options.viewport,
            configIssues
        };

        this.root.render(<App {...props} />);
    }

    public getFormattingModel() {
        return this.formattingSettingsService.buildFormattingModel(this.formattingSettingsModel);
    }

    public destroy(): void {
        this.root.unmount();
    }
}

function App(props: AppProps) {
    const roleMode = normalizeUserMode(props.settings.userMode);
    const compact = props.viewport.width < 1180;
    const canShowSql = props.settings.showSql || roleMode === "analyst";
    const canShowTrace = props.settings.showTrace || props.settings.devMode || roleMode === "analyst";
    const guidedFilters = useMemo(
        () => pickGuidedFilters(props.context.availableFilters),
        [props.context.availableFilters]
    );
    const clientRef = useRef<GenieClient | null>(null);
    const appliedFiltersRef = useRef<Record<string, IFilter>>({});
    const [area, setArea] = useState<GuidedArea>("performance");
    const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});
    const [home, setHome] = useState<AssistantHomePayload>(() => buildLocalHomeModel(props.context, roleMode));
    const [messages, setMessages] = useState<ChatMessageViewModel[]>([]);
    const [conversationId, setConversationId] = useState("");
    const [question, setQuestion] = useState("");
    const [statusText, setStatusText] = useState("Ready");
    const [busy, setBusy] = useState(false);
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

    useEffect(() => {
        clientRef.current = new GenieClient({
            host: props.settings.host,
            apiBaseUrl: props.settings.apiBaseUrl,
            assistantProfile: props.settings.assistantProfile,
            token: props.settings.token,
            spaceId: props.settings.spaceId,
            userMode: roleMode
        });
    }, [
        props.settings.host,
        props.settings.apiBaseUrl,
        props.settings.assistantProfile,
        props.settings.token,
        props.settings.spaceId,
        roleMode
    ]);

    useEffect(() => {
        setSelectedFilters(previous => {
            const next = pruneUnavailableFilters(previous, guidedFilters);
            return areFilterSelectionsEqual(previous, next) ? previous : next;
        });
        const localHome = buildLocalHomeModel(props.context, roleMode);
        startTransition(() => setHome(localHome));

        if (!props.settings.apiBaseUrl.trim() || !props.settings.sendContextToGenie) {
            return;
        }

        const client = clientRef.current;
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
        currentScope
    ]);

    const isConfigured = props.settings.apiBaseUrl.trim().length > 0
        ? Boolean(props.settings.host.trim() && (props.settings.assistantProfile.trim().length > 0 || props.settings.spaceId.trim().length > 0))
        : Boolean(props.settings.host.trim() && props.settings.token.trim() && props.settings.spaceId.trim());

    const runAssistant = async (input: string, intent: AssistantIntent) => {
        const trimmed = input.trim();
        const client = clientRef.current;
        if (!trimmed || !client || !isConfigured || busy) {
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
        setStatusText("Routing to Azure Databricks Genie...");
        setMessages(previous => [...previous, userMessage, {
            id: pendingId,
            role: "assistant",
            status: "RUNNING",
            content: "Working through the request...",
            viewMode: "narrative",
            sourceQuestion: trimmed
        }]);

        try {
            const request = buildGenieRequest(
                trimmed,
                intent,
                props.context,
                selectedFilters,
                props.settings.domainGuidance,
                props.settings.sendContextToGenie
            );
            const contextText = props.settings.sendContextToGenie ? promptContextPreview : "";
            const start = conversationId
                ? await client.sendMessage(conversationId, request, { intent, contextText })
                : await client.startConversation(request, { intent, contextText });
            const resolvedConversationId = start.conversationId || conversationId;
            if (resolvedConversationId) {
                setConversationId(resolvedConversationId);
            }

            const response = await client.waitForMessageWithProgress(
                resolvedConversationId,
                start.messageId,
                progress => setStatusText(`Databricks Genie status: ${progress}`)
            );

            setMessages(previous => previous.map(message =>
                message.id === pendingId
                    ? {
                        ...response,
                        id: response.id || pendingId,
                        role: "assistant",
                        viewMode: getDefaultViewMode(response, canShowSql, canShowTrace),
                        sourceQuestion: trimmed
                    }
                    : message
            ));
            setStatusText("Ready");
            setQuestion("");
        } catch (error: any) {
            setMessages(previous => previous.map(message =>
                message.id === pendingId
                    ? {
                        id: pendingId,
                        role: "system",
                        status: "FAILED",
                        content: error?.message ?? "The assistant request failed."
                    }
                    : message
            ));
            setStatusText("Request failed");
        } finally {
            setBusy(false);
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
            setMessages(previous => previous.map(message =>
                message.id === latestAssistant.id ? { ...message, viewMode: action.viewMode } : message
            ));
            return;
        }

        void runAssistant(action.prompt ?? action.label, action.intent ?? mapAreaToIntent(area));
    };

    const handleFeedback = async (message: ChatMessageViewModel, rating: "up" | "down") => {
        setMessages(previous => previous.map(entry =>
            entry.id === message.id ? { ...entry, feedback: rating } : entry
        ));

        const client = clientRef.current;
        if (!client) {
            return;
        }

        try {
            const stored = await client.submitFeedback({
                conversationId: conversationId || null,
                messageId: message.id || null,
                rating,
                question: message.sourceQuestion,
                answer: message.content,
                sql: message.sqlQuery,
                trace: message.trace,
                scope: currentScope,
                assistantProfile: message.route?.assistantProfile ?? props.settings.assistantProfile,
                routeLabel: message.route?.routeLabel
            });
            setStatusText(stored ? "Feedback saved to proxy log." : "Feedback capture is available when the proxy is enabled.");
        } catch {
            setStatusText("Feedback could not be saved.");
        }
    };

    const latestActions = dedupeActions([...STATIC_ACTIONS, ...(home.suggestedActions ?? [])]);

    return (
        <div className={`rx-shell${props.settings.darkMode ? " rx-shell--dark" : ""}${compact ? " rx-shell--compact" : ""}`}>
            <div className="rx-header">
                <div>
                    <div className="rx-title">Databricks Genie Chat</div>
                    <div className="rx-subtitle">{getRoleSubtitle(roleMode)}</div>
                </div>
                <div className="rx-badge">
                    {props.settings.assistantProfile.trim() || props.settings.spaceId.trim() || "Azure Databricks"}
                </div>
            </div>
            <div className="rx-panel-wrap">
                <div className="rx-panel rx-panel--interact">
                    {!isConfigured && (
                        <div className="rx-card rx-card--alert">
                            <h3>Finish the Databricks connection setup</h3>
                            <p className="rx-alert-copy">{props.configIssues.join(" ")}</p>
                        </div>
                    )}
                    <HomeSection home={home} roleMode={roleMode} />
                    {props.settings.devMode && (
                        <div className="rx-card">
                            <div className="rx-home-kicker">Diagnostics</div>
                            <h3>Prompt context preview</h3>
                            <pre className="rx-pre">{promptContextPreview}</pre>
                        </div>
                    )}
                    <div className="rx-card">
                        <div className="rx-home-hero-head">
                            <div>
                                <div className="rx-home-kicker">Guided Exploration</div>
                                <h3>Start with business context, then chat</h3>
                            </div>
                            <div className="rx-status-pill">{statusText}</div>
                        </div>
                        <div className="rx-chip-row">
                            {(["performance", "issue", "risk", "opportunity"] as GuidedArea[]).map(item => (
                                <button
                                    key={item}
                                    className={`rx-chip${area === item ? " rx-chip--active" : ""}`}
                                    onClick={() => setArea(item)}
                                >
                                    {titleCase(item)}
                                </button>
                            ))}
                        </div>
                        <div className="rx-selector-grid">
                            {guidedFilters.map(filter => (
                                <label key={filter.key} className="rx-selector">
                                    <span className="rx-stat-label">{filter.displayName}</span>
                                    <select
                                        className="rx-select"
                                        value={selectedFilters[filter.key] ?? ALL_FILTER_VALUE}
                                        onChange={event => handleFilterChange(filter, event.target.value)}
                                    >
                                        <option value={ALL_FILTER_VALUE}>All</option>
                                        {filter.values.map(value => (
                                            <option key={value} value={value}>{value}</option>
                                        ))}
                                    </select>
                                </label>
                            ))}
                        </div>
                        <div className="rx-compose-actions">
                            <button className="rx-btn rx-btn--primary" disabled={!isConfigured || busy} onClick={() => void runAssistant(AREA_PROMPTS[area], mapAreaToIntent(area))}>
                                Run {titleCase(area)} View
                            </button>
                            <button className="rx-btn rx-btn--ghost" disabled={busy} onClick={clearFilters}>
                                Clear Report Filters
                            </button>
                            {latestActions.map(action => (
                                <button key={action.id} className="rx-btn rx-btn--ghost rx-btn--sm" disabled={!isConfigured || busy} onClick={() => handleSuggestedAction(action)}>
                                    {action.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <ConversationSection
                        busy={busy}
                        canShowSql={canShowSql}
                        canShowTrace={canShowTrace}
                        messages={messages}
                        onFeedback={handleFeedback}
                        question={question}
                        scope={currentScope}
                        setMessages={setMessages}
                        setQuestion={setQuestion}
                        submit={(input, intent) => void runAssistant(input, intent)}
                    />
                </div>
            </div>
        </div>
    );
}

function HomeSection({ home, roleMode }: { home: AssistantHomePayload; roleMode: UserMode }) {
    return (
        <div className="rx-card rx-home-shell">
            <div className="rx-home-hero">
                <div className="rx-home-hero-head">
                    <div>
                        <div className="rx-home-kicker">Instant Clarity</div>
                        <h3>Databricks-native entry point for {titleCase(roleMode)} users</h3>
                    </div>
                    <div className="rx-status-pill">{home.generatedBy === "proxy" ? "Azure proxy snapshot" : "Local snapshot"}</div>
                </div>
                <div className="rx-snapshot-grid">
                    {home.snapshot.map(card => (
                        <div key={`${card.label}-${card.value}`} className={`rx-snapshot-card rx-snapshot-card--${card.tone ?? "neutral"}`}>
                            <div className="rx-stat-label">{card.label}</div>
                            <div className="rx-snapshot-value">{card.value}</div>
                            {card.detail && <div className="rx-snapshot-detail">{card.detail}</div>}
                        </div>
                    ))}
                </div>
                <div className="rx-home-columns">
                    <InsightColumn title="Top risks" tone="risk" items={home.risks} />
                    <InsightColumn title="Top opportunities" tone="opportunity" items={home.opportunities} />
                    <InsightColumn title="What changed recently" tone="neutral" items={home.changes} />
                </div>
            </div>
        </div>
    );
}

function InsightColumn({ title, tone, items }: { title: string; tone: "risk" | "opportunity" | "neutral"; items: string[] }) {
    return (
        <div className={`rx-home-column rx-home-column--${tone}`}>
            <div className="rx-home-column-title">{title}</div>
            <div className="rx-home-list">
                {items.map(item => <div key={item}>{item}</div>)}
            </div>
        </div>
    );
}

function ConversationSection(props: {
    busy: boolean;
    canShowSql: boolean;
    canShowTrace: boolean;
    messages: ChatMessageViewModel[];
    onFeedback: (message: ChatMessageViewModel, rating: "up" | "down") => void;
    question: string;
    scope: string;
    setMessages: React.Dispatch<React.SetStateAction<ChatMessageViewModel[]>>;
    setQuestion: React.Dispatch<React.SetStateAction<string>>;
    submit: (input: string, intent: AssistantIntent) => void;
}) {
    const chatRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const node = chatRef.current;
        if (!node) {
            return;
        }

        node.scrollTo({
            top: node.scrollHeight,
            behavior: "smooth"
        });
    }, [props.messages.length]);

    return (
        <div className="rx-chat-card">
            <div className="rx-chat-head">
                <div>
                    <h3>Conversation</h3>
                    <p className="rx-copy">Scope: {props.scope}</p>
                </div>
            </div>
            <div className="rx-chat" ref={chatRef}>
                {props.messages.length === 0 ? (
                    <div className="rx-empty-state">
                        <div className="rx-empty-kicker">Genie-style launch</div>
                        <h3>No typing required to start</h3>
                        <p>Use the guided actions above for a snapshot, or ask a follow-up question when you want deeper analysis.</p>
                    </div>
                ) : props.messages.map(message => (
                    <MessageCard
                        key={message.id}
                        canShowSql={props.canShowSql}
                        canShowTrace={props.canShowTrace}
                        message={message}
                        onFeedback={props.onFeedback}
                        setMessages={props.setMessages}
                        submit={props.submit}
                    />
                ))}
            </div>
            <div className="rx-compose">
                <div className="rx-compose-head">
                    <div className="rx-compose-title">Ask Databricks Genie</div>
                    <div className="rx-compose-hint">Freeform chat stays available, but the report context and guided filters remain in scope.</div>
                </div>
                <textarea
                    className="rx-textarea rx-textarea--compose"
                    value={props.question}
                    onChange={event => props.setQuestion(event.target.value)}
                    placeholder="Ask about drivers, root causes, comparisons, opportunities, or next actions."
                />
                <div className="rx-compose-actions">
                    <button className="rx-btn rx-btn--primary" disabled={props.busy || !props.question.trim()} onClick={() => props.submit(props.question, "summary")}>
                        Send
                    </button>
                </div>
            </div>
        </div>
    );
}

function MessageCard(props: {
    canShowSql: boolean;
    canShowTrace: boolean;
    message: ChatMessageViewModel;
    onFeedback: (message: ChatMessageViewModel, rating: "up" | "down") => void;
    setMessages: React.Dispatch<React.SetStateAction<ChatMessageViewModel[]>>;
    submit: (input: string, intent: AssistantIntent) => void;
}) {
    const availableViews = getAvailableMessageViews(props.message, props.canShowSql, props.canShowTrace);
    const activeView = props.message.viewMode && availableViews.includes(props.message.viewMode)
        ? props.message.viewMode
        : availableViews[0];

    return (
        <div className={`rx-msg rx-msg--${props.message.role}`}>
            <div className={`rx-bubble${props.message.status === "RUNNING" ? " rx-bubble--loading" : ""}`}>
                <div className="rx-msg-head">
                    <strong>{titleCase(props.message.role)}</strong>
                    {props.message.role === "assistant" && (
                        <span className="rx-ai-badge" title="AI-generated content. Verify before acting.">
                            AI-generated
                        </span>
                    )}
                    {props.message.route?.routeLabel && (
                        <span className="rx-msg-route">{props.message.route.routeLabel}</span>
                    )}
                </div>
                {props.message.role === "assistant" && availableViews.length > 1 && (
                    <div className="rx-view-toolbar">
                        {availableViews.map(view => (
                            <button
                                key={view}
                                className={`rx-chip rx-btn--sm${activeView === view ? " rx-chip--active" : ""}`}
                                onClick={() => props.setMessages(previous => previous.map(message =>
                                    message.id === props.message.id ? { ...message, viewMode: view } : message
                                ))}
                            >
                                {titleCase(view)}
                            </button>
                        ))}
                    </div>
                )}
                {renderMessageBody(props.message, activeView)}
                {props.message.role === "assistant" && props.message.suggestedActions?.length ? (
                    <div className="rx-chip-row rx-chip-row--message">
                        {props.message.suggestedActions.slice(0, 4).map(action => (
                            <button
                                key={action.id}
                                className="rx-chip"
                                onClick={() => props.submit(action.prompt ?? action.label, action.intent ?? "summary")}
                            >
                                {action.label}
                            </button>
                        ))}
                    </div>
                ) : null}
                {props.message.role === "assistant" && props.message.status === "COMPLETED" ? (
                    <div className="rx-feedback">
                        <span className="rx-feedback-label">Was this response helpful?</span>
                        <button
                            className={`rx-feedback-btn${props.message.feedback === "up" ? " rx-feedback-btn--active" : ""}`}
                            aria-pressed={props.message.feedback === "up"}
                            onClick={() => props.onFeedback(props.message, "up")}
                            type="button"
                        >
                            Yes
                        </button>
                        <button
                            className={`rx-feedback-btn${props.message.feedback === "down" ? " rx-feedback-btn--active" : ""}`}
                            aria-pressed={props.message.feedback === "down"}
                            onClick={() => props.onFeedback(props.message, "down")}
                            type="button"
                        >
                            Needs work
                        </button>
                    </div>
                ) : null}
                <div className="rx-meta">
                    <span>Status: {props.message.status}</span>
                    {props.message.route?.assistantProfile && <span>Profile: {props.message.route.assistantProfile}</span>}
                    {props.message.route?.routedSpaceId && <span>Space: {props.message.route.routedSpaceId}</span>}
                </div>
            </div>
        </div>
    );
}

function renderMessageBody(message: ChatMessageViewModel, view: OutputMode) {
    if (view === "table" && message.queryResult) {
        return <GenieTable columns={message.queryResult.columns} rows={message.queryResult.rows} />;
    }

    if (view === "chart" && message.queryResult) {
        return <GenieChart columns={message.queryResult.columns} rows={message.queryResult.rows} />;
    }

    if (view === "sql" && message.sqlQuery) {
        return (
            <div className="rx-sql">
                <pre>{message.sqlQuery}</pre>
            </div>
        );
    }

    if (view === "trace" && message.trace?.length) {
        return (
            <div className="rx-sql">
                <pre>{message.trace.join("\n")}</pre>
            </div>
        );
    }

    return (
        <div className="rx-copy" style={{ whiteSpace: "pre-wrap" }}>
            {message.content || "No narrative response returned."}
        </div>
    );
}

function GenieTable(props: { columns: string[]; rows: any[][] }) {
    const rows = props.rows.slice(0, 25);
    return (
        <div className="rx-table-wrap">
            <div className="rx-table-header">
                <span>Query result</span>
                <span>{props.rows.length} row(s)</span>
            </div>
            <div className="rx-table-container">
                <table className="rx-table">
                    <thead>
                        <tr>
                            {props.columns.map(column => <th key={column}>{column}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, rowIndex) => (
                            <tr key={`row-${rowIndex}`}>
                                {props.columns.map((column, columnIndex) => (
                                    <td key={`${column}-${rowIndex}`}>{formatCell(row[columnIndex])}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {props.rows.length > rows.length && (
                <div className="rx-table-footer">Showing the first {rows.length} rows.</div>
            )}
        </div>
    );
}

function GenieChart(props: { columns: string[]; rows: any[][] }) {
    const [chartType, setChartType] = useState<"bar" | "line">("bar");
    const series = useMemo(() => extractChartSeries(props.columns, props.rows), [props.columns, props.rows]);

    if (series.length === 0) {
        return <div className="rx-copy">This result does not contain a simple chartable series yet. Switch to table or narrative view.</div>;
    }

    const chartRange = getChartRange(series);
    const linePoints = buildLinePoints(series, chartRange);
    const zeroY = chartRange.maxValue === chartRange.minValue
        ? 95
        : 160 - (((0 - chartRange.minValue) / chartRange.range) * 130);

    return (
        <div className="rx-chart-card">
            <div className="rx-chart-toolbar">
                <span className="rx-stat-label">Visual mode</span>
                <div className="rx-chip-row rx-chip-row--message">
                    <button className={`rx-chip${chartType === "bar" ? " rx-chip--active" : ""}`} onClick={() => setChartType("bar")}>Bar</button>
                    <button className={`rx-chip${chartType === "line" ? " rx-chip--active" : ""}`} onClick={() => setChartType("line")}>Line</button>
                </div>
            </div>
            {chartType === "bar" ? (
                <div className="rx-chart-bars">
                    {series.slice(0, 8).map(point => (
                        <div key={point.label} className="rx-chart-row">
                            <div className="rx-chart-label">{point.label}</div>
                            <div className="rx-chart-bar-wrap">
                                <div className="rx-chart-axis" style={{ left: `${chartRange.zeroRatio * 100}%` }} />
                                <div className="rx-chart-bar" style={buildBarStyle(point.value, chartRange)} />
                            </div>
                            <div className="rx-chart-value">{formatNumber(point.value)}</div>
                        </div>
                    ))}
                </div>
            ) : (
                <svg className="rx-line-chart" viewBox="0 0 420 180" role="img" aria-label="Line chart">
                    <line
                        x1="20"
                        x2="400"
                        y1={zeroY}
                        y2={zeroY}
                        className="rx-line-chart-axis"
                    />
                    <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        points={linePoints}
                    />
                    {series.slice(0, 8).map((point, index) => (
                        <circle
                            key={point.label}
                            cx={20 + (index * (380 / Math.max(series.slice(0, 8).length - 1, 1)))}
                            cy={computePointY(point.value, chartRange)}
                            r="4"
                        />
                    ))}
                </svg>
            )}
        </div>
    );
}

function collectHighlights(dataView: DataView | undefined): PrimitiveValue[] | null {
    return dataView?.categorical?.values?.[0]?.highlights ?? null;
}

function getConfigIssues(settings: GenieVisualSettings): string[] {
    const issues: string[] = [];
    if (!settings.host.trim() && !settings.apiBaseUrl.trim()) {
        issues.push("Add an Azure Databricks workspace URL or an Azure proxy endpoint.");
    }
    if (settings.apiBaseUrl.trim() && !settings.host.trim()) {
        issues.push("Proxy mode should still include the Azure Databricks workspace URL so the visual can route requests correctly.");
    }
    if (!settings.apiBaseUrl.trim() && !settings.token.trim()) {
        issues.push("Direct Genie mode needs an access token.");
    }
    if (!settings.apiBaseUrl.trim() && !settings.spaceId.trim()) {
        issues.push("Direct Genie mode needs a Genie space ID.");
    }
    if (settings.apiBaseUrl.trim() && !settings.assistantProfile.trim() && !settings.spaceId.trim()) {
        issues.push("Proxy mode needs an assistant profile or a fallback Genie space ID.");
    }
    return issues;
}

function validateAssignedFields(context: ContextSummary, genieFields: string): string[] {
    const configured = genieFields
        .split(/[\n,]+/)
        .map(value => value.trim())
        .filter(Boolean);
    if (configured.length === 0) {
        return [];
    }

    const configuredSet = new Set(configured.map(normalizeText));
    const missing = context.boundFieldNames.filter(value => !configuredSet.has(normalizeText(value)));
    if (missing.length === 0 || context.boundFieldNames.length === 0) {
        return [];
    }

    return [`Power BI fields not found in the configured Genie field list: ${missing.slice(0, 6).join(", ")}.`];
}

function normalizeUserMode(userMode: string): UserMode {
    const normalized = userMode.trim().toLowerCase();
    if (normalized === "executive" || normalized === "analyst" || normalized === "frontline") {
        return normalized;
    }
    return "manager";
}

function getRoleSubtitle(userMode: UserMode): string {
    if (userMode === "executive") {
        return "Board-ready snapshot, top risks, top opportunities, and leadership summaries with Databricks Genie behind the scenes.";
    }
    if (userMode === "analyst") {
        return "Guided exploration with Databricks-native SQL, table, and trace views available on demand.";
    }
    if (userMode === "frontline") {
        return "Action-oriented investigations with guided filters, fast drill-ins, and practical next steps.";
    }
    return "Guided-first business exploration with Databricks Genie Chat inside Power BI.";
}

function buildLocalHomeModel(context: ContextSummary, userMode: UserMode): AssistantHomePayload {
    const snapshot: AssistantHomePayload["snapshot"] = Object.entries(context.measures)
        .slice(0, 4)
        .map(([label, value], index) => ({
            label,
            value: formatNumber(value),
            detail: index === 0 ? `Current ${userMode} snapshot` : undefined,
            tone: (value < 0 ? "risk" : "neutral") as "risk" | "neutral"
        }));
    if (snapshot.length === 0) {
        snapshot.push(
            { label: "Scope", value: context.hasSelection ? "Filtered" : "Full dataset", detail: "Pulled from the active Power BI context", tone: "neutral" },
            { label: "Guided filters", value: String(context.availableFilters.length), detail: "Available for region, time, and segment control", tone: "neutral" },
            { label: "Measures", value: String(Object.keys(context.measures).length || 0), detail: "Bound to this visual", tone: "neutral" }
        );
    }

    return {
        snapshot,
        risks: createRiskInsights(context),
        opportunities: createOpportunityInsights(context),
        changes: createChangeInsights(context),
        suggestedActions: STATIC_ACTIONS,
        generatedBy: "local"
    };
}

function mergeHomePayload(localHome: AssistantHomePayload, remoteHome: AssistantHomePayload): AssistantHomePayload {
    return {
        snapshot: remoteHome.snapshot?.length ? remoteHome.snapshot : localHome.snapshot,
        risks: remoteHome.risks?.length ? remoteHome.risks : localHome.risks,
        opportunities: remoteHome.opportunities?.length ? remoteHome.opportunities : localHome.opportunities,
        changes: remoteHome.changes?.length ? remoteHome.changes : localHome.changes,
        suggestedActions: remoteHome.suggestedActions?.length ? remoteHome.suggestedActions : localHome.suggestedActions,
        generatedBy: remoteHome.generatedBy ?? localHome.generatedBy,
        assistantProfile: remoteHome.assistantProfile ?? localHome.assistantProfile
    };
}

function buildHomeContextPayload(
    context: ContextSummary,
    selectedFilters: Record<string, string>,
    guidedFilters: FilterDimension[],
    roleMode: UserMode,
    scope: string,
    contextText: string
) {
    return {
        hasSelection: context.hasSelection,
        contextText,
        safeContextText: context.safeContextText,
        dimensions: context.dimensions,
        measures: context.measures,
        availableFilters: guidedFilters,
        selectedFilters,
        filterCount: context.filterCount,
        boundFieldNames: context.boundFieldNames,
        roleMode,
        scope
    };
}

function createRiskInsights(context: ContextSummary): string[] {
    const measures = Object.entries(context.measures).sort((a, b) => a[1] - b[1]);
    const insights = measures.slice(0, 3).map(([name, value]) =>
        `${name} is currently at ${formatNumber(value)}. Validate the weakest regions and segments before taking action.`
    );
    if (insights.length === 0) {
        insights.push("Review the current region and time selection to spot the weakest operating area.");
    }
    if (context.hasSelection) {
        insights.push("The active Power BI selection narrows the answer surface, so watch for local concentration effects.");
    }
    return insights.slice(0, 3);
}

function createOpportunityInsights(context: ContextSummary): string[] {
    const measures = Object.entries(context.measures).sort((a, b) => b[1] - a[1]);
    const insights = measures.slice(0, 3).map(([name, value]) =>
        `${name} is currently leading at ${formatNumber(value)}. Use guided drill-downs to find repeatable improvement patterns.`
    );
    if (insights.length === 0) {
        insights.push("Use the guided selectors to surface the strongest opportunity by region, time, or segment.");
    }
    return insights.slice(0, 3);
}

function createChangeInsights(context: ContextSummary): string[] {
    const changes = [
        context.hasSelection
            ? "The report already has an active selection, so the assistant is grounded in the current slice."
            : "The assistant is answering against the full visible dataset in Power BI.",
        `There are ${context.availableFilters.length} guided filter dimensions available for fast exploration.`,
        `The current context exposes ${Object.keys(context.measures).length} bound measure(s).`
    ];
    return changes;
}

function dedupeActions(actions: AssistantAction[]): AssistantAction[] {
    const seen = new Set<string>();
    return actions.filter(action => {
        if (seen.has(action.id)) {
            return false;
        }
        seen.add(action.id);
        return true;
    });
}

function pickGuidedFilters(filters: FilterDimension[]): FilterDimension[] {
    const priority = ["region", "time", "segment"];
    return [...filters]
        .sort((left, right) => priority.indexOf(left.kind) - priority.indexOf(right.kind))
        .slice(0, 3);
}

function pruneUnavailableFilters(selected: Record<string, string>, filters: FilterDimension[]): Record<string, string> {
    const next: Record<string, string> = {};
    const validKeys = new Set(filters.map(filter => filter.key));
    Object.entries(selected).forEach(([key, value]) => {
        if (validKeys.has(key)) {
            next[key] = value;
        }
    });
    return next;
}

function areFilterSelectionsEqual(left: Record<string, string>, right: Record<string, string>): boolean {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) {
        return false;
    }
    return leftKeys.every(key => left[key] === right[key]);
}

function buildFullContext(
    context: ContextSummary,
    selectedFilters: Record<string, string>,
    domainGuidance: string,
    sendContextToGenie: boolean
): string {
    const lines: string[] = [];

    if (sendContextToGenie) {
        const selectedEntries = Object.entries(selectedFilters).filter(([, value]) => value && value !== ALL_FILTER_VALUE);
        lines.push(context.safeContextText, "", "[Guided Filters]");
        if (selectedEntries.length === 0) {
            lines.push("- None applied");
        } else {
            selectedEntries.forEach(([key, value]) => lines.push(`- ${key}: ${value}`));
        }
    } else {
        lines.push("[Power BI Context]", "- Sharing disabled in visual settings.");
    }

    if (domainGuidance.trim()) {
        lines.push("", "[Business Guidance]", domainGuidance.trim());
    }
    return lines.join("\n");
}

function buildGenieRequest(
    question: string,
    intent: AssistantIntent,
    context: ContextSummary,
    selectedFilters: Record<string, string>,
    domainGuidance: string,
    sendContextToGenie: boolean
): string {
    const sections = [
        "You are Azure Databricks Genie operating inside a Power BI custom visual.",
        "Respect the report context, explain business meaning clearly, and keep the response decision-oriented.",
        `Intent: ${intent}`
    ];

    if (sendContextToGenie) {
        sections.push(`Scope: ${describeScope(selectedFilters, pickGuidedFilters(context.availableFilters))}`);
        sections.push(context.safeContextText);
    } else {
        sections.push("Report context sharing is disabled for this visual. Answer only from the typed question and any business guidance.");
    }

    if (domainGuidance.trim()) {
        sections.push(`Business guidance: ${domainGuidance.trim()}`);
    }
    sections.push(`Question: ${question}`);

    return sections.filter(Boolean).join("\n\n");
}

function getDefaultViewMode(message: GenieMessage, canShowSql: boolean, canShowTrace: boolean): OutputMode {
    const available = getAvailableMessageViews(message, canShowSql, canShowTrace);
    return available[0];
}

function getAvailableMessageViews(message: GenieMessage, canShowSql: boolean, canShowTrace: boolean): OutputMode[] {
    const views: OutputMode[] = [];
    if (message.content) {
        views.push("narrative");
    }
    if (message.queryResult?.rows?.length) {
        views.push("chart", "table");
    }
    if (message.sqlQuery && canShowSql) {
        views.push("sql");
    }
    if (message.trace?.length && canShowTrace) {
        views.push("trace");
    }
    return views.length ? Array.from(new Set(views)) : ["narrative"];
}

function describeScope(selectedFilters: Record<string, string>, filters: FilterDimension[]): string {
    const scoped = Object.entries(selectedFilters)
        .filter(([, value]) => value && value !== ALL_FILTER_VALUE)
        .map(([key, value]) => `${filters.find(filter => filter.key === key)?.displayName ?? key}: ${value}`);
    return scoped.length ? scoped.join(" | ") : "All visible report data";
}

function mapAreaToIntent(area: GuidedArea): AssistantIntent {
    return area;
}

function buildBasicFilter(target: FilterTarget, value: string): IFilter {
    return {
        $schema: BASIC_FILTER_SCHEMA,
        target,
        operator: "In",
        values: [value],
        filterType: 1
    } as IFilter;
}

function extractChartSeries(columns: string[], rows: any[][]): ChartSeriesPoint[] {
    if (!columns.length || !rows.length) {
        return [];
    }

    const numericIndex = rows[0].findIndex(cell => typeof cell === "number");
    if (numericIndex < 0) {
        return [];
    }

    const labelIndex = numericIndex === 0 ? 1 : 0;
    return rows.slice(0, 8).map((row, index) => ({
        label: String(row[labelIndex] ?? `Point ${index + 1}`),
        value: Number(row[numericIndex] ?? 0)
    }));
}

function getChartRange(series: ChartSeriesPoint[]): ChartRange {
    const values = series.map(point => point.value);
    const minValue = Math.min(...values, 0);
    const maxValue = Math.max(...values, 0);
    const range = maxValue - minValue || 1;

    return {
        minValue,
        maxValue,
        range,
        zeroRatio: (0 - minValue) / range
    };
}

function buildBarStyle(value: number, chartRange: ChartRange): React.CSSProperties {
    const start = ((Math.min(value, 0) - chartRange.minValue) / chartRange.range) * 100;
    const end = ((Math.max(value, 0) - chartRange.minValue) / chartRange.range) * 100;
    const left = Math.min(start, end);
    const width = Math.max(Math.abs(end - start), 1.5);

    return {
        left: `${left}%`,
        width: `${width}%`
    };
}

function computePointY(value: number, chartRange: ChartRange): number {
    if (chartRange.maxValue === chartRange.minValue) {
        return 95;
    }

    return 160 - (((value - chartRange.minValue) / chartRange.range) * 130);
}

function buildLinePoints(series: ChartSeriesPoint[], chartRange: ChartRange): string {
    const visibleSeries = series.slice(0, 8);
    return visibleSeries.map((point, index) => {
        const x = 20 + (index * (380 / Math.max(visibleSeries.length - 1, 1)));
        const y = computePointY(point.value, chartRange);
        return `${x},${y}`;
    }).join(" ");
}

function createLocalId(prefix: string): string {
    localIdCounter += 1;
    return `${prefix}-${Date.now()}-${localIdCounter}`;
}

function titleCase(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizeText(value: string): string {
    return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

function formatNumber(value: number): string {
    if (Math.abs(value) >= 1_000_000) {
        return `${(value / 1_000_000).toFixed(2)}M`;
    }
    if (Math.abs(value) >= 1_000) {
        return `${(value / 1_000).toFixed(1)}K`;
    }
    return value.toFixed(2);
}

function formatCell(value: any): string {
    if (typeof value === "number") {
        return formatNumber(value);
    }
    if (value === null || value === undefined) {
        return "-";
    }
    return String(value);
}
