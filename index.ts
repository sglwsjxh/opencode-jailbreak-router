import { Plugin } from "@opencode/plugin"
import { resolvePrompt } from "./rules/rules.ts"
import { log } from "./rules/logger.ts"

export default Plugin.define({
  id: "jailbreak-router",
  async setup(ctx) {
    log.info("jailbreak-router 已加载")
    // 任意会话（主会话与 subagent）一视同仁：命中即前置注入，异常一律吞掉不断流
    await ctx.session.hook("context", (event) => {
      try {
        const hit = resolvePrompt(event.model)
        if (hit) event.system.unshift({ type: "text", text: hit.text })
      } catch (e) {
        // 注入失败不影响请求
        log.error(`注入异常: ${e instanceof Error ? e.message : String(e)}`)
      }
    })
  },
})
