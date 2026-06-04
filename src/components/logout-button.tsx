"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <button onClick={logout} className="focus-ring glass-secondary inline-flex h-9 items-center gap-2 px-3 text-sm font-semibold hover:bg-white" title="Log out">
      <LogOut aria-hidden="true" className="h-4 w-4" />
      Logout
    </button>
  );
}
