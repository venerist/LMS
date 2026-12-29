import Link from "next/link";

export default function AccessDeniedPage() {
  return <main className="mx-auto max-w-md px-6 py-20">
    <h1 className="text-3xl font-bold">Akses belum disetujui</h1>
    <p className="mt-4 text-slate-600">Akun ini belum terdaftar sebagai pengguna internal LMS. Hubungi administrator untuk meminta akses.</p>
    <Link href="/login" className="mt-6 inline-block text-blue-700 underline">Kembali ke halaman masuk</Link>
  </main>;
}
