import { describe, expect, it } from 'vitest'
import {
  buildSyncPayload,
  createDefaultExtras,
  createGiteeSync,
  syncContentHash,
  type TodoItem,
} from '../src/index'

function todo(patch: Partial<TodoItem> = {}): TodoItem {
  return {
    id: 't1', title: '任务', notes: '', dueAt: null, important: false, urgent: false,
    completed: false, completedAt: null, listId: 'inbox', tags: [],
    createdAt: '2026-11-19T00:00:00.000Z', updatedAt: '2026-11-19T00:00:00.000Z',
    revision: 1, deleted: false, ...patch,
  }
}

describe('syncContentHash 内容指纹', () => {
  it('排除 syncedAt：同一内容不同打包时间得到相同指纹', () => {
    const extras = createDefaultExtras()
    const a = buildSyncPayload([todo()], extras, new Date('2026-01-01T00:00:00.000Z'))
    const b = buildSyncPayload([todo()], extras, new Date('2026-06-01T00:00:00.000Z'))
    expect(syncContentHash(a)).toBe(syncContentHash(b))
  })

  it('键顺序无关：对象插入顺序不同也得到相同指纹', () => {
    const extraA = createDefaultExtras()
    const extraB = JSON.parse(JSON.stringify(extraA))
    expect(syncContentHash(buildSyncPayload([todo()], extraA)))
      .toBe(syncContentHash(buildSyncPayload([todo()], extraB)))
  })

  it('内容变化改变指纹：待办标题或完成状态任一改变都检测到', () => {
    const extras = createDefaultExtras()
    const base = syncContentHash(buildSyncPayload([todo()], extras))
    expect(syncContentHash(buildSyncPayload([todo({ title: '改过的标题' })], extras))).not.toBe(base)
    expect(syncContentHash(buildSyncPayload([todo({ completed: true })], extras))).not.toBe(base)
  })

  it('数组顺序参与指纹：待办顺序变化视为内容变化', () => {
    const extras = createDefaultExtras()
    const a = buildSyncPayload([todo({ id: 'a' }), todo({ id: 'b' })], extras)
    const b = buildSyncPayload([todo({ id: 'b' }), todo({ id: 'a' })], extras)
    expect(syncContentHash(a)).not.toBe(syncContentHash(b))
  })
})

describe('Gitee push 内容未变化时跳过提交', () => {
  const enc = (text: string) => Buffer.from(text, 'utf8').toString('base64')

  it('远端存在且内容一致时返回 skipped 且不发 PUT', async () => {
    const payload = buildSyncPayload([todo()], createDefaultExtras())
    let putCalls = 0
    const fetcher = (async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method === 'GET') {
        return new Response(JSON.stringify({ sha: 'remote-sha', content: enc(JSON.stringify(payload)) }), { status: 200 })
      }
      putCalls += 1
      return new Response(JSON.stringify({ content: { sha: 'new-sha' } }), { status: 200 })
    }) as unknown as typeof fetch

    const sync = createGiteeSync({ owner: 'o', repo: 'r', branch: 'master', token: 't' }, fetcher)
    const result = await sync.push(payload)
    expect(result.skipped).toBe(true)
    expect(result.sha).toBe('remote-sha')
    expect(putCalls).toBe(0)
  })

  it('远端不存在时仍首次创建，不受指纹跳过影响', async () => {
    let postCalls = 0
    const fetcher = (async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method === 'GET') return new Response('', { status: 404 })
      postCalls += 1
      return new Response(JSON.stringify({ content: { sha: 'new-sha' } }), { status: 201 })
    }) as unknown as typeof fetch

    const sync = createGiteeSync({ owner: 'o', repo: 'r', branch: 'master', token: 't' }, fetcher)
    const result = await sync.push(buildSyncPayload([todo()], createDefaultExtras()))
    expect(result.skipped).toBeUndefined()
    expect(postCalls).toBe(1)
  })

  it('远端内容不同时正常提交，返回的 sha 来自服务端', async () => {
    const local = buildSyncPayload([todo({ title: '本地' })], createDefaultExtras())
    const remote = buildSyncPayload([todo({ title: '远端' })], createDefaultExtras())
    let putCalls = 0
    const fetcher = (async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method === 'GET') return new Response(JSON.stringify({ sha: 'remote-sha', content: enc(JSON.stringify(remote)) }), { status: 200 })
      putCalls += 1
      return new Response(JSON.stringify({ content: { sha: 'server-sha' } }), { status: 200 })
    }) as unknown as typeof fetch

    const sync = createGiteeSync({ owner: 'o', repo: 'r', branch: 'master', token: 't' }, fetcher)
    const result = await sync.push(local)
    expect(result.sha).toBe('server-sha')
    expect(putCalls).toBe(1)
  })
})
