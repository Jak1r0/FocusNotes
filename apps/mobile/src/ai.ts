import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  assistantEndpoint,
  buildAssistantRequest,
  parseAssistantReply,
  recognizeWithChat,
  type ParsedTodoDraft,
} from '@focusnotes/core'

export interface MobileAiConfig {
  endpoint: string
  model: string
  apiKey: string
  temperature: number
}

export async function loadMobileAiConfig(preferences: { aiEndpoint: string; aiModel: string; aiTemperature: number }): Promise<MobileAiConfig | null> {
  const apiKey = await AsyncStorage.getItem('focusnotes.ai.key').catch(() => null)
  if (!preferences.aiEndpoint || !preferences.aiModel || !apiKey) return null
  return { endpoint: preferences.aiEndpoint, model: preferences.aiModel, apiKey, temperature: preferences.aiTemperature }
}

/** 让模型把自然语言转换为待办草稿；失败返回 null，交给本地解析器。 */
export async function recognizeWithAi(config: MobileAiConfig, input: string, now = new Date()): Promise<ParsedTodoDraft | null> {
  return recognizeWithChat(async (messages) => {
    const request = buildAssistantRequest(config, messages)
    if (!request) return { ok: false, error: '模型配置不完整' }
    try {
      const response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body })
      if (!response.ok) return { ok: false, error: `HTTP ${response.status}` }
      const text = parseAssistantReply(await response.json())
      return text ? { ok: true, text } : { ok: false, error: '模型未返回内容' }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '网络错误' }
    }
  }, input, now)
}

export { assistantEndpoint }
