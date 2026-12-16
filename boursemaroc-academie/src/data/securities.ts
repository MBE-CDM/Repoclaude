import type { FictionalSecurity } from './types';

/**
 * Sociétés ENTIÈREMENT FICTIVES : aucun lien avec des titres réellement cotés.
 * Utiliser des noms inventés évite toute recommandation d'achat ou de vente d'un titre réel.
 */
export const SECURITIES: FictionalSecurity[] = [
  { ticker: 'ATB', name: 'Atlas Banque', sector: 'Banques', basePrice: 197, volatility: 0.012 },
  { ticker: 'OCB', name: 'Océan Crédit', sector: 'Banques', basePrice: 312, volatility: 0.011 },
  { ticker: 'MTC', name: 'Maghreb Télécom', sector: 'Télécoms', basePrice: 99.5, volatility: 0.009 },
  { ticker: 'SCM', name: 'Souss Ciments', sector: 'BTP', basePrice: 228.5, volatility: 0.016 },
  { ticker: 'RFB', name: 'Rif Bâtiment', sector: 'BTP', basePrice: 74.2, volatility: 0.021 },
  { ticker: 'ASR', name: 'Argane Assurances', sector: 'Assurances', basePrice: 248.9, volatility: 0.01 },
  { ticker: 'SDM', name: 'Sahara Distribution', sector: 'Distribution', basePrice: 135.4, volatility: 0.014 },
  { ticker: 'NRG', name: 'Noor Énergie', sector: 'Énergie', basePrice: 410, volatility: 0.018 },
];

export const STARTING_CASH = 100_000;
/** Frais simulés à but pédagogique : commission, taxe de bourse et dépositaire, TVA incluse. */
export const SIMULATED_FEE_RATE = 0.006;
