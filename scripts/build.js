"use strict";

const fs = require("node:fs"), path = require("node:path");

const root = path.join(__dirname, ".."), nm = path.join(root, "node_modules"), out = path.join(root, "plugin", "types"), lib = path.join(out, "node_modules");
const { modules, options, actions } = require("./names.json");

const union = (function (arr) { return arr.map(x => JSON.stringify(x)).join(" | "); });

const copy = (function (name, dir = "") {
    const from = path.join(nm, name), json = JSON.parse(fs.readFileSync(path.join(from, "package.json"), "utf8")), to = path.join(lib, name);
    fs.cpSync(path.join(from, dir), path.join(to, dir), {
        recursive: true,
        filter: x => !x.slice(from.length).includes("node_modules") && (fs.statSync(x).isDirectory() || x.endsWith(".d.ts") || /^LICEN[CS]E/i.test(path.basename(x)))
    });
    const license = fs.readdirSync(from).find(x => /^LICEN[CS]E/i.test(x));
    if (license) fs.copyFileSync(path.join(from, license), path.join(to, license));

    let types = json.types ?? json.typings ?? "index.d.ts";
    if (!fs.existsSync(path.join(to, types))) throw new RangeError(`${name} has no types at ${types}`);
    fs.writeFileSync(path.join(to, "package.json"), JSON.stringify({ name, version: json.version, license: json.license, types }, null, 4) + "\n");
});

const patch = (function (file, pairs) {
    const name = path.join(lib, file);
    let str = fs.readFileSync(name, "utf8");
    for (let i = 0, n = pairs.length; i < n; i++) {
        const [ a, b, count ] = pairs[i], parts = str.split(a);
        if (parts.length - 1 !== count) throw new RangeError(`${file}: expected ${count} of "${a}", found ${parts.length - 1}`);
        str = parts.join(b);
    }
    fs.writeFileSync(name, str);
});

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(lib, { recursive: true });

copy("types-mediawiki");
copy("types-mediawiki-api");
copy("@types/jquery");
copy("@types/sizzle");
copy("@types/oojs");
copy("@types/oojs-ui");
copy("vue", "dist");
copy("@vue/runtime-dom", "dist");
copy("@vue/runtime-core", "dist");
copy("@vue/reactivity", "dist");
copy("@vue/shared", "dist");
copy("csstype");
copy("@wikimedia/codex", "dist/types");
copy("@wikimedia/codex-icons", "dist/types");

const api = fs.readFileSync(path.join(lib, "types-mediawiki-api", "index.d.ts"), "utf8");
const known = new Set(Array.from(api.matchAll(/^export interface (\w+)/gm), x => x[1]));
const queries = [ ...new Set(Array.from(api.matchAll(/^export interface (\w+)\s+extends ApiQueryParams/gm), x => x[1])) ];

const params = (function (name) {
    const parts = name.replace(/^\\?MediaWiki\\/, "").replace(/^Extensions?\\/, "").split("\\"), base = parts.at(-1);
    const all = [ parts.join(""), base, parts[0] + base, parts.filter(x => x !== "Api").join("") ];

    return all.map(x => `${x.replaceAll("ApiApi", "Api")}Params`).find(x => known.has(x)) ?? "ApiParams";
});

const names = Object.keys(actions).filter(x => x !== "query").sort(), missing = [ ], lines = [ ], used = new Set([ "ApiParams", "ApiQueryParams", "UnknownApiParams", ...queries ]);
for (let i = 0, n = names.length; i < n; i++) {
    const type = params(actions[names[i]]);
    if (type === "ApiParams") missing.push(names[i]);
    used.add(type);
    lines.push(`    ${JSON.stringify(names[i])}: ${type};`);
}

fs.writeFileSync(path.join(lib, "types-mediawiki", "mw", "names.d.ts"), `import {
${[ ...used ].sort().map(x => `    ${x},`).join("\n")}
} from "types-mediawiki-api";

type Loose = string & {};

export type ModuleName = ${union(modules)} | Loose;

export type UserOptionName = ${union(options)};

export type UserOptions = { [K in UserOptionName]?: any };

export type PortletId = ${union([ "p-tb", "p-cactions", "p-views", "p-personal", "p-navigation", "p-associated-pages", "p-namespaces", "p-variants", "p-lang", "p-search", "p-interaction", "p-dock-bottom" ])} | Loose;

type Clean<T> = { [K in keyof T as string extends K ? never : K]: T[K] };
type Generator<T> = { [K in keyof T as string extends K ? never : K extends keyof Clean<ApiQueryParams> ? never : \`g\${K & string}\`]?: T[K] };

interface ActionParams {
${lines.join("\n")}
}

type QueryModules = ${queries.map(x => `Partial<Clean<${x}>>`).join("\n    & ")};
type Query = { action: "query" } & QueryModules & Generator<QueryModules>;
type Action = { [K in keyof ActionParams]: { action: K } & Clean<Omit<Clean<ActionParams[K]>, "action">> }[keyof ActionParams];

export type KnownApiParams = Query | Action;

export type RequestParams = KnownApiParams | (UnknownApiParams & { action?: "query" | keyof ActionParams | Loose });
`);

patch("types-mediawiki/mw/loader.d.ts", [
    [ "interface ModuleRequire {", `import { ModuleName } from "./names";

export interface ModuleRequire {
    (moduleName: "vue"): typeof import("vue");
    (moduleName: "@wikimedia/codex"): typeof import("@wikimedia/codex");
    (moduleName: "mediawiki.util"): typeof mw.util;
    (moduleName: "mediawiki.cookie"): typeof mw.cookie;`, 1 ],
    [ "(moduleName: string): any;", "(moduleName: ModuleName): any;", 1 ],
    [ "dependencies: string | string[],", "dependencies: ModuleName | ModuleName[],", 1 ],
    [ "function load(modules: string | string[],", "function load(modules: ModuleName | ModuleName[],", 1 ],
    [ "function getState(module: string)", "function getState(module: ModuleName)", 1 ]
]);

patch("types-mediawiki/mw/Api.d.ts", [
    [ "} from \"types-mediawiki-api\";", "} from \"types-mediawiki-api\";\nimport { RequestParams, UserOptionName } from \"./names\";", 1 ],
    [ " extends UnknownApiParams", " extends RequestParams", 1 ],
    [ "parameters: UnknownApiParams", "parameters: RequestParams", 4 ],
    [ "params: UnknownApiParams", "params: RequestParams", 3 ],
    [ "saveOption(name: string,", "saveOption(name: UserOptionName | (string & {}),", 1 ],
    [ "parameters?: UnknownApiParams", "parameters?: Partial<RequestParams>", 1 ]
]);

patch("types-mediawiki/mw/util.d.ts", [
    [ "portletId: string", "portletId: import(\"./names\").PortletId", 5 ]
]);

patch("types-mediawiki/mw/user.d.ts", [
    [ "options: mw.Map;", "options: import(\"./Map\").ExtensibleMap<import(\"./names\").UserOptions>;", 1 ]
]);

patch("@types/oojs-ui/Process.d.ts", [
    [ "JQuery.Promise<void>", "PromiseLike<void>", 2 ]
]);

fs.copyFileSync(path.join(__dirname, "extras.d.ts"), path.join(out, "extras.d.ts"));
fs.mkdirSync(path.join(out, "modules"));
fs.writeFileSync(path.join(out, "modules", "mediawiki.util.d.ts"), "export = mw.util;\n");
fs.writeFileSync(path.join(out, "modules", "mediawiki.cookie.d.ts"), "export = mw.cookie;\n");
fs.writeFileSync(path.join(out, "index.d.ts"), `/// <reference types="jquery" />
/// <reference types="oojs-ui" />
import "types-mediawiki";
import "./extras";
`);
console.log(`${modules.length} modules, ${names.length + 1} actions (${missing.length} without typed parameters), ${queries.length} query modules`);
