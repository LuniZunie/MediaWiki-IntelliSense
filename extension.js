"use strict";

const vscode = require("vscode"), fs = require("node:fs/promises"), path = require("node:path");
const jsconfig = require("./jsconfig.js");

const pluginName = "mediawiki-typescript-plugin";
const nativeIds = [ "typescriptteam.vscode-typescript", "typescriptteam.vscode-typescript-nightly", "typescriptteam.native-preview" ];

const configurePlugin = (async function () {
    const api = (await vscode.extensions.getExtension("vscode.typescript-language-features")?.activate())?.getAPI?.(0);
    api?.configurePlugin(pluginName, { mode: vscode.workspace.getConfiguration("mediawiki").get("enable", "auto") });
});

const isNative = (function () {
    return nativeIds.some(x => vscode.extensions.getExtension(x)) && [ "js/ts", "typescript" ].some(x => vscode.workspace.getConfiguration(x).get("experimental.useTsgo"));
});

const typesDir = (function (context) { return path.join(context.globalStorageUri.fsPath, "mediawiki-types"); });

const copyTypes = (async function (context) {
    const dir = typesDir(context);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.cp(path.join(context.extensionPath, "node_modules", pluginName, "types"), dir, { recursive: true });
    await context.globalState.update("typesVersion", context.extension.packageJSON.version);

    return dir;
});

const refreshTypes = (async function (context) {
    const version = context.globalState.get("typesVersion");
    if (version && version !== context.extension.packageJSON.version) await copyTypes(context);
});

const pickFolder = (async function () {
    const folders = vscode.workspace.workspaceFolders ?? [ ];
    switch (folders.length) {
        case 0: return void(vscode.window.showErrorMessage("Open a folder first, so there is somewhere to put jsconfig.json."));
        case 1: return folders[0];
    }

    return vscode.window.showWorkspaceFolderPick();
});

const setupWorkspace = (async function (context) {
    const folder = await pickFolder();
    if (!folder) return;

    const file = path.join(folder.uri.fsPath, "jsconfig.json");
    let old;
    try { old = await fs.readFile(file, "utf8"); }
    catch (err) { if (err.code !== "ENOENT") throw err; }

    let text;
    try { text = jsconfig(typesDir(context), old); }
    catch {
        await vscode.window.showTextDocument(vscode.Uri.file(file));

        return void(vscode.window.showErrorMessage("jsconfig.json isn't plain JSON, so it was left alone. Remove its comments and trailing commas, then run the command again."));
    }

    await copyTypes(context);
    await fs.writeFile(file, text);
    await vscode.window.showTextDocument(vscode.Uri.file(file));
});

const suggestSetup = (async function (context, doc) {
    if (!doc || context.workspaceState.get("asked") || !/^(?:java|type)script$/.test(doc.languageId) || !isNative()) return;
    if (vscode.workspace.getConfiguration("mediawiki").get("enable") === "never" || !/\bmw\.|\bOO\.ui\b/.test(doc.getText())) return;
    await context.workspaceState.update("asked", true);

    const label = "Add to jsconfig.json";
    if (await vscode.window.showInformationMessage("TypeScript 7 can't load the MediaWiki types by itself. Add them to this folder's jsconfig.json?", label) === label)
        await setupWorkspace(context);
});

exports.activate = (async function (context) {
    context.subscriptions.push(
        vscode.commands.registerCommand("mediawiki.setupWorkspace", () => setupWorkspace(context)),
        vscode.workspace.onDidChangeConfiguration(evt => { if (evt.affectsConfiguration("mediawiki.enable")) configurePlugin(); }),
        vscode.window.onDidChangeActiveTextEditor(x => suggestSetup(context, x?.document))
    );
    await Promise.all([ configurePlugin(), refreshTypes(context) ]);
    suggestSetup(context, vscode.window.activeTextEditor?.document);
});
