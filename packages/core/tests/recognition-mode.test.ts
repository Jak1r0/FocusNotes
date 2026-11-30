import { describe, expect, it } from 'vitest'
import {
  createDefaultExtras,
  normalizeExtras,
  parseRecognitionReply,
  recognizeWithChat,
  type AssistantMessage,
} from '../src/index'

describe('0.2.2 识别模式偏好', () => {
  it('默认使用本地识别，旧档案自动补默认值', () => {
    expect(createDefaultExtras().preferences.ui.taskRecognition).toBe('local')
    const extras = normalizeExtras({ preferences: { ui: { themeMode: 'dark' } } })
    expect(extras.preferences.ui.taskRecognition).toBe('local')
    expect(normalizeExtras({ preferences: { ui: { taskRecognition: 'ai' } } }).preferences.ui.taskRecognition).toBe('ai')
    expect(normalizeExtras({ preferences: { ui: { taskRecognition: 'bogus' } } }).preferences.ui.taskRecognition).toBe('local')
  })
})

describe('0.2.2 大模型识别待办', () => {
  it('从模型 JSON 回复中提取待办草稿', () => {
    const draft = parseRecognitionReply('```json\n{"title":"提交周报","dueAt":"2026-11-27T09:00:00.000Z","important":true,"urgent":false,"tags":["纪念日"]}\n```')
    expect(draft?.title).toBe('提交周报')
    expect(draft?.dueAt).toBe('2026-11-27T09:00:00.000Z')
    expect(draft?.important).toBe(true)
    expect(draft?.tags).toEqual(['纪念日'])
    expect(parseRecognitionReply('无法解析')).toBeNull()
    expect(parseRecognitionReply('{"title":"   "}')).toBeNull()
    expect(parseRecognitionReply('{"title":"无日期"}').dueAt).toBeNull()
  })

  it('通过外部 chat 回调调用模型，失败返回 null', async () => {
    const now = new Date(2026, 10, 26, 10, 0, 0)
    let received: AssistantMessage[] = []
    const draft = await recognizeWithChat(async (messages) => {
      received = messages
      return { ok: true, text: '{"title":"明年十月一是我生日","dueAt":"2027-10-01T23:59:00.000Z","tags":["纪念日"]}' }
    }, '明年十月一是我生日', now)
    expect(draft?.title).toBe('明年十月一是我生日')
    expect(draft?.tags).toEqual(['纪念日'])
    expect(received[0]?.role).toBe('system')
    expect(received[0]?.content).toContain('2026')
    expect(received[1]).toEqual({ role: 'user', content: '明年十月一是我生日' })

    const failed = await recognizeWithChat(async () => ({ ok: false, error: '网络错误' }), '测试', now)
    expect(failed).toBeNull()
  })
})
