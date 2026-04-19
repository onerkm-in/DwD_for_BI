import powerbi from "powerbi-visuals-api";
import * as React from "react";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";

import "../style/visual.less";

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
    const roleMode = normalizeUserMode(props.context.dataUserRole || "manager");
    const compact = props.viewport.width < 600;
    const canShowSql = props.settings.showSql || roleMode === "analyst";
    const canShowTrace = props.settings.showTrace || props.settings.devMode || roleMode === "analyst";
    const guidedFilters = useMemo(
        () => pickGuidedFilters(props.context.availableFilters),
        [props.context.availableFilters]
    );
    const clientRef = useRef<GenieClient | null>(null);
    const appliedFiltersRef = useRef<Record<string, IFilter>>({});
    const chatRef = useRef<HTMLDivElement | null>(null);
    const [area, setArea] = useState<GuidedArea>("performance");
    const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});
    const [home, setHome] = useState<AssistantHomePayload>(() => buildLocalHomeModel(props.context, roleMode));
    const [messages, setMessages] = useState<ChatMessageViewModel[]>([]);
    const [conversationId, setConversationId] = useState("");
    const [question, setQuestion] = useState("");
    const [statusText, setStatusText] = useState("Ready");
    const [busy, setBusy] = useState(false);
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
        if (navigator.clipboard) {
            void navigator.clipboard.writeText(text).catch(() => {});
        }
    }, []);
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

    useEffect(() => {
        const node = chatRef.current;
        if (node) {
            node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
        }
    }, [messages.length]);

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
        logSession("INFO", `Question: ${trimmed.slice(0, 120)}${trimmed.length > 120 ? "..." : ""}`);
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
            logSession("INFO", `Response received (conv=${resolvedConversationId})`);
            setQuestion("");
        } catch (error: any) {
            const errMsg = error?.message ?? "The assistant request failed.";
            logSession("ERROR", errMsg);
            setMessages(previous => previous.map(message =>
                message.id === pendingId
                    ? {
                        id: pendingId,
                        role: "system",
                        status: "FAILED",
                        content: errMsg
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
        <div className={`gn-shell${props.settings.darkMode ? " gn-shell--dark" : ""}${compact ? " gn-compact" : ""}`}>
            <div className="gn-header">
                <div className="gn-header-left">
                    <span className="gn-logo"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 3h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4l-3 3v-3H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="#fff"/><path d="M10 5l.9 2.1L13 8l-2.1.9L10 11l-.9-2.1L7 8l2.1-.9L10 5z" fill="currentColor"/></svg></span>
                    <span className="gn-header-title">Genie for Power BI</span>
                    {isConfigured ? (
                        <span className="gn-connected"><span className="gn-dot" />Connected</span>
                    ) : (
                        <span className="gn-disconnected">Setup needed</span>
                    )}
                </div>
                <div className="gn-header-tabs">
                    <button className="gn-header-tab gn-header-tab--active">💬 Chat</button>
                    <button className="gn-header-tab" disabled>🤖 Agent</button>
                    <button className="gn-header-tab" disabled>✨ AI Insights</button>
                </div>
                <div className="gn-header-right" />
            </div>

            {!isConfigured && (
                <div className="gn-alert">
                    <strong>Complete the Databricks connection setup</strong>
                    <p>{props.configIssues.join(" ")}</p>
                </div>
            )}

            <div className="gn-chat-area" ref={chatRef}>
                {messages.length === 0 ? (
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
                            setMessages={setMessages}
                            submit={(input, intent) => void runAssistant(input, intent)}
                        />
                    ))
                )}
            </div>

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

            {guidedFilters.length > 0 && (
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

            {busy && <div className="gn-status-text">{statusText}</div>}

            <div className="gn-compose">
                <div className="gn-compose-input-wrap">
                    <textarea
                        className="gn-input"
                        value={question}
                        onChange={event => setQuestion(event.target.value)}
                        onKeyDown={event => {
                            if (event.key === "Enter" && !event.shiftKey) {
                                event.preventDefault();
                                if (question.trim() && isConfigured && !busy) {
                                    void runAssistant(question, mapAreaToIntent(area));
                                }
                            }
                        }}
                        placeholder="Ask a question about your data..."
                        rows={1}
                    />
                    <button
                        className="gn-send"
                        disabled={busy || !question.trim() || !isConfigured}
                        onClick={() => void runAssistant(question, mapAreaToIntent(area))}
                        aria-label="Send"
                    >
                        ↑
                    </button>
                </div>
                <div className="gn-compose-footer">
                    <span className="gn-compose-hint">Enter to send · Shift+Enter for new line</span>
                </div>
            </div>

            {props.settings.devMode && (
                <div className="gn-dev-panel">
                    <details>
                        <summary>Diagnostics</summary>
                        <pre className="gn-dev-pre">{promptContextPreview}</pre>
                    </details>
                    <details>
                        <summary>Session Log ({sessionLogRef.current.length})</summary>
                        <button
                            className="gn-copy-log"
                            onClick={copySessionLog}
                            aria-label="Copy session log"
                        >
                            Copy
                        </button>
                        <pre className="gn-dev-pre">{sessionLogRef.current.join("\n") || "No entries yet."}</pre>
                    </details>
                </div>
            )}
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
            <div className="gn-welcome-icon"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 3h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4l-3 3v-3H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="#fff"/><path d="M10 5l.9 2.1L13 8l-2.1.9L10 11l-.9-2.1L7 8l2.1-.9L10 5z" fill="currentColor"/></svg></div>
            <h3>Genie for Power BI</h3>
            <p>{getRoleSubtitle(props.roleMode)}</p>

            {props.home.snapshot.length > 0 && (
                <div className="gn-welcome-snapshot">
                    {props.home.snapshot.slice(0, 4).map(card => (
                        <div key={`${card.label}-${card.value}`} className="gn-snapshot-pill">
                            <span className="gn-snapshot-label">{card.label}</span>
                            <span className="gn-snapshot-value">{card.value}</span>
                        </div>
                    ))}
                </div>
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
    onFeedback: (message: ChatMessageViewModel, rating: "up" | "down") => void;
    setMessages: React.Dispatch<React.SetStateAction<ChatMessageViewModel[]>>;
    submit: (input: string, intent: AssistantIntent) => void;
}) {
    const availableViews = getAvailableMessageViews(props.message, props.canShowSql, props.canShowTrace);
    const activeView = props.message.viewMode && availableViews.includes(props.message.viewMode)
        ? props.message.viewMode
        : availableViews[0];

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
                    ))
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
                            onClick={() => props.onFeedback(props.message, "up")}
                        >
                            👍
                        </button>
                        <button
                            className={`gn-feedback-btn${props.message.feedback === "down" ? " gn-feedback-btn--active" : ""}`}
                            onClick={() => props.onFeedback(props.message, "down")}
                        >
                            Add comment
                        </button>
                        <button className="gn-copy-btn" onClick={() => copyText(props.message.content ?? "")}>
                            ⎘ Copy answer
                        </button>
                    </div>
                )}

                {(props.message.route?.assistantProfile || props.message.route?.routedSpaceId) && (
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
    onViewChange: (view: OutputMode) => void
) {
    if (message.status === "RUNNING") {
        return <div className="gn-msg-body gn-msg-loading">Working through the request...</div>;
    }

    const hasData = Boolean(message.queryResult?.rows?.length);
    const fmt = buildFormatOptions(settings);

    if ((view === "chart" || view === "table") && message.queryResult) {
        return (
            <div className="gn-chart-wrap">
                <div className="gn-chart-header">
                    <span className="gn-chart-title">{message.content?.split("\n")[0] || "Query result"}</span>
                    <div className="gn-chart-toggles">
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
                </div>
                {view === "chart"
                    ? <GenieChart columns={message.queryResult.columns} rows={message.queryResult.rows} />
                    : <GenieTable columns={message.queryResult.columns} rows={message.queryResult.rows} fmt={fmt} />
                }
                <div className="gn-chart-meta">
                    <span>{message.queryResult.rows.length} row{message.queryResult.rows.length !== 1 ? "s" : ""} returned</span>
                    <div className="gn-export-btns">
                        <button className="gn-export-btn" onClick={() => copyText(formatTableAsCsv(message.queryResult!.columns, message.queryResult!.rows))}>Export data</button>
                        <button className="gn-export-btn" onClick={() => copyText(message.content ?? "")}>Export chart</button>
                    </div>
                </div>
            </div>
        );
    }

    if (view === "sql" && message.sqlQuery) {
        return <pre className="gn-code" dangerouslySetInnerHTML={{ __html: highlightSql(message.sqlQuery) }} />;
    }

    if (view === "trace" && message.trace?.length) {
        return <pre className="gn-code">{message.trace.join("\n")}</pre>;
    }

    return (
        <>
            {hasData && availableViews.length > 1 && (
                <div className="gn-chart-wrap">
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
                </div>
            )}
            <div className="gn-msg-body">{renderNarrative(message.content || "No response returned.")}</div>
        </>
    );
}

function GenieTable(props: { columns: string[]; rows: any[][]; fmt: FormatOptions }) {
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
                                        {formatCell(row[columnIndex], props.fmt)}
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

function GenieChart(props: { columns: string[]; rows: any[][] }) {
    const [chartType, setChartType] = useState<"bar" | "line">("bar");
    const series = useMemo(() => extractChartSeries(props.columns, props.rows), [props.columns, props.rows]);

    if (series.length === 0) {
        return <div className="gn-msg-body">This result does not contain a chartable series. Switch to table or narrative view.</div>;
    }

    const chartRange = getChartRange(series);
    const linePoints = buildLinePoints(series, chartRange);
    const zeroY = chartRange.maxValue === chartRange.minValue
        ? 95
        : 160 - (((0 - chartRange.minValue) / chartRange.range) * 130);

    return chartType === "bar" ? (
        <div className="gn-chart-bars">
            {series.slice(0, 8).map(point => (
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
    ) : (
        <svg className="gn-line-chart" viewBox="0 0 420 180" role="img" aria-label="Line chart">
            <line x1="20" x2="400" y1={zeroY} y2={zeroY} className="gn-line-chart-axis" />
            <polyline fill="none" stroke="currentColor" strokeWidth="3" points={linePoints} />
            {series.slice(0, 8).map((point, index) => (
                <circle
                    key={point.label}
                    cx={20 + (index * (380 / Math.max(series.slice(0, 8).length - 1, 1)))}
                    cy={computePointY(point.value, chartRange)}
                    r="4"
                />
            ))}
        </svg>
    );
}

function copyText(text: string): void {
    if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else {
        fallbackCopy(text);
    }
}

function fallbackCopy(text: string): void {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
}

function formatTableAsCsv(columns: string[], rows: any[][]): string {
    const header = columns.join("\t");
    const body = rows.map(row => row.map(cell => String(cell ?? "")).join("\t")).join("\n");
    return `${header}\n${body}`;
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
    return normalized || "manager";
}

const ROLE_SUBTITLES: Record<string, string> = {
    executive: "Board-ready snapshot, top risks, top opportunities, and leadership summaries with Databricks Genie behind the scenes.",
    analyst: "Guided exploration with Databricks-native SQL, table, and trace views available on demand.",
    frontline: "Action-oriented investigations with guided filters, fast drill-ins, and practical next steps.",
    manager: "Guided-first business exploration with Databricks Genie Chat inside Power BI."
};

function getRoleSubtitle(userMode: UserMode): string {
    return ROLE_SUBTITLES[userMode] ?? `Databricks Genie assistant — ${userMode} view.`;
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

interface FormatOptions {
    locale: string;
    decimals: number;
    currency: string;
}

function buildFormatOptions(settings: GenieVisualSettings): FormatOptions {
    return {
        locale: settings.numberLocale?.trim() || "en-US",
        decimals: settings.decimalPlaces ?? 2,
        currency: settings.currencySymbol?.trim() || ""
    };
}

function isNumericString(value: any): boolean {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (trimmed === "") return false;
    return !isNaN(Number(trimmed)) && isFinite(Number(trimmed));
}

function formatTableNumber(value: number, fmt: FormatOptions): string {
    const formatted = value.toLocaleString(fmt.locale, {
        minimumFractionDigits: Number.isInteger(value) ? 0 : Math.min(fmt.decimals, 2),
        maximumFractionDigits: fmt.decimals
    });
    return fmt.currency ? `${fmt.currency}${formatted}` : formatted;
}

function formatCell(value: any, fmt?: FormatOptions): string {
    if (value === null || value === undefined) return "-";
    if (typeof value === "number") {
        return fmt ? formatTableNumber(value, fmt) : formatNumber(value);
    }
    if (fmt && isNumericString(value)) {
        return formatTableNumber(parseFloat(value), fmt);
    }
    return String(value);
}

function detectNumericColumns(columns: string[], rows: any[][]): Set<number> {
    const result = new Set<number>();
    const sample = rows.slice(0, 10);
    columns.forEach((_, ci) => {
        const values = sample.map(r => r[ci]).filter(v => v !== null && v !== undefined && v !== "");
        if (values.length > 0 && values.every(v => typeof v === "number" || isNumericString(v))) {
            result.add(ci);
        }
    });
    return result;
}

const SQL_KEYWORDS = /\b(SELECT|FROM|WHERE|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|CROSS|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|OFFSET|AS|ON|AND|OR|IN|NOT|NULL|IS|DISTINCT|UNION|ALL|EXISTS|BETWEEN|LIKE|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|INTO|VALUES|SET|CASE|WHEN|THEN|ELSE|END|WITH|OVER|PARTITION\s+BY|ROWS|RANGE|INTERVAL|DESC|ASC)\b/gi;
const SQL_FUNCTIONS = /\b(COUNT|SUM|AVG|MIN|MAX|COALESCE|CAST|CONVERT|DATE_TRUNC|DATE_FORMAT|YEAR|MONTH|DAY|NOW|CURRENT_DATE|CURRENT_TIMESTAMP|IFNULL|NVL|ROUND|ABS|LENGTH|TRIM|UPPER|LOWER|CONCAT|SUBSTRING|LAG|LEAD|ROW_NUMBER|RANK|DENSE_RANK|FIRST_VALUE|LAST_VALUE)\b/gi;
const SQL_STRINGS = /'[^']*'/g;
const SQL_NUMBERS = /\b(\d+\.?\d*)\b/g;
const SQL_COMMENTS = /--[^\n]*/g;

function highlightSql(sql: string): string {
    const escaped = sql.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return escaped
        .replace(SQL_COMMENTS, '<span class="gn-sql-comment">$&</span>')
        .replace(SQL_STRINGS, '<span class="gn-sql-string">$&</span>')
        .replace(SQL_FUNCTIONS, '<span class="gn-sql-fn">$&</span>')
        .replace(SQL_KEYWORDS, '<span class="gn-sql-kw">$&</span>');
}

const TREND_PATTERN = /([+-]?\d+[\d,.]*%?\s*)(increase|decrease|growth|decline|drop|rise|up|down|higher|lower|gain|loss|grew|fell|reduced|improved)|(increase|decrease|growth|decline|drop|rise|up|down|higher|lower|gain|loss|grew|fell|reduced|improved)\s+(?:of|by)\s+([+-]?\d+[\d,.]*%?)/gi;

function renderNarrative(text: string): React.ReactNode {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    const regex = new RegExp(TREND_PATTERN.source, "gi");
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }
        const word = (match[2] || match[3] || "").toLowerCase();
        const isPositive = /increase|growth|rise|up|higher|gain|grew|improved/.test(word);
        const isNegative = /decrease|decline|drop|down|lower|loss|fell|reduced/.test(word);
        const cls = isPositive ? "gn-trend-up" : isNegative ? "gn-trend-down" : "";
        const arrow = isPositive ? "▲ " : isNegative ? "▼ " : "";
        parts.push(
            <span key={match.index} className={cls}>{arrow}{match[0]}</span>
        );
        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
        parts.push(text.slice(lastIndex));
    }

    return parts.length > 0 ? <>{parts}</> : text;
}
