import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from '@svgr/rollup'
import tailwindcss from '@tailwindcss/vite'

import { getBuildDefines } from './scripts/build-defines.js'

export default defineConfig({
  define: getBuildDefines(),
  plugins: [react({ compiler: true }), svgr({ icon: true }), tailwindcss({ optimize: true })],
  resolve: {
    tsconfigPaths: true
  },

  test: {
    environment: 'happy-dom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.{spec,test}.{ts,tsx}'],

    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],

      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/index.{ts,tsx}',

        'src/app.tsx',
        'src/main.tsx',
        'src/router.tsx',

        'src/layouts/**'
      ],

      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90
      }
    },

    pool: 'threads',
    isolate: true,
    fileParallelism: true,
    disableConsoleIntercept: true,
    passWithNoTests: true
  },

  envPrefix: ['VITE_', 'TAURI_ENV_'],

  server: {
    port: 1420,
    strictPort: true,

    watch: {
      ignored: ['**/src-tauri/**']
    }
  }
})
