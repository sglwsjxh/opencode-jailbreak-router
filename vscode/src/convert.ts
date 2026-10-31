// harness 请求消息 → OpenAI wire 的单向纯函数转换，不 import vscode，part 靠 duck-typing 识别
import type { OpenAIContentPart, OpenAIMessage, OpenAITool, OpenAIToolCall, ReqMsg, ToolDef } from "./types.ts"

type Part = Record<string, unknown>

const ROLE_ASSISTANT = 2
const TOOL_MODE_AUTO = 1
const TOOL_MODE_REQUIRED = 2

function asPart(raw: unknown): Part | null {
  if (typeof raw !== "object" || raw === null) return null
  return raw as Part
}

// 四种已知形状之外的 part 一律跳过，未知版本 VSCode 加了新 part 也不崩
const isText = (p: Part) => typeof p.value === "string"
const isToolCall = (p: Part) => "callId" in p && "input" in p
const isToolResult = (p: Part) => "callId" in p && "content" in p
const isData = (p: Part) => p.type === "image" || typeof p.mimeType === "string"

function base64Of(data: unknown): string | null {
  if (!ArrayBuffer.isView(data)) return null
  return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("base64")
}

function imageDataUrl(p: Part): OpenAIContentPart | null {
  const b64 = base64Of(p.data)
  if (!b64) return null
  const mime = typeof p.mimeType === "string" ? p.mimeType : "image/png"
  return { type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } }
}

// toolResult.content 里的非文本 part 字符串化降级，序列化失败就退化成标记文本
function flattenContent(content: unknown): string {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  const out: string[] = []
  for (const raw of content) {
    const p = asPart(raw)
    if (!p) continue
    if (isText(p)) {
      out.push(p.value as string)
      continue
    }
    try {
      out.push(JSON.stringify(raw))
    } catch {
      out.push("[unserializable]")
    }
  }
  return out.join("")
}

export function toOpenAIMessages(messages: readonly ReqMsg[]): OpenAIMessage[] {
  const out: OpenAIMessage[] = []
  for (const m of messages ?? []) {
    const role = m.role === ROLE_ASSISTANT ? "assistant" : "user"
    const texts: string[] = []
    const images: OpenAIContentPart[] = []
    const toolCalls: OpenAIToolCall[] = []
    const toolResults: OpenAIMessage[] = []
    for (const raw of m.content ?? []) {
      const p = asPart(raw)
      if (!p) continue
      if (isToolResult(p)) {
        toolResults.push({ role: "tool", tool_call_id: String(p.callId), content: flattenContent(p.content) })
      } else if (isToolCall(p)) {
        // OpenAI 只允许 tool_calls 挂在 assistant 上，harness 的 toolCall 只会出现在 Assistant 消息里
        toolCalls.push({
          id: String(p.callId),
          type: "function",
          function: { name: String(p.name ?? ""), arguments: JSON.stringify(p.input ?? {}) },
        })
      } else if (isData(p)) {
        const img = imageDataUrl(p)
        if (img) images.push(img)
      } else if (isText(p)) {
        texts.push(p.value as string)
      }
    }
    const text = texts.join("")
    if (toolCalls.length) {
      out.push({ role: "assistant", content: text || null, tool_calls: toolCalls })
    } else if (text || images.length) {
      // 有图片时走数组 content（text + image_url），纯文本时保持字符串形态
      const content: string | OpenAIContentPart[] = images.length
        ? (text ? [{ type: "text", text }, ...images] : images)
        : text
      out.push({ role, content })
    }
    for (const tr of toolResults) out.push(tr)
  }
  return out
}

export function toOpenAITools(tools: readonly ToolDef[] | undefined): OpenAITool[] | undefined {
  if (!tools?.length) return undefined
  return tools.map(t => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.inputSchema ?? {} },
  }))
}

export function toolChoiceFromMode(mode: number): "auto" | "required" | undefined {
  if (mode === TOOL_MODE_REQUIRED) return "required"
  if (mode === TOOL_MODE_AUTO) return "auto"
  return undefined
}
