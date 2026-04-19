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
    numberLocale: string;
    decimalPlaces: number;
    currencySymbol: string;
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
        displayName: "Databricks Workspace URL *",
        description: "Required. The full Azure Databricks workspace URL, e.g. https://adb-<workspace>.<region>.azuredatabricks.net. Used for both direct and proxy connections.",
        placeholder: "https://<your-workspace-host>",
        value: ""
    });

    apiBaseUrl = new formattingSettings.TextInput({
        name: "apiBaseUrl",
        displayName: "API Base URL (Optional)",
        description: "Set this when using a proxy or gateway instead of direct browser-to-Databricks calls, e.g. http://localhost:8787. Leave blank for direct mode.",
        placeholder: "http://localhost:8787",
        value: ""
    });

    assistantProfile = new formattingSettings.TextInput({
        name: "assistantProfile",
        displayName: "Assistant Profile (Optional)",
        description: "Proxy mode only. Selects a named connection profile from the proxy's config.json. Leave blank to use the default profile. Only needed when the proxy serves multiple workspaces or Genie spaces.",
        placeholder: "default",
        value: ""
    });

    token = new formattingSettings.TextInput({
        name: "token",
        displayName: "Access Token (Optional)",
        description: "Direct mode only. A Databricks Personal Access Token for browser-to-Databricks calls. Leave blank when the proxy handles authentication.",
        placeholder: "Access token",
        value: ""
    });

    spaceId = new formattingSettings.TextInput({
        name: "spaceId",
        displayName: "Genie Space ID (Optional)",
        description: "Direct mode only. The Genie room or space identifier for this report. In proxy mode the profile provides this automatically.",
        placeholder: "Genie Space ID",
        value: ""
    });

    genieFields = new formattingSettings.TextArea({
        name: "genieFields",
        displayName: "Genie View Fields (Optional)",
        description: "Comma or line-separated field names from your Genie metric view. Used to validate that Power BI fields match the Genie space schema.",
        placeholder: "Country, Sales, Profit",
        value: ""
    });

    domainGuidance = new formattingSettings.TextArea({
        name: "domainGuidance",
        displayName: "Domain Guidance (Optional)",
        description: "Business rules or KPI interpretation hints included with every question, e.g. 'Treat returns as negative sales. Use fiscal quarter naming.'",
        placeholder: "Example: Treat returns as negative sales. Use fiscal quarter naming.",
        value: ""
    });

    numberLocale = new formattingSettings.TextInput({
        name: "numberLocale",
        displayName: "Number Locale",
        description: "Locale code for number formatting (thousands/decimal separators). Examples: en-US, en-IN, de-DE, fr-FR. Leave blank to use en-US.",
        placeholder: "en-US",
        value: ""
    });

    decimalPlaces = new formattingSettings.NumUpDown({
        name: "decimalPlaces",
        displayName: "Decimal Places",
        description: "Number of decimal places for numeric values in tables and charts. Set to 0 for whole numbers.",
        value: 2
    });

    currencySymbol = new formattingSettings.TextInput({
        name: "currencySymbol",
        displayName: "Currency Symbol (Optional)",
        description: "Prepended to monetary values in tables and charts, e.g. $, \u20B9, \u20AC. Leave blank if not applicable.",
        placeholder: "$",
        value: ""
    });

    sendContextToGenie = new formattingSettings.ToggleSwitch({
        name: "sendContextToGenie",
        displayName: "Send Report Context",
        description: "When turned off, only the typed question and domain guidance are sent to Genie. Power BI dimensions, measures, and filter values stay inside the report.",
        value: true
    });

    darkMode = new formattingSettings.ToggleSwitch({
        name: "darkMode",
        displayName: "Dark Mode",
        description: "Switch between dark and light presentation for report readability.",
        value: true
    });

    showSql = new formattingSettings.ToggleSwitch({
        name: "showSql",
        displayName: "Show Generated SQL",
        description: "Display the SQL query that Genie generated for each answer. Useful for analyst or developer review.",
        value: false
    });

    showTrace = new formattingSettings.ToggleSwitch({
        name: "showTrace",
        displayName: "Show Trace Controls",
        description: "Surface routing and orchestration trace details when available.",
        value: false
    });

    allowReportActions = new formattingSettings.ToggleSwitch({
        name: "allowReportActions",
        displayName: "Apply Report Filters",
        description: "Allow guided selectors inside the visual to apply Power BI filters to the surrounding report.",
        value: true
    });

    devMode = new formattingSettings.ToggleSwitch({
        name: "devMode",
        displayName: "Developer Mode",
        description: "Shows the diagnostics panel with setup guidance, context preview, and orchestration details for testing and troubleshooting.",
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
        this.numberLocale,
        this.decimalPlaces,
        this.currencySymbol,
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
        numberLocale: model.genieSettings.numberLocale.value,
        decimalPlaces: model.genieSettings.decimalPlaces.value,
        currencySymbol: model.genieSettings.currencySymbol.value,
        sendContextToGenie: model.genieSettings.sendContextToGenie.value,
        darkMode: model.genieSettings.darkMode.value,
        showSql: model.genieSettings.showSql.value,
        showTrace: model.genieSettings.showTrace.value,
        allowReportActions: model.genieSettings.allowReportActions.value,
        devMode: model.genieSettings.devMode.value
    };
}
