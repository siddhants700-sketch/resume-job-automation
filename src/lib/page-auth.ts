import { redirect } from "next/navigation";
import { canAccessAdmin } from "@/lib/access-control";
import { getCurrentUser } from "@/lib/session";

export async function requirePageUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePageAdmin() {
  const user = await requirePageUser();
  if (!canAccessAdmin(user)) redirect("/dashboard");
  return user;
}
