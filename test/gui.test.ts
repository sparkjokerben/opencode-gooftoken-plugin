// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Command, MenuItem, Panel, Style } from '@opencode/plugin/gui'
import guiPlugin from '../src/gui.js'

const controllers: AbortController[] = []

afterEach(() => {
  for (const controller of controllers.splice(0)) controller.abort()
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

function createRpc(overrides: Record<string, any> = {}): Record<string, any> {
  return {
    status: vi.fn(async () => ({
      text: 'STATUS',
      loggedIn: false,
      connected: false,
      loginPending: false,
      credentialSource: '',
    })),
    usage: vi.fn(async () => ({ text: 'USAGE' })),
    models: vi.fn(async () => ({ text: 'MODELS', ids: [], defaultModel: '', items: [] })),
    selectModel: vi.fn(async ({ model }: { model: string }) => ({ text: `SELECTED ${model}`, model })),
    search: vi.fn(async ({ query }: { query: string }) => ({ text: `RESULTS ${query}` })),
    loginStart: vi.fn(async () => ({
      text: 'START TEXT',
      authorizationUrl: 'https://example.test/device',
      userCode: 'CODE-1',
      expiresAt: 9_999_999_999_999,
      intervalMs: 1000,
    })),
    loginPoll: vi.fn(async () => ({
      status: 'pending',
      message: 'WAITING',
      loggedIn: false,
      retryable: false,
      authorizationUrl: 'https://example.test/device',
      userCode: 'CODE-1',
      expiresAt: 9_999_999_999_999,
      intervalMs: 1000,
    })),
    loginCancel: vi.fn(async () => ({ text: 'CANCELLED' })),
    ...overrides,
  }
}

function setupGui(rpc: Record<string, any>) {
  const controller = new AbortController()
  controllers.push(controller)
  const additions: Array<{ registry: any; item: any }> = []
  const session = {
    key: 'sidecar\ns1',
    id: 's1',
    location: undefined as { directory: string } | undefined,
    server: { id: 'sidecar', client: { rpc: vi.fn(() => rpc) } },
  }
  const ctx: any = {
    id: 'gooftoken.opencode',
    signal: controller.signal,
    options: {},
    client: { rpc: vi.fn(() => rpc) },
    t: (key: string, params: Record<string, unknown> = {}) => {
      const catalog = (guiPlugin as any).i18n as Record<string, Record<string, string>>
      let text = catalog.en?.[key] ?? key
      for (const [name, value] of Object.entries(params)) {
        text = text.replace(`{{${name}}}`, String(value))
      }
      return text
    },
    add(registry: unknown, item: any) {
      additions.push({ registry, item: typeof item === 'function' ? item() : item })
      return () => undefined
    },
    layout: { open: vi.fn() },
    toast: { show: vi.fn() },
    sessions: { current: () => session, list: () => [session] },
    system: { openExternal: vi.fn(), copy: vi.fn(async () => undefined) },
  }
  ;(guiPlugin as any).setup(ctx)
  return { ctx, additions, session }
}

function items(additions: Array<{ registry: any; item: any }>, registry: unknown): any[] {
  return additions.filter(addition => addition.registry === registry).map(addition => addition.item)
}

async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('OpenCode desktop GUI plugin', () => {
  it('registers panel, commands, menu item and style', () => {
    const rpc = createRpc()
    const { ctx, additions, session } = setupGui(rpc)

    const panels = items(additions, Panel)
    expect(panels).toHaveLength(1)
    const panel = panels[0]
    expect(panel).toMatchObject({
      id: 'overview',
      region: 'side',
      width: 360,
      mobile: {
        title: 'GoofToken',
        order: expect.any(Number),
        kind: 'menu',
        icon: 'credit-card',
      },
    })
    const tab1 = panel.list({ session, screen: {}, open: [] })[0]
    const tab2 = panel.list({ session, screen: {}, open: ['overview'] })[0]
    expect(tab1).toBe(tab2)
    expect(tab1).toMatchObject({ id: 'overview', pinned: true, closable: false })
    expect(tab1.title).toBe('GoofToken')

    const commands = items(additions, Command)
    expect(commands.map((command: any) => command.slash.name)).toEqual(expect.arrayContaining(['gooftoken', 'gt']))
    const primary = commands.find((command: any) => command.slash.name === 'gooftoken')
    expect(primary.group).toBe('GoofToken')
    for (const command of commands) {
      ctx.layout.open.mockClear()
      command.run()
      expect(ctx.layout.open).toHaveBeenCalledWith('gooftoken.opencode:overview', session)
    }

    const menuItems = items(additions, MenuItem)
    expect(menuItems).toHaveLength(1)
    expect(menuItems[0]).toMatchObject({ menu: 'session.panel', icon: 'credit-card' })
    ctx.layout.open.mockClear()
    menuItems[0].run()
    expect(ctx.layout.open).toHaveBeenCalledWith('gooftoken.opencode:overview', session)

    const styles = items(additions, Style)
    expect(styles.some((value: unknown) => typeof value === 'string' && value.includes('.gooftoken-panel'))).toBe(true)
  })

  it('shows a toast when the panel command runs without a session', () => {
    const { ctx, additions } = setupGui(createRpc())
    ctx.sessions.current = () => undefined
    const command = items(additions, Command).find((item: any) => item.slash.name === 'gooftoken')
    command.run()
    expect(ctx.layout.open).not.toHaveBeenCalled()
    expect(ctx.toast.show).toHaveBeenCalledWith({
      title: 'GoofToken',
      description: 'Open a session first to use the GoofToken panel.',
    })
  })

  it('scopes RPC calls to the mounted session directory', async () => {
    const rpc = createRpc({
      status: vi.fn(async () => ({
        text: 'STATUS',
        loggedIn: true,
        connected: true,
        loginPending: false,
        credentialSource: 'auto',
      })),
    })
    const { additions, session } = setupGui(rpc)
    session.location = { directory: '/tmp/project' }
    const panel = items(additions, Panel)[0]
    const root = panel.render({ tab: panel.list({ session, screen: {}, open: ['overview'] })[0], session, screen: {} })
    document.body.append(root)
    const location = { location: { directory: '/tmp/project' } }
    await vi.waitFor(() => expect(rpc.usage).toHaveBeenCalledWith({ force: false }, location))
    expect(rpc.status).toHaveBeenCalledWith({}, location)
    expect(rpc.models).toHaveBeenCalledWith({ refresh: false }, location)
  })

  it('clears usage and models when refresh sees a signed-out account', async () => {
    const status = vi.fn()
      .mockResolvedValueOnce({
        text: 'CONNECTED',
        loggedIn: true,
        connected: true,
        loginPending: false,
        credentialSource: 'auto',
      })
      .mockResolvedValue({
        text: 'SIGNED OUT',
        loggedIn: false,
        connected: false,
        loginPending: false,
        credentialSource: '',
      })
    const rpc = createRpc({
      status,
      usage: vi.fn(async () => ({ text: 'USAGE TEXT' })),
      models: vi.fn(async () => ({
        text: 'MODELS TEXT',
        ids: ['m1'],
        defaultModel: 'm1',
        items: [{ id: 'm1', label: 'Model 1 (m1)' }],
      })),
    })
    const { additions, session } = setupGui(rpc)
    const panel = items(additions, Panel)[0]
    const root = panel.render({ tab: panel.list({ session, screen: {}, open: ['overview'] })[0], session, screen: {} })
    document.body.append(root)
    await vi.waitFor(() => expect(root.querySelector('.gooftoken-models-text')?.textContent).toBe('MODELS TEXT'))
    expect(root.querySelector('.gooftoken-usage-text')?.textContent).toBe('USAGE TEXT')

    ;(root.querySelector('.gooftoken-refresh') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(root.querySelector('.gooftoken-status-text')?.textContent).toBe('SIGNED OUT'))
    expect(root.querySelector('.gooftoken-usage-text')?.textContent).toBe('')
    expect(root.querySelector('.gooftoken-models-text')?.textContent).toBe('')
    const select = root.querySelector('.gooftoken-model-select') as HTMLSelectElement
    expect(select.disabled).toBe(true)
    expect([...select.options].map(option => option.value)).toEqual([''])
  })

  it('renders status, usage, models and runs selectModel and search', async () => {
    const status = vi.fn()
      .mockResolvedValueOnce({
        text: 'STATUS TEXT',
        loggedIn: true,
        connected: true,
        loginPending: false,
        credentialSource: 'auto',
      })
      .mockResolvedValue({
        text: 'STATUS UPDATED',
        loggedIn: true,
        connected: true,
        loginPending: false,
        credentialSource: 'auto',
      })
    const rpc = createRpc({
      status,
      usage: vi.fn(async () => ({ text: 'USAGE TEXT' })),
      models: vi.fn(async () => ({
        text: 'MODELS TEXT',
        ids: ['m1', 'm2'],
        defaultModel: 'm2',
        items: [
          { id: 'm1', label: 'Model 1 (m1)' },
          { id: 'm2', label: 'Model 2 (m2)' },
        ],
      })),
      selectModel: vi.fn(async ({ model }: { model: string }) => ({ text: `SELECTED ${model}`, model })),
      search: vi.fn(async ({ query }: { query: string }) => ({ text: `RESULTS ${query}` })),
    })
    const { additions, session } = setupGui(rpc)
    const panel = items(additions, Panel)[0]
    const root = panel.render({ tab: panel.list({ session, screen: {}, open: ['overview'] })[0], session, screen: {} })
    expect(root).toBeInstanceOf(HTMLElement)
    document.body.append(root)

    await vi.waitFor(() => {
      expect(root.textContent).toContain('STATUS TEXT')
      expect(root.textContent).toContain('USAGE TEXT')
      expect(root.textContent).toContain('MODELS TEXT')
    })
    expect(rpc.status).toHaveBeenCalledWith({})
    expect(rpc.usage).toHaveBeenCalledWith({ force: false })
    expect(rpc.models).toHaveBeenCalledWith({ refresh: false })
    expect(root.querySelector('.gooftoken-hint')?.textContent).toContain('OpenCode')
    expect((root.querySelector('.gooftoken-login-button') as HTMLButtonElement).hidden).toBe(true)

    const select = root.querySelector('.gooftoken-model-select') as HTMLSelectElement
    expect(select.disabled).toBe(false)
    expect([...select.options].map(option => option.value)).toEqual(['m1', 'm2'])
    expect([...select.options].map(option => option.textContent)).toEqual(['Model 1 (m1)', 'Model 2 (m2)'])
    expect(select.value).toBe('m2')
    select.value = 'm1'
    select.dispatchEvent(new Event('change'))
    await vi.waitFor(() => expect(rpc.selectModel).toHaveBeenCalledWith({ model: 'm1' }))
    await vi.waitFor(() => expect(root.textContent).toContain('SELECTED m1'))
    expect(root.textContent).toContain('STATUS UPDATED')

    const searchInput = root.querySelector('.gooftoken-search-input') as HTMLInputElement
    searchInput.value = 'go 1.23'
    ;(root.querySelector('.gooftoken-search-button') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(rpc.search).toHaveBeenCalledWith({ query: 'go 1.23' }))
    await vi.waitFor(() => expect(root.querySelector('.gooftoken-search-text')?.textContent).toBe('RESULTS go 1.23'))

    ;(root.querySelector('.gooftoken-force-usage') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(rpc.usage).toHaveBeenCalledWith({ force: true }))
    ;(root.querySelector('.gooftoken-refresh-models') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(rpc.models).toHaveBeenCalledWith({ refresh: true }))
  })

  it('runs login, copies challenge, retries transient errors and stops after authorization', async () => {
    const loginPoll = vi.fn()
      .mockResolvedValueOnce({
        status: 'pending',
        message: 'WAITING',
        loggedIn: false,
        retryable: false,
        authorizationUrl: 'https://example.test/device?code=CODE-1',
        userCode: 'CODE-1',
        expiresAt: 9_999_999_999_999,
        intervalMs: 1000,
      })
      .mockResolvedValueOnce({
        status: 'error',
        message: 'NETWORK RETRY',
        loggedIn: false,
        retryable: true,
        authorizationUrl: '',
        userCode: '',
        expiresAt: 0,
        intervalMs: 0,
      })
      .mockResolvedValueOnce({
        status: 'authorized',
        message: 'SIGNED IN',
        loggedIn: true,
        retryable: false,
        authorizationUrl: '',
        userCode: '',
        expiresAt: 0,
        intervalMs: 0,
      })
    const status = vi.fn()
      .mockResolvedValueOnce({
        text: 'NOT CONNECTED',
        loggedIn: false,
        connected: false,
        loginPending: false,
        credentialSource: '',
      })
      .mockResolvedValue({
        text: 'NOW CONNECTED',
        loggedIn: true,
        connected: true,
        loginPending: false,
        credentialSource: 'auto',
      })
    const rpc = createRpc({
      status,
      usage: vi.fn(async () => ({ text: 'USAGE AFTER LOGIN' })),
      models: vi.fn(async () => ({
        text: 'MODELS AFTER LOGIN',
        ids: ['m1'],
        defaultModel: 'm1',
        items: [{ id: 'm1', label: 'M1 (m1)' }],
      })),
      loginStart: vi.fn(async () => ({
        text: 'START TEXT',
        authorizationUrl: 'https://example.test/device',
        userCode: 'CODE-1',
        expiresAt: 9_999_999_999_999,
        intervalMs: 500,
      })),
      loginPoll,
      loginCancel: vi.fn(async () => ({ text: 'CANCEL TEXT' })),
    })
    const { ctx, additions, session } = setupGui(rpc)
    const panel = items(additions, Panel)[0]
    const root = panel.render({ tab: panel.list({ session, screen: {}, open: ['overview'] })[0], session, screen: {} })
    document.body.append(root)
    await vi.waitFor(() => expect(root.querySelector('.gooftoken-status-text')?.textContent).toBe('NOT CONNECTED'))

    const loginButton = root.querySelector('.gooftoken-login-button') as HTMLButtonElement
    expect(loginButton.hidden).toBe(false)
    expect(loginButton.textContent).toBe('Sign in to GoofToken')
    vi.useFakeTimers()
    loginButton.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(rpc.loginStart).toHaveBeenCalledWith({})
    expect(ctx.system.openExternal).toHaveBeenCalledWith('https://example.test/device')
    expect(root.querySelector('.gooftoken-auth-url')?.textContent).toBe('https://example.test/device')
    expect(root.querySelector('.gooftoken-user-code')?.textContent).toBe('CODE-1')

    ;(root.querySelector('.gooftoken-copy-url') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(0)
    expect(ctx.system.copy).toHaveBeenCalledWith('https://example.test/device')
    ;(root.querySelector('.gooftoken-copy-code') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(0)
    expect(ctx.system.copy).toHaveBeenCalledWith('CODE-1')

    expect(loginPoll).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(999)
    expect(loginPoll).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(loginPoll).toHaveBeenCalledTimes(1)
    expect(root.querySelector('.gooftoken-login-message')?.textContent).toBe('WAITING')

    await vi.advanceTimersByTimeAsync(1000)
    expect(loginPoll).toHaveBeenCalledTimes(2)
    expect(root.querySelector('.gooftoken-login-message')?.textContent).toBe('NETWORK RETRY')

    await vi.advanceTimersByTimeAsync(1000)
    expect(loginPoll).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(0)
    await flush()
    expect(root.querySelector('.gooftoken-login-message')?.textContent).toBe('SIGNED IN')
    expect(root.querySelector('.gooftoken-status-text')?.textContent).toBe('NOW CONNECTED')
    expect(root.querySelector('.gooftoken-usage-text')?.textContent).toBe('USAGE AFTER LOGIN')
    expect(root.querySelector('.gooftoken-models-text')?.textContent).toBe('MODELS AFTER LOGIN')
    expect(root.querySelector('.gooftoken-auth-url')?.textContent).toBe('')

    await vi.advanceTimersByTimeAsync(5000)
    expect(loginPoll).toHaveBeenCalledTimes(3)
  })

  it('shows continue label for pending login and cancels polling', async () => {
    const loginPoll = vi.fn(async () => ({
      status: 'pending',
      message: 'WAITING',
      loggedIn: false,
      retryable: false,
      authorizationUrl: 'https://example.test/device',
      userCode: 'CODE-2',
      expiresAt: 9_999_999_999_999,
      intervalMs: 1000,
    }))
    const rpc = createRpc({
      status: vi.fn(async () => ({
        text: 'PENDING',
        loggedIn: false,
        connected: false,
        loginPending: true,
        credentialSource: '',
      })),
      loginStart: vi.fn(async () => ({
        text: 'START TEXT',
        authorizationUrl: 'https://example.test/device',
        userCode: 'CODE-2',
        expiresAt: 9_999_999_999_999,
        intervalMs: 1000,
      })),
      loginPoll,
      loginCancel: vi.fn(async () => ({ text: 'CANCEL TEXT' })),
    })
    const { additions, session } = setupGui(rpc)
    const panel = items(additions, Panel)[0]
    const root = panel.render({ tab: panel.list({ session, screen: {}, open: ['overview'] })[0], session, screen: {} })
    document.body.append(root)
    await vi.waitFor(() => expect(root.querySelector('.gooftoken-status-text')?.textContent).toBe('PENDING'))
    const loginButton = root.querySelector('.gooftoken-login-button') as HTMLButtonElement
    expect(loginButton.textContent).toBe('Continue sign in')

    vi.useFakeTimers()
    loginButton.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(rpc.loginStart).toHaveBeenCalledWith({})
    await vi.advanceTimersByTimeAsync(1000)
    expect(loginPoll).toHaveBeenCalledTimes(1)
    expect((root.querySelector('.gooftoken-cancel-login') as HTMLButtonElement).hidden).toBe(false)

    ;(root.querySelector('.gooftoken-cancel-login') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(0)
    expect(rpc.loginCancel).toHaveBeenCalledWith({})
    expect(root.querySelector('.gooftoken-login-message')?.textContent).toBe('CANCEL TEXT')
    await vi.advanceTimersByTimeAsync(5000)
    expect(loginPoll).toHaveBeenCalledTimes(1)
  })

  it('stops polling when the panel leaves the DOM', async () => {
    const loginPoll = vi.fn(async () => ({
      status: 'pending',
      message: 'WAITING',
      loggedIn: false,
      retryable: false,
      authorizationUrl: 'https://example.test/device',
      userCode: 'CODE-3',
      expiresAt: 9_999_999_999_999,
      intervalMs: 1000,
    }))
    const rpc = createRpc({
      loginStart: vi.fn(async () => ({
        text: 'START TEXT',
        authorizationUrl: 'https://example.test/device',
        userCode: 'CODE-3',
        expiresAt: 9_999_999_999_999,
        intervalMs: 1000,
      })),
      loginPoll,
    })
    const { additions, session } = setupGui(rpc)
    const panel = items(additions, Panel)[0]
    const root = panel.render({ tab: panel.list({ session, screen: {}, open: ['overview'] })[0], session, screen: {} })
    document.body.append(root)
    await vi.waitFor(() => expect(root.querySelector('.gooftoken-status-text')?.textContent).toBe('STATUS'))
    vi.useFakeTimers()
    ;(root.querySelector('.gooftoken-login-button') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(0)
    root.remove()
    await vi.advanceTimersByTimeAsync(5000)
    expect(loginPoll).not.toHaveBeenCalled()
  })
})
