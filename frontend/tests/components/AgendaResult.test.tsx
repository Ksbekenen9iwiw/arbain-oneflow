import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { Row } from "@/types";
import AgendaResult from "@/routes/customers/AgendaResult";
import Replenishments from "@/routes/dashboard/Replenishments";
import VisitPlan from "@/routes/dashboard/VisitPlan";
import ExpiryTasks from "@/routes/dashboard/ExpiryTasks";

const submit = vi.fn();
beforeEach(() => { submit.mockClear(); });
let page: Row;
vi.mock("@/router", () => ({
  useApp: () => ({ page, busy: false, submit, markDirty: vi.fn(), clearDirty: vi.fn() }),
}));

function field(key: string, label: string, type = "number", value: string | boolean = "") {
  return { key, name: key, label, type, value, hidden: type === "hidden", errors: [], required: false };
}

it("opens a shelf agenda from the route plan without a generic results button", () => {
  render(<VisitPlan pageUrl="/" plan={[{
    activity_id: "8", action_label: "Cek rak", customer_id: "2", name: "Apotek Sehat",
    area: "Solo", reasons: [{kind: "TODAY"}], bring: [], try: [], pull: [],
  }]} />);
  expect(screen.getByRole("link", { name: "Cek rak" }).getAttribute("href")).toContain("/activities/8/complete/");
  expect(screen.queryByText("Catat hasil")).not.toBeInTheDocument();
});

it("calculates sold and remaining in either direction, excluding requests", async () => {
  const user = userEvent.setup();
  page = {url: "/activities/8/complete/", data: {
    task: "SHELF", discount: "16", rows: [{id: "3", previous: "10", unit: "botol", price: "50000", name: "Madu"}],
    form: {errors: [], fields: [
      field("snapshot", "", "hidden", "initial"),
      field("left_3", "Sisa di rak"), field("sold_3", "Terjual"), field("need_3", "Minta ke Gudang"),
      field("back_3", "Jumlah ditarik"),
      field("delivery_date", "Tanggal antar", "date"), field("stamp", "Cap lengkap", "checkbox", false),
    ]},
  }};
  render(<AgendaResult />);
  expect(screen.queryByText(/prospek|catat hasil/i)).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Minta ke Gudang" })).not.toBeInTheDocument();
  const left = screen.getByRole("textbox", { name: "Sisa di rak" });
  const sold = screen.getByRole("textbox", { name: "Terjual" });
  await user.type(left, "4");
  expect(sold).toHaveValue("6");
  expect(screen.queryByText("Konfirmasi 6 terjual")).not.toBeInTheDocument();
  await user.clear(sold);
  expect(left).toHaveValue("");
  await user.type(sold, "0");
  expect(left).toHaveValue("10");
  await user.clear(left);
  expect(sold).toHaveValue("");
  await user.type(left, "0");
  expect(sold).toHaveValue("10");
  await user.clear(sold);
  await user.type(sold, "11");
  expect(left).toHaveValue("");
  expect(screen.getByText(/Isi angka bulat/)).toBeInTheDocument();
  await user.clear(sold);
  await user.type(sold, "6");
  expect(left).toHaveValue("4");
  await user.click(screen.getByRole("button", { name: "Retur" }));
  await user.type(screen.getByRole("textbox", { name: "Jumlah ditarik" }), "5");
  expect(screen.getByText("Retur melebihi sisa di rak.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Batalkan retur" }));
  await user.click(screen.getByRole("button", { name: "Minta ke Gudang" }));
  await user.type(screen.getByRole("textbox", { name: "Minta ke Gudang" }), "4");
  expect(screen.getByText("Saldo rak 4 botol")).toBeVisible();
  await user.click(screen.getByRole("button", {name: "Tinjau kunjungan"}));
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByText("6 terjual · Saldo rak 4 botol")).toBeVisible();
  expect(screen.getAllByText(/Rp\s*252\.000/).length).toBeGreaterThan(0);
  await user.click(screen.getByRole("button", {name: "Ubah"}));
  expect(left).toHaveValue("4");
  await user.click(screen.getByRole("button", {name: "Tinjau kunjungan"}));
  await user.click(screen.getByRole("button", { name: "Besok" }));
  await user.click(screen.getByText("Lunas"));
  await user.click(screen.getByRole("checkbox", { name: "Cap lengkap" }));
  await user.click(screen.getByRole("button", {name: "Selesaikan kunjungan"}));
  expect(submit).toHaveBeenCalledTimes(1);
  const data = submit.mock.calls[0][1];
  expect(data.get("billing")).toBe("BILLED_PAID");
  expect(data.get("left_3")).toBe("4");
  expect(data.get("snapshot")).toBe("initial");
  expect(data.get("stamp")).toBeTruthy();
  expect(data.get("delivery_date")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(data.get("sold_3")).toBe("6");
  expect(data.get("need_3")).toBe("4");
  expect(data.has("stage")).toBe(false);
});

it("keeps expiry-first shelf order and submits replenishment even after collapsing empty products", async () => {
  const user = userEvent.setup();
  page = { url: "/activities/8/complete/", data: {
    task: "SHELF", discount: "0", rows: [
      { id: "1", name: "Teh", previous: "6", unit: "kotak", urgent: true, expiry: "2027-05-05" },
      { id: "2", name: "Madu", previous: "0", unit: "botol" },
      { id: "3", name: "Jahe", previous: "5", unit: "kotak" },
    ],
    form: { errors: [], fields: [
      field("need_2", "Minta ke Gudang"), field("delivery_date", "Tanggal antar", "date"),
      field("stamp", "Cap lengkap", "checkbox", false),
    ] },
  }};
  render(<AgendaResult />);
  expect(screen.getByText("0 dari 2 dicek")).toBeVisible();
  const toggle = screen.getByRole("button", { name: "Tambah titipan" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  const [urgent, regular] = screen.getAllByRole("textbox", { name: "Sisa di rak" });
  expect(within(screen.getByRole("group", { name: "Teh" })).getByLabelText("Sisa di rak")).toBe(urgent);
  expect(regular.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await user.type(urgent, "6");
  await user.click(toggle);
  const empty = within(screen.getByRole("group", { name: "Madu" }));
  await user.click(empty.getByRole("button", { name: "Minta ke Gudang" }));
  await user.type(empty.getByRole("textbox", { name: "Minta ke Gudang" }), "4");
  await user.click(toggle);
  expect(toggle).toHaveAccessibleName("Tambah titipan · 1 produk diminta");
  expect(screen.getByText("1 dari 2 dicek")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Tinjau kunjungan" }));
  expect(screen.getByText("Belum dicek: Jahe")).toBeVisible();
  expect(screen.getByText("4 botol")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Besok" }));
  await user.click(screen.getByRole("checkbox", { name: "Cap lengkap" }));
  await user.click(screen.getByRole("button", { name: "Selesaikan kunjungan" }));
  expect(submit.mock.calls[0][1].get("need_2")).toBe("4");
});

it("distinguishes an empty shelf from a first placement", () => {
  page = { url: "/customers/2/visit/", data: {
    task: "SHELF", rows: [{ id: "2", name: "Madu", previous: "0", unit: "botol" }],
    form: { errors: [], fields: [field("need_2", "Minta ke Gudang")] },
  }};
  render(<AgendaResult />);
  expect(screen.getByText("Tidak ada stok titipan yang perlu dicek.")).toBeVisible();
  expect(screen.queryByText(/0 dari 0/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Tambah titipan" })).toHaveAttribute("aria-expanded", "false");
});

it("requests first placement without a shelf count, prospect status or bill", async () => {
  const user = userEvent.setup();
  page = {url: "/customers/2/visit/", data: {
    task: "FIRST", discount: "16", rows: [{id: "3", previous: "0", unit: "botol", name: "Madu"}],
    form: {errors: [], fields: [field("snapshot", "", "hidden", "initial"),
      field("need_3", "Minta ke Gudang"), field("delivery_date", "Tanggal antar", "date")]},
  }};
  render(<AgendaResult />);
  expect(screen.queryByText(/prospek|catat hasil|sisa di rak|terjual|tagihan baru/i)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", {name: "Minta ke Gudang"}));
  await user.type(screen.getByRole("textbox", {name: "Minta ke Gudang"}), "4");
  await user.click(screen.getByRole("button", {name: "Tinjau permintaan"}));
  expect(submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", {name: "Besok"}));
  await user.click(screen.getByRole("button", {name: "Kirim ke Gudang"}));
  expect(submit.mock.calls[0][1].get("need_3")).toBe("4");
});

it("shows only warehouse preparation controls and confirms before posting", async () => {
  const user = userEvent.setup();
  page = { role: "WAREHOUSE", url: "/", data: { replenishments: [{
    id: "4", outlet: "Apotek Sehat", day: "2026-12-21", sales: "Nadia", product: "Madu",
    quantity: "4", unit: "botol", state: "REQUESTED", label: "Diminta", batches: [],
  }] } };
  render(<Replenishments />);
  expect(screen.queryByText("Diterima apotek")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Siapkan" }));
  expect(submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Konfirmasi" }));
  expect(submit).toHaveBeenCalledWith(expect.stringContaining("/replenishment/4/prepare/"), expect.any(FormData));
});

it("opens an existing expiry check or schedules an unscheduled outlet", () => {
  const item = { name: "Teh", quantity: "6", unit: "kotak", expiry: "2027-05-05" };
  render(<ExpiryTasks pageUrl="/" manager={false} today="2026-12-21" tasks={[
    { customer_id: "1", name: "Sehat", visit_id: "8", due: "2026-12-21", items: [item] },
    { customer_id: "2", name: "Sentosa", items: [item] },
  ]} />);
  const links = screen.getAllByRole("link", { name: "Cek rak" });
  expect(links[0].getAttribute("href")).toContain("/activities/8/complete/");
  expect(links[1].getAttribute("href")).toContain("/customers/2/visit/");
  expect(screen.getByRole("link", { name: "Jadwalkan kunjungan" }).getAttribute("href"))
    .toContain("/customers/2/activities/new/?intent=expiry");
});

it("does not count an expiry pickup as a sale and requires physical confirmation", async () => {
  const user = userEvent.setup();
  page = { url: "/activities/8/complete/", data: {
    task: "SHELF", discount: "16", rows: [{ id: "3", previous: "6", unit: "kotak", name: "Teh",
      price: "12000", urgent: true, expiry: "2027-05-05" }],
    form: { errors: [], fields: [
      field("snapshot", "", "hidden", "initial"), field("left_3", "Sisa di rak"), field("sold_3", "Terjual"),
      field("back_3", "Jumlah ditarik"), field("picked_up", "Sudah diambil", "checkbox", false),
      { ...field("reason_3", "Alasan retur", "select", "NEAR_EXPIRY"),
        choices: [{ value: "NEAR_EXPIRY", label: "Kedaluwarsa" }] },
    ] },
  }};
  render(<AgendaResult />);
  await user.click(screen.getByRole("button", { name: "Masih lengkap · 6 kotak" }));
  await user.type(screen.getByRole("textbox", { name: "Jumlah ditarik" }), "2");
  await user.click(screen.getByRole("button", { name: "Tinjau kunjungan" }));
  expect(screen.getByText("0 terjual · 2 retur · Saldo rak 4 kotak")).toBeVisible();
  const finish = screen.getByRole("button", { name: "Selesaikan kunjungan" });
  expect(finish).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: "Sudah diambil" }));
  await user.click(finish);
  const data = submit.mock.calls[0][1];
  expect(data.get("reason_3")).toBe("NEAR_EXPIRY");
  expect(data.get("picked_up")).toBeTruthy();
  expect(data.get("back_3")).toBe("2");
  expect(data.get("sold_3")).toBe("0");
});

it("asks Gudang to confirm the collected quantity before accepting the return", async () => {
  const user = userEvent.setup();
  page = { role: "WAREHOUSE", url: "/", data: { outlet_returns: [{
    id: "9", outlet: "Sentosa", day: "2026-12-21", sales: "Nadia", product: "Teh",
    quantity: "2", unit: "kotak", reason: "Kedaluwarsa",
  }] } };
  render(<Replenishments />);
  await user.click(screen.getByRole("button", { name: "Terima retur" }));
  expect(submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Konfirmasi" }));
  expect(submit).toHaveBeenCalledWith(expect.stringContaining("/outlet-returns/9/receive/"), expect.any(FormData));
});
