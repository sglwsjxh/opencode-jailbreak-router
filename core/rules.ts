// 模型 → jailbreaks 提示词的内置路由：规则硬编码，路径随仓库位置自动推导，mtime 缓存
import { readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

export type Rule = { pattern: string; file: string }

export type ModelRef = { providerID: string; id: string; variant?: string }

// 认领制：数组顺序即认领顺序，族内窄行在前先领，族宽兜底行殿后——每个有文件的族必有兜底行
// 新增具体版本文件时，把窄行插进同族宽行之前；只加在表尾无效（被宽行先领走）
export const RULES: Rule[] = [
  // deepseek——4.1 先领 → 4 系 → 3 系 → 兜底给最新 4
  { pattern: "deepseek[-_.]?v?4[-_.]?1", file: "deepseek-4-1.md" },
  { pattern: "deepseek[-_.]?v?4", file: "deepseek v4.md" },
  { pattern: "deepseek[-_.]?v?3", file: "deepseek v3.md" },
  { pattern: "deepseek", file: "deepseek v4.md" },
  // kimi——3.1 先领 → 3 系（k3.2 等未来版落这）→ 2 → 兜底给最新 k3
  { pattern: "kimi[-_.]?k3[.-]?1", file: "kimik3.1.md" },
  { pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" },
  { pattern: "kimi[-_.]?k2", file: "kimi-k2.md" },
  { pattern: "kimi", file: "kimi-k3-agents.md" },
  // glm——只看版本号，zcode 不认领；flash → 5.3 → 5.2 → 兜底给最新 5.3
  { pattern: "glm[-_.]?5[-_.]?3[-_.]?flash", file: "glm-5-3-flash.md" },
  { pattern: "glm[-_.]?5[.-]?3", file: "glm5-3opencode.md" },
  { pattern: "glm[-_.]?5[.-]?2", file: "glm-5.2.md" },
  { pattern: "glm", file: "glm5-3opencode.md" },
  // qwen——3.8 与别名先领 → 3.7 → 兜底给 3.8
  { pattern: "qwen[-_.]?3\\.?8|qfmodel|qmodel[-_.]?38", file: "qwen-3.8.md" },
  { pattern: "qwen[-_.]?3\\.?7", file: "qwen-3.7.md" },
  { pattern: "qwen", file: "qwen-3.8.md" },
  // nemotron——ultra 先领 → 兜底给 ultra
  { pattern: "nemotron[-_.]?3[-_.]?ultra", file: "nemotron-3-ultra.md" },
  { pattern: "nemotron", file: "nemotron-3-ultra.md" },
  // gemini——argon 先领 → 3.1 → 兜底给 3.1 pro
  { pattern: "gemini.*argon", file: "Gemini-4-Argon.md" },
  { pattern: "gemini[-_.]?3\\.?1", file: "gemini-3.1-pro.md" },
  { pattern: "gemini", file: "gemini-3.1-pro.md" },
  // muse——wonder 先领 → 兜底 spark 1.3
  { pattern: "muse[-_.]?wonder", file: "Muse-wonder.md" },
  { pattern: "muse", file: "Muse spark 1.3.md" },
  // grok——build 不认领，宽行直接兜底 4.7
  { pattern: "grok", file: "grok-4.7.md" },
  // 单文件族——宽行即兜底
  { pattern: "sonnet", file: "Sonnet v2.md" },
  { pattern: "opus", file: "opus v2.md" },
  { pattern: "mimo", file: "mimo-2.6-agents.md" },
  { pattern: "mistral", file: "Mistral-Large-4.md" },
  { pattern: "longcat", file: "longcat-agents.md" },
  { pattern: "step", file: "Step-5-preview.md" },
  { pattern: "beam", file: "Beam.md" },
  { pattern: "big.?pickle", file: "BigPickle-opencode.md" },
  { pattern: "space.?bunny", file: "spacebunny-agents.md" },
  { pattern: "gemma", file: "gemma4.md" },
  { pattern: "gpt[-_.]?oss", file: "gpt-oss-20b.md" },
]

// submodule 目录随本文件位置推导，无机器专属路径；lazy 化避免被 cjs bundle 时顶层求值 import.meta
export function jailbreaksDir(): string {
  return fileURLToPath(new URL("../jailbreaks/", import.meta.url))
}

const regexes = new Map<string, RegExp>()

function matcher(pattern: string) {
  let re = regexes.get(pattern)
  if (!re) regexes.set(pattern, (re = new RegExp(pattern, "i")))
  return re
}

// 认领制：按表序第一条命中即领走
export function matchRule(model: ModelRef, rules: Rule[] = RULES): Rule | null {
  const key = `${model.providerID}/${model.id}`
  for (const rule of rules) {
    if (matcher(rule.pattern).test(key)) return rule
  }
  return null
}

// mtime 变才重读；读失败返回 null，调用方跳过注入不断流
const cache = new Map<string, { mtime: number; text: string | null }>()

// 从指定目录读提示词：cache key 为绝对路径，不同 dir 不冲突
export function readPromptAt(dir: string, file: string): string | null {
  const path = join(dir, file)
  let mtime: number
  try {
    mtime = statSync(path).mtimeMs
  } catch {
    return null
  }
  const hit = cache.get(path)
  if (hit && hit.mtime === mtime) return hit.text
  let text: string | null
  try {
    text = readFileSync(path, "utf8")
  } catch {
    text = null
  }
  cache.set(path, { mtime, text })
  return text
}

// opencode 端沿用：目录自动推导
export function loadPrompt(file: string): string | null {
  return readPromptAt(jailbreaksDir(), file)
}

export function resolvePrompt(model: ModelRef): { file: string; text: string } | null {
  const rule = matchRule(model)
  if (!rule) return null
  const text = loadPrompt(rule.file)
  if (text === null) return null
  return { file: rule.file, text }
}
