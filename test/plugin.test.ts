import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import serverPlugin from '../src/index.js'
import { createFakeContext } from './fake-context.js'

const cleanup: string[] = []
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

describe('OpenCode 2 server plugin wiring', () => {
  it('registers integration, provider, tools, websearch and RPC without leaking a key', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gooftoken-opencode-'))
    cleanup.push(dir)
    const { context, calls } = createFakeContext(join(dir, 'state.json'))

    await serverPlugin.setup(context as any)

    expect(calls.integration).toEqual({ id: 'gooftoken', name: 'GoofToken' })
    expect(calls.methods.map((method: any) => method.type)).toEqual(['oauth', 'key', 'env'])
    expect(calls.provider.info).toMatchObject({
      id: 'gooftoken',
      name: 'GoofToken',
      activation: 'auto',
      package: '@opencode/ai/providers/openai-compatible',
      settings: { baseURL: 'https://code.gooftoken.cloud/v1' },
    })
    expect(calls.provider.models).toEqual([])
    expect(calls.namespace).toEqual({ name: 'gooftoken', description: expect.any(String) })
    expect(calls.tools.map((tool: any) => tool.name)).toEqual(['status', 'usage', 'models', 'select_model', 'search'])
    expect(calls.websearch.id).toBe('gooftoken')
    expect(Object.keys(calls.rpc.definition.methods)).toEqual([
      'status',
      'usage',
      'models',
      'selectModel',
      'search',
      'loginStart',
      'loginPoll',
      'loginCancel',
    ])
    expect(calls.rpc.definition.methods.status.output.required).toEqual([
      'text',
      'loggedIn',
      'connected',
      'loginPending',
      'credentialSource',
    ])
    expect(calls.rpc.definition.methods.models.output.required).toEqual(['text', 'ids', 'defaultModel', 'items'])

    const status = await calls.rpc.handlers.status({})
    expect(status).toMatchObject({
      loggedIn: false,
      connected: false,
      loginPending: false,
      credentialSource: '',
    })
    expect(Object.keys(status).sort()).toEqual(['connected', 'credentialSource', 'loggedIn', 'loginPending', 'text'])
    expect(status.text).toContain('GoofToken')
    expect(status.text).not.toContain('sk-')

    const models = await calls.rpc.handlers.models({})
    expect(models).toEqual({ text: expect.any(String), ids: [], defaultModel: '', items: [] })
    expect(calls.connected).toBe(false)
  })
})
