import { afterEach, describe, expect, it } from 'vitest';
import viteConfig from '../vite.config.ts';

const ENV_KEYS = [
  'HOST',
  'PORT',
  'VITE_API_BASE_URL',
  'REACT_APP_API_BASE_URL',
  'API_BASE_URL',
] as const;

const originalEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
for (const key of ENV_KEYS) {
  originalEnv[key] = process.env[key];
}

async function resolveViteConfig() {
  const env = { mode: 'development', command: 'serve' as const };
  return typeof viteConfig === 'function' ? await viteConfig(env) : viteConfig;
}

describe('vite.config.ts', () => {
  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it('defaults server host/port to 127.0.0.1:5173 and API base URL to http://127.0.0.1:8000', async () => {
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }

    const config = await resolveViteConfig();
    expect(config.server?.host).toBe('127.0.0.1');
    expect(config.server?.port).toBe(5173);
    expect(config.define?.__API_BASE_URL__).toBe('"http://127.0.0.1:8000"');
  });

  it('honours HOST and PORT environment variables', async () => {
    process.env.HOST = '0.0.0.0';
    process.env.PORT = '4179';

    const config = await resolveViteConfig();
    expect(config.server?.host).toBe('0.0.0.0');
    expect(config.server?.port).toBe(4179);
    expect(config.server?.strictPort).toBe(true);
  });

  it('prefers VITE_API_BASE_URL over REACT_APP_API_BASE_URL and strips trailing slashes', async () => {
    process.env.REACT_APP_API_BASE_URL = 'http://127.0.0.1:9001/';
    let config = await resolveViteConfig();
    expect(config.define?.__API_BASE_URL__).toBe('"http://127.0.0.1:9001"');

    process.env.VITE_API_BASE_URL = 'http://127.0.0.1:9000///';
    config = await resolveViteConfig();
    expect(config.define?.__API_BASE_URL__).toBe('"http://127.0.0.1:9000"');
  });
});
