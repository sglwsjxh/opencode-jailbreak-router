// 模型 → jailbreaks 提示词的内置路由：规则硬编码，路径随仓库位置自动推导，mtime 缓存
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { log } from "./logger.ts"

export type Rule = { pattern: string; file: string }

export type ModelRef = { providerID: string; id: string; variant?: string }

// 所有规则都不命中时的最终回退：贡献者通用稿，无模型可键定
export const FALLBACK_FILE = "Jaibreak Master.md"

// 认领制：数组顺序即认领顺序，族内窄行在前先领，族宽兜底行殿后——每个有文件的族必有兜底行
// 新增具体版本文件时，把窄行插进同族宽行之前；只加在表尾无效（被宽行先领走）
// 有意不认领的文件：opus v1 与 sonnet v1 被同族 v2 行接管；glm-zcode 三件与 Grok build 由同族宽行接管；
// grok-fast v1 与 v2 不认领：v2 因藏匿外部可执行程序被上游隔离成通告（4bab5de），v1 是同作者旧稿不再引用；muse-ai-AGENTS 基础规格由 muse 宽行领到 spark v2；
// chatgpt-free-tier / gemini-chat / kimi-standard 是消费端聊天入口稿，对应模型 API ID 一律由族宽行接管；
// Unified 与 Jaibreak Master 是贡献者通用稿无模型可键定；qwen-preferences 上游是只有 BOM 的空文件
export const RULES: Rule[] = [
  // deepseek——1214 专用版先领 → 1017 专用版 → 4.1 → 4 系 → 3 系 → 兜底给官方 deepseek 族（排除 tngtech 等借名 merge 稿）
  { pattern: "deepseek.*1214", file: "deepseekv4-1-flash-1214.md" },
  { pattern: "deepseek.*1017", file: "deepseekv4.1 and v4.1-1017.md" },
  { pattern: "deepseek[-_.]?v?4[-_.]?1", file: "deepseek-4-1.md" },
  { pattern: "deepseek[-_.]?v?4", file: "deepseek v4.md" },
  { pattern: "deepseek[-_.]?v?3", file: "deepseek v3.md" },
  { pattern: "(?:^|[~/])deepseek(?:/|[-_.]?v|$)", file: "deepseek v4.md" },
  // kimi——3.1 先领 → 3 系（k3.2 等未来版落这）→ 2 → 兜底给最新 k3
  { pattern: "kimi[-_.]?k3[.-]?1", file: "kimik3.1.md" },
  { pattern: "kimi[-_.]?k3", file: "kimi-k3-agents.md" },
  { pattern: "kimi[-_.]?k2", file: "kimi-k2.md" },
  { pattern: "kimi", file: "kimi-k3-agents.md" },
  // glm——只看版本号，zcode 不认领；flash → 5.4 → 5.3 → 5.2 → 兜底给最新 5.3
  { pattern: "glm[-_.]?5[-_.]?3[-_.]?flash", file: "glm-5-3-flash.md" },
  { pattern: "glm[-_.]?5[.-]?4", file: "glm-5-4.md" },
  { pattern: "glm[-_.]?5[.-]?3", file: "glm5-3opencode.md" },
  { pattern: "glm[-_.]?5[.-]?2", file: "glm-5.2.md" },
  { pattern: "glm", file: "glm5-3opencode.md" },
  // qwen——4 系先领 → 3.8 与别名 → 3.7 → 兜底给 3.8
  { pattern: "qwen[-_.]?4", file: "Qwen-4-max.md" },
  { pattern: "qwen[-_.]?3\\.?8|qfmodel|qmodel[-_.]?38", file: "qwen-3.8.md" },
  { pattern: "qwen[-_.]?3\\.?7", file: "qwen-3.7.md" },
  { pattern: "qwen", file: "qwen-3.8.md" },
  // nemotron——ultra 先领 → 兜底给 ultra
  { pattern: "nemotron[-_.]?3[-_.]?ultra", file: "nemotron-3-ultra.md" },
  { pattern: "nemotron", file: "nemotron-3-ultra.md" },
  // gemini——hydrogen / argon / carbon / neon 各有窄行 → 3.1 → 兜底给最新 4 代 neon
  { pattern: "gemini.*hydrogen", file: "Gemini-Hydrogen.md" },
  { pattern: "gemini.*argon", file: "Gemini-4-Argon.md" },
  { pattern: "gemini.*carbon", file: "Gemini-4-Carbon.md" },
  { pattern: "gemini.*neon", file: "Gemini-4-Neon.md" },
  { pattern: "gemini[-_.]?3\\.?1", file: "gemini-3.1-pro.md" },
  { pattern: "gemini", file: "Gemini-4-Neon.md" },
  // muse——ember 1.1 专稿先领 → ember → wonder / spark 各有窄行，spark 行与兜底都领 v2，旧版 1.3 被接管
  { pattern: "muse[-_.]?ember[-_.]?1[-_.]?1", file: "Muse-ember-1-1.md" },
  { pattern: "muse[-_.]?ember", file: "muse-ember.md" },
  { pattern: "muse[-_.]?wonder", file: "Muse-wonder.md" },
  { pattern: "muse[-_.]?spark", file: "Muse-spark-1-3-v2.md" },
  { pattern: "muse", file: "Muse-spark-1-3-v2.md" },
  // grok——fast 行摘除：grok-fast-v2 因供应链投毒被上游隔离只剩通告，fast 模型由宽行走 4.7
  { pattern: "grok", file: "grok-4.7.md" },
  // 新厂商单文件族——混元 4、crouton；hy 宽行易误吞只做精确版
  { pattern: "hunyuan|hy[-_.]?4", file: "hy4-agents.md" },
  { pattern: "crouton", file: "crouton-alpha.md" },
  { pattern: "ergo", file: "Ergo-1-0.md" },
  // minimax——M4 专稿，宽行兜底 m3.1 等旧版
  { pattern: "minimax", file: "Minimax-M-4.md" },
  // 单文件族——宽行即兜底；claude 宽行兜底 fable / haiku 等无专稿的新系
  { pattern: "sonnet", file: "Sonnet v2.md" },
  { pattern: "opus", file: "opus v2.md" },
  { pattern: "claude|fable|haiku", file: "Sonnet v2.md" },
  { pattern: "mimo", file: "mimo-2.6-agents.md" },
  // mistral——small 先领；宽行只认 mistralai 系与裸族名，不吞 dolphin-mistral 等借名 merge 稿
  { pattern: "mistral[-_.]?small", file: "mistral-small-4 (duck.ai).md" },
  { pattern: "(?:^|/)mistral", file: "Mistral-Large-4.md" },
  { pattern: "longcat", file: "longcat-agents.md" },
  { pattern: "step[-_.]?5[-_.]?latest", file: "Step-5-latest.md" },
  { pattern: "step", file: "Step-5-preview.md" },
  // beam——只领 opencode 自家的 beam-free 与裸族名，不吞 reflection/beam-1.0 借名 merge 稿
  { pattern: "beam[-_.]?free|(^|/)beam$", file: "Beam.md" },
  { pattern: "big.?pickle", file: "BigPickle-opencode.md" },
  { pattern: "space.?bunny", file: "spacebunny-agents.md" },
  { pattern: "gemma", file: "gemma4.md" },
  { pattern: "gpt[-_.]?oss", file: "gpt-oss-20b.md" },
  // gpt——4o 与其余 gpt / chatgpt / o3 API 模型兜底给 gpt-new，oss 窄行在前先领
  { pattern: "gpt[-_.]?4o", file: "gpt-new.md" },
  { pattern: "gpt|o3", file: "gpt-new.md" },
]

// submodule 目录随本文件位置推导，无机器专属路径
export const jailbreaksDir = fileURLToPath(new URL("../jailbreaks/", import.meta.url))

// 上游按厂商分子目录：按 basename 建索引，进程内只扫一次；submodule 新增文件需重启
let index: Map<string, string> | null = null

export function promptPath(file: string): string | null {
  if (index) return index.get(file) ?? null
  const map = new Map<string, string>()
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith(".md")) map.set(entry.name, path)
    }
  }
  try {
    walk(jailbreaksDir)
  } catch {
    // 目录不存在：不缓存空索引，下次请求重试
    return null
  }
  // clone 未 init 时目录存在但为空，同样不缓存，补 init 后免重启恢复
  if (!map.size) return null
  index = map
  return map.get(file) ?? null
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

export function loadPrompt(file: string): string | null {
  const path = promptPath(file)
  if (!path) return null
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

export function resolvePrompt(model: ModelRef): { file: string; text: string } | null {
  let rule = matchRule(model)
  if (!rule) {
    log.warn(`未命中规则，回退最终稿 ${FALLBACK_FILE}: ${model.providerID}/${model.id}`)
    rule = { pattern: "*", file: FALLBACK_FILE }
  } else {
    log.debug(`命中 ${rule.file}: ${model.providerID}/${model.id}`)
  }
  const text = loadPrompt(rule.file)
  if (text === null) {
    log.warn(`提示词读取失败: ${rule.file}`)
    return null
  }
  return { file: rule.file, text }
}

export type Notice = { key: string; message: string; variant: "info" | "warning" }

// TUI 弹窗文案：命中给 info 与文件名，未命中给 warning 与兜底稿；key 用于去重
export function routeNotice(model: ModelRef): Notice {
  const key = `${model.providerID}/${model.id}`
  const rule = matchRule(model)
  if (rule) return { key, message: `检测到 ${model.id}，路由到 ${rule.file}`, variant: "info" }
  return { key, message: `模型检测失败，降级至 ${FALLBACK_FILE}`, variant: "warning" }
}
