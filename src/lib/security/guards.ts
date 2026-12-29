import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/errors/api-error";
import type { AppRole } from "@/types/database";

export interface AuthenticatedContext {
  supabase: SupabaseClient;
  user: User;
  role: AppRole;
}

export async function getUserRole(
  supabase: SupabaseClient,
  userId: string
): Promise<AppRole> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new ApiError("Unable to verify user role", 500, "ROLE_CHECK_FAILED");
  }

  if (!data || (data.role !== "admin" && data.role !== "student")) {
    throw new ApiError("Internal account approval required", 403, "INTERNAL_ACCESS_REQUIRED");
  }
  return data.role;
}

export async function requireApiUser(): Promise<AuthenticatedContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new ApiError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const role = await getUserRole(supabase, user.id);
  return { supabase, user, role };
}

export async function requireAdmin(): Promise<AuthenticatedContext> {
  const ctx = await requireApiUser();
  assertAdminRole(ctx.role);
  return ctx;
}

export function assertAdminRole(role: AppRole): void {
  if (role !== "admin") throw new ApiError("Forbidden", 403, "FORBIDDEN");
}
