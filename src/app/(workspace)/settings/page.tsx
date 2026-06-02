import Link from "next/link";
import { SettingsActions } from "@/components/settings-actions";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">Account controls, data export, deletion, privacy, and terms.</p>
      </div>
      <SettingsActions />
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        <Link href="/privacy" className="text-brand">Privacy Policy</Link>
        <Link href="/terms" className="text-brand">Terms</Link>
      </div>
    </div>
  );
}
