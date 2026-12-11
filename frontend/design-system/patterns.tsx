import { useState } from "react";
import { Button, TextInput } from "@/kit";
import { Block, Code, DocTable, DoDont, Example, Page, Rules } from "./doc";

export function Roles() {
  return (
    <Page
      group="Pola"
      title="Tata letak per role"
      lead="Tiga role, tiga cara bekerja. Komponennya sama; susunannya berbeda."
    >
      <Block title="Ringkasan">
        <DocTable
          label="Tata letak per role"
          head={["", "Sales", "Gudang", "Manajer"]}
          rows={[
            [
              "Perangkat utama",
              "Ponsel, di lapangan",
              "Tablet atau desktop",
              "Desktop",
            ],
            [
              "Pertanyaan utama",
              "Outlet mana berikutnya?",
              "Apa yang disiapkan sekarang?",
              "Bagaimana hari ini?",
            ],
            [
              "Layar pembuka",
              "Rencana kunjungan",
              "Pesanan untuk disiapkan",
              "Dashboard ringkasan",
            ],
            [
              "Bentuk data",
              "Kartu bertumpuk",
              "Tabel padat",
              "Kartu angka dan grafik",
            ],
            [
              "Offline",
              "Wajib; isian masuk antrean",
              "Ya",
              "Ya, baca saja untuk laporan",
            ],
          ]}
        />
      </Block>
      <Block title="Aturan bersama">
        <Rules
          items={[
            "Satu aksi utama per layar, di kanan atas kepala halaman.",
            "Keadaan offline dan jumlah antrean sinkron selalu terlihat.",
            "Bagian besar (tabel, grafik) punya tombol Perbesar.",
            "Tiap layar punya keadaan kosong, memuat, dan gagal.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function Language() {
  return (
    <Page
      group="Pola"
      title="Bahasa"
      lead="Bahasa Indonesia sehari-hari, kalimat pendek, menyapa “kamu”."
    >
      <Block title="Contoh">
        <DoDont
          use={[
            "Stok tersisa 48. Kurangi jumlah atau pilih batch lain.",
            "Belum ada pesanan hari ini.",
            "Buat pesanan",
          ]}
          avoid={[
            "Error: insufficient stock (409).",
            "Tidak ada data.",
            "Submit",
          ]}
        />
      </Block>
      <Block title="Istilah">
        <DocTable
          label="Istilah"
          head={["Pakai", "Bukan"]}
          rows={[
            ["Pesanan", "Order, PO"],
            ["Outlet", "Toko, customer"],
            ["Kunjungan", "Visit"],
            ["Titip jual", "Konsinyasi"],
            ["Batch", "Lot"],
            ["Kedaluwarsa", "Expired, ED"],
            ["Antrean sinkron", "Queue, pending sync"],
            ["Masuk / Keluar", "Login / Logout"],
          ]}
        />
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Huruf besar hanya di awal kalimat dan nama.",
            "Pesan salah: apa yang terjadi, lalu apa yang bisa dilakukan.",
            "Tanpa tanda seru dan tanpa “mohon maaf”.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function Accessibility() {
  const [value, setValue] = useState("");
  return (
    <Page
      group="Pola"
      title="Aksesibilitas"
      lead="Dipakai di lapangan, di bawah matahari, dengan satu tangan. Hal-hal ini diperiksa di tiap layar."
    >
      <Block title="Daftar periksa">
        <DocTable
          label="Daftar periksa aksesibilitas"
          head={["Hal", "Syarat"]}
          rows={[
            ["Kontras", "Teks 4,5 : 1; teks besar dan ikon 3 : 1"],
            [
              "Fokus",
              <>
                Cincin 2 px <Code>--of-focus</Code> di semua kontrol
              </>,
            ],
            ["Sentuh", "Sasaran minimal 44 × 44 px di ponsel"],
            ["Status", "Warna selalu ditemani tulisan atau ikon"],
            [
              "Gerak",
              <>
                Animasi mati saat <Code>prefers-reduced-motion</Code>
              </>,
            ],
            ["Ukuran teks", "Minimal 12 px; teks utama 14 px"],
            ["Papan ketik", "Semua aksi bisa dicapai dengan Tab dan Enter"],
            [
              "Label",
              "Tiap isian punya label; tombol ikon punya label untuk pembaca layar",
            ],
          ]}
        />
      </Block>
      <Block title="Coba fokus">
        <Example
          code={`<Button label="Tombol" variant="primary" />\n<TextInput label="Contoh isian" value={value} onChange={setValue} />`}
        >
          <Button label="Tombol" variant="primary" />
          <TextInput
            label="Contoh isian"
            isLabelHidden
            placeholder="Isian"
            value={value}
            onChange={setValue}
            width={192}
          />
        </Example>
      </Block>
    </Page>
  );
}
