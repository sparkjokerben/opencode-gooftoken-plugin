#!/usr/bin/env node
import { runHarnessCli, type HarnessAdapter } from '../../gooftoken-harness-core/src/index.js'
import { HARNESS_ID } from './constants.js'

const adapter: HarnessAdapter = {
  id: HARNESS_ID,
  name: 'OpenCode',
  async setup(input) {
    return {
      message: `GoofToken 模型目录 ${input.models.length} 个；OpenCode 插件不会写入 opencode.json，也不会把 API Key 写进配置。`,
      notes: [
        'OpenCode 2 请在 OpenCode 内连接 gooftoken 集成完成登录；CLI 登录后重启 OpenCode，插件会把本机状态同步到 OpenCode 凭据库。',
        'OpenCode 1.x 使用 ./v1 入口，登录后需要重启 OpenCode 以重新读取模型目录。',
      ],
    }
  },
  nextSteps() {
    return [
      '启动 OpenCode，在集成列表选择 GoofToken 并完成设备授权或粘贴 API Key。',
      '在 TUI 运行 /gooftoken 查看状态与额度，或用 /models 选择模型。',
    ]
  },
}

if (process.argv[2] === 'token') {
  process.stderr.write('OpenCode 集成不通过 CLI 输出 API Key；请使用 OpenCode 凭据库或状态文件。\n')
  process.exitCode = 2
} else {
  const code = await runHarnessCli(adapter)
  process.exitCode = code
}
