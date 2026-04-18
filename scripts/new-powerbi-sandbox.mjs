import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const args = new Set(process.argv.slice(2));
const skipBuild = args.has("--skip-build");
const openDesktop = args.has("--open-desktop");
const sandboxNameArg = process.argv.find(arg => arg.startsWith("--name="));
const sandboxName = sandboxNameArg ? sandboxNameArg.slice("--name=".length) : "GenieVisualSandbox";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const visualRoot = path.join(projectRoot, "genieChatVisual");
const samplePbip = path.join(projectRoot, "SampleSuperStoreAnalysis.pbip");
const sampleReportDir = path.join(projectRoot, "SampleSuperStoreAnalysis.Report");
const sampleModelDir = path.join(projectRoot, "SampleSuperStoreAnalysis.SemanticModel");
const sandboxRoot = path.join(projectRoot, ".sandbox", "powerbi", sandboxName);
const sandboxImportsDir = path.join(sandboxRoot, "imports");
const sandboxPbip = path.join(sandboxRoot, "SampleSuperStoreAnalysis.pbip");
const sandboxReportDir = path.join(sandboxRoot, "SampleSuperStoreAnalysis.Report");

function logStep(message) {
    process.stdout.write(`[sandbox] ${message}${os.EOL}`);
}

function ensureExists(targetPath) {
    if (!fs.existsSync(targetPath)) {
        throw new Error(`Required path not found: ${targetPath}`);
    }
}

function copyDir(source, destination) {
    fs.cpSync(source, destination, { recursive: true });
}

function removeDir(targetPath) {
    if (fs.existsSync(targetPath)) {
        fs.rmSync(targetPath, { recursive: true, force: true });
    }
}

function run(command, commandArgs, cwd) {
    const result = spawnSync(command, commandArgs, {
        cwd,
        stdio: "inherit",
        shell: process.platform === "win32"
    });

    if (result.status !== 0) {
        throw new Error(`${command} ${commandArgs.join(" ")} failed with exit code ${result.status ?? "unknown"}`);
    }
}

function openPbipIfPossible(pbipPath) {
    if (!openDesktop) {
        return;
    }

    if (process.platform === "win32") {
        const powerBiDesktop = [
            path.join(process.env.ProgramFiles ?? "", "Microsoft Power BI Desktop", "bin", "PBIDesktop.exe"),
            path.join(process.env["ProgramFiles(x86)"] ?? "", "Microsoft Power BI Desktop", "bin", "PBIDesktop.exe"),
            path.join(process.env.LocalAppData ?? "", "Microsoft", "WindowsApps", "PBIDesktop.exe")
        ].find(candidate => candidate && fs.existsSync(candidate));

        if (powerBiDesktop) {
            logStep("Opening Power BI Desktop");
            spawnSync(powerBiDesktop, [pbipPath], { detached: true, stdio: "ignore" });
            return;
        }
    }

    logStep(`Power BI Desktop auto-open is unavailable on ${process.platform}. Open this file manually where supported: ${pbipPath}`);
}

ensureExists(visualRoot);
ensureExists(samplePbip);
ensureExists(sampleReportDir);
ensureExists(sampleModelDir);

if (!skipBuild) {
    logStep("Packaging the custom visual");
    run("npm", ["run", "package"], visualRoot);
}

const pbivizMeta = JSON.parse(fs.readFileSync(path.join(visualRoot, "pbiviz.json"), "utf8"));
const visualGuid = pbivizMeta.visual.guid;
const distDir = path.join(visualRoot, "dist");
const latestPbiviz = fs.readdirSync(distDir)
    .filter(name => name.endsWith(".pbiviz"))
    .map(name => ({
        name,
        fullPath: path.join(distDir, name),
        mtimeMs: fs.statSync(path.join(distDir, name)).mtimeMs
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)[0];

if (!latestPbiviz) {
    throw new Error(`No .pbiviz package found in ${distDir}`);
}

logStep(`Refreshing sandbox folder at ${sandboxRoot}`);
removeDir(sandboxRoot);
fs.mkdirSync(sandboxImportsDir, { recursive: true });

fs.copyFileSync(samplePbip, sandboxPbip);
copyDir(sampleReportDir, sandboxReportDir);
copyDir(sampleModelDir, path.join(sandboxRoot, "SampleSuperStoreAnalysis.SemanticModel"));
fs.copyFileSync(latestPbiviz.fullPath, path.join(sandboxImportsDir, latestPbiviz.name));

const embeddedVisualDir = path.join(sandboxReportDir, "CustomVisuals", visualGuid);
removeDir(embeddedVisualDir);
fs.mkdirSync(embeddedVisualDir, { recursive: true });

logStep(`Updating embedded report visual from ${latestPbiviz.name}`);
execFileSync("tar", ["-xf", latestPbiviz.fullPath, "-C", embeddedVisualDir], { stdio: "inherit" });

const readme = [
    `Power BI sandbox created on ${new Date().toISOString()}`,
    "",
    "Files:",
    `- PBIP project: ${sandboxPbip}`,
    `- Embedded custom visual folder: ${embeddedVisualDir}`,
    `- Importable .pbiviz package: ${path.join(sandboxImportsDir, latestPbiviz.name)}`,
    "",
    "Suggested validation flow:",
    "1. Open the PBIP project in Power BI Desktop or Power BI Service where supported.",
    "2. Confirm the existing Databricks Genie visual loads on the report page.",
    "3. If you want to test a brand new visual instance, import the .pbiviz package from the imports folder.",
    "4. Use a Databricks workspace URL for direct mode, or set API Base URL Override for a local proxy or gateway.",
    "5. Wait for the visual status to show Ready, then run a guided action and a freeform follow-up.",
    "6. Publish from Power BI Desktop or Service after the local smoke test passes.",
    "",
    "Notes:",
    "- This sandbox is disposable and can be recreated by rerunning scripts/new-powerbi-sandbox.mjs.",
    "- Power BI Desktop auto-open is only available on Windows.",
    "- The main project files remain untouched."
].join(os.EOL);

fs.writeFileSync(path.join(sandboxRoot, "README.txt"), readme, "utf8");

logStep("Sandbox ready");
process.stdout.write(os.EOL);
process.stdout.write(`PBIP: ${sandboxPbip}${os.EOL}`);
process.stdout.write(`PBIVIZ: ${path.join(sandboxImportsDir, latestPbiviz.name)}${os.EOL}`);
process.stdout.write(`README: ${path.join(sandboxRoot, "README.txt")}${os.EOL}`);

openPbipIfPossible(sandboxPbip);
