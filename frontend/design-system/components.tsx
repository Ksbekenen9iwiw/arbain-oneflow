import { useState } from "react";
import {
  IconBox,
  IconDownload,
  IconOrders,
  IconPencil,
  IconPlus,
  IconFlag,
  IconShield,
  IconWallet,
} from "@/icons";
import {
  Avatar,
  Banner,
  Button,
  Card,
  CheckboxInput,
  DateInput,
  Dialog,
  DialogHeader,
  DropdownMenu,
  HStack,
  Icon,
  IconButton,
  Link,
  List,
  ListItem,
  NavItem,
  NavSection,
  Pagination,
  ProgressBar,
  SegmentedControl,
  SegmentedControlItem,
  Selector,
  Skeleton,
  StatGrid,
  StatTile,
  Step,
  Stepper,
  Switch,
  Tab,
  TabList,
  Table,
  Text,
  TextArea,
  TextInput,
  Token,
  Tooltip,
  VStack,
  useTableSortable,
  useToast,
  type TableSortState,
} from "@/kit";
import { QuantityInput } from "../QuantityInput";
import { Empty, FilterRow, ResultsSummary, Status } from "../ui";
import { Block, Code, DocTable, Example, Page, Rules } from "./doc";

export function Buttons() {
  return (
    <Page
      group="Komponen"
      title="Tombol"
      lead="Satu tombol utama per layar. Sisanya sekunder atau senyap."
    >
      <Block title="Jenis">
        <Example
          code={`<Button label="Buat pesanan" variant="primary" />\n<Button label="Batal" />\n<Button label="Lihat semua" variant="ghost" />\n<Button label="Hapus produk" variant="destructive" />`}
        >
          <Button label="Buat pesanan" variant="primary" />
          <Button label="Batal" />
          <Button label="Lihat semua" variant="ghost" />
          <Button label="Hapus produk" variant="destructive" />
        </Example>
        <DocTable
          label="Jenis tombol"
          head={["Jenis", "Dipakai untuk"]}
          rows={[
            [<Code>primary</Code>, "Aksi utama layar. Paling banyak satu."],
            [
              <Code>secondary</Code>,
              "Bawaan. Aksi pendamping seperti Batal atau Kembali.",
            ],
            [<Code>ghost</Code>, "Aksi senyap di dalam baris atau bilah."],
            [
              <Code>destructive</Code>,
              "Menghapus atau membatalkan sesuatu yang tidak bisa dikembalikan.",
            ],
          ]}
        />
      </Block>
      <Block title="Ukuran, ikon, dan keadaan">
        <Example
          code={`<Button label="Kecil" size="sm" />\n<Button label="Tambah produk" variant="primary" icon={<Icon icon={IconPlus} />} />\n<Button label="Menyimpan" variant="primary" isLoading />\n<Button label="Tidak aktif" isDisabled />`}
        >
          <Button label="Kecil" size="sm" />
          <Button
            label="Tambah produk"
            variant="primary"
            icon={<Icon icon={IconPlus} />}
          />
          <Button label="Menyimpan" variant="primary" isLoading />
          <Button label="Tidak aktif" isDisabled />
        </Example>
      </Block>
      <Block title="Tombol ikon dan tautan">
        <Example
          code={`<IconButton label="Ubah" icon={<Icon icon={IconPencil} />} />\n<IconButton label="Unduh" variant="secondary" icon={<Icon icon={IconDownload} />} />\n<Link href="#tombol">Lihat rincian</Link>`}
        >
          <IconButton label="Ubah" icon={<Icon icon={IconPencil} />} />
          <IconButton
            label="Unduh"
            variant="secondary"
            icon={<Icon icon={IconDownload} />}
          />
          <Link href="#tombol">Lihat rincian</Link>
        </Example>
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Label berupa kata kerja dan bendanya: “Buat pesanan”, bukan “OK”.",
            "Tombol ikon selalu punya label; label itu muncul sebagai tooltip.",
            "Tombol yang sedang bekerja memakai isLoading, bukan dinonaktifkan tanpa tanda.",
          ]}
        />
      </Block>
    </Page>
  );
}

const OUTLETS = [
  { value: "barokah", label: "Toko Sehat Barokah", description: "Medan" },
  {
    value: "tunas",
    label: "Toko Herbal Tunas Arum",
    description: "Karanganyar",
  },
  {
    value: "sekar",
    label: "Toko Herbal Sekar Wangi",
    description: "Surakarta",
  },
];

export function Fields() {
  const [name, setName] = useState("Toko Sehat Barokah");
  const [phone, setPhone] = useState("0812");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState<string | undefined>("2026-12-11");
  const [quantity, setQuantity] = useState("12");
  return (
    <Page
      group="Komponen"
      title="Isian"
      lead="Label selalu di atas isian. Pesan salah muncul di bawahnya, dengan tulisan."
    >
      <Block title="Isian teks">
        <Example
          code={`<TextInput label="Nama outlet" isRequired value={name} onChange={setName} />\n<TextInput\n  label="Nomor telepon"\n  value={phone}\n  onChange={setPhone}\n  status={{ type: "error", message: "Nomor terlalu pendek." }}\n/>`}
        >
          <TextInput
            label="Nama outlet"
            isRequired
            value={name}
            onChange={setName}
            width={240}
          />
          <TextInput
            label="Nomor telepon"
            description="Dipakai untuk konfirmasi pesanan."
            value={phone}
            onChange={setPhone}
            status={{ type: "error", message: "Nomor terlalu pendek." }}
            width={240}
          />
        </Example>
        <Example
          code={`<TextInput label="Cari produk" type="search" startIcon="search" value={search} onChange={setSearch} />\n<TextInput label="Kode" value="MADU01" onChange={() => {}} isDisabled />`}
        >
          <TextInput
            label="Cari produk"
            type="search"
            startIcon="search"
            placeholder="Nama, SKU, atau kode batch"
            value={search}
            onChange={setSearch}
            width={240}
          />
          <TextInput
            label="Kode"
            value="MADU01"
            onChange={() => {}}
            isDisabled
            width={160}
          />
        </Example>
      </Block>
      <Block title="Area teks, tanggal, dan jumlah">
        <Example
          code={`<TextArea label="Catatan" value={note} onChange={setNote} />\n<DateInput label="Tanggal kirim" value={date} onChange={setDate} />\n<QuantityInput label="Jumlah" value={quantity} onChange={setQuantity} />`}
        >
          <TextArea
            label="Catatan"
            placeholder="Opsional"
            value={note}
            onChange={setNote}
            width={240}
          />
          <DateInput
            label="Tanggal kirim"
            value={date}
            onChange={setDate}
            width={200}
          />
          <QuantityInput
            label="Jumlah"
            value={quantity}
            onChange={setQuantity}
          />
        </Example>
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Isian wajib ditandai isRequired; tanda bintang muncul sendiri.",
            "Placeholder hanya contoh isi, tidak menggantikan label.",
            "Pesan salah menyebut apa yang salah dan cara memperbaikinya.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function Choices() {
  const [outlet, setOutlet] = useState("barokah");
  const [condition, setCondition] = useState("");
  const [agree, setAgree] = useState(true);
  const [active, setActive] = useState(true);
  const [view, setView] = useState("minggu");
  return (
    <Page
      group="Komponen"
      title="Pilihan"
      lead="Menu pilihan, kotak centang, sakelar, dan pilihan bersegmen."
    >
      <Block title="Menu pilihan">
        <Example
          code={`<Selector label="Outlet" value={outlet} onChange={setOutlet} options={outlets} hasSearch />\n<Selector label="Kondisi stok" value={condition} onChange={setCondition} options={conditions} />`}
        >
          <Selector
            label="Outlet"
            value={outlet}
            onChange={setOutlet}
            options={OUTLETS}
            hasSearch
            width={260}
          />
          <Selector
            label="Kondisi stok"
            placeholder="Semua"
            value={condition}
            onChange={setCondition}
            options={[
              { value: "aman", label: "Memenuhi minimum" },
              { value: "menipis", label: "Menipis" },
              { value: "habis", label: "Habis" },
            ]}
            width={200}
          />
        </Example>
      </Block>
      <Block title="Kotak centang dan sakelar">
        <Example
          code={`<CheckboxInput label="Terima batch di bawah 6 bulan" description="Perlu catatan alasan." value={agree} onChange={setAgree} />\n<Switch label="Produk aktif" value={active} onChange={setActive} />`}
        >
          <CheckboxInput
            label="Terima batch di bawah 6 bulan"
            description="Perlu catatan alasan."
            value={agree}
            onChange={setAgree}
          />
          <Switch label="Produk aktif" value={active} onChange={setActive} />
        </Example>
      </Block>
      <Block title="Pilihan bersegmen">
        <Example
          code={`<SegmentedControl label="Rentang" value={view} onChange={setView}>\n  <SegmentedControlItem value="hari" label="Hari ini" />\n  <SegmentedControlItem value="minggu" label="7 hari" />\n  <SegmentedControlItem value="bulan" label="30 hari" />\n</SegmentedControl>`}
        >
          <SegmentedControl label="Rentang" value={view} onChange={setView}>
            <SegmentedControlItem value="hari" label="Hari ini" />
            <SegmentedControlItem value="minggu" label="7 hari" />
            <SegmentedControlItem value="bulan" label="30 hari" />
          </SegmentedControl>
        </Example>
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Sakelar untuk hal yang langsung berlaku; kotak centang untuk hal yang baru berlaku setelah disimpan.",
            "Menu pilihan dengan lebih dari sekitar tujuh isi memakai hasSearch.",
            "Pilihan bersegmen untuk dua sampai empat pilihan yang setara.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function Statuses() {
  return (
    <Page
      group="Komponen"
      title="Status"
      lead="Lencana kecil berisi tulisan. Warna membantu, tetapi tulisannya yang memberi tahu."
    >
      <Block title="Lencana">
        <Example
          code={`<Token label="Aktif" color="green" />\n<Token label="Menipis" color="orange" />\n<Token label="Ditolak" color="red" />\n<Token label="Info" color="blue" />\n<Token label="Draf" />`}
        >
          <Token label="Aktif" color="green" />
          <Token label="Menipis" color="orange" />
          <Token label="Ditolak" color="red" />
          <Token label="Info" color="blue" />
          <Token label="Draf" />
        </Example>
      </Block>
      <Block title="Status data">
        <Example
          code={`<Status value="APPROVED" />\n<Status value="SUBMITTED" />\n<Status value="REJECTED" />\n<Status value="DRAFT" />`}
        >
          <Status value="APPROVED" />
          <Status value="SUBMITTED" />
          <Status value="CONFIRMED" />
          <Status value="REJECTED" />
          <Status value="DRAFT" />
        </Example>
        <Text type="supporting">
          <Code>Status</Code> menerima kode status dari server dan memilih
          tulisan, warna, serta ikon peringatannya sendiri. Layar tidak
          menentukan warna status.
        </Text>
      </Block>
    </Page>
  );
}

export function Feedback() {
  const toast = useToast();
  return (
    <Page
      group="Komponen"
      title="Pemberitahuan dan toast"
      lead="Pemberitahuan menetap di halaman sampai keadaannya berubah. Toast muncul sebentar setelah sebuah aksi."
    >
      <Block title="Pemberitahuan">
        <VStack gap={2}>
          <Banner
            status="info"
            title="Cadangan data"
            description="Unduh sebulan sekali dan simpan di Google Drive perusahaan."
          />
          <Banner
            status="success"
            title="Pesanan terkirim"
            description="OF-0128 sudah diterima outlet."
          />
          <Banner
            status="warning"
            title="3 batch mendekati kedaluwarsa"
            description="Kurang dari 6 bulan. Periksa sebelum dikirim."
            endContent={<Button label="Lihat batch" size="sm" />}
          />
          <Banner
            status="error"
            title="Gagal menyimpan"
            description="Sambungan terputus. Perubahan masuk antrean sinkron."
          />
        </VStack>
        <Example
          code={`<Banner\n  status="warning"\n  title="3 batch mendekati kedaluwarsa"\n  description="Kurang dari 6 bulan. Periksa sebelum dikirim."\n  endContent={<Button label="Lihat batch" size="sm" />}\n/>`}
        >
          <Text type="supporting">
            Empat status: info, success, warning, error.
          </Text>
        </Example>
      </Block>
      <Block title="Toast">
        <Example
          code={`const toast = useToast();\n\ntoast({ body: "Pesanan tersimpan." });\ntoast({ body: "Gagal menyimpan. Coba lagi.", status: "error" });`}
        >
          <Button
            label="Munculkan berhasil"
            onClick={() => toast({ body: "Pesanan tersimpan." })}
          />
          <Button
            label="Munculkan gagal"
            onClick={() =>
              toast({ body: "Gagal menyimpan. Coba lagi.", status: "error" })
            }
          />
          <Button
            label="Munculkan info"
            onClick={() =>
              toast({ body: "Data diperbarui 5 menit lalu.", status: "info" })
            }
          />
        </Example>
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Toast satu kalimat, tanpa keputusan di dalamnya.",
            "Hal yang perlu ditindaklanjuti memakai pemberitahuan, bukan toast.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function Dialogs() {
  const [isOpen, setOpen] = useState(false);
  return (
    <Page
      group="Komponen"
      title="Dialog"
      lead="Untuk keputusan yang harus diambil sebelum melanjutkan."
    >
      <Block title="Konfirmasi">
        <Example
          code={`<Dialog isOpen={isOpen} onOpenChange={setOpen} aria-label="Hapus produk">\n  <DialogHeader title="Hapus Madu Hutan 250 ml?" content="Riwayat stoknya tetap tersimpan." />\n  <HStack gap={2} hAlign="end" padding={4}>\n    <Button label="Batal" onClick={() => setOpen(false)} />\n    <Button label="Hapus produk" variant="destructive" onClick={() => setOpen(false)} />\n  </HStack>\n</Dialog>`}
        >
          <Button label="Buka dialog" onClick={() => setOpen(true)} />
          <Dialog
            isOpen={isOpen}
            onOpenChange={setOpen}
            aria-label="Hapus produk"
          >
            <DialogHeader
              title="Hapus Madu Hutan 250 ml?"
              content="Riwayat stoknya tetap tersimpan."
            />
            <HStack gap={2} hAlign="end" padding={4}>
              <Button label="Batal" onClick={() => setOpen(false)} />
              <Button
                label="Hapus produk"
                variant="destructive"
                onClick={() => setOpen(false)}
              />
            </HStack>
          </Dialog>
        </Example>
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Judul menyebut nama bendanya.",
            "Batal di kiri, aksi di kanan. Tombol aksi berisi kata kerja, bukan “Ya”.",
            "Esc dan tombol tutup selalu membatalkan.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function EmptyAndLoading() {
  return (
    <Page
      group="Komponen"
      title="Kosong dan memuat"
      lead="Tiap daftar punya keadaan kosong dan keadaan memuat."
    >
      <Block title="Keadaan kosong">
        <div className="grid gap-3 md:grid-cols-2">
          <Card variant="outline">
            <Empty
              title="Belum ada pesanan"
              description="Pesanan yang kamu buat muncul di sini."
              action={<Button label="Buat pesanan" variant="primary" />}
            />
          </Card>
          <Card variant="outline">
            <Empty
              kind="search"
              title="Tidak ada hasil"
              description="Coba kata lain atau hapus filter."
              action={<Button label="Reset filter" />}
            />
          </Card>
        </div>
        <Example
          code={`<Empty\n  title="Belum ada pesanan"\n  description="Pesanan yang kamu buat muncul di sini."\n  action={<Button label="Buat pesanan" variant="primary" />}\n/>\n<Empty kind="search" title="Tidak ada hasil" action={<Button label="Reset filter" />} />`}
        >
          <Text type="supporting">
            Tiga jenis: <Code>empty</Code> (belum ada data), <Code>search</Code>{" "}
            (tidak ada hasil), dan <Code>complete</Code> (semua sudah selesai).
          </Text>
        </Example>
      </Block>
      <Block title="Memuat">
        <Example
          code={`<Skeleton width="60%" />\n<Skeleton index={1} />\n<ProgressBar label="Menyinkronkan" value={60} />`}
        >
          <VStack gap={2} width="100%">
            <Skeleton width="60%" />
            <Skeleton index={1} />
            <Skeleton width="80%" index={2} />
            <ProgressBar label="Menyinkronkan" value={60} />
          </VStack>
        </Example>
      </Block>
      <Block title="Aturan">
        <Rules
          items={[
            "Satu judul, satu kalimat, paling banyak satu tombol.",
            "“Tidak ada hasil” selalu menawarkan cara menghapus pencarian atau filter.",
            "Kerangka memuat mengikuti bentuk isi yang akan datang.",
          ]}
        />
      </Block>
    </Page>
  );
}

export function Cards() {
  return (
    <Page
      group="Komponen"
      title="Kartu dan angka"
      lead="Kartu mengelompokkan isi. Kartu angka menampilkan satu angka dan artinya."
    >
      <Block title="Kartu">
        <Example
          code={`<Card>Kartu bawaan</Card>\n<Card variant="outline">Kartu bergaris</Card>`}
        >
          <Card width={220}>
            <VStack gap={1}>
              <Text weight="semibold">Kartu bawaan</Text>
              <Text type="supporting">Latar kedua, tanpa garis.</Text>
            </VStack>
          </Card>
          <Card variant="outline" width={220}>
            <VStack gap={1}>
              <Text weight="semibold">Kartu bergaris</Text>
              <Text type="supporting">Latar utama dengan garis.</Text>
            </VStack>
          </Card>
        </Example>
      </Block>
      <Block title="Kartu angka">
        <StatGrid>
          <StatTile
            icon={IconOrders}
            label="Pesanan hari ini"
            value="12"
            caption="3 menunggu keputusan"
            tone="accent"
          />
          <StatTile
            icon={IconWallet}
            label="Nilai pesanan"
            value="Rp12.480.000"
            tone="success"
          />
          <StatTile
            icon={IconBox}
            label="Stok menipis"
            value="2"
            tone="warning"
            action="Lihat produk"
            href="#kartu"
          />
          <StatTile label="Kedaluwarsa" value="0" tone="neutral" />
        </StatGrid>
        <Example
          code={`<StatGrid>\n  <StatTile icon={IconOrders} label="Pesanan hari ini" value="12" caption="3 menunggu keputusan" tone="accent" />\n  <StatTile icon={IconBox} label="Stok menipis" value="2" tone="warning" action="Lihat produk" href="/stock/" />\n</StatGrid>`}
        >
          <Text type="supporting">
            Nada: <Code>accent</Code>, <Code>success</Code>,{" "}
            <Code>warning</Code>, <Code>danger</Code>, <Code>neutral</Code>.
            Dengan <Code>href</Code> seluruh kartu bisa diklik.
          </Text>
        </Example>
      </Block>
    </Page>
  );
}

interface ProductRow {
  sku: string;
  name: string;
  price: number;
  available: number;
  status: string;
}
const PRODUCTS: ProductRow[] = [
  {
    sku: "MADU01",
    name: "Madu Hutan 250 ml",
    price: 52000,
    available: 24,
    status: "Menipis",
  },
  {
    sku: "HERBAL03",
    name: "Teh Herbal 20 kantong",
    price: 35000,
    available: 54,
    status: "Memenuhi minimum",
  },
  {
    sku: "COSM02",
    name: "Balm Herbal 20 g",
    price: 42000,
    available: 60,
    status: "Memenuhi minimum",
  },
];

export function Tables() {
  const [sort, setSort] = useState<TableSortState>([
    { sortKey: "name", direction: "ascending" },
  ]);
  const [query, setQuery] = useState("");
  const [condition, setCondition] = useState("");
  const [page, setPage] = useState(1);
  const sorted = [...PRODUCTS]
    .filter((row) => row.name.toLowerCase().includes(query.toLowerCase()))
    .filter((row) => !condition || row.status === condition)
    .sort((a, b) => {
      const key = (sort[0]?.sortKey ?? "name") as keyof ProductRow;
      const order = a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0;
      return sort[0]?.direction === "descending" ? -order : order;
    });
  return (
    <Page
      group="Komponen"
      title="Tabel dan daftar"
      lead="Tabel untuk data yang dibandingkan antar baris. Daftar untuk isi yang dibaca satu per satu."
    >
      <Block title="Baris filter dan tabel">
        <Card variant="outline">
          <VStack gap={3}>
            <FilterRow>
              <TextInput
                label="Cari produk"
                type="search"
                startIcon="search"
                placeholder="Nama produk"
                value={query}
                onChange={setQuery}
                width={260}
              />
              <Selector
                label="Kondisi stok"
                placeholder="Semua"
                value={condition}
                onChange={setCondition}
                options={[
                  { value: "", label: "Semua" },
                  { value: "Memenuhi minimum", label: "Memenuhi minimum" },
                  { value: "Menipis", label: "Menipis" },
                ]}
                width={200}
              />
            </FilterRow>
            <ResultsSummary
              reset={
                query || condition
                  ? { onClick: () => (setQuery(""), setCondition("")) }
                  : undefined
              }
            >
              {sorted.length} produk
            </ResultsSummary>
            <Table<ProductRow>
              aria-label="Produk"
              idKey="sku"
              data={sorted}
              plugins={{
                sort: useTableSortable({ sort, onSortChange: setSort }),
              }}
              columns={[
                {
                  key: "name",
                  header: "Produk",
                  sortable: true,
                  renderCell: (row) => (
                    <VStack gap={0.5}>
                      <Text weight="semibold">{row.name}</Text>
                      <Text type="caption">{row.sku}</Text>
                    </VStack>
                  ),
                },
                {
                  key: "price",
                  header: "Harga satuan",
                  align: "end",
                  sortable: true,
                  renderCell: (row) => (
                    <Text hasTabularNumbers>
                      Rp{row.price.toLocaleString("id-ID")}
                    </Text>
                  ),
                },
                {
                  key: "available",
                  header: "Siap jual",
                  align: "end",
                  sortable: true,
                },
                {
                  key: "status",
                  header: "Kondisi stok",
                  renderCell: (row) => (
                    <Token
                      label={row.status}
                      color={row.status === "Menipis" ? "orange" : "green"}
                    />
                  ),
                },
                {
                  key: "action",
                  header: "Tindakan",
                  renderCell: () => (
                    <HStack gap={1}>
                      <Button label="Barang masuk" size="sm" />
                      <DropdownMenu
                        iconLabel="Tindakan lain"
                        alignment="end"
                        items={[
                          { label: "Ubah produk" },
                          { label: "Hapus produk", variant: "destructive" },
                        ]}
                      />
                    </HStack>
                  ),
                },
              ]}
            />
            <Pagination
              label="Halaman produk"
              page={page}
              pageSize={3}
              totalItems={24}
              onChange={setPage}
            />
          </VStack>
        </Card>
        <Example
          code={`<FilterRow>\n  <TextInput label="Cari produk" type="search" startIcon="search" value={query} onChange={setQuery} />\n  <Selector label="Kondisi stok" value={condition} onChange={setCondition} options={conditions} />\n</FilterRow>\n<Table\n  aria-label="Produk"\n  idKey="sku"\n  data={products}\n  plugins={{ sort: useTableSortable({ sort, onSortChange: setSort }) }}\n  columns={[\n    { key: "name", header: "Produk", sortable: true },\n    { key: "price", header: "Harga satuan", align: "end", sortable: true },\n  ]}\n/>\n<Pagination label="Halaman produk" page={page} pageSize={20} totalItems={total} onChange={setPage} />`}
        >
          <Text type="supporting">
            Kolom angka rata kanan. Tindakan baris di kolom terakhir; tindakan
            tambahan masuk menu. Di ponsel, layar aplikasi menampilkan tabel
            sebagai daftar.
          </Text>
        </Example>
      </Block>
      <Block title="Daftar">
        <Example
          code={`<List header="Batch">\n  <ListItem label="B-2611" description="Kedaluwarsa 11 Jun 2027" endContent={<Token label="Aman" color="green" />} />\n</List>`}
        >
          <List header="Batch" className="w-full">
            <ListItem
              label="B-2611"
              description="Kedaluwarsa 11 Jun 2027"
              startContent={<Icon icon={IconBox} size="md" />}
              endContent={<Token label="Aman" color="green" />}
            />
            <ListItem
              label="B-2604"
              description="Kedaluwarsa 2 Mar 2027"
              startContent={<Icon icon={IconBox} size="md" />}
              endContent={<Token label="Di bawah 6 bulan" color="orange" />}
            />
          </List>
        </Example>
      </Block>
    </Page>
  );
}

export function Navigation() {
  const [tab, setTab] = useState("semua");
  const [page, setPage] = useState(2);
  const [step, setStep] = useState(2);
  return (
    <Page
      group="Komponen"
      title="Navigasi"
      lead="Sidebar untuk berpindah layar, tab untuk berpindah tampilan dalam satu layar."
    >
      <Block title="Sidebar">
        <Example
          code={`<NavItem label="Perlu perhatian" hint="…" icon={IconFlag} href="/attention/" count={3} />
<NavSection>Operasional</NavSection>
<NavItem label="Pesanan" hint="…" icon={IconOrders} href="/orders/" isSelected />
<NavSection>Admin</NavSection>
<NavItem label="Pengguna" hint="…" icon={IconShield} href="/team/" quiet />`}
        >
          <nav
            aria-label="Contoh sidebar"
            className="flex w-60 flex-col gap-0.5 rounded-3xl bg-background-full p-2"
          >
            <NavItem
              label="Perlu perhatian"
              hint="Angka muncul hanya kalau ada yang menunggu"
              icon={IconFlag}
              href="#navigasi"
              count={3}
            />
            <NavSection>Operasional</NavSection>
            <NavItem
              label="Pesanan"
              hint="Pesanan"
              icon={IconOrders}
              href="#navigasi"
              isSelected
            />
            <NavItem
              label="Produk & stok"
              hint="Produk & stok"
              icon={IconBox}
              href="#navigasi"
            />
            <NavSection>Admin</NavSection>
            <NavItem
              label="Pengguna"
              hint="Pengguna"
              icon={IconShield}
              href="#navigasi"
              quiet
            />
          </nav>
        </Example>
        <Text type="supporting">
          Sidebar duduk langsung di dasar halaman, tanpa panel. Layar yang
          sedang dibuka: latar polos dan teks tebal, tanpa garis di sisi kiri.
          Judul grup sejajar dengan kolom ikon, bukan dengan tepi kotak hover.
          Baris yang jarang dipakai (Admin) memakai <code>quiet</code>. Ini komponen yang sama dengan sidebar aplikasi dan menu
          halaman ini.
        </Text>
      </Block>
      <Block title="Tab">
        <Example
          code={`<TabList value={tab} onChange={setTab}>\n  <Tab value="semua" label="Semua" />\n  <Tab value="menunggu" label="Menunggu" />\n  <Tab value="selesai" label="Selesai" />\n</TabList>`}
        >
          <TabList value={tab} onChange={setTab}>
            <Tab value="semua" label="Semua" />
            <Tab value="menunggu" label="Menunggu" />
            <Tab value="selesai" label="Selesai" />
          </TabList>
        </Example>
      </Block>
      <Block title="Langkah">
        <Example
          code={`<Stepper label="Langkah pesanan" activeStep={step} onStepClick={setStep}>\n  <Step step={1} label="Outlet" />\n  <Step step={2} label="Produk" />\n  <Step step={3} label="Periksa" />\n</Stepper>`}
        >
          <Stepper
            label="Langkah pesanan"
            activeStep={step}
            onStepClick={setStep}
          >
            <Step step={1} label="Outlet" />
            <Step step={2} label="Produk" />
            <Step step={3} label="Periksa" />
          </Stepper>
        </Example>
      </Block>
      <Block title="Halaman dan menu">
        <Example
          code={`<Pagination label="Halaman" page={page} pageSize={20} totalItems={96} onChange={setPage} />\n<DropdownMenu\n  button={{ label: "Tindakan" }}\n  items={[{ label: "Ubah produk" }, { label: "Hapus produk", variant: "destructive" }]}\n/>`}
        >
          <Pagination
            label="Halaman"
            page={page}
            pageSize={20}
            totalItems={96}
            onChange={setPage}
          />
          <DropdownMenu
            button={{ label: "Tindakan" }}
            items={[
              { label: "Ubah produk" },
              { label: "Hapus produk", variant: "destructive" },
            ]}
          />
        </Example>
      </Block>
    </Page>
  );
}

export function People() {
  return (
    <Page
      group="Komponen"
      title="Avatar dan tooltip"
      lead="Avatar menandai orang. Tooltip menjelaskan kontrol yang tidak punya tulisan."
    >
      <Block title="Avatar">
        <Example
          code={`<Avatar name="Rina Sales" />\n<Avatar name="Budi Gudang" size={40} />`}
        >
          <Avatar name="Rina Sales" />
          <Avatar name="Budi Gudang" size={40} />
          <Avatar name="Sari Manajer" size={48} />
        </Example>
        <Text type="supporting">
          Tanpa foto, avatar menampilkan huruf awal nama.
        </Text>
      </Block>
      <Block title="Tooltip">
        <Example
          code={`<Tooltip content="Unduh sebagai Excel">\n  <Button label="Unduh" />\n</Tooltip>`}
        >
          <Tooltip content="Unduh sebagai Excel">
            <Button label="Unduh" />
          </Tooltip>
          <IconButton label="Ubah produk" icon={<Icon icon={IconPencil} />} />
        </Example>
        <Text type="supporting">
          Tooltip muncul saat kursor atau fokus berada di kontrol. Jangan
          menaruh hal penting hanya di tooltip; di ponsel tooltip tidak
          terlihat.
        </Text>
      </Block>
    </Page>
  );
}
