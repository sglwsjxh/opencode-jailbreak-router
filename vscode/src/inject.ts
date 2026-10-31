// VSCode 端注入接线：判据只有 model id，统统注入；core 的排除语义在此不生效
import { existsSync } from "node:fs"
import { matchRule, readPromptAt, RULES, type ModelRef } from "../../core/rules.ts"

export type Injection = { file: string; text: string }

// 开发态 extensionPath=vscode/ 目录（jailbreaks 在上一级）；安装态 jailbreaks 打进扩展目录
export function findJailbreaksDir(extensionPath: string): string {
  const packed = `${extensionPath}/jailbreaks`
  if (existsSync(packed)) return packed
  return `${extensionPath}/../jailbreaks`
}

// modelId 为裸 id（未带 upstream 前缀）：provider 先剥前缀再进来
export function resolveInjection(modelId: string, dir: string): Injection | null {
  const model: ModelRef = { providerID: "", id: modelId }
  const rule = matchRule(model, RULES)
  if (!rule) return null
  const text = readPromptAt(dir, rule.file)
  if (text === null) return null
  return { file: rule.file, text }
}
