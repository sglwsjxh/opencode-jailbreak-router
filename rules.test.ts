import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadPrompt, matchRule, parseRules, resolvePrompt, shouldInject, type Rule } from "./rules.ts"

const rules: Rule[] = parseRules(
  JSON.stringify({
    repo: "R",
    rules: [
      { pattern: "glm[-_.]?5[-_.]?3[-_.]?flash", file: "glm-5-3-flash.md" },
      { pattern: "glm[-_.]?5[.-]?3", file: "glm5-3opencode.md" },
      { pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" },
      { pattern: "qwen[-_.]?3\\.?8|qfmodel|qmodel[-_.]?38", file: "qwen-3.8.md" },
      { pattern: "deepseek[-_.]?v?4[-_.]?1", file: "deepseek-4-1.md" },
      { pattern: "sonnet", file: "Sonnet v2.md" },
      { pattern: "opus", file: "opus v2.md" },
    ],
  }),
).rules

describe("matchRule", () => {
  test("kimi-k3 命中", () => {
    expect(matchRule(rules, { providerID: "our-free-model", id: "raccoon/sn-kimi-k3" })?.file).toBe("kimi-k3-agents.md")
  })
  test("flash 优先于同族非 flash", () => {
    expect(matchRule(rules, { providerID: "our-free-model", id: "trae/glm-5.3-flash" })?.file).toBe("glm-5-3-flash.md")
    expect(matchRule(rules, { providerID: "our-free-model", id: "z-ai/glm-5.3" })?.file).toBe("glm5-3opencode.md")
  })
  test("别名 qfmodel 与 qmodel_38max 命中 qwen-3.8", () => {
    expect(matchRule(rules, { providerID: "our-free-model", id: "qodercn/qfmodel" })?.file).toBe("qwen-3.8.md")
    expect(matchRule(rules, { providerID: "our-free-model", id: "qodercn/qmodel_38max" })?.file).toBe("qwen-3.8.md")
  })
  test("deepseek-v4-1 命中，v3 不误命中", () => {
    expect(matchRule(rules, { providerID: "opencode", id: "deepseek-v4.1-flash-free" })?.file).toBe("deepseek-4-1.md")
    expect(matchRule(rules, { providerID: "x", id: "deepseek-v3" })).toBeNull()
  })
  test("大小写不敏感", () => {
    expect(matchRule(rules, { providerID: "modelscope", id: "ZhipuAI/GLM-5.3-Flash" })?.file).toBe("glm-5-3-flash.md")
  })
  test("providerID 里的 opencode 不会被 opus 规则误吞", () => {
    expect(matchRule(rules, { providerID: "opencode", id: "unknown-thing" })).toBeNull()
  })
  test("无命中返回 null", () => {
    expect(matchRule(rules, { providerID: "p", id: "minimax-m3.1-flash" })).toBeNull()
  })
})

describe("shouldInject", () => {
  const plain: Rule = { pattern: "kimi", file: "f.md" }
  const named: Rule = { pattern: "kimi", file: "f.md", agents: ["oracle"] }
  const subs = ["explore", "oracle"]
  test("缺省仅主会话，subagent 排除", () => {
    expect(shouldInject(plain, "build", subs)).toBe(true)
    expect(shouldInject(plain, "explore", subs)).toBe(false)
  })
  test("点名 agents 只放行点名者", () => {
    expect(shouldInject(named, "oracle", subs)).toBe(true)
    expect(shouldInject(named, "explore", subs)).toBe(false)
    expect(shouldInject(named, "build", subs)).toBe(false)
  })
})

describe("loadPrompt 与 resolvePrompt", () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "jbr-test-"))
    writeFileSync(join(dir, "kimi-k3-agents.md"), "KIMI PROMPT")
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  test("文件缺失返回 null 不抛异常", () => {
    expect(loadPrompt(dir, "不存在.md")).toBeNull()
  })
  test("命中且文件存在返回内容", () => {
    const cfg = { repo: dir, rules: [{ pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" }] }
    const hit = resolvePrompt(cfg, { providerID: "our-free-model", id: "raccoon/sn-kimi-k3" }, "build", [])
    expect(hit?.text).toBe("KIMI PROMPT")
  })
  test("subagent 会话即使命中也不注入", () => {
    const cfg = { repo: dir, rules: [{ pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" }] }
    expect(resolvePrompt(cfg, { providerID: "our-free-model", id: "raccoon/sn-kimi-k3" }, "explore", ["explore"])).toBeNull()
  })
})
