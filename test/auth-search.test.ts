import { describe, expect, it } from 'vitest'

import { GoofTokenService, createMemoryStore } from '../../gooftoken-harness-core/src/index.js'
import { buildSearchResults } from '../src/adapter.js'
import { beginDeviceAuthorization } from '../src/auth.js'
import { createFakeFetch } from './helpers.js'

describe('device authorization adapter', () => {
  it('returns the login challenge and provisions a key in the callback', async () => {
    const fake = createFakeFetch()
    const service = new GoofTokenService({
      harness: 'opencode',
      store: createMemoryStore(),
      fetch: fake.fetch,
      sleep: async () => undefined,
    })

    const authorization = await beginDeviceAuthorization(service)
    const deviceRequest = fake.requests.find(request => request.url.includes('/oidc/oauth2/device_authorization'))
    expect(new URLSearchParams(deviceRequest?.body ?? '').get('client_id')).toBe('opencode-gooftoken-plugin')
    expect(authorization.url).toBe('https://www.gooftoken.cloud/oidc/device?user_code=ABCD-EFGH')
    expect(authorization.instructions).toContain('ABCD-EFGH')
    expect(authorization.mode).toBe('auto')
    expect(authorization.expiresAt).toBeGreaterThan(Date.now())

    const credential = await authorization.callback()
    expect(credential).toMatchObject({
      type: 'oauth',
      methodID: 'device',
      access: 'sk-test',
      refresh: 'rt-1',
      expires: 0,
      metadata: { gatewayBaseUrl: 'https://gateway.test', email: 'user@example.com' },
    })
    expect(JSON.stringify(credential)).not.toContain('at-1')
    expect(JSON.stringify(credential.metadata)).not.toContain('sk-test')

    const state = await service.getState()
    expect(state.credential?.value).toBe('sk-test')
    expect(state.selection).toMatchObject({
      ids: ['deepseek-v4.1-pro-standard', 'claude-sonnet-5-standard'],
      defaultModel: 'deepseek-v4.1-pro-standard',
      fallback: true,
    })
    const provision = fake.requests.find(request => request.url.includes('/account/provision'))
    expect(provision?.headers.get('authorization')).toBe('Bearer at-1')
  })
})

describe('web search adapter', () => {
  it('runs gt-search through the core service and maps results', async () => {
    const fake = createFakeFetch()
    const service = new GoofTokenService({
      harness: 'opencode',
      store: createMemoryStore({
        version: 1,
        credential: { source: 'manual', value: 'sk-test', gatewayBaseUrl: 'https://gateway.test', configuredAt: 1 },
      }),
      fetch: fake.fetch,
    })

    const response = await service.search('go 1.23', 5)
    expect(buildSearchResults(response)).toEqual([
      { url: 'https://go.dev/blog/go1.23', title: 'Go 1.23', content: 'release notes', time: {} },
    ])
    const search = fake.requests.find(request => request.url.endsWith('/v1/messages'))
    expect(search?.headers.get('authorization')).toBe('Bearer sk-test')
    expect(JSON.parse(search?.body ?? '{}')).toMatchObject({
      model: 'gt-search',
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }],
    })
  })
})
