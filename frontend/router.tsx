import { postOrQueue, QueueStorageError, requestJSON } from "./offline";
import { freshOperation, owner, remember, savedPage, selectOwner } from "./offlinePages";
import { flushSync } from "react-dom";
import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  type ReactNode,
} from "react";
import { Dialog, DialogHeader } from "@/kit";
import { VStack, HStack } from "@/kit";
import { Text } from "@/kit";
import { Button } from "@/kit";
import type { Page } from "./types";
import { requestIssue, type RequestIssue } from "./requestState";
import { EXCLUDED_PREFETCH_PATH, createPageCache } from "./pageCache";
type AppContext = {
  page: Page;
  busy: boolean;
  error: string;
  issue: RequestIssue | null;
  requestKind: "read" | "write";
  refreshing: boolean;
  revision: number;
  updateQuery: (values: Record<string, string>) => void;
  markDirty: () => void;
  clearDirty: () => void;
  leaveAndSubmit: (url: string, data: FormData) => Promise<void>;
  /** `optimistic` patches page data immediately; it is rolled back if the request fails. */
  navigate: (
    url: string,
    replace?: boolean,
    optimistic?: Record<string, unknown>,
  ) => Promise<void>;
  submit: (url: string, data: FormData) => Promise<void>;
};
const Context = createContext<AppContext>(null!);
export const useApp = () => useContext(Context);
export function Router({
  initial,
  onPrefetch,
  children,
}: {
  initial: Page;
  onPrefetch?: (pathname: string) => void;
  children: ReactNode;
}) {
  const [page, setPage] = useState(initial),
    [busy, setBusy] = useState(false),
    [issue, setIssue] = useState<RequestIssue | null>(null),
    [requestKind, setRequestKind] = useState<"read" | "write">("read"),
    [refreshing, setRefreshing] = useState(false),
    [revision, setRevision] = useState(0);
  const dirty = useRef(false);
  const currentPage = useRef(initial);
  const listScroll = useRef(new Map<string, number[]>());
  const restoreScroll = useRef<number[]>([]);
  useLayoutEffect(() => {
    document.querySelectorAll("[data-oneflow-scroll]").forEach((el, index) => {
      el.scrollTop = restoreScroll.current[index] || 0;
    });
  }, [revision]);
  const [pending, setPending] = useState<{
    url: string;
    replace: boolean;
    data?: FormData;
  } | null>(null);
  const historyIndex = useRef(0);
  const ignoringPop = useRef(false);
  const markDirty = useCallback(() => {
    dirty.current = true;
  }, []);
  const clearDirty = useCallback(() => {
    dirty.current = false;
  }, []);
  const sequence = useRef(0),
    posting = useRef(false),
    controller = useRef<AbortController | null>(null);
  // Page data asked for while the pointer rests on a link; used only if the click follows within 5 seconds.
  const warm = useRef<{ url: string; at: number; response: ReturnType<typeof requestJSON> } | null>(null);
  // Short in-memory SWR cache for read-only GET pages; cleared on every write/logout/user change.
  const pageCache = useRef(createPageCache());
  useEffect(() => {
    pageCache.current.set(initial);
  }, [initial]);
  const load = useCallback(
    async (
      url: string,
      data?: FormData,
      replace = false,
      optimistic?: Record<string, unknown>,
    ) => {
      if (posting.current) return;
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const id = ++sequence.current;
      posting.current = !!data;
      if (data) pageCache.current.clear();
      const previous = currentPage.current;
      const sameView = url.split("?")[0] === previous.url.split("?")[0];
      // Another view: show a fresh SWR snapshot if present, otherwise switch to the route frame at once.
      const instant =
        navigator.onLine && !data && !optimistic && !sameView && previous.screen !== "login";
      const cached =
        instant && previous.user?.id
          ? pageCache.current.get(previous.user.id, url)
          : null;
      if (previous.screen !== "login" && previous.screen !== "loading")
        listScroll.current.set(
          previous.url,
          Array.from(
            document.querySelectorAll("[data-oneflow-scroll]"),
            (el) => el.scrollTop,
          ),
        );
      if (optimistic)
        setPage({ ...previous, data: { ...previous.data, ...optimistic } });
      if (instant) {
        if (cached) {
          restoreScroll.current = listScroll.current.get(cached.url) || [];
          currentPage.current = cached;
          setPage(cached);
          setRevision((v) => v + 1);
        } else {
          const loading = { ...previous, screen: "loading", url, messages: [] };
          // Keep the last usable page for rollback if the connection drops.
          setPage(loading);
        }
        if (!replace && location.pathname + location.search !== url) {
          historyIndex.current += 1;
          history.pushState({ oneflowIndex: historyIndex.current }, "", url);
        }
      }
      setBusy(!cached);
      setRequestKind(data ? "write" : "read");
      setRefreshing(Boolean(cached) || (!data && sameView && previous.screen !== "loading"));
      setIssue(null);
      const warmed =
        navigator.onLine && !data && warm.current?.url === url && Date.now() - warm.current.at < 5000
          ? warm.current.response
          : null;
      warm.current = null;
      try {
        const answer = data
          ? await postOrQueue(url, data, {
              userId: previous.user?.id,
              now: previous.now,
              savedAt: previous.savedAt,
              label: document.querySelector("h1")?.textContent?.trim() || "Perubahan",
            }, abort.signal)
          : await (warmed ?? requestJSON(url, {
              headers: { "X-OneFlow-Page": "1" },
              signal: abort.signal,
            })).catch(() => undefined);
        if (id !== sequence.current) return;
        if (!answer && data) {
          dirty.current = false;
          currentPage.current = freshOperation(previous);
          setPage(currentPage.current);
          setRevision((value) => value + 1);
          return;
        }
        const response = answer?.response;
        const next: Page | undefined = !response || (!data && response.status >= 500)
          ? await savedPage(url, owner(previous))
          : answer?.payload;
        if (id !== sequence.current) return;
        if (!next?.screen) {
          if (!data && response?.ok && !next) {
            window.location.assign(response.url);
            return;
          }
          if (data && answer?.payload?.message) {
            setIssue({ title: "Perubahan ditolak", description: answer.payload.message, retry: null });
            return;
          }
          throw new Error("Respons server tidak dapat dibaca.");
        }
        const ok = !!next.savedAt || !!response?.ok;
        if (response && !next.savedAt) {
          const target = new URL(response.url);
          next.url = target.pathname + target.search;
          if (next.screen === "order_detail" && next.data.detail_url)
            next.url = next.data.detail_url;
          if (next.data.canonical_url) next.url = next.data.canonical_url;
          if (owner(next) !== owner(previous))
            await selectOwner(owner(next)).catch(() => {});
          if (id !== sequence.current) return;
          if (response.ok && (!data || response.redirected))
            void remember(next).catch(() => {});
        }
        dirty.current =
          !ok &&
          !!data &&
          ["form", "order_form", "product_edit", "login", "today"].includes(
            next.screen,
          );
        if (next.screen === "login" || owner(next) !== owner(previous)) {
          pageCache.current.clear();
          listScroll.current.clear();
        } else if (!data && ok) {
          pageCache.current.set(next);
        }
        restoreScroll.current =
          next.screen !== "login"
            ? cached
              ? Array.from(
                  document.querySelectorAll("[data-oneflow-scroll]"),
                  (el) => el.scrollTop,
                )
              : listScroll.current.get(next.url) || []
            : [];
        currentPage.current = next;
        const commit = () => {
          if (id !== sequence.current) return;
          setPage(next);
          if (
            !cached ||
            next.screen !== cached.screen ||
            next.url !== cached.url ||
            next.messages.length > 0
          ) {
            setRevision((v) => v + 1);
          }
        };
        const changedView =
          !cached &&
          previous.screen !== "loading" &&
          (next.screen !== previous.screen ||
            next.url.split("?")[0] !== previous.url.split("?")[0]);
        if (
          changedView &&
          typeof document.startViewTransition === "function" &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          document.startViewTransition(() => flushSync(commit));
        else commit();
        const target = next.url;
        if (replace || instant)
          history.replaceState(
            { oneflowIndex: historyIndex.current },
            "",
            target,
          );
        else if (location.pathname + location.search !== target) {
          historyIndex.current += 1;
          history.pushState({ oneflowIndex: historyIndex.current }, "", target);
        }
        const samePath =
          Boolean(cached) ||
          (!data && sameView && previous.screen !== "loading");
        requestAnimationFrame(() => {
          const invalid =
            !ok && data
              ? document.querySelector(
                  '[aria-invalid="true"], [data-form-errors]',
                )
              : null;
          if (invalid instanceof HTMLElement) {
            invalid.focus();
            invalid.scrollIntoView({ block: "center" });
            return;
          }
          if (samePath) return;
          const heading = document.querySelector("h1");
          if (heading instanceof HTMLElement) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
          }
        });
      } catch (error) {
        if (id === sequence.current && !abort.signal.aborted) {
          if (!data && !cached) {
            setPage(previous);
            history.replaceState({ oneflowIndex: historyIndex.current }, "", previous.url);
          }
          if (error instanceof QueueStorageError) {
            dirty.current = true;
            setIssue({
              title: error.message,
              description: "Isian tetap tersedia. Periksa ruang penyimpanan perangkat dan koneksi.",
              retry: null,
            });
          } else if (!cached) {
            setIssue(requestIssue(url, !!data, replace));
          }
        }
      } finally {
        if (id === sequence.current) {
          posting.current = false;
          setBusy(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );
  const updateQuery = useCallback((values: Record<string, string>) => {
    const current = currentPage.current;
    const [path, query = ""] = current.url.split("?");
    const params = new URLSearchParams(query);
    for (const [key, value] of Object.entries(values))
      value ? params.set(key, value) : params.delete(key);
    const next = { ...current, url: path + (params.size ? "?" + params : "") };
    currentPage.current = next;
    setPage(next);
    history.replaceState({ oneflowIndex: historyIndex.current }, "", next.url);
  }, []);
  const navigate = useCallback(
    async (
      url: string,
      replace = false,
      optimistic?: Record<string, unknown>,
    ) => {
      if (posting.current) return;
      if (dirty.current) {
        setPending({ url, replace });
        return;
      }
      await load(url, undefined, replace, optimistic);
    },
    [load],
  );
  const submit = useCallback(
    (url: string, data: FormData) => load(url, data),
    [load],
  );
  const leaveAndSubmit = useCallback(
    async (url: string, data: FormData) => {
      if (posting.current) return;
      if (dirty.current) {
        setPending({ url, replace: false, data });
        return;
      }
      await load(url, data);
    },
    [load],
  );
  useEffect(() => {
    history.replaceState(
      { oneflowIndex: historyIndex.current },
      "",
      location.href,
    );
    // Offline, the service worker may start the app from the saved home page.
    if (
      initial.screen !== "login" &&
      initial.url === "/" &&
      location.pathname + location.search !== "/"
    )
      void load(location.pathname + location.search, undefined, true);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || posting.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const pop = (e: PopStateEvent) => {
      if (ignoringPop.current) {
        ignoringPop.current = false;
        return;
      }
      const targetIndex = e.state?.oneflowIndex ?? 0;
      const url = location.pathname + location.search;
      if (dirty.current || posting.current) {
        const delta = historyIndex.current - targetIndex;
        if (delta) {
          ignoringPop.current = true;
          history.go(delta);
        }
        if (!posting.current) setPending({ url, replace: false });
        return;
      }
      historyIndex.current = targetIndex;
      void navigate(url, true);
    };
    const click = (e: MouseEvent) => {
      const anchor =
        e.target instanceof Element ? e.target.closest("a") : null;
      if (
        !anchor ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        anchor.target ||
        anchor.hasAttribute("download")
      )
        return;
      const url = new URL(anchor.href);
      if (
        url.origin !== location.origin ||
        url.hash ||
        !url.pathname.startsWith("/")
      )
        return;
      e.preventDefault();
      void navigate(url.pathname + url.search);
    };
    const prefetch = (e: Event) => {
      if (!onPrefetch) return;
      const anchor =
        e.target instanceof Element ? e.target.closest("a") : null;
      if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
      try {
        const url = new URL(anchor.href);
        if (url.origin === location.origin && url.pathname.startsWith("/")) {
          onPrefetch(url.pathname);
          const target = url.pathname + url.search;
          if (
            navigator.onLine &&
            !url.hash &&
            !posting.current &&
            !dirty.current &&
            !EXCLUDED_PREFETCH_PATH.test(url.pathname) &&
            url.pathname !== currentPage.current.url.split("?")[0] &&
            !(warm.current?.url === target && Date.now() - warm.current.at < 5000)
          )
          {
            const response = requestJSON(target, {
              credentials: "same-origin",
              headers: { "X-OneFlow-Page": "1" },
            });
            response.catch(() => {});
            warm.current = { url: target, at: Date.now(), response };
          }
        }
      } catch {
        // ignore invalid href
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("popstate", pop);
    document.addEventListener("click", click);
    document.addEventListener("pointerenter", prefetch, true);
    document.addEventListener("focusin", prefetch, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("popstate", pop);
      document.removeEventListener("click", click);
      document.removeEventListener("pointerenter", prefetch, true);
      document.removeEventListener("focusin", prefetch, true);
    };
  }, [navigate, onPrefetch]);
  useEffect(() => {
    if (page.screen === "loading") return;
    document.title =
      (page.data.heading ||
        (
          {
            today: "Dashboard",
            customers: "Pelanggan",
            orders: "Pesanan",
            samples: "Pengajuan sampel",
            sample_detail: page.data.sample?.number,
            sample_form: page.data.editing
              ? `Edit ${page.data.editing}`
              : "Buat pengajuan sampel",
            sample_policy: "Kebijakan sampel",
            stock: "Produk & stok",
            product_detail: page.data.product?.name,
            order_detail: page.data.order?.number,
            customer_detail: page.data.customer?.name,
            order_form: page.data.editing
              ? `Edit ${page.data.editing}`
              : "Buat pesanan",
            login: "Masuk",
            product_edit: "Edit produk",
          } as Record<string, string>
        )[page.screen] ||
        "Workspace") + " · OneFlow";
  }, [page]);
  return (
    <Context
      value={{
        page,
        busy,
        error: issue ? `${issue.title}. ${issue.description}` : "",
        issue,
        requestKind,
        refreshing: busy && refreshing,
        revision,
        navigate,
        updateQuery,
        submit,
        markDirty,
        clearDirty,
        leaveAndSubmit,
      }}
    >
      {children}
      <Dialog
        isOpen={!!pending}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        purpose="required"
      >
        <DialogHeader title="Perubahan belum disimpan" />
        <VStack padding={6} gap={4}>
          <Text>
            Jika meninggalkan halaman, perubahan pada formulir ini akan hilang.
          </Text>
          <HStack gap={2} hAlign="end">
            <Button label="Lanjut mengisi" onClick={() => setPending(null)} />
            <Button
              label="Tinggalkan halaman"
              variant="destructive"
              onClick={() => {
                const next = pending;
                setPending(null);
                dirty.current = false;
                if (next) void load(next.url, next.data, next.replace);
              }}
            />
          </HStack>
        </VStack>
      </Dialog>
    </Context>
  );
}

export function useQueryState(
  key: string,
  fallback: string,
): [string, (value: string) => void] {
  const { page, updateQuery } = useApp();
  const value =
    new URLSearchParams(page.url.split("?")[1]).get(key) || fallback;
  return [
    value,
    (next) => updateQuery({ [key]: next === fallback ? "" : next }),
  ];
}
