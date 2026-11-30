// 分级日志：写入 logs/ 目录，按日期分文件，追加写不阻塞主流程
import { appendFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

export type Level = "debug" | "info" | "warn" | "error"

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 }

// 日志目录随本文件位置推导，无机器专属路径
export const logsDir = fileURLToPath(new URL("../logs/", import.meta.url))

let minLevel: Level = "info"

export function setLevel(level: Level) {
  minLevel = level
}

function write(level: Level, msg: string) {
  if (LEVELS[level] < LEVELS[minLevel]) return
  try {
    mkdirSync(logsDir, { recursive: true })
    const now = new Date()
    const day = now.toISOString().slice(0, 10)
    const line = `${now.toISOString()} [${level.toUpperCase()}] ${msg}\n`
    appendFileSync(join(logsDir, `plugin-${day}.log`), line)
  } catch {
    // 日志失败不影响主流程
  }
}

export const log = {
  debug: (m: string) => write("debug", m),
  info: (m: string) => write("info", m),
  warn: (m: string) => write("warn", m),
  error: (m: string) => write("error", m),
}