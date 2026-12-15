/** OpenCode 1.x 兼容入口（尽力支持）：设备授权/API Key 登录 + provider 配置与默认模型。 */
import type { GatewayModel, GoofTokenService } from '../../gooftoken-harness-core/src/index.js'
import { buildLoginInstructions, buildV1ProviderConfig, recommendedSelection, resolveDefaultModel, selectionMatchesCatalog } from './adapter.js'
import { API_KEY_ENV, PROVIDER_ID } from './constants.js'
import { createService } from './service.js'

interface V1Config {
  provider?: Record<string, unknown>
  model?: string
}

interface V1AuthApi {
  type?: string
  key?: string
  access?: string
}

type V1AuthSuccess =
  | { type: 'success'; provider: string; key: string; metadata?: Record<string, string> }
  | { type: 'success'; provider: string; refresh: string; access: string; expires: number }
  | { type: 'failed' }

export function createV1Hooks(service: GoofTokenService) {
  return {
    auth: {
      provider: PROVIDER_ID,
      methods: [
        {
          type: 'oauth' as const,
          label: 'GoofToken 设备登录',
          authorize: async () => {
            const challenge = await service.beginLogin()
            return {
              url: challenge.authorizationUrl,
              instructions: buildLoginInstructions(challenge),
              method: 'auto' as const,
              callback: async (): Promise<V1AuthSuccess> => {
                try {
                  const timeoutMs = Math.max(challenge.expiresAt - Date.now(), 0)
                  await service.waitForLogin({ timeoutMs })
                  const credentials = await service.ensureCredentials()
                  const state = await service.getState()
                  let catalog: GatewayModel[] = []
                  try {
                    catalog = await service.models({ force: true })
                  } catch {
                    catalog = []
                  }
                  if (catalog.length > 0 && !selectionMatchesCatalog(catalog, state.selection)) {
                    const recommended = recommendedSelection(catalog)
                    if (recommended) {
                      await service.saveSelection(recommended.ids, recommended.defaultModel, true).catch(() => undefined)
                    }
                  }
                  return {
                    type: 'success',
                    provider: PROVIDER_ID,
                    key: credentials.key,
                    metadata: {
                      gatewayBaseUrl: credentials.gatewayBaseUrl,
                      email: credentials.account?.email ?? '',
                    },
                  }
                } catch {
                  return { type: 'failed' }
                }
              },
            }
          },
        },
        {
          type: 'api' as const,
          label: 'GoofToken API Key',
          prompts: [
            {
              type: 'text' as const,
              key: 'key',
              message: '粘贴 GoofToken API Key',
              placeholder: 'gt-...',
            },
          ],
          authorize: async (inputs?: Record<string, string>): Promise<V1AuthSuccess> => {
            const key = inputs?.key?.trim() ?? ''
            if (!key) return { type: 'failed' }
            try {
              const credentials = await service.setManualCredential(key)
              return {
                type: 'success',
                provider: PROVIDER_ID,
                key: credentials.key,
                metadata: { gatewayBaseUrl: credentials.gatewayBaseUrl },
              }
            } catch {
              return { type: 'failed' }
            }
          },
        },
      ],
      loader: async (auth: () => Promise<V1AuthApi>) => {
        const value = await auth()
        const apiKey = value.type === 'oauth' ? value.access : value.key
        return apiKey ? { apiKey } : {}
      },
    },
    async config(config: V1Config): Promise<void> {
      const state = await service.getState()
      let catalog: GatewayModel[] = []
      if (state.credential) {
        try {
          catalog = await service.models()
        } catch {
          catalog = []
        }
      }
      const gateway = state.credential?.gatewayBaseUrl ?? service.config.gatewayUrl
      config.provider = config.provider ?? {}
      if (!config.provider[PROVIDER_ID]) {
        config.provider[PROVIDER_ID] = {
          ...buildV1ProviderConfig(gateway, catalog),
          env: [API_KEY_ENV],
        }
      }
      if (!config.model && catalog.length > 0) {
        const defaultModel = resolveDefaultModel(catalog, state.selection) ?? recommendedSelection(catalog)?.defaultModel
        if (defaultModel) config.model = `${PROVIDER_ID}/${defaultModel}`
      }
    },
  }
}

export const v1Plugin = {
  id: PROVIDER_ID,
  async server() {
    const service = createService({ search: true, autoDefaultModel: true })
    return createV1Hooks(service)
  },
}

export default v1Plugin
