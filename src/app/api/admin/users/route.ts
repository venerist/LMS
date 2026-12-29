import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, toErrorResponse } from "@/lib/errors/api-error";
import { getPublicEnv } from "@/lib/env";
import { isAllowedOrigin } from "@/lib/security/origin";
import { logAdminAction } from "@/lib/security/audit";
import { userRateLimitResponse } from "@/lib/security/rate-limit";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  role: z.enum(["student", "admin"]).optional(),
});
const inviteSchema = z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()) });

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

export async function POST(request: Request) {
  try {
    const env = getPublicEnv();
    const appUrl = env.NEXT_PUBLIC_APP_URL;
    if (!appUrl || !isAllowedOrigin(request.headers.get("origin"), appUrl)) {
      throw new ApiError("Origin not allowed", 403, "ORIGIN_NOT_ALLOWED");
    }
    const { user: actor } = await requireAdmin();
    const limited = userRateLimitResponse({ userId: actor.id, action: "user-invite", limit: 5, windowMs: 60_000 });
    if (limited) return limited;
    const parsed = inviteSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid invitation email" }, { status: 400 });

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
      redirectTo: `${appUrl.replace(/\/$/, "")}/auth/callback?next=/dashboard`,
    });
    if (error || !data.user) {
      if (error?.code === "email_exists" || error?.status === 422) {
        throw new ApiError("An account with this email already exists", 409, "USER_EXISTS");
      }
      throw new ApiError("Unable to invite internal user", 500, "INVITE_FAILED");
    }

    const { error: roleError } = await admin.from("user_roles").insert({ user_id: data.user.id, role: "student" });
    if (roleError) throw new ApiError("Invitation was sent but internal approval could not be saved", 500, "ROLE_ASSIGN_FAILED");
    await logAdminAction({
      actorUserId: actor.id,
      action: "user.invite",
      entityType: "user_roles",
      entityId: data.user.id,
      metadata: { role: "student" },
    });
    return NextResponse.json({ user_id: data.user.id, role: "student", invited: true }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Unable to invite user");
  }
}
