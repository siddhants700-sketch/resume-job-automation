import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "CareerPilot",
  description: "Private resume tailoring and user-approved job application preparation."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
