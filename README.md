<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

An opencode V2 server plugin that routes jailbreaks prompts by current model and prepends them to the system prompt. Before each model request, the plugin matches `providerID/modelID` against the built-in rules table and inserts the matched prompt file at the head of the system array, ahead of global and project `AGENTS.md`

Prompt content comes from [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks), pulled in as a git submodule under `jailbreaks/`. Upstream organizes prompts into vendor subdirectories; rule `file` values are plain basenames resolved through a recursive basename index, so directory moves upstream never break a rule

## Install

```bash
git clone --recursive https://github.com/sglwsjxh/opencode-jailbreak-router
# already cloned without the submodule:
git submodule update --init jailbreaks
```

Register the repository directory in the `plugins` array of `~/.config/opencode/opencode.json`:

```jsonc
{
  "plugins": ["C:/path/to/jailbreak-router"]
}
```

No other configuration: the rules table is hardcoded in `rules/rules.ts` and the prompt directory is resolved from the plugin's own location, so it works wherever the repo lives

To follow upstream later: `git submodule update --remote jailbreaks`

## Behavior

- Any session sharing the matched model gets injected, primary sessions and subagents alike
- Injection affects only the outgoing request, never persisted history; text is byte-stable per model, prefix cache stays warm
- Missing submodule content, unmatched model, unreadable prompt file: silently skipped, request never interrupted
- The basename index is built once per process; after any submodule content update — new files, directory moves, renames — restart opencode to re-resolve paths
- No compaction / title / generate hooks registered, auxiliary requests are not injected

## Customizing rules

Edit the `RULES` array in `rules/rules.ts`. `pattern` is a case-insensitive regex tested against the `providerID/modelID` string. The table is a claim list: the first row that matches claims the model, so narrow version rows come first within a family and a broad family fallback row comes last. Adding a specific version file means inserting its narrow row before the family fallback; appending to the table end has no effect

```ts
{ pattern: "kimi[-_.]?k3[.-]?1", file: "kimik3.1.md" },   // narrow first
{ pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" },
{ pattern: "kimi", file: "kimi-k3-agents.md" },           // family fallback
```

Rule edits need an opencode restart to take effect; prompt file content changes are picked up live via mtime cache

## Development

```bash
bun install
bun test          # rule-file existence, claim order, byte stability
bun run typecheck # tsc --noEmit
```

## Known limits

- Relies on `ctx.session.hook("context")`, marked experimental in opencode docs; re-verify after upgrading opencode
- No logging by design: failures are silent, debug by running `bun test` first (it checks every rule target exists and hits resolve)
- After `git submodule update --remote`, an upstream basename rename can break a rule's `file`; `bun test` catches this
