import type { Page } from "./types";

/** Short read-only SWR cache window (Shopify Admin / Stripe style). */
export const PAGE_CACHE_TTL_MS = 20_000;
export const PAGE_CACHE_MAX_ENTRIES = 20;
/** Wait briefly before painting shimmer blocks so fast responses avoid flicker. */
export const SKELETON_DELAY_MS = 150;

/** Paths that must never be prefetched on hover or stored in the SWR cache. */
export const EXCLUDED_PREFETCH_PATH =
  /^\/(logout|login|design-system|team|account|company-data\/source)(\/|$)/;

const NON_CACHEABLE_SCREENS = new Set([
  "login",
  "loading",
  "form",
  "order_form",
  "sample_form",
  "stock_form",
  "product_edit",
  "crm_form",
  "sample_policy",
]);

const NON_CACHEABLE_PATH =
  /^\/account\/password(\/|$)|\/(new|edit|policy|receive|reconcile|settings|confirm|ship|cancel|swap)\/?$/;

export function isCacheablePage(page: Page): boolean {
  if (!page.user?.id) return false;
  if (page.savedAt) return false;
  if (NON_CACHEABLE_SCREENS.has(page.screen)) return false;
  const pathname = page.url.split("?")[0];
  if (EXCLUDED_PREFETCH_PATH.test(pathname) || NON_CACHEABLE_PATH.test(pathname)) {
    return false;
  }
  const data = page.data ?? {};
  if (data.error || data.secret) return false;
  if (Array.isArray(data.form?.errors) && data.form.errors.length > 0) return false;
  return true;
}

type CacheEntry = {
  userId: string;
  page: Page;
  storedAt: number;
};

export function createPageCache({
  ttlMs = PAGE_CACHE_TTL_MS,
  maxEntries = PAGE_CACHE_MAX_ENTRIES,
  now = () => Date.now(),
}: {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
} = {}) {
  const entries = new Map<string, CacheEntry>();

  const makeKey = (userId: string, url: string) => `${userId}\0${url}`;

  return {
    get(userId: string, url: string): Page | null {
      const key = makeKey(userId, url);
      const entry = entries.get(key);
      if (!entry) return null;
      if (now() - entry.storedAt >= ttlMs) {
        entries.delete(key);
        return null;
      }
      // Refresh LRU order.
      entries.delete(key);
      entries.set(key, entry);
      return { ...entry.page, messages: [] };
    },
    set(page: Page): void {
      if (!isCacheablePage(page) || !page.user?.id) return;
      const key = makeKey(page.user.id, page.url);
      entries.delete(key);
      // Never replay old flash messages/toasts from a cached snapshot.
      entries.set(key, {
        userId: page.user.id,
        page: { ...page, messages: [] },
        storedAt: now(),
      });
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
    },
    clear(): void {
      entries.clear();
    },
    size(): number {
      return entries.size;
    },
  };
}
