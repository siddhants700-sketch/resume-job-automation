import { ProfileEditor } from "@/components/profile-editor";
import { getProfileBundle } from "@/lib/profile";
import { requirePageUser } from "@/lib/page-auth";

export default async function ProfilePage() {
  const user = await requirePageUser();
  const bundle = await getProfileBundle(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Profile</h1>
        <p className="mt-1 text-sm text-slate-600">Career facts used for truthful resume tailoring and application field mapping.</p>
      </div>
      {bundle ? <ProfileEditor bundle={bundle} /> : null}
    </div>
  );
}
