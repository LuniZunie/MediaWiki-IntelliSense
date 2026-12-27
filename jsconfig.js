"use strict";

module.exports = (function (dir, old) {
    const root = dir.replaceAll("\\", "/"), entry = `${root}/index.d.ts`, ret = old?.trim() ? JSON.parse(old) : { };
    if (!ret || typeof ret !== "object" || Array.isArray(ret)) throw new TypeError("jsconfig.json must contain an object");

    const include = (ret.include ?? (ret.files ? [ ] : [ "**/*" ])).filter(x => !x.endsWith("/mediawiki-types/index.d.ts"));
    ret.compilerOptions = {
        target: "ES2022",
        ...ret.compilerOptions,
        paths: {
            ...ret.compilerOptions?.paths,
            "vue": [ `${root}/node_modules/vue/dist/vue.d.ts` ],
            "@wikimedia/codex": [ `${root}/node_modules/@wikimedia/codex/dist/types/lib.d.ts` ],
            "mediawiki.util": [ `${root}/modules/mediawiki.util.d.ts` ],
            "mediawiki.cookie": [ `${root}/modules/mediawiki.cookie.d.ts` ]
        }
    };
    ret.include = [ ...include, entry ];
    ret.exclude ??= [ "node_modules" ];

    return JSON.stringify(ret, null, 4) + "\n";
});
