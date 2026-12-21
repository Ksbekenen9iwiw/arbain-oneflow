import { useState } from "react";
import { useApp } from "@/router";
import type { Row } from "@/types";
import { Banner, Button, dateLabel, FormDialog, Heading, HStack, ServerForm, Status, Text, VStack } from "@/ui";
import { withReturn } from "@/navigation";

const labels = {
  prepare: "Siapkan",
  handover: "Serahkan ke Sales",
  receive: "Diterima apotek",
  cancel: "Batalkan permintaan",
  release: "Batalkan persiapan",
  return: "Terima kembali",
  pickup: "Terima retur",
};
type Step = keyof typeof labels;

export default function Replenishments() {
  const { page, busy, submit } = useApp();
  const rows: Row[] = page.data.replenishments || [];
  const pickups: Row[] = page.data.outlet_returns || [];
  const [choice, choose] = useState<{ row: Row; action: Step }>();
  const warehouse = page.role === "WAREHOUSE";
  const url = choice ? withReturn(choice.action === "pickup"
    ? `/outlet-returns/${choice.row.id}/receive/`
    : `/replenishment/${choice.row.id}/${choice.action}/`, page.url) : "";
  const sales = page.role === "SALES";
  const pending = rows.filter(r => ["REQUESTED", "READY", "CARRIED"].includes(r.state));
  const closed = rows.filter(r => !pending.includes(r));
  const actions = (row: Row) => {
    const button = (action: Step, secondary = false) =>
      <Button size="sm" variant={secondary ? "secondary" : "primary"}
        label={labels[action]} isDisabled={busy || (!secondary && !!row.blocked)}
        onClick={() => choose({ row, action })} />;
    if (warehouse && row.state === "REQUESTED") return <>{button("prepare")}{button("cancel", true)}</>;
    if (warehouse && row.state === "READY") return <>{button("handover")}{button("release", true)}</>;
    if (warehouse && row.state === "CARRIED") return button("return", true);
    if (sales && row.state === "CARRIED") return button("receive");
    return null;
  };
  const description = (r: Row) => `${r.product} · ${r.quantity} ${r.unit}`;
  const received = new Map<string, number>();
  for (const r of closed) if (r.state === "RECEIVED") {
    const key = `${r.product} (${r.unit})`;
    received.set(key, (received.get(key) || 0) + Number(r.quantity));
  }
  if (!rows.length && !pickups.length && !page.data.error) return null;
  return (
    <VStack gap={3}>
      {page.data.error && <Banner status="error" title={page.data.error.message} />}
      {pickups.length > 0 && <>
        <Heading level={2}>{warehouse ? "Retur dari Sales" : "Retur menunggu Gudang"}</Heading>
        <ul className="divide-y divide-separator-border rounded-2xl border border-border-button-default">
          {pickups.map(row => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <VStack gap={1}>
                <Text weight="semibold">{description(row)}</Text>
                <Text>{row.outlet} · {row.sales}</Text>
                <Text type="supporting">{dateLabel(row.day)} · {row.reason}</Text>
              </VStack>
              {warehouse && <Button size="sm" variant="primary" label={labels.pickup} isDisabled={busy}
                onClick={() => choose({ row, action: "pickup" })} />}
            </li>
          ))}
        </ul>
      </>}
      {rows.length > 0 && <Heading level={2}>{warehouse ? "Persiapan titipan" : sales ? "Titipan saya" : "Titipan tim"}</Heading>}
      {pending.length > 0 && (
        <ul className="divide-y divide-separator-border rounded-2xl border border-border-button-default">
          {pending.map(row => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <VStack gap={1}>
                <HStack gap={2} wrap="wrap" vAlign="center">
                  <Text weight="medium">{row.outlet}</Text>
                  <Status value={row.state === "CARRIED" ? "CONFIRMED" : "PLANNED"} label={row.label} />
                </HStack>
                <Text>{description(row)}</Text>
                <Text type="supporting">{row.sales} · Antar {dateLabel(row.day)} · #{row.id}</Text>
                {warehouse && row.batches.length > 0 && <Text type="supporting">Batch {row.batches.join(", ")}</Text>}
                {row.blocked && <Text color="error">{row.blocked}</Text>}
              </VStack>
              <HStack gap={2} wrap="wrap">{actions(row)}</HStack>
            </li>
          ))}
        </ul>
      )}
      {Array.from(received, ([key, count]) => <Text key={key}>Diterima apotek hari ini · {key}: {count}</Text>)}
      {closed.length > 0 && (
        <details>
          <summary className="cursor-pointer text-body-medium text-text-secondary">Selesai hari ini ({closed.length})</summary>
          <VStack gap={2}>{closed.map(r => <Text key={r.id}>#{r.id} · {r.sales} · {r.outlet} · {description(r)} · {r.label}</Text>)}</VStack>
        </details>
      )}
      {choice && (
        <FormDialog isOpen onOpenChange={() => choose(undefined)} title={labels[choice.action]}
          description={`${choice.row.sales} · ${choice.row.outlet}`}
          footer={<HStack gap={2} justify="end" wrap="wrap">
            <Button label="Kembali" onClick={() => choose(undefined)} />
            <Button label="Konfirmasi" variant="primary" form="titipan-step" type="submit" isLoading={busy} />
          </HStack>}>
          <ServerForm id="titipan-step" action={url}
            onSubmit={(data) => {
              choose(undefined);
              void submit(url, data);
            }}>
            <VStack gap={3}>
              <Heading level={3}>{description(choice.row)}</Heading>
              <Text>{({
                prepare: "Cadangkan batch layak dengan kedaluwarsa terdekat. Barang tetap di Gudang.",
                handover: "Semua barang sudah diserahkan kepada Sales? Stok Gudang akan berkurang.",
                receive: "Apotek sudah menerima seluruh jumlah ini? Saldo rak akan bertambah.",
                cancel: "Tutup permintaan tanpa memindahkan stok.",
                release: "Tutup permintaan dan lepaskan cadangan batch.",
                return: "Seluruh barang sudah kembali ke Gudang? Stok ditahan sampai diperiksa.",
                pickup: "Jumlah fisik sudah sesuai? Barang masuk karantina dan tidak bisa dipesan.",
              })[choice.action]}</Text>
            </VStack>
          </ServerForm>
        </FormDialog>
      )}
    </VStack>
  );
}
