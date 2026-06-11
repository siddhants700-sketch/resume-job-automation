import type { Metadata } from "next";
import { ProductDemo } from "@/components/product-demo";

export const metadata: Metadata = {
  title: "Interactive Demo",
  description: "Try the CareerPilot search, resume generation, and application review flow with safe sample data."
};

export default function DemoPage() {
  return <ProductDemo workspaceEnabled={process.env.DEMO_MODE === "true"} />;
}
