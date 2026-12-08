import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NIDO Playroom & Coffee",
    short_name: "Nido",
    description: "Cafetería, playroom y celebraciones en familia.",
    start_url: "/es",
    display: "standalone",
    background_color: "#faf6ef",
    theme_color: "#40553d",
    icons: [
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
