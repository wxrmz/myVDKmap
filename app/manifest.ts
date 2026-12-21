import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Мой дом. Владивосток",
    short_name: "Мой дом",
    description: "Карта Владивостока для жителей: проблемы двора и дома, ремонты и отключения рядом, квитанции ЖКХ простыми словами.",
    lang: "ru",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f6f7",
    theme_color: "#f6f6f7",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png" },
    ],
  };
}
