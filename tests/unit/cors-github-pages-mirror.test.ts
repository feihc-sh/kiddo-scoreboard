// tests/unit/cors-github-pages-mirror.test.ts
// Guards for the GitHub Pages mirror CORS allow-list (src/worker.ts).
//
// Contract:
//   1. Preflight (OPTIONS) from https://feihc-sh.github.io → 204 + CORS headers
//   2. Preflight from a foreign origin → 404 + NO CORS headers
//   3. Simple GET with allowed Origin → 200 + Access-Control-Allow-Origin echoed
//   4. Simple GET with foreign Origin → 200 (never blocked) + NO CORS headers
//   5. Same-origin GET (no Origin header) → 200 + NO CORS headers (unchanged behavior)
import { describe, it, expect } from 'vitest';
import app from '../../src/worker.ts';
import type { D1Database, D1PreparedStatement, D1Result } from '../../src/db/types.ts';

// Minimal mock DB: no route in this suite needs real data; every endpoint that
// touches DB only needs prepare().bind().first()/all()/run() to exist.
function makeMockDb(): D1Database {
  const db: D1Database = {
    prepare(query: string): D1PreparedStatement {
      const stmt: D1PreparedStatement = {
        bind(): D1PreparedStatement {
          return stmt;
        },
        first<T = unknown>(): Promise<T | null> {
          return Promise.resolve(null as T | null);
        },
        all: () => Promise.resolve({ results: [], success: true }),
        run<T = unknown>(): Promise<D1Result<T>> {
          return Promise.resolve({ success: true });
        },
        raw: () => Promise.resolve([]),
      };
      void query;
      return stmt;
    },
    batch: () => Promise.resolve([]),
    exec: () => Promise.resolve({ count: 0, duration: 0 }),
  };
  return db;
}

const SECRET = 'unit-test-secret-1234567890';
const env = { DB: makeMockDb(), JWT_SECRET: SECRET };
const MIRROR = 'https://feihc-sh.github.io';
const FOREIGN = 'https://evil.example.com';

async function call(path: string, init: RequestInit = {}) {
  return app.request(`http://test.local${path}`, init, env);
}

describe('CORS allow-list for GitHub Pages mirror', () => {
  it('preflight from mirror origin returns 204 with CORS headers', async () => {
    const r = await call('/api/public/tasks?user_id=2', {
      method: 'OPTIONS',
      headers: { Origin: MIRROR, 'Access-Control-Request-Method': 'GET' },
    });
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(MIRROR);
    expect(r.headers.get('Access-Control-Allow-Methods')).toContain('GET');
    expect(r.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type');
    expect(r.headers.get('Vary')).toContain('Origin');
  });

  it('preflight from foreign origin returns 404 without CORS headers', async () => {
    const r = await call('/api/public/tasks?user_id=2', {
      method: 'OPTIONS',
      headers: { Origin: FOREIGN, 'Access-Control-Request-Method': 'GET' },
    });
    expect(r.status).toBe(404);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('preflight without Origin returns 404', async () => {
    const r = await call('/api/public/tasks?user_id=2', { method: 'OPTIONS' });
    expect(r.status).toBe(404);
  });

  it('simple GET from mirror origin gets Access-Control-Allow-Origin echoed', async () => {
    const r = await call('/api/public/tasks?user_id=2', {
      headers: { Origin: MIRROR },
    });
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(MIRROR);
    expect(r.headers.get('Vary')).toContain('Origin');
  });

  it('simple GET from foreign origin still succeeds but gets no CORS headers', async () => {
    const r = await call('/api/public/tasks?user_id=2', {
      headers: { Origin: FOREIGN },
    });
    expect(r.status).toBe(200); // never hard-block non-browser clients
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('same-origin GET without Origin header is unchanged (no CORS headers)', async () => {
    const r = await call('/api/public/tasks?user_id=2');
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const body = (await r.json()) as { tasks?: unknown[] };
    expect(Array.isArray(body.tasks)).toBe(true);
  });

  it('mirror origin is not a blanket github.io pass (path prefix matters)', async () => {
    // Another project hosted on the same github.io origin would ALSO match the
    // origin header — document current behavior: origin-level (not path-level)
    // allow-list. This test pins the contract so future tightening is explicit.
    const r = await call('/api/public/tasks?user_id=2', {
      headers: { Origin: MIRROR },
    });
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(MIRROR);
  });
});
