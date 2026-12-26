import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { listAdminPackages } from "@/modules/packages/service";

export default async function AdminPackagesPage() {
  await requireAdminPage();
  const packagesPage = await listAdminPackages({ page: 1, pageSize: 20 });

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/dashboard" className="text-sm text-blue-700">
        ← Dashboard
      </Link>
      <h1 className="mt-3 text-3xl font-bold">Admin Exam Packages</h1>
      <p className="mt-1 text-slate-600">Total paket: {packagesPage.total}</p>

      <div className="mt-6 overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Judul</th>
              <th className="px-4 py-3 font-medium">Akses</th>
              <th className="px-4 py-3 font-medium">Durasi</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {packagesPage.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  Belum ada paket. Buat via <code>POST /api/admin/packages</code>.
                </td>
              </tr>
            ) : (
              packagesPage.items.map((pkg) => (
                <tr key={pkg.id} className="border-b last:border-b-0">
                  <td className="px-4 py-3 font-medium">{pkg.title}</td>
                  <td className="px-4 py-3">{pkg.is_free ? "Free" : "Premium"}</td>
                  <td className="px-4 py-3">{Math.round(pkg.duration_seconds / 60)} menit</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs uppercase">
                      {pkg.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
