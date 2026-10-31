// VSCode 配置读写：upstreams 来自 settings，rules 目录可由设置覆盖，默认随仓库 submodule
import { homedir } from "node:os"
import { join } from "node:path"
import type { Upstream } from "./types.ts"

// duck-typed 最小 vscode 形状，convert/openai/inject 保持无 vscode 依赖，仅此处接触 API
type VDoc = { get<T>(key: string, fallback: T): T }

export const vendor = "jailbreak-router"

// 带 upstream id 前缀的 model id：多 upstream 同 id 不撞，剥前缀即真实 id，非锚定规则仍命中
export function qualifyId(upstreamId: string, modelId: string) {
  return `${upstreamId}/${modelId}`
}

export function splitId(qualified: string): { upstreamId: string; modelId: string } {
  const i = qualified.indexOf("/")
  if (i <= 0) return { upstreamId: "", modelId: qualified }
  return { upstreamId: qualified.slice(0, i), modelId: qualified.slice(i + 1) }
}

export function readUpstreams(doc: VDoc): Upstream[] {
  const list = doc.get<unknown[]>("upstreams", [])
  const out: Upstream[] = []
  for (const item of list) {
    const id = typeof (item as any)?.id === "string" ? (item as any).id : ""
    const baseURL = typeof (item as any)?.baseURL === "string" ? (item as any).baseURL : ""
    if (id && baseURL) out.push({ id, baseURL })
  }
  return out
}

// 提示词目录：显式设置优先，否则用调用方给的默认（扩展 jailbreaks 副本推导）
export function resolveRulesDir(doc: VDoc, defaultDir: string) {
  const v = doc.get<string>("rulesDir", "")
  if (!v) return defaultDir
  if (v.startsWith("~/")) return join(homedir(), v.slice(2))
  return v
}
