import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as icons from "@/icons";
import {
  Button,
  Card,
  Heading,
  HStack,
  Icon,
  Text,
  VStack,
  type IconComponent,
} from "@/kit";
import { BrandMark } from "../BrandMark";
import {
  Block,
  Code,
  DocTable,
  DoDont,
  Example,
  Page,
  Rules,
  useCopy,
} from "./doc";
import { contrast, resolve, roles, scales, withPrefix } from "./tokens";

export function Overview() {
  return (
    <Page
      group="Mulai"
      title="OneFlow Design System"
      lead="Satu sumber untuk warna, huruf, ukuran, dan komponen OneFlow. Semua contoh di sini adalah komponen yang dipakai aplikasi, bukan tiruannya."
    >
      <Block title="Dua sumber">
        <DocTable
          label="Sumber design system"
          head={["Sumber", "Isi", "Kapan diubah"]}
          rows={[
            [
              <Code>crm/static/crm/design-system/tokens.css</Code>,
              "Warna, huruf, jarak, sudut, tinggi kontrol, mode gelap",
              "Saat nilai dasar berubah",
            ],
            [
              <Code>frontend/kit</Code>,
              "Tombol, isian, lencana, kartu, tabel, navigasi",
              "Saat bentuk komponen berubah",
            ],
            [
              <Code>crm/static/crm/design-system/logo/</Code>,
              "Delapan berkas SVG logo Tiga Sel",
              "Tidak diubah",
            ],
          ]}
        />
        <Text type="supporting">
          Aplikasi dan halaman ini membaca berkas yang sama. Mengubah satu nilai
          di <Code>tokens.css</Code> atau satu komponen di{" "}
          <Code>frontend/kit</Code> mengubah keduanya.
        </Text>
      </Block>
      <Block title="Pakai di layar">
        <Example
          code={`import { Button } from "@/kit";\n\n<Button label="Buat pesanan" variant="primary" />`}
        >
          <Button label="Buat pesanan" variant="primary" />
        </Example>
        <Text type="supporting">
          Mode gelap: kelas <Code>dark</Code> pada <Code>&lt;html&gt;</Code>.
          Semua token berganti sendiri.
        </Text>
      </Block>
      <Block title="Lima aturan">
        <Rules
          items={[
            <>
              <b>Token, bukan kode warna.</b> Pakai kelas token seperti{" "}
              <Code>text-text-primary</Code>, bukan kode heksadesimal.
            </>,
            <>
              <b>Satu tombol utama per layar.</b> Tombol utama cokelat tua;
              amber hanya aksen.
            </>,
            <>
              <b>Status selalu dengan tulisan.</b> Warna saja tidak cukup.
            </>,
            <>
              <b>Sora untuk judul dan angka, Inter untuk sisanya.</b>
            </>,
            <>
              <b>Jarak kelipatan 4 px.</b> Tidak ada nilai di luar skala.
            </>,
          ]}
        />
      </Block>
    </Page>
  );
}

const logoFiles = import.meta.glob<string>(
  "../../crm/static/crm/design-system/logo/*.svg",
  {
    eager: true,
    query: "?url",
    import: "default",
  },
);
const LOGOS: [file: string, name: string, ground: string][] = [
  ["oneflow-logo", "Utama", "var(--of-sarang-50)"],
  ["oneflow-logo-terbalik", "Terbalik", "var(--of-sarang-900)"],
  ["oneflow-logo-gelap", "Satu warna", "var(--of-sarang-50)"],
  ["oneflow-logo-putih", "Putih", "var(--of-sarang-800)"],
  ["oneflow-tanda", "Tanda", "var(--of-sarang-50)"],
  ["oneflow-tanda-gelap", "Tanda satu warna", "var(--of-madu-400)"],
  ["oneflow-tanda-putih", "Tanda putih", "var(--of-herbal-600)"],
  ["oneflow-ikon-aplikasi", "Ikon aplikasi", "var(--of-sarang-100)"],
];

export function Logo() {
  return (
    <Page
      group="Dasar"
      title="Logo"
      lead="Tiga sel sarang yang saling menempel: Sales, Gudang, Manajer. Bentuk, warna, dan tulisannya tidak diubah."
    >
      <Block title="Berkas">
        <div className="grid gap-3 sm:grid-cols-2">
          {LOGOS.map(([file, name, ground]) => {
            const url =
              logoFiles[`../../crm/static/crm/design-system/logo/${file}.svg`];
            return (
              <Card key={file} variant="outline" padding={3}>
                <VStack gap={3}>
                  <div
                    className="flex h-28 items-center justify-center rounded-2xl border border-separator-border"
                    style={{ background: ground }}
                  >
                    <img
                      src={url}
                      alt={name}
                      className="max-h-12 max-w-[70%]"
                    />
                  </div>
                  <HStack hAlign="between" vAlign="center">
                    <Text weight="semibold">{name}</Text>
                    <a
                      href={url}
                      download={`${file}.svg`}
                      className="rounded-sm text-body-medium text-text-accent underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      Unduh SVG
                    </a>
                  </HStack>
                </VStack>
              </Card>
            );
          })}
        </div>
      </Block>
      <Block title="Di aplikasi">
        <Example
          code={`import { BrandMark } from "@/BrandMark";\n\n<BrandMark className="size-8" />`}
        >
          <BrandMark className="size-8" />
          <BrandMark className="size-6" />
          <BrandMark className="size-4" />
        </Example>
        <Text type="supporting">
          Sidebar, halaman masuk, dan layar memuat memakai komponen ini.
          Warnanya mengikuti token role.
        </Text>
      </Block>
      <Block title="Warna sel">
        <DocTable
          label="Warna sel logo"
          head={["Sel", "Role", "Token", "Nilai"]}
          rows={[
            ["Atas", "Sales", "--of-role-sales"],
            ["Kiri bawah", "Gudang", "--of-role-gudang"],
            ["Kanan bawah", "Manajer", "--of-role-manajer"],
          ].map(([cell, role, token]) => [
            cell,
            role,
            <Code>{token}</Code>,
            <Swatch token={token} />,
          ])}
        />
      </Block>
      <Block title="Ukuran dan ruang">
        <DocTable
          label="Ukuran logo"
          head={["Aturan", "Nilai"]}
          rows={[
            ["Tinggi terkecil logo di layar", "20 px"],
            ["Tinggi terkecil tanda di layar", "16 px"],
            ["Lebar terkecil logo di cetak", "25 mm"],
            ["Ruang kosong di tiap sisi", "Setinggi satu sel"],
          ]}
        />
      </Block>
      <Block title="Pemakaian">
        <DoDont
          use={[
            "Logo utama di dasar terang, terbalik di dasar gelap.",
            "Satu warna di atas foto atau warna merek.",
          ]}
          avoid={[
            "Mengganti warna sel, memutar, memiringkan, atau memberi bayangan.",
            "Mengetik ulang tulisan dengan huruf lain.",
          ]}
        />
      </Block>
    </Page>
  );
}

function Swatch({
  token,
  mode = "light",
}: {
  token: string;
  mode?: "light" | "dark";
}) {
  const value = resolve(token, mode);
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="size-4 shrink-0 rounded-sm border border-separator-border"
        style={{ background: value }}
      />
      <Code>{value}</Code>
    </span>
  );
}

const SCALE_NOTES: Record<string, [name: string, use: string]> = {
  sarang: [
    "Sarang",
    "Netral hangat. Dasar halaman, garis, teks, dan tombol utama.",
  ],
  madu: ["Madu", "Aksen. Sorotan, fokus, grafik, dan status menunggu."],
  herbal: ["Herbal", "Warna kedua. Status berhasil dan stok aman."],
  bata: ["Bata", "Bahaya. Ditolak, kedaluwarsa, dan hapus."],
};
const PAIRS: [label: string, foreground: string, background: string][] = [
  ["Teks utama di dasar halaman", "--of-text", "--of-bg"],
  ["Teks kedua di kartu", "--of-text-2", "--of-surface"],
  ["Teks ketiga di kartu", "--of-text-3", "--of-surface"],
  ["Teks di tombol utama", "--of-on-primary", "--of-primary"],
  ["Tautan di kartu", "--of-link", "--of-surface"],
  ["Berhasil di kartu", "--of-success", "--of-surface"],
  ["Peringatan di kartu", "--of-warning", "--of-surface"],
  ["Bahaya di kartu", "--of-danger", "--of-surface"],
];
const ratio = (value: number) =>
  `${value.toFixed(1).replace(".", ",")} : 1${value < 4.5 ? " (di bawah 4,5)" : ""}`;

export function Colors() {
  const copy = useCopy();
  return (
    <Page
      group="Dasar"
      title="Warna"
      lead="Empat skala, masing-masing 11 tingkat. Komponen memakai token peran, bukan tingkat skala langsung. Klik warna untuk menyalin nama tokennya."
    >
      <Block title="Skala">
        {scales.map(({ scale, steps }) => (
          <VStack key={scale} gap={2}>
            <Text>
              <b>{SCALE_NOTES[scale][0]}</b> {SCALE_NOTES[scale][1]}
            </Text>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-11">
              {steps.map((step) => (
                <button
                  key={step.name}
                  type="button"
                  onClick={() => copy(step.name)}
                  aria-label={`Salin ${step.name}`}
                  className="flex cursor-pointer flex-col gap-1 rounded-2lg p-1 text-start outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <span
                    className="h-12 w-full rounded-md border border-separator-border"
                    style={{ background: `var(${step.name})` }}
                  />
                  <Text size="xs" weight="semibold">
                    {step.name.split("-").pop()}
                  </Text>
                  <Text type="code" size="xs" color="secondary">
                    {step.value}
                  </Text>
                </button>
              ))}
            </div>
          </VStack>
        ))}
      </Block>
      <Block title="Token peran">
        <DocTable
          label="Token peran"
          head={["Peran", "Token", "Terang", "Gelap"]}
          rows={roles.map((token) => [
            token.note,
            <Code>{token.name}</Code>,
            <Swatch token={token.name} />,
            <Swatch token={token.name} mode="dark" />,
          ])}
        />
        <Text type="supporting">
          Porsi: 70% netral Sarang, 20% cokelat tua untuk teks dan tombol utama,
          10% Madu dan Herbal untuk aksen dan status.
        </Text>
      </Block>
      <Block title="Kontras">
        <Text type="supporting">
          Teks biasa minimal 4,5 : 1. Teks besar dan ikon minimal 3 : 1. Angka
          di bawah dihitung dari nilai token.
        </Text>
        <DocTable
          label="Kontras"
          head={["Pasangan", "Terang", "Gelap"]}
          rows={PAIRS.map(([label, foreground, background]) => [
            label,
            ratio(contrast(foreground, background, "light")),
            ratio(contrast(foreground, background, "dark")),
          ])}
        />
      </Block>
    </Page>
  );
}

/** Shows a real text style and reports what the browser computed for it. */
function Specimen({
  name,
  usage,
  children,
}: {
  name: string;
  usage: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [spec, setSpec] = useState("");
  useLayoutEffect(() => {
    const node = ref.current?.firstElementChild;
    if (!node) return;
    const style = getComputedStyle(node);
    const family = style.fontFamily
      .split(",")[0]
      .replace(/["']/g, "")
      .replace(" Variable", "");
    setSpec(
      `${family} ${style.fontWeight} · ${parseFloat(style.fontSize)}/${parseFloat(style.lineHeight)} px`,
    );
  }, []);
  return (
    <div className="grid items-baseline gap-x-4 gap-y-1 border-b border-separator-border py-3 md:grid-cols-[10rem_1fr_12rem]">
      <VStack gap={0.5}>
        <Text weight="semibold">{name}</Text>
        <Text type="caption">{usage}</Text>
      </VStack>
      <div ref={ref} className="min-w-0">
        {children}
      </div>
      <Text type="code" size="xs" color="secondary">
        {spec}
      </Text>
    </div>
  );
}

export function Typography() {
  const line = "Tiga sel, satu sarang";
  return (
    <Page
      group="Dasar"
      title="Tipografi"
      lead="Sora untuk judul dan angka besar. Inter untuk teks, label, tabel, dan tombol. Gaya di bawah adalah yang dipakai aplikasi; ukurannya dibaca langsung dari browser."
    >
      <Block title="Judul">
        <div>
          <Specimen name="Judul 1" usage="Judul halaman">
            <Heading level={1}>{line}</Heading>
          </Specimen>
          <Specimen name="Judul 2" usage="Judul bagian">
            <Heading level={2}>{line}</Heading>
          </Specimen>
          <Specimen name="Judul 3" usage="Judul kartu">
            <Heading level={3}>{line}</Heading>
          </Specimen>
          <Specimen name="Angka" usage="Angka ringkasan">
            <Text type="display-3">Rp12.480.000</Text>
          </Specimen>
        </div>
        <Example
          code={`<Heading level={1}>Dashboard manajer</Heading>\n<Text type="display-3">Rp12.480.000</Text>`}
        >
          <Heading level={1}>Dashboard manajer</Heading>
        </Example>
      </Block>
      <Block title="Teks">
        <div>
          <Specimen name="Teks besar" usage="Paragraf pembuka">
            <Text size="lg">{line}</Text>
          </Specimen>
          <Specimen name="Teks" usage="Teks utama, isi tabel">
            <Text>Stok Madu Hutan 250 g tersisa 48 botol.</Text>
          </Specimen>
          <Specimen name="Teks tebal" usage="Tombol, nama di tabel">
            <Text weight="semibold">{line}</Text>
          </Specimen>
          <Specimen name="Pendukung" usage="Penjelasan di bawah judul">
            <Text type="supporting">Diperbarui 5 menit lalu</Text>
          </Specimen>
          <Specimen name="Keterangan" usage="Lencana, catatan kecil">
            <Text type="caption">Kode batch</Text>
          </Specimen>
          <Specimen name="Kode" usage="Nama token dan kode">
            <Text type="code">MADU01</Text>
          </Specimen>
        </div>
        <Example
          code={`<Text>Stok tersisa 48 botol.</Text>\n<Text type="supporting">Diperbarui 5 menit lalu</Text>`}
        >
          <VStack gap={1}>
            <Text>Stok tersisa 48 botol.</Text>
            <Text type="supporting">Diperbarui 5 menit lalu</Text>
          </VStack>
        </Example>
      </Block>
      <Block title="Huruf">
        <DocTable
          label="Huruf"
          head={["Token", "Huruf", "Dipakai untuk"]}
          rows={[
            [
              <Code>--of-font-head</Code>,
              resolve("--of-font-head"),
              "Judul dan angka besar",
            ],
            [
              <Code>--of-font-body</Code>,
              resolve("--of-font-body"),
              "Teks, label, tabel, tombol",
            ],
          ]}
        />
      </Block>
      <Block title="Angka">
        <Rules
          items={[
            <>
              Kolom angka rata kanan dengan <Code>hasTabularNumbers</Code>{" "}
              (lebar digit sama).
            </>,
            "Ribuan memakai titik: 12.480. Rupiah tanpa spasi: Rp12.480.000.",
            "Tanggal: 11 Des 2026. Jam: 14.30.",
          ]}
        />
      </Block>
    </Page>
  );
}

const px = (value: string) =>
  value.endsWith("rem") ? `${parseFloat(value) * 16} px` : value;

export function Sizes() {
  return (
    <Page
      group="Dasar"
      title="Jarak dan sudut"
      lead="Semua jarak kelipatan 4 px. Sudut membesar mengikuti ukuran benda."
    >
      <Block title="Jarak">
        <VStack gap={2}>
          {withPrefix("--of-space-").map((token) => (
            <HStack key={token.name} gap={3} vAlign="center">
              <span className="w-32 shrink-0">
                <Code>{token.name}</Code>
              </span>
              <span
                className="h-4 rounded-sm bg-accent-400"
                style={{ width: `var(${token.name})` }}
              />
              <Text type="supporting">{px(token.value)}</Text>
            </HStack>
          ))}
        </VStack>
        <Text type="supporting">
          Di dalam komponen 4 sampai 12 px. Antar komponen 16 px. Antar bagian
          24 atau 32 px. Tepi halaman 16 px di ponsel, 24 px di desktop.
        </Text>
      </Block>
      <Block title="Sudut">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {withPrefix("--of-radius-").map((token) => (
            <Card key={token.name} variant="outline" padding={3}>
              <VStack gap={2}>
                <span
                  className="h-16 w-full border border-border-button-default bg-background-secondary-default"
                  style={{ borderRadius: `var(${token.name})` }}
                />
                <Text weight="semibold">{token.note}</Text>
                <Code>{token.name}</Code>
              </VStack>
            </Card>
          ))}
        </div>
      </Block>
      <Block title="Tinggi tombol dan isian">
        <DocTable
          label="Tinggi kontrol"
          head={["Token", "Tinggi", "Dipakai untuk"]}
          rows={[
            ["--of-control-sm", "Aksi di baris tabel"],
            ["--of-control-md", "Ukuran bawaan"],
            [
              "--of-control-lg",
              "Disediakan untuk ponsel; belum dipakai komponen aplikasi",
            ],
          ].map(([token, use]) => [
            <Code>{token}</Code>,
            px(resolve(token)),
            use,
          ])}
        />
        <Example
          code={`<Button label="Kecil" size="sm" />\n<Button label="Sedang" />`}
        >
          <Button label="Kecil" size="sm" />
          <Button label="Sedang" />
        </Example>
        <Text type="supporting">
          Sasaran sentuh di ponsel minimal 44 × 44 px. Tombol 32 px hanya untuk
          desktop.
        </Text>
      </Block>
      <Block title="Titik lebar layar">
        <DocTable
          label="Titik lebar layar"
          head={["Nama", "Lebar", "Tata letak"]}
          rows={[
            [
              "Ponsel",
              "sampai 768 px",
              "1 kolom, menu geser dari kepala halaman, tabel menjadi daftar",
            ],
            ["Tablet", "769 sampai 1024 px", "Sidebar tampil, isi lebih rapat"],
            [
              "Desktop",
              "di atas 1024 px",
              "Sidebar yang bisa dilipat, isi penuh",
            ],
          ]}
        />
      </Block>
    </Page>
  );
}

const ICONS = Object.entries(icons as Record<string, unknown>)
  .filter(
    ([name, value]) => name.startsWith("Icon") && typeof value === "function",
  )
  .map(([name, value]) => [name, value as IconComponent] as const);

export function Icons() {
  const copy = useCopy();
  return (
    <Page
      group="Dasar"
      title="Ikon"
      lead={
        <>
          Rune Icons gaya duotone. Nada pertama mengikuti warna teks, nada kedua
          amber (<Code>--of-icon-duo</Code>). {ICONS.length} ikon tersedia; klik
          untuk menyalin nama komponennya.
        </>
      }
    >
      <Block title="Daftar">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4">
          {ICONS.map(([name, Glyph]) => (
            <Button
              key={name}
              label={name.slice(4)}
              variant="ghost"
              icon={<Icon icon={Glyph} size="md" />}
              className="justify-start"
              onClick={() => copy(name)}
            />
          ))}
        </div>
      </Block>
      <Block title="Pakai di React">
        <Example
          code={`import { IconSearch } from "@/icons";\nimport { Button, Icon } from "@/kit";\n\n<Button label="Cari outlet" icon={<Icon icon={IconSearch} />} />`}
        >
          <Button label="Cari outlet" icon={<Icon icon={icons.IconSearch} />} />
        </Example>
      </Block>
      <Block title="Ukuran">
        <Example
          code={`<Icon icon={IconBox} size="sm" />  // 16 px\n<Icon icon={IconBox} size="md" />  // 20 px\n<Icon icon={IconBox} size="lg" />  // 24 px`}
        >
          <Icon icon={icons.IconBox} size="sm" />
          <Icon icon={icons.IconBox} size="md" />
          <Icon icon={icons.IconBox} size="lg" />
        </Example>
      </Block>
      <Block title="Aturan">
        <DoDont
          use={[
            <>
              Ikon dari <Code>@/icons</Code>, satu gaya di seluruh aplikasi.
            </>,
            "Tombol berisi ikon saja memakai IconButton, yang memberi label untuk pembaca layar.",
          ]}
          avoid={[
            "Mencampur pustaka ikon lain atau emoji.",
            "Mengganti nada kedua dengan warna selain token.",
          ]}
        />
      </Block>
    </Page>
  );
}
