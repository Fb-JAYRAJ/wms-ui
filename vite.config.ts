import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const host = process.env.HOST?.trim() || env.HOST?.trim() || '127.0.0.1';
  const rawPort = process.env.PORT?.trim() || env.PORT?.trim();
  const parsedPort = rawPort ? Number(rawPort) : 5173;
  const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 5173;

  const rawApiBaseUrl =
    process.env.VITE_API_BASE_URL?.trim() ||
    env.VITE_API_BASE_URL?.trim() ||
    process.env.REACT_APP_API_BASE_URL?.trim() ||
    env.REACT_APP_API_BASE_URL?.trim() ||
    process.env.API_BASE_URL?.trim() ||
    env.API_BASE_URL?.trim() ||
    'http://127.0.0.1:8000';

  const apiBaseUrl = rawApiBaseUrl.replace(/\/+$/, '');

  return {
    plugins: [react()],
    define: {
      __API_BASE_URL__: JSON.stringify(apiBaseUrl),
    },
    server: {
      host,
      port,
      strictPort: Boolean(rawPort),
    },
    preview: {
      host,
      port,
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'mantine',
                test: /node_modules\/@mantine\//,
              },
              {
                name: 'react-vendor',
                test: /node_modules\/(react|react-dom|react-router|@tanstack)\//,
              },
            ],
          },
        },
      },
    },
  };
});
