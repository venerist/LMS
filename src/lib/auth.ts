import { createClient } from "@/lib/supabase/server";
import { getUserRole } from "@/lib/security/guards";
import { redirect } from "next/navigation";

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return { supabase, user };
}

export async function requireAdminPage() {
  const { supabase, user } = await requireUser();
  const role = await getUserRole(supabase, user.id);
  if (role !== "admin") redirect("/dashboard");
  return { supabase, user, role };
}
