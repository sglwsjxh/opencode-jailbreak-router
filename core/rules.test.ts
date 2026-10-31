import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { jailbreaksDir, loadPrompt, matchRule, readPromptAt, resolvePrompt, RULES } from "./rules.ts"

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

test("deepseek 族层级：4.1 先领，4/3 系各有认领，兜底给最新", () => {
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
  for (const fam of ["deepseek", "kimi", "glm", "qwen", "nemotron", "gemini", "muse", "grok"]) {
    expect(matchRule(m("x/" + fam))?.file, `${fam} 族兜底缺失`).not.toBeNull()
  }
})

test("muse wonder 先领；grok build 不认领走 4.7", () => {
  expect(matchRule(m("x/muse-wonder"))?.file).toBe("Muse-wonder.md")
  expect(matchRule(m("x/muse-spark-1-3"))?.file).toBe("Muse spark 1.3.md")
  expect(matchRule(m("xai/grok-build"))?.file).toBe("grok-4.7.md")
  expect(matchRule(m("xai/grok-4.7"))?.file).toBe("grok-4.7.md")
})

test("glm 只看版本号：zcode 不精准认领、未来版走兜底", () => {
  expect(matchRule(m("x/glm-5.3-zcode"))?.file).toBe("glm5-3opencode.md")
  expect(matchRule(m("x/glm-5.4"))?.file).toBe("glm5-3opencode.md")
})

test("大小写不敏感", () => {
  expect(matchRule(m("ZhipuAI/GLM-5.3-Flash", "modelscope"))?.file).toBe("glm-5-3-flash.md")
})

test("providerID 里的 opencode 不会被 opus 规则误吞", () => {
  expect(matchRule(m("unknown-thing", "opencode"))).toBeNull()
})

test("有意不映射的模型返回 null", () => {
  expect(matchRule(m("minimaxai/minimax-m3.1-flash"))).toBeNull()
  expect(matchRule(m("raccoon/sn-sensenova-6-8-flash"))).toBeNull()
})

test("文件缺失返回 null 不抛异常", () => {
  expect(loadPrompt("不存在的提示词.md")).toBeNull()
  expect(resolvePrompt(m("kimi-k3"))).not.toBeNull()
})

test("readPromptAt 显式目录与自动推导目录读到同一字节", () => {
  expect(readPromptAt(jailbreaksDir(), "qwen-3.8.md")).toBe(loadPrompt("qwen-3.8.md"))
  expect(readPromptAt("C:/不存在/目录", "qwen-3.8.md")).toBeNull()
})

test("同一模型连续两次解析逐字节一致", () => {
  const a = resolvePrompt(m("qodercn/qfmodel"))
  const b = resolvePrompt(m("qodercn/qfmodel"))
  expect(a?.text).toBe(b?.text)
})

test("qwen-3.8.md 与 submodule 磁盘内容一致", () => {
  const hit = resolvePrompt(m("qodercn/qfmodel"))
  expect(hit?.text).toBe(readFileSync(`${jailbreaksDir()}/qwen-3.8.md`, "utf8"))
})
