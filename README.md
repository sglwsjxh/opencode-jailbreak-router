<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

An opencode V2 server plugin that routes jailbreaks prompts by current model and prepends them to the system prompt. Before each primary-session model request, the plugin matches `providerID/modelID` against the rules table and inserts the matched prompt file at the head of the system array, ahead of global and project `AGENTS.md`

Prompt content comes from [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks), pulled in as a git submodule under `jailbreaks/`

## Install

```bash
git clone --recursive https://github.com/<you>/jailbreak-router
# already cloned without the submodule:
git submodule update --init jailbreaks
```

Point the `repo` field in the rule file at the plugin's own `jailbreaks` directory (absolute path), then register the plugin directory in `~/.config/opencode/opencode.json` plugins

To follow upstream later: `git submodule update --remote jailbreaks`

## Usage

Rule file at `~/.config/opencode/jailbreak-router.json`:

```jsonc
{
  "repo": "C:/Users/you/code/opencode-plugins/jailbreak-router/jailbreaks",
  "rules": [
    { "pattern": "kimi[-_.]?k3", "file": "kimi-k3-agents.md" },
    { "pattern": "qwen[-_.]?3\\.?8|qfmodel", "file": "qwen-3.8.md", "position": "tail" },
    { "pattern": "glm[-_.]?5[.-]?3", "file": "glm5-3opencode.md", "agents": ["oracle"] }
  ]
}
```

- `pattern` is a case-insensitive regex tested against the `providerID/modelID` string; array order is priority, first match wins
- `file` is relative to `repo`, usually a filename from the jailbreaks collection
- `agents` optional: by default only primary sessions are injected, subagent names come from `~/.config/opencode/subagents.json`; listing names injects those subagents and excludes primary sessions
- `position` optional: default `head`; `tail` appends to the end of the system array

Rule edits take effect immediately, no restart. After `git submodule update --remote jailbreaks`, the next request uses updated content with zero manual sync

## Behavior

- Injection affects only the outgoing request, never persisted history; text is byte-stable per model, prefix cache stays warm
- Missing rule file, invalid regex, unreadable prompt file: silently skipped, one warn line, request never interrupted
- No compaction / title / generate hooks registered, auxiliary requests are not injected

## Development

```bash
bun install
bun test          # matching and cache unit tests
bun run typecheck # tsc --noEmit
```

## Known limits

- Relies on `ctx.session.hook("context")`, marked experimental in opencode docs; re-verify after upgrading opencode
- Plugin `console` output does not reach `opencode.log`, so hit evidence goes to `~/.config/opencode/jailbreak-router.log`, one line per distinct `model + agent + outcome`
