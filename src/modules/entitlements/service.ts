import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/errors/api-error";

export async function grantEntitlementsForProduct(params: {
  userId: string;
  productId: string;
  durationDays: number | null;
  grantedBy: string;
}): Promise<number> {
  const admin = createAdminClient();
  const { data: mappings, error: mapErr } = await admin
    .from("product_packages")
    .select("package_id")
    .eq("product_id", params.productId);

  if (mapErr) throw new ApiError("Failed to resolve product packages", 500, "DB_ERROR");
  if (!mappings || mappings.length === 0) return 0;

  const expiresAt = params.durationDays
    ? new Date(Date.now() + params.durationDays * 86_400_000).toISOString()
    : null;

  const rows = mappings.map((m) => ({
    user_id: params.userId,
    package_id: m.package_id,
    granted_by: params.grantedBy,
    expires_at: expiresAt,
  }));

  const { error: upsertErr } = await admin
    .from("package_entitlements")
    .upsert(rows, { onConflict: "user_id,package_id" });

  if (upsertErr) {
    throw new ApiError("Failed to grant package entitlements", 500, "DB_ERROR");
  }
  return rows.length;
}

export async function revokeEntitlementsForProduct(params: {
  userId: string;
  productId: string;
}): Promise<number> {
  const admin = createAdminClient();
  const { data: mappings, error: mapErr } = await admin
    .from("product_packages")
    .select("package_id")
    .eq("product_id", params.productId);

  if (mapErr) throw new ApiError("Failed to resolve product packages", 500, "DB_ERROR");
  if (!mappings || mappings.length === 0) return 0;

  const packageIds = mappings.map((m) => m.package_id);
  const { error: delErr } = await admin
    .from("package_entitlements")
    .delete()
    .eq("user_id", params.userId)
    .in("package_id", packageIds);

  if (delErr) {
    throw new ApiError("Failed to revoke package entitlements", 500, "DB_ERROR");
  }
  return packageIds.length;
}
