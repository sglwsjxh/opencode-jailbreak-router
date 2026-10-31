<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

按当前模型路由 jailbreaks 提示词并前置注入 system 的 opencode V2 server 插件。每次模型请求前，插件拿 `providerID/modelID` 按内置规则表正则匹配，命中则把对应提示词文件内容插入 system 最前，位于全局与项目 `AGENTS.md` 之前

提示词内容来自 [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks)，以 git submodule 落在 `jailbreaks/` 目录

## 安装

```bash
git clone --recursive https://github.com/<you>/jailbreak-router
# 已克隆但没带子模块时：
git submodule update --init jailbreaks
```

把插件目录注册进 `~/.config/opencode/opencode.json` 的 plugins 即可，无需其他配置：规则表硬编码在 `rules.ts`，提示词目录由插件自身位置推导，仓库放哪都能跑

日常跟随上游：`git submodule update --remote jailbreaks`

## 行为

- 命中同一模型的任意会话都会被注入，主会话与 subagent 一视同仁
- 注入只影响发出的请求，不写入会话历史，同一模型连续请求注入逐字节恒定，前缀缓存稳定
- 子模块内容缺失、模型未命中、提示词文件读失败：静默跳过，不打断请求
- 不注册 compaction / title / generate hook，辅助请求不注入

## 自定义规则

改 `rules.ts` 里的 `RULES` 数组：`pattern` 对 `providerID/modelID` 拼接串做大小写不敏感正则匹配，最具体（最长）命中优先，窄规则不会被宽规则按位置抢先；`file` 是 jailbreaks 子模块内的文件名。规则改动需重启 opencode 生效；提示词文件内容更新走 mtime 缓存，免重启即时生效

## 开发

```bash
bun install
bun test          # 匹配规则与提示词文件存在性测试
bun run typecheck # tsc --noEmit
```

## 已知限制

- 依赖 `ctx.session.hook("context")`，opencode 文档标注 experimental，升级 opencode 后建议重跑验证
- 设计上无日志：失败全部静默，排查先跑 `bun test`（它逐条校验规则目标文件存在且命中可解析）
- `git submodule update --remote` 后上游改名会打断规则的 `file`，`bun test` 能抓到
