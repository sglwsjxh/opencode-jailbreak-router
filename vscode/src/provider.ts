// LanguageModelChatProvider 组装：模型发现、注入接线、流式转发、工具调用上报
import * as vscode from "vscode"
import { listModels, streamChat } from "./openai.ts"
import { toOpenAIMessages, toOpenAITools, toolChoiceFromMode } from "./convert.ts"
import { qualifyId, readUpstreams, resolveRulesDir, splitId, vendor } from "./config.ts"
import { findJailbreaksDir, resolveInjection, type Injection } from "./inject.ts"
import type { ChatBody, SSEEvent, Upstream } from "./types.ts"

type AccCall = { id: string; name: string; args: string }

// SSE 的 tool_calls 增量分片按 index 聚合：id/name 首现，arguments 逐段拼接
function accumulateToolCalls(events: unknown[] | undefined, acc: Map<number, AccCall>) {
  if (!Array.isArray(events)) return
  for (const raw of events) {
    const e = raw as { index?: number; id?: string; function?: { name?: string; arguments?: string } }
    const i = e.index ?? 0
    const cur = acc.get(i) ?? { id: "", name: "", args: "" }
    if (e.id) cur.id = e.id
    if (e.function?.name) cur.name = e.function.name
    if (e.function?.arguments) cur.args += e.function.arguments
    acc.set(i, cur)
  }
}

export class JailbreakProvider implements vscode.LanguageModelChatProvider {
  private readonly emitter = new vscode.EventEmitter<void>()
  readonly onDidChangeLanguageModelChatInformation = this.emitter.event

  private readonly ctx: vscode.ExtensionContext

  constructor(ctx: vscode.ExtensionContext) {
    this.ctx = ctx
    ctx.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(`${vendor}.`)) this.emitter.fire()
      }),
    )
  }

  // 每次取现读设置：rulesDir 覆盖与 upstreams 改动即时生效
  private get promptsDir(): string {
    const cfg = vscode.workspace.getConfiguration(vendor)
    return resolveRulesDir(cfg, findJailbreaksDir(this.ctx.extensionPath))
  }

  private upstreams(): Upstream[] {
    const cfg = vscode.workspace.getConfiguration(vendor)
    return readUpstreams(cfg).map((u) => ({ ...u, apiKey: undefined }))
  }

  private async withKey(u: Upstream): Promise<Upstream> {
    const key = await this.ctx.secrets.get(`${vendor}.apiKey.${u.id}`)
    return { ...u, apiKey: key }
  }

  async provideLanguageModelChatInformation(
    options: vscode.PrepareLanguageModelChatModelOptions,
    token: vscode.CancellationToken,
  ): Promise<vscode.LanguageModelChatInformation[]> {
    const out: vscode.LanguageModelChatInformation[] = []
    for (const u of this.upstreams()) {
      const up = await this.withKey(u)
      if (!up.apiKey && !options.silent) {
        const entered = await this.promptKey(up)
        if (!entered) continue
      }
      if (token.isCancellationRequested) break
      try {
        const models = await listModels(up)
        for (const m of models) {
          out.push({
            id: qualifyId(up.id, m.id),
            name: m.name ?? m.id,
            family: splitId(m.id).modelId,
            version: "1.0.0",
            maxInputTokens: m.context_window ?? 128000,
            // 网关无 output 上限字段，取 context 的 1/8 作保守估计
            maxOutputTokens: Math.floor((m.context_window ?? 128000) / 8),
            capabilities: {
              imageInput: m.vision === true || (m.input?.includes("image") ?? false),
              toolCalling: true,
            },
          })
        }
      } catch (error) {
        // 单个 upstream 不可用不影响其它
        console.warn(`[jailbreak-router] 模型发现失败 ${u.id}:`, error)
      }
    }
    return out
  }

  private async promptKey(up: Upstream): Promise<boolean> {
    const key = await vscode.window.showInputBox({
      title: `Jailbreak Router · ${up.id} API Key`,
      prompt: `为 ${up.baseURL} 输入 API Key`,
      password: true,
      ignoreFocusOut: true,
    })
    if (!key) return false
    await this.ctx.secrets.store(`${vendor}.apiKey.${up.id}`, key)
    return true
  }

  async provideLanguageModelChatResponse(
    model: vscode.LanguageModelChatInformation,
    messages: readonly vscode.LanguageModelChatRequestMessage[],
    options: vscode.ProvideLanguageModelChatResponseOptions,
    progress: vscode.Progress<vscode.LanguageModelResponsePart>,
    token: vscode.CancellationToken,
  ): Promise<void> {
    const { upstreamId, modelId } = splitId(model.id)
    const up0 = this.upstreams().find((u) => u.id === upstreamId)
    if (!up0) throw new Error(`未知 upstream: ${upstreamId || "(空)"}`)
    const up = await this.withKey(up0)

    const body: ChatBody = { model: modelId, messages: toOpenAIMessages(messages as never), stream: true }
    const hit: Injection | null = resolveInjection(modelId, this.promptsDir)
    if (hit) body.messages.unshift({ role: "system", content: hit.text })
    const tools = toOpenAITools(options.tools as never)
    if (tools?.length) {
      body.tools = tools
      const choice = toolChoiceFromMode(options.toolMode)
      if (choice) body.tool_choice = choice
    }

    const ac = new AbortController()
    const cancel = token.onCancellationRequested(() => ac.abort())
    const acc = new Map<number, AccCall>()
    try {
      await streamChat(
        up,
        body,
        (e: SSEEvent) => {
          const delta = e.choices?.[0]?.delta
          if (delta?.content) progress.report(new vscode.LanguageModelTextPart(delta.content))
          if (delta?.tool_calls) accumulateToolCalls(delta.tool_calls, acc)
        },
        ac.signal,
      )
      for (const call of acc.values()) {
        if (!call.name) continue
        let input: object = {}
        try {
          input = call.args ? JSON.parse(call.args) : {}
        } catch {
          // 参数残缺时按空对象上报，由 harness 决定重试
        }
        progress.report(new vscode.LanguageModelToolCallPart(call.id, call.name, input))
      }
    } catch (error) {
      if (token.isCancellationRequested) return
      throw error
    } finally {
      cancel.dispose()
    }
  }

  async provideTokenCount(
    _model: vscode.LanguageModelChatInformation,
    text: string | vscode.LanguageModelChatRequestMessage,
    _token: vscode.CancellationToken,
  ): Promise<number> {
    const s = typeof text === "string" ? text : JSON.stringify(text.content ?? "")
    return Math.ceil(s.length / 4)
  }
}
