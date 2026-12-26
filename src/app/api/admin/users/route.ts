import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, toErrorResponse } from "@/lib/errors/api-error";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  role: z.enum(["student", "admin"]).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      role: url.searchParams.get("role") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }

    const page = parsed.data.page ?? 1;
    const pageSize = parsed.data.pageSize ?? 20;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const admin = createAdminClient();
    let rolesQuery = admin
      .from("user_roles")
      .select("user_id, role, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (parsed.data.role) {
      rolesQuery = rolesQuery.eq("role", parsed.data.role);
    }

    const { data: roleRows, error: roleErr, count } = await rolesQuery;
    if (roleErr) {
      throw new ApiError("Failed to load users", 500, "DB_ERROR");
    }

    const userIds = (roleRows ?? []).map((r) => r.user_id);
    const profileMap = new Map<string, { display_name: string | null; updated_at: string }>();

    if (userIds.length > 0) {
      const { data: profiles, error: profErr } = await admin
        .from("profiles")
        .select("id, display_name, updated_at")
        .in("id", userIds);

      if (profErr) {
        throw new ApiError("Failed to load user profiles", 500, "DB_ERROR");
      }

      for (const p of profiles ?? []) {
        profileMap.set(p.id, { display_name: p.display_name, updated_at: p.updated_at });
      }
    }

    const items = (roleRows ?? []).map((r) => {
      const profile = profileMap.get(r.user_id);
      return {
        user_id: r.user_id,
        role: r.role,
        display_name: profile?.display_name ?? null,
        created_at: r.created_at,
        updated_at: profile?.updated_at ?? null,
      };
    });

    return NextResponse.json({
      items,
      page,
      pageSize,
      total: count ?? 0,
    });
  } catch (error) {
    return toErrorResponse(error, "Unable to load users");
  }
}
