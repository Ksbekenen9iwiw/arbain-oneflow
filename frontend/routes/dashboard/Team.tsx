import { useEffect, useState } from "react";
import { IconCopy, IconDownload, IconPlus } from "@/icons";
import {
  Banner,
  Button,
  Dialog,
  DialogHeader,
  Icon,
  Layout,
  LayoutContent,
  Token,
} from "@/kit";
import { DataTable } from "../../components/DataKit";
import { ServerForm } from "../../components/FormKit";
import { useApp } from "../../router";
import type { Row } from "../../types";
import { HStack, Heading, Text, VStack, dateLabel } from "../../ui";

type PendingAction =
  | { kind: "reset"; member: Row }
  | { kind: "deactivate"; member: Row }
  | null;

function Secret({ secret }: { secret: Row }) {
  const [copied, setCopied] = useState<"" | "ok" | "failed">("");
  useEffect(() => {
    setCopied("");
  }, [secret.username, secret.password]);
  const text = `OneFlow\nNama pengguna: ${secret.username}\nPassword sementara: ${secret.password}`;
  const copySecret = () => {
    if (!navigator.clipboard?.writeText) {
      setCopied("failed");
      return;
    }
    void navigator.clipboard
      .writeText(text)
      .then(() => setCopied("ok"))
      .catch(() => setCopied("failed"));
  };
  return (
    <section
      aria-label="Password sementara"
      className="flex flex-col gap-3 rounded-2xl bg-background-secondary-default p-4"
    >
      <div className="flex flex-col gap-0.5">
        <p className="text-headline-medium text-text-primary">
          {secret.created ? "Akun dibuat untuk " : "Password baru untuk "}
          {secret.name}
        </p>
        <p className="text-body-medium text-text-secondary">
          Catat atau kirim sekarang. Password ini hanya tampil sekali dan hilang
          saat halaman ditutup. Minta pengguna menggantinya lewat menu Ganti
          password.
        </p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body-medium">
        <dt className="text-text-secondary">Nama pengguna</dt>
        <dd dir="ltr" className="font-mono text-text-primary">
          {secret.username}
        </dd>
        <dt className="text-text-secondary">Password sementara</dt>
        <dd dir="ltr" className="font-mono text-text-primary select-all">
          {secret.password}
        </dd>
      </dl>
      <HStack gap={3} vAlign="center" wrap="wrap">
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon icon={IconCopy} />}
          label={copied === "ok" ? "Tersalin" : "Salin untuk dikirim"}
          onClick={copySecret}
        />
        {copied === "failed" && (
          <Text type="supporting" color="secondary" aria-live="polite">
            Salin otomatis tidak tersedia. Salin manual nama pengguna dan
            password di atas.
          </Text>
        )}
      </HStack>
    </section>
  );
}

export default function Team() {
  const { page, busy, submit } = useApp();
  const [confirm, setConfirm] = useState<PendingAction>(null);
  const d = page.data;
  const active = d.members.filter((m: Row) => m.active).length;

  const closeConfirm = (open: boolean) => {
    if (!open && !busy) setConfirm(null);
  };

  const runConfirm = () => {
    if (!confirm || busy) return;
    const data = new FormData();
    data.set("csrfmiddlewaretoken", page.csrf);
    const url =
      confirm.kind === "reset"
        ? `/team/${confirm.member.id}/reset/`
        : `/team/${confirm.member.id}/active/`;
    setConfirm(null);
    void submit(url, data);
  };

  return (
    <Layout
      height="fill"
      contentWidth={1200}
      content={
        <LayoutContent padding={0} data-oneflow-scroll>
          <VStack padding={4} gap={6}>
            <HStack hAlign="between" vAlign="center" wrap="wrap" gap={4}>
              <VStack gap={2}>
                <Heading level={1}>Pengguna</Heading>
                <Text color="secondary">
                  {active} akun aktif dari {d.members.length}. Tambah orang
                  baru, buat ulang password yang lupa, atau tutup akses orang
                  yang sudah keluar.
                </Text>
              </VStack>
              <HStack gap={2} wrap="wrap">
                <Button
                  variant="secondary"
                  label="Unduh cadangan data"
                  href="/team/backup/"
                  download
                  icon={<Icon icon={IconDownload} />}
                />
                <Button
                  variant="primary"
                  label="Tambah pengguna"
                  href="/team/add/"
                  icon={<Icon icon={IconPlus} />}
                />
              </HStack>
            </HStack>
            {d.secret && <Secret secret={d.secret} />}
            <DataTable
              title="Daftar pengguna"
              rows={d.members}
              empty="Belum ada pengguna."
              columns={[
                {
                  key: "name",
                  header: "Nama",
                  renderCell: (m: Row) => (
                    <VStack gap={0}>
                      <Text weight="semibold">
                        {m.name}
                        {m.is_me ? " (kamu)" : ""}
                      </Text>
                      <Text color="secondary" size="sm">
                        {m.username}
                      </Text>
                    </VStack>
                  ),
                },
                { key: "role", header: "Peran", renderCell: (m: Row) => m.role },
                {
                  key: "active",
                  header: "Status",
                  renderCell: (m: Row) => (
                    <Token
                      label={m.active ? "Aktif" : "Nonaktif"}
                      color={m.active ? "green" : "neutral"}
                    />
                  ),
                },
                {
                  key: "last_login",
                  header: "Terakhir masuk",
                  renderCell: (m: Row) =>
                    m.last_login ? dateLabel(m.last_login, true) : "Belum pernah",
                },
                {
                  key: "actions",
                  header: <span className="sr-only">Tindakan</span>,
                  renderCell: (m: Row) => (
                    <HStack gap={2} hAlign="end" wrap="wrap">
                      {m.active && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          label="Buat ulang password"
                          isDisabled={busy}
                          onClick={() => setConfirm({ kind: "reset", member: m })}
                        />
                      )}
                      {!m.is_me &&
                        (m.active ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            label="Nonaktifkan"
                            isDisabled={busy}
                            onClick={() =>
                              setConfirm({ kind: "deactivate", member: m })
                            }
                          />
                        ) : (
                          <ServerForm action={`/team/${m.id}/active/`}>
                            <Button
                              type="submit"
                              size="sm"
                              variant="ghost"
                              label="Aktifkan"
                              isDisabled={busy}
                            />
                          </ServerForm>
                        ))}
                    </HStack>
                  ),
                },
              ]}
            />
            <Banner
              status="info"
              title="Cadangan data"
              description="Berkas cadangan memuat seluruh data OneFlow tanpa password. Unduh sebulan sekali dan simpan di Google Drive perusahaan. Berkas ini dipakai untuk memulihkan data bila terjadi masalah."
            />
          </VStack>
          <Dialog isOpen={!!confirm} onOpenChange={closeConfirm} width="28rem">
            <DialogHeader
              title={
                confirm?.kind === "reset"
                  ? `Buat ulang password ${confirm.member.name}?`
                  : confirm
                    ? `Nonaktifkan ${confirm.member.name}?`
                    : ""
              }
            />
            <VStack padding={6} gap={4}>
              {confirm?.kind === "reset" ? (
                <>
                  <Text color="secondary">
                    Password lama milik {confirm.member.name} tidak akan bisa
                    dipakai lagi. Password sementara baru hanya ditampilkan
                    sekali setelah ini.
                  </Text>
                  {confirm.member.is_me && (
                    <Banner
                      status="warning"
                      title="Ini akunmu sendiri"
                      description="Catat password sementara yang muncul nanti sebelum menutup halaman agar tidak terkunci di luar akun."
                    />
                  )}
                </>
              ) : (
                <Text color="secondary">
                  Akun ini langsung tidak bisa masuk dan sesi aktifnya akan
                  diakhiri. Seluruh riwayat transaksi tetap tersimpan dan akun
                  bisa diaktifkan kembali kapan saja.
                </Text>
              )}
              <HStack gap={2} hAlign="end" wrap="wrap">
                <Button
                  label="Batal"
                  variant="secondary"
                  isDisabled={busy}
                  onClick={() => setConfirm(null)}
                />
                <Button
                  label={
                    confirm?.kind === "reset"
                      ? "Buat ulang password"
                      : "Nonaktifkan"
                  }
                  variant={
                    confirm?.kind === "deactivate" || confirm?.member.is_me
                      ? "destructive"
                      : "primary"
                  }
                  isLoading={busy}
                  isDisabled={busy}
                  onClick={runConfirm}
                />
              </HStack>
            </VStack>
          </Dialog>
        </LayoutContent>
      }
    />
  );
}
