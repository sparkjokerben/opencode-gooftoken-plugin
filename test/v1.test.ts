import { describe, expect, it } from 'vitest'

import { GoofTokenService, createMemoryStore } from '../../gooftoken-harness-core/src/index.js'
import { createV1Hooks } from '../src/v1.js'
import { createFakeFetch } from './helpers.js'

function makeService(fake = createFakeFetch()) {
  const service = new GoofTokenService({
    harness: 'opencode',
    store: createMemoryStore({
      version: 1,
      credential: { source: 'manual', value: 'sk-test', gatewayBaseUrl: 'https://gateway.test', configuredAt: 1 },
    }),
    fetch: fake.fetch,
    sleep: async () => undefined,
  })
  return { service, fake }
}

describe('OpenCode 1 compatibility entry', () => {
  it('writes provider config, models and a default model without storing the key', async () => {
    const { service } = makeService()
    const hooks = createV1Hooks(service)

    expect(await hooks.auth.loader(async () => ({ type: 'api', key: 'sk-test' }))).toEqual({ apiKey: 'sk-test' })
    expect(await hooks.auth.loader(async () => ({ type: 'oauth', access: 'sk-access' }))).toEqual({ apiKey: 'sk-access' })

    const config: { provider?: Record<string, any>; model?: string } = {}
    await hooks.config(config)
    const provider = config.provider?.gooftoken
    expect(provider).toMatchObject({
      name: 'GoofToken',
      npm: '@ai-sdk/openai-compatible',
      options: { baseURL: 'https://gateway.test/v1' },
      env: ['GOOFTOKEN_API_KEY'],
    })
    expect(Object.keys(provider.models)).toEqual([
      'deepseek-v4.1-pro-standard',
      'deepseek-v4.1-pro-lite',
      'claude-sonnet-5-standard',
    ])
    expect(config.model).toBe('gooftoken/deepseek-v4.1-pro-standard')
    expect(JSON.stringify(config)).not.toContain('sk-test')
  })

  it('exposes device login challenge in the v1 auth hook', async () => {
    const { service } = makeService()
    const hooks = createV1Hooks(service)
    const method = hooks.auth.methods[0] as { authorize: () => Promise<{ url: string; instructions: string; method: string }> }
    const result = await method.authorize()
    expect(result).toMatchObject({
      url: 'https://www.gooftoken.cloud/oidc/device?user_code=ABCD-EFGH',
      method: 'auto',
    })
    expect(result.instructions).toContain('ABCD-EFGH')
  })
})
