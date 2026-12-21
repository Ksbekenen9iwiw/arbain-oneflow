// Copyright (c) Meta Platforms, Inc. and affiliates.
// Retains Astryx form-two-column's single-submit frame and pinned actions.
import { Layout, LayoutContent, LayoutFooter } from "@/kit";
import {
  VStack,
  HStack,
  Heading,
  Text,
  Button,
  Banner,
  PageHeader,
  FieldControl,
  ServerForm,
  useFields,
  useResponsive,
} from "../../ui";
import { useApp } from "../../router";
import type { Field, FormSpec } from "../../types";
export default function CrmForm() {
  const { page, busy } = useApp();
  const { contentPadding } = useResponsive();
  const d = page.data,
    spec: FormSpec = d.form;
  const { values, onChange } = useFields(spec);
  const activity = d.form_kind === "activity",
    done = values.status === "DONE";
  const field = (key: string, overrides: Partial<Field> = {}) => {
    const f = spec.fields.find((f) => f.key === key);
    const intentChanged =
      activity &&
      ["kind", "status"].some(
        (key) => values[key] !== spec.fields.find((f) => f.key === key)?.value,
      );
    return f ? (
      <FieldControl
        key={f.name}
        field={{
          ...f,
          ...overrides,
          errors:
            values[f.name] !== f.value ||
            (intentChanged &&
              ["scheduled_date", "followup_date", "result"].includes(key))
              ? []
              : f.errors,
        }}
        value={values[f.name]}
        onChange={(v) => onChange(f.name, v)}
      />
    ) : null;
  };
  const visit = values.purpose === "SHELF";
  return (
    <Layout
      height="fill"
      contentWidth={800}
      defaultHasDividers
      header={
        <PageHeader
          title={d.heading}
          description={d.customer?.name}
          back={{ href: d.back_url, label: "Kembali" }}
        />
      }
      content={
        <LayoutContent padding={contentPadding} data-oneflow-scroll>
          <ServerForm id="record-form">
            <VStack gap={6}>
              {spec.errors.map((error, i) => (
                <Banner
                  key={i}
                  status="error"
                  title={error}
                  data-form-errors
                  tabIndex={-1}
                />
              ))}
              {activity ? (
                <>
                  <input
                    type="hidden"
                    name="status"
                    value={String(values.status || "PLANNED")}
                  />
                  {done ? (
                    <VStack gap={4}>
                      <input type="hidden" name="kind" value="INTERACTION" />
                      <input type="hidden" name="purpose" value="CONTACT" />
                      {field("result", {
                        required: true,
                        label: "Catatan komunikasi",
                      })}
                      {field("followup_date", {
                        label: "Hubungi lagi pada (opsional)",
                        required: false,
                        help: "",
                      })}
                    </VStack>
                  ) : (
                    <VStack gap={4}>
                      {field("purpose", { label: "Tujuan", required: true })}
                      <input type="hidden" name="kind" value={visit ? "VISIT" : "FOLLOWUP"} />
                      {field(visit ? "scheduled_date" : "followup_date", {
                        label: visit ? "Tanggal kunjungan" : values.purpose === "PAYMENT" ? "Tanggal penagihan" : "Tanggal menghubungi",
                        required: true,
                        help: "",
                      })}
                      {field("note", { label: "Catatan (opsional)" })}
                    </VStack>
                  )}
                </>
              ) : (
                <>
                  <VStack gap={4}>
                    <Heading level={2}>Identitas pelanggan</Heading>
                    {field("name")}
                    {field("code")}
                  </VStack>
                  <VStack gap={4}>
                    <Heading level={2}>Kontak</Heading>
                    {field("phone")}
                    {field("address")}
                  </VStack>
                  <VStack gap={4}>
                    <Heading level={2}>Pengelolaan</Heading>
                    {page.role === "SALES" && (
                      <Text color="secondary">
                        Penanggung jawab: {page.user?.name}
                      </Text>
                    )}
                    {field("owner")}
                    {field("outlet_type")}
                    {field("discount_percent")}
                    {field("is_active")}
                  </VStack>
                </>
              )}
            </VStack>
          </ServerForm>
        </LayoutContent>
      }
      footer={
        <LayoutFooter padding={contentPadding}>
          <HStack hAlign="between" gap={3} wrap="wrap">
            <Button label="Batal" href={d.back_url} isDisabled={busy} />
            <Button
              form="record-form"
              type="submit"
              variant="primary"
              label={
                activity
                  ? done
                    ? "Simpan komunikasi"
                    : "Simpan jadwal"
                  : "Simpan pelanggan"
              }
              isLoading={busy}
            />
          </HStack>
        </LayoutFooter>
      }
    />
  );
}
