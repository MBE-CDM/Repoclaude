/**
 * Configuration Next.js.
 * - Server Actions : envoi d'images jusqu'à 25 Mo par requête (plusieurs fichiers).
 * - Images distantes : domaine du stockage S3/Cloudinary en production.
 */
const remotePatterns = [];
if (process.env.S3_PUBLIC_URL) {
  const url = new URL(process.env.S3_PUBLIC_URL);
  remotePatterns.push({ protocol: url.protocol.replace(":", ""), hostname: url.hostname });
}
remotePatterns.push({ protocol: "https", hostname: "res.cloudinary.com" });
remotePatterns.push({ protocol: "https", hostname: "images.unsplash.com" });

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "25mb" },
  },
  // Boutique homme : l'ancien univers « Femme » renvoie vers la collection
  async redirects() {
    return [
      { source: "/femme", destination: "/homme", permanent: false },
      { source: "/femme/:path*", destination: "/homme", permanent: false },
    ];
  },
  images: {
    remotePatterns,
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
