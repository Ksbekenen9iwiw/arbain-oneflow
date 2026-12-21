import { expect, test, type Page } from "@playwright/test";

function attachErrorGuard(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 500) {
      serverErrors.push(`${response.status()} ${response.url()}`);
    }
  });
  return () => {
    expect(pageErrors, "Uncaught page errors").toEqual([]);
    expect(serverErrors, "HTTP 5xx responses").toEqual([]);
  };
}

async function loginAs(page: Page, username: string) {
  await page.goto("/login/");
  await page.getByRole("button", { name: "Akses demo untuk juri" }).click();
  await page.getByRole("dialog", { name: "Pilih akun demo" }).waitFor();
  await page.getByText(`@${username}`, { exact: true }).click();
  await page.getByRole("button", { name: `Gunakan akun ${username}` }).click();
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login/"));
  await expect(page.getByRole("navigation", { name: "Workspace" })).toBeVisible();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: /Menu akun / }).click();
  await page.getByRole("dialog", { name: "Menu akun" }).getByRole("button", { name: "Keluar" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/login/"));
  await expect(page.getByRole("heading", { name: /Selamat datang di OneFlow/ })).toBeVisible();
}

async function selectOption(page: Page, label: string, optionText: RegExp | string) {
  const combo = page.getByRole("combobox", { name: label });
  await combo.click();
  await combo.fill(typeof optionText === "string" ? optionText : "");
  const option = page.getByRole("option", { name: optionText }).first();
  await option.click();
}

test.describe("Offline orders", () => {
  test.use({ serviceWorkers: "allow" });

  test("opens a saved form offline, removes a line and syncs the draft once after reload", async ({ page, context }) => {
    const assertClean = attachErrorGuard(page);
    await loginAs(page, "nadia");
    await page.getByRole("button", { name: "Nanti saja" }).click();
    await page.getByRole("button", { name: /Antrean sinkron:/ }).click();
    await expect(page.getByText("Formulir utama siap digunakan offline")).toBeVisible();
    await page.keyboard.press("Escape");
    await context.setOffline(true);
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: /Pesanan/ }).click();
    await page.getByRole("link", { name: "Buat pesanan" }).first().click();
    await expect(page.getByRole("heading", { name: "Buat pesanan" })).toBeVisible();
    await selectOption(page, "Pelanggan", /Apotek Sehat/);
    await page.getByRole("button", { name: "Lanjut" }).click();
    await selectOption(page, "Produk 1", /MADU01/);
    await page.getByRole("textbox", { name: "Jumlah produk 1" }).fill("2");
    await page.getByRole("button", { name: "Tambah produk" }).click();
    await page.getByRole("button", { name: "Hapus produk 2" }).click();
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByRole("button", { name: "Simpan draf" }).click();
    const pending = page.getByRole("button", { name: /Antrean sinkron: Offline · 1 menunggu/ });
    await expect(pending).toBeVisible();
    await page.reload();
    await expect(pending).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Pelanggan" })).toBeVisible();
    await pending.click();
    let submissions = 0;
    page.on("request", request => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/orders/new/") submissions++;
    });
    await context.setOffline(false);
    const queue = page.getByRole("dialog", { name: "Antrean sinkron" });
    await queue.getByRole("button", { name: "Lihat" }).click();
    await expect(page).toHaveURL(/\/orders\/\d+\//);
    await expect(page.getByRole("button", { name: "Konfirmasi pesanan" })).toBeVisible();
    expect(submissions).toBe(1);
    await logout(page);
    await expect.poll(() => page.evaluate(() => caches.has("oneflow-snapshots"))).toBe(false);
    assertClean();
  });
});

test.describe("OneFlow E2E", () => {
  test("design system page loads without signing in", async ({ page }) => {
    const assertClean = attachErrorGuard(page);

    const response = await page.goto("/design-system/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("text=OneFlow").locator("visible=true").first()).toBeVisible();
    await expect(page.locator("text=Ringkasan").locator("visible=true").first()).toBeVisible();

    assertClean();
  });

  test("login supports password visibility toggle and persisted dark mode", async ({ page }) => {
    const assertClean = attachErrorGuard(page);

    await page.goto("/login/");
    const password = page.locator('input[name="password"]');
    await password.fill("contoh-sandi");
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Tampilkan sandi" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Sembunyikan sandi" }).click();
    await expect(password).toHaveAttribute("type", "password");

    const html = page.locator("html");
    const wasDark = await html.evaluate((el) => el.classList.contains("dark"));
    await page.getByRole("button", { name: wasDark ? "Beralih ke tema terang" : "Beralih ke tema gelap" }).click();
    await expect(html).toHaveClass(wasDark ? /^(?!.*\bdark\b).*$/ : /\bdark\b/);

    await page.reload();
    await expect(html).toHaveClass(wasDark ? /^(?!.*\bdark\b).*$/ : /\bdark\b/);

    assertClean();
  });

  test("role-based access isolates warehouse, sales, and manager routes", async ({ page }) => {
    const assertClean = attachErrorGuard(page);

    await loginAs(page, "nadia");
    await expect(page.getByRole("link", { name: /Pelanggan/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Pengguna/ })).toHaveCount(0);
    const salesTeamResp = await page.goto("/team/");
    expect(salesTeamResp?.status()).toBe(403);
    await page.goto("/");
    await logout(page);

    await loginAs(page, "gudang");
    await expect(page.getByRole("link", { name: /Pelanggan/ })).toHaveCount(0);
    const warehouseCustomersResp = await page.goto("/customers/");
    expect(warehouseCustomersResp?.status()).toBe(403);
    await page.goto("/");
    await logout(page);

    await loginAs(page, "manajer");
    await expect(page.getByRole("link", { name: /Pengguna/ })).toBeVisible();
    const managerTeamResp = await page.goto("/team/");
    expect(managerTeamResp?.status()).toBe(200);
    await page.goto("/");
    await logout(page);

    assertClean();
  });

  test("sales creates and confirms an order, then warehouse ships it", async ({ page }) => {
    const assertClean = attachErrorGuard(page);

    await loginAs(page, "nadia");
    await page.goto("/orders/new/");
    await expect(page.getByRole("heading", { name: "Buat pesanan" })).toBeVisible();

    // Step 1: Select customer
    await selectOption(page, "Pelanggan", /Apotek Sehat/);
    await page.getByRole("button", { name: "Lanjut" }).click();

    // Step 2: Select product and quantity
    await expect(page.getByRole("heading", { name: "Isi produk pesanan" })).toBeVisible();
    await selectOption(page, "Produk 1", /MADU01/);
    const qty = page.getByRole("textbox", { name: "Jumlah produk 1" });
    await qty.fill("2");
    await page.getByRole("button", { name: "Lanjut" }).click();

    // Step 3: Review and save draft
    await expect(page.getByRole("heading", { name: "Tinjau pesanan" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Tinjau pesanan" }).getByText("Apotek Sehat")).toBeVisible();
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await page.waitForURL(/\/orders\/\d+\//);
    const orderUrl = new URL(page.url()).pathname;

    // Confirm the draft order
    await page.getByRole("button", { name: "Konfirmasi pesanan" }).click();
    await page.getByRole("button", { name: "Ya, konfirmasi" }).click();
    await expect(page.getByText("Dikonfirmasi · stok direservasi")).toBeVisible();

    await logout(page);

    // Warehouse ships the confirmed order
    await loginAs(page, "gudang");
    await page.goto(orderUrl);
    await page.getByRole("button", { name: "Tandai terkirim" }).click();
    await page.getByRole("button", { name: "Ya, tandai terkirim" }).click();
    await expect(page.getByText("Ditandai terkirim · stok fisik dikurangi")).toBeVisible();

    assertClean();
  });
});
