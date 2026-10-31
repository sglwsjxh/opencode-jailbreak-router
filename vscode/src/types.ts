// 跨模块 wire 契约：convert 与 openai 只依赖本文件，不依赖 vscode，保持 bun 可测
export type Upstream = { id: string; baseURL: string; apiKey?: string }

// 上游 /models 的透传形状（网关实测含非标准字段，取用宽容）
export type UpstreamModel = {
  id: string
  name?: string
  context_window?: number
  vision?: boolean
  input?: string[]
}

export type OpenAIContentText = { type: "text"; text: string }
export type OpenAIContentImage = { type: "image_url"; image_url: { url: string } }
export type OpenAIContentPart = OpenAIContentText | OpenAIContentImage

export type OpenAIToolCall = { id: string; type: "function"; function: { name: string; arguments: string } }

export type OpenAIMessage = {
  role: "system" | "user" | "assistant" | "tool"
  content?: string | OpenAIContentPart[] | null
  tool_calls?: OpenAIToolCall[]
  tool_call_id?: string
}

export type OpenAITool = { type: "function"; function: { name: string; description: string; parameters?: object } }

export type ChatBody = {
  model: string
  messages: OpenAIMessage[]
  stream: true
  tools?: OpenAITool[]
  tool_choice?: "auto" | "required"
}

// SSE data: 行解析后的 JSON，形状按 OpenAI chat completion chunk 取用，其余字段透传
export type SSEEvent = {
  choices?: { delta?: { content?: string | null; tool_calls?: unknown[] }; finish_reason?: string | null }[]
  [k: string]: unknown
}

// vscode.LanguageModelChatTool 的结构克隆，convert 不碰 vscode 运行时
export type ToolDef = { name: string; description: string; inputSchema?: object }

// harness 请求消息的结构克隆：role 1=User 2=Assistant；content 元素为 duck-typed parts
export type ReqMsg = { role: number; content: readonly unknown[]; name?: string }
