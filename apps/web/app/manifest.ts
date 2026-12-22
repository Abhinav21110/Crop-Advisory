import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CropCare",
    short_name: "CropCare",
    description:
      "Field notes that stay on your device and sync when connected.",
    start_url: "/account",
    scope: "/",
    display: "standalone",
    background_color: "#f6f8f5",
    theme_color: "#283f33",
    icons: [
      { src: "/icons/icon192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
