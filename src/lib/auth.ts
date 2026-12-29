import { createClient } from "@/lib/supabase/server";
import { getUserRole } from "@/lib/security/guards";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/errors/api-error";

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  try {
    await getUserRole(supabase, user.id);
  } catch (roleError) {
    if (roleError instanceof ApiError && roleError.code === "INTERNAL_ACCESS_REQUIRED") {
      redirect("/access-denied");
    }
    throw roleError;
  }
  return { supabase, user };
}

export async function requireAdminPage() {
  const { supabase, user } = await requireUser();
  const role = await getUserRole(supabase, user.id);
  if (role !== "admin") redirect("/dashboard");
  return { supabase, user, role };
}
