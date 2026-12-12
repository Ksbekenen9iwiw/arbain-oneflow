# Deploy: Biznet NEO App + Supabase

Arbain OneFlow berjalan sebagai web service Docker di Biznet NEO App, dengan
database PostgreSQL di Supabase (Singapura) dan alamat `https://oneflow.arbain.id`.
Database berada di luar container, jadi data dan password login tidak hilang saat
deploy ulang.

Sampai Desember 2026 web service berjalan di Render. Service Render itu sekarang
di-suspend (tidak dihapus) sebagai cadangan; langkah 1 sampai 5 di bawah adalah
cara memasangnya di Render dan masih berlaku bila perlu kembali ke sana. Keadaan
produksi sekarang ada di bagian [Produksi: Biznet NEO App](#produksi-biznet-neo-app).

## Yang sudah disiapkan di repo

| Berkas | Fungsi |
|---|---|
| `render.yaml` | Blueprint: satu web service, region Singapore; database di Supabase |
| `Dockerfile` | Bangun bundle React (Node) lalu jalankan Django (Python) |
| `scripts/start.py` | Migrasi, seed sekali bila database kosong, lanjut gunicorn |
| `.dockerignore` | Jangan bawa `.venv`, `node_modules`, `runtime`, hasil build lokal |
| `oneflow/settings.py` | Baca `DATABASE_URL`, `ALLOWED_HOSTS`, static lewat whitenoise |

Build dijalankan Render dari `render.yaml`. Tidak ada langkah build manual.

## Prasyarat

1. Repo sudah ada di GitHub/GitLab.
2. Python 3.12 dan Node 22 tersedia lokal (untuk memperbarui `requirements.lock`).
3. Akun Render dan project Supabase (region Southeast Asia/Singapore).

## Langkah 1 — perbarui `requirements.lock` (wajib, sekali)

`requirements.txt` kini memuat `gunicorn`, `whitenoise`, dan `psycopg[binary]`.
`requirements.lock` adalah yang diinstal Render, jadi harus ikut diperbarui.

Di PowerShell, dari folder yang berisi `manage.py`:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m pip freeze > requirements.lock
```

Periksa isinya:

```powershell
Get-Content requirements.lock
```

Harus memuat `gunicorn`, `whitenoise`, dan `psycopg`/`psycopg-binary` selain
Django dan tzdata. Kalau tidak ada, instalan gagal — jangan lanjut.

Sisa panduan di README (migrate, seed, runserver) tetap bisa dipakai untuk
menjalankan versi lokal. Tanpa `DATABASE_URL`, aplikasi tetap memakai SQLite.

## Langkah 2 — commit dan push

```powershell
git add render.yaml Dockerfile .dockerignore scripts/start.py DEPLOY.md
git add .gitignore requirements.txt requirements.lock oneflow/settings.py
git commit -m "Siapkan deploy Render: Docker, Postgres, whitenoise"
git push
```

`requirements.lock` **harus** ikut ter-commit. Kalau tertinggal, build gagal
saat `collectstatic` karena whitenoise tidak terpasang.

## Langkah 3 — siapkan database Supabase

1. Di dashboard Supabase, buka project → **Connect** → **Session pooler**, salin
   connection string (`postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`).
   Pakai Session pooler, bukan Direct connection: Render tidak mendukung IPv6.
2. Unduh sertifikat di **Database → Settings → SSL Configuration** (`prod-ca-2021.crt`).
3. Bila memindahkan data dari database lain, isi database **sebelum** web service
   pertama kali menyala:

   ```powershell
   pg_dump "<url-lama>" --schema=public --no-owner --no-privileges -Fc -f oneflow.dump
   pg_restore --no-owner --no-privileges -d "<url-baru>" oneflow.dump
   ```

   Pesan `schema "public" already exists` saat restore bisa diabaikan. Versi
   `pg_dump` harus sama atau lebih baru dari server (PostgreSQL 17).

## Langkah 4 — buat Blueprint di Render

1. Buka <https://dashboard.render.com/blueprints>.
2. **New Blueprint Instance** → pilih repo ini. Render membaca `render.yaml` dan
   menampilkan satu web service (`oneflow`).
3. Isi nilai yang diminta: `DATABASE_URL` (connection string Supabase) dan
   `GEMINI_API_KEY`, lalu **Apply**.
4. Di service → **Environment → Secret Files**, tambahkan berkas `supabase-ca.crt`
   berisi sertifikat dari langkah 3. Tanpa berkas ini aplikasi gagal tersambung,
   karena `PGSSLMODE=verify-full`.
5. Pada database kosong, isi `ONEFLOW_ADMIN_USERNAME` dan `ONEFLOW_ADMIN_PASSWORD`
   untuk membuat Manajer pertama (lihat bagian mitra di bawah).

Build pertama sekitar 3–6 menit. Akun Render baru meminta kartu pembayaran
sebelum service pertama dibuat, juga untuk paket gratis.

Mode demo (`ONEFLOW_DEMO=1`) mengisi data contoh pada database kosong dan
mengembalikan password akun demo setiap deploy. Jangan dinyalakan pada database
yang berisi data mitra.

## Langkah 5 — periksa

Buka `https://oneflow.arbain.id/login/` (atau `https://<nama-service>.onrender.com/login/`).

Kalau berhasil: halaman login tampil rapi (berarti whitenoise dan bundle React
jalan), dan keempat akun bisa masuk.

## Dipakai mitra tanpa teknisi IT

Bagian ini untuk pemakaian sungguhan, bukan demo. Panduan untuk pengguna ada di
`docs/panduan-mitra.md`.

**Disiapkan satu kali oleh pengembang, lewat dashboard Render (tanpa shell):**

1. **Paket berbayar.** Di `render.yaml`, `plan: free` membuat layanan tidur
   setelah 15 menit. Ganti ke `starter`, atau ubah **Settings → Instance Type**
   di dashboard. Supabase gratis menjeda project yang sepi 7 hari dan tidak
   punya cadangan otomatis harian; cadangan otomatis ada di paket Pro.
2. **Mode demo mati:** `ONEFLOW_DEMO=0` (sudah di `render.yaml`).
3. **Manajer pertama:** isi `ONEFLOW_ADMIN_USERNAME`, `ONEFLOW_ADMIN_PASSWORD`
   (dan `ONEFLOW_ADMIN_NAME`) di Environment. Saat start, akun Manajer dibuat
   bila belum ada Manajer aktif. Setelah masuk, ganti password lewat menu
   **Ganti password**, lalu hapus kedua variabel itu. Cara yang sama dipakai
   bila semua Manajer kehilangan akses.
4. **Pembaruan otomatis:** biarkan Auto-Deploy menyala untuk branch `main`.
   Migrasi database berjalan sendiri saat start.
5. **Pemantau:** `/healthz/` menjawab 200 hanya bila aplikasi bisa membaca
   database. Daftarkan alamat itu di layanan pemantau uptime (misalnya
   UptimeRobot) dengan email mitra dan pengembang sebagai penerima, dan nyalakan
   notifikasi gagal deploy di Render.
6. **API AI:** isi `GEMINI_API_KEY`, pasang batas anggaran di Google AI Studio,
   lalu isi batas dan harga token di menu **Pemakaian AI**.

**Dikerjakan Manajer dari layar OneFlow:** tambah dan nonaktifkan pengguna, buat
ulang password, unduh cadangan data, atur batas AI.

**Memulihkan dari berkas cadangan** (jarang, oleh pengembang): buka berkas
`.json.gz`, lalu `python manage.py loaddata <berkas>.json` pada database kosong
yang sudah dimigrasi. Berkas tidak memuat password; isi `ONEFLOW_ADMIN_*`
untuk Manajer pertama, lalu buat ulang password pengguna lain dari menu Pengguna.
Pemulihan ini belum pernah dicoba terhadap PostgreSQL.

## Produksi: Biznet NEO App

Project `arbainoneflow`, service `oneflow`, dibangun dari branch `main` repo ini
dengan 0,5 vCPU dan 512 MB (1 replika).

Render memasang sertifikat Supabase sebagai secret file. NEO App memakai
salinan di repo: `deploy/supabase-ca.crt` (Supabase Root 2021
CA, berkas publik, berlaku sampai April 2031) ikut masuk ke image di
`/app/deploy/supabase-ca.crt`.

Web service dibangun dari `Dockerfile` yang sama, dengan container port `8000`
dan variabel berikut. Database tetap di Supabase; data tidak disalin.

| Variabel | Nilai |
|---|---|
| `PORT` | `8000` |
| `DATABASE_URL` | connection string Session pooler Supabase |
| `PGSSLMODE` | `verify-full` |
| `PGSSLROOTCERT` | `/app/deploy/supabase-ca.crt` |
| `ONEFLOW_SECRET_KEY` | sama dengan di Render, supaya pengguna tidak perlu login ulang |
| `ONEFLOW_ALLOWED_HOSTS` | `oneflow.arbain.id` dan alamat bawaan host, dipisah koma |
| `ONEFLOW_CSRF_TRUSTED_ORIGINS` | alamat yang sama, masing-masing diawali `https://` |
| `ONEFLOW_DEBUG` | `0` |
| `ONEFLOW_DEMO` | `0` |
| `ONEFLOW_COMPANY_ARCHIVE` | `1` |
| `GEMINI_API_KEY` | kunci Gemini |

Domain: di **Networking → Custom domains** tambahkan `oneflow.arbain.id`. NEO App
baru menerima domain setelah CNAME `oneflow` di Hostinger (DNS `arbain.id`)
menunjuk ke alamat bawaan service (`<kode>.app.neoapp.id`); pemeriksanya bisa
masih membaca nilai lama beberapa menit setelah DNS diganti. Sertifikat HTTPS
(Let's Encrypt) dibuat dan diperpanjang otomatis.

Health check dibiarkan bawaan (`/`). Jalur probe di **Settings → Kubernetes
probes** belum diisi `/healthz/`: belum diuji apakah permintaan probe lolos
`ONEFLOW_ALLOWED_HOSTS`, dan probe yang gagal membuat container di-restart.

Kembali ke Render: **Resume service** di dashboard Render, lalu kembalikan CNAME
`oneflow` ke alamat `onrender.com` service itu.

## Mengganti password

Tiap pengguna: menu **Ganti password**. Untuk orang lain: Manajer, menu
**Pengguna** → **Buat ulang password**.

## Catatan penting

- **Free tier tidur setelah 15 menit tanpa akses.** Permintaan pertama setelah
  tidur butuh sekitar 1 menit. Bilang ke penguji agar tidak menganggapnya error.
- **Supabase gratis dijeda bila sepi 7 hari.** Pemantau uptime ke `/healthz/`
  menjaganya tetap aktif. Unduh cadangan data berkala dari menu Pengguna.
- **Tidak ada pendaftaran publik.** Akun dibuat Manajer dari menu Pengguna.
- **`ONEFLOW_DEBUG=0`.** Halaman error tidak lagi menampilkan traceback. Untuk
  menelusuri masalah, pakai log Render, jangan menyalakan DEBUG di publik.
- **Domain.** `oneflow.arbain.id` adalah catatan CNAME di Hostinger (DNS
  `arbain.id`) yang menunjuk ke alamat `app.neoapp.id` milik service. Untuk
  domain lain: tambahkan di custom domain host, buat CNAME sesuai target yang
  ditampilkannya, lalu tambahkan domain itu ke
  `ONEFLOW_ALLOWED_HOSTS` dan `ONEFLOW_CSRF_TRUSTED_ORIGINS` (dipisah koma).
- **Pindah akun Render.** Buat service baru dengan `DATABASE_URL`,
  `ONEFLOW_SECRET_KEY`, dan `supabase-ca.crt` yang sama, uji di alamat
  `onrender.com`-nya, lalu ubah tujuan CNAME. Data tidak perlu disalin.
- **Perubahan frontend.** Push ke branch yang dipantau → Render bangun ulang.
  Bundle React tidak di-commit; selalu dibangun di dalam image.

## Kalau build gagal

| Gejala | Penyebab |
|---|---|
| `npm ci` gagal | `package-lock.json` tidak sinkron. Jalankan `npm install` lokal, commit lock-nya |
| `import gunicorn, psycopg, whitenoise` gagal | `requirements.lock` belum diperbarui (langkah 1) |
| `400 Bad Request` | `RENDER_EXTERNAL_HOSTNAME` tidak terlihat. Set manual `ONEFLOW_ALLOWED_HOSTS` |
| `403 CSRF` saat submit form | Set manual `ONEFLOW_CSRF_TRUSTED_ORIGINS` = `https://domain` |
| Deploy sukses, halaman 500 | Baca log. Biasanya koneksi database: cek `DATABASE_URL` memakai Session pooler Supabase, secret file `supabase-ca.crt` ada, dan project Supabase tidak sedang dijeda |
| Halaman tanpa CSS | `collectstatic` tidak jalan, atau `STATIC_ROOT` tidak terisi |

## Menjalankan suite test terhadap PostgreSQL

Test lokal memakai SQLite dan sebagian mengandaikan itu. Jangan arahkan
`manage.py test` ke database Supabase, dan jangan pakai database bisnis sebagai
database test — `settings.py` menolak konfigurasi SQLite yang bertabrakan.
