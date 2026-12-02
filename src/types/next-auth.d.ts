import type { AppRole } from "@/lib/auth/permissions";
import "next-auth";
import "next-auth/jwt";

/** Champs ajoutés à la session et au JWT Auth.js. */
declare module "next-auth" {
  interface User {
    role: AppRole;
    firstName: string;
    lastName: string;
  }
  interface Session {
    user: {
      id: string;
      email: string;
      role: AppRole;
      firstName: string;
      lastName: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: AppRole;
    firstName: string;
    lastName: string;
    /** Horodatage (ms) de la dernière resynchronisation avec la base. */
    syncedAt: number;
  }
}
