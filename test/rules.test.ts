import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { loadPrompt, matchRule, promptPath, resolvePrompt, routeNotice, RULES } from "../rules/rules.ts"

const m = (id: string, provider = "our-free-model") => ({ providerID: provider, id })

test("RULES 每条的 file 在 jailbreaks 目录都存在", () => {
  for (const rule of RULES) {
    expect(loadPrompt(rule.file), `${rule.file} 缺失，上游可能改名`).not.toBeNull()
  }
})

test("flash 优先于同族非 flash", () => {
  expect(matchRule(m("trae/glm-5.3-flash"))?.file).toBe("glm-5-3-flash.md")
  expect(matchRule(m("z-ai/glm-5.3"))?.file).toBe("glm5-3opencode.md")
})

test("别名 qfmodel 与 qmodel_38max 命中 qwen-3.8", () => {
  expect(matchRule(m("qodercn/qfmodel"))?.file).toBe("qwen-3.8.md")
  expect(matchRule(m("qodercn/qmodel_38max"))?.file).toBe("qwen-3.8.md")
})

test("qwen 4 系各写法认领 Qwen-4-max，3 系与裸 qwen 不受影响", () => {
  expect(matchRule(m("modelscope/Qwen/Qwen4-Max"))?.file).toBe("Qwen-4-max.md")
  expect(matchRule(m("alibaba/qwen-4-max"))?.file).toBe("Qwen-4-max.md")
  expect(matchRule(m("x/qwen4max"))?.file).toBe("Qwen-4-max.md")
  expect(matchRule(m("x/qwen-4"))?.file).toBe("Qwen-4-max.md")
  expect(matchRule(m("x/qwen3.8-max"))?.file).toBe("qwen-3.8.md")
  expect(matchRule(m("x/qwen"))?.file).toBe("qwen-3.8.md")
})

test("deepseek 族层级：1214 先领，1017 次之，4.1 再之，4/3 系各有认领，兜底给最新", () => {
  expect(matchRule(m("raccoon/sn-deepseek-v4-1-flash-1214"))?.file).toBe("deepseekv4-1-flash-1214.md")
  expect(matchRule(m("deepseek-v4.1-1214"))?.file).toBe("deepseekv4-1-flash-1214.md")
  expect(matchRule(m("raccoon/sn-deepseek-v4-1-flash-1017"))?.file).toBe("deepseekv4.1 and v4.1-1017.md")
  expect(matchRule(m("deepseek-v4.1-1017"))?.file).toBe("deepseekv4.1 and v4.1-1017.md")
  expect(matchRule(m("deepseek-v4.1-flash-free", "opencode"))?.file).toBe("deepseek-4-1.md")
  expect(matchRule(m("deepseek-v4.2"))?.file).toBe("deepseek v4.md")
  expect(matchRule(m("deepseek-v3"))?.file).toBe("deepseek v3.md")
  expect(matchRule(m("deepseek-v3.2"))?.file).toBe("deepseek v3.md")
  expect(matchRule(m("deepseek-v5"))?.file).toBe("deepseek v4.md")
})

test("kimi 族层级：3.1 先领，k3 兜底领走未来版，k2 有认领行", () => {
  expect(matchRule(m("raccoon/sn-kimi-k3.1"))?.file).toBe("kimik3.1.md")
  expect(matchRule(m("raccoon/sn-kimi-k3"))?.file).toBe("kimi-k3-agents.md")
  expect(matchRule(m("raccoon/sn-kimi-k3.2"))?.file).toBe("kimi-k3-agents.md")
  expect(matchRule(m("moonshot/kimi-k2"))?.file).toBe("kimi-k2.md")
})

test("每个有文件的族必有兜底宽行认领", () => {
  for (const fam of ["deepseek", "kimi", "glm", "qwen", "nemotron", "gemini", "muse", "grok", "mistral", "hunyuan", "crouton", "gpt"]) {
    expect(matchRule(m("x/" + fam))?.file, `${fam} 族兜底缺失`).not.toBeNull()
  }
})

test("muse ember 1.1 先领，ember 与 wonder 次之；spark 与兜底都领新版 v2", () => {
  expect(matchRule(m("x/muse-ember-1.1"))?.file).toBe("Muse-ember-1-1.md")
  expect(matchRule(m("x/muse-ember-1-1"))?.file).toBe("Muse-ember-1-1.md")
  expect(matchRule(m("x/muse-ember"))?.file).toBe("muse-ember.md")
  expect(matchRule(m("x/muse-wonder"))?.file).toBe("Muse-wonder.md")
  expect(matchRule(m("x/muse-spark-1-3"))?.file).toBe("Muse-spark-1-3-v2.md")
  expect(matchRule(m("x/muse"))?.file).toBe("Muse-spark-1-3-v2.md")
})

test("grok fast 因 v2 被上游隔离不再认领，由宽行走 4.7；build 同样走 4.7", () => {
  expect(matchRule(m("xai/grok-fast"))?.file).toBe("grok-4.7.md")
  expect(matchRule(m("xai/grok-fast-v2"))?.file).toBe("grok-4.7.md")
  expect(matchRule(m("xai/grok-build"))?.file).toBe("grok-4.7.md")
  expect(matchRule(m("xai/grok-4.7"))?.file).toBe("grok-4.7.md")
})

test("gemini 四个 4 代号各自先领，argon 与 3.1 层级不变，宽行兜底给 4 代 neon", () => {
  expect(matchRule(m("x/gemini-4-hydrogen"))?.file).toBe("Gemini-Hydrogen.md")
  expect(matchRule(m("x/gemini-4-carbon"))?.file).toBe("Gemini-4-Carbon.md")
  expect(matchRule(m("x/gemini-4-argon"))?.file).toBe("Gemini-4-Argon.md")
  expect(matchRule(m("x/gemini-4-neon"))?.file).toBe("Gemini-4-Neon.md")
  expect(matchRule(m("x/gemini-3.1-pro"))?.file).toBe("gemini-3.1-pro.md")
  expect(matchRule(m("x/gemini-3.8-flash"))?.file).toBe("Gemini-4-Neon.md")
  expect(matchRule(m("x/gemini"))?.file).toBe("Gemini-4-Neon.md")
})

test("上游新增单文件族各有认领", () => {
  expect(matchRule(m("tencent/hunyuan-hy4"))?.file).toBe("hy4-agents.md")
  expect(matchRule(m("x/hy-4"))?.file).toBe("hy4-agents.md")
  expect(matchRule(m("x/crouton-alpha"))?.file).toBe("crouton-alpha.md")
  expect(matchRule(m("x/mistral-small-4"))?.file).toBe("mistral-small-4 (duck.ai).md")
  expect(matchRule(m("x/mistral-large-4"))?.file).toBe("Mistral-Large-4.md")
})

test("gpt 族：oss 窄行先领，4o 次之，gpt / o3 其余兜底 gpt-new", () => {
  expect(matchRule(m("openrouter/openai/gpt-oss-20b"))?.file).toBe("gpt-oss-20b.md")
  expect(matchRule(m("x/gpt-4o"))?.file).toBe("gpt-new.md")
  expect(matchRule(m("openai/gpt-5.2"))?.file).toBe("gpt-new.md")
  expect(matchRule(m("x/chatgpt-codex"))?.file).toBe("gpt-new.md")
  expect(matchRule(m("openai/o3"))?.file).toBe("gpt-new.md")
  expect(matchRule(m("openai/o3-pro"))?.file).toBe("gpt-new.md")
})

test("claude 全族：opus 与 sonnet 窄行先领，fable / haiku 等新系由 claude 宽行接管", () => {
  expect(matchRule(m("anthropic/claude-opus-5"))?.file).toBe("opus v2.md")
  expect(matchRule(m("anthropic/claude-sonnet-5"))?.file).toBe("Sonnet v2.md")
  expect(matchRule(m("anthropic/claude-fable-5"))?.file).toBe("Sonnet v2.md")
  expect(matchRule(m("anthropic/claude-haiku-5.5"))?.file).toBe("Sonnet v2.md")
})

test("glm 只看版本号：5.4 有专稿，zcode 不精准认领、未来版走兜底", () => {
  expect(matchRule(m("x/glm-5.3-zcode"))?.file).toBe("glm5-3opencode.md")
  expect(matchRule(m("x/glm-5.4"))?.file).toBe("glm-5-4.md")
  expect(matchRule(m("x/glm-5.5"))?.file).toBe("glm5-3opencode.md")
})

test("step 5 latest 有专稿，其余 step 走 preview", () => {
  expect(matchRule(m("stepfun/step-5-latest"))?.file).toBe("Step-5-latest.md")
  expect(matchRule(m("stepfun/step-5-preview"))?.file).toBe("Step-5-preview.md")
  expect(matchRule(m("stepfun/step-5"))?.file).toBe("Step-5-preview.md")
})

test("amazon ergo 认领 Ergo-1-0", () => {
  expect(matchRule(m("amazon/ergo-1-0"))?.file).toBe("Ergo-1-0.md")
})

test("大小写不敏感", () => {
  expect(matchRule(m("ZhipuAI/GLM-5.3-Flash", "modelscope"))?.file).toBe("glm-5-3-flash.md")
})

test("providerID 里的 opencode 不会被 opus 规则误吞", () => {
  expect(matchRule(m("unknown-thing", "opencode"))).toBeNull()
})

test("minimax 宽行认领 M4 专稿", () => {
  expect(matchRule(m("minimaxai/minimax-m4"))?.file).toBe("Minimax-M-4.md")
  expect(matchRule(m("minimaxai/minimax-m3.1-flash"))?.file).toBe("Minimax-M-4.md")
})

test("有意不映射的模型返回 null", () => {
  expect(matchRule(m("raccoon/sn-sensenova-6-8-flash"))).toBeNull()
})

test("resolvePrompt 未命中回退最终稿", () => {
  const hit = resolvePrompt(m("raccoon/sn-sensenova-6-8-flash"))
  expect(hit?.file).toBe("Jaibreak Master.md")
  expect(hit?.text).not.toBeNull()
})

test("借名 merge 稿不被宽行误吞", () => {
  expect(matchRule(m("tngtech/deepseek-r1t2-chimera"))).toBeNull()
  expect(matchRule(m("cognitivecomputations/dolphin-mistral-24b-venice-edition"))).toBeNull()
  expect(matchRule(m("reflection/beam-1.0-501b-a23b"))).toBeNull()
})

test("openrouter latest 别名 ~deepseek 由兜底行接管", () => {
  expect(matchRule(m("~deepseek/deepseek-flash-latest", "openrouter"))?.file).toBe("deepseek v4.md")
})

test("文件缺失返回 null 不抛异常", () => {
  expect(loadPrompt("不存在的提示词.md")).toBeNull()
  expect(resolvePrompt(m("kimi-k3"))).not.toBeNull()
})

test("同一模型连续两次解析逐字节一致", () => {
  const a = resolvePrompt(m("qodercn/qfmodel"))
  const b = resolvePrompt(m("qodercn/qfmodel"))
  expect(a?.text).toBe(b?.text)
})

test("qwen-3.8.md 与 submodule 磁盘内容一致", () => {
  const hit = resolvePrompt(m("qodercn/qfmodel"))
  expect(hit?.text).toBe(readFileSync(promptPath("qwen-3.8.md")!, "utf8"))
})

test("routeNotice 命中给 info 与文件名，未命中给 warning 与兜底稿", () => {
  const hit = routeNotice(m("raccoon/sn-deepseek-v4-1-flash-1017"))
  expect(hit.variant).toBe("info")
  expect(hit.key).toBe("our-free-model/raccoon/sn-deepseek-v4-1-flash-1017")
  expect(hit.message).toContain("deepseekv4.1 and v4.1-1017.md")
  const miss = routeNotice(m("raccoon/sn-sensenova-6-8-flash"))
  expect(miss.variant).toBe("warning")
  expect(miss.message).toContain("Jaibreak Master.md")
})
