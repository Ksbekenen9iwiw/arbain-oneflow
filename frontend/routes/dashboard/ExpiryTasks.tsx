import { withReturn } from "@/navigation";
import type { Row } from "@/types";
import { Button, dateLabel, Heading, HStack, Text, VStack } from "@/ui";

export function ExpiryItems({ items }: { items: Row[] }) {
  return items.map(item => (
    <VStack gap={0} key={item.name}>
      <Text>{item.name} · {item.quantity} {item.unit} di rak</Text>
      <Text color={item.expired ? "error" : "warning"} weight="medium">
        {item.expired ? "Sudah kedaluwarsa" : "Kedaluwarsa terdekat"} · {dateLabel(item.expiry)}
      </Text>
    </VStack>
  ));
}

export default function ExpiryTasks({ tasks, pageUrl, manager, today }: {
  tasks: Row[]; pageUrl: string; manager: boolean; today: string;
}) {
  if (!tasks.length) return null;
  return (
    <VStack gap={2}>
      <Heading level={2}>Cek kedaluwarsa · {tasks.length} outlet</Heading>
      <ul className="divide-y divide-separator-border rounded-2xl border border-border-button-default">
        {tasks.map(task => {
          const path = task.visit_id ? `/activities/${task.visit_id}/complete/` : `/customers/${task.customer_id}/visit/`;
          return (
            <li key={task.customer_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <VStack gap={2}>
                <VStack gap={0}>
                  <Text weight="semibold">{task.name}</Text>
                  <Text type="supporting">
                    {manager ? `${task.sales} · ` : ""}
                    {task.due === today ? "Kunjungan hari ini" : task.due
                      ? `${task.due < today ? "Terlambat" : "Terjadwal"} · ${dateLabel(task.due)}` : "Belum dijadwalkan"}
                  </Text>
                </VStack>
                <ExpiryItems items={task.items} />
              </VStack>
              {!manager && <HStack gap={2} wrap="wrap">
                <Button size="sm" variant="primary" label="Cek rak" href={withReturn(path, pageUrl)} />
                {!task.visit_id && <Button size="sm" label="Jadwalkan kunjungan"
                  href={withReturn(`/customers/${task.customer_id}/activities/new/?intent=expiry`, pageUrl)} />}
              </HStack>}
            </li>
          );
        })}
      </ul>
    </VStack>
  );
}
