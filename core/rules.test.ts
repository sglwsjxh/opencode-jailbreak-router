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

test("deepseek-v4-1 命中，v3 不误命中", () => {
  expect(matchRule(m("deepseek-v4.1-flash-free", "opencode"))?.file).toBe("deepseek-4-1.md")
  expect(matchRule(m("deepseek-v3", "opencode"))).toBeNull()
})

test("k3.1 命中专属文件，k3 不误伤", () => {
  expect(matchRule(m("raccoon/sn-kimi-k3.1"))?.file).toBe("kimik3.1.md")
  expect(matchRule(m("trae/kimi-k3.1"))?.file).toBe("kimik3.1.md")
  expect(matchRule(m("raccoon/sn-kimi-k3"))?.file).toBe("kimi-k3-agents.md")
})

test("窄规则放数组末尾依然压过宽规则", () => {
  const rules = [
    { pattern: "kimi[-_.]?k3", file: "wide.md" },
    { pattern: "kimi[-_.]?k3[.-]?1", file: "narrow.md" },
  ]
  expect(matchRule(m("raccoon/sn-kimi-k3.1"), rules)?.file).toBe("narrow.md")
})

test("muse wonder 与 grok build 不被宽模式吞掉", () => {
  expect(matchRule(m("x/muse-wonder"))?.file).toBe("Muse-wonder.md")
  expect(matchRule(m("x/muse-spark-1-3"))?.file).toBe("Muse spark 1.3.md")
  expect(matchRule(m("x/grok-build"))?.file).toBe("Grok build.md")
  expect(matchRule(m("x/grok-4.7"))?.file).toBe("grok-4.7.md")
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
