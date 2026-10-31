import { Plugin } from "@opencode/plugin"
import { appendFileSync } from "node:fs"
import { join } from "node:path"
import { configDir, loadRules, loadSubagentNames, resolvePrompt, rulesFile } from "./rules.ts"

// console 不落 opencode.log，命中证据写自己的文件；同一 agent+模型+结果只记第一次，长会话不刷量
const seen = new Set<string>()

function note(line: string) {
  if (seen.has(line)) return
  seen.add(line)
  try {
    appendFileSync(join(configDir(), "opencode", "jailbreak-router.log"), `${new Date().toISOString()} ${line}\n`, "utf8")
  } catch {
    // 日志写不进不影响注入
  }
}

export default Plugin.define({
  id: "jailbreak-router",
  async setup(ctx) {
    note(`loaded repo check ${rulesFile()}`)

    await ctx.session.hook("context", (event) => {
      const key = `${event.model.providerID}/${event.model.id}`
      try {
        const cfg = loadRules()
        const hit = resolvePrompt(cfg, event.model, event.agent, loadSubagentNames())
        if (!hit) {
          note(`skip ${key} agent=${event.agent}`)
          return
        }
        const part = { type: "text" as const, text: hit.text }
        if (hit.rule.position === "tail") event.system.push(part)
        else event.system.unshift(part)
        note(`inject ${key} agent=${event.agent} -> ${hit.rule.file} pos=${hit.rule.position ?? "head"} len=${hit.text.length}`)
      } catch (error) {
        note(`skip ${key} agent=${event.agent} error=${String(error)}`)
      }
    })
  },
})
