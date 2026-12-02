import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Rabeas Rezepte", short_name: "Rabeas Rezepte", lang: "de", start_url: "/", display: "standalone", background_color: "#f8f5ef", theme_color: "#356b58", icons: [{ src: "/groceries/basket.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}
