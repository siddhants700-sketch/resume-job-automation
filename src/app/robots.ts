import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.APP_URL || "https://resumebuild.store";
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/signup", "/privacy", "/terms"],
      disallow: ["/admin", "/api", "/dashboard", "/profile", "/jobs", "/resumes", "/applications", "/autopilot", "/settings", "/drafts"]
    },
    sitemap: `${baseUrl.replace(/\/+$/, "")}/sitemap.xml`
  };
}
