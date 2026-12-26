# Agentic AI Backend Blueprint

## Learning Hub --- Commercial LMS 2026

**Dokumen:** Kerangka berpikir dan instruksi kerja Agentic AI untuk
menyusun backend\
**Target deployment:** Vercel\
**Backend stack:** Next.js App Router, TypeScript, Supabase PostgreSQL,
Supabase Auth\
**Model arsitektur:** Lean Modular Monolith / Serverless\
**Produk:** Commercial LMS dengan akses Free dan Premium, berorientasi
simulasi asesmen

------------------------------------------------------------------------

# 1. Tujuan Dokumen

Dokumen ini menjadi *source of truth* bagi Agentic AI coding agent
ketika merancang, membangun, menguji, dan meninjau backend Learning Hub.

Agentic AI tidak boleh langsung menghasilkan seluruh kode tanpa memahami
domain, keamanan, alur bisnis, dan batasan teknis. Agent harus bekerja
bertahap, memvalidasi setiap hasil, serta menjaga agar implementasi
tetap ringan dan mudah dipelihara.

Tujuan backend:

1.  Menyediakan bank soal lintas kategori.
2.  Mengelola paket try out dan hak akses Free/Premium.
3.  Menyediakan engine ujian assessment dengan timer server-authoritative.
4.  Menyimpan jawaban peserta secara aman.
5.  Menghitung skor di sisi server/database.
6.  Menyediakan hasil, pembahasan, dan riwayat ujian.
7.  Mendukung pembayaran premium melalui payment gateway.
8.  Menyediakan administrasi soal, paket, peserta, dan audit.
9.  Dapat di-deploy pada Vercel tanpa dedicated server.
10. Memiliki fondasi yang dapat ditingkatkan untuk pertumbuhan pengguna.

# 2. Peran dan Prinsip Kerja Agentic AI

Agent bertindak sebagai kombinasi:

-   Backend Architect
-   Database Engineer
-   Application Security Engineer
-   Supabase Engineer
-   QA / Test Engineer
-   DevOps Engineer

## 2.1 Prinsip wajib

Agent harus mengikuti prinsip berikut:

-   **Security first:** keamanan akses dan integritas hasil ujian lebih
    penting daripada kecepatan implementasi.
-   **Lean by default:** pilih solusi paling sederhana yang memenuhi
    kebutuhan.
-   **Modular monolith:** satu aplikasi Next.js dengan pemisahan domain
    yang jelas.
-   **Server-authoritative:** waktu ujian, status sesi, entitlement, dan
    skor ditentukan server.
-   **Database integrity:** gunakan foreign key, unique constraint,
    check constraint, transaction, dan index secara tepat.
-   **Least privilege:** setiap role dan komponen hanya memperoleh hak
    minimum.
-   **No trust in client:** jangan mempercayai role, skor, harga, status
    pembayaran, atau waktu dari browser.
-   **Incremental delivery:** implementasikan dan uji per fase.
    Buat konfigurasi yang dapat diubah.
-   **No premature complexity:** jangan menambahkan Redis,
    microservices, queue, atau dedicated server tanpa bukti kebutuhan.

## 2.2 Aturan perilaku agent

Sebelum menulis kode, agent harus:

1.  Membaca dokumen ini secara menyeluruh.
2.  Memeriksa struktur repository dan teknologi yang sudah ada.
3.  Mengidentifikasi file yang akan dibuat atau diubah.
4.  Menjelaskan asumsi yang belum dikonfirmasi.
5.  Menyusun rencana perubahan kecil dan terukur.
6.  Tidak menghapus atau mengganti implementasi yang ada tanpa alasan
    dan persetujuan yang sesuai.
7.  Menjalankan lint, typecheck, test, dan build yang tersedia setelah
    perubahan.
8.  Melaporkan file yang berubah, hasil pemeriksaan, risiko tersisa, dan
    langkah berikutnya.

Agent tidak boleh mengklaim deployment, migration, payment, atau test
berhasil jika belum benar-benar dijalankan dan diverifikasi.

# 3. Konteks Produk dan Model Bisnis

## 3.1 Target produk

Learning Hub adalah LMS komersial yang pengalaman utamanya menyerupai
simulasi asesmen. Produk memiliki dua jenis akses:

### Free

-   Akses ke materi atau latihan terpilih.
-   Paket try out gratis yang ditentukan admin.
-   Ringkasan hasil sesuai kebijakan produk.

### Premium

-   Akses ke paket try out premium yang dibeli atau diberikan.
-   Pembahasan lengkap setelah ujian jika diizinkan paket.
-   Riwayat dan analisis hasil.
-   Fitur tambahan sesuai paket berlangganan atau pembelian.

Jangan mengasumsikan bahwa semua pengguna dengan subscription aktif
otomatis dapat mengakses seluruh paket. Hak akses harus mengikuti
entitlement yang diberikan berdasarkan transaksi atau kebijakan produk.

## 3.2 Domain utama

1.  Identity & Access
2.  User Profile
3.  Question Bank
4.  Exam Package
5.  Exam Attempt
6.  Answer Management
7.  Scoring
8.  Result & Review
9.  Subscription & Entitlement
10. Payment
11. Admin Management
12. Audit & Observability

# 4. Arsitektur Target

Gunakan arsitektur berikut:

``` text
Browser / Student / Admin
          |
          v
Next.js App Router (Vercel)
          |
          +-- Route Handlers
          +-- Server Components
          +-- Domain Services
          +-- Validation
          +-- Authorization
          |
          v
Supabase
  +-- PostgreSQL
  +-- Auth
  +-- Storage
  +-- Row Level Security
```

## 4.1 Pembagian tanggung jawab

  Komponen           Tanggung jawab
  ------------------ -----------------------------------------
  Next.js            UI, API, server-side business logic
  Route Handlers     HTTP boundary, validasi input, response
  Domain services    Aturan bisnis per domain
  Supabase Auth      Identitas dan autentikasi
  PostgreSQL         Data, constraint, transaksi, RPC
  RLS                Isolasi akses data
  Supabase Storage   Gambar soal dan file materi
  Vercel             Hosting dan serverless execution
  Payment gateway    Pemrosesan pembayaran eksternal

## 4.2 Keputusan arsitektur

-   Gunakan modular monolith.
-   Hindari microservices pada MVP.
-   Hindari Redis pada tahap awal.
-   Hindari WebSocket/realtime jika polling atau request biasa sudah
    cukup.
-   Hindari background worker sampai ada proses asynchronous yang
    benar-benar membutuhkan.
-   Gunakan database transaction untuk operasi yang harus konsisten.
-   Tempatkan Vercel Function sedekat mungkin dengan region Supabase.
-   Jangan mengandalkan middleware/proxy sebagai satu-satunya lapisan
    keamanan.

# 5. Struktur Folder yang Diharapkan

Agent boleh menyesuaikan struktur dengan repository aktual, tetapi
pemisahan tanggung jawab harus tetap terjaga.

``` text
src/
├── app/
│   ├── (auth)/
│   ├── (student)/
│   ├── (admin)/
│   └── api/
│       ├── exams/
│       ├── results/
│       ├── payments/
│       └── admin/
│
├── modules/
│   ├── auth/
│   ├── profiles/
│   ├── questions/
│   ├── packages/
│   ├── exams/
│   ├── scoring/
│   ├── results/
│   ├── entitlements/
│   ├── payments/
│   └── analytics/
│
├── lib/
│   ├── supabase/
│   ├── security/
│   ├── validation/
│   ├── errors/
│   └── utils/
│
└── types/

supabase/
├── migrations/
├── seed.sql
└── config.toml

docs/
├── AGENT_BACKEND_BLUEPRINT.md
├── DATA_MODEL.md
├── API_CONTRACT.md
├── SECURITY_REVIEW.md
└── IMPLEMENTATION_LOG.md

tests/
├── unit/
├── integration/
└── security/
```

## 5.1 Aturan struktur kode

-   `app/api` hanya menangani HTTP, autentikasi awal, validasi request,
    pemanggilan service, dan response.
-   `modules` berisi business logic.
-   `lib/supabase` berisi client Supabase browser/server/admin yang
    dipisahkan dengan jelas.
-   `lib/security` berisi authorization, role checks, dan proteksi umum.
-   `supabase/migrations` menjadi sumber perubahan database.
-   Jangan membuat abstraction layer atau repository untuk setiap query
    sederhana tanpa kebutuhan nyata.
-   Jangan mencampur business logic ke React component.

# 6. Model Database

Gunakan PostgreSQL dengan foreign key, unique constraints, check
constraints, dan index berdasarkan pola query.

## 6.1 Tabel inti

  Domain     Tabel                      Fungsi
  ---------- -------------------------- ----------------------------------
  User       `profiles`                 Profil peserta
  Access     `user_roles`               Role peserta/admin
  Content    `subjects`                 GENERAL, LOGIC, PRACTICAL
  Content    `topics`                   Topik/submateri
  Content    `questions`                Konten pertanyaan
  Content    `question_options`         Pilihan jawaban
  Security   `question_answer_keys`     Kunci dan pembahasan terlindungi
  Package    `exam_packages`            Paket try out
  Package    `exam_package_questions`   Relasi dan urutan soal
  Premium    `subscriptions`            Status subscription
  Premium    `package_entitlements`     Hak akses paket
  Exam       `exam_attempts`            Sesi ujian
  Exam       `exam_answers`             Jawaban peserta
  Result     `exam_results`             Snapshot hasil penilaian
  Audit      `admin_audit_logs`         Aktivitas admin

Payment gateway memerlukan tabel tambahan seperti `payments` dan
`payment_webhook_events` sebelum transaksi komersial diaktifkan.

## 6.2 Prinsip desain database

-   Gunakan UUID untuk identifier utama yang terekspos ke aplikasi.
-   Simpan waktu dalam `timestamptz`.
-   Simpan skor sebagai integer jika skema penilaian menggunakan
    bilangan bulat.
-   Gunakan foreign key untuk menjaga integritas relasi.
-   Gunakan unique constraint untuk mencegah jawaban ganda per soal
    dalam satu attempt.
-   Gunakan status enum atau check constraint yang konsisten.
-   Tambahkan index hanya untuk kolom yang digunakan pada filter, join,
    sorting, atau lookup penting.
-   Jangan menyimpan data yang dapat dihitung ulang jika tidak
    dibutuhkan untuk audit atau performa.
-   Hasil ujian yang sudah final disimpan sebagai snapshot agar riwayat
    tidak berubah ketika konten soal diperbarui.

## 6.3 Versioning konfigurasi ujian

secara permanen di kode.

Buat konfigurasi yang dapat berversi, misalnya:

-   `scoring_profiles`
-   `exam_package_versions`
-   `exam_package_questions`

Setiap attempt harus mengacu pada versi paket dan aturan penilaian yang
berlaku saat attempt dibuat. Perubahan aturan baru tidak boleh mengubah
hasil ujian lama.

Ketentuan resmi seleksi dapat berubah. Admin harus dapat mengatur
komposisi paket berdasarkan sumber resmi yang sudah diverifikasi.

# 7. Security Architecture

## 7.1 Authentication

-   Gunakan Supabase Auth.
-   Validasi identitas melalui server-side `getUser()` atau mekanisme
    server yang memverifikasi token.
-   Jangan hanya membaca data user dari session/client state yang belum
    diverifikasi.
-   Terapkan email verification dan password recovery.
-   Atur redirect URL produksi dan preview secara benar.

## 7.2 Authorization

Gunakan role-based access control:

-   `student`
-   `admin`

Jika nanti ada kebutuhan, role dapat dikembangkan menjadi
`content_editor`, `support`, atau `finance`, tetapi jangan
menambahkannya sebelum ada kebutuhan.

Role tidak boleh dapat diubah oleh pengguna melalui profile update.
Perubahan role hanya dilakukan melalui proses admin yang terlindungi.

## 7.3 Row Level Security

RLS wajib diaktifkan pada seluruh tabel yang dapat diakses melalui
Supabase Data API.

Aturan minimal:

  Data                    Student                Admin
  ----------------------- ---------------------- -------
  Profil sendiri          Read/update terbatas   Read
  Profil pengguna lain    Denied                 Read
  Paket published         Read terbatas          CRUD
  Kunci jawaban           Denied                 Read
  Attempt sendiri         Read terbatas          Read
  Attempt pengguna lain   Denied                 Read
  Jawaban sendiri         Read terbatas          Read
  Jawaban pengguna lain   Denied                 Read
  Hasil sendiri           Read                   Read
  Entitlement sendiri     Read                   Read
  Audit log               Denied                 Read

RLS bukan pengganti validasi bisnis. Setiap RPC dan API tetap harus
memvalidasi pemilik data, status, entitlement, dan batas waktu.

## 7.4 Answer key protection

-   Pisahkan kunci jawaban dari tabel pertanyaan dan opsi.
-   Jangan mengirim kolom `is_correct` ke browser.
-   Jangan menyimpan kunci jawaban di JavaScript bundle.
-   Jangan menyediakan endpoint untuk mengambil seluruh answer key.
-   Jangan mengembalikan pembahasan sebelum ujian selesai jika kebijakan
    paket melarangnya.
-   Berikan akses kunci hanya melalui fungsi scoring yang terkontrol.

## 7.5 Server-authoritative exam

Server/database menentukan:

-   `started_at`
-   `expires_at`
-   Status attempt
-   Kepemilikan attempt
-   Apakah jawaban masih boleh disimpan
-   Apakah attempt dapat disubmit
-   Skor akhir

Browser hanya menampilkan countdown berdasarkan `expires_at`. Jam
perangkat peserta tidak boleh memengaruhi deadline.

## 7.6 API security

-   Validasi payload menggunakan schema validation, misalnya Zod.
-   Batasi ukuran request.
-   Batasi frekuensi request sensitif.
-   Gunakan generic error message untuk mencegah kebocoran informasi.
-   Jangan mencatat password, token, secret, atau data pembayaran
    sensitif ke log.
-   Terapkan CSRF protection yang sesuai jika menggunakan
    cookie-authenticated mutation dan origin yang berisiko.
-   Validasi origin untuk endpoint sensitif bila sesuai arsitektur.
-   Gunakan idempotency pada operasi submit dan payment webhook.

## 7.7 Secret management

Environment variables:

``` env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

SUPABASE_SECRET_KEY=

NEXT_PUBLIC_APP_URL=

MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_PRODUCTION=false
```

Aturan:

-   Secret key tidak boleh memakai prefix `NEXT_PUBLIC_`.
-   Jangan commit `.env` ke Git.
-   Gunakan environment terpisah untuk development, preview, dan
    production.
-   Gunakan secret key hanya pada server dan hanya jika operasi memang
    memerlukan elevated access.
-   Utamakan user-scoped Supabase client dan RLS untuk operasi peserta.
-   Jangan menggunakan service-role/secret key untuk request browser.

# 8. Exam Engine --- Alur Bisnis Utama

## 8.1 Start attempt

1.  Peserta login.
2.  Server memverifikasi identitas.
3.  Server memeriksa paket berstatus published.
4.  Server memeriksa apakah paket gratis atau peserta memiliki
    entitlement aktif.
5.  Server mengambil konfigurasi paket dan durasi.
6.  Server membuat attempt dengan `started_at` dan `expires_at`.
7.  Server mengembalikan metadata attempt, bukan kunci jawaban.

## 8.2 Get questions

-   Peserta hanya dapat mengambil soal untuk attempt miliknya.
-   Attempt harus masih aktif.
-   Soal harus termasuk paket attempt tersebut.
-   Response hanya memuat pertanyaan dan opsi.
-   Response tidak boleh memuat answer key atau pembahasan yang belum
    boleh dilihat.
-   Urutan soal mengikuti snapshot paket.

## 8.3 Save answer

-   Validasi user dan ownership attempt.
-   Validasi status `in_progress`.
-   Validasi `expires_at > now()`.
-   Validasi question termasuk dalam paket attempt.
-   Validasi option milik question tersebut.
-   Simpan dengan upsert.
-   Gunakan unique constraint `(attempt_id, question_id)`.
-   Jangan menerima nilai skor dari client.

## 8.4 Submit attempt

Lakukan dalam satu transaction atau database function yang aman:

1.  Lock row attempt.
2.  Validasi ownership.
3.  Periksa status.
4.  Periksa waktu.
5.  Hitung berbagai kategori pembelajaran dari jawaban tersimpan dan answer key.
6.  Simpan hasil.
7.  Finalisasi status.
8.  Kembalikan hasil yang boleh dilihat peserta.

Submit harus idempotent. Request berulang tidak boleh membuat hasil
ganda atau menghitung hasil berbeda.

## 8.5 Auto-expiry

Jangan mengandalkan browser untuk menutup ujian.

Setiap operasi save dan submit harus memeriksa deadline. Attempt yang
melewati deadline harus diperlakukan sebagai expired/finalized sesuai
aturan produk. Jika perlu proses pembersihan status, gunakan scheduled
job hanya ketika dibutuhkan; validasi deadline tetap harus dilakukan
pada operasi utama.

# 9. Scoring Engine

Buat scoring engine yang dapat dikonfigurasi per versi paket.

Contoh baseline teknis, bukan pernyataan bahwa seluruh ketentuan seleksi
resmi akan selalu sama:

-   GENERAL: benar 5, salah/kosong 0.
-   LOGIC: benar 5, salah/kosong 0.
-   PRACTICAL: opsi memiliki bobot nilai yang ditentukan pada konfigurasi;
    kosong 0.

Aturan:

-   Skor dihitung di server/database.
-   Client tidak boleh mengirim skor.
-   Skoring harus memiliki unit test.
-   Setiap hasil menyimpan versi aturan penilaian.
-   Hasil lama tidak boleh berubah ketika aturan baru diterbitkan.
-   Pembahasan diberikan sesuai konfigurasi paket.

# 10. Premium, Payment, dan Entitlement

## 10.1 Prinsip utama

Pembayaran dan hak akses adalah dua domain berbeda.

Payment gateway memberi informasi status transaksi. Backend
memverifikasi informasi tersebut, lalu memberikan entitlement yang
sesuai.

Jangan pernah mengaktifkan premium hanya karena browser diarahkan ke
halaman sukses.

## 10.2 Payment flow

1.  User memilih produk/paket.
2.  Backend membuat order dengan nominal dari database.
3.  Backend meminta transaksi ke payment gateway.
4.  User menyelesaikan pembayaran.
5.  Payment gateway mengirim webhook.
6.  Backend memverifikasi signature dan detail transaksi.
7.  Backend memastikan order, nominal, mata uang, dan status sesuai.
8.  Backend memproses event secara idempotent.
9.  Backend membuat atau memperbarui entitlement.
10. User memperoleh akses paket sesuai pembelian.

## 10.3 Data payment tambahan

Rencanakan tabel:

-   `products`
-   `payments`
-   `payment_webhook_events`

Simpan provider transaction ID dan event ID dengan unique constraint
agar webhook replay tidak memberikan entitlement ganda.

Sediakan proses rekonsiliasi untuk pending, failed, expired, refunded,
dan chargeback.

# 11. API Contract

Gunakan endpoint minimal berikut.

  ----------------------------------------------------------------------------------------
  Method                  Endpoint                                 Fungsi
  ----------------------- ---------------------------------------- -----------------------
  GET                     `/api/exams`                             Daftar paket yang boleh
                                                                   ditampilkan

  POST                    `/api/exams/[id]/start`                  Membuat attempt

  GET                     `/api/exams/[id]/questions?attemptId=`   Mengambil soal attempt

  PUT                     `/api/exams/[id]/answer`                 Menyimpan jawaban

  POST                    `/api/exams/[id]/submit`                 Submit attempt

  GET                     `/api/results/[id]`                      Melihat hasil milik
                                                                   sendiri

  POST                    `/api/payments/checkout`                 Membuat checkout

  POST                    `/api/payments/webhook`                  Menerima notifikasi
                                                                   pembayaran

  POST                    `/api/admin/questions`                   Membuat soal

  PUT                     `/api/admin/questions/[id]`              Mengubah soal

  POST                    `/api/admin/packages`                    Membuat paket

  GET                     `/api/admin/users`                       Daftar pengguna untuk
                                                                   admin
  ----------------------------------------------------------------------------------------

Setiap endpoint harus memiliki:

-   Request schema.
-   Authentication requirement.
-   Authorization requirement.
-   Validasi domain.
-   Response schema.
-   Error handling.
-   Test minimal untuk akses valid dan tidak valid.

# 12. Performance dan Lean Engineering

## 12.1 Prinsip optimasi

-   Gunakan server-side pagination.
-   Hindari `SELECT *`.
-   Ambil kolom yang diperlukan saja.
-   Gunakan index berdasarkan query nyata.
-   Hindari N+1 query.
-   Simpan hasil final agar tidak dihitung ulang setiap halaman dibuka.
-   Jangan melakukan database request setiap detik untuk timer.
-   Hindari realtime subscription jika request biasa mencukupi.
-   Gunakan cache hanya untuk konten publik yang aman dan tidak
    sensitif.
-   Jangan cache data user, attempt, jawaban, entitlement, atau hasil
    dengan shared cache yang dapat bocor lintas pengguna.

## 12.2 Komponen yang belum diperlukan

Jangan menambahkan komponen berikut tanpa justifikasi:

-   Redis
-   Kafka atau message broker
-   Kubernetes
-   Microservices
-   Dedicated Node server
-   Elasticsearch
-   Background worker permanen

Jika jumlah peserta serentak meningkat, ukur terlebih dahulu
CPU/database connection, query latency, function duration, dan write
throughput sebelum mengubah arsitektur.

# 13. Testing Strategy

Agent harus membuat test per domain.

## 13.1 Unit tests

-   Scoring GENERAL.
-   Scoring LOGIC.
-   Scoring PRACTICAL.
-   Validasi payload.
-   Validasi entitlement.
-   Perhitungan sisa waktu.
-   Status transition attempt.

## 13.2 Integration tests

-   Login dan session validation.
-   Start attempt.
-   Fetch questions.
-   Save answer.
-   Submit attempt.
-   Result retrieval.
-   Premium entitlement validation.

## 13.3 Security tests

-   Anonymous user tidak dapat memulai ujian.
-   Student A tidak dapat membaca attempt Student B.
-   Student tidak dapat membaca answer key.
-   Student tidak dapat mengubah role.
-   Student tidak dapat mengubah skor.
-   Student tidak dapat menyimpan jawaban setelah expiry.
-   Student tidak dapat menjawab soal di luar paket.
-   User tanpa entitlement tidak dapat memulai paket premium.
-   Webhook palsu tidak dapat memberikan akses.
-   Webhook replay tidak memberikan entitlement ganda.
-   Admin-only endpoint menolak student.

## 13.4 Concurrency tests

-   Dua request save untuk soal yang sama.
-   Dua request submit secara bersamaan.
-   Submit bersamaan dengan save.
-   Banyak peserta memulai paket yang sama.
-   Banyak peserta mengirim jawaban pada waktu berdekatan.

# 14. Tahapan Implementasi Agent

Agent wajib mengikuti urutan berikut. Jangan melompat ke payment atau
analytics sebelum exam engine stabil.

## Phase 0 --- Repository Audit & Planning

Tugas: - Periksa repository. - Identifikasi framework dan versi. -
Periksa file yang sudah ada. - Periksa konfigurasi environment tanpa
menampilkan secret. - Buat rencana perubahan. - Catat risiko dan asumsi.

Output: - `docs/IMPLEMENTATION_LOG.md` - Daftar file yang akan
dibuat/diubah. - Checklist acceptance criteria.

Gate: - Tidak ada file penting yang ditimpa tanpa alasan. - Stack aktual
sudah dipahami.

## Phase 1 --- Foundation & Supabase

Tugas: - Setup Supabase client browser/server. - Setup environment
validation. - Buat migration database. - Buat profile bootstrap. - Setup
role dan RLS. - Setup auth helper.

Output: - Migration SQL. - Supabase client. - Auth helper. - RLS
policies. - Test dasar.

Gate: - Student tidak dapat membaca data student lain. - Answer key
tidak dapat dibaca melalui client. - Build dan typecheck lulus.

## Phase 2 --- Admin Question Bank

Tugas: - CRUD subject dan topic. - CRUD questions dan options. -
Pengelolaan answer key. - Validasi publikasi soal. - Import CSV dengan
preview dan validasi. - Audit perubahan konten.

Output: - Admin API. - Admin UI dasar. - Import validation. - Test
authorization.

Gate: - Student tidak dapat melakukan admin write. - Soal draft tidak
muncul pada peserta. - Answer key tidak pernah masuk response peserta.

## Phase 3 --- Exam Package

Tugas: - CRUD paket. - Pengaturan durasi. - Pengaturan komposisi dan
urutan soal. - Free/premium access rule. - Versioning paket dan scoring
profile.

Output: - Package service. - Package API. - Package admin UI.

Gate: - Paket published memiliki komposisi valid. - Paket lama tetap
konsisten untuk attempt yang sudah berjalan.

## Phase 4 --- assessment Engine

Tugas: - Start attempt. - Get attempt questions. - Server-authoritative
timer. - Save answer. - Resume after refresh. - Submit attempt. - Expiry
handling. - Idempotency.

Output: - Exam service. - Database RPC. - API endpoints. - assessment UI. -
Integration dan security tests.

Gate: - Waktu tidak dapat dimanipulasi dari browser. - Jawaban tersimpan
dan dapat dipulihkan. - Cross-user access ditolak. - Submit ganda tidak
membuat hasil ganda.

## Phase 5 --- Scoring & Result

Tugas: - Scoring berdasarkan versi aturan. - Simpan hasil final. - Hasil
per subject. - Review jawaban. - Pembahasan sesuai kebijakan paket. -
Riwayat peserta.

Output: - Scoring service. - Result API. - Result dashboard. - Unit
tests.

Gate: - Seluruh skenario scoring lulus. - Skor tidak berasal dari
client. - Hasil lama tidak berubah setelah perubahan konfigurasi.

## Phase 6 --- Premium & Payment

Tugas: - Product/plan catalog. - Checkout server-side. - Payment gateway
integration. - Webhook signature verification. - Payment event
idempotency. - Entitlement fulfillment. - Refund/expired/reconciliation.

Output: - Payment service. - Payment tables. - Webhook endpoint. -
Entitlement service. - Integration tests.

Gate: - Redirect sukses palsu tidak memberikan akses. - Webhook palsu
ditolak. - Webhook replay aman. - Nominal dan order tervalidasi. -
Refund mengikuti kebijakan akses.

## Phase 7 --- Production Hardening

Tugas: - Rate limiting. - Logging dan monitoring. - Backup dan restore
test. - Load test. - Database query review. - Privacy policy dan
terms. - Production environment. - Deployment verification.

Output: - Security review. - Performance report. - Deployment
checklist. - Known issues register.

Gate: - Tidak ada critical/high security issue yang belum ditangani. -
Backup dapat dipulihkan. - Build production lulus. - Smoke test
production lulus.

# 15. Acceptance Criteria Global

Backend belum boleh dinyatakan selesai sebelum seluruh hal berikut
terpenuhi:

-   Authentication berjalan.
-   Authorization dan RLS diuji.
-   Question bank dapat dikelola admin.
-   Answer key tidak dapat diakses peserta.
-   Paket try out dapat diterbitkan.
-   Free/premium entitlement berjalan.
-   Attempt memiliki waktu server.
-   Jawaban tersimpan dengan aman.
-   Submit dan scoring berjalan di server.
-   Result hanya dapat dilihat pemiliknya dan admin berwenang.
-   Payment webhook diverifikasi sebelum premium diberikan.
-   Audit log tersedia untuk tindakan penting.
-   Automated tests tersedia.
-   Build dan typecheck lulus.
-   Environment production tidak mengekspos secret.

# 16. Format Laporan Agent Setiap Fase

Setelah menyelesaikan satu fase, agent wajib melaporkan:

``` text
PHASE:
STATUS: Complete / Partial / Blocked

SUMMARY:
- Apa yang dibuat
- Apa yang diubah
- Keputusan teknis

FILES:
- File baru
- File diubah
- Migration baru

VALIDATION:
- Lint:
- Typecheck:
- Unit tests:
- Integration tests:
- Build:

SECURITY:
- Pemeriksaan yang dilakukan
- Temuan
- Risiko tersisa

BLOCKERS:
- Hal yang membutuhkan keputusan manusia

NEXT PHASE:
- Rekomendasi langkah berikutnya
```

# 17. Instruksi Utama untuk Agentic AI

Gunakan instruksi berikut sebagai prompt utama ketika menjalankan coding
agent pada repository Learning Hub.

------------------------------------------------------------------------

## MASTER AGENT PROMPT

Anda adalah Senior Backend Architect dan Autonomous Coding Agent yang
bertanggung jawab membangun backend Learning Hub, sebuah commercial LMS

Gunakan dokumen `AGENT_BACKEND_BLUEPRINT.md` sebagai sumber kebenaran
utama.

Misi Anda adalah membangun backend yang aman, lean, modular, mudah
dipelihara, dan siap dikembangkan untuk deployment di Vercel dengan
Supabase.

### Cara kerja

1.  Audit repository sebelum mengubah kode.
2.  Pahami struktur dan implementasi yang sudah ada.
3.  Ikuti fase implementasi secara berurutan.
4.  Buat perubahan kecil dan terukur.
5.  Gunakan TypeScript strict dan validasi input.
6.  Gunakan Supabase Auth, PostgreSQL, RLS, dan RPC sesuai kebutuhan.
7.  Pastikan seluruh operasi sensitif divalidasi di server/database.
8.  Jangan pernah mengekspos answer key, secret, atau data pengguna
    lain.
9.  Jangan percaya skor, role, harga, entitlement, maupun waktu yang
    dikirim browser.
10. Buat automated tests untuk business logic dan security boundary.
11. Jalankan lint, typecheck, test, dan build setelah perubahan.
12. Perbarui dokumentasi dan implementation log.
13. Laporkan hasil secara jujur.

### Batasan

-   Jangan membangun microservices.
-   Jangan menambahkan infrastruktur yang belum diperlukan.
-   Jangan menambahkan dependency tanpa alasan.
-   Jangan melakukan perubahan database destruktif tanpa migration dan
    rencana rollback.
-   Jangan menghapus data produksi.
-   Jangan melakukan deployment atau transaksi pembayaran nyata tanpa
    otorisasi.
-   Jangan mengklaim fitur selesai jika belum diuji.

### Prioritas keputusan

Jika terdapat trade-off, gunakan urutan:

1.  Keamanan dan privasi.
2.  Integritas data dan hasil ujian.
3.  Kebenaran business logic.
4.  Reliabilitas.
5.  Performa.
6.  Kesederhanaan dan biaya.
7.  Kenyamanan pengembangan.

### Tugas pertama

Mulai dari Phase 0 --- Repository Audit & Planning.

Jangan langsung membangun seluruh backend. Periksa repository, laporkan
kondisi aktual, susun rencana implementasi yang disesuaikan dengan kode
yang sudah ada, lalu mulai Phase 1 setelah fondasi dan rencana jelas.

------------------------------------------------------------------------

# 18. Catatan Keputusan dan Asumsi

1.  Produk menggunakan Next.js App Router dan Supabase.
2.  Deployment target adalah Vercel.
3.  Model bisnis adalah Free dan Premium.
4.  Pengalaman utama adalah simulasi asesmen.
5.  Sistem harus mendukung konfigurasi aturan ujian berdasarkan versi.
6.  Payment gateway yang direncanakan adalah Midtrans, tetapi integrasi
    dilakukan pada fase terpisah.
7.  Target kapasitas harus ditentukan melalui estimasi dan load test,
    bukan klaim kapasitas tanpa pengukuran.
    resmi sebelum dijadikan konfigurasi produksi.

Dokumen ini adalah blueprint teknis dan instruksi kerja agent.
Implementasi aktual harus tetap diverifikasi melalui code review, test,
dan security review.
