import type { IndicateursMarge, ModeConso, Role } from '@gustosys/shared';

export interface Utilisateur {
  id: number;
  nom: string;
  role: Role;
}

export interface Etablissement {
  raisonSociale: string;
  adresse: string;
  codePostal: string;
  ville: string;
  siret: string;
  tvaIntracom: string;
  telephone: string | null;
  piedTicket: string;
  plafondTitreRestoCents: number;
  foodCostCibleBp: number;
  foodCostAlerteBp: number;
  coefCibleCentiemes: number;
  commissionLivraisonBp: number;
}

export interface Categorie {
  id: number;
  nom: string;
  ordre: number;
  couleur: string;
  actif: boolean;
}

export interface ProduitCatalogue {
  id: number;
  nom: string;
  categorieId: number;
  categorie: string;
  prixTtcCents: number;
  tvaSurPlaceBp: number;
  tvaEmporterBp: number;
  couleur: string;
  photoUrl: string | null;
  ordre: number;
  actif: boolean;
  estFormule: boolean;
  recette: { ingredientId: number; nom: string; unite: string; quantiteMilli: number; emporterSeulement: boolean; prixUnitaireHtCents: number }[];
  supplements: { id: number; nom: string; prixTtcCents: number; ingredientId: number | null; quantiteMilli: number }[];
  groupesOptions: { groupeId: number; nom: string; nbChoix: number; choix: { id: number; nom: string; ingredientId: number | null; quantiteMilli: number }[] }[];
  etapes: { id: number; libelle: string; produitIds: number[] }[];
  disponibleSurPlace: boolean;
  disponibleEmporter: boolean;
  coutMatiereCents: number;
  marge: IndicateursMarge;
}

export interface Catalogue {
  categories: Categorie[];
  produits: ProduitCatalogue[];
  stocks: Record<string, number>;
  etablissement: Etablissement;
  genereLe: string;
}

export interface SessionCaisse {
  id: number;
  dateJour: string;
  ouvertAt: string;
  fondCaisseCents: number;
}

export interface LigneTicketApi {
  id: number;
  produitId: number;
  libelle: string;
  quantite: number;
  prixUnitaireTtcCents: number;
  tauxBp: number;
  remiseCents: number;
  totalTtcCents: number;
  totalHtCents: number;
  totalTvaCents: number;
  commentaire: string | null;
  detailsJson: string;
}

export interface TicketApi {
  id: number;
  sequence: number;
  numeroJour: number;
  numeroProvisoire: string | null;
  dateJour: string;
  type: 'VENTE' | 'ANNULATION';
  modeConso: ModeConso;
  sousTotalTtcCents: number;
  remiseCents: number;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  motifAnnulation: string | null;
  creeHorsLigne: boolean;
  creeLocalAt: string;
  hash: string;
  serveur: { id?: number; nom: string };
  lignes: LigneTicketApi[];
  paiements: { mode: string; montantCents: number; recuCents: number | null; renduCents: number | null }[];
  ventilationTva: { tauxBp: number; baseHtCents: number; tvaCents: number; ttcCents: number }[];
  ticketAnnule?: { id: number; numeroJour: number; dateJour: string } | null;
  annulation?: { id: number; numeroJour?: number } | null;
}
