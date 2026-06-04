import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://resumebuild.store"),
  title: {
    default: "CareerPilot | AI Resume Builder And Job Application Autopilot",
    template: "%s | CareerPilot"
  },
  description: "CareerPilot helps job seekers build ATS-ready resumes, tailor resumes to job descriptions, track selected jobs, and run approved application batches.",
  applicationName: "CareerPilot",
  keywords: [
    "AI resume builder",
    "ATS resume builder",
    "job application automation",
    "resume tailoring",
    "cover letter generator",
    "CareerPilot",
    "resumebuild.store"
  ],
  alternates: {
    canonical: "/"
  },
  openGraph: {
    title: "CareerPilot | AI Resume Builder And Job Application Autopilot",
    description: "Build ATS-ready resumes, tailor each resume to a job description, and track approved job application batches.",
    url: "/",
    siteName: "CareerPilot",
    type: "website"
  },
  twitter: {
    card: "summary",
    title: "CareerPilot | AI Resume Builder",
    description: "ATS-ready resume tailoring and guided job application batches."
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/favicon.svg"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
