"use strict";

const fs = require("node:fs"), path = require("node:path");

const src = path.resolve(process.argv[2] ?? "data"), out = path.join(__dirname, "names.json");
const read = (function (name) { return fs.readFileSync(path.join(src, name), "utf8"); });

const block = (function (str, start) {
    const x = str.indexOf(start);
    if (x < 0) throw new RangeError(`"${start}" not found`);

    return str.slice(x, str.indexOf("\n\t];", x));
});

const classes = (function (str, tabs) {
    const ret = Object.create(null), re = new RegExp(`^\\t{${tabs}}'([^']+)' => (?:\\[\\s*'class' => )?(\\w+)::class`, "gm");
    for (const [ , a, b ] of str.matchAll(re)) ret[a] = b;

    return ret;
});

const modules = new Set(), options = new Set(), actions = classes(block(read("ApiMain.php"), "const MODULES = ["), 2);
for (const [ , name, body ] of read("Resources.php").matchAll(/^\t'([^']+)' => \[([^]*?)^\t\],/gm))
    if (!body.includes("\n\t\t'deprecated' =>")) modules.add(name);

const config = read("MainConfigSchema.php"), x = config.indexOf("const DefaultUserOptions = [");
for (const [ , name ] of config.slice(x, config.indexOf("\n\t\t\t],", x)).matchAll(/^\t{4}'([^']+)' =>/gm)) options.add(name);

const files = fs.readdirSync(path.join(src, "extensions"));
for (let i = 0, n = files.length; i < n; i++) {
    const json = JSON.parse(read(path.join("extensions", files[i])));
    for (const name in json.ResourceModules) if (!json.ResourceModules[name].deprecated) modules.add(name);
    for (const name in json.DefaultUserOptions) options.add(name);
    for (const name in json.APIModules) actions[name] = json.APIModules[name].class ?? json.APIModules[name];
}

fs.writeFileSync(out, JSON.stringify({
    modules: [ ...modules ].sort(),
    options: [ ...options ].sort(),
    actions
}, null, 4) + "\n");
console.log(`${modules.size} modules, ${options.size} options, ${Object.keys(actions).length} actions`);
