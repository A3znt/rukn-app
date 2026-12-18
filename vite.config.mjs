import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: fileURLToPath(new URL('./public/', import.meta.url)), emptyOutDir: true,
    // Reuse React between releases so changes to Rukn only invalidate app code.
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'react-runtime', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
    ] } } },
  },
});
