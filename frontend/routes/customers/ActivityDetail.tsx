// Copyright (c) Meta Platforms, Inc. and affiliates.
// Adapted from Astryx work-item-detail: work context and result in the main
// column, assignment/customer metadata in a 340-wide detail rail.
import { useState } from "react";
import {
  Layout,
  LayoutHeader,
  LayoutContent,
  LayoutPanel,
  LayoutFooter,
} from "@/kit";
import {
  MetadataList,
  MetadataListItem,
} from "@/kit";
import { Avatar } from "@/kit";
import { Divider } from "@/kit";
import { Icon } from "@/kit";
import { IconButton } from "@/kit";
import { IconColumns } from "@/icons";
import {
  VStack,
  HStack,
  StackItem,
  Text,
  Heading,
  Button,
  Link,
  Status,
  SimpleForm,
  FormDialog,
  dateLabel,
  useResponsive,
} from "../../ui";
import { useApp } from "../../router";
import { withReturn, backLabel } from "../../navigation";
import type { Row } from "../../types";
import AgendaResult from "./AgendaResult";

export default function ActivityDetail() {
  const { page, busy } = useApp();
  const { isNarrow, contentPadding } = useResponsive();
  const [narrowPanelOpen, setNarrowPanelOpen] = useState(false);
  const d = page.data,
    activity = d.activity;
  const [panel, setPanel] = useState(true);
  const customerPath = `/customers/${d.customer.id}/`;
  const customerUrl =
    d.back_url.split("?")[0] === customerPath
      ? d.back_url
      : withReturn(`${customerPath}?tab=history`, d.back_url);
  const done = activity.status === "DONE";
  const counting = !done && ["FIRST", "SHELF"].includes(d.task) && !!d.rows;
  const due = [activity.scheduled_date, activity.followup_date]
    .filter(Boolean)
    .sort()[0];
  const urgency = done
    ? "DONE"
    : due && due < page.today
      ? "OVERDUE"
      : due === page.today
        ? "DUE_TODAY"
        : "PLANNED";
  const relatedUrl = (id: string) =>
    withReturn(`/activities/${id}/complete/`, d.back_url);
  const activityPanelContent = (
    <VStack gap={6}>
      <VStack gap={4}>
        <Heading level={2}>Detail aktivitas</Heading>
        <MetadataList label={{ position: "top" }}>
          {counting && activity.id && <MetadataListItem label={`Agenda #${activity.id}`}>
            {due ? `Dijadwalkan ${dateLabel(due)}` : "Belum dijadwalkan"}
          </MetadataListItem>}
          <MetadataListItem label="Penanggung jawab">
            <HStack gap={2} vAlign="center">
              <Avatar name={activity.sales.name} size="sm" />
              <Text>{activity.sales.name}</Text>
            </HStack>
          </MetadataListItem>
          {activity.created_at && <MetadataListItem label="Dibuat">
            {dateLabel(activity.created_at, true)}
          </MetadataListItem>}
          {activity.completed_at && (
            <MetadataListItem label="Diselesaikan">
              {dateLabel(activity.completed_at, true)}
            </MetadataListItem>
          )}
        </MetadataList>
      </VStack>
      <Divider />
      <VStack gap={4}>
        <Heading level={2}>Pelanggan</Heading>
        <MetadataList label={{ position: "top" }}>
          <MetadataListItem label="Nama">
            <Link href={customerUrl}>{d.customer.name}</Link>
          </MetadataListItem>
          <MetadataListItem label="Telepon">
            {d.customer.phone || "Belum diisi"}
          </MetadataListItem>
          <MetadataListItem label="Alamat">
            {d.customer.address || "Belum diisi"}
          </MetadataListItem>
        </MetadataList>
        <Button
          label="Lihat riwayat pelanggan"
          variant="secondary"
          href={customerUrl}
        />
      </VStack>
    </VStack>
  );
  return (
    <>
      <Layout
        height="fill"
        contentWidth={counting ? 800 : 1260}
        defaultHasDividers
        header={
          <LayoutHeader padding={contentPadding}>
            <VStack gap={counting ? 1 : 3}>
              <HStack gap={4} vAlign="center" justify="between" wrap="wrap">
                <Link href={d.back_url} color="secondary">
                  ← {backLabel(d.back_url)}
                </Link>
                <IconButton
                  label={
                    isNarrow
                      ? "Tampilkan detail aktivitas"
                      : panel
                        ? "Sembunyikan detail aktivitas"
                        : "Tampilkan detail aktivitas"
                  }
                  icon={<Icon icon={IconColumns} />}
                  variant="secondary"
                  aria-expanded={isNarrow ? narrowPanelOpen : panel}
                  onClick={() => {
                    if (isNarrow) setNarrowPanelOpen(true);
                    else setPanel(!panel);
                  }}
                />
              </HStack>
              <VStack gap={2}>
                <HStack gap={3} vAlign="center" wrap="wrap">
                  <Heading level={1}>
                    {done ? activity.kind_label : activity.action_label || d.heading} · {d.customer.name}
                  </Heading>
                  {activity.id && <Status value={urgency} />}
                </HStack>
                {!counting && activity.id && <Text type="supporting">
                  Aktivitas #{activity.id} ·{" "}
                  {due ? `Dijadwalkan ${dateLabel(due)}` : "Belum dijadwalkan"}
                </Text>}
              </VStack>
            </VStack>
          </LayoutHeader>
        }
        end={
          !isNarrow && panel ? (
            <LayoutPanel
              width={340}
              padding={6}
              hasDivider
              role="complementary"
              aria-label="Detail aktivitas"
            >
              {activityPanelContent}
            </LayoutPanel>
          ) : undefined
        }
        content={
          counting ? <AgendaResult key={page.url} /> :
          <LayoutContent padding={contentPadding} data-oneflow-scroll>
          <VStack gap={6}>
            {activity.note && <VStack className="oneflow-panel" gap={3}>
              <Heading level={2}>Catatan agenda</Heading>
              <Text style={{ whiteSpace: "pre-wrap" }}>
                {activity.note}
              </Text>
            </VStack>}
            {d.previous_activity && (
              <>
                <Divider />
                <VStack className="oneflow-panel" gap={3}>
                  <Heading level={2}>Interaksi sebelumnya</Heading>
                  <Text type="supporting">
                    {d.previous_activity.kind_label} ·{" "}
                    {dateLabel(
                      d.previous_activity.completed_at ||
                        d.previous_activity.created_at,
                      true,
                    )}
                  </Text>
                  <Text style={{ whiteSpace: "pre-wrap" }}>
                    {d.previous_activity.result ||
                      d.previous_activity.note ||
                      "Tidak ada catatan."}
                  </Text>
                  <HStack>
                    <Button
                      label="Lihat aktivitas asal"
                      variant="secondary"
                      href={relatedUrl(d.previous_activity.id)}
                    />
                  </HStack>
                </VStack>
              </>
            )}
            <Divider />
            <VStack className="oneflow-panel" gap={4}>
              <Heading level={2}>
                {done ? "Riwayat agenda" : d.task === "PAYMENT" ? "Tagihan terbuka" : activity.action_label}
              </Heading>
              {done ? (
                <Text style={{ whiteSpace: "pre-wrap" }}>
                  {activity.result || "Belum ada catatan."}
                </Text>
              ) : d.rows ? (
                <AgendaResult key={activity.id} />
              ) : (
                <>
                  <SimpleForm
                    spec={d.form}
                    id="activity-result-form"
                    hideSubmit
                  />
                </>
              )}
            </VStack>
            {done && d.followups?.length > 0 && (
              <>
                <Divider />
                <VStack className="oneflow-panel" gap={4}>
                  <Heading level={2}>Aktivitas berikutnya</Heading>
                  {d.followups.map((next: Row) => (
                    <HStack
                      key={next.id}
                      gap={4}
                      justify="between"
                      vAlign="center"
                    >
                      <VStack gap={2}>
                        <Text weight="medium">{next.kind_label}</Text>
                        <Text type="supporting">
                          {dateLabel(next.scheduled_date || next.followup_date)}
                        </Text>
                      </VStack>
                      <Status value={next.status} />
                      <Button
                        label="Buka aktivitas"
                        variant="secondary"
                        href={relatedUrl(next.id)}
                      />
                    </HStack>
                  ))}
                </VStack>
              </>
            )}
          </VStack>
        </LayoutContent>
      }
      footer={
        !done && !counting ? (
          <LayoutFooter padding={4}>
            <HStack gap={3} justify="end" wrap="wrap">
              <Button
                label="Batal"
                href={d.back_url}
                variant="secondary"
                isDisabled={busy}
              />
              <Button
                label={d.task === "PAYMENT" ? "Simpan penagihan" : "Simpan komunikasi"}
                form="activity-result-form"
                type="submit"
                variant="primary"
                isLoading={busy}
              />
            </HStack>
          </LayoutFooter>
        ) : undefined
      }
      />
      {isNarrow && (
        <FormDialog
          isOpen={narrowPanelOpen}
          onOpenChange={setNarrowPanelOpen}
          title={`Detail aktivitas · ${d.customer.name}`}
        >
          <VStack padding={4} gap={4}>
            {activityPanelContent}
          </VStack>
        </FormDialog>
      )}
    </>
  );
}
