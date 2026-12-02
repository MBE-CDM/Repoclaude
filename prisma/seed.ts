/**
 * Script de seed — données de démonstration.
 *   npx prisma db seed
 *
 * Crée : 1 admin, 1 manager, 2 clients, 6 catégories, 20 produits avec
 * variantes (taille × couleur) et stock, les paramètres globaux et 2 codes promo.
 * Le script est idempotent : il vide les tables avant de les remplir.
 *
 * Les images sont des visuels SVG générés localement (public/images/seed)
 * afin que le projet fonctionne sans dépendance réseau.
 */
import { PrismaClient, Gender, Role, Size, PromotionType, OrderStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

// -----------------------------------------------------------------------------
// Données de référence
// -----------------------------------------------------------------------------

const COLORS: Record<string, string> = {
  Noir: "#111111",
  Blanc: "#F7F4EE",
  Gris: "#A39E96",
  Marine: "#1E3A5F",
  Beige: "#D6C3A5",
  Kaki: "#6B6B3A",
  Bordeaux: "#7A1F2B",
  Terracotta: "#C0603A",
  "Bleu ciel": "#9CC3E6",
  Rose: "#E8B4BC",
  Vert: "#3F6B4F",
  Denim: "#3B5B85",
};

type CategorySeed = { key: string; name: string; slug: string; gender: Gender };

const CATEGORIES: CategorySeed[] = [
  { key: "h-tshirts", name: "T-shirts", slug: "homme-t-shirts", gender: Gender.HOMME },
  { key: "h-pantalons", name: "Pantalons", slug: "homme-pantalons", gender: Gender.HOMME },
  { key: "h-vestes", name: "Vestes", slug: "homme-vestes", gender: Gender.HOMME },
  { key: "f-robes", name: "Robes", slug: "femme-robes", gender: Gender.FEMME },
  { key: "f-tops", name: "Tops", slug: "femme-tops", gender: Gender.FEMME },
  { key: "f-pantalons", name: "Pantalons", slug: "femme-pantalons", gender: Gender.FEMME },
];

type ProductSeed = {
  name: string;
  category: string;
  description: string;
  price: number; // MAD TTC
  salePrice?: number; // MAD TTC
  colors: string[];
  sizes: Size[];
  featured?: boolean;
};

const ALL: Size[] = [Size.XS, Size.S, Size.M, Size.L, Size.XL, Size.XXL];
const MEN: Size[] = [Size.S, Size.M, Size.L, Size.XL, Size.XXL];
const WOMEN: Size[] = [Size.XS, Size.S, Size.M, Size.L, Size.XL];

const PRODUCTS: ProductSeed[] = [
  // --- Homme : T-shirts (4)
  {
    name: "T-shirt Essentiel Coton Bio",
    category: "h-tshirts",
    price: 149,
    colors: ["Blanc", "Noir", "Marine"],
    sizes: MEN,
    featured: true,
    description:
      "Le basique indispensable : coton biologique 180 g/m², coupe droite, col rond renforcé. Doux, respirant et résistant au lavage.",
  },
  {
    name: "T-shirt Col V Slub",
    category: "h-tshirts",
    price: 169,
    salePrice: 129,
    colors: ["Gris", "Kaki"],
    sizes: MEN,
    description:
      "Jersey flammé à l'aspect légèrement texturé, col V discret. Idéal sous une veste ou seul l'été.",
  },
  {
    name: "Polo Piqué Classique",
    category: "h-tshirts",
    price: 259,
    colors: ["Marine", "Blanc", "Bordeaux"],
    sizes: MEN,
    featured: true,
    description:
      "Polo en maille piquée 100 % coton, patte de boutonnage à deux boutons et bords côtes. Élégant au quotidien.",
  },
  {
    name: "T-shirt Oversize Lourd",
    category: "h-tshirts",
    price: 199,
    salePrice: 159,
    colors: ["Noir", "Beige"],
    sizes: MEN,
    description: "Coupe ample et épaules tombantes, coton épais 240 g/m² pour un tombé structuré.",
  },

  // --- Homme : Pantalons (3)
  {
    name: "Chino Slim Stretch",
    category: "h-pantalons",
    price: 349,
    colors: ["Beige", "Marine", "Kaki"],
    sizes: MEN,
    featured: true,
    description:
      "Chino en sergé de coton stretch, coupe slim confortable. Se porte aussi bien au bureau qu'en week-end.",
  },
  {
    name: "Jean Droit Brut",
    category: "h-pantalons",
    price: 399,
    salePrice: 319,
    colors: ["Denim", "Noir"],
    sizes: MEN,
    description: "Denim 12 oz légèrement stretch, coupe droite intemporelle, cinq poches.",
  },
  {
    name: "Jogger Molleton",
    category: "h-pantalons",
    price: 249,
    colors: ["Gris", "Noir"],
    sizes: MEN,
    description:
      "Pantalon de détente en molleton gratté, taille élastiquée avec cordon, chevilles resserrées.",
  },

  // --- Homme : Vestes (3)
  {
    name: "Surchemise en Velours",
    category: "h-vestes",
    price: 499,
    colors: ["Kaki", "Terracotta"],
    sizes: MEN,
    description:
      "Surchemise en velours côtelé, deux poches poitrine. Une couche intermédiaire parfaite à la mi-saison.",
  },
  {
    name: "Veste en Jean Classique",
    category: "h-vestes",
    price: 549,
    salePrice: 439,
    colors: ["Denim"],
    sizes: MEN,
    featured: true,
    description:
      "La veste en jean intemporelle : denim rigide, boutons métalliques, coupe légèrement courte.",
  },
  {
    name: "Doudoune Légère Sans Manches",
    category: "h-vestes",
    price: 599,
    colors: ["Marine", "Noir"],
    sizes: MEN,
    description: "Gilet matelassé ultraléger et compressible, idéal pour les matinées fraîches.",
  },

  // --- Femme : Robes (4)
  {
    name: "Robe Chemise en Lin",
    category: "f-robes",
    price: 459,
    colors: ["Blanc", "Beige", "Bleu ciel"],
    sizes: WOMEN,
    featured: true,
    description:
      "Robe chemise mi-longue en lin lavé, ceinture à nouer. Fraîche et élégante pour les journées chaudes.",
  },
  {
    name: "Robe Midi Fleurie",
    category: "f-robes",
    price: 429,
    salePrice: 299,
    colors: ["Rose", "Bordeaux"],
    sizes: WOMEN,
    description: "Robe fluide en viscose imprimée, manches courtes et jupe évasée. Légère et confortable.",
  },
  {
    name: "Robe Pull en Maille",
    category: "f-robes",
    price: 389,
    colors: ["Gris", "Noir"],
    sizes: WOMEN,
    description: "Robe en maille côtelée douce, col montant, coupe près du corps. Le cocooning chic.",
  },
  {
    name: "Robe T-shirt Coton",
    category: "f-robes",
    price: 219,
    colors: ["Noir", "Kaki", "Blanc"],
    sizes: ALL,
    description: "La robe facile du quotidien : jersey de coton, coupe droite, longueur genou.",
  },

  // --- Femme : Tops (3)
  {
    name: "Blouse Fluide Col Lavallière",
    category: "f-tops",
    price: 289,
    salePrice: 229,
    colors: ["Blanc", "Terracotta"],
    sizes: WOMEN,
    featured: true,
    description: "Blouse en crêpe fluide avec lavallière amovible. Se porte rentrée ou sur un jean.",
  },
  {
    name: "Top Côtelé Débardeur",
    category: "f-tops",
    price: 119,
    colors: ["Noir", "Blanc", "Beige"],
    sizes: ALL,
    description: "Débardeur ajusté en maille côtelée stretch. Une base idéale pour toutes les tenues.",
  },
  {
    name: "Chemise Oversize Rayée",
    category: "f-tops",
    price: 279,
    colors: ["Bleu ciel", "Blanc"],
    sizes: WOMEN,
    description: "Chemise ample en popeline de coton rayée, manches longues retroussables.",
  },

  // --- Femme : Pantalons (3)
  {
    name: "Pantalon Large Taille Haute",
    category: "f-pantalons",
    price: 369,
    colors: ["Noir", "Beige"],
    sizes: WOMEN,
    featured: true,
    description:
      "Pantalon à jambes larges et taille haute, plis marqués. Allonge la silhouette avec élégance.",
  },
  {
    name: "Jean Mom Fit",
    category: "f-pantalons",
    price: 379,
    salePrice: 299,
    colors: ["Denim", "Bleu ciel"],
    sizes: WOMEN,
    description: "Jean taille haute coupe mom, jambe légèrement fuselée, denim 100 % coton.",
  },
  {
    name: "Pantalon Fluide en Lin",
    category: "f-pantalons",
    price: 339,
    colors: ["Blanc", "Vert", "Terracotta"],
    sizes: WOMEN,
    description: "Pantalon en lin et viscose, taille élastiquée et cordon. Confort absolu par temps chaud.",
  },
];

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Petit générateur pseudo-aléatoire déterministe (seed reproductible). */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);

/** Silhouettes vectorielles (viewBox 800×1000) par type de vêtement. */
const SHAPES: Record<string, string> = {
  top: "M250 250 L332 214 Q400 262 468 214 L550 250 L652 352 L590 412 L542 372 L542 780 L258 780 L258 372 L210 412 L148 352 Z",
  pants: "M282 210 L518 210 L552 800 L432 800 L400 410 L368 800 L248 800 Z",
  dress: "M334 200 Q400 236 466 200 L488 318 L458 420 L592 820 L208 820 L342 420 L312 318 Z",
  jacket:
    "M252 232 L344 206 L400 300 L456 206 L548 232 L632 330 L664 712 L594 722 L562 404 L558 790 L242 790 L238 404 L206 722 L136 712 L168 330 Z",
};
const SHAPE_BY_CATEGORY: Record<string, keyof typeof SHAPES> = {
  "h-tshirts": "top",
  "h-pantalons": "pants",
  "h-vestes": "jacket",
  "f-robes": "dress",
  "f-tops": "top",
  "f-pantalons": "pants",
};

/** Visuel « studio » : fond sable, ombre portée douce, silhouette dans la couleur. */
function productSvg(category: string, hex: string, variant: number): string {
  const shape = SHAPES[SHAPE_BY_CATEGORY[category] ?? "top"];
  const bg = variant % 2 === 0 ? "#E8E0D2" : "#EFE9DF";
  const light = parseInt(hex.slice(1, 3), 16) > 200;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
  <defs>
    <radialGradient id="g" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
    <linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
    <filter id="b"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <rect width="800" height="1000" fill="${bg}"/>
  <rect width="800" height="1000" fill="url(#g)"/>
  <ellipse cx="400" cy="860" rx="230" ry="26" fill="#000" opacity=".10" filter="url(#b)"/>
  <path d="${shape}" fill="${hex}" ${light ? 'stroke="#CFC4B2" stroke-width="2"' : ""}/>
  <path d="${shape}" fill="url(#s)"/>
</svg>`;
}

const IMAGE_DIR = path.join(process.cwd(), "public", "images", "seed");

function ensureImage(slug: string, category: string, color: string, position: number): string {
  const file = `${slug}-${slugify(color)}.svg`;
  const full = path.join(IMAGE_DIR, file);
  if (!fs.existsSync(full)) fs.writeFileSync(full, productSvg(category, COLORS[color]!, position));
  return `/images/seed/${file}`;
}

// -----------------------------------------------------------------------------
// Seed
// -----------------------------------------------------------------------------

async function main() {
  console.log("🌱 Seed en cours…");
  fs.mkdirSync(IMAGE_DIR, { recursive: true });

  // Nettoyage (ordre respectant les clés étrangères)
  await prisma.$transaction([
    prisma.payment.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.cartItem.deleteMany(),
    prisma.cart.deleteMany(),
    prisma.promotion.deleteMany(),
    prisma.productVariant.deleteMany(),
    prisma.productImage.deleteMany(),
    prisma.product.deleteMany(),
    prisma.category.deleteMany(),
    prisma.address.deleteMany(),
    prisma.passwordResetToken.deleteMany(),
    prisma.loginAttempt.deleteMany(),
    prisma.user.deleteMany(),
    prisma.setting.deleteMany(),
  ]);

  // --- Utilisateurs -----------------------------------------------------------
  const adminPwd = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD ?? "Admin123!", 12);
  const defaultPwd = await bcrypt.hash(process.env.SEED_DEFAULT_PASSWORD ?? "Client123!", 12);

  await prisma.user.create({
    data: {
      email: "admin@boutique.ma",
      password: adminPwd,
      firstName: "Amine",
      lastName: "Admin",
      role: Role.ADMIN,
      phone: "+212600000001",
    },
  });
  await prisma.user.create({
    data: {
      email: "manager@boutique.ma",
      password: defaultPwd,
      firstName: "Salma",
      lastName: "Manager",
      role: Role.MANAGER,
      phone: "+212600000002",
    },
  });
  await prisma.user.create({
    data: {
      email: "yasmine@example.com",
      password: defaultPwd,
      firstName: "Yasmine",
      lastName: "Alaoui",
      phone: "+212611223344",
      addresses: {
        create: {
          label: "Maison",
          fullName: "Yasmine Alaoui",
          line1: "12 rue Ibn Battouta",
          city: "Casablanca",
          postalCode: "20250",
          country: "MA",
          isDefault: true,
        },
      },
    },
  });
  await prisma.user.create({
    data: {
      email: "julien@example.com",
      password: defaultPwd,
      firstName: "Julien",
      lastName: "Martin",
      phone: "+33612345678",
      addresses: {
        create: {
          label: "Domicile",
          fullName: "Julien Martin",
          line1: "8 avenue des Ternes",
          city: "Paris",
          postalCode: "75017",
          country: "FR",
          isDefault: true,
        },
      },
    },
  });

  // --- Catégories -------------------------------------------------------------
  const categoryIds: Record<string, string> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const created = await prisma.category.create({
      data: { name: c.name, slug: c.slug, gender: c.gender, position: i },
    });
    categoryIds[c.key] = created.id;
  }

  // --- Produits & variantes ---------------------------------------------------
  let variantCount = 0;
  for (const [i, p] of PRODUCTS.entries()) {
    const slug = slugify(p.name);
    const createdAt = new Date(Date.now() - (PRODUCTS.length - i) * 24 * 3600 * 1000);

    const variants = p.colors.flatMap((color) =>
      p.sizes.map((size) => {
        // ~15 % des variantes en rupture pour tester l'affichage grisé
        const stock = rand() < 0.15 ? 0 : Math.floor(rand() * 25) + 1;
        return {
          size,
          color,
          colorHex: COLORS[color],
          sku: `${slug
            .split("-")
            .map((w) => w[0])
            .join("")
            .toUpperCase()}-${String(i + 1).padStart(3, "0")}-${slugify(color).slice(0, 3).toUpperCase()}-${size}`,
          stock,
        };
      }),
    );
    variantCount += variants.length;

    await prisma.product.create({
      data: {
        name: p.name,
        slug,
        description: p.description,
        price: p.price * 100,
        salePrice: p.salePrice ? p.salePrice * 100 : null,
        categoryId: categoryIds[p.category],
        featured: p.featured ?? false,
        createdAt,
        images: {
          create: p.colors.map((color, position) => ({
            url: ensureImage(slug, p.category, color, position),
            alt: `${p.name} — ${color}`,
            position,
          })),
        },
        variants: { create: variants },
      },
    });
  }

  // --- Paramètres & promotions -----------------------------------------------
  await prisma.setting.create({ data: { id: "global" } });

  const now = new Date();
  const in90Days = new Date(now.getTime() + 90 * 24 * 3600 * 1000);
  await prisma.promotion.createMany({
    data: [
      {
        code: "BIENVENUE10",
        type: PromotionType.POURCENTAGE,
        value: 10,
        startsAt: now,
        endsAt: in90Days,
        minAmount: null,
        maxUses: null,
      },
      {
        code: "ETE50",
        type: PromotionType.MONTANT_FIXE,
        value: 5000,
        startsAt: now,
        endsAt: in90Days,
        minAmount: 40000,
        maxUses: 100,
      },
    ],
  });

  // --- Commandes de démonstration (tableau de bord, écrans commandes) -------
  const orderCount = await seedOrders();

  // Un produit entièrement en rupture, pour l'indicateur du tableau de bord
  await prisma.productVariant.updateMany({
    where: { product: { slug: "doudoune-legere-sans-manches" } },
    data: { stock: 0 },
  });

  console.log(
    `✅ Seed terminé : 4 utilisateurs, ${CATEGORIES.length} catégories, ${PRODUCTS.length} produits, ${variantCount} variantes, 2 codes promo, ${orderCount} commandes.`,
  );
}

/**
 * ~24 commandes réparties sur 30 jours (clients et invités, tous statuts).
 * Le stock n'est pas décrémenté ici : ce sont des données d'historique.
 */
async function seedOrders(): Promise<number> {
  const clients = await prisma.user.findMany({ where: { role: Role.CLIENT }, include: { addresses: true } });
  const variants = await prisma.productVariant.findMany({ include: { product: true } });
  const guests = [
    {
      email: "karim.b@example.com",
      name: "Karim Bennani",
      city: "Rabat",
      postal: "10000",
      country: "MA",
      line1: "5 avenue Mohammed V",
    },
    {
      email: "sara.l@example.com",
      name: "Sara Lahlou",
      city: "Marrakech",
      postal: "40000",
      country: "MA",
      line1: "21 rue de la Liberté",
    },
    {
      email: "emma.d@example.com",
      name: "Emma Dubois",
      city: "Lyon",
      postal: "69002",
      country: "FR",
      line1: "3 quai Saint-Antoine",
    },
  ];
  // Statuts : les plus anciennes sont livrées, les récentes payées / en attente
  const plan: OrderStatus[] = [
    "LIVREE",
    "LIVREE",
    "LIVREE",
    "LIVREE",
    "REMBOURSEE",
    "LIVREE",
    "LIVREE",
    "ANNULEE",
    "LIVREE",
    "EXPEDIEE",
    "LIVREE",
    "EXPEDIEE",
    "EXPEDIEE",
    "PAYEE",
    "EXPEDIEE",
    "PAYEE",
    "ANNULEE",
    "PAYEE",
    "PAYEE",
    "EN_ATTENTE",
    "PAYEE",
    "PAYEE",
    "EN_ATTENTE",
    "PAYEE",
  ];
  const DAY = 24 * 3600 * 1000;
  for (const [i, status] of plan.entries()) {
    // Les 4 dernières commandes sont passées aujourd'hui
    const daysAgo =
      i >= plan.length - 4 ? 0 : Math.round(((plan.length - 4 - i) / (plan.length - 4)) * 29) + 1;
    const createdAt = new Date(Date.now() - daysAgo * DAY - Math.floor(rand() * 8) * 3600 * 1000);
    const lines = Array.from(
      { length: 1 + Math.floor(rand() * 3) },
      () => variants[Math.floor(rand() * variants.length)]!,
    );
    const unique = [...new Map(lines.map((v) => [v.id, v])).values()];
    const items = unique.map((v) => ({
      variantId: v.id,
      quantity: 1 + Math.floor(rand() * 2),
      unitPrice: v.product.salePrice ?? v.product.price,
      productName: v.product.name,
      size: v.size,
      color: v.color,
      sku: v.sku,
    }));
    const subtotal = items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
    const shippingFee = subtotal >= 50000 ? 0 : 3000;
    const total = subtotal + shippingFee;

    const client = i % 3 !== 2 ? clients[i % clients.length] : undefined;
    const guest = guests[i % guests.length]!;
    const address = client?.addresses[0];
    const paid = status !== "EN_ATTENTE" && status !== "ANNULEE";

    await prisma.order.create({
      data: {
        number: `CMD-${createdAt.toISOString().slice(0, 10).replace(/-/g, "")}-${String(i + 1).padStart(4, "0")}`,
        userId: client?.id,
        email: client?.email ?? guest.email,
        phone: client?.phone,
        shippingFullName: address?.fullName ?? guest.name,
        shippingLine1: address?.line1 ?? guest.line1,
        shippingCity: address?.city ?? guest.city,
        shippingPostalCode: address?.postalCode ?? guest.postal,
        shippingCountry: address?.country ?? guest.country,
        subtotal,
        shippingFee,
        total,
        status,
        paidAt: paid ? createdAt : null,
        stockDecrementedAt: paid ? createdAt : null,
        restockedAt: status === "REMBOURSEE" ? new Date(createdAt.getTime() + 3 * DAY) : null,
        createdAt,
        items: { create: items },
        payments: paid
          ? {
              create: {
                gateway: "CMI",
                transactionId: `SEED-${i + 1}`,
                status: status === "REMBOURSEE" ? "REMBOURSE" : "REUSSI",
                amount: total,
                rawResponse: { seed: true, ProcReturnCode: "00", Response: "Approved" },
                createdAt,
              },
            }
          : undefined,
      },
    });
  }
  return plan.length;
}

main()
  .catch((e) => {
    console.error("❌ Erreur de seed :", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
