import test from "node:test";
import assert from "node:assert/strict";
import {
  EXCLUDED_PREFETCH_PATH,
  PAGE_CACHE_TTL_MS,
  createPageCache,
  isCacheablePage,
} from "../pageCache.ts";

function makePage(overrides = {}) {
  return {
    screen: "orders",
    url: "/orders/",
    data: { rows: [1, 2] },
    role: "SALES",
    user: { id: "1", name: "Nadia" },
    csrf: "csrf",
    demo: true,
    today: "2026-12-19",
    messages: [{ text: "Tersimpan", type: "success" }],
    ...overrides,
  };
}

test("EXCLUDED_PREFETCH_PATH skips sensitive routes and allows operational routes", () => {
  for (const path of [
    "/logout/",
    "/login/",
    "/design-system/",
    "/team/",
    "/team/add/",
    "/team/backup/",
    "/account/password/",
    "/company-data/source/4/",
  ]) {
    assert.equal(EXCLUDED_PREFETCH_PATH.test(path), true, path);
  }
  for (const path of ["/", "/orders/", "/orders/12/", "/customers/", "/stock/"]) {
    assert.equal(EXCLUDED_PREFETCH_PATH.test(path), false, path);
  }
});

test("isCacheablePage rejects forms, auth, secrets, offline snapshots and errored pages", () => {
  assert.equal(isCacheablePage(makePage()), true);
  assert.equal(isCacheablePage(makePage({ user: null })), false);
  assert.equal(isCacheablePage(makePage({ savedAt: "2026-12-19T12:00:00Z" })), false);
  assert.equal(isCacheablePage(makePage({ screen: "order_form", url: "/orders/new/" })), false);
  assert.equal(isCacheablePage(makePage({ screen: "form", url: "/account/password/" })), false);
  assert.equal(isCacheablePage(makePage({ url: "/orders/12/edit/" })), false);
  assert.equal(isCacheablePage(makePage({ url: "/team/" })), false);
  assert.equal(isCacheablePage(makePage({ url: "/team/backup/" })), false);
  assert.equal(isCacheablePage(makePage({ data: { secret: { username: "budi", password: "abc" } } })), false);
  assert.equal(isCacheablePage(makePage({ data: { error: { message: "Gagal" } } })), false);
  assert.equal(isCacheablePage(makePage({ data: { form: { errors: ["Wajib diisi"] } } })), false);
});

test("pageCache strips flash messages, isolates users, and expires after TTL", () => {
  let time = 1_000;
  const cache = createPageCache({ ttlMs: PAGE_CACHE_TTL_MS, now: () => time });

  cache.set(makePage());
  const hit = cache.get("1", "/orders/");
  assert.ok(hit);
  assert.deepEqual(hit.messages, []);
  assert.equal(cache.get("2", "/orders/"), null);

  time += PAGE_CACHE_TTL_MS - 1;
  assert.ok(cache.get("1", "/orders/"));

  time += 1;
  assert.equal(cache.get("1", "/orders/"), null);
});

test("pageCache enforces LRU maxEntries and clears on demand", () => {
  const cache = createPageCache({ maxEntries: 2 });
  cache.set(makePage({ url: "/a/" }));
  cache.set(makePage({ url: "/b/" }));
  // Touch /a/ so /b/ becomes least recently used.
  assert.ok(cache.get("1", "/a/"));
  cache.set(makePage({ url: "/c/" }));

  assert.equal(cache.size(), 2);
  assert.ok(cache.get("1", "/a/"));
  assert.equal(cache.get("1", "/b/"), null);
  assert.ok(cache.get("1", "/c/"));

  cache.clear();
  assert.equal(cache.size(), 0);
  assert.equal(cache.get("1", "/a/"), null);
});
