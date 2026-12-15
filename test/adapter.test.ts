import { describe, expect, it } from 'vitest'

import type { GatewayModel, LoginChallenge } from '../../gooftoken-harness-core/src/index.js'
import {
  buildDeviceAuthorization,
  buildLoginInstructions,
  buildModelOverlays,
  buildProviderSeed,
  buildSearchResults,
  buildV1ProviderConfig,
  formatOpenCodeStatus,
  mergeSelectedModel,
  recommendedSelection,
  resolveDefaultModel,
  toModelOverlay,
  toOAuthCredential,
} from '../src/adapter.js'

const catalog: GatewayModel[] = [
  { id: 'deepseek-v4.1-pro-standard', baseModel: 'deepseek-v4.1-pro', grade: 2, gradeSuffix: '-standard', displayName: 'DeepSeek V4.1 Pro', vendor: 'deepseek' },
  { id: 'deepseek-v4.1-pro-lite', baseModel: 'deepseek-v4.1-pro', grade: 1, gradeSuffix: '-lite', displayName: 'DeepSeek V4.1 Pro', vendor: 'deepseek' },
  { id: 'claude-sonnet-5-standard', baseModel: 'claude-sonnet-5', grade: 2, gradeSuffix: '-standard', displayName: 'Claude Sonnet 5', vendor: 'anthropic', modalities: { input: ['text', 'image'] } },
]

describe('OpenCode adapter', () => {
  it('maps provider seed to an OpenAI-compatible provider', () => {
    const seed = buildProviderSeed('https://gateway.test/')
    expect(seed).toMatchObject({
      id: 'gooftoken',
      activation: 'auto',
      package: '@opencode/ai/providers/openai-compatible',
      settings: { baseURL: 'https://gateway.test/v1' },
      integrationID: 'gooftoken',
      env: ['GOOFTOKEN_API_KEY'],
    })
  })

  it('maps gateway models to model overlays with limits and modalities', () => {
    const overlays = buildModelOverlays(catalog)
    expect(overlays).toHaveLength(3)
    expect(overlays[0]).toMatchObject({
      id: 'deepseek-v4.1-pro-standard',
      providerID: 'gooftoken',
      name: 'DeepSeek V4.1 Pro -standard',
      capabilities: { tools: true, input: ['text'], output: ['text'] },
      limit: { context: 200_000, output: 64_000 },
    })
    expect(overlays[2]?.capabilities.input).toEqual(['text', 'image'])
    expect(toModelOverlay({ ...catalog[0]!, contextWindow: 128_000, maxOutputTokens: 8_000 }).limit).toEqual({ context: 128_000, output: 8_000 })
  })

  it('resolves default model and recommended selection from the catalog', () => {
    expect(resolveDefaultModel(catalog, { ids: ['deepseek-v4.1-pro-lite'], defaultModel: 'deepseek-v4.1-pro-standard' })).toBe('deepseek-v4.1-pro-standard')
    expect(resolveDefaultModel(catalog, { ids: ['deepseek-v4.1-pro-lite'], defaultModel: 'missing' })).toBe('deepseek-v4.1-pro-lite')
    expect(resolveDefaultModel(catalog, undefined)).toBeUndefined()
    expect(resolveDefaultModel(catalog, { ids: ['missing'], defaultModel: 'missing' })).toBeUndefined()
    expect(recommendedSelection(catalog)).toEqual({
      ids: ['deepseek-v4.1-pro-standard', 'claude-sonnet-5-standard'],
      defaultModel: 'deepseek-v4.1-pro-standard',
    })
    expect(recommendedSelection([])).toBeUndefined()
    expect(mergeSelectedModel({ ids: ['a'], defaultModel: 'a' }, 'b')).toEqual(['a', 'b'])
  })

  it('builds device authorization challenges and instructions in Chinese', () => {
    const challenge: LoginChallenge = {
      authorizationUrl: 'https://www.gooftoken.cloud/oidc/device?user_code=ABCD-EFGH',
      userCode: 'ABCD-EFGH',
      expiresAt: 123,
      intervalMs: 5000,
    }
    const authorization = buildDeviceAuthorization(challenge, async () => toOAuthCredential(
      { issuer: 'https://www.gooftoken.cloud', clientId: 'cid', accessToken: 'at', refreshToken: 'rt', expiresAt: 1 },
      { key: 'sk-test', gatewayBaseUrl: 'https://gateway.test', source: 'auto' },
    ))
    expect(authorization).toMatchObject({
      url: challenge.authorizationUrl,
      expiresAt: 123,
      mode: 'auto',
    })
    expect(authorization.instructions).toContain('ABCD-EFGH')
    expect(authorization.instructions).toContain(challenge.authorizationUrl)
    expect(authorization.instructions).toContain('GoofToken')
    expect(buildLoginInstructions(challenge)).toContain('确认代码')
  })

  it('maps provisioned key into an OAuth credential without leaking the key into metadata', () => {
    const credential = toOAuthCredential(
      { issuer: 'https://www.gooftoken.cloud', clientId: 'cid', accessToken: 'at', refreshToken: 'rt-1', expiresAt: 1 },
      {
        key: 'sk-secret',
        gatewayBaseUrl: 'https://gateway.test',
        source: 'auto',
        account: { email: 'user@example.com', tierName: 'Pro', keyName: 'dsh-gooftoken-plugin' },
      },
    )
    expect(credential).toMatchObject({
      type: 'oauth',
      methodID: 'device',
      refresh: 'rt-1',
      access: 'sk-secret',
      expires: 0,
      metadata: {
        gatewayBaseUrl: 'https://gateway.test',
        keySource: 'auto',
        keyName: 'dsh-gooftoken-plugin',
        email: 'user@example.com',
        tierName: 'Pro',
      },
    })
    expect(JSON.stringify(credential.metadata)).not.toContain('sk-secret')
  })

  it('maps gt-search results to OpenCode websearch results', () => {
    const results = buildSearchResults({
      query: 'go 1.23',
      observedAt: 1,
      results: [{ title: 'Go 1.23', url: 'https://go.dev/blog/go1.23', snippet: 'release notes' }],
    })
    expect(results).toEqual([
      { url: 'https://go.dev/blog/go1.23', title: 'Go 1.23', content: 'release notes', time: {} },
    ])
  })

  it('labels a manual key connection instead of reporting logged out', () => {
    const lines = formatOpenCodeStatus({
      harness: 'opencode',
      loggedIn: false,
      loginPending: false,
      loginExpiresAt: 0,
      credential: { source: 'manual', gatewayBaseUrl: 'https://gateway.test' },
    })
    expect(lines[0]).toBe('GoofToken：已通过 API Key 连接')
    expect(lines.join('\n')).not.toContain('sk-')
    const loggedOut = formatOpenCodeStatus({ harness: 'opencode', loggedIn: false, loginPending: false, loginExpiresAt: 0 })
    expect(loggedOut[0]).toBe('GoofToken：未登录')
  })

  it('builds OpenCode 1 provider config and models', () => {
    const config = buildV1ProviderConfig('https://gateway.test', catalog)
    expect(config).toMatchObject({
      name: 'GoofToken',
      npm: '@ai-sdk/openai-compatible',
      options: { baseURL: 'https://gateway.test/v1' },
      env: ['GOOFTOKEN_API_KEY'],
    })
    const models = config.models as Record<string, { name: string; limit: { context: number } }>
    expect(Object.keys(models)).toEqual(catalog.map(model => model.id))
    expect(models['deepseek-v4.1-pro-standard']?.name).toBe('DeepSeek V4.1 Pro -standard')
    expect(models['claude-sonnet-5-standard']?.limit.context).toBe(200_000)
  })
})
