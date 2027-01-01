import { describe, expect, it } from 'vitest';
import { shells } from '../../apps/functions/src/cors';

/** Called directly: in debug mode the Functions emulator answers every origin itself, which would hide a mistake here. */
function ask(origin: string | undefined, method = 'GET') {
  const headers: Record<string, string> = {};
  let passed = false;
  const res: any = {
    vary() {},
    setHeader(k: string, v: string) {
      headers[k] = v;
      return res;
    },
    status() {
      return res;
    },
    end() {},
  };
  shells({ headers: { origin }, method } as any, res, () => {
    passed = true;
  });
  return { allowed: headers['Access-Control-Allow-Origin'], passed };
}
describe('cross-origin access', () => {
  it('allows the desktop and phone shells', () => {
    for (const o of ['tauri://localhost', 'http://tauri.localhost', 'capacitor://localhost', 'https://localhost'])
      expect(ask(o)).toEqual({ allowed: o, passed: true });
    expect(ask('tauri://localhost', 'OPTIONS').passed).toBe(false);
  });
  it('allows nobody else', () => {
    for (const o of ['https://evil.example', 'https://localhost.evil.example', 'http://localhost', 'null', undefined])
      expect(ask(o).allowed).toBeUndefined();
  });
});
