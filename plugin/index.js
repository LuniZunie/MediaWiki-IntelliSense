"use strict";

const path = require("node:path");

const signal = /\b(?:mw|mediaWiki|OO|importScript|importStylesheet)\b|@wikimedia\/codex/;
const existing = /[\\/](?:types-mediawiki|mediawiki-types)[\\/]/;
const maxSize = 2_000_000;

module.exports = (function ({ typescript: ts }) {
    const types = ts.server.toNormalizedPath(path.join(__dirname, "types")), entry = `${types}/index.d.ts`;
    const bundled = new Map([
        [ "vue", "node_modules/vue/dist/vue.d.ts" ],
        [ "@wikimedia/codex", "node_modules/@wikimedia/codex/dist/types/lib.d.ts" ],
        [ "mediawiki.util", "modules/mediawiki.util.d.ts" ],
        [ "mediawiki.cookie", "modules/mediawiki.cookie.d.ts" ]
    ].map(([ name, file ]) => [ name, { resolvedFileName: `${types}/${file}`, extension: ts.Extension.Dts, isExternalLibraryImport: true } ]));
    let mode = "auto", project;

    const create = (function (info) {
        const { languageService, languageServiceHost: host } = info, versions = new Map();
        const getNames = host.getScriptFileNames.bind(host), resolve = host.resolveModuleNameLiterals?.bind(host);
        let found = false;
        project = info.project;
        mode = info.config?.mode ?? mode;

        const uses = (function (name) {
            if (name.endsWith(".d.ts") || name.includes("/node_modules/")) return false;
            const file = project.getScriptInfo(name);
            if (!file) return false;
            const version = file.getLatestVersion();
            if (versions.get(name) === version) return false;
            versions.set(name, version);
            const text = file.getSnapshot(), len = text.getLength();

            return len < maxSize && signal.test(text.getText(0, len));
        });

        const active = (function (names) {
            if (mode === "never" || project.getCompilationSettings().types?.includes("types-mediawiki")) return false;
            for (let i = 0, n = names.length; i < n; i++)
                if (existing.test(names[i])) return false;
            if (found || mode === "always") return true;
            for (let i = 0, n = names.length; i < n; i++)
                if (uses(names[i])) {
                    versions.clear();

                    return found = true;
                }

            return false;
        });

        host.getScriptFileNames = (function () {
            const names = getNames();

            return active(names) ? [ ...names, entry ] : names;
        });

        if (resolve) host.resolveModuleNameLiterals = (function (literals, ...args) {
            const ret = resolve(literals, ...args);
            if (!active(getNames())) return ret;

            return ret.map((x, i) => {
                const resolvedModule = x.resolvedModule ? undefined : bundled.get(literals[i].text);

                return resolvedModule ? { ...x, resolvedModule } : x;
            });
        });

        const proxy = Object.create(null);
        for (const key of Object.keys(languageService)) proxy[key] = (...args) => languageService[key](...args);
        proxy.getCompletionsAtPosition = (function (...args) {
            const ret = languageService.getCompletionsAtPosition(...args);
            if (ret) ret.entries = ret.entries.filter(x => !x.data?.fileName?.startsWith(types));

            return ret;
        });

        return proxy;
    });

    const onConfigurationChanged = (function (config) {
        const next = config?.mode ?? "auto";
        if (next === mode) return;
        mode = next;
        project?.markAsDirty();
        project?.refreshDiagnostics();
    });

    return { create, onConfigurationChanged };
});
