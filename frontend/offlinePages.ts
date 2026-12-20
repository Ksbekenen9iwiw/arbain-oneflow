import type { Page } from "./types";

const CACHE = "oneflow-snapshots";
const OWNER = "oneflow:offline-user";
const routes = /^\/($|orders\/|samples\/|customers\/|activities\/|stock\/|products\/|attention\/)/;

export function owner(page: Page) {
  return page.user && page.role ? `${page.user.id}:${page.role}` : "";
}

// A pending fetch from an old tab must not refill the next user's cache.
export async function selectOwner(id: string) {
  if (id && localStorage.getItem(OWNER) === id) return;
  localStorage.setItem(OWNER, id);
  if ("caches" in window) await caches.delete(CACHE);
}

function pageKey(url: string) {
  const parsed = new URL(url, location.origin);
  if (parsed.origin !== location.origin || !routes.test(parsed.pathname)) return;
  // Only navigation context is interchangeable. Filters and form defaults matter.
  parsed.searchParams.delete("return_to");
  parsed.searchParams.sort();
  return `/__oneflow${parsed.pathname}${parsed.search}`;
}

export async function remember(page: Page) {
  const id = owner(page);
  const key = pageKey(page.url);
  if (!key || !id || page.savedAt || page.screen === "http_error" || page.data.secret || page.data.error) return;
  const cache = await caches.open(CACHE);
  if (localStorage.getItem(OWNER) !== id) return;
  await cache.put(key, Response.json({ ...page, messages: [], savedAt: page.now }));
}

export async function savedPage(url: string, id: string): Promise<Page | undefined> {
  const key = pageKey(url);
  if (!key || !id || localStorage.getItem(OWNER) !== id) return;
  const saved = await caches.match(key, { cacheName: CACHE });
  if (!saved) return;
  const page: Page = await saved.json();
  if (owner(page) !== id || localStorage.getItem(OWNER) !== id) return;
  page.url = url;
  return freshOperation(page);
}

// Reopening or resetting a stock form starts a new operation, unlike a sync retry.
export function freshOperation(page: Page) {
  if (page.data.stock_form_kind !== "mutation") return page;
  const next = structuredClone(page);
  for (const field of next.data.form.fields)
    if (field.key === "operation_id") field.value = crypto.randomUUID();
  return next;
}

export function workPages(role: Page["role"]) {
  const urls: string[] = [];
  if (role !== "WAREHOUSE")
    urls.push("/orders/new/", "/customers/new/", "/samples/new/", "/customers/");
  if (role !== "SALES") urls.push("/products/new/");
  if (role === "MANAGER") urls.push("/attention/");
  return [...urls, "/orders/", "/stock/", "/samples/", "/"];
}

export async function warm(urls: string[], id: string, signal: AbortSignal) {
  if (!id || !("caches" in window)) return false;
  const queue = Array.from(new Set(urls)).slice(0, 40);
  const total = queue.length;
  let prepared = 0;
  async function worker() {
    while (queue.length && navigator.onLine && !signal.aborted) {
      const url = queue.shift()!;
      if (!pageKey(url)) continue;
      try {
        if (localStorage.getItem(OWNER) !== id) return;
        const response = await fetch(url, {
          headers: { "X-OneFlow-Page": "1" },
          signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });
        if (response.ok && !response.redirected) {
          const page: Page = await response.json();
          if (owner(page) !== id) return;
          await remember(page);
          prepared++;
        }
      } catch {
        // A missed prefetch should never interrupt an open form.
      }
    }
  }
  await Promise.all([worker(), worker()]);
  return prepared === total;
}

// Installation may finish after login, so explicitly prepare the cold-start HTML.
export async function warmHome(id: string, signal: AbortSignal) {
  const response = await fetch("/", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok || response.redirected || response.headers.get("X-OneFlow-Owner") !== id)
    return false;
  const cache = await caches.open(CACHE);
  if (localStorage.getItem(OWNER) !== id) return false;
  await cache.put("/", response);
  return true;
}
