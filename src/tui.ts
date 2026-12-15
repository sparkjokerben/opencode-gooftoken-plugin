/** OpenCode 2 TUI 插件：/gooftoken 命令查看状态/额度、刷新目录、切换模型与搜索。 */
import { Plugin } from '@opencode/plugin/tui'
import { TUI_COMMAND_ID, TUI_PLUGIN_ID } from './constants.js'
import { GoofTokenRpc } from './rpc.js'

type TuiContext = any

const HELP = '用法：/gooftoken [status|usage|models|refresh|search <关键词>]'

interface StatusOutput {
  text: string
  loggedIn: boolean
}

interface TextOutput {
  text: string
}

interface ModelsOutput extends TextOutput {
  ids: string[]
  defaultModel: string
}

interface SelectModelOutput extends TextOutput {
  model: string
}

function failText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function showAlert(context: TuiContext, title: string, message: string): Promise<void> {
  await context.ui.dialog.alert({ title, message })
}

async function selectModel(context: TuiContext): Promise<void> {
  const rpc = context.client.rpc(GoofTokenRpc)
  const result = await rpc.models({}) as ModelsOutput
  if (result.ids.length === 0) {
    await showAlert(context, 'GoofToken 模型', result.text)
    return
  }
  const picked = await context.ui.dialog.select({
    title: '选择 GoofToken 模型',
    placeholder: '搜索模型 ID',
    current: result.defaultModel || undefined,
    options: result.ids.map(id => ({
      title: id,
      value: id,
      description: id === result.defaultModel ? '当前默认' : undefined,
    })),
    search: (query: any, options: any) => {
      const needle = query.trim().toLowerCase()
      if (!needle) return options
      return options.filter((option: any) => option.title.toLowerCase().includes(needle))
    },
  })
  if (!picked) return
  const selected = await rpc.selectModel({ model: picked }) as SelectModelOutput
  context.ui.toast.show({ message: selected.text, variant: 'success' })
}

async function runCommand(context: TuiContext, rawInput: string): Promise<void> {
  const input = rawInput.trim()
  const [first = '', ...rest] = input.split(/\s+/)
  const command = first.toLowerCase()
  const tail = rest.join(' ').trim()
  try {
    if (!command || command === 'status') {
      const rpc = context.client.rpc(GoofTokenRpc)
      const status = await rpc.status({}) as StatusOutput
      const parts = [status.text]
      if (status.loggedIn) {
        const usage = await rpc.usage({}) as TextOutput
        parts.push(usage.text)
      }
      await showAlert(context, 'GoofToken', parts.join('\n\n'))
      return
    }
    if (command === 'usage' || command === '额度') {
      const usage = await context.client.rpc(GoofTokenRpc).usage({ force: true }) as TextOutput
      await showAlert(context, 'GoofToken 额度', usage.text)
      return
    }
    if (command === 'models' || command === '模型') {
      await selectModel(context)
      return
    }
    if (command === 'refresh' || command === '刷新') {
      const result = await context.client.rpc(GoofTokenRpc).models({ refresh: true }) as ModelsOutput
      await showAlert(context, 'GoofToken 模型目录', result.text)
      return
    }
    if (command === 'search' || command === '搜索') {
      if (!tail) {
        context.ui.toast.show({ message: `${HELP}`, variant: 'warning' })
        return
      }
      const result = await context.client.rpc(GoofTokenRpc).search({ query: tail }) as TextOutput
      await showAlert(context, 'GoofToken 搜索', result.text)
      return
    }
    context.ui.toast.show({ message: HELP, variant: 'warning' })
  } catch (error) {
    context.ui.toast.show({ message: `GoofToken：${failText(error)}`, variant: 'error' })
  }
}

export default Plugin.define({
  id: TUI_PLUGIN_ID,
  setup(context: any) {
    context.keymap.layer(() => ({
      mode: 'global',
      priority: 10,
      commands: [
        {
          id: TUI_COMMAND_ID,
          title: 'GoofToken',
          description: 'GoofToken 状态、额度、模型与搜索',
          group: 'GoofToken',
          palette: true,
          slash: { name: 'gooftoken', aliases: ['gt'], arguments: true },
          run: async (input: any) => {
            await runCommand(context, input ?? '')
          },
        },
      ],
      bindings: [TUI_COMMAND_ID],
    }))
  },
})
