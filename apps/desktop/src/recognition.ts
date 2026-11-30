import { HybridSmartParser, recognizeWithChat, type ParsedTodoDraft } from '@focusnotes/core'

const parser = new HybridSmartParser()

/** 桌面端：按用户选择的模式解析待办；大模型失败自动回退本地。 */
export async function parseTodoInput(
  input: string,
  mode: 'local' | 'ai',
  now = new Date(),
): Promise<ParsedTodoDraft> {
  if (mode === 'ai' && window.focusDesktop?.ai?.chat) {
    const result = await recognizeWithChat(
      async (messages) => {
        const api = window.focusDesktop?.ai
        if (!api) return { ok: false, error: '桌面接口不可用' }
        return api.chat([...messages])
      },
      input,
      now,
    )
    if (result) return result
  }
  return parser.parse(input, now)
}

/** 检查大模型是否已配置，决定切换按钮是否可用。 */
export async function loadAiAvailability(): Promise<boolean> {
  try {
    const status = await window.focusDesktop?.ai?.get?.()
    return Boolean(status?.endpoint && status.model && status.hasKey)
  } catch { return false }
}
