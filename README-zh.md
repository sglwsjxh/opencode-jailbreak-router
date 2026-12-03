<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

A jailbreak prompt-injection plugin for opencode that injects different prompts based on the model。每次模型请求前，插件拿 `providerID/modelID` 匹配内置规则表，把命中的提示词文件插到 system 数组最前，位于全局与项目 `AGENTS.md` 之前

提示词内容来自 [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks)，以 git submodule 挂在 `jailbreaks/`。上游按厂商子目录存放提示词，规则里的 `file` 只写文件名，经递归 basename 索引解析完整路径，上游挪目录不会断规则

## 安装

```bash
# 克隆并拉取子模块
git clone --recursive https://github.com/sglwsjxh/opencode-jailbreak-router

# 已克隆但没拉取子模块：
git submodule update --init jailbreaks
```

把插件加入 `~/.config/opencode/opencode.json` 的 `plugins` 数组。发布版用 npm 包名，源码版用 `file://` 链接：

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

无需其它配置：规则表硬编码在 `rules/rules.ts`，提示词目录随插件自身位置推导，放在哪都能用

跟进上游：`git submodule update --remote jailbreaks`

## 行为

- 命中模型的每个会话都注入，主会话与 subagent 一视同仁
- 注入只影响发出的请求，不写入会话历史；同一模型逐字节恒定，前缀缓存稳定
- 子模块内容缺失、提示词读失败：跳过，请求不中断；模型未命中回退贡献者通用稿 `Jaibreak Master.md`
- basename 索引每进程只建一次：submodule 内容有更新（新增、挪目录、改名）后需重启 opencode 重解析路径
- 不注册 compaction / title / generate hook，辅助请求不注入
- 分级日志 debug/info/warn/error 追加写入 `logs/plugin-YYYY-MM-DD.log`，默认 info，`setLevel` 可调
- TUI part（`./tui`）：新 session 首次注入、以及每次模型切换时，右上角 toast 显示命中的文件；检测失败则提示降级到兜底稿

## 自定义规则

改 `rules/rules.ts` 的 `RULES` 数组。`pattern` 是对 `providerID/modelID` 串做的大小写不敏感正则。整张表是认领制：第一条命中的行领走该模型，所以族内窄版本行在前、族兜底宽行殿后。新增具体版本文件时，把窄行插进同族宽行之前；只加在表尾无效（会被宽行先领走）

```ts
{ pattern: "kimi[-_.]?k3[.-]?1", file: "kimik3.1.md" },   // 窄行在前
{ pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" },
{ pattern: "kimi", file: "kimi-k3-agents.md" },           // 族兜底
```

规则表改动需重启 opencode 生效；提示词文件内容经 mtime 缓存即时生效

## 开发

```bash
bun install
bun test          # 规则文件存在性、认领顺序、字节恒定
bun run typecheck # tsc --noEmit
```

## 已知限制

- 依赖 `ctx.session.hook("context")`，opencode 文档标注 experimental，升级 opencode 后建议重验
- 失败写日志到 `logs/` 而非静默；`bun test` 仍检查每条规则目标文件存在、命中可解析
- `git submodule update --remote` 后上游改文件名会断规则目标，`bun test` 能抓到；只挪目录不断
- TUI part 在加载时从 opencode 运行时解析 `solid-js` / `@opentui/*`；`bun run typecheck` 靠 `skipLibCheck` 跳过这些 peer 类型

## 许可证

本项目原创的插件代码依据 [MIT License](LICENSE) 发布，许可证范围不包括 `jailbreaks/` 目录

`jailbreaks/` 是来自 [上游仓库](https://github.com/togg53192-cmd/jailbreaks) 的 Git 子模块。上游当前未提供许可证；本项目的许可证不授予复制、修改或再分发其中内容的权利。使用或再分发这些内容前，请先向相关权利人取得授权
