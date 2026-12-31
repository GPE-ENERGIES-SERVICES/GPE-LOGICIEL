import type { MetadataRoute } from "next";

import { PRODUCT_NAME } from "@/lib/brand";

/** Added to the home screen of a phone, the application opens on its own, without the bar of the browser. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PRODUCT_NAME,
    short_name: "GPE",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#26408f",
    icons: [{ src: "/app-icon.png", sizes: "512x512", type: "image/png" }],
  };
}
