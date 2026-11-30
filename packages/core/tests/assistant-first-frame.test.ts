import { describe, expect, it } from 'vitest'
import { resolveAssistantStatus } from '../src/index'

describe('0.2.3 AI 助手首帧状态', () => {
  it('aiReady 先于 ai 状态时安全降级，不抛错', () => {
    // 症状：App 的 aiReady 与 AssistantView 的 ai 在不同 effect 中异步置位，
    // 首帧可能出现 ready=true 而 status=null；旧代码直接 ai!.model 抛错，整页空白。
    expect(() => resolveAssistantStatus(null, true)).not.toThrow()
    const status = resolveAssistantStatus(null, true)
    expect(status.ready).toBe(false)
    expect(status.model).toBe('')
    expect(status.encrypted).toBe(false)
  })

  it('状态齐备时展示模型信息', () => {
    const status = resolveAssistantStatus({ model: 'deepseek-chat', encrypted: true }, true)
    expect(status.ready).toBe(true)
    expect(status.model).toBe('deepseek-chat')
    expect(status.encrypted).toBe(true)
  })
})
