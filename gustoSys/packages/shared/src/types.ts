export const ROLES = ['ADMIN', 'MANAGER', 'SERVEUR', 'PREPARATEUR'] as const;
export type Role = (typeof ROLES)[number];
export const LIBELLES_ROLE: Record<Role, string> = { ADMIN: 'Administrateur', MANAGER: 'Manager', SERVEUR: 'Serveur', PREPARATEUR: 'Préparateur' };

export const MODES_CONSO = ['SUR_PLACE', 'EMPORTER', 'LIVRAISON'] as const;
export type ModeConso = (typeof MODES_CONSO)[number];
export const LIBELLES_MODE_CONSO: Record<ModeConso, string> = {
  SUR_PLACE: 'Sur place',
  EMPORTER: 'À emporter',
  LIVRAISON: 'Livraison',
};

export const MODES_PAIEMENT = ['ESPECES', 'CB', 'TITRE_RESTAURANT'] as const;
export type ModePaiement = (typeof MODES_PAIEMENT)[number];
export const LIBELLES_PAIEMENT: Record<ModePaiement, string> = {
  ESPECES: 'Espèces',
  CB: 'Carte bancaire',
  TITRE_RESTAURANT: 'Titre-restaurant',
};

export const UNITES = ['KG', 'L', 'PIECE'] as const;
export type Unite = (typeof UNITES)[number];
export const LIBELLES_UNITE: Record<Unite, string> = { KG: 'kg', L: 'L', PIECE: 'pièce' };

export const TYPES_MOUVEMENT = ['VENTE', 'ANNULATION', 'ENTREE', 'INVENTAIRE', 'PERTE'] as const;
export type TypeMouvement = (typeof TYPES_MOUVEMENT)[number];

export const CATEGORIES_CHARGE = [
  'LOYER', 'ENERGIE', 'SALAIRES', 'URSSAF', 'ASSURANCE', 'COMPTABLE', 'TPE', 'INTERNET',
  'EMBALLAGES', 'LIVRAISON', 'MATIERE', 'AUTRE',
] as const;
export type CategorieCharge = (typeof CATEGORIES_CHARGE)[number];
export const LIBELLES_CATEGORIE_CHARGE: Record<CategorieCharge, string> = {
  LOYER: 'Loyer',
  ENERGIE: 'Électricité / gaz',
  SALAIRES: 'Salaires',
  URSSAF: 'Charges sociales (URSSAF)',
  ASSURANCE: 'Assurance',
  COMPTABLE: 'Expert-comptable',
  TPE: 'TPE + logiciel',
  INTERNET: 'Internet / téléphone',
  EMBALLAGES: 'Emballages',
  LIVRAISON: 'Commission livraison',
  MATIERE: 'Achats matière',
  AUTRE: 'Autre',
};
export const PERIODICITES = ['PONCTUELLE', 'MENSUELLE', 'ANNUELLE'] as const;
export type Periodicite = (typeof PERIODICITES)[number];

export const ACTIONS_AUDIT = [
  'CONNEXION', 'ECHEC_CONNEXION', 'OUVERTURE_CAISSE', 'CLOTURE', 'ANNULATION', 'REMISE',
  'OUVERTURE_TIROIR', 'MODIF_PRIX', 'MODIF_PRODUIT', 'MODIF_UTILISATEUR', 'MODIF_PARAMETRES',
  'MOUVEMENT_STOCK', 'EXPORT', 'REIMPRESSION', 'SYNCHRO_HORS_LIGNE',
] as const;
export type ActionAudit = (typeof ACTIONS_AUDIT)[number];

/** Permissions par rôle (utilisées par l'API et l'interface). */
export const PERMISSIONS = {
  caisse: ['ADMIN', 'MANAGER', 'SERVEUR'],
  remise: ['ADMIN', 'MANAGER'],
  annulation: ['ADMIN', 'MANAGER'],
  stockLecture: ['ADMIN', 'MANAGER', 'SERVEUR'],
  stockEcriture: ['ADMIN', 'MANAGER'],
  cloture: ['ADMIN', 'MANAGER'],
  statistiques: ['ADMIN', 'MANAGER'],
  charges: ['ADMIN', 'MANAGER'],
  catalogue: ['ADMIN', 'MANAGER'],
  utilisateurs: ['ADMIN'],
  parametres: ['ADMIN'],
  conformite: ['ADMIN', 'MANAGER'],
  /** Écrans pizzaiolo / sandwichs : voir les commandes et les faire avancer. */
  preparation: ['ADMIN', 'MANAGER', 'SERVEUR', 'PREPARATEUR'],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export function aPermission(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
