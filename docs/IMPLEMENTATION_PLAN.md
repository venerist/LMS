# Rencana Implementasi LMS Internal

Dokumen ini mengikuti [blueprint internal](BACKEND_ARCHITECTURE_BLUEPRINT.md). Tidak ada scope produk berbayar, checkout, payment, subscription, premium, atau entitlement transaksi.

## Phase 0 — Audit dan rencana
- Audit stack, repository, environment tanpa menampilkan secret, serta konfigurasi Supabase.
- Tetapkan checklist akses internal dan risiko.

## Phase 1 — Auth dan akses internal
- Supabase Auth SSR, protected routes, role admin/student, RLS, audit role.
- Tutup pendaftaran mandiri di aplikasi dan matikan public signups di Supabase Auth.
- Akun internal hanya dibuat/disetujui admin.
- Acceptance: anonymous dan akun tak disetujui tidak dapat melihat konten internal.

## Phase 2 — Bank soal
- Subject/topic/question/options/answer key, review manusia, CSV preview dan transaksi import, media soal private.
- Acceptance: hanya admin dapat menulis; soal belum diverifikasi tidak dapat terbit; kunci aman.

## Phase 3 — Paket ujian
- Komposisi, urutan, durasi, publikasi, versi paket dan scoring profile.
- Semua paket terbit dapat diakses akun internal yang login.
- Acceptance: versi yang berjalan tidak berubah saat admin menerbitkan versi baru.

## Phase 4 — Assessment engine
- Start, fetch soal, save answer, resume, timer server, expiry, dan submission idempotent.
- Acceptance: jawaban pulih setelah refresh; akses lintas pengguna ditolak.

## Phase 5 — Scoring dan hasil
- Skor server-side dari versi profile, breakdown kategori, review, pembahasan sesuai konfigurasi, dan history.
- Acceptance: test correct/incorrect/unanswered/PRACTICAL-weighted; skor client tidak pernah dipercaya.

## Phase 6 — Production readiness internal
- Rate limit, observability, backup/restore, load/concurrency, privacy/access review, production Auth URL, deploy dan smoke test.
- Acceptance: tidak ada akses lintas pengguna, backup teruji, build dan semua test lulus.

## Urutan pekerjaan tersisa
1. Lengkapi Phase 6: pasang rate limit edge untuk deployment, tetapkan observability, verifikasi backup/restore, dan pastikan redirect/auth URL serta deployment hanya terbuka untuk pengguna internal.
2. Jalankan typecheck, unit/integration/security/concurrency tests, dan build ketika toolchain Node.js tersedia.
3. Lakukan smoke test akses dengan akun admin dan akun internal lain; cek isolasi data lintas pengguna.
4. Import CSV pada tahap akhir setelah format dan data ditinjau.

Status akses internal: public signup Supabase Auth telah dimatikan dan dikonfirmasi tersimpan pada 2026-12-27. Endpoint mulai ujian, simpan jawaban, submit, undangan akun, dan impor CSV memakai limiter proses lokal sebagai lapisan bantu; limiter ini tidak menggantikan aturan edge pada deployment serverless.

Catatan konfigurasi: `SUPABASE_SECRET_KEY` sudah disimpan secara privat di `.env.local` dan diverifikasi formatnya tanpa menampilkan nilai. File tersebut tetap di-ignore Git; jangan salin key ke browser atau dokumentasi.
