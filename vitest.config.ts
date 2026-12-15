import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

const root = import.meta.dirname

export default defineConfig({
  resolve: {
    alias: [
      { find: '@opencode/plugin/tui', replacement: resolve(root, 'src/host-stubs/plugin-tui.ts') },
      { find: '@opencode/plugin/rpc', replacement: resolve(root, 'src/host-stubs/plugin-rpc.ts') },
      { find: '@opencode/plugin/gui', replacement: resolve(root, 'src/host-stubs/plugin-gui.ts') },
      { find: '@opencode/plugin', replacement: resolve(root, 'src/host-stubs/plugin.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
})
