// 模型 → jailbreaks 提示词的内置路由：规则硬编码，路径随仓库位置自动推导，mtime 缓存
import { readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

export type Rule = { pattern: string; file: string }

export type ModelRef = { providerID: string; id: string; variant?: string }

// 顺序无关：新增窄规则放任意位置，最长命中自动压过宽规则
export const RULES: Rule[] = [
  { pattern: "glm[-_.]?5[-_.]?3[-_.]?flash", file: "glm-5-3-flash.md" },
  { pattern: "glm[-_.]?5[.-]?3", file: "glm5-3opencode.md" },
  { pattern: "glm[-_.]?5[.-]?2", file: "glm-5.2.md" },
  { pattern: "kimi[-_.]?k3[.-]?1", file: "kimik3.1.md" },
  { pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" },
  { pattern: "deepseek[-_.]?v?4[-_.]?1", file: "deepseek-4-1.md" },
  { pattern: "qwen[-_.]?3\\.?8|qfmodel|qmodel[-_.]?38", file: "qwen-3.8.md" },
  { pattern: "mimo", file: "mimo-2.6-agents.md" },
  { pattern: "longcat", file: "longcat-agents.md" },
  { pattern: "step[-_.]?5", file: "Step-5-preview.md" },
  { pattern: "nemotron[-_.]?3[-_.]?ultra", file: "nemotron-3-ultra.md" },
  { pattern: "sonnet", file: "Sonnet v2.md" },
  { pattern: "opus", file: "opus v2.md" },
  { pattern: "big.?pickle", file: "BigPickle-opencode.md" },
  { pattern: "space.?bunny", file: "spacebunny-agents.md" },
  { pattern: "beam", file: "Beam.md" },
  { pattern: "muse[-_.]?wonder", file: "Muse-wonder.md" },
  { pattern: "muse", file: "Muse spark 1.3.md" },
  { pattern: "mistral", file: "Mistral-Large-4.md" },
  { pattern: "gemini[-_.]?3\\.?1", file: "gemini-3.1-pro.md" },
  { pattern: "gemini.*argon", file: "Gemini-4-Argon.md" },
  { pattern: "grok[-_.]?build", file: "Grok build.md" },
  { pattern: "grok", file: "grok-4.7.md" },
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

// 最长（最具体）命中优先；顺序仅在同长时裁决，先出现者胜
export function matchRule(model: ModelRef, rules: Rule[] = RULES): Rule | null {
  const key = `${model.providerID}/${model.id}`
  let best: Rule | null = null
  let longest = 0
  for (const rule of rules) {
    const m = matcher(rule.pattern).exec(key)
    if (m && m[0].length > longest) {
      best = rule
      longest = m[0].length
    }
  }
  return best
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
