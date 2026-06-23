import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const repoName = '100-yen-measure';

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? `/${repoName}/` : '/',
  plugins: [react()],
});
