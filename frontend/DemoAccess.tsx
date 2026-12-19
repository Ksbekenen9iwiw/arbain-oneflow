import { useState } from "react";
import { Avatar, Card, Divider, Icon, Token } from "@/kit";
import { IconCheckCircle } from "@/icons";
import { cx } from "@/utils/cx";
import { VStack, HStack, Text, Button, FormDialog, useResponsive } from "./ui";
import type { Row } from "./types";

const ROLE_COLOR: Record<string, "blue" | "orange" | "green"> = {
  Sales: "blue",
  Gudang: "orange",
  Manajer: "green",
};

export function DemoAccess({
  accounts,
  onSelect,
  disabled,
}: {
  accounts: Row[];
  onSelect: (account: Row) => void;
  disabled: boolean;
}) {
  const { isMobile } = useResponsive();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Row | null>(accounts[0] ?? null);
  const [copied, setCopied] = useState("");

  function openDialog() {
    if (!selected && accounts.length > 0) {
      setSelected(accounts[0]);
    }
    setCopied("");
    setOpen(true);
  }

  return (
    <VStack gap={2} paddingBlockStart={3}>
      <HStack>
        <Button
          label="Akses demo untuk juri"
          variant="secondary"
          onClick={openDialog}
        />
      </HStack>
      <Text type="supporting">
        Pilih akun sales, gudang, atau manajer. Data simulasi.
      </Text>
      <FormDialog
        isOpen={open}
        onOpenChange={setOpen}
        title="Pilih akun demo"
        description="Setiap peran memiliki tugas dan akses berbeda. Pilih salah satu akun untuk melihat kredensial atau mengisi formulir masuk."
        width="36rem"
        footer={
          <HStack gap={2} justify="end" width="100%" wrap="wrap">
            <Button
              label="Tutup"
              variant="secondary"
              width={isMobile ? "100%" : undefined}
              onClick={() => setOpen(false)}
            />
            {selected && (
              <Button
                label={`Gunakan akun ${selected.username}`}
                variant="primary"
                width={isMobile ? "100%" : undefined}
                isDisabled={disabled}
                onClick={() => {
                  onSelect(selected);
                  setOpen(false);
                }}
              />
            )}
          </HStack>
        }
      >
        <VStack gap={4} paddingInline={6} paddingBlockEnd={5}>
          <ul className="flex min-w-0 flex-col gap-2" aria-label="Daftar akun demo">
            {accounts.map((account) => {
              const isSelected = selected?.username === account.username;
              const roleColor = ROLE_COLOR[account.role] ?? "blue";
              const displayName = account.name || account.username;
              return (
                <li key={account.username} className="min-w-0">
                  <button
                    type="button"
                    disabled={disabled}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelected(account);
                      setCopied("");
                    }}
                    className={cx(
                      "flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-start outline-none transition-colors duration-150",
                      "focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                      isSelected
                        ? "border-accent-500/50 bg-background-secondary-default"
                        : "border-transparent hover:bg-background-secondary-default",
                      disabled && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <Avatar
                      name={displayName}
                      size="md"
                      tooltip={false}
                      className={
                        isSelected
                          ? "bg-accent-500/15 text-text-primary"
                          : "bg-background-tertiary-default text-text-secondary"
                      }
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-body-semibold text-text-primary">
                          {displayName}
                        </span>
                        <span className="text-body-2-regular text-text-tertiary">
                          @{account.username}
                        </span>
                        <Token
                          label={account.role}
                          color={roleColor}
                          size="sm"
                        />
                      </span>
                      <span className="text-body-2-regular text-text-secondary">
                        {account.description}
                      </span>
                    </span>
                    <span className="flex size-5 shrink-0 items-center justify-center">
                      {isSelected && (
                        <Icon icon={IconCheckCircle} color="accent" size="md" />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {selected && (
            <Card
              padding={4}
              className="rounded-2xl border border-separator-border bg-background-secondary-default"
            >
              <VStack gap={3}>
                <HStack justify="between" vAlign="center" gap={2} wrap="wrap">
                  <Text weight="semibold">
                    Kredensial · {selected.name || selected.username}
                  </Text>
                  <Token
                    label={selected.role}
                    color={ROLE_COLOR[selected.role] ?? "blue"}
                    size="sm"
                  />
                </HStack>
                <Divider />
                <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5">
                  <Text type="supporting" color="secondary">
                    Username
                  </Text>
                  <code
                    dir="ltr"
                    className="justify-self-end font-mono text-body-medium text-text-primary"
                  >
                    {selected.username}
                  </code>
                  <Text type="supporting" color="secondary">
                    Sandi
                  </Text>
                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <code
                      dir="ltr"
                      className="font-mono text-body-medium break-all text-text-primary"
                    >
                      {selected.password}
                    </code>
                    <Button
                      size="sm"
                      variant="secondary"
                      label={copied === "ok" ? "Tersalin" : "Salin sandi"}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(selected.password);
                          setCopied("ok");
                        } catch {
                          setCopied("failed");
                        }
                      }}
                    />
                  </div>
                </div>
                {copied === "failed" && (
                  <Text type="supporting" color="secondary" aria-live="polite">
                    Salin manual teks sandi di atas jika salin otomatis tidak tersedia.
                  </Text>
                )}
              </VStack>
            </Card>
          )}
        </VStack>
      </FormDialog>
    </VStack>
  );
}
