import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default defineConfig(async (configEnv) => {
  const resolvedViteConfig =
    typeof viteConfig === 'function' ? await viteConfig(configEnv) : viteConfig;

  return mergeConfig(resolvedViteConfig, {
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
    },
  });
});
