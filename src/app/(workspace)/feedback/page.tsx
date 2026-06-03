import { FeedbackForm } from "@/components/feedback-form";
import { requirePageUser } from "@/lib/page-auth";

export default async function FeedbackPage() {
  const user = await requirePageUser();

  return (
    <div className="mx-auto max-w-4xl">
      <FeedbackForm defaultName={user.full_name} defaultEmail={user.email} />
    </div>
  );
}
