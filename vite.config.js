import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        calendar: resolve('index.html'),
        submit: resolve('submit/index.html'),
        review: resolve('review/index.html')
      }
    }
  }
});
