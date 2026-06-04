"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export function BackButton() {
  const router = useRouter();

  function goBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/dashboard");
  }

  return (
    <button
      type="button"
      onClick={goBack}
      className="focus-ring glass-secondary inline-flex h-10 shrink-0 items-center gap-2 px-3 text-sm font-semibold text-slate-700 hover:bg-white"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      Back
    </button>
  );
}
