import { ResumeLabForm } from "@/components/resume-lab-form";
import { requirePageUser } from "@/lib/page-auth";

export default async function ResumeLabPage() {
  await requirePageUser();
  return <ResumeLabForm />;
}
