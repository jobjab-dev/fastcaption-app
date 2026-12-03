import { getAuthUser } from "./auth-helpers";
import { getSupabaseUser } from "./supabase/server";

/**
 * Check if the current authenticated user is an admin.
 * Reads ADMIN_EMAILS dynamically so runtime env updates take effect immediately.
 */
export async function requireAdmin() {
  const supabaseUser = await getSupabaseUser();
  if (
    !supabaseUser ||
    (!supabaseUser.email_confirmed_at && !supabaseUser.confirmed_at)
  ) {
    return null;
  }

  const user = await getAuthUser();
  if (!user) return null;

  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (!adminEmails.includes(user.email.toLowerCase())) {
    return null;
  }

  return user;
}
