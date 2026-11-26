/** Catalogue des codes d'erreur FIMP01 (fiche § 9). */
export const CODES = {
  E001: { niveau: 'Extraction', cause: 'Infocentre non chargé, indisponible ou erreur SQL', exit: 10 },
  E002: { niveau: 'Extraction', cause: 'Extraction sans ligne', exit: 11 },
  E003: { niveau: 'Ligne', cause: 'Champ obligatoire absent ou structure non conforme', exit: 0 },
  E004: { niveau: 'Ligne', cause: 'Valeur absente d\'une table de correspondance', exit: 0 },
  E005: { niveau: 'Fichier', cause: 'Échec de génération du fichier', exit: 12 },
  E006: { niveau: 'Fichier', cause: 'SFTP du Hub indisponible ou dépôt refusé', exit: 13 },
  E007: { niveau: 'Hub', cause: 'Lignes rejetées par le Hub', exit: 14 },
} as const;

export type ErrorCode = keyof typeof CODES;
export const fullCode = (c: ErrorCode) => `FIMP01-${c}`;

/** Erreur technique arrêtant le job (les erreurs de ligne E003/E004 sont des anomalies, pas des exceptions). */
export class FimpError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly cause?: unknown) {
    super(`${fullCode(code)} – ${message}`);
  }
  get exitCode() { return CODES[this.code].exit; }
}

export class ConfigError extends Error {
  readonly exitCode = 2;
}
