import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/constants";

// PWA manifest so the app installs to the home screen on iOS/Android.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "משחק הניחושים של החבר'ה",
    start_url: "/today",
    display: "standalone",
    background_color: "#0a0e1f",
    theme_color: "#0a0e1f",
    dir: "rtl",
    lang: "he",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
