import type { ReactNode } from "react";
import {
  Button,
  Card,
  Heading,
  HStack,
  Table,
  Text,
  VStack,
  useToast,
} from "@/kit";

/** Copies text and confirms with the app's toast. */
export function useCopy() {
  const toast = useToast();
  return (text: string, label = text) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    toast({ body: `Disalin: ${label}` });
  };
}

export function Page({
  group,
  title,
  lead,
  children,
}: {
  group: string;
  title: string;
  lead: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack gap={8}>
      <VStack gap={2}>
        <Text type="caption" weight="semibold">
          {group}
        </Text>
        <Heading level={1}>{title}</Heading>
        <Text type="supporting" size="lg">
          {lead}
        </Text>
      </VStack>
      {children}
    </VStack>
  );
}

export function Block({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <VStack gap={3}>
      <Heading level={2}>{title}</Heading>
      {children}
    </VStack>
  );
}

/** A live component from the app, with the code that produces it. */
export function Example({
  code,
  children,
}: {
  code: string;
  children: ReactNode;
}) {
  const copy = useCopy();
  return (
    <Card variant="outline" padding={0} className="overflow-hidden">
      <HStack gap={3} wrap="wrap" vAlign="center" padding={5}>
        {children}
      </HStack>
      <div className="border-t border-separator-border bg-background-secondary-default">
        <HStack hAlign="between" vAlign="center" className="ps-4 pe-2 pt-2">
          <Text type="caption" weight="semibold">
            Kode
          </Text>
          <Button
            label="Salin"
            size="sm"
            variant="ghost"
            onClick={() => copy(code, "kode contoh")}
          />
        </HStack>
        <pre className="overflow-x-auto px-4 pt-1 pb-4 font-mono text-caption-1-regular text-text-primary">
          <code>{code}</code>
        </pre>
      </div>
    </Card>
  );
}

export function Rules({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 ps-5 text-body-regular text-text-primary">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function DoDont({
  use,
  avoid,
}: {
  use: ReactNode[];
  avoid: ReactNode[];
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Card variant="outline">
        <VStack gap={2}>
          <Text weight="semibold" color="success">
            Pakai
          </Text>
          <Rules items={use} />
        </VStack>
      </Card>
      <Card variant="outline">
        <VStack gap={2}>
          <Text weight="semibold" color="error">
            Jangan
          </Text>
          <Rules items={avoid} />
        </VStack>
      </Card>
    </div>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <Text type="code" size="xs">
      {children}
    </Text>
  );
}

type DocRow = { id: string; cells: ReactNode[] };

/** Reference table, drawn with the app's own Table. */
export function DocTable({
  label,
  head,
  rows,
}: {
  label: string;
  head: string[];
  rows: ReactNode[][];
}) {
  return (
    <Card variant="outline" padding={0} className="overflow-x-auto">
      <Table<DocRow>
        aria-label={label}
        idKey="id"
        data={rows.map((cells, index) => ({ id: String(index), cells }))}
        columns={head.map((header, index) => ({
          key: String(index),
          header,
          renderCell: (row: DocRow) => row.cells[index],
        }))}
      />
    </Card>
  );
}
