import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/compte", "/panier", "/commande", "/recherche", "/design"],
    },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
