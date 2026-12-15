import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = import.meta.dirname

export default defineConfig(({ mode }) => {
  if (mode === 'gui') {
    return {
      build: {
        lib: {
          entry: resolve(root, 'src/gui.ts'),
          formats: ['cjs'],
          fileName: () => 'gui-experimental.cjs',
        },
        rollupOptions: {
          external: ['@opencode/plugin/gui', '@opencode/plugin/rpc'],
          output: {
            exports: 'named',
            inlineDynamicImports: true,
          },
        },
        outDir: 'dist',
        emptyOutDir: false,
        target: 'chrome120',
        minify: false,
        sourcemap: false,
      },
    }
  }
  if (mode === 'v1' || mode === 'cli') {
    return {
      build: {
        lib: {
          entry: resolve(root, mode === 'v1' ? 'src/v1.ts' : 'src/cli.ts'),
          formats: ['es'],
          fileName: () => `${mode}.js`,
        },
        rollupOptions: {
          external: [/^node:/],
          output: { codeSplitting: false },
        },
        outDir: 'dist',
        emptyOutDir: false,
        target: 'node22',
        minify: false,
        sourcemap: false,
      },
    }
  }
  return {
    build: {
      lib: {
        entry: {
          index: resolve(root, 'src/index.ts'),
          tui: resolve(root, 'src/tui.ts'),
          rpc: resolve(root, 'src/rpc.ts'),
        },
        formats: ['es'],
      },
      rollupOptions: {
        external: [/^node:/, '@opencode/plugin', '@opencode/plugin/tui', '@opencode/plugin/rpc'],
        output: {
          entryFileNames: '[name].js',
          chunkFileNames: 'chunks/[name]-[hash].js',
        },
      },
      outDir: 'dist',
      emptyOutDir: true,
      target: 'node22',
      minify: false,
      sourcemap: false,
    },
  }
})
