import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import "fake-indexeddb/auto";
import {
  list, postOrQueue, registerServiceWorker, remove, requestJSON, retry, sync,
} from "../offline.ts";
import {
  remember, savedPage, selectOwner, warm, warmHome, workPages,
} from "../offlinePages.ts";
import { requestIssue } from "../requestState.ts";

globalThis.window = new EventTarget();
globalThis.location = new URL("https://oneflow.test/");
const storage = new Map();
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
});
const cache = new Map();
globalThis.caches = window.caches = {
  open: async () => ({ put: (key, response) => cache.set(key, response) }),
  match: async (key) => cache.get(key)?.clone(),
  delete: async () => cache.clear(),
};
const source = {
  userId: "1", label: "Draf", now: "2026-01-01T00:00:00Z",
};
const signal = new AbortController().signal;
const form = new FormData();
form.set("csrfmiddlewaretoken", "old");
form.set("lines-1-DELETE", "on");
function reply(body, status = 200) {
  const response = Response.json(body, { status });
  Object.defineProperty(response, "url", { value: "https://oneflow.test/orders/1/" });
  return response;
}

test("forms are available on first login before a worker controls the page", async () => {
  navigator.onLine = true;
  const id = "1:SALES";
  const page = { user: { id: "1" }, role: "SALES", now: source.now, data: {}, messages: ["old"] };
  await selectOwner(id);
  globalThis.fetch = async (url) => reply({ ...page, url });
  await warm(workPages("SALES"), id, signal);
  assert.ok(workPages("WAREHOUSE").includes("/products/new/"));
  assert.ok(!workPages("WAREHOUSE").includes("/orders/new/"));
  globalThis.fetch = async () => new Response("home", { headers: { "X-OneFlow-Owner": id } });
  assert.equal(await warmHome(id, signal), true);
  assert.equal(await (await caches.match("/")).text(), "home");
  navigator.onLine = false;
  for (const url of ["/customers/new/", "/orders/new/?return_to=%2Forders%2F", "/samples/new/"]) {
    const saved = await savedPage(url, id);
    assert.equal(saved.savedAt, source.now);
    assert.equal(saved.url, url);
    assert.deepEqual(saved.messages, []);
  }
  assert.equal(await savedPage("/orders/new/?customer=88", id), undefined);
  assert.match(requestIssue("/orders/88/", false).title, /belum tersimpan/);
  await selectOwner("2:SALES");
  await remember({ ...page, url: "/orders/new/" });
  assert.equal(await savedPage("/orders/new/", "2:SALES"), undefined);
  assert.equal(await savedPage("/orders/new/", id), undefined);
  assert.equal(await caches.match("/"), undefined);
});

test("two offline stock receipts get distinct operation IDs", async () => {
  const url = "/stock/2/receive/";
  const id = "3:WAREHOUSE";
  await selectOwner(id);
  await remember({
    url, user: { id: "3" }, role: "WAREHOUSE", now: source.now,
    data: { stock_form_kind: "mutation", form: { fields: [{ key: "operation_id", value: "old" }] } },
  });
  const operation = async () => (await savedPage(url, id)).data.form.fields[0].value;
  assert.notEqual(await operation(), await operation());
});

test("offline writes skip fetch, persist across reload and replay only for the owner", async () => {
  navigator.onLine = false;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error(); };
  await postOrQueue("/orders/1/edit/", form, source, signal);
  await postOrQueue("/orders/1/cancel/", form, source, signal);
  for (const url of ["/login/", "/orders/1/confirm/", "/account/password/", "/logout/"])
    await assert.rejects(postOrQueue(url, form, source, signal));
  assert.equal(requests, 0);
  const reloaded = await import("../offline.ts?reload");
  const items = await reloaded.list("1");
  assert.equal(items.length, 2);
  const edit = items.find((i) => i.url.endsWith("/edit/"));
  await remove(items.find((i) => i.url.endsWith("/cancel/")).key);
  assert.deepEqual(await list("2"), []);
  navigator.onLine = true;
  globalThis.fetch = async () => reply({ user: "2", csrf: "fresh" });
  assert.equal((await reloaded.sync("1")).needsLogin, true);
  globalThis.fetch = async (url, { headers, body }) => {
    if (url === "/sync/token/") return reply({ user: "1", csrf: "fresh" });
    requests++;
    assert.equal(url, edit.url);
    assert.equal(headers["X-OneFlow-Key"], edit.key);
    assert.equal(headers["X-OneFlow-Based-On"], source.now);
    assert.equal(body.get("csrfmiddlewaretoken"), "fresh");
    assert.equal(body.get("lines-1-DELETE"), "on");
    return reply({ screen: "order_detail" });
  };
  assert.equal((await reloaded.sync("1")).sent, 1);
  assert.equal((await reloaded.sync("1")).sent, 0);
  assert.equal(requests, 1);
});

test("disconnect interrupts a pending write and a lost response reuses the original key", async () => {
  navigator.onLine = true;
  let key;
  globalThis.fetch = (_, { headers, signal }) => new Promise((_, reject) => {
    key = headers["X-OneFlow-Key"];
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  const userId = "4";
  const pending = postOrQueue("/orders/new/", form, { ...source, userId }, signal);
  window.dispatchEvent(new Event("offline"));
  await pending;
  assert.equal((await list(userId))[0].key, key);
  globalThis.fetch = async (url) => url === "/sync/token/"
    ? reply({ user: userId, csrf: "fresh" })
    : reply({ message: "Stok berubah" }, 409);
  await sync(userId);
  const [item] = await list(userId);
  assert.equal(item.status, "rejected");
  assert.equal(item.message, "Stok berubah");
  await Promise.all([retry(item), retry(item)]);
  const attempts = await list(userId);
  assert.equal(attempts.length, 1);
  assert.notEqual(attempts[0].key, key);
  assert.equal(attempts[0].status, "waiting");
});

test("a stalled request times out even when the device still reports online", async (t) => {
  navigator.onLine = true;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.fetch = (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  const result = assert.rejects(requestJSON("/orders/"), { name: "AbortError" });
  t.mock.timers.tick(8000);
  await result;
});

test("worker registration waits for activation", async () => {
  window.isSecureContext = true;
  let activate;
  navigator.serviceWorker = {
    register: async (url) => assert.equal(url, "/sw.js"),
    ready: new Promise((resolve) => { activate = resolve; }),
  };
  let ready = false;
  const result = registerServiceWorker().then((value) => { ready = value; });
  await new Promise(setImmediate);
  assert.equal(ready, false);
  activate();
  await result;
  assert.equal(ready, true);
});

test("cold navigation serves the shell offline, never for login or writes", async () => {
  const events = {};
  const self = {
    navigator: { onLine: false }, location,
    addEventListener: (type, callback) => { events[type] = callback; },
  };
  runInNewContext(readFileSync(new URL("../../crm/static/crm/sw.js", import.meta.url), "utf8"), {
    self, VERSION: "test", URL, Response, caches, AbortController, setTimeout, clearTimeout,
  });
  cache.set("/", new Response("offline shell"));
  function navigate(path, method = "GET") {
    let result;
    events.fetch({
      request: { method, url: new URL(path, location).href, mode: "navigate" },
      respondWith: (answer) => { result = answer; },
    });
    return result;
  }
  assert.equal(await (await navigate("/orders/new/")).text(), "offline shell");
  for (const path of ["/login/", "/team/backup/", "/account/password/", "/sync/token/", "/assistant/ask/"])
    assert.equal(navigate(path), undefined);
  assert.equal(navigate("/orders/new/", "POST"), undefined);
  cache.clear();
  assert.equal((await navigate("/orders/")).status, 503);
});
