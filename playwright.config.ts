import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, defineConfig } from "@playwright/test";

const port = process.env.ONEFLOW_E2E_PORT || "8765";
const baseURL = `http://127.0.0.1:${port}`;

// Generate ephemeral credentials once in the coordinator process so worker
// processes inherit the exact same ONEFLOW_DEMO_ACCOUNTS JSON.
if (!process.env.ONEFLOW_DEMO_ACCOUNTS) {
  const password = () => crypto.randomBytes(16).toString("base64url");
  process.env.ONEFLOW_DEMO_ACCOUNTS = JSON.stringify([
    {
      username: "nadia",
      password: password(),
      name: "Nadia",
      role: "Sales",
      description: "Pelanggan, pembelian ulang, pesanan, dan pengajuan sampel.",
    },
    {
      username: "rafi",
      password: password(),
      name: "Rafi",
      role: "Sales",
      description: "Coba cakupan pelanggan milik sales yang berbeda.",
    },
    {
      username: "gudang",
      password: password(),
      name: "Dewi",
      role: "Gudang",
      description: "Batch FEFO, penerimaan stok, pengiriman pesanan dan sampel.",
    },
    {
      username: "manajer",
      password: password(),
      name: "Arif",
      role: "Manajer",
      description: "Tinjau sampel, rencana pengadaan, dan capaian seluruh tim.",
    },
  ]);
}

function resolvePython(): string {
  const candidates = [
    path.resolve(".venv", "Scripts", "python.exe"),
    path.resolve(".venv", "bin", "python"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return process.platform === "win32" ? "python" : "python3";
}

function resolveChromiumExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const defaultPath = chromium.executablePath();
  if (fs.existsSync(defaultPath)) return undefined;

  const cacheRoots = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "ms-playwright"),
    path.join(os.homedir(), ".cache", "ms-playwright"),
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
  ].filter((root): root is string => Boolean(root && fs.existsSync(root)));

  const binaryRelatives = [
    path.join("chrome-win64", "chrome.exe"),
    path.join("chrome-win", "chrome.exe"),
    path.join("chrome-linux64", "chrome"),
    path.join("chrome-linux", "chrome"),
    path.join("chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
    path.join("chrome-mac-x64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
  ];

  for (const root of cacheRoots) {
    const entries = fs
      .readdirSync(root)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const entry of entries) {
      for (const rel of binaryRelatives) {
        const candidate = path.join(root, entry, rel);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}

const executablePath = resolveChromiumExecutable();

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"]],
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: {
    command: `"${resolvePython()}" scripts/e2e_server.py`,
    url: `${baseURL}/healthz/`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      ONEFLOW_E2E_PORT: port,
      ONEFLOW_DEMO: "1",
      ONEFLOW_DEBUG: "1",
      ONEFLOW_DEMO_ACCOUNTS: process.env.ONEFLOW_DEMO_ACCOUNTS,
    },
  },
});
