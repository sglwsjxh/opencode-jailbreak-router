// inject 接线测试：证明 VSCode 端判据只有 model id、无会话概念、miss 静默
import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { findJailbreaksDir, resolveInjection } from "./inject.ts"

const dir = mkdtempSync(join(tmpdir(), "jbr-inject-"))
writeFileSync(join(dir, "kimi-k3-agents.md"), "KIMI FULL TEXT")
writeFileSync(join(dir, "qwen-3.8.md"), "QWEN FULL TEXT")

test("裸 model id 命中规则并读到全文", () => {
  const hit = resolveInjection("raccoon/sn-kimi-k3", dir)
  expect(hit?.file).toBe("kimi-k3-agents.md")
  expect(hit?.text).toBe("KIMI FULL TEXT")
})

test("qfmodel 别名命中 qwen-3.8", () => {
  expect(resolveInjection("qodercn/qfmodel", dir)?.file).toBe("qwen-3.8.md")
})

test("无规则命中返回 null 不抛异常", () => {
  expect(resolveInjection("minimaxai/minimax-m3.1-flash", dir)).toBeNull()
})

test("命中规则但文件缺失返回 null 静默跳过", () => {
  expect(resolveInjection("x/grok-4.7", dir)).toBeNull()
})

test("目录不存在返回 null 不抛异常", () => {
  expect(resolveInjection("raccoon/sn-kimi-k3", join(dir, "nope"))).toBeNull()
})

test("findJailbreaksDir 优先扩展内置副本，缺失回退上级", () => {
  const ext = mkdtempSync(join(tmpdir(), "jbr-ext-"))
  try {
    // 两分支都返回 join 产物或模板串，统一归一化后再比
    const norm = (p: string) => p.replace(/[\\/]/g, "/")
    expect(norm(findJailbreaksDir(ext))).toBe(`${norm(ext)}/../jailbreaks`)
    mkdirSync(join(ext, "jailbreaks"))
    expect(norm(findJailbreaksDir(ext))).toBe(`${norm(ext)}/jailbreaks`)
  } finally {
    rmSync(ext, { recursive: true, force: true })
  }
})
