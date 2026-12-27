"use strict";

const { test, before, after } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const Server = require("./server.js");

const probe = process.env.PROBE ?? fs.mkdtempSync(path.join(os.tmpdir(), "mw-probe-"));
let server, dir, n = 0;

const file = (function (name = "test.js") {
    const ret = path.join(dir, `p${n++}`, name);
    fs.mkdirSync(path.dirname(ret), { recursive: true });

    return ret;
});

const has = (function (arr, ...names) {
    for (const name of names) assert.ok(arr.includes(name), `missing ${name} in [${arr.slice(0, 20).join(", ")}] (${arr.length})`);
});

before(() => {
    if (!process.env.PROBE) {
        fs.mkdirSync(path.join(probe, "node_modules"));
        fs.cpSync(path.join(__dirname, "..", "plugin"), path.join(probe, "node_modules", "mediawiki-typescript-plugin"), { recursive: true });
    }
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "mw-test-"));
    server = new Server(probe);
    server.send("configure", { preferences: { includeCompletionsForModuleExports: true } });
});

after(() => server.close());

const completions = {
    "mw members": [ "mw.|", [ "config", "loader", "util", "Api", "hook", "Title", "notify", "user" ] ],
    "config keys": [ "mw.config.get(\"|\");", [ "wgPageName", "wgNamespaceNumber", "wgUserGroups" ] ],
    "hook names": [ "mw.hook(\"|\");", [ "wikipage.content", "postEdit" ] ],
    "module names": [ "mw.loader.using(\"|\");", [ "mediawiki.api", "oojs-ui-core", "@wikimedia/codex", "ext.wikiEditor" ] ],
    "module names in arrays": [ "mw.loader.using([ \"mediawiki.util\", \"|\" ]);", [ "mediawiki.api", "vue" ] ],
    "portlets": [ "mw.util.addPortletLink(\"|\", \"#\", \"x\");", [ "p-tb", "p-cactions" ] ],
    "user options": [ "mw.user.options.get(\"|\");", [ "skin", "gender" ] ],
    "api actions": [ "new mw.Api().get({ action: \"|\" });", [ "query", "parse", "edit" ] ],
    "api edit params": [ "new mw.Api().postWithToken(\"csrf\", { action: \"edit\", | });", [ "title", "summary", "minor", "basetimestamp" ] ],
    "api query params": [ "new mw.Api().get({ action: \"query\", list: \"categorymembers\", | });", [ "cmtitle", "rvprop", "titles", "gcmtitle" ] ],
    "api query list": [ "new mw.Api().get({ action: \"query\", list: \"|\" });", [ "categorymembers", "usercontribs" ] ],
    "api query prop array": [ "new mw.Api().get({ action: \"query\", prop: [ \"|\" ] });", [ "revisions", "info" ] ],
    "api submodule values": [ "new mw.Api().get({ action: \"query\", rvprop: \"|\" });", [ "content", "ids" ] ],
    "jquery plugins": [ "mw.x; $(\"#a\").|", [ "textSelection", "makeCollapsible", "addClass" ] ],
    "ooui": [ "OO.ui.|", [ "ProcessDialog", "ButtonWidget", "WindowManager" ] ],
    "ooui config": [ "new OO.ui.ButtonWidget({ | });", [ "label", "icon", "flags" ] ],
    "codex via using": [ "mw.loader.using(\"@wikimedia/codex\").then(require => {\n    const codex = require(\"@wikimedia/codex\");\n    codex.|\n});", [ "CdxButton", "CdxDialog" ] ],
    "vue via using": [ "mw.loader.using(\"vue\").then(require => {\n    require(\"vue\").|\n});", [ "createMwApp", "ref" ] ],
    "top-level require": [ "const { ref } = require(\"vue\"), util = require(\"mediawiki.util\");\nmw.x;\nutil.|", [ "addPortletLink", "getParamValue" ] ],
    "legacy globals": [ "mw.x; imp|", [ "importScript", "importStylesheet" ] ]
};

for (const name in completions) test(`completes ${name}`, async () => {
    const [ text, names ] = completions[name];
    has(await server.complete(file(), text), ...names);
});

test("hover shows types and docs", async () => {
    assert.match(await server.hover(file(), "const page = mw.config.get(\"wgPageName\");\npa|ge;"), /page: string/);
    assert.match(await server.hover(file(), "const id = mw.config.get(\"wgNamespaceNumber\");\ni|d;"), /id: number/);
});

test("turns on while typing", async () => {
    const name = file();
    assert.deepEqual((await server.complete(name, "const x = 1;\nx.|")).includes("toFixed"), true);
    assert.equal((await server.complete(name, "|")).includes("mw"), false);
    server.send("change", { file: name, line: 1, offset: 1, endLine: 1, endOffset: 1, insertString: "mw." });
    const ret = await server.request("completionInfo", { file: name, line: 1, offset: 4 });
    has(ret.body.entries.map(x => x.name), "config", "loader");
});

test("stays out of unrelated projects", async () => {
    assert.equal((await server.complete(file(), "const fs = require(\"fs\");\n|")).includes("OO"), false);
});

test("does not offer auto-imports from the bundled types", async () => {
    const list = (await server.at("completionInfo", file(), "import x from \"./x.js\";\nmw.x;\nCdxBut|", { includeExternalModuleExports: true }))?.entries ?? [ ];
    assert.equal(list.some(x => x.name === "CdxButton"), false);
});

test("reports real mistakes only with checkJs", async () => {
    const name = file(), text = "// @ts-check\nconst api = new mw.Api();\napi.get({ action: \"query\", prop: [ \"revisions\" ], rvprop: \"content\", titles: \"A\", customparam: 1 });\napi.postWithEditToken({ action: \"edit\", title: \"A\", text: \"b\", minor: true });\napi.get({ action: \"myextension\", foo: \"bar\" });\nmw.loader.using([ \"ext.gadget.mine\" ]);\nmw.util.addPortletLink(\"p-custom\", \"#\", \"x\");\nmw.user.options.get(\"userjs-mine\");\nmw.config.get(\"wgNope\");\nmw.notifyy(\"a\");\n";
    server.send("open", { file: name, fileContent: text, projectRootPath: path.dirname(name) });
    const ret = (await server.request("semanticDiagnosticsSync", { file: name })).body;
    assert.deepEqual(ret.map(x => x.start.line), [ 10 ], JSON.stringify(ret, null, 1));
});

test("settings: never and always", async () => {
    const name = file();
    server.configure("never");
    assert.equal((await server.complete(name, "mw.x;\n|")).includes("OO"), false);
    server.configure("always");
    has(await server.complete(file(), "|"), "mw", "OO");
    server.configure("auto");
});

test("reuses types a project already has", async () => {
    const name = file(), base = path.dirname(name), own = path.join(base, "node_modules", "types-mediawiki");
    fs.mkdirSync(own, { recursive: true });
    fs.writeFileSync(path.join(own, "index.d.ts"), "declare const mw: { mine: number };\n");
    fs.writeFileSync(path.join(base, "jsconfig.json"), JSON.stringify({ include: [ "*.js", "node_modules/types-mediawiki/index.d.ts" ] }));
    fs.writeFileSync(name, "mw.");
    assert.deepEqual((await server.complete(name, "mw.|")).filter(x => x === "mine" || x === "loader"), [ "mine" ]);
});
