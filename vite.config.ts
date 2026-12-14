import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'chrome100',
    rolldownOptions: {
      output: { codeSplitting: { groups: [
        { name: 'physics', test: /node_modules\/@dimforge/ },
        { name: 'three', test: /node_modules\/three/ },
      ] } },
    },
    chunkSizeWarningLimit: 3000,
  },
})
