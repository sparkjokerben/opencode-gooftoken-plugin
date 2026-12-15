export function createFakeContext(statePath: string) {
  const calls: Record<string, any> = {
    provider: undefined,
    providerReloads: 0,
    modelReloads: 0,
    methods: [],
    tools: [],
    namespace: undefined,
    websearch: undefined,
    rpc: undefined,
    connected: false,
    connectKeys: [],
    activeConnection: undefined,
    resolvedConnection: undefined,
  }
  const context = {
    options: { statePath },
    integration: {
      transform: async (callback: (editor: any) => void) => {
        callback({
          update(id: string, update: (integration: { id: string; name: string }) => void) {
            const integration = { id, name: id }
            update(integration)
            calls.integration = integration
          },
          method: {
            update(input: any) {
              calls.methods.push(input.method)
            },
          },
        })
        return { dispose: async () => undefined }
      },
      connection: {
        active: async () => calls.activeConnection,
        resolve: async () => calls.resolvedConnection,
      },
      connect: {
        key: async (input: any) => {
          calls.connected = true
          calls.connectKeys.push(input)
        },
      },
    },
    provider: {
      transform: async (callback: (editor: any) => void) => {
        callback({
          add(input: any) {
            calls.provider = input
          },
        })
        return { dispose: async () => undefined }
      },
      reload: async () => {
        calls.providerReloads += 1
      },
    },
    model: {
      transform: async (callback: (editor: any) => void) => {
        callback({
          get: () => undefined,
          default: { set: () => undefined },
        })
        return { dispose: async () => undefined }
      },
      reload: async () => {
        calls.modelReloads += 1
      },
    },
    tool: {
      transform: async (callback: (editor: any) => void) => {
        callback({
          namespace(namespace: unknown) {
            calls.namespace = namespace
          },
          add(tool: any) {
            calls.tools.push(tool)
          },
        })
        return { dispose: async () => undefined }
      },
    },
    websearch: {
      transform: async (callback: (editor: any) => void) => {
        callback({
          add(provider: any) {
            calls.websearch = provider
          },
          default: { get: () => undefined, set: () => undefined },
        })
        return { dispose: async () => undefined }
      },
      reload: async () => undefined,
    },
    rpc: {
      register: async (definition: any, handlers: any) => {
        calls.rpc = { definition, handlers }
        return { events: { emit: async () => undefined }, dispose: async () => undefined }
      },
    },
    event: {
      subscribe: () => (async function* () {})(),
    },
  }
  return { context, calls }
}
