import type { MetadataRoute } from "next";
import { DEFAULT_HOTEL } from "@/lib/defaults";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${DEFAULT_HOTEL.name}`,
    short_name: DEFAULT_HOTEL.shortName,
    description: "Hotel management system and guest booking for Serena Hotel and Suites.",
    start_url: "/staff/login",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#14120e",
    theme_color: "#14120e",
    categories: ["business", "travel"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Front desk", url: "/staff/front-desk" },
      { name: "Housekeeping", url: "/staff/housekeeping" },
      { name: "Restaurant & bar", url: "/staff/pos" },
    ],
  };
}
