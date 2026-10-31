<h1 align="center">jailbreak-router</h1>

<p align="center">
  <a href="README.md">English</a>
  |
  <a href="README-zh.md">简体中文</a>
</p>

按当前模型路由 jailbreaks 提示词并前置注入 system。两个 harness 共享同一套路由内核：

- **opencode** — server 插件，挂 `ctx.session.hook("context")`，每次 agent 循环请求前注入
- **VS Code** — 扩展注册 `LanguageModelChatProvider`，包装任意 OpenAI 兼容上游，每次对话请求前注入

注入判据只有模型 id，对内置规则表做正则匹配。会话、agent、subagent 一律不参与判断，命中模型的每个请求统统注入。提示词内容来自 [togg53192-cmd/jailbreaks](https://github.com/togg53192-cmd/jailbreaks)，以 git submodule 挂在 `jailbreaks/`

## 布局

```text
core/        共享内核：RULES、matchRule（按认领顺序首条命中）、mtime 缓存读取
opencode/    opencode 插件适配器（index.ts）
vscode/      VS Code 扩展适配器（src/，esbuild 打包）
jailbreaks/  提示词集合，git submodule
```

## 安装

```bash
git clone --recursive https://github.com/sglwsjxh/opencode-jailbreak-router
# 已克隆但没拉子模块：
git submodule update --init jailbreaks
```

### opencode

把 `opencode/` 子目录加入 `~/.config/opencode/opencode.json` 的 `plugins` 数组：

```jsonc
{
  "plugins": ["C:/path/to/jailbreak-router/opencode"]
}
```

无需其它配置。规则表硬编码在 `core/rules.ts`，提示词目录随仓库位置自动推导，仓库放在哪都能用

### VS Code

构建 vsix 后安装：

```bash
cd vscode
bun install
bun run build          # 同步 jailbreaks 副本进扩展目录，src 打包成 dist/extension.cjs
bunx vsce package
code --install-extension jailbreak-router-vscode-0.1.0.vsix
```

在 VS Code 用户设置（`%APPDATA%/Code/User/settings.json`）登记上游：

```jsonc
{
  "jailbreak-router.upstreams": [
    { "id": "ofm", "baseURL": "http://127.0.0.1:18900/v1" }
  ]
}
```

API Key 存 VS Code SecretStorage。命令面板执行 **Jailbreak Router: 设置上游 API Key**，或首次模型发现时弹窗输入。模型出现在聊天模型选择器需先 Manage Models → Jailbreak Router → 勾选模型

可选 `jailbreak-router.rulesDir` 覆盖提示词目录（默认用扩展内置的 `jailbreaks/` 副本，支持 `~/` 前缀）

## 行为

- 注入以 system 消息形式压在所有 harness 指令之前，只影响发出的请求，不写会话历史；同一模型逐字节恒定，前缀缓存稳定
- 规则表改动需重启生效；提示词文件内容经 mtime 缓存即时生效
- 未命中、文件缺失、规则损坏：静默跳过，请求不中断
- 上游更新走 `git submodule update --remote jailbreaks`，即时生效

## 自定义规则

改 `core/rules.ts` 的 `RULES` 数组：`pattern` 是对 `providerID/modelID`（opencode）或裸 model id（VS Code）做的大小写不敏感正则；数组顺序即认领顺序，第一条命中即领走。行按族分组，窄版本行在前、每族以宽兜底行收尾——有提示词文件的族永远有注入，未知的未来版本回落到该族最新的已知提示词；无提示词来源的族（如 MiniMax）不设行、不注入。新窄行若排在族兜底行之后则永不生效。`file` 是 jailbreaks 子模块内的文件名。`bun test` 会检查每条规则的目标文件存在

## 开发

```bash
bun install
bun test              # core 规则 + vscode convert/inject 单测
bun run typecheck     # 根 tsc；vscode/ 有独立 tsconfig
```

## 已知限制

- opencode：依赖 `ctx.session.hook("context")`，opencode 文档标注 experimental，升级后建议重验
- VS Code：provider API 自 1.104 起 stable；其它扩展注册的模型（含 copilot 内置）拦不到，只覆盖经本扩展接入的上游
- VS Code：reasoning effort 无原生选择器集成，走上游默认
- 上游改名会断规则目标，`bun test` 能抓到
