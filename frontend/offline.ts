/**
 * Offline queue. A write that cannot reach the server is kept on the device
 * and sent again when the connection returns, each with its own key so the
 * server runs it once. The device never decides stock: the server does, in the
 * order writes arrive, and a write it refuses stays here as "Perlu diperiksa".
 */
export type QueueStatus = "waiting" | "syncing" | "synced" | "rejected";

export interface QueueItem {
  key: string;
  url: string;
  entries: [string, string | Blob][];
  label: string;
  userId: string;
  createdAt: string;
  /** Server time of the page the form was filled from. */
  basedOn: string;
  status: QueueStatus;
  message: string;
  resultUrl: string;
}

/** These need an answer from the server before anything else may happen. */
const ONLINE_ONLY = /^\/(orders\/\d+\/confirm|assistant|team|account|login|logout)(\/|$)/;
export const canQueue = (url: string) =>
  /^\/(?!\/)/.test(url) && !ONLINE_ONLY.test(url.split("?")[0]);

// A device may still report "online" while Wi-Fi has no internet access.
// Keep the deadline in effect through the response body, not just the headers.
export async function requestJSON(url: string, init: RequestInit = {}) {
  if (navigator.onLine === false) throw new TypeError("Offline");
  const connection = new AbortController();
  const offline = () => connection.abort();
  const timer = setTimeout(offline, init.body ? 15000 : 8000);
  window.addEventListener("offline", offline);
  const cancel = init.signal;
  cancel?.addEventListener("abort", offline);
  try {
    cancel?.throwIfAborted();
    const response = await fetch(url, { ...init, signal: connection.signal });
    const payload = response.headers.get("content-type")?.includes("application/json")
      ? await response.json()
      : null;
    return { response, payload };
  } finally {
    clearTimeout(timer);
    window.removeEventListener("offline", offline);
    cancel?.removeEventListener("abort", offline);
  }
}

export const newKey = () =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");

const STORE = "queue";
let database: Promise<IDBDatabase> | null = null;
const open = () =>
  (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("oneflow-offline", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));

async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = work(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export async function list(userId: string): Promise<QueueItem[]> {
  const items = await run<QueueItem[]>("readonly", (store) => store.getAll());
  return items
    .filter((item) => item.userId === userId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

const put = async (item: QueueItem) => {
  await run("readwrite", (store) => store.put(item));
  changed();
};

export async function remove(key: string) {
  await run("readwrite", (store) => store.delete(key));
  changed();
}

/** The server refused this write and kept that answer, so a new attempt needs a new key. */
export async function retry(item: QueueItem) {
  await run("readwrite", (store) => {
    const read = store.get(item.key);
    read.onsuccess = () => {
      const current: QueueItem | undefined = read.result;
      if (current?.status !== "rejected" || current.userId !== item.userId) return;
      store.delete(item.key);
      store.add({ ...current, key: newKey(), status: "waiting", message: "" });
    };
    return read;
  });
  changed();
}

export async function enqueue(
  item: Pick<QueueItem, "key" | "url" | "label" | "userId" | "basedOn">,
  data: FormData,
) {
  if (!canQueue(item.url)) throw new Error("Tindakan ini butuh koneksi");
  await put({
    ...item,
    entries: Array.from(data.entries()).filter(([name]) => name !== "csrfmiddlewaretoken"),
    createdAt: new Date().toISOString(),
    status: "waiting",
    message: "",
    resultUrl: "",
  });
  window.dispatchEvent(new Event("oneflow:queued"));
}

export class QueueStorageError extends Error {}

export async function postOrQueue(
  url: string,
  data: FormData,
  source: { userId?: string; now?: string; savedAt?: string; label: string },
  signal: AbortSignal,
) {
  const key = newKey();
  const queueable = source.userId && canQueue(url);
  try {
    const answer = await requestJSON(url, {
      method: "POST",
      body: data,
      headers: {
        "X-OneFlow-Page": "1",
        "X-OneFlow-Key": key,
        ...(source.savedAt && queueable
          ? { "X-OneFlow-Queued": "1", "X-OneFlow-Based-On": source.savedAt }
          : {}),
      },
      signal,
    });
    if (answer.response.status >= 500) throw new Error("Server belum tersedia");
    return answer;
  } catch (error) {
    if (!queueable || !source.userId || signal.aborted) throw error;
    try {
      await enqueue({
        key, url, userId: source.userId, label: source.label,
        basedOn: source.savedAt || source.now || new Date().toISOString(),
      }, data);
    } catch (cause) {
      throw new QueueStorageError("Perubahan belum masuk antrean", { cause });
    }
  }
}

/** Reasons a page payload gives for refusing a write. */
function reasons(payload: any): string {
  if (typeof payload?.message === "string") return payload.message;
  const found: string[] = [];
  const data = payload?.data || {};
  if (data.error?.message) found.push(data.error.message);
  for (const value of Object.values<any>(data))
    if (value && Array.isArray(value.fields) && Array.isArray(value.errors)) {
      found.push(...value.errors);
      for (const field of value.fields)
        for (const text of field.errors || [])
          found.push(`${field.label || field.name}: ${text}`);
    }
  for (const message of payload?.messages || [])
    if (message.type === "error" || message.type === "warning")
      found.push(message.text);
  return (
    Array.from(new Set(found)).join(" ") ||
    "Ditolak server. Buka halamannya untuk memeriksa."
  );
}

export type SyncResult = { sent: number; needsLogin: boolean };
const running = new Map<string, Promise<SyncResult>>();

/** Sends waiting writes oldest first. Stops at the first one that cannot reach the server. */
export function sync(userId: string): Promise<SyncResult> {
  const active = running.get(userId);
  if (active) return active;
  const work = () => send(userId);
  const result = navigator.locks
    ? navigator.locks.request(`oneflow:sync:${userId}`, work)
    : work();
  const task = result.finally(() => running.delete(userId));
  running.set(userId, task);
  return task;
}

// Another item can be cancelled while a previous request is in flight.
async function claim(key: string, userId: string) {
  let item: QueueItem | undefined;
  await run("readwrite", (store) => {
    const read = store.get(key);
    read.onsuccess = () => {
      const current: QueueItem | undefined = read.result;
      if (current?.userId !== userId ||
          (current.status !== "waiting" && current.status !== "syncing")) return;
      item = current;
      store.put({ ...item, status: "syncing" });
    };
    return read;
  });
  if (item) changed();
  return item;
}

async function send(userId: string): Promise<SyncResult> {
  const result = { sent: 0, needsLogin: false };
  if (!navigator.onLine) return result;
  // A reload or process kill can leave a write mid-sync. Reuse its original key.
  const pending = (item: QueueItem) => item.status === "waiting" || item.status === "syncing";
  if (!(await list(userId)).some(pending)) return result;
  // The session may have ended, or been replaced, while the device was offline.
  let csrf = "";
  try {
    const { payload: token } = await requestJSON("/sync/token/");
    if (token?.user !== userId || !token.csrf) return { sent: 0, needsLogin: true };
    csrf = token.csrf;
  } catch {
    return result;
  }
  for (const candidate of await list(userId)) {
    if (!pending(candidate)) continue;
    if (!navigator.onLine) break;
    const item = await claim(candidate.key, userId);
    if (!item) continue;
    const body = new FormData();
    for (const [name, value] of item.entries) body.append(name, value);
    body.set("csrfmiddlewaretoken", csrf);
    let answer;
    try {
      answer = await requestJSON(item.url, {
        method: "POST",
        body,
        credentials: "same-origin",
        headers: {
          "X-OneFlow-Page": "1",
          "X-OneFlow-Key": item.key,
          "X-OneFlow-Queued": "1",
          "X-OneFlow-Based-On": item.basedOn,
        },
      });
    } catch {
      await put({ ...item, status: "waiting" });
      break;
    }
    const { payload, response } = answer;
    if (!payload || response.status >= 500) {
      // Not an answer about this write (expired session, server fault): keep it.
      await put({ ...item, status: "waiting" });
      break;
    }
    if (payload.oneflow_replay && payload.ok === null) {
      await put({ ...item, status: "waiting" });
      break;
    }
    if (payload.screen === "login") {
      result.needsLogin = true;
      await put({ ...item, status: "waiting" });
      break;
    }
    const ok = payload.oneflow_replay ? payload.ok === true : response.ok;
    const target = new URL(response.url);
    await put({
      ...item,
      status: ok ? "synced" : "rejected",
      message: ok ? "" : reasons(payload),
      resultUrl: payload.oneflow_replay
        ? payload.url || ""
        : ok
          ? target.pathname + target.search
          : "",
    });
    if (ok) result.sent += 1;
  }
  return result;
}

/** Forget writes that reached the server more than a day ago. */
export async function prune(userId: string) {
  const limit = Date.now() - 24 * 60 * 60 * 1000;
  for (const item of await list(userId))
    if (item.status === "synced" && Date.parse(item.createdAt) < limit)
      await remove(item.key);
}

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return false;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    return true;
  } catch {
    return false;
  }
}
