// OpenAI 兼容上游的 HTTP 客户端：只依赖 types.ts 契约，不碰 vscode，保持 bun 可测
import type { ChatBody, SSEEvent, Upstream, UpstreamModel } from "./types.ts"

const authHeaders = (up: Upstream): Record<string, string> =>
  up.apiKey ? { Authorization: `Bearer ${up.apiKey}` } : {}

export async function listModels(up: Upstream, signal?: AbortSignal): Promise<UpstreamModel[]> {
  let res: Response
  try {
    res = await fetch(`${up.baseURL}/models`, { headers: authHeaders(up), signal })
  } catch (err) {
    throw new Error(`upstream ${up.id} /models 请求失败: ${String(err)}`)
  }
  if (!res.ok) throw new Error(`upstream ${up.id} /models 返回 ${res.status}`)
  const json = (await res.json().catch(() => null)) as { data?: unknown } | null
  if (!json || !Array.isArray(json.data)) return []
  // 网关字段缺失常见：逐字段透传，缺就留 undefined，不报错
  return json.data.map((m): UpstreamModel => {
    const o = (m ?? {}) as Record<string, unknown>
    return {
      id: typeof o.id === "string" ? o.id : String(o.id ?? ""),
      name: typeof o.name === "string" ? o.name : undefined,
      context_window: typeof o.context_window === "number" ? o.context_window : undefined,
      vision: typeof o.vision === "boolean" ? o.vision : undefined,
      input: Array.isArray(o.input) ? (o.input.filter((s) => typeof s === "string") as string[]) : undefined,
    }
  })
}

export async function streamChat(
  up: Upstream,
  body: ChatBody,
  onEvent: (e: SSEEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${up.baseURL}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream", ...authHeaders(up) },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new Error(`upstream ${up.id} /chat/completions 返回 ${res.status} ${detail.slice(0, 200)}`)
  }
  if (!res.body) throw new Error(`upstream ${up.id} 无响应体`)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  // 单个事件块：只取 data: 行，注释行与空行忽略；返回是否遇到 [DONE]
  const handleBlock = (block: string): boolean => {
    const parts: string[] = []
    for (const line of block.split("\n")) {
      if (line.startsWith("data:")) parts.push(line.slice(5).trim())
    }
    if (parts.length === 0) return false
    const data = parts.join("\n")
    if (data === "[DONE]") return true
    try {
      onEvent(JSON.parse(data) as SSEEvent)
    } catch (err) {
      console.warn(`upstream ${up.id} SSE 事件解析失败，跳过: ${String(err)}`)
    }
    return false
  }

  // 只消费完整的空行分隔段，残段留在 buffer 等下个 chunk；返回是否结束
  const flush = (): boolean => {
    let idx: number
    let done = false
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, idx)
      buffer = buffer.slice(idx + 2)
      if (handleBlock(block)) done = true
    }
    return done
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      // \r\n 归一为 \n；chunk 尾部残缺的 \r 不归一，下个 chunk 补上后一起替换
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n")
      if (flush()) return
    }
    buffer += decoder.decode()
    if (buffer.trim()) handleBlock(buffer)
  } finally {
    // abort 或提前 return 时释放 reader
    await reader.cancel().catch(() => {})
  }
}
