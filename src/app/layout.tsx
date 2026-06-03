import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "CareerPilot",
  description: "Private resume tailoring and user-approved job application preparation.",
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
