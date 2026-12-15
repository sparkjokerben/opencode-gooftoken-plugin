import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import serverPlugin from '../src/index.js'
import { createFakeContext } from './fake-context.js'
import { createFakeFetch, jsonResponse } from './helpers.js'

const cleanup: string[] = []
afterEach(async () => {
  vi.unstubAllGlobals()
  await Promise.all(cleanup.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

async function setupServer(fetchImpl: typeof fetch) {
  vi.stubGlobal('fetch', fetchImpl)
  const dir = await mkdtemp(join(tmpdir(), 'gooftoken-opencode-login-'))
  cleanup.push(dir)
  const { context, calls } = createFakeContext(join(dir, 'state.json'))
  await serverPlugin.setup(context as any)
  return calls
}

describe('OpenCode RPC login flow', () => {
  it('starts device login, authorizes, connects the integration and reloads without leaking secrets', async () => {
    const fake = createFakeFetch()
    const calls = await setupServer(fake.fetch)
    const handlers = calls.rpc.handlers
    const providerReloadsBefore = calls.providerReloads
    const modelReloadsBefore = calls.modelReloads

    const start = await handlers.loginStart({})
    expect(start).toEqual({
      text: expect.stringContaining('ABCD-EFGH'),
      authorizationUrl: 'https://www.gooftoken.cloud/oidc/device?user_code=ABCD-EFGH',
      userCode: 'ABCD-EFGH',
      expiresAt: expect.any(Number),
      intervalMs: 1000,
    })
    expect(start.expiresAt).toBeGreaterThan(Date.now())
    expect(start.text).toContain(start.authorizationUrl)

    const poll = await handlers.loginPoll({})
    expect(poll).toEqual({
      status: 'authorized',
      message: expect.any(String),
      loggedIn: true,
      retryable: false,
      authorizationUrl: '',
      userCode: '',
      expiresAt: 0,
      intervalMs: 0,
    })
    expect(Object.keys(poll).sort()).toEqual([
      'authorizationUrl',
      'expiresAt',
      'intervalMs',
      'loggedIn',
      'message',
      'retryable',
      'status',
      'userCode',
    ])
    expect(JSON.stringify({ start, poll })).not.toMatch(/at-1|rt-1|sk-test|access_token|refresh_token/)
    expect(calls.connectKeys).toEqual([
      {
        integrationID: 'gooftoken',
        key: 'sk-test',
        label: 'GoofToken（user@example.com）',
      },
    ])
    expect(calls.providerReloads).toBe(providerReloadsBefore + 1)
    expect(calls.modelReloads).toBe(modelReloadsBefore + 1)

    const status = await handlers.status({})
    expect(status).toMatchObject({
      loggedIn: true,
      connected: true,
      loginPending: false,
      credentialSource: 'auto',
    })
    expect(JSON.stringify(status)).not.toContain('sk-test')

    const models = await handlers.models({})
    expect(models.defaultModel).toBe('deepseek-v4.1-pro-standard')
    expect(models.items).toEqual([
      { id: 'deepseek-v4.1-pro-standard', label: 'DeepSeek V4.1 Pro -standard (deepseek-v4.1-pro-standard)' },
      { id: 'deepseek-v4.1-pro-lite', label: 'DeepSeek V4.1 Pro -lite (deepseek-v4.1-pro-lite)' },
      { id: 'claude-sonnet-5-standard', label: 'Claude Sonnet 5 -standard (claude-sonnet-5-standard)' },
    ])
    expect(JSON.stringify(models)).not.toContain('sk-test')
  })

  it('skips connecting the integration again when the active connection already uses the key', async () => {
    const fake = createFakeFetch()
    const calls = await setupServer(fake.fetch)
    const handlers = calls.rpc.handlers

    await handlers.loginStart({})
    await handlers.loginPoll({})
    expect(calls.connectKeys).toHaveLength(1)

    calls.activeConnection = { integrationID: 'gooftoken' }
    calls.resolvedConnection = { type: 'key', key: 'sk-test' }
    await handlers.loginStart({})
    const poll = await handlers.loginPoll({})
    expect(poll.status).toBe('authorized')
    expect(calls.connectKeys).toHaveLength(1)

    calls.resolvedConnection = { type: 'oauth', access: 'sk-test' }
    await handlers.loginStart({})
    const oauthPoll = await handlers.loginPoll({})
    expect(oauthPoll.status).toBe('authorized')
    expect(calls.connectKeys).toHaveLength(1)
  })

  it('cancels a pending login and reports no pending login on later poll', async () => {
    const fake = createFakeFetch()
    const calls = await setupServer(fake.fetch)
    const handlers = calls.rpc.handlers

    await handlers.loginStart({})
    const cancel = await handlers.loginCancel({})
    expect(cancel).toEqual({ text: expect.stringContaining('取消') })
    expect((await handlers.status({})).loginPending).toBe(false)

    const poll = await handlers.loginPoll({})
    expect(poll).toMatchObject({
      status: 'error',
      loggedIn: false,
      retryable: false,
      authorizationUrl: '',
      userCode: '',
      expiresAt: 0,
      intervalMs: 0,
    })
    expect(poll.message).toContain('没有等待确认')
    expect(calls.connected).toBe(false)
  })

  it('returns expiresAt 0 and error text when loginStart fails', async () => {
    const fetchImpl = (async () => jsonResponse({ error: 'invalid_client', error_description: 'bad client' }, 400)) as typeof fetch
    const calls = await setupServer(fetchImpl)
    const start = await calls.rpc.handlers.loginStart({})
    expect(start).toMatchObject({
      authorizationUrl: '',
      userCode: '',
      expiresAt: 0,
      intervalMs: 0,
    })
    expect(start.text).toContain('开始 GoofToken 登录失败')
    expect((await calls.rpc.handlers.status({})).loginPending).toBe(false)
  })
})
