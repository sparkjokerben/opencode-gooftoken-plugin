/** OpenCode 2 服务端插件：GoofToken 集成登录、模型目录、额度、搜索与 RPC。 */
import { Integration, Model, Plugin, Provider } from '@opencode/plugin'
import {
  formatLoginChallenge,
  formatModelCatalog,
  formatSearchResults,
  formatUsage,
  messageOf,
  modelName,
  type GatewayModel,
  type GoofTokenService,
  type ModelSelection,
  type StoredState,
} from '../../gooftoken-harness-core/src/index.js'
import {
  buildProviderSeed,
  buildSearchResults,
  formatOpenCodeStatus,
  mergeSelectedModel,
  recommendedSelection,
  resolveDefaultModel,
  selectionMatchesCatalog,
  toModelOverlay,
} from './adapter.js'
import { beginDeviceAuthorization } from './auth.js'
import {
  API_KEY_ENV,
  INTEGRATION_ID,
  OAUTH_METHOD_ID,
  PROVIDER_ID,
  SEARCH_PROVIDER_ID,
  SERVER_PLUGIN_ID,
} from './constants.js'
import { GoofTokenRpc } from './rpc.js'
import { createService, readPluginOptions } from './service.js'

type ServerContext = any

interface ModelSource {
  gatewayBaseUrl: string
  catalog: GatewayModel[]
  selection: ModelSelection | undefined
}

function loadCatalogForState(service: GoofTokenService, state: StoredState): Promise<GatewayModel[]> {
  if (!state.credential) return Promise.resolve([])
  return service.models().catch(() => [])
}

function providerModels(source: ModelSource, providerID: ReturnType<typeof Provider.ID.make>) {
  return source.catalog.map(model => {
    const overlay = toModelOverlay(model)
    const base = Model.Info.default(providerID, Model.ID.make(model.id))
    return {
      ...base,
      name: overlay.name,
      capabilities: { ...base.capabilities, ...overlay.capabilities },
      limit: { context: overlay.limit.context, output: overlay.limit.output },
    }
  })
}

async function connectIntegrationIfNeeded(ctx: ServerContext, key: string, label: string): Promise<void> {
  const active = await ctx.integration.connection.active(INTEGRATION_ID).catch(() => undefined)
  if (active) {
    const resolved = await ctx.integration.connection.resolve(active).catch(() => undefined)
    const activeKey = resolved?.type === 'key' ? resolved.key : resolved?.type === 'oauth' ? resolved.access : undefined
    if (activeKey === key) return
  }
  await ctx.integration.connect.key({
    integrationID: Integration.ID.make(INTEGRATION_ID),
    key,
    label,
  })
}

async function syncActiveCredential(ctx: ServerContext, service: GoofTokenService): Promise<void> {
  const active = await ctx.integration.connection.active(INTEGRATION_ID).catch(() => undefined)
  if (!active) return
  const resolved = await ctx.integration.connection.resolve(active).catch(() => undefined)
  if (!resolved) return
  const key = resolved.type === 'key' ? resolved.key : resolved.type === 'oauth' ? resolved.access : undefined
  if (!key) return
  const state = await service.getState()
  if (state.credential?.value === key) return
  await service.setManualCredential(key, state.credential?.gatewayBaseUrl ?? service.config.gatewayUrl).catch(() => undefined)
}

function providerInfo(providerID: ReturnType<typeof Provider.ID.make>, gatewayBaseUrl: string) {
  const seed = buildProviderSeed(gatewayBaseUrl)
  return {
    ...Provider.Info.empty(providerID),
    name: seed.name,
    activation: seed.activation,
    package: seed.package,
    settings: seed.settings,
    integrationID: Integration.ID.make(seed.integrationID),
  }
}

function selectionText(selection: ModelSelection | undefined): string {
  return selection ? `${selection.ids.length} 个，默认 ${selection.defaultModel}` : '未选择'
}

function errorText(prefix: string, error: unknown): string {
  return `${prefix}：${messageOf(error)}`
}

const emptyChallenge = {
  authorizationUrl: '',
  userCode: '',
  expiresAt: 0,
  intervalMs: 0,
}

async function registerRpc(
  ctx: ServerContext,
  service: GoofTokenService,
  source: ModelSource,
  reload: (force: boolean) => Promise<void>,
): Promise<void> {
  await ctx.rpc.register(GoofTokenRpc, {
    status: async () => {
      const status = await service.status()
      const lines = formatOpenCodeStatus(status)
      if (!status.loggedIn && !status.credential) lines.push('在 OpenCode 中连接 gooftoken 集成即可登录；也可以运行 GoofToken CLI 后重启。')
      return {
        text: lines.join('\n'),
        loggedIn: status.loggedIn,
        connected: Boolean(status.credential),
        loginPending: status.loginPending,
        credentialSource: status.credential?.source ?? '',
      }
    },
    usage: async (raw: any) => {
      const input = (raw ?? {}) as { force?: boolean }
      try {
        const usage = await service.usage({ force: input.force === true })
        return { text: formatUsage(usage).join('\n') }
      } catch (error) {
        return { text: errorText('读取 GoofToken 额度失败', error) }
      }
    },
    models: async (raw: any) => {
      const input = (raw ?? {}) as { refresh?: boolean }
      if (input.refresh === true) await reload(true)
      const state = await service.getState()
      const catalog = source.catalog
      const defaultModel = resolveDefaultModel(catalog, state.selection) ?? state.selection?.defaultModel ?? ''
      const text = catalog.length > 0
        ? formatModelCatalog(catalog, state.selection).join('\n')
        : 'GoofToken 模型目录为空：请先在 OpenCode 中登录 GoofToken。'
      return {
        text,
        ids: catalog.map(model => model.id),
        defaultModel,
        items: catalog.map(model => ({ id: model.id, label: `${modelName(model)} (${model.id})` })),
      }
    },
    selectModel: async (raw: any) => {
      const modelID = String((raw as { model?: unknown } | undefined)?.model ?? '').trim()
      try {
        if (!modelID) throw new Error('模型 ID 不能为空。')
        const state = await service.getState()
        const selection = await service.saveSelection(mergeSelectedModel(state.selection, modelID), modelID)
        source.selection = selection
        await reload(false)
        return { text: `已将 GoofToken 默认模型切换为 ${selection.defaultModel}。`, model: selection.defaultModel }
      } catch (error) {
        return { text: errorText('切换 GoofToken 模型失败', error), model: modelID }
      }
    },
    search: async (raw: any) => {
      const input = (raw ?? {}) as { query?: unknown; limit?: unknown }
      const query = String(input.query ?? '').trim()
      try {
        if (!query) throw new Error('搜索关键词不能为空。')
        const limit = typeof input.limit === 'number' && Number.isFinite(input.limit) ? input.limit : 5
        const response = await service.search(query, limit)
        return { text: formatSearchResults(response) }
      } catch (error) {
        return { text: errorText('GoofToken 网页搜索失败', error) }
      }
    },
    loginStart: async () => {
      try {
        const challenge = await service.beginLogin()
        return {
          text: formatLoginChallenge(challenge).join('\n'),
          authorizationUrl: challenge.authorizationUrl,
          userCode: challenge.userCode,
          expiresAt: challenge.expiresAt,
          intervalMs: challenge.intervalMs,
        }
      } catch (error) {
        return {
          text: errorText('开始 GoofToken 登录失败', error),
          ...emptyChallenge,
        }
      }
    },
    loginPoll: async () => {
      try {
        const poll = await service.pollLogin()
        if (poll.status === 'pending') {
          return {
            status: poll.status,
            message: '等待在浏览器中确认 GoofToken 登录。',
            loggedIn: false,
            retryable: false,
            authorizationUrl: poll.challenge.authorizationUrl,
            userCode: poll.challenge.userCode,
            expiresAt: poll.challenge.expiresAt,
            intervalMs: poll.challenge.intervalMs,
          }
        }
        if (poll.status === 'authorized') {
          let warning = ''
          try {
            const credentials = await service.ensureCredentials()
            try {
              await connectIntegrationIfNeeded(
                ctx,
                credentials.key,
                credentials.account?.email ? `GoofToken（${credentials.account.email}）` : 'GoofToken',
              )
            } catch {
              warning = '已登录 GoofToken，但连接 OpenCode 集成失败，请在 OpenCode 集成中重新连接。'
            }
            try {
              await reload(true)
            } catch {
              warning = warning || '已登录 GoofToken，但刷新模型与额度失败，请稍后重试。'
            }
          } catch {
            warning = '已登录 GoofToken，但获取 AI Key 失败，请在 OpenCode 集成中重新连接或稍后重试。'
          }
          return {
            status: poll.status,
            message: warning || 'GoofToken 登录成功。',
            loggedIn: true,
            retryable: false,
            ...emptyChallenge,
          }
        }
        return {
          status: poll.status,
          message: poll.message,
          loggedIn: false,
          retryable: Boolean(poll.retryable),
          ...emptyChallenge,
        }
      } catch (error) {
        return {
          status: 'error',
          message: errorText('GoofToken 登录轮询失败', error),
          loggedIn: false,
          retryable: false,
          ...emptyChallenge,
        }
      }
    },
    loginCancel: async () => {
      try {
        await service.cancelLogin()
        return { text: '已取消 GoofToken 登录。' }
      } catch (error) {
        return { text: errorText('取消 GoofToken 登录失败', error) }
      }
    },
  })
}

async function registerTools(
  ctx: ServerContext,
  service: GoofTokenService,
  source: ModelSource,
  reload: (force: boolean) => Promise<void>,
): Promise<void> {
  await ctx.tool.transform((editor: any) => {
    editor.namespace({
      name: 'gooftoken',
      description: 'GoofToken 账号、额度、模型目录与网页搜索工具',
    })

    editor.add({
      name: 'status',
      description: '查看 GoofToken 登录状态、账号信息、网关和当前模型选择（不会显示 API Key）',
      input: { type: 'object', properties: {}, additionalProperties: false },
      options: { namespace: 'gooftoken' },
      execute: async () => {
        try {
          const status = await service.status()
          const lines = formatOpenCodeStatus(status)
          if (!status.loggedIn && !status.credential) lines.push('需要登录：在 OpenCode 中连接 gooftoken 集成（设备授权或 API Key）。')
          return { content: lines.join('\n'), metadata: { loggedIn: status.loggedIn } }
        } catch (error) {
          return { content: errorText('读取 GoofToken 状态失败', error) }
        }
      },
    })

    editor.add({
      name: 'usage',
      description: '查看 GoofToken 账号当前额度、周期用量与余额',
      input: {
        type: 'object',
        properties: { force: { type: 'boolean', description: '跳过 30 秒缓存，强制刷新' } },
        additionalProperties: false,
      },
      options: { namespace: 'gooftoken' },
      execute: async (raw: any) => {
        const input = (raw ?? {}) as { force?: boolean }
        try {
          const usage = await service.usage({ force: input.force === true })
          return { content: formatUsage(usage).join('\n'), metadata: { mode: usage.mode, valid: usage.valid } }
        } catch (error) {
          return { content: errorText('读取 GoofToken 额度失败', error) }
        }
      },
    })

    editor.add({
      name: 'models',
      description: '列出 GoofToken 模型目录与已选模型；可强制刷新目录',
      input: {
        type: 'object',
        properties: { refresh: { type: 'boolean', description: '强制从网关刷新模型目录' } },
        additionalProperties: false,
      },
      options: { namespace: 'gooftoken' },
      execute: async (raw: any) => {
        const input = (raw ?? {}) as { refresh?: boolean }
        try {
          if (input.refresh === true) await reload(true)
          const state = await service.getState()
          const text = source.catalog.length > 0
            ? formatModelCatalog(source.catalog, state.selection).join('\n')
            : 'GoofToken 模型目录为空：请先登录 GoofToken。'
          return {
            content: text,
            metadata: {
              models: source.catalog.map(model => model.id),
              selection: selectionText(state.selection),
            },
          }
        } catch (error) {
          return { content: errorText('读取 GoofToken 模型目录失败', error) }
        }
      },
    })

    editor.add({
      name: 'select_model',
      description: '切换 GoofToken 默认模型为指定调用 ID（例如 deepseek-v4.1-pro-standard）',
      input: {
        type: 'object',
        properties: { model: { type: 'string', description: 'GoofToken 模型目录中的调用 ID' } },
        required: ['model'],
        additionalProperties: false,
      },
      options: { namespace: 'gooftoken' },
      execute: async (raw: any) => {
        const modelID = String((raw as { model?: unknown } | undefined)?.model ?? '').trim()
        try {
          if (!modelID) throw new Error('模型 ID 不能为空。')
          const state = await service.getState()
          const selection = await service.saveSelection(mergeSelectedModel(state.selection, modelID), modelID)
          source.selection = selection
          await reload(false)
          return { content: `已将 GoofToken 默认模型切换为 ${selection.defaultModel}。`, metadata: { model: selection.defaultModel } }
        } catch (error) {
          return { content: errorText('切换 GoofToken 模型失败', error) }
        }
      },
    })

    editor.add({
      name: 'search',
      description: '使用 GoofToken 的 gt-search 网关模型进行网页搜索',
      input: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '搜索关键词' },
          limit: { type: 'number', description: '结果数 1-20，默认 5' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      options: { namespace: 'gooftoken' },
      execute: async (raw: any) => {
        const input = (raw ?? {}) as { query?: unknown; limit?: unknown }
        const query = String(input.query ?? '').trim()
        try {
          if (!query) throw new Error('搜索关键词不能为空。')
          const limit = typeof input.limit === 'number' && Number.isFinite(input.limit) ? input.limit : 5
          const response = await service.search(query, limit)
          return { content: formatSearchResults(response), metadata: { query, results: response.results.length } }
        } catch (error) {
          return { content: errorText('GoofToken 网页搜索失败', error) }
        }
      },
    })
  })
}

async function registerIntegration(ctx: ServerContext, service: GoofTokenService, reload: (force: boolean) => Promise<void>): Promise<void> {
  await ctx.integration.transform((editor: any) => {
    editor.update(INTEGRATION_ID, (integration: any) => {
      integration.name = 'GoofToken'
    })

    editor.method.update({
      integrationID: Integration.ID.make(INTEGRATION_ID),
      method: {
        id: Integration.MethodID.make(OAUTH_METHOD_ID),
        type: 'oauth',
        label: '使用 GoofToken 账号登录（设备授权）',
      },
      authorize: async () => {
        const authorization = await beginDeviceAuthorization(service)
        const callback = authorization.callback().then(async (credential: any) => {
          await reload(true).catch(() => undefined)
          return {
            ...credential,
            methodID: Integration.MethodID.make(credential.methodID),
          }
        })
        return {
          url: authorization.url,
          instructions: authorization.instructions,
          expiresAt: authorization.expiresAt,
          mode: 'auto' as const,
          callback,
        }
      },
      revoke: async () => {
        await service.logout().catch(() => undefined)
      },
      label: (credential: any) => {
        const email = credential.metadata?.email
        return typeof email === 'string' && email ? `GoofToken（${email}）` : 'GoofToken'
      },
    })

    editor.method.update({
      integrationID: Integration.ID.make(INTEGRATION_ID),
      method: { type: 'key', label: '粘贴 GoofToken API Key' },
    })

    editor.method.update({
      integrationID: Integration.ID.make(INTEGRATION_ID),
      method: { type: 'env', names: [API_KEY_ENV] },
    })
  })
}

async function registerModels(ctx: ServerContext, source: ModelSource, autoDefaultModel: boolean): Promise<void> {
  const providerID = Provider.ID.make(PROVIDER_ID)
  await ctx.provider.transform((editor: any) => {
    editor.add({
      info: providerInfo(providerID, source.gatewayBaseUrl),
      models: providerModels(source, providerID),
    })
  })
  await ctx.model.transform((editor: any) => {
    if (!autoDefaultModel) return
    const modelID = resolveDefaultModel(source.catalog, source.selection)
    if (!modelID) return
    if (!editor.get(PROVIDER_ID, modelID)) return
    editor.default.set(PROVIDER_ID, modelID)
  })
}

async function registerWebSearch(ctx: ServerContext, service: GoofTokenService, enabled: boolean): Promise<void> {
  if (!enabled) return
  await ctx.websearch.transform((editor: any) => {
    editor.add({
      id: SEARCH_PROVIDER_ID,
      name: 'GoofToken 搜索',
      execute: async ({ query }: any, { signal }: any) => {
        if (signal.aborted) throw new Error('搜索已取消。')
        const response = await service.search(query, 5)
        if (signal.aborted) throw new Error('搜索已取消。')
        return buildSearchResults(response)
      },
    })
    if (editor.default.get() === undefined) editor.default.set(SEARCH_PROVIDER_ID)
  })
}

export default Plugin.define({
  id: SERVER_PLUGIN_ID,
  async setup(ctx: any) {
    const options = readPluginOptions(ctx.options)
    const service = createService(options)
    const state = await service.getState()
    const catalog = await loadCatalogForState(service, state)
    const source: ModelSource = {
      gatewayBaseUrl: state.credential?.gatewayBaseUrl ?? service.config.gatewayUrl,
      catalog,
      selection: state.selection,
    }

    const reload = async (force: boolean): Promise<void> => {
      await syncActiveCredential(ctx, service)
      const nextState = await service.getState()
      const nextCatalog = nextState.credential
        ? await service.models({ force }).catch(() => source.catalog)
        : []
      source.gatewayBaseUrl = nextState.credential?.gatewayBaseUrl ?? service.config.gatewayUrl
      source.catalog = nextCatalog
      source.selection = nextState.selection
      if (options.autoDefaultModel && nextCatalog.length > 0 && !selectionMatchesCatalog(nextCatalog, nextState.selection)) {
        const recommended = recommendedSelection(nextCatalog)
        if (recommended) {
          source.selection = await service
            .saveSelection(recommended.ids, recommended.defaultModel, true)
            .catch(() => source.selection)
        }
      }
      await ctx.provider.reload()
      await ctx.model.reload()
    }

    await registerIntegration(ctx, service, reload)
    await registerModels(ctx, source, options.autoDefaultModel)
    await registerTools(ctx, service, source, reload)
    await registerWebSearch(ctx, service, options.search)
    await registerRpc(ctx, service, source, reload)

    if (state.credential) {
      await connectIntegrationIfNeeded(ctx, state.credential.value, 'GoofToken（本机状态）').catch(() => undefined)
    }

    await reload(false).catch(() => undefined)

    const controller = new AbortController()
    void (async () => {
      try {
        const stream = ctx.event.subscribe({
          types: ['credential.updated', 'credential.switched', 'integration.updated'],
          signal: controller.signal,
        })
        for await (const event of stream) {
          if (!event) continue
          await reload(false).catch(() => undefined)
        }
      } catch {
        // 事件订阅随服务器或插件卸载结束。
      }
    })()

    return () => {
      controller.abort()
    }
  },
})
