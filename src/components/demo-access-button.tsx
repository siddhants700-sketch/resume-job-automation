"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Play } from "lucide-react";

export function DemoAccessButton({
  className = "",
  label = "Try live demo",
  mode = "preview"
}: {
  className?: string;
  label?: string;
  mode?: "preview" | "workspace";
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function startDemo() {
    if (mode === "preview") {
      router.push("/demo");
      return;
    }

    setLoading(true);
    setFailed(false);
    const response = await fetch("/api/auth/demo", { method: "POST" });
    setLoading(false);

    if (!response.ok) {
      setFailed(true);
      return;
    }

    router.push("/jobs/search?demo=1");
    router.refresh();
  }

  return (
    <button type="button" onClick={startDemo} disabled={loading} className={className} title={failed ? "Demo account is not available. Run the database seed and try again." : undefined}>
      {loading ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Play aria-hidden="true" className="h-4 w-4 fill-current" />}
      {failed ? "Demo unavailable" : loading ? "Opening demo..." : label}
    </button>
  );
}
