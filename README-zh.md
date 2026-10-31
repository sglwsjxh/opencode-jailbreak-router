<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

按当前模型路由 jailbreaks 提示词并前置注入 system 的 opencode V2 server 插件。每次主会话模型请求前，插件拿 `providerID/modelID` 按规则表正则匹配，命中则把对应提示词文件内容插入 system 最前，位于全局与项目 `AGENTS.md` 之前

提示词内容来自 [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks)，以 git submodule 落在 `jailbreaks/` 目录

## 安装

```bash
git clone --recursive https://github.com/<you>/jailbreak-router
# 已克隆但没带子模块时：
git submodule update --init jailbreaks
```

规则文件里的 `repo` 指向插件自带的 `jailbreaks` 目录（绝对路径），再把插件目录注册进 `~/.config/opencode/opencode.json` 的 plugins

日常跟随上游：`git submodule update --remote jailbreaks`

## 用法

规则文件 `~/.config/opencode/jailbreak-router.json`：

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

- `pattern` 对 `providerID/modelID` 拼接串做大小写不敏感正则匹配，数组顺序即优先级，第一条命中生效
- `file` 相对 `repo` 路径，通常是 jailbreaks 仓库内的文件名
- `agents` 可选：缺省仅主会话注入，subagent 名单见 `~/.config/opencode/subagents.json`；列出名字则点名的 subagent 注入、其余会话不注入
- `position` 可选：缺省 `head` 前置；`tail` 追加到 system 末尾

改规则即时生效，无需重启。执行 `git submodule update --remote jailbreaks` 更新上游后，下一轮请求自动用新内容，全程零手工同步

## 行为

- 注入只影响发出的请求，不写入会话历史，同一模型连续请求注入逐字节恒定，前缀缓存稳定
- 规则文件缺失、正则非法、提示词文件读失败：静默跳过注入，warn 日志，不打断请求
- 不注册 compaction / title / generate hook，辅助请求不注入

## 开发

```bash
bun install
bun test          # 匹配与缓存单测
bun run typecheck # tsc --noEmit
```

## 已知限制

- 依赖 `ctx.session.hook("context")`，opencode 文档标注 experimental，升级 opencode 后建议重跑验证
- 插件 `console` 输出不进 `opencode.log`，命中证据写在 `~/.config/opencode/jailbreak-router.log`，同一 `模型 + agent + 结果` 只记一行
