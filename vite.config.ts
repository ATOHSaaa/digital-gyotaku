import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const repoName = 'digital-gyotaku';

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? `/${repoName}/` : '/',
  plugins: [react()],
});
