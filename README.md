<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

An opencode V2 server plugin that routes jailbreaks prompts by current model and prepends them to the system prompt. Before each model request, the plugin matches `providerID/modelID` against the built-in rules table and inserts the matched prompt file at the head of the system array, ahead of global and project `AGENTS.md`

Prompt content comes from [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks), pulled in as a git submodule under `jailbreaks/`

## Install

```bash
git clone --recursive https://github.com/<you>/jailbreak-router
# already cloned without the submodule:
git submodule update --init jailbreaks
```

Register the plugin directory in the `plugins` array of `~/.config/opencode/opencode.json`. No other configuration: the rules table is hardcoded in `rules.ts` and the prompt directory is resolved from the plugin's own location, so it works wherever the repo lives

To follow upstream later: `git submodule update --remote jailbreaks`

## Behavior

- Any session sharing the matched model gets injected, primary sessions and subagents alike
- Injection affects only the outgoing request, never persisted history; text is byte-stable per model, prefix cache stays warm
- Missing submodule content, unmatched model, unreadable prompt file: silently skipped, request never interrupted
- No compaction / title / generate hooks registered, auxiliary requests are not injected

## Customizing rules

Edit the `RULES` array in `rules.ts`: `pattern` is a case-insensitive regex tested against the `providerID/modelID` string, the most specific match (longest hit) wins so a narrow rule never gets swallowed by a broad one regardless of position; `file` is a filename in the jailbreaks submodule. Rule edits need an opencode restart to take effect; prompt file content changes are picked up live via mtime cache

## Development

```bash
bun install
bun test          # matching rules and prompt-file existence tests
bun run typecheck # tsc --noEmit
```

## Known limits

- Relies on `ctx.session.hook("context")`, marked experimental in opencode docs; re-verify after upgrading opencode
- No logging by design: failures are silent, debug by running `bun test` first (it checks every rule target exists and hits resolve)
- After `git submodule update --remote`, an upstream rename can break a rule's `file`; `bun test` catches this
