import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-20">
      <h1 className="text-3xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-4 text-slate-600">
        Halaman yang Anda cari tidak tersedia atau telah dipindahkan.
      </p>
      <Link href="/dashboard" className="mt-6 inline-block text-blue-700 underline">
        Kembali ke dashboard
      </Link>
    </main>
  );
}
