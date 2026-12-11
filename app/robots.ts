import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const site = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/staff", "/api", "/manage", "/pay", "/feedback"] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
