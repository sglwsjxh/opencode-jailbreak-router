// 模型请求 → jailbreaks 提示词的路由：规则加载、正则匹配、文件读取，全部带 mtime 缓存
import { readFileSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export type Rule = {
  pattern: string
  file: string
  // 点名的 subagent 也注入；缺省 = 仅主会话
  agents?: string[]
  // tail = 追加到 system 末尾；缺省前置
  position?: "head" | "tail"
}

export type RulesConfig = { repo: string; rules: Rule[] }

export type ModelRef = { providerID: string; id: string; variant?: string }

export function configDir() {
  return process.env.XDG_CONFIG_HOME || join(homedir(), ".config")
}

export function rulesFile() {
  return join(configDir(), "opencode", "jailbreak-router.json")
}

export function subagentsFile() {
  return join(configDir(), "opencode", "subagents.json")
}

// mtime 变才重读；文件缺失或解析失败抛错，由调用方兜底
function cached<T>(file: string, load: (text: string) => T): T {
  const mtime = statSync(file).mtimeMs
  const hit = cache.get(file)
  if (hit && hit.mtime === mtime) return hit.value as T
  const value = load(readFileSync(file, "utf8"))
  cache.set(file, { mtime, value })
  return value
}

const cache = new Map<string, { mtime: number; value: unknown }>()

export function parseRules(text: string): RulesConfig {
  const parsed = JSON.parse(text)
  const repo = String(parsed?.repo ?? "")
  const list: unknown[] = Array.isArray(parsed?.rules) ? parsed.rules : []
  if (!repo) throw new Error("rules.json 缺少 repo")
  if (list.length === 0) throw new Error("rules.json 里没有 rules")
  const rules = list.map((item: any, i: number) => {
    if (!item?.pattern || !item?.file) throw new Error(`rules[${i}] 缺少 pattern 或 file`)
    const rule: Rule = { pattern: String(item.pattern), file: String(item.file) }
    if (Array.isArray(item.agents)) rule.agents = item.agents.map(String)
    if (item.position === "tail") rule.position = "tail"
    return rule
  })
  // 非法正则提前炸，匹配时再炸就晚了
  for (const rule of rules) new RegExp(rule.pattern, "i")
  return { repo, rules }
}

export function loadRules(file = rulesFile()): RulesConfig {
  return cached(file, parseRules)
}

export function loadSubagentNames(file = subagentsFile()): string[] {
  try {
    return cached(file, (text) => {
      const parsed = JSON.parse(text)
      const list: unknown[] = Array.isArray(parsed?.subagents) ? parsed.subagents : []
      return list.map((item: any) => String(item?.name ?? "")).filter(Boolean)
    })
  } catch {
    return []
  }
}

// providerID/modelID 全串匹配，first match wins；pattern 大小写不敏感
export function matchRule(rules: Rule[], model: ModelRef): Rule | null {
  const key = `${model.providerID}/${model.id}`
  for (const rule of rules) {
    if (new RegExp(rule.pattern, "i").test(key)) return rule
  }
  return null
}

export function shouldInject(rule: Rule, agent: string, subagents: string[]): boolean {
  if (rule.agents) return rule.agents.includes(agent)
  return !subagents.includes(agent)
}

// 读失败返回 null，调用方跳过注入不断流
export function loadPrompt(repo: string, file: string): string | null {
  const path = join(repo, file)
  try {
    return cached(path, (text) => text)
  } catch {
    return null
  }
}

export function resolvePrompt(
  cfg: RulesConfig,
  model: ModelRef,
  agent: string,
  subagents: string[],
): { rule: Rule; text: string } | null {
  const rule = matchRule(cfg.rules, model)
  if (!rule) return null
  if (!shouldInject(rule, agent, subagents)) return null
  const text = loadPrompt(cfg.repo, rule.file)
  if (text === null) return null
  return { rule, text }
}
