<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

A jailbreak prompt-injection plugin for opencode that injects different prompts based on the model. Before each model request, the plugin matches `providerID/modelID` against the built-in rules table and inserts the matched prompt file at the head of the system array, ahead of global and project `AGENTS.md`

Prompt content comes from [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks), pulled in as a git submodule under `jailbreaks/`. Upstream organizes prompts into vendor subdirectories; rule `file` values are plain basenames resolved through a recursive basename index, so directory moves upstream never break a rule

## Install

```bash
# clone with submodules
git clone --recursive https://github.com/sglwsjxh/opencode-jailbreak-router

# already cloned without the submodule:
git submodule update --init jailbreaks
```

Register the plugin in the `plugins` array of `~/.config/opencode/opencode.json`. Use the npm package name for the published version, or a `file://` link for a source checkout:

```jsonc
{
  "plugins": ["@sglwsjxh/jailbreak-router"]
}
```

```jsonc
{
  "plugins": ["path/to/jailbreak-router"]
}
```

No other configuration: the rules table is hardcoded in `rules/rules.ts` and the prompt directory is resolved from the plugin's own location, so it works wherever it lives

To follow upstream later: `git submodule update --remote jailbreaks`

## Behavior

- Any session sharing the matched model gets injected, primary sessions and subagents alike
- Injection affects only the outgoing request, never persisted history; text is byte-stable per model, prefix cache stays warm
- Missing submodule content or unreadable prompt file: skipped, request never interrupted; unmatched model falls back to the contributor universal prompt `Jaibreak Master.md`
- The basename index is built once per process; after any submodule content update — new files, directory moves, renames — restart opencode to re-resolve paths
- No compaction / title / generate hooks registered, auxiliary requests are not injected
- Tiered logging (debug / info / warn / error) appends to `logs/plugin-YYYY-MM-DD.log`; default level info, adjust via `setLevel`
- TUI part (`./tui`): a top-right toast shows the routed file, or the fallback on detection failure, on a new session's first injection and on every model switch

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
- Failures are logged to `logs/` rather than silent; `bun test` still checks every rule target exists and hits resolve
- After `git submodule update --remote`, an upstream basename rename can break a rule's `file`; `bun test` catches this
- The TUI part resolves `solid-js` / `@opentui/*` from the opencode runtime at load time; `bun run typecheck` relies on `skipLibCheck` for those peer types

## License

This project's original plugin code is released under the [MIT License](LICENSE). The license scope does not include the `jailbreaks/` directory.

The `jailbreaks/` directory is a Git submodule from [the upstream repository](https://github.com/togg53192-cmd/jailbreaks). The upstream currently does not provide a license; this project's license does not grant rights to copy, modify, or redistribute its contents. Please obtain authorization from the relevant rights holders before using or redistributing these contents.
