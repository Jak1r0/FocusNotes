import type { ParsedTodoDraft } from './types'

/** OpenAI 兼容 chat completions 的最小配置；密钥永不进入这里。 */
export interface AssistantConfig {
  endpoint: string
  model: string
  apiKey: string
  temperature?: number
}

export interface AssistantMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AssistantRequest {
  url: string
  headers: Record<string, string>
  body: string
}

/** 拼接 OpenAI 兼容端点，允许用户填带 /v1 或不带 /v1 的地址。 */
export function assistantEndpoint(endpoint: string): string {
  const base = endpoint.trim().replace(/\/+$/, '')
  if (!base) return ''
  return /\/chat\/completions$/.test(base) ? base : `${base.replace(/\/v1$/, '')}/v1/chat/completions`
}

/** 构造请求；core 只生成参数，真正的 fetch 由宿主（Electron 主进程或移动端）执行。 */
export function buildAssistantRequest(config: AssistantConfig, messages: readonly AssistantMessage[]): AssistantRequest | null {
  const url = assistantEndpoint(config.endpoint)
  if (!url || !config.model.trim() || !config.apiKey.trim() || messages.length === 0) return null
  return {
    url,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model.trim(),
      messages: messages.map((item) => ({ role: item.role, content: item.content })),
      temperature: Math.min(2, Math.max(0, config.temperature ?? 0.4)),
      stream: false,
    }),
  }
}

/** 从 OpenAI 兼容响应里安全取出 assistant 文本。 */
export function parseAssistantReply(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || !choices.length) return null
  const first = choices[0] as { message?: { content?: unknown }; text?: unknown }
  const content = first?.message?.content ?? first?.text
  return typeof content === 'string' && content.trim() ? content.trim() : null
}

/** 把待办压成简短上下文，避免把整份档案塞给模型。 */
export function assistantTaskContext(todos: readonly { title: string; dueAt: string | null; important: boolean; urgent: boolean; completed: boolean }[], now = new Date()): string {
  const open = todos.filter((todo) => !todo.completed).slice(0, 40)
  if (!open.length) return '当前没有未完成待办。'
  return open.map((todo) => {
    const due = todo.dueAt ? new Date(todo.dueAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '无期限'
    return `- ${todo.title}（截止 ${due}${todo.important ? '，重要' : ''}${todo.urgent ? '，紧急' : ''}）`
  }).join('\n') + `\n以上为 ${now.toLocaleDateString('zh-CN')} 的待办。`
}

/** 宿主提供的 chat 能力：桌面走 IPC，移动端走 fetch。 */
export type RecognitionChat = (
  messages: readonly AssistantMessage[]
) => Promise<{ ok: boolean; text?: string; error?: string }>

/** 从大模型的 JSON 回复中提取待办草稿；解析失败返回 null，调用方回退本地识别。 */
export function parseRecognitionReply(text: string | null | undefined): ParsedTodoDraft | null {
  if (typeof text !== 'string' || !text.trim()) return null
  const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let data: Record<string, unknown>
  try { data = JSON.parse(raw) as Record<string, unknown> } catch { return null }
  if (!data || typeof data !== 'object') return null
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  if (!title) return null
  const dueValue = typeof data.dueAt === 'string' ? Date.parse(data.dueAt) : Number.NaN
  return {
    title,
    dueAt: Number.isFinite(dueValue) ? new Date(dueValue).toISOString() : null,
    important: data.important === true,
    urgent: data.urgent === true,
    tags: Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 8) : [],
    confidence: 0.92,
    recognizedTerms: ['大模型识别'],
    warnings: [],
  }
}

/** 通过宿主 chat 回调让大模型解析自然语言待办；失败返回 null。 */
export async function recognizeWithChat(
  chat: RecognitionChat,
  input: string,
  now = new Date(),
): Promise<ParsedTodoDraft | null> {
  const result = await chat([
    {
      role: 'system',
      content: `你是待办解析助手。当前本地日期时间：${now.toLocaleString('zh-CN')}。把用户输入解析为 JSON，字段：title(string), dueAt(ISO 8601 字符串或 null), important(boolean), urgent(boolean), tags(string[])。只输出 JSON，不要其它文字。支持中文日期如"明年十月一"、"下周三"、"明晚八点"。生日/纪念日/周年请给 tags 加"纪念日"。`,
    },
    { role: 'user', content: input },
  ])
  if (!result.ok) return null
  return parseRecognitionReply(result.text)
}

/** AI 助手首帧状态：aiReady 与 status 异步置位顺序不同，必须安全降级。 */
export interface AssistantStatusLike {
  model: string
  encrypted: boolean
}

export function resolveAssistantStatus(
  status: AssistantStatusLike | null | undefined,
  ready: boolean,
): { ready: boolean; model: string; encrypted: boolean; label: string; tip: string } {
  const active = Boolean(ready && status?.model)
  return {
    ready: active,
    model: status?.model ?? '',
    encrypted: status?.encrypted ?? false,
    label: active ? `${status!.model} · 大模型已接入` : '本地规则 · 可接入大模型',
    tip: active ? `已接入 OpenAI 兼容模型${status!.encrypted ? '，密钥加密保存在本机。' : '。'}` : '未配置模型。点此到设置里接入 OpenAI 兼容 API。',
  }
}

/** 大模型服务商预设：OpenAI / DeepSeek / 自定义。选中即填端点与默认模型。 */
export interface ModelPreset {
  id: string
  label: string
  endpoint: string
  model: string
  hint: string
}

export const MODEL_PRESETS: readonly ModelPreset[] = [
  { id: 'openai', label: 'OpenAI', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini', hint: '需要 OpenAI API 密钥' },
  { id: 'deepseek', label: 'DeepSeek', endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hint: '需要 DeepSeek API 密钥' },
  { id: 'custom', label: '自定义', endpoint: '', model: '', hint: '兼容 OpenAI chat completions 的任意接口' },
]

export function resolveModelPreset(id: string): ModelPreset | null {
  return MODEL_PRESETS.find((item) => item.id === id) ?? null
}
