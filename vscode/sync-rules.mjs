// 把 jailbreaks submodule 与 core 规则表同步进扩展目录，供安装态使用
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, "..")
const src = join(repo, "jailbreaks")
const dst = join(here, "jailbreaks")

if (!existsSync(src) || !statSync(src).isDirectory()) {
  console.error("jailbreaks submodule 未检出，先 git submodule update --init")
  process.exit(1)
}
const mdCount = readdirSync(src).filter((f) => f.endsWith(".md")).length
if (mdCount < 30) {
  console.error(`jailbreaks 目录只有 ${mdCount} 个 md，疑似未检出或半截状态`)
  process.exit(1)
}

mkdirSync(dst, { recursive: true })
const keep = new Set([".git"])
for (const name of readdirSync(dst)) if (!keep.has(name)) rmSync(join(dst, name), { recursive: true, force: true })
cpSync(src, dst, { recursive: true, force: true, filter: (s) => !s.split(/[\\/]/).includes(".git") })

const rules = existsSync(join(repo, "core", "rules.ts")) ? "core/rules.ts 就位" : "缺 core/rules.ts"
console.log(`已同步 jailbreaks(${mdCount} md) 到扩展目录；${rules}`)
