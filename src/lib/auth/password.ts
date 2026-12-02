import bcrypt from "bcryptjs";

/** Coût bcrypt : 12 ≈ 250 ms par hash, bon compromis sécurité / latence. */
const BCRYPT_COST = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Hash factice comparé quand l'email n'existe pas, pour que le temps de réponse
 * soit identique (évite de deviner quels emails ont un compte).
 */
export const DUMMY_HASH = "$2b$12$qSSZXGGti6/IIyYfOe21/u0H1eElfNYzLMcwDL34lPs4c3uQAFkdK";
