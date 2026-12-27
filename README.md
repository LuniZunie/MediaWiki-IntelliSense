# MediaWiki JavaScript

IntelliSense for MediaWiki gadgets, user scripts and extensions in VS Code. Works on any `.js` file.

## Features

- Types, docs and signatures for `mw`, `OO`, `OO.ui`, jQuery and MediaWiki's jQuery plugins, plus the old globals such as `importScript`.
- `mw.config.get("wgNamespaceNumber")` gives a `number`, `wgPageName` a `string`, and so on.
- Completion inside strings: ResourceLoader modules, `mw.hook` names, `mw.config` keys, user options and portlet IDs.
- Action API parameters that follow the `action` you picked, including `gcm...`-style generator parameters.
- `require("vue")` and `require("@wikimedia/codex")` are typed.
- Deprecated functions are struck through.

## Snippets

`mw-userscript`, `mw-using`, `mw-api-query`, `mw-api-query-all`, `mw-api-edit`, `mw-api-post`, `mw-portlet`, `mw-hook`, `mw-notify`, `mw-ooui-dialog`, `mw-codex`

## Setting

`mediawiki.enable`

- `auto` (default): loads once a file in the project uses `mw`, `OO`, or Codex
- `always`: loads everywhere.
- `never`: off.

## TypeScript 7

Microsoft's TypeScript 7 extension doesn't load language service plugins. If you use it, run **MediaWiki: Add Types to jsconfig.json** once per folder. The paths it writes only work on your computer, so don't commit them.

## Building

```
npm install
npm run build
npm test
npm run package
```

Press F5 in VS Code to try your changes in a second window.

## License

GPL-3.0-or-later; bundles a modified copy of [types-mediawiki](https://github.com/wikimedia-gadgets/types-mediawiki).
