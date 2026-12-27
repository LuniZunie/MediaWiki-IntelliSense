"use strict";

const { test, before, after } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const Server = require("./server.js"), snippets = require("../snippets/javascript.json");

const expand = (function (body) {
    let str = [ body ].flat().join("\n"), old;
    do {
        old = str;
        str = str.replace(/\$\{\d+\|([^,|]*)[^}]*\|\}/g, "$1").replace(/(?<!\\)\$\{\d+:((?:\\\$|[^{}$]|\{[^{}]*\})*)\}/g, "$1");
    } while (str !== old);

    return str.replace(/(?<!\\)\$\d/g, "").replaceAll("\\$", "$");
});

module.exports = expand;
const strict = new Set([ 2531, 2532, 7006 ]);
let server, dir;

before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "mw-snip-"));
    const probe = process.env.PROBE ?? path.join(dir, "probe");
    if (!process.env.PROBE) fs.cpSync(path.join(__dirname, "..", "plugin"), path.join(probe, "node_modules", "mediawiki-typescript-plugin"), { recursive: true });
    server = new Server(probe);
});

after(() => server.close());

let n = 0;
for (const name in snippets) test(`snippet type-checks: ${name}`, async () => {
    const file = path.join(dir, `s${n++}`, "a.js"), body = expand(snippets[name].body);
    server.send("open", { file, fileContent: `// @ts-check\n(async () => {\nmw;\n${body}\n})();\n`, projectRootPath: path.dirname(file) });
    const syntax = (await server.request("syntacticDiagnosticsSync", { file })).body, types = (await server.request("semanticDiagnosticsSync", { file })).body;
    assert.deepEqual([ ...syntax, ...types.filter(x => !strict.has(x.code)) ].map(x => `${x.start.line}: ${x.text}`), [ ], body);
});
