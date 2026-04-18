import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

import FormattingSettingsModel = formattingSettings.Model;
import FormattingSettingsSimpleCard = formattingSettings.SimpleCard;
import FormattingSettingsSlice = formattingSettings.Slice;

export interface GenieVisualSettings {
    host: string;
    apiBaseUrl: string;
    assistantProfile: string;
    token: string;
    spaceId: string;
    genieFields: string;
    domainGuidance: string;
    userMode: string;
    sendContextToGenie: boolean;
    darkMode: boolean;
    showSql: boolean;
    showTrace: boolean;
    allowReportActions: boolean;
    devMode: boolean;
}

class GenieSettingsCard extends FormattingSettingsSimpleCard {
    name = "genieSettings";
    displayName = "Genie Settings";
    visible = true;

    host = new formattingSettings.TextInput({
        name: "host",
        displayName: "Step 1 - Databricks Workspace URL",
        description: "Enter the full Azure Databricks workspace URL for your environment, for example https://adb-<workspace>.<region>.azuredatabricks.net.",
        placeholder: "https://<your-workspace-host>",
        value: ""
    });

    apiBaseUrl = new formattingSettings.TextInput({
        name: "apiBaseUrl",
        displayName: "Optional - API Base URL Override",
        description: "Optional. Use a local proxy or Azure-hosted gateway instead of direct browser-to-Databricks calls, for example http://localhost:8787 or https://proxy.company.com.",
        placeholder: "http://localhost:8787",
        value: ""
    });

    assistantProfile = new formattingSettings.TextInput({
        name: "assistantProfile",
        displayName: "Step 2 - Assistant Profile",
        description: "When a proxy or orchestrator is used, enter the friendly assistant or supervisor profile name that should route this visual behind the scenes.",
        placeholder: "executive-genie",
        value: ""
    });

    token = new formattingSettings.TextInput({
        name: "token",
        displayName: "Fallback - Access Token",
        description: "Direct mode only. Enter a Databricks PAT when this visual connects straight to one Genie space. Leave blank when your proxy handles authentication.",
        placeholder: "Access token",
        value: ""
    });

    spaceId = new formattingSettings.TextInput({
        name: "spaceId",
        displayName: "Fallback - Genie Space ID",
        description: "Direct mode only. Paste the Genie room or space identifier used by this report. In proxy mode, this can act as a default route if no assistant profile is configured.",
        placeholder: "Genie Space ID",
        value: ""
    });

    genieFields = new formattingSettings.TextArea({
        name: "genieFields",
        displayName: "Validation - Genie View Fields",
        description: "Enter Genie metric-view field names as comma-separated or line-separated values so the visual can validate field matches.",
        placeholder: "Country, Sales, Profit",
        value: ""
    });

    domainGuidance = new formattingSettings.TextArea({
        name: "domainGuidance",
        displayName: "Prompt - Domain Guidance",
        description: "Optional. Add business rules or KPI interpretation guidance that should be included with every question.",
        placeholder: "Example: Treat returns as negative sales. Use fiscal quarter naming.",
        value: ""
    });

    userMode = new formattingSettings.TextInput({
        name: "userMode",
        displayName: "Experience - User Mode",
        description: "Choose the primary audience mode for this visual. Supported values: executive, manager, analyst, frontline.",
        placeholder: "manager",
        value: "manager"
    });

    sendContextToGenie = new formattingSettings.ToggleSwitch({
        name: "sendContextToGenie",
        displayName: "Privacy - Send Report Context To Genie",
        description: "When turned off, the visual sends only the typed question and optional business guidance. Power BI context values stay in the report.",
        value: true
    });

    darkMode = new formattingSettings.ToggleSwitch({
        name: "darkMode",
        displayName: "Appearance - Dark Mode",
        value: true
    });

    showSql = new formattingSettings.ToggleSwitch({
        name: "showSql",
        displayName: "Validation - Show Generated SQL",
        description: "Turn on by default when this report is designed for analyst-style review.",
        value: false
    });

    showTrace = new formattingSettings.ToggleSwitch({
        name: "showTrace",
        displayName: "Validation - Show Trace Controls",
        description: "Allow the visual to surface routing and orchestration traces when they are available.",
        value: false
    });

    allowReportActions = new formattingSettings.ToggleSwitch({
        name: "allowReportActions",
        displayName: "Interaction - Apply Report Filters",
        description: "Allow guided selectors in the visual to apply supported Power BI filters to the surrounding report.",
        value: true
    });

    devMode = new formattingSettings.ToggleSwitch({
        name: "devMode",
        displayName: "Developer Mode - Show Setup And Reasoning Tools",
        value: false
    });

    slices: FormattingSettingsSlice[] = [
        this.host,
        this.apiBaseUrl,
        this.assistantProfile,
        this.token,
        this.spaceId,
        this.genieFields,
        this.domainGuidance,
        this.userMode,
        this.sendContextToGenie,
        this.darkMode,
        this.showSql,
        this.showTrace,
        this.allowReportActions,
        this.devMode
    ];
}

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    genieSettings = new GenieSettingsCard();

    cards = [this.genieSettings];
}

export function toGenieVisualSettings(model: VisualFormattingSettingsModel): GenieVisualSettings {
    return {
        host: model.genieSettings.host.value,
        apiBaseUrl: model.genieSettings.apiBaseUrl.value,
        assistantProfile: model.genieSettings.assistantProfile.value,
        token: model.genieSettings.token.value,
        spaceId: model.genieSettings.spaceId.value,
        genieFields: model.genieSettings.genieFields.value,
        domainGuidance: model.genieSettings.domainGuidance.value,
        userMode: model.genieSettings.userMode.value,
        sendContextToGenie: model.genieSettings.sendContextToGenie.value,
        darkMode: model.genieSettings.darkMode.value,
        showSql: model.genieSettings.showSql.value,
        showTrace: model.genieSettings.showTrace.value,
        allowReportActions: model.genieSettings.allowReportActions.value,
        devMode: model.genieSettings.devMode.value
    };
}
