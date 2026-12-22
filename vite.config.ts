import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), viteSingleFile()],
  define: mode === 'review' ? { __CHAPTERS__: readFileSync('.verify/review.json', 'utf8') } : {},
  server: { watch: { ignored: ['**/末日前五天*.html', '**/末日前五天-*.zip', '**/.verify/**'] } },
  build: {
    outDir: mode === 'review' ? 'dist/review' : 'dist',
    target: 'es2022',
    reportCompressedSize: true,
    cssCodeSplit: false,
  },
}))
