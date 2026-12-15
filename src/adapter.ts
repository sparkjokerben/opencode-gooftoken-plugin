/** OpenCode 2 配置形状的纯映射；不依赖 OpenCode 运行时，便于单测。 */
import {
  defaultModelSelection,
  formatLoginChallenge,
  formatStatus,
  modelContextWindow,
  modelInput,
  modelMaxOutputTokens,
  modelName,
  selectionFromIds,
  type Credentials,
  type GatewayModel,
  type Grant,
  type LoginChallenge,
  type ModelSelection,
  type SearchResponse,
  type StatusSnapshot,
} from '../../gooftoken-harness-core/src/index.js'
import {
  API_KEY_ENV,
  INTEGRATION_ID,
  OAUTH_METHOD_ID,
  OPENAI_COMPATIBLE_PACKAGE,
  PROVIDER_ID,
} from './constants.js'

export interface OpenCodeProviderSeed {
  id: string
  name: string
  activation: 'auto' | 'enabled' | 'disabled'
  package: string
  settings: Record<string, unknown>
  integrationID: string
  env: string[]
}

export interface OpenCodeModelOverlay {
  id: string
  modelID: string
  providerID: string
  name: string
  capabilities: { tools: boolean; input: string[]; output: string[] }
  limit: { context: number; output: number }
}

export interface OpenCodeSearchResult {
  url: string
  title: string
  content: string
  time: { published?: number }
}

export interface OAuthCredentialLike {
  type: 'oauth'
  methodID: string
  refresh: string
  access: string
  expires: number
  metadata: Record<string, unknown>
}

export interface DeviceAuthorizationLike {
  url: string
  instructions: string
  expiresAt: number
  mode: 'auto'
  callback: () => Promise<OAuthCredentialLike>
}

export function formatOpenCodeStatus(status: StatusSnapshot): string[] {
  const lines = formatStatus(status)
  if (status.credential && !status.loggedIn) {
    lines[0] = 'GoofToken：已通过 API Key 连接'
  }
  return lines
}

export function trimGateway(gatewayBaseUrl: string): string {
  return gatewayBaseUrl.trim().replace(/\/+$/, '')
}

export function providerBaseUrl(gatewayBaseUrl: string): string {
  return `${trimGateway(gatewayBaseUrl)}/v1`
}

export function buildProviderSeed(gatewayBaseUrl: string): OpenCodeProviderSeed {
  return {
    id: PROVIDER_ID,
    name: 'GoofToken',
    activation: 'auto',
    package: OPENAI_COMPATIBLE_PACKAGE,
    settings: { baseURL: providerBaseUrl(gatewayBaseUrl) },
    integrationID: INTEGRATION_ID,
    env: [API_KEY_ENV],
  }
}

export function toModelOverlay(model: GatewayModel): OpenCodeModelOverlay {
  const input = modelInput(model)
  return {
    id: model.id,
    modelID: model.id,
    providerID: PROVIDER_ID,
    name: modelName(model),
    capabilities: {
      tools: true,
      input: input?.includes('image') ? ['text', 'image'] : ['text'],
      output: ['text'],
    },
    limit: {
      context: modelContextWindow(model),
      output: modelMaxOutputTokens(model),
    },
  }
}

export function buildModelOverlays(models: readonly GatewayModel[]): OpenCodeModelOverlay[] {
  return models.map(toModelOverlay)
}

/** 返回 OpenCode 默认模型 ID；没有可用的核心选择时为 undefined。 */
export function resolveDefaultModel(
  catalog: readonly GatewayModel[],
  selection: ModelSelection | undefined,
): string | undefined {
  if (!selection) return undefined
  const available = new Set(catalog.map(model => model.id))
  if (selection.defaultModel && available.has(selection.defaultModel)) return selection.defaultModel
  return selection.ids.find(id => available.has(id))
}

/** 首次登录后推荐档位；目录为空时返回 undefined。 */
export function recommendedSelection(catalog: readonly GatewayModel[]): { ids: string[]; defaultModel: string } | undefined {
  const selection = defaultModelSelection(catalog)
  if (selection.ids.length === 0 || !selection.defaultModel) return undefined
  return selection
}

export function mergeSelectedModel(current: ModelSelection | undefined, modelID: string): string[] {
  const ids = new Set(current?.ids ?? [])
  ids.add(modelID)
  return [...ids]
}

export function selectionMatchesCatalog(catalog: readonly GatewayModel[], selection: ModelSelection | undefined): boolean {
  if (!selection) return false
  return selectionFromIds(catalog, selection.ids) !== null
}

export function buildSearchResults(response: SearchResponse): OpenCodeSearchResult[] {
  return response.results.map(result => ({
    url: result.url,
    title: result.title,
    content: result.snippet,
    time: {},
  }))
}

export function buildLoginInstructions(challenge: LoginChallenge): string {
  return formatLoginChallenge(challenge).join('\n')
}

export function buildDeviceAuthorization(challenge: LoginChallenge, callback: () => Promise<OAuthCredentialLike>): DeviceAuthorizationLike {
  return {
    url: challenge.authorizationUrl,
    instructions: buildLoginInstructions(challenge),
    expiresAt: challenge.expiresAt,
    mode: 'auto',
    callback,
  }
}

export function toOAuthCredential(grant: Grant, credentials: Credentials): OAuthCredentialLike {
  return {
    type: 'oauth',
    methodID: OAUTH_METHOD_ID,
    refresh: grant.refreshToken || 'gooftoken',
    access: credentials.key,
    // 0 表示 OpenCode 不主动刷新；Key 由 GoofToken 账号 provision 管理。
    expires: 0,
    metadata: {
      gatewayBaseUrl: credentials.gatewayBaseUrl,
      keySource: credentials.source,
      keyName: credentials.account?.keyName ?? '',
      email: credentials.account?.email ?? '',
      tierName: credentials.account?.tierName ?? '',
    },
  }
}

export function buildV1Models(catalog: readonly GatewayModel[]): Record<string, Record<string, unknown>> {
  const models: Record<string, Record<string, unknown>> = {}
  for (const model of catalog) {
    const overlay = toModelOverlay(model)
    models[overlay.id] = {
      id: overlay.id,
      name: overlay.name,
      attachment: overlay.capabilities.input.includes('image'),
      tool_call: true,
      limit: { context: overlay.limit.context, output: overlay.limit.output },
      options: {},
    }
  }
  return models
}

export function buildV1ProviderConfig(gatewayBaseUrl: string, catalog: readonly GatewayModel[]): Record<string, unknown> {
  return {
    name: 'GoofToken',
    npm: '@ai-sdk/openai-compatible',
    options: { baseURL: providerBaseUrl(gatewayBaseUrl) },
    env: [API_KEY_ENV],
    models: buildV1Models(catalog),
  }
}
