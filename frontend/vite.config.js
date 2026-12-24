import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Keep the REACT_APP_ names from the Create React App days, so existing
  // frontend/.env files keep working (VITE_ works too).
  envPrefix: ['VITE_', 'REACT_APP_'],
  server: {
    // PORT=3001 npm run dev still moves the dev server, as it did with CRA
    port: Number(process.env.PORT) || 3000,
    strictPort: true,
  },
  preview: { port: Number(process.env.PORT) || 3000 },
  build: {
    outDir: 'build', // the folder CRA used; already in .gitignore
  },
  test: {
    environment: 'jsdom',
    globals: true, // test(), expect() and vi without imports, like Jest
    setupFiles: './src/setupTests.js',
    css: false,
  },
});
