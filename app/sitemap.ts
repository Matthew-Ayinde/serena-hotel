import type { MetadataRoute } from "next";
import { ROOM_TYPES_DEFAULT } from "@/lib/defaults";

export default function sitemap(): MetadataRoute.Sitemap {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const lastModified = new Date("2026-12-01");
  const pages: [string, number][] = [["", 1], ["/rooms", 0.9], ["/book", 0.9], ["/services", 0.8], ["/about", 0.7], ["/contact", 0.7], ["/privacy", 0.3]];
  return [
    ...pages.map(([p, priority]) => ({ url: `${site}${p}`, lastModified, changeFrequency: "weekly" as const, priority })),
    ...ROOM_TYPES_DEFAULT.map((t) => ({ url: `${site}/rooms/${t.id.toLowerCase()}`, lastModified, changeFrequency: "monthly" as const, priority: 0.8, images: [`${site}${t.image}`] })),
  ];
}
