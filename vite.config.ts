import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: {
    target: 'esnext',
    // The app loads from disk, not over a network, so one larger chunk is fine.
    chunkSizeWarningLimit: 1000,
    minify: !process.env.TAURI_ENV_DEBUG ? 'oxc' : false,
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
  lint: {
    ignorePatterns: ['dist/**', 'src-tauri/**', 'release/**'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    ignorePatterns: [
      'dist/**',
      'src-tauri/**',
      'release/**',
      '.vscode/**',
      'CHANGELOG.md',
      'pnpm-lock.yaml',
    ],
    singleQuote: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
