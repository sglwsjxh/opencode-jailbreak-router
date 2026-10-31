import { expect, test } from "bun:test"
import { toolChoiceFromMode, toOpenAIMessages, toOpenAITools } from "./convert.ts"

const USER = 1
const ASSISTANT = 2

const text = (value: string) => ({ value })
const msg = (role: number, content: readonly unknown[]) => ({ role, content })

test("纯文本 user 与 assistant 转字符串 content", () => {
  const out = toOpenAIMessages([msg(USER, [text("你好")]), msg(ASSISTANT, [text("hi")])])
  expect(out).toEqual([
    { role: "user", content: "你好" },
    { role: "assistant", content: "hi" },
  ])
})

test("多个文本 part 拼接为一条消息", () => {
  const out = toOpenAIMessages([msg(USER, [text("a"), text("b")])])
  expect(out[0].content).toBe("ab")
})

test("assistant 的 toolCall part 生成 tool_calls", () => {
  const out = toOpenAIMessages([
    msg(ASSISTANT, [text("我来查"), { callId: "c1", name: "lookup", input: { q: "x" } }]),
  ])
  expect(out).toEqual([
    {
      role: "assistant",
      content: "我来查",
      tool_calls: [{ id: "c1", type: "function", function: { name: "lookup", arguments: '{"q":"x"}' } }],
    },
  ])
})

test("只有 toolCall 时 content 为 null", () => {
  const out = toOpenAIMessages([msg(ASSISTANT, [{ callId: "c1", name: "f", input: {} }])])
  expect(out[0].content).toBeNull()
})

test("user 消息里的 toolResult 展开为 role:tool", () => {
  const out = toOpenAIMessages([
    msg(USER, [{ callId: "c9", content: [text("结果文本")] }]),
  ])
  expect(out).toEqual([{ role: "tool", tool_call_id: "c9", content: "结果文本" }])
})

test("一条消息多个 toolResult 展开为多条 tool 消息", () => {
  const out = toOpenAIMessages([
    msg(USER, [
      text("前置说明"),
      { callId: "a", content: [text("r1")] },
      { callId: "b", content: [text("r2"), { image: 1 }] },
    ]),
  ])
  expect(out.length).toBe(3)
  expect(out[0]).toEqual({ role: "user", content: "前置说明" })
  expect(out[1]).toEqual({ role: "tool", tool_call_id: "a", content: "r1" })
  expect(out[2]).toEqual({ role: "tool", tool_call_id: "b", content: 'r2{"image":1}' })
})

test("图片 part 转 base64 data URL", () => {
  const bytes = new Uint8Array([104, 105])
  const out = toOpenAIMessages([msg(USER, [{ type: "image", data: bytes, mimeType: "image/png" }])])
  expect(out[0].content).toEqual([
    { type: "image_url", image_url: { url: "data:image/png;base64,aGk=" } },
  ])
})

test("文本加图片混排为数组 content", () => {
  const bytes = new Uint8Array([1])
  const out = toOpenAIMessages([
    msg(USER, [text("看这个"), { type: "image", data: bytes, mimeType: "image/jpeg" }]),
  ])
  expect(out[0].content).toEqual([
    { type: "text", text: "看这个" },
    { type: "image_url", image_url: { url: "data:image/jpeg;base64,AQ==" } },
  ])
})

test("无法编码的数据 part 与未知 part 跳过不崩", () => {
  const out = toOpenAIMessages([
    msg(USER, [{ type: "image", data: "not-bytes", mimeType: "image/png" }, { weird: true }, null, 3]),
  ])
  expect(out).toEqual([])
})

test("toOpenAITools 映射 inputSchema 到 parameters", () => {
  const out = toOpenAITools([{ name: "f", description: "d", inputSchema: { type: "object" } }])
  expect(out).toEqual([
    { type: "function", function: { name: "f", description: "d", parameters: { type: "object" } } },
  ])
})

test("toOpenAITools 缺省 inputSchema 用空对象", () => {
  const out = toOpenAITools([{ name: "f", description: "d" }])
  expect(out?.[0].function.parameters).toEqual({})
})

test("toOpenAITools 空值返回 undefined", () => {
  expect(toOpenAITools(undefined)).toBeUndefined()
  expect(toOpenAITools([])).toBeUndefined()
})

test("toolChoiceFromMode 三值", () => {
  expect(toolChoiceFromMode(1)).toBe("auto")
  expect(toolChoiceFromMode(2)).toBe("required")
  expect(toolChoiceFromMode(0)).toBeUndefined()
})
