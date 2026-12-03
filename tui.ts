// TUI 弹窗：新 session 首次注入或模型切换时，右上角提示路由结果
import { Plugin } from "@opencode/plugin/tui"
import { routeNotice } from "./rules/rules.ts"

export default Plugin.define({
  id: "jailbreak-router.cli",
  setup(ctx) {
    let lastKey: string | undefined
    const announce = () => {
      const m = ctx.ui.model.current()
      if (!m) return
      const notice = routeNotice({ providerID: m.providerID, id: m.modelID })
      if (notice.key === lastKey) return
      lastKey = notice.key
      ctx.ui.toast.show({ title: "jailbreak-router", message: notice.message, variant: notice.variant, duration: 4000 })
    }
    // session.created 重置去重键，新 session 首次经 model.selected 必弹一次
    const stops = [
      ctx.data.on("session.created", () => { lastKey = undefined }),
      ctx.data.on("session.model.selected", announce),
      ctx.data.on("tui.session.select", announce),
      ctx.data.on("model.updated", announce),
    ]
    announce()
    return () => stops.forEach((stop) => stop())
  },
})
