<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

Routes jailbreaks prompts by current model and prepends them to the system prompt. Two harnesses share one routing core:

- **opencode** — server plugin, hooks `ctx.session.hook("context")`, injects before every agent-loop request
- **VS Code** — extension registering a `LanguageModelChatProvider`, wraps any OpenAI-compatible upstream, injects before every chat request

The only injection criterion is the model id, matched by regex against the built-in rules table. Sessions, agents and subagents are never considered, every request of a matched model gets injected. Prompt content comes from [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks), pulled in as a git submodule under `jailbreaks/`

## Layout

```text
core/        shared kernel: RULES, matchRule (first match in claim order wins), mtime-cached prompt loading
opencode/    opencode plugin adapter (index.ts)
vscode/      VS Code extension adapter (src/, esbuild bundle)
jailbreaks/  prompt collection, git submodule
```

## Install

```bash
git clone --recursive https://github.com/sglwsjxh/opencode-jailbreak-router
# already cloned without the submodule:
git submodule update --init jailbreaks
```

### opencode

Add the `opencode/` subdirectory to the `plugins` array of `~/.config/opencode/opencode.json`:

```jsonc
{
  "plugins": ["C:/path/to/jailbreak-router/opencode"]
}
```

No other configuration. The rules table is hardcoded in `core/rules.ts` and the prompt directory is resolved from the repo location, so it works wherever the repo lives

### VS Code

Build the vsix, then install it:

```bash
cd vscode
bun install
bun run build          # syncs jailbreaks copy into the extension dir, bundles src into dist/extension.cjs
bunx vsce package
code --install-extension jailbreak-router-vscode-0.1.0.vsix
```

Register your upstreams in VS Code user settings (`%APPDATA%/Code/User/settings.json`):

```jsonc
{
  "jailbreak-router.upstreams": [
    { "id": "ofm", "baseURL": "http://127.0.0.1:18900/v1" }
  ]
}
```

API keys are stored in VS Code SecretStorage. Command palette: **Jailbreak Router: 设置上游 API Key**, or the provider gets prompted on first model discovery. Models appear in the chat model picker after Manage Models → Jailbreak Router → tick the models

Optional `jailbreak-router.rulesDir` overrides the prompt directory (bundled `jailbreaks/` copy by default, `~/` supported)

## Behavior

- Injection prepends a system message ahead of all harness instructions; the outgoing request only, never persisted history, byte-stable per model so prefix cache stays warm
- Rules edit takes effect after restart; prompt file content changes are picked up live via mtime cache
- Unmatched model, missing prompt file, broken rules: silently skipped, request never interrupted
- Upstream updates flow with `git submodule update --remote jailbreaks` and take effect live

## Customizing rules

Edit the `RULES` array in `core/rules.ts`: `pattern` is a case-insensitive regex tested against `providerID/modelID` (opencode) or the bare model id (VS Code); array order is claim order, the first matching row wins. Rows are grouped by family with narrow version rows before the broad fallback row that closes each family — every family with a prompt file always injects something, an unknown future version falls back to the newest known prompt of its family; families with no prompt source (e.g. MiniMax) get no row and no injection. A new narrow row appended after its family fallback never fires. `file` is a filename in the jailbreaks submodule. `bun test` checks every rule target exists

## Development

```bash
bun install
bun test              # core rules + vscode convert/inject unit tests
bun run typecheck     # root tsc; vscode/ has its own tsconfig
```

## Known limits

- opencode: relies on `ctx.session.hook("context")`, marked experimental in opencode docs, re-verify after upgrading
- VS Code: the provider API is stable since VS Code 1.104, models from other extensions (copilot built-ins included) cannot be intercepted, only upstreams routed through this extension are covered
- VS Code: reasoning effort has no native picker integration, upstream default is used
- Upstream rename can break a rule target, `bun test` catches it
