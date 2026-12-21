import { useRef, useState, type ReactNode } from "react";
import {
  Card, Collapsible, Divider, Icon, LayoutContent, LayoutFooter, SegmentedControl,
  SegmentedControlItem, TextInput,
} from "@/kit";
import { IconArrowRight, IconPlus } from "@/icons";
import { useApp } from "@/router";
import type { FormSpec, Row } from "@/types";
import {
  Banner, Button, dateLabel, FieldControl, Heading, HStack, money, ServerForm,
  Text, useFields, useResponsive, VStack,
} from "@/ui";
import { complementaryCount } from "./shelfCount";

type Values = Record<string, string | boolean>;

function count(value: string | boolean | undefined) {
  const raw = String(value ?? "").trim();
  return /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : NaN;
}

function shelfLine(row: Row, values: Values, discount: number) {
  const { id } = row;
  const previous = Number(row.previous);
  const left = count(values[`left_${id}`]);
  const sold = count(values[`sold_${id}`]);
  const back = count(values[`back_${id}`] || "0");
  const need = count(values[`need_${id}`] || "0");
  const checked = previous > 0 && left + sold === previous;
  const bill = checked && sold > 2 ? Math.floor(sold * Number(row.price) * (100 - discount) / 100) : 0;
  let error = "";
  if (!checked && (values[`left_${id}`] || values[`sold_${id}`]))
    error = `Isi angka bulat dari 0 sampai ${previous}.`;
  else if (!Number.isInteger(back) || !Number.isInteger(need))
    error = "Gunakan angka bulat, minimal 0.";
  else if (back && !checked) error = "Isi sisa sebelum retur.";
  else if (back > left) error = "Retur melebihi sisa di rak.";
  else if (back && !values[`reason_${id}`]) error = "Pilih alasan retur.";
  return { row, previous, checked, sold, back, need, closing: left - back, bill, error };
}

function ShelfProduct({ line, values, onChange, field }: {
  line: ReturnType<typeof shelfLine>;
  values: Values;
  onChange: (key: string, value: string | boolean) => void;
  field: (key: string) => ReactNode;
}) {
  const { row, previous, checked, closing, back, need, error } = line;
  const leftKey = `left_${row.id}`, soldKey = `sold_${row.id}`;
  const backKey = `back_${row.id}`, needKey = `need_${row.id}`, reason = `reason_${row.id}`;
  const [automatic, setAutomatic] = useState(values[soldKey] && !values[leftKey] ? leftKey : soldKey);
  const [ordering, setOrdering] = useState(Boolean(values[needKey]));
  const [returning, setReturning] = useState(Boolean(values[backKey] || values[reason] || row.urgent));
  const quantity = (key: string, other: string, label: string) => (
    <TextInput
      htmlName={key} label={label} inputMode="numeric" autoComplete="off"
      className="[&_input]:text-headline-semibold [&_input]:tabular-nums [&_[role=group]]:min-h-11"
      value={String(values[key] ?? "")} placeholder="—"
      endContent={automatic === key ? <Text type="caption" color="secondary">Otomatis</Text> : undefined}
      onChange={(value) => {
        onChange(key, value);
        onChange(other, complementaryCount(previous, value));
        setAutomatic(other);
      }}
    />
  );
  return (
    <VStack role="group" aria-label={row.name} gap={3}>
      <HStack justify="between" gap={2} vAlign="start" wrap="wrap">
        <VStack gap={1}>
          <Heading level={3}>{row.name}</Heading>
          {row.expiry && <Text type="caption" color={row.urgent ? "warning" : undefined}>
            {row.urgent ? "Cek kedaluwarsa" : "Kedaluwarsa terdekat"} · {dateLabel(row.expiry)}
          </Text>}
        </VStack>
        <Text weight="medium">{previous > 0 ? `Awal ${previous} ${row.unit}` : row.unit}</Text>
      </HStack>
      {previous > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {quantity(leftKey, soldKey, "Sisa di rak")}
          {quantity(soldKey, leftKey, "Terjual")}
        </div>
      )}
      {row.urgent && <VStack gap={2}>
        {!checked && <Button size="sm" type="button" label={`Masih lengkap · ${previous} ${row.unit}`}
          onClick={() => {
            onChange(leftKey, String(previous));
            onChange(soldKey, "0");
            setAutomatic(soldKey);
          }} />}
        {field(backKey)}
        {back > 0 && field(reason)}
        {checked && closing > 0 && <>
          {field(`expiry_${row.id}`)}
          <Text type="caption">Isi jika tanggal berubah. Jika kosong, peringatan tetap tampil.</Text>
        </>}
      </VStack>}
      <HStack gap={2} wrap="wrap" vAlign="center">
        {row.stopped ? <Text color="warning" weight="medium">Arahan Manajer: jangan tambah</Text> :
          <Button type="button" label={ordering ? "Batalkan permintaan" : "Minta ke Gudang"}
            icon={!ordering && <Icon icon={IconPlus} />} aria-expanded={ordering}
            onClick={() => {
              if (ordering) onChange(needKey, "");
              setOrdering(!ordering);
            }} />}
        {previous > 0 && !row.urgent && (
          <Button type="button" variant="ghost" label={returning ? "Batalkan retur" : "Retur"}
            aria-expanded={returning} onClick={() => {
              if (returning) {
                onChange(backKey, "");
                onChange(reason, "");
              }
              setReturning(!returning);
            }} />
        )}
      </HStack>
      {ordering && !row.stopped && field(needKey)}
      {returning && !row.urgent && <>
        {field(backKey)}
        {back > 0 && field(reason)}
      </>}
      {error ? <Text role="alert" color="error">{error}</Text> :
        checked && (back > 0 || need > 0) && <Text weight="medium">Saldo rak {closing} {row.unit}</Text>}
    </VStack>
  );
}

export default function AgendaResult() {
  const { page, busy, submit } = useApp();
  const { task, rows, discount, form, activity } = page.data as {
    task: string; rows: Row[]; discount: string; form: FormSpec; activity?: Row;
  };
  const { contentPadding } = useResponsive();
  const { values, onChange } = useFields(form);
  const [review, setReview] = useState(() => form.fields.some(f =>
    f.errors.length && ["billing", "collection_date", "delivery_date", "followup_date", "stamp", "picked_up"].includes(f.key)));
  const top = useRef<HTMLDivElement>(null);
  const field = (key: string) => {
    const f = form.fields.find(item => item.key === key);
    if (!f) return null;
    return <FieldControl field={values[key] === f.value ? f : { ...f, errors: [] }}
      value={values[key]} onChange={value => onChange(key, value)} />;
  };
  const errors = <>
    {field("snapshot")}
    {[...form.errors, ...form.fields.flatMap(f => values[f.key] === f.value ? f.errors : [])].map((message, i) =>
      <Banner key={i} status="error" title={message} data-form-errors tabIndex={-1} />)}
  </>;
  if (task === "PAYMENT") {
    const total = rows.reduce((sum, row) => sum + Number(row.left), 0);
    const paid = rows.reduce((sum, row) => sum + (count(values[`pay_${row.id}`]) || 0), 0);
    return (
      <ServerForm id="activity-result-form">
        <VStack gap={5}>
          {errors}
          <Text weight="medium">{rows.length ? `Sisa tagihan ${money(total)}` : "Tidak ada tagihan tersisa. Agenda bisa ditutup."}</Text>
          {rows.map(row => (
            <VStack key={row.id} gap={3}>
              <Heading level={3}>{row.name} · {money(row.left)}</Heading>
              <Text type="supporting">#{row.id} · {dateLabel(row.day)} · Tagihan awal {money(row.total)}</Text>
              {field(`pay_${row.id}`)}
              <HStack gap={2} wrap="wrap">
                <Button size="sm" label="Bayar penuh" onClick={() => onChange(`pay_${row.id}`, row.left)} />
                <Button size="sm" label="Belum dibayar" onClick={() => onChange(`pay_${row.id}`, "0")} />
              </HStack>
            </VStack>
          ))}
          <Divider />
          <Text weight="medium">Diterima {money(paid)} · Sisa {money(total - paid)}</Text>
          {total > paid && field("followup_date")}
          {field("note")}
        </VStack>
      </ServerForm>
    );
  }
  const first = task === "FIRST";
  const lines = rows.map(row => shelfLine(row, values, Number(discount)));
  const shelf = lines.filter(line => line.previous > 0);
  const empty = first ? [] : lines.filter(line => line.previous === 0);
  const checked = shelf.filter(line => line.checked);
  const unchecked = shelf.filter(line => !line.checked);
  const requests = lines.filter(line => line.need > 0);
  const extraRequests = empty.filter(line => line.need > 0).length;
  const product = (line: ReturnType<typeof shelfLine>) => (
    <VStack key={line.row.id} gap={4}>
      <Divider />
      <ShelfProduct line={line} values={values} onChange={onChange} field={field} />
    </VStack>
  );
  const returning = checked.some(line => line.back > 0);
  const total = checked.reduce((sum, line) => sum + line.bill, 0);
  const ready = Boolean(checked.length || requests.length) && !lines.some(line => line.error);
  const changeStep = (next: boolean) => {
    setReview(next);
    if (top.current) top.current.scrollTop = 0;
    requestAnimationFrame(() => top.current?.focus({ preventScroll: true }));
  };
  return (
    <>
      <LayoutContent ref={top} tabIndex={-1} padding={contentPadding} data-oneflow-scroll>
        <ServerForm id="activity-result-form" onSubmit={data => {
          if (!ready) return;
          if (!review) changeStep(true);
          else void submit(page.url, data);
        }}>
          <VStack gap={4}>
            {errors}
            <div hidden={review}>
              <VStack gap={5}>
                {activity?.note && <Text type="supporting">{activity.note}</Text>}
                {first ? <VStack gap={1}>
                  <Heading level={2}>Pilih produk titipan</Heading>
                  <Text type="supporting">Minta barang ke Gudang. Stok rak baru bertambah saat apotek menerima barang.</Text>
                </VStack> : shelf.length ? <VStack gap={1}>
                  <HStack gap={2} justify="between" wrap="wrap" vAlign="center">
                    <Heading level={2}>Stok titipan</Heading>
                    <Text type="supporting" aria-live="polite">{checked.length} dari {shelf.length} dicek</Text>
                  </HStack>
                  <Text type="supporting">Isi sisa sebelum retur atau jumlah terjual. Kosongkan jika belum dicek.</Text>
                </VStack> : <Text>Tidak ada stok titipan yang perlu dicek.</Text>}
                {(first ? lines : shelf).map(product)}
                {empty.length > 0 && (
                  <Collapsible
                    trigger={extraRequests ? `Tambah titipan · ${extraRequests} produk diminta` : "Tambah titipan"}
                    defaultIsOpen={empty.some(line => line.need > 0 || line.error)}
                  >
                    <VStack gap={4}>
                      <Text type="supporting">Produk dengan saldo rak 0. Minta ke Gudang jika diperlukan.</Text>
                      {empty.map(product)}
                    </VStack>
                  </Collapsible>
                )}
                {first && !lines.length && <Text>Belum ada produk untuk dititipkan.</Text>}
              </VStack>
            </div>
            <div hidden={!review}>
              <VStack gap={5}>
                <Heading level={2}>Ringkasan kunjungan</Heading>
                {checked.map(({ row, sold, back, closing, bill }) => (
                  <VStack key={row.id} gap={1}>
                    <HStack justify="between" gap={2} wrap="wrap">
                      <Text weight="semibold">{row.name}</Text>
                      <Text hasTabularNumbers>{money(bill)}</Text>
                    </HStack>
                    <Text type="supporting">{sold} terjual{back > 0 ? ` · ${back} retur` : ""} · Saldo rak {closing} {row.unit}</Text>
                    {closing > 0 && values[`expiry_${row.id}`] && <Text type="supporting">
                      Kedaluwarsa di rak · {dateLabel(String(values[`expiry_${row.id}`]))}
                    </Text>}
                  </VStack>
                ))}
                {returning && <VStack gap={1}>
                  {field("picked_up")}
                  <Text type="supporting">Gudang akan mengonfirmasi saat barang tiba.</Text>
                </VStack>}
                {unchecked.length > 0 && <Text type="supporting">
                  Belum dicek: {unchecked.map(l => l.row.name).join(", ")}
                </Text>}
                {requests.length > 0 && <Card>
                  <VStack gap={3}>
                    <Heading level={3}>Permintaan ke Gudang</Heading>
                    {requests.map(({ row, need }) => (
                      <HStack key={row.id} justify="between" gap={2} wrap="wrap">
                        <Text>{row.name}</Text><Text weight="medium">{need} {row.unit}</Text>
                      </HStack>
                    ))}
                    <Text type="supporting">Saldo bertambah setelah apotek menerima barang.</Text>
                    {field("delivery_date")}
                  </VStack>
                </Card>}
                <Divider />
                {!first && <VStack gap={3}>
                  <HStack justify="between" gap={2} wrap="wrap">
                    <Heading level={3}>Tagihan baru</Heading>
                    <Text size="xl" weight="semibold" hasTabularNumbers>{money(total)}</Text>
                  </HStack>
                  {total > 0 && Number(discount) > 0 && <Text type="supporting">Sudah termasuk diskon {discount}%.</Text>}
                  {checked.some(l => l.sold > 0 && l.sold <= 2) &&
                    <Text type="supporting">Penjualan 1–2 unit per produk belum ditagih dan tidak diakumulasi otomatis.</Text>}
                  {total > 0 && <>
                    <Text weight="medium">Pembayaran hari ini</Text>
                    <input type="hidden" name="billing" value={String(values.billing || "")} />
                    <HStack>
                      <SegmentedControl label="Pembayaran hari ini" value={String(values.billing || "")}
                        onChange={value => onChange("billing", value)}>
                        <SegmentedControlItem value="BILLED_PAID" label="Lunas" />
                        <SegmentedControlItem value="DEFERRED" label="Belum dibayar" />
                      </SegmentedControl>
                    </HStack>
                    {values.billing === "DEFERRED" && field("collection_date")}
                  </>}
                </VStack>}
                <Collapsible trigger="Jadwal berikutnya & catatan" defaultIsOpen={Boolean(values.followup_date || values.note)}>
                  <VStack gap={3}>{field("followup_date")}{field("note")}</VStack>
                </Collapsible>
                {field("stamp")}
              </VStack>
            </div>
          </VStack>
        </ServerForm>
      </LayoutContent>
      <LayoutFooter padding={4}>
        <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
          {review ? <Button label="Ubah" onClick={() => changeStep(false)} isDisabled={busy} /> : first ?
            <Text weight="medium" aria-live="polite">{requests.length} produk</Text> :
            <VStack gap={0} aria-live="polite">
              <Text type="caption">Tagihan baru</Text>
              <Text weight="semibold" hasTabularNumbers>{money(total)}</Text>
            </VStack>}
          <Button label={first ? (review ? "Kirim ke Gudang" : "Tinjau permintaan") : (review ? "Selesaikan kunjungan" : "Tinjau kunjungan")}
            endIcon={!review && <Icon icon={IconArrowRight} />}
            form="activity-result-form" type="submit" variant="primary" isLoading={busy}
            isDisabled={!ready || (review && returning && !values.picked_up)} />
        </HStack>
      </LayoutFooter>
    </>
  );
}
