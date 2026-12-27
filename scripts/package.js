"use strict";

const fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");

const root = path.join(__dirname, ".."), stage = path.join(root, "stage"), name = "mediawiki-typescript-plugin";
const json = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")), { version } = JSON.parse(fs.readFileSync(path.join(root, "plugin", "package.json"), "utf8"));

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage);
for (const file of [ "extension.js", "jsconfig.js", "icon.png", "README.md", "LICENSE", "snippets" ]) fs.cpSync(path.join(root, file), path.join(stage, file), { recursive: true });
fs.cpSync(path.join(root, "plugin"), path.join(stage, "node_modules", name), { recursive: true });

delete json.devDependencies;
delete json.scripts;
json.dependencies = { [name]: version };
fs.writeFileSync(path.join(stage, "package.json"), JSON.stringify(json, null, 4) + "\n");
execFileSync(process.execPath, [ path.join(root, "node_modules", "@vscode", "vsce", "vsce"), "package", "--allow-missing-repository", "--out", path.join(root, `${json.name}-${json.version}.vsix`) ], { cwd: stage, stdio: "inherit" });
fs.rmSync(stage, { recursive: true });
