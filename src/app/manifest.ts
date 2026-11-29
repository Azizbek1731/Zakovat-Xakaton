import type { MetadataRoute } from "next";

/** Lets families add NeuroAI to the phone's home screen and open it full screen, like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NeuroAI — nutqni uyda tiklash",
    short_name: "NeuroAI",
    description: "Insultdan keyingi afaziya uchun oʻzbek tilidagi AI reabilitatsiya hamrohi.",
    lang: "uz",
    start_url: "/panel",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f5fa",
    theme_color: "#ffffff",
    categories: ["health", "medical"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nutq mashqlari", url: "/bemor", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Yuz mashqlari", url: "/yuz", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "AI hamroh", url: "/hamroh", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
