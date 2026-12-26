# Wedding+ Backend

Backend untuk **Wedding+**, aplikasi wedding organizer yang menghubungkan calon pengantin dengan mitra vendor.
Tanda **+** melambangkan nilai tambah, inovasi, dan integrasi layanan.

Satu backend ini melayani dua jenis client:

- **Aplikasi mobile (Flutter)** untuk calon pengantin dan vendor
- **Dashboard web** untuk admin

```
Mobile (Flutter ) ─┐
                  ├──► NestJS API (REST + Socket.IO) ──► PostgreSQL
Web Dashboard    ─┘            │
(admin)              
                               ├──► Firebase Cloud Messaging (push)
                               ├──► SMTP (email reset password)
                               ├──► Layanan ML/OCR FastAPI (opsional)
                               ├──► Gemini API (rekomendasi AI dan chatbot, opsional)
                               └──► Penyimpanan file lokal (folder uploads/)
```

> Wedding+ **tidak memproses pembayaran**. Semua nilai uang (kesepakatan, bukti transfer, tabungan) hanya pencatatan.

## Daftar Isi

1. [Teknologi](#teknologi)
2. [Fitur dan Status](#fitur-dan-status)
3. [Menjalankan Proyek](#menjalankan-proyek)
4. [Konfigurasi Environment](#konfigurasi-environment)
5. [Arsitektur](#arsitektur)
6. [Autentikasi](#autentikasi)
7. [Alur Booking](#alur-booking)
8. [Chat Realtime](#chat-realtime)
9. [Upload File](#upload-file)
10. [Daftar Endpoint](#daftar-endpoint)
11. [Format Respons](#format-respons)
12. [Database](#database)
13. [Testing](#testing)
14. [Menambah Module Baru](#menambah-module-baru)
15. [Belum Dikerjakan](#belum-dikerjakan)

## Teknologi

| Kebutuhan | Teknologi |
|---|---|
| Framework | NestJS 12 (ESM, TypeScript) |
| ORM dan database | TypeORM 1.x dan PostgreSQL 16 |
| Autentikasi | JWT (access + refresh token), Passport, bcrypt, Google Sign-In |
| Realtime | Socket.IO (`@nestjs/websockets`) |
| Push | Firebase Admin SDK (FCM) |
| Email | Nodemailer |
| Penjadwalan | `@nestjs/schedule` |
| Validasi | class-validator dan class-transformer |
| Upload file | Multer |
| Dokumentasi API | Swagger (`@nestjs/swagger`) |
| Test | Vitest |
| Lint | oxlint |

Dibutuhkan **Node.js 22 atau lebih baru**.

## Fitur dan Status

| Fitur | Status |
|---|---|
| Registrasi, login (email atau nama lengkap), refresh token, logout, lupa dan reset password, login Google | Selesai |
| Profil (nama panggilan, gender, tanggal lahir, kota, foto, ganti password) | Selesai |
| Vendor: pendaftaran, layanan, paket, rekening, verifikasi admin | Selesai |
| Rencana pernikahan, kebutuhan, anggaran, timeline | Selesai |
| Tugas persiapan (12 tugas bawaan per rencana) | Selesai |
| Beranda dan kalender (ringkasan, jumlah acara dan tugas per hari) | Selesai |
| Jadwal | Selesai |
| Tabungan bersama (satu per rencana, riwayat pencatatan) | Selesai |
| Rekomendasi paket dan per-item (filter SQL, dengan `sort`) | Selesai |
| Pencocokan paket/item dengan rencana (skor berbasis konten: anggaran, jumlah tamu, venue, tema) | Selesai (`GET /plans/:id/matches`) |
| Rekomendasi AI dari preferensi bebas (Gemini) | Selesai (`POST /recommendations/ai`, butuh `GEMINI_API_KEY`) |
| Booking: form, nomor booking, validasi tanggal, ganti tanggal, pembayaran, konfirmasi vendor | Selesai |
| Batal otomatis booking yang melewati batas pembayaran | Selesai (cron tiap jam) |
| Chat user dan vendor: REST, lampiran gambar, realtime, status online | Selesai |
| Notifikasi (daftar, tanda baca, jumlah belum dibaca) dan push FCM | Selesai (push butuh Firebase) |
| Ulasan dan rating vendor | Selesai |
| Dokumen: checklist berkas, scan, bukti transfer, validasi vendor, ringkasan layar Dokumen | Selesai |
| OCR bukti transfer | Selesai bila `ML_SERVICE_URL` diisi (layanan FastAPI terpisah). Tanpa itu, bukti tetap bisa diunggah dan divalidasi manual |
| OCR scan berkas pernikahan | Belum |
| Dashboard vendor: ringkasan, permintaan booking, aktivitas, ketersediaan jadwal | Selesai |
| Dashboard admin (verifikasi vendor, penanda WO, kelola user, statistik dan tren, kesepakatan, ulasan, audit log) | Selesai |
| Chatbot | Selesai, balasan masih teks polos. Butuh API key provider |

## Menjalankan Proyek

```bash
# 1. Pasang dependency
npm install

# 2. Siapkan environment (lihat bagian Konfigurasi Environment)
cp .env.example .env      # PowerShell: Copy-Item .env.example .env, lalu isi nilainya

# 3. Jalankan PostgreSQL
docker compose up -d

# 4. Buat tabel lewat migration
npm run migration:run

# 5. Data awal: kategori layanan dan akun admin pertama
npm run seed

# 6. Jalankan server
npm run start:dev
```

> Di Windows PowerShell, jika `npm` diblokir (Execution Policy), pakai `npm.cmd` atau jalankan
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Tabel dibuat oleh **migration**, bukan otomatis saat server jalan (lihat bagian [Database](#database)).

Setelah berjalan:

| Alamat | Isi |
|---|---|
| `http://localhost:3000/api/v1` | API (cek hidup: `GET /api/v1`) |
| `http://localhost:3000/docs` | Dokumentasi Swagger. Klik **Authorize** lalu isi access token |
| `http://localhost:3000/uploads/...` | File publik (foto profil, foto paket, lampiran chat) |
| `ws://localhost:3000/chat` | Socket.IO untuk chat realtime |

Perintah lain: `npm run build`, `npm test`, `npm run lint`, `npm run start:prod`.

Docker Compose membuat PostgreSQL dengan nama container `weddingbe`, database `wedding`, dan port host **5436**. Nilai `DB_PORT` di `.env` harus sama dengan port host itu, dan `DB_DATABASE` diisi `wedding` (nama database, bukan nama container).

Dari emulator Android, `localhost` harus diganti `10.0.2.2`. Dari HP asli, pakai IP laptop pada jaringan Wi-Fi yang sama.

## Konfigurasi Environment

Salin `.env.example` menjadi `.env`. **Jangan commit `.env` dan jangan membagikannya.** Nilai di `.env.example` hanya contoh, ganti kedua `JWT_*_SECRET` dengan string acak milik sendiri.

**Wajib** (server menolak start jika kosong atau tidak valid):

| Variabel | Keterangan | Contoh |
|---|---|---|
| `DB_HOST`, `DB_PORT` | Alamat database | `localhost`, `5436` |
| `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | Kredensial database | sesuai `docker-compose.yml` (database `wedding`) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Minimal 32 karakter dan **harus berbeda** | - |

**Opsional:**

| Variabel | Keterangan | Default |
|---|---|---|
| `PORT` | Port server | `3000` |
| `NODE_ENV` | `development` atau `production` | `development` |
| `JWT_ACCESS_EXPIRES`, `JWT_REFRESH_EXPIRES` | Umur token (alias `..._EXPIRES_IN`) | `15m`, `7d` |
| `CORS_ORIGINS` | Daftar origin dashboard dipisah koma (wajib di production) | - |
| `GOOGLE_CLIENT_ID` | Mengaktifkan login Google. Kosong = endpoint membalas 503 | - |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Akun admin untuk `npm run seed` | email `admin@weddingplus.local`, password wajib diisi |
| `CHATBOT_PROVIDER` | `gemini` atau `anthropic` | otomatis dari key yang terisi |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Provider chatbot `gemini` **dan** `POST /recommendations/ai` | model `gemini-2.5-flash` |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Jika provider `anthropic` | model `claude-sonnet-5-5` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Pengiriman email reset password. Kosong = token reset ditulis ke log (development) | port `587` |
| `APP_RESET_URL` | Tautan di email reset, mis. deep link aplikasi | `weddingplus://reset-password` |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path file service account Firebase. Kosong = push dinonaktifkan | - |
| `ML_SERVICE_URL` | Alamat layanan FastAPI untuk OCR bukti transfer. Kosong = OCR dilewati | - |
| `ML_SERVICE_TIMEOUT_MS` | Batas waktu panggilan layanan ML (ms) | `120000` (disarankan `30000`) |
| `ML_API_URL`, `ML_MATCH_URL` | Alamat layanan ML untuk pencocokan/rekomendasi. Kosong = memakai skor di backend | - |

Server tetap bisa start tanpa Google, SMTP, Firebase, layanan ML, dan API key chatbot. Fitur terkait dinonaktifkan atau membalas 503.

Untuk login Google dari aplikasi Android, isi `GOOGLE_CLIENT_ID` dengan OAuth Client ID bertipe **Web application**. Nilai ini harus sama dengan `GOOGLE_SERVER_CLIENT_ID` yang diberikan saat menjalankan Flutter karena backend memverifikasi audience ID Token. Buat juga OAuth Client ID bertipe Android di Google Cloud Console dengan package `com.example.smart_wedding_planning_system` dan SHA-1 signing certificate aplikasi.

## Arsitektur

### Struktur folder

Satu fitur sama dengan satu module.

```
src/
├── common/             enum, guard (JWT + role), decorator, util, DTO bersama, entity dasar
├── config/             validasi env dan data-source
├── database/           daftar semua entity dan seed
├── migrations/         migration TypeORM (Baseline dan perubahan berikutnya)
├── interceptors/       pembungkus respons sukses
├── middleware/         log request
├── mail/               pengiriman email
├── auth/               login, register, refresh token, lupa password, Google
├── users/              profil, foto, ganti password, device token (FCM)
├── vendors/            pendaftaran mitra, profil toko, rekening, layanan, paket, kategori
├── vendor-dashboard/   beranda vendor, daftar booking vendor, ketersediaan jadwal
├── admin/              verifikasi vendor, kelola user, statistik, kesepakatan, ulasan, audit log
├── plans/              rencana, anggota, kebutuhan, anggaran, timeline, pencocokan paket
├── tasks/              tugas persiapan
├── dashboard/          ringkasan beranda dan kalender
├── scheduler/          jadwal
├── savings/            tabungan bersama
├── recommendations/    rekomendasi paket dan item layanan, rekomendasi AI
├── chat/               percakapan, pesan, gateway Socket.IO
├── deals/              kesepakatan (booking) dan cron pembatalan otomatis
├── bookings/           status, stepper, dan pembayaran booking untuk user
├── reviews/            rating dan ulasan vendor
├── documents/          checklist berkas, scan, bukti transfer
├── notifications/      daftar notifikasi dan push FCM
└── chatbot/            asisten AI
```

Isi tiap module:

```
vendors/
├── vendors.module.ts       controller, provider, dan import
├── *.controller.ts         menerima request, memanggil service
├── *.service.ts            logika bisnis
├── dto/                    bentuk dan validasi data masuk
└── entities/               tabel database
```

### Pemisahan tanggung jawab

| Lapisan | Tugas | Tidak boleh |
|---|---|---|
| **Guard** | Memeriksa token dan role | Berisi logika bisnis |
| **Pipe / DTO** | Memvalidasi dan mengubah data masuk | Mengakses database |
| **Controller** | Menerima request, memanggil service | Berisi logika bisnis |
| **Service** | Logika bisnis, aturan, transaksi | Mengurus HTTP |
| **Repository (TypeORM)** | Akses database | Berisi aturan bisnis |

Semua dependensi masuk lewat constructor (Dependency Injection).

### Aman secara default

`JwtAuthGuard` dan `RolesGuard` terpasang **global**, jadi endpoint baru otomatis wajib login.

```ts
@Public()                // buka tanpa token
@Roles(Role.ADMIN)       // batasi untuk role tertentu
@CurrentUser() user      // ambil user yang sedang login
```

Data milik orang lain dijawab **404**, bukan 403, supaya keberadaannya tidak bocor.
`ValidationPipe` global menolak field yang tidak dikenal (`forbidNonWhitelisted`).

### Kolom waktu

Entity mewarisi `AppBaseEntity` (`created_at`, `updated_at`) atau `AppSoftDeleteEntity` (ditambah `deleted_at`). Soft delete dipakai pada users, vendors, service_items, packages, dan wedding_plans.

## Autentikasi

| Langkah | Endpoint | Hasil |
|---|---|---|
| Daftar | `POST /auth/register` | Akun role `user` dan sepasang token |
| Login | `POST /auth/login` | Sepasang token |
| Perpanjang | `POST /auth/refresh` | Sepasang token baru |
| Keluar | `POST /auth/logout` | Refresh token dicabut |
| Lupa password | `POST /auth/forgot-password` | Selalu membalas sama (tidak membocorkan email terdaftar) |
| Reset password | `POST /auth/reset-password` | Password diganti, sesi lama dicabut |
| Login Google | `POST /auth/google` | Sepasang token |

- Register wajib mengirim `confirmPassword` dan `acceptTerms: true`. Password 8 sampai 16 karakter dan memuat huruf dan angka.
- **Login** menerima `identifier` (email atau nama lengkap) dan `password`. Field `email` lama tetap diterima.
  - Jika input mengandung `@`, dicocokkan sebagai email.
  - Selain itu dicocokkan sebagai nama lengkap persis (tanpa membedakan huruf besar kecil), dan hanya berhasil jika **tepat satu akun aktif** yang cocok. Jika nama dipakai lebih dari satu akun, login ditolak (401) dan pengguna diminta memakai email.
- **Access token** berumur pendek (default 15 menit), dikirim di header `Authorization: Bearer <token>`.
- **Refresh token** berumur 7 hari dan dirotasi. Disimpan di database sebagai SHA-256, bukan token mentah.
- **Satu sesi per akun.** Login di perangkat kedua membuat refresh token perangkat pertama tidak berlaku.
- Token reset password berlaku 30 menit dan disimpan sebagai hash. Tanpa SMTP, token ditulis ke log server saat development.
- Register publik **selalu** menghasilkan role `user`. Vendor mendaftar lewat `/vendors/register`, admin dibuat lewat seed.

### Vendor

Mitra mendaftar lewat `POST /vendors/register` dengan status `pending`. Admin memverifikasi menjadi `active` atau `rejected`. Vendor yang belum `active` tidak bisa mengelola layanan dan paket (403). Admin juga dapat menandai vendor sebagai WO (`is_wo`) lewat `PATCH /admin/vendors/:id/wo`.

### Login dengan Google

`POST /auth/google` dengan body `{ "idToken": "..." }`. Server memverifikasi token ke Google lalu menerbitkan token yang sama dengan login biasa.

| Kondisi | Hasil |
|---|---|
| Akun Google sudah terhubung | Langsung login |
| Email belum terdaftar | Dibuat akun baru, role `user`, tanpa password |
| Email sudah terdaftar lewat password | Ditolak (409), tidak digabung otomatis |
| Akun nonaktif | 403 |

## Alur Booking

Booking adalah `Deal` dengan data form lengkap. Status dihitung dari `Deal` dan bukti transfer terakhir, lalu dikirim sebagai `state` dan `steps` (empat langkah stepper).

| Langkah | Pelaku | Endpoint |
|---|---|---|
| Cek tanggal vendor | user | `GET /bookings/availability?vendorId=&date=` |
| Kirim form booking | user | `POST /deals` (data pasangan, alamat, jumlah tamu, catatan) |
| Setujui atau tolak tanggal | vendor | `PATCH /deals/:id/respond` (alasan wajib jika menolak) |
| Ganti tanggal setelah ditolak | user | `PATCH /deals/:id/reschedule` |
| Lihat status dan pembayaran | user | `GET /bookings/:id`, `GET /bookings` |
| Kirim bukti pembayaran | user | `POST /bookings/:id/payment-proof` |
| Validasi bukti | vendor | `PATCH /documents/vendor/receipts/:id/validate` |

`state` yang mungkin: `menunggu_validasi_tanggal`, `tanggal_disetujui`, `tanggal_ditolak`, `menunggu_verifikasi_pembayaran`, `bukti_ditolak`, `terkonfirmasi`, `dibatalkan`.

Aturan penting:

- Nomor booking dibuat otomatis (`WDP-0001`, dst.) dari sequence Postgres yang dibuat saat server start.
- Jumlah tamu divalidasi terhadap kapasitas paket.
- Satu vendor tidak bisa menerima dua booking di tanggal yang sama, dan tidak bisa menerima booking di tanggal yang ia blokir sendiri.
- Setelah vendor menyetujui, pengguna punya **3 hari** untuk mengunggah bukti. Booking yang melewati batas tanpa bukti dibatalkan otomatis oleh cron tiap jam.
- Rekening vendor (`bankName`, `bankAccountNumber`, `bankAccountHolder`) hanya ditampilkan setelah tanggal disetujui.
- Bukti transfer dianalisis OCR (jika `ML_SERVICE_URL` diisi). Hasilnya disimpan di `receipts.ocr_result` sebagai bantuan untuk vendor, keputusan tetap di tangan vendor.
- Saat bukti dikonfirmasi, backend menyisipkan pesan SYSTEM ke chat booking.
- Ulasan hanya bisa diberikan setelah booking berstatus `CONFIRMED`.

## Chat Realtime

Socket.IO di namespace `/chat`. Token dikirim saat koneksi:

```js
io('http://<host>:3000/chat', { auth: { token: '<accessToken>' } });
```

| Event masuk | Isi |
|---|---|
| `conversation:join` | ID percakapan. Balasan `{ ok, data: { online: [userId] } }` |
| `conversation:leave` | ID percakapan |
| `message:send` | `{ conversationId, type, content, attachmentUrl }` |
| `message:read` | ID percakapan |
| `typing` | ID percakapan |

| Event keluar | Isi |
|---|---|
| `message:new` | Pesan baru (juga untuk pesan yang dikirim lewat REST) |
| `message:read` | `{ conversationId, readerId }` |
| `presence:update` | `{ userId, online }` |
| `typing` | `{ conversationId, userId }` |

Status online berarti user punya minimal satu socket di ruang percakapan itu. Presence memakai memori server, jadi berlaku untuk satu instance. Untuk beberapa instance, pasang Redis adapter.

Gambar lampiran: unggah dulu ke `POST /chat/attachments`, lalu kirim pesan `type: image` dengan `attachmentUrl` dari respons.

## Upload File

Semua upload memakai `multipart/form-data`, gambar jpg, png, atau webp, maksimal 5 MB.

| Endpoint | Field | Folder | Akses |
|---|---|---|---|
| `POST /users/me/avatar` | `file` | `uploads/public/avatars` | Publik lewat `/uploads/...` |
| `POST /vendors/me/packages/:id/image` | `file` | `uploads/public/...` | Publik lewat `/uploads/...` |
| `POST /chat/attachments` | `file` | `uploads/public/chat` | Publik lewat `/uploads/...` |
| `POST /documents/scans` | `file` | `uploads/private/wedding-documents` | Hanya lewat endpoint ber-token |
| `POST /documents/receipts` | `file` | `uploads/private/receipts` | Hanya lewat endpoint ber-token |
| `POST /bookings/:id/payment-proof` | `file` | `uploads/private/receipts` | Hanya lewat endpoint ber-token |

File privat dibuka lewat `GET /documents/scans/:id/file`, `GET /documents/receipts/:id/file` (user), `GET /documents/vendor/receipts/:id/file` (vendor), dan `GET /admin/receipts/:id/file` (admin). Folder `uploads/` tidak ikut git.

## Daftar Endpoint

Prefix `/api/v1`. Semua endpoint wajib `Authorization: Bearer <accessToken>` kecuali bertanda **public**. Daftar lengkap beserta contoh body ada di Swagger (`/docs`).

| Kelompok | Endpoint | Akses |
|---|---|---|
| Health | `GET /` | public |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/google`, `/auth/forgot-password`, `/auth/reset-password` | public |
| | `POST /auth/logout` | semua |
| Users | `GET`, `PATCH /users/me` | semua |
| | `PATCH /users/me/password`, `POST /users/me/avatar` | semua |
| | `POST /users/me/device-tokens`, `DELETE /users/me/device-tokens/:fcmToken` | semua |
| Vendor | `POST /vendors/register` | public |
| | `GET`, `PATCH /vendors/me` | vendor |
| Layanan | `GET`, `POST /vendors/me/service-items`; `PATCH`, `DELETE .../:id` | vendor aktif |
| Paket | `GET`, `POST /vendors/me/packages`; `GET`, `PATCH`, `DELETE .../:id`; `POST`, `DELETE .../:id/image` | vendor aktif |
| Kategori | `GET /service-categories` | semua |
| | `POST`, `PATCH`, `DELETE /service-categories` | admin |
| Dashboard vendor | `GET /vendors/me/dashboard`, `GET /vendors/me/bookings` | vendor |
| | `GET /vendors/me/availability`, `POST /vendors/me/availability/blocked`, `DELETE .../blocked/:date` | vendor |
| Admin | `GET /admin/vendors`, `GET /admin/vendors/:id`, `GET /admin/vendors/:id/catalog`, `PATCH /admin/vendors/:id/verify`, `PATCH /admin/vendors/:id/wo` | admin |
| | `GET /admin/users`, `PATCH /admin/users/:id/active`, `GET /admin/stats`, `GET /admin/stats/trends` | admin |
| | `GET /admin/deals`, `GET /admin/deals/:id`, `GET /admin/deals/:id/messages`, `GET /admin/receipts/:id/file` | admin |
| | `GET /admin/reviews`, `DELETE /admin/reviews/:id`, `GET /admin/audit-logs` | admin |
| Rencana | `POST`, `GET /plans`; `GET`, `PATCH`, `DELETE /plans/:id` | user |
| | `POST /plans/:id/members`, `GET /plans/:id/budget`, `GET /plans/:id/timeline` | user |
| | `GET`, `POST /plans/:id/needs`; `PATCH`, `DELETE /plans/:id/needs/:needId` | user |
| Tugas | `POST`, `GET /tasks`; `PATCH`, `DELETE /tasks/:id` | user |
| Beranda | `GET /dashboard/summary`, `/dashboard/calendar`, `/dashboard/calendar/day` | user |
| Jadwal | `POST /schedules`; `PATCH`, `DELETE /schedules/:id` | user |
| | `GET /schedules` | user, vendor |
| Tabungan | `GET /savings?planId=`, `POST /savings/contributions`, `DELETE /savings/contributions/:id` | user |
| Rekomendasi | `GET /recommendations` (`mode=package` atau `item`, `sort=price_asc\|price_desc\|rating`) | user |
| | `GET /recommendations/packages/:id` (detail paket) | user |
| | `POST /recommendations/ai` (rekomendasi AI dari catatan preferensi) | user |
| | `GET /plans/:id/matches` (`limit`, `type=package\|item`, `categoryId`, `minScore`, `ignoreBudget=true`) | user |
| | `GET /plans/:id/insight` | user |
| Chat | `POST /chat/conversations` | user |
| | `GET /chat/conversations`, `GET .../:id`, `GET .../:id/messages`, `PATCH .../:id/read` | user, vendor |
| | `POST /chat/messages`, `POST /chat/attachments` | user, vendor |
| Kesepakatan | `POST /deals`, `PATCH /deals/:id/cancel`, `PATCH /deals/:id/reschedule` | user |
| | `GET /deals`, `GET /deals/:id` | user, vendor |
| | `PATCH /deals/:id/respond` | vendor |
| Booking | `GET /bookings`, `GET /bookings/availability`, `GET /bookings/:id`, `POST /bookings/:id/payment-proof` | user |
| Ulasan | `POST /reviews`, `DELETE /reviews/:id` | user |
| | `GET /reviews?vendorId=` | semua |
| Dokumen | `GET /documents/overview?planId=` | user |
| | `POST`, `GET /documents/tasks`; `PATCH`, `DELETE /documents/tasks/:id` | user |
| | `POST /documents/scans`, `GET /documents/scans/:id/file` | user |
| | `POST`, `GET /documents/receipts`, `GET .../:id/file`, `PATCH .../:id/confirm` | user |
| | `GET /documents/vendor/receipts`, `GET .../:id/file`, `PATCH .../:id/validate` | vendor |
| Notifikasi | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` | semua |
| Chatbot | `POST /chatbot/messages`, `GET /chatbot/sessions`, `GET .../:id/messages`, `DELETE .../:id` | user |

## Format Respons

**Sukses** dibungkus interceptor. Isi sebenarnya ada di `data`:

```json
{ "success": true, "message": "Data berhasil diambil", "statusCode": 200, "data": { } }
```

Pesan bisa diganti per endpoint dengan `@ResponseMessage('...')`.

**Daftar** memakai paginasi lewat query `?page=1&limit=10` (limit maksimal 100):

```json
{
  "success": true,
  "message": "Data berhasil diambil",
  "statusCode": 200,
  "data": {
    "data": [ ],
    "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
  }
}
```

**Error** tidak dibungkus:

```json
{ "message": "Email atau password salah", "error": "Unauthorized", "statusCode": 401 }
```

Untuk error validasi, `message` berupa daftar pesan. Endpoint yang membalas 204 tidak punya isi.

| Kode | Arti |
|---|---|
| 400 | Data tidak valid |
| 401 | Token tidak ada, salah, atau kedaluwarsa |
| 403 | Role tidak sesuai, akun nonaktif, atau vendor belum diverifikasi |
| 404 | Data tidak ditemukan (juga dipakai jika data milik orang lain) |
| 409 | Konflik, misalnya email sudah terdaftar atau tanggal vendor sudah terisi |
| 503 | Fitur belum dikonfigurasi (Google login, chatbot) |

## Database

Skema dikelola lewat **migration TypeORM**. `synchronize` **dimatikan** di `app.module.ts` dan jangan dinyalakan, karena bisa menghapus kolom atau data.

Folder `src/migrations/` berisi `...-Baseline.ts`, yaitu skema lengkap saat ini.

| Situasi | Yang dilakukan |
|---|---|
| Database baru (kosong) | `npm run migration:run`, lalu `npm run seed` |
| Database lama milik developer | `npm run migration:run` sekali. Baseline mendeteksi tabel yang sudah ada dan hanya menambahkan kolom/tabel yang kurang |
| Menambah atau mengubah kolom di entity | `npm run migration:generate -- src/migrations/NamaPerubahan`, periksa file hasilnya, `npm run migration:run`, lalu commit file migration |
| Membatalkan migration terakhir | `npm run migration:revert` (**kecuali Baseline**, yang sengaja menolak di-revert) |

Catatan:

- Setiap perintah `migration:*` menjalankan `npm run build` dulu. Koneksi memakai `DB_*` dari `.env`, sama seperti aplikasi.
- Variabel `DB_*` yang sudah di-set di terminal mengalahkan `.env`. Cek dengan `echo $env:DB_DATABASE` (PowerShell) jika `migration:generate` menghasilkan perubahan yang aneh.
- Jangan membuat file migration manual dengan nama/timestamp sendiri tanpa `migration:generate`, supaya urutan tidak bentrok antaranggota tim.
- Setelah `git pull` yang membawa migration baru, jalankan `npm run migration:run`.
- Backup database sebelum menjalankan migration di production.

Semua entity wajib didaftarkan di `src/database/entities.ts`.

Keputusan desain:

- `deals.amount` adalah **snapshot** nilai kesepakatan, bukan dihitung ulang dari harga paket.
- Ringkasan budget **tidak disimpan**, dihitung dari kesepakatan berstatus `accepted` dan `confirmed`.
- `deals.status` (pending, accepted, confirmed, rejected, cancelled) dan `plan_needs.status` (belum_dipilih, negosiasi, disepakati, bukti_terunggah) adalah dua hal berbeda.
- Nilai uang memakai `DECIMAL` dan dikonversi ke `number` lewat `decimalTransformer`.
- Rata-rata rating dan jumlah ulasan disimpan di tabel `vendors` dan dihitung ulang setiap ulasan dibuat atau dihapus.
- Rencana baru otomatis dibuat bersama 12 tugas persiapan dan 3 berkas administrasi bawaan.
- Tabungan: satu buku catatan per rencana. Total menjumlahkan semua catatan milik rencana itu.
- Sequence `booking_code_seq` dibuat otomatis saat server start.

## Testing

```bash
npm test          # unit test (Vitest)
npm run test:e2e  # e2e, butuh database yang berjalan
npm run lint      # oxlint
```

- Spec bawaan generator memakai `.useMocker(() => ({}))` agar dependensi otomatis di-mock.
- Spec yang menguji logika (mis. `auth.service.spec.ts`) menyediakan mock sendiri.
- Tes alur sungguhan terhadap server hidup belum tersedia sebagai skrip. Gunakan database pengembangan, Swagger, atau Postman.

## Menambah Module Baru

1. Buat folder `src/<nama>/` berisi `entities/`, `dto/`, `<nama>.service.ts`, `<nama>.controller.ts`, `<nama>.module.ts`.
2. Daftarkan entity di `src/database/entities.ts` dan di module lewat `TypeOrmModule.forFeature([...])`.
3. Import module di `app.module.ts`.
4. Buat migration untuk tabel barunya: `npm run migration:generate -- src/migrations/Nama`, lalu `npm run migration:run`.
5. Pasang `@Roles(...)` pada controller. Endpoint otomatis wajib login.
6. Buat DTO dengan class-validator dan pesan validasi berbahasa Indonesia.
7. Jika memanggil module lain, import module tersebut dan pakai service yang di-`exports`.
8. Tambahkan unit test untuk logika bisnis.

## Belum Dikerjakan

| Pekerjaan | Catatan |
|---|---|
| Layanan ML/OCR (PCD) | Kode layanan FastAPI belum ada di repo ini. Perlu didokumentasikan atau dimasukkan ke repo |
| Satu jalur rekomendasi | `GET /plans/:id/matches` dan `POST /recommendations/ai` masih berdampingan |
| Balasan chatbot terstruktur | Kartu tugas dan chip saran belum didukung |
| Pembatalan otomatis lintas banyak instance | Cron berjalan di setiap instance. Perlu penguncian jika di-scale |
| Mekanisme undangan pasangan | Endpoint `POST /plans/:id/members` ada, alur undangannya belum diuji |
| Tes e2e terhadap server hidup | Belum ada skrip |
| Unit test layanan AI/OCR | `ai-recommendation.service`, `receipt-analysis.service`, `ocr-summary` belum punya spec |