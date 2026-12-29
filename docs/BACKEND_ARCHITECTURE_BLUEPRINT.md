# Blueprint Backend LMS Internal

**Produk:** LMS dan simulasi asesmen pribadi/internal  
**Stack:** Next.js App Router, TypeScript, Supabase Auth, PostgreSQL, Storage, Vercel  
**Sumber kebenaran:** dokumen ini menggantikan rancangan komersial terdahulu.

## 1. Tujuan dan batas produk

Learning Hub adalah LMS yang hanya digunakan oleh pemilik dan orang yang diberi akses secara internal. Sistem dipakai untuk mengelola materi/soal, menyusun paket ujian, menjalankan simulasi asesmen, serta menyimpan hasil.

Sistem tidak memiliki dan tidak boleh menambahkan:

- Paket berbayar, tier premium, harga, katalog produk, checkout, payment gateway, atau webhook pembayaran.
- Subscription, entitlement berbasis transaksi, refund, atau rekonsiliasi pembayaran.
- Pendaftaran akun terbuka untuk publik.

Semua paket yang berstatus `published` tersedia bagi pengguna internal yang telah masuk. Admin mengendalikan akses dengan membuat akun secara internal dan mengatur status publikasi paket.

## 2. Peran dan akun internal

- `admin`: mengelola pengguna internal, bank soal, paket ujian, pengaturan scoring, dan audit.
- `student`: mengikuti ujian dan melihat hasil miliknya.
- Supabase Auth menjadi sumber identitas. Semua API dan RPC memverifikasi identitas di server.
- Pendaftaran mandiri aplikasi ditutup. Akun dibuat melalui proses admin/Supabase Auth yang tepercaya.
- Matikan public signups di Supabase Auth. Hanya pengguna yang disetujui admin yang boleh memperoleh role aktif.
- Role tidak bisa diubah melalui profile update oleh pengguna.

Undangan akun tersedia di `/admin/users`. Undangan memakai Supabase Admin API di server, callback resmi, role student yang diberikan setelah tindakan admin, dan audit log. Secret tidak dikirim ke browser.

## 3. Arsitektur

```text
Browser (internal admin/student)
          |
          v
Next.js App Router
  - Server Components
  - Route Handlers
  - Domain services
  - Validasi dan authorization
          |
          v
Supabase
  - Auth
  - PostgreSQL + RLS + RPC
  - Private Storage untuk media soal
```

Gunakan modular monolith. `app/api` menangani HTTP dan validasi boundary; `modules` memuat aturan domain; `lib/security` memuat authorization; `supabase/migrations` menjadi sumber perubahan database. Jangan menambah microservice, Redis, queue, atau payment infrastructure.

## 4. Domain aktif dan data

Domain yang didukung:

1. Identity, role, dan profile.
2. Subject, topic, question, options, answer key, pembahasan, provenance, dan review.
3. Paket ujian dan versi paket.
4. Attempt, jawaban, timer, dan submission.
5. Scoring profile, hasil, breakdown, dan review jawaban.
6. Admin audit log.

Tabel aktif: `profiles`, `user_roles`, `subjects`, `topics`, `questions`, `question_options`, `question_answer_keys`, `exam_packages`, `exam_package_questions`, `exam_package_versions`, `scoring_profiles`, `exam_attempts`, `exam_answers`, `exam_results`, dan `admin_audit_logs`.

Jawaban dan kunci tetap dipisah. Riwayat hasil menyimpan snapshot; perubahan scoring profile baru tidak mengubah hasil lama. Paket terbit memiliki urutan soal tetap dan versi yang dipakai attempt.

## 5. Privasi dan keamanan

- Seluruh halaman dan endpoint internal memerlukan autentikasi.
- RLS membatasi profile, attempt, answer, result, dan data internal sesuai pemilik/role.
- Siswa hanya dapat membaca attempt, jawaban, dan hasil miliknya.
- Answer key tidak pernah dikirim selama attempt berlangsung; review dan pembahasan hanya tersedia setelah submit jika konfigurasi paket mengizinkan.
- Supabase secret key hanya digunakan di server.
- Timer dan status attempt ditetapkan server/database.
- RPC memeriksa `auth.uid()`, role internal aktif, pemilik attempt, status, deadline, dan membership soal.
- Semua perubahan admin dicatat tanpa secret atau data sensitif.
- Gambar soal disimpan di bucket private; signed URL hanya dibuat setelah akses attempt diverifikasi.
- Internal-only bukan pengganti RLS atau pemeriksaan authorization.

## 6. Question bank dan import

- Admin membuat dan merawat subject/topic, soal, opsi, kunci, poin, serta pembahasan.
- Hanya soal dengan review manusia `TERVERIFIKASI` yang dapat diterbitkan.
- CSV sumber soal hanya diproses melalui preview, duplicate check, validasi, dan transaksi atomik.
- PDF/ZIP sumber tetap berada di penyimpanan sumber yang ditentukan admin; aplikasi tidak mengunggah atau menjalankan OCR.
- Jangan memasukkan CSV berisi kunci jawaban ke Git atau bundle client.
- Jangan mengubah teks soal/kunci/pembahasan secara otomatis.
- Impor konten CSV dilakukan pada tahap akhir setelah format dan data ditinjau.

## 7. Paket, attempt, scoring, dan hasil

- Paket hanya memiliki status `draft`, `published`, atau `archived`; tidak ada atribut free/premium.
- Semua pengguna internal terautentikasi dapat memulai paket terbit.
- Durasi, komposisi, urutan, dan scoring profile dibekukan dalam versi paket.
- Browser menyimpan pilihan jawaban melalui endpoint yang memverifikasi attempt; server menentukan deadline dan submit.
- Submit bersifat aman untuk pengiriman ulang dan perhitungan dijalankan di database.
- Baseline scoring saat ini: GENERAL/LOGIC benar 5, salah/kosong 0; PRACTICAL memakai bobot opsi yang dimasukkan manusia. Peraturan tahun tertentu harus diverifikasi sebelum dipakai sebagai aturan resmi.
- Hasil memuat ringkasan, breakdown per kategori, riwayat, dan review sesuai pengaturan paket.

## 8. API aktif

- Auth: login, callback, recovery/reset. Tidak ada registrasi terbuka.
- Admin: user/role management, subject/topic/question CRUD, import preview/apply, image upload, package CRUD/versioning.
- Exam: daftar paket, start, get questions, save answer, submit.
- Results: history dan detail milik pengguna.
- Tidak ada `/api/payments`, `/api/products`, endpoint checkout, atau webhook komersial.

## 9. Tahapan pengembangan

### Phase 0 — Audit dan rencana

Audit repository, environment tanpa menampilkan secret, serta dokumentasikan risiko dan acceptance criteria.

### Phase 1 — Auth dan fondasi internal

Supabase SSR, role admin/student, RLS, akun internal, protected routes, dan audit dasar. Pastikan public signup mati.

### Phase 2 — Bank soal

CRUD subject/topic/question/options, review manusia, import CSV, private media, audit, dan pemeriksaan akses admin.

### Phase 3 — Paket ujian

Komposisi dan urutan soal, durasi, publikasi, scoring profile, version snapshot. Semua paket terbit tersedia untuk pengguna internal.

### Phase 4 — Assessment engine

Start, fetch soal, save/resume, server timer, expiry, submit idempotent, isolasi data lintas pengguna.

### Phase 5 — Scoring dan hasil

Scoring berdasarkan profile versi, breakdown, review, pembahasan sesuai konfigurasi, result history, dan unit/integration/security tests.

### Phase 6 — Production readiness internal

Rate limiting, observability, backup/restore, load/concurrency checks, privacy/access review, Auth redirect production, deploy dan smoke test. Tidak ada fase pembayaran.

## 10. Acceptance criteria

- Akun publik tidak dapat mendaftar atau melihat konten internal.
- Hanya admin yang dapat mengelola konten dan role.
- Pengguna internal yang login dapat melihat dan memulai semua paket terbit.
- Pengguna tidak dapat membaca attempt, jawaban, atau hasil pengguna lain.
- Kunci jawaban tidak bocor sebelum submission.
- Timer, status attempt, dan skor bersumber dari server/database.
- Paket/aturan versi baru tidak mengubah hasil lama.
- CSV diimpor setelah ditinjau, tanpa perubahan otomatis terhadap konten sumber.
- Build, typecheck, unit, integration, security, dan concurrency tests tersedia dan dijalankan sebelum produksi.

## 11. Catatan transisi dari rancangan lama

Migrations historis yang pernah membuat `products`, `payments`, `payment_webhook_events`, `subscriptions`, dan `package_entitlements` tetap disimpan sebagai riwayat. Migrasi `20261227150617_remove_legacy_commercial_schema.sql` telah menghapus tabel/tipenya yang kosong dari schema aktif Supabase.

Migrasi `20261227152821_internal_rpc_role_guards.sql` menambahkan pemeriksaan role internal aktif pada RPC `SECURITY DEFINER` yang mengambil soal attempt, menyimpan jawaban, mengirim submission, dan menampilkan hasil. Grant `authenticated` tetap diperlukan oleh alur Next.js yang memakai session pengguna.

