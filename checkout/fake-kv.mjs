// In-memory stand-in for a Cloudflare KV namespace (get/put/delete/list), for tests and the demo.
export function fakeKV(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    data: m,
    async get(k, type) { const v = m.get(k); return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).sort().map(name => ({ name })), list_complete: true }; },
  };
}
