"use strict";

const { spawn } = require("node:child_process"), path = require("node:path");

const root = path.join(__dirname, "..");

module.exports = class Server {
    #child;
    #seq = 0;
    #pending = new Map();
    #buffer = Buffer.alloc(0);

    constructor (probe = root) {
        this.#child = spawn(process.execPath, [
            path.join(root, "node_modules", "typescript", "lib", "tsserver.js"),
            "--globalPlugins", "mediawiki-typescript-plugin", "--pluginProbeLocations", probe,
            "--allowLocalPluginLoads", "--disableAutomaticTypingAcquisition", "--useInferredProjectPerProjectRoot"
        ], { stdio: [ "pipe", "pipe", "inherit" ] });
        this.#child.stdout.on("data", x => this.#read(x));
    }

    #read (chunk) {
        this.#buffer = Buffer.concat([ this.#buffer, chunk ]);
        for (;;) {
            const x = this.#buffer.indexOf("\r\n\r\n");
            if (x < 0) return;
            const len = Number(/Content-Length: (\d+)/.exec(this.#buffer.subarray(0, x))[1]), end = x + 4 + len;
            if (this.#buffer.length < end) return;
            const msg = JSON.parse(this.#buffer.subarray(x + 4, end));
            this.#buffer = this.#buffer.subarray(end);
            if (msg.type === "response") {
                this.#pending.get(msg.request_seq)?.(msg);
                this.#pending.delete(msg.request_seq);
            }
        }
    }

    send (command, args) {
        this.#child.stdin.write(JSON.stringify({ seq: ++this.#seq, type: "request", command, arguments: args }) + "\n");
    }

    request (command, args) {
        return new Promise(res => {
            this.#pending.set(this.#seq + 1, res);
            this.send(command, args);
        });
    }

    async at (command, file, text, extra) {
        const x = text.indexOf("|"), code = text.slice(0, x) + text.slice(x + 1), before = text.slice(0, x).split("\n");
        this.send("open", { file, fileContent: code, projectRootPath: path.dirname(file) });

        return (await this.request(command, { file, line: before.length, offset: before.at(-1).length + 1, ...extra })).body;
    }

    async complete (file, text) {
        const ret = await this.at("completionInfo", file, text, { includeExternalModuleExports: true });

        return ret?.entries.map(x => x.name) ?? [ ];
    }

    async hover (file, text) { return (await this.at("quickinfo", file, text))?.displayString ?? ""; }

    configure (mode) { return this.send("configurePlugin", { pluginName: "mediawiki-typescript-plugin", configuration: { mode } }); }

    close () { this.#child.kill(); }
};
