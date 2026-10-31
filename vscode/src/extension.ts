// 扩展入口：注册 provider 与密钥管理命令；激活事件由 languageModelChatProviders 贡献点自动生成
import * as vscode from "vscode"
import { vendor } from "./config.ts"
import { JailbreakProvider } from "./provider.ts"

export function activate(ctx: vscode.ExtensionContext) {
  vscode.lm.registerLanguageModelChatProvider(vendor, new JailbreakProvider(ctx))
  ctx.subscriptions.push(
    vscode.commands.registerCommand(`${vendor}.manage`, async () => {
      const cfg = vscode.workspace.getConfiguration(vendor)
      const ups = cfg.get<{ id: string }[]>("upstreams", [])
      const picked = await vscode.window.showQuickPick(
        ups.map((u) => ({ label: u.id, description: "设置 API Key" })),
        { title: "Jailbreak Router · 选择 upstream" },
      )
      if (!picked) return
      const key = await vscode.window.showInputBox({
        title: `API Key · ${picked.label}`,
        password: true,
        ignoreFocusOut: true,
      })
      if (key === undefined) return
      if (key === "") await ctx.secrets.delete(`${vendor}.apiKey.${picked.label}`)
      else await ctx.secrets.store(`${vendor}.apiKey.${picked.label}`, key)
      vscode.window.showInformationMessage(`已保存 ${picked.label} 的密钥，重新打开模型管理以刷新列表`)
    }),
  )
}
