import type { Fimp01Config } from './config.js';
import type { ErrorCode } from './errors.js';

/**
 * Contrat CI-IMP-A : colonnes (alias) attendues en sortie de la requête d'extraction.
 * Champs STAPCNT lus par le flux + référentiels contrat et tiers joints sur NUMCNT.
 */
export const SOURCE_COLUMNS = [
  'CODSOC', 'NUMCNT', 'DATECH', 'NUMECH', 'CODDEV', 'MNTIMP', 'MNTREG', 'RSTRGL', 'DATIMP', 'TYPECH', 'ATYPEC', 'DATEXT',
  'DOSSIER', 'CODE_PRODUIT', 'CODE_AGENT', 'AGENCE_ORIGINE', 'DATE_SIGNATURE', 'RIB_PRELEVEMENT',
  'NATURE_PERSONNE', 'NOM', 'PRENOM', 'RAISON_SOCIALE', 'CIN', 'RC', 'CENTRE_RC', 'EMAIL', 'TELEPHONE', 'RIB_PRINCIPAL',
] as const;
/** Colonnes facultatives : expressions portées par une vue Infocentre si elle existe (PO-05). */
export const OPTIONAL_SOURCE_COLUMNS = ['STATUT_IMPAYE', 'NB_JOURS_IMPAYE'] as const;

/** Contrat CI-IMP-B : 27 colonnes nommées + colonne 28 (nom configurable, PO-01), ordre strict. */
export const HUB_COLUMNS_27 = [
  'id_impaye', 'numero_echeance', 'numero_contrat', 'dossier', 'montant_initial_echeance', 'montant_deja_paye', 'montant_restant_du',
  'date_echeance', 'nb_jours_impaye', 'date_premier_impaye', 'statut_impaye', 'type_impaye', 'type_produit',
  'client_nom', 'client_prenom', 'client_rs', 'Client_type', 'client_cin', 'client_rc', 'client_centre_rc',
  'rib_principal_client', 'email', 'telephone', 'code_agent_commercial', 'agence_origine_contrat', 'date_signature_contrat', 'rib',
] as const;

export const hubHeader = (cfg: Pick<Fimp01Config, 'colonne28'>) => [...HUB_COLUMNS_27, cfg.colonne28.nom];

/** Colonnes obligatoires (O) côté Hub ; les conditionnelles dépendent de Client_type. */
const MANDATORY = HUB_COLUMNS_27.filter(c => !['client_nom', 'client_prenom', 'client_rs', 'client_rc', 'client_centre_rc'].includes(c));
const CONDITIONAL: Record<string, string[]> = {
  PHYSIQUE: ['client_nom', 'client_prenom'],
  MORAL: ['client_rs', 'client_rc', 'client_centre_rc'],
};

export type HubRecord = Record<string, string>;
export interface Anomaly { code: Extract<ErrorCode, 'E003' | 'E004'>; champ: string; message: string; ligne: number; id_impaye: string; numero_echeance: string }
export interface MappedLine { record: HubRecord; anomalies: Anomaly[] }

/* ---------------- Conversions techniques (RT04) ---------------- */

const isBlank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
const str = (v: unknown) => (isBlank(v) ? '' : String(v).trim());

/** Valeur décimale exacte (sans flottant) : mantisse entière et échelle. */
function parseDecimal(v: unknown): { m: bigint; scale: number } {
  let s = typeof v === 'bigint' ? v.toString() : typeof v === 'number' ? v.toFixed(6) : String(v).trim().replace(',', '.');
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) throw new Error(`montant non numérique « ${s} »`);
  const neg = s.startsWith('-');
  s = s.replace(/^[+-]/, '');
  const [i, f = ''] = s.split('.');
  return { m: BigInt(i + f) * (neg ? -1n : 1n), scale: f.length };
}

/** Montant 9(15)V9(3) → centimes (division par le diviseur, arrondi HALF_UP à 2 décimales). */
export function toCentimes(v: unknown, diviseur: number): bigint {
  const pow = Math.round(Math.log10(diviseur));
  if (10 ** pow !== diviseur) throw new Error('montantDiviseur doit être une puissance de 10');
  const { m, scale } = parseDecimal(v);
  const totalScale = scale + pow; // nombre de décimales de m après division
  const shift = totalScale - 2;
  if (shift <= 0) return m * 10n ** BigInt(-shift);
  const div = 10n ** BigInt(shift);
  const abs = m < 0n ? -m : m;
  let q = abs / div;
  if ((abs % div) * 2n >= div) q += 1n; // HALF_UP (au plus loin de zéro)
  return m < 0n ? -q : q;
}

export const formatCentimes = (c: bigint) => {
  const neg = c < 0n, a = neg ? -c : c;
  return `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}`;
};

/** Date AAAAMMJJ (ou Date du pilote) → yyyy-MM-dd ; '' si vide ou nulle. */
export function toIsoDate(v: unknown): string {
  if (isBlank(v)) return '';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) throw new Error('date invalide');
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  }
  const s = String(v).trim().replace(/-/g, '');
  if (/^0+$/.test(s)) return '';
  if (!/^\d{8}$/.test(s)) throw new Error(`date « ${v} » non conforme à AAAAMMJJ`);
  const y = +s.slice(0, 4), m = +s.slice(4, 6), d = +s.slice(6, 8);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) throw new Error(`date « ${v} » inexistante`);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

const daysBetween = (fromIso: string, toIso: string) => Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86400000);
const stripZeros = (v: unknown) => str(v).replace(/^0+(?=\d)/, '');

/* ---------------- Mapping d'une ligne (RT02, RT03, RT05) ---------------- */

export function upperKeys(row: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) o[k.toUpperCase()] = v;
  return o;
}

export function mapLine(raw: Record<string, unknown>, ligne: number, cfg: Fimp01Config): MappedLine {
  const r = upperKeys(raw);
  const anomalies: Anomaly[] = [];
  const t = cfg.transcodification;
  const rec: HubRecord = {};
  const conv = <T>(champ: string, fn: () => T, fallback: T): T => {
    try { return fn(); } catch (e: any) { anomalies.push({ code: 'E003', champ, message: e.message, ligne, id_impaye: '', numero_echeance: '' }); return fallback; }
  };
  const transco = (table: Record<string, string>, code: string, champ: string, libelle: string) => {
    if (!code) return '';
    const v = table[code];
    if (v === undefined) anomalies.push({ code: 'E004', champ, message: `${libelle} « ${code} » absent de la table de correspondance`, ligne, id_impaye: '', numero_echeance: '' });
    return v ?? '';
  };

  const numcnt = stripZeros(r.NUMCNT), numech = stripZeros(r.NUMECH), typech = str(r.TYPECH).toUpperCase();
  const dateEch = conv('DATECH', () => toIsoDate(r.DATECH), '');
  const dateExt = conv('DATEXT', () => toIsoDate(r.DATEXT), '');

  rec.id_impaye = numcnt && numech && typech ? `${numcnt}-${numech}-${typech}` : '';
  rec.numero_echeance = dateEch && numech ? `ECH-${dateEch.slice(0, 4)}-${numech.padStart(4, '0')}` : '';
  rec.numero_contrat = numcnt;
  rec.dossier = str(r.DOSSIER);

  const div = cfg.montantDiviseur;
  const cInit = isBlank(r.MNTIMP) ? undefined : conv('MNTIMP', () => toCentimes(r.MNTIMP, div), undefined);
  const cReg = isBlank(r.MNTREG) ? undefined : conv('MNTREG', () => toCentimes(r.MNTREG, div), undefined);
  const cRest = isBlank(r.RSTRGL) ? undefined : conv('RSTRGL', () => toCentimes(r.RSTRGL, div), undefined);
  rec.montant_initial_echeance = cInit === undefined ? '' : formatCentimes(cInit);
  rec.montant_deja_paye = cReg === undefined ? '' : formatCentimes(cReg);
  rec.montant_restant_du = cRest === undefined ? '' : formatCentimes(cRest);
  rec.date_echeance = dateEch;

  // Expressions d'extraction (§ 7) – reprises de la vue Infocentre si elle les fournit (PO-05).
  rec.nb_jours_impaye = !isBlank(r.NB_JOURS_IMPAYE) ? String(Number(r.NB_JOURS_IMPAYE))
    : dateEch && dateExt ? String(Math.max(0, daysBetween(dateEch, dateExt))) : '';
  rec.date_premier_impaye = conv('DATIMP', () => toIsoDate(r.DATIMP), '');
  rec.statut_impaye = !isBlank(r.STATUT_IMPAYE) ? str(r.STATUT_IMPAYE)
    : cRest === undefined || cReg === undefined ? ''
    : cRest === 0n ? 'PAYE' : cReg > 0n ? 'PARTIEL_PAYE' : 'IMPAYE';

  // Type d'échéance ; pour une déchéance du terme, le type d'origine (ATYPEC) est transcodé.
  const typeSource = typech === 'DDT' ? str(r.ATYPEC).toUpperCase() : typech;
  if (typech === 'DDT' && !typeSource) anomalies.push({ code: 'E003', champ: 'ATYPEC', message: 'ATYPEC absent pour une déchéance du terme', ligne, id_impaye: '', numero_echeance: '' });
  rec.type_impaye = typeSource ? transco(t.typeEcheance, typeSource, 'type_impaye', `Type d'échéance${typech === 'DDT' ? ' avant DDT' : ''}`) : '';
  rec.type_produit = transco(t.produit, str(r.CODE_PRODUIT).toUpperCase(), 'type_produit', 'Code produit');

  const clientType = transco(t.naturePersonne, str(r.NATURE_PERSONNE).toUpperCase(), 'Client_type', 'Nature de personne');
  const physique = clientType === 'PHYSIQUE', moral = clientType === 'MORAL';
  rec.client_nom = moral ? '' : str(r.NOM);
  rec.client_prenom = moral ? '' : str(r.PRENOM);
  rec.client_rs = physique ? '' : str(r.RAISON_SOCIALE);
  rec.Client_type = clientType;
  rec.client_cin = str(r.CIN);
  rec.client_rc = physique ? '' : str(r.RC);
  rec.client_centre_rc = physique ? '' : str(r.CENTRE_RC);
  rec.rib_principal_client = str(r.RIB_PRINCIPAL);
  rec.email = str(r.EMAIL);
  const tel = str(r.TELEPHONE);
  rec.telephone = cfg.telephoneIndicatif && /^0\d{9}$/.test(tel) ? `${cfg.telephoneIndicatif}${tel.slice(1)}` : tel;
  rec.code_agent_commercial = str(r.CODE_AGENT);
  rec.agence_origine_contrat = str(r.AGENCE_ORIGINE);
  rec.date_signature_contrat = conv('DATE_SIGNATURE', () => toIsoDate(r.DATE_SIGNATURE), '');
  rec.rib = str(r.RIB_PRELEVEMENT);
  rec[cfg.colonne28.nom] = cfg.colonne28.valeur;

  // Contrôle de présence des champs obligatoires (oui / non) – aucune correction.
  for (const c of [...MANDATORY, ...(CONDITIONAL[clientType] ?? [])]) {
    if (!rec[c] && !anomalies.some(a => a.champ === c)) anomalies.push({ code: 'E003', champ: c, message: `champ obligatoire ${c} absent`, ligne, id_impaye: '', numero_echeance: '' });
  }
  // Contrôle de la devise (champ « Contrôle » du CI-IMP-A, PO-08) : ligne transmise, anomalie journalisée.
  const devises = cfg.devisesAttendues ?? ['MAD'];
  if (!isBlank(r.CODDEV) && devises.length && !devises.includes(str(r.CODDEV).toUpperCase())) {
    anomalies.push({ code: 'E003', champ: 'CODDEV', message: `devise « ${str(r.CODDEV)} » hors devises attendues (${devises.join(', ')})`, ligne, id_impaye: '', numero_echeance: '' });
  }
  for (const a of anomalies) { a.id_impaye = rec.id_impaye; a.numero_echeance = rec.numero_echeance; }
  return { record: rec, anomalies };
}

/** Vérifie que la requête respecte le contrat CI-IMP-A (colonnes présentes). */
export function checkSourceStructure(columns: string[]): string[] {
  const up = new Set(columns.map(c => c.toUpperCase()));
  return SOURCE_COLUMNS.filter(c => !up.has(c));
}

/** Ordre déterministe : un rejeu pour la même date régénère un fichier identique (RT08). */
export function sortRecords(lines: MappedLine[]) {
  const key = (l: MappedLine) => [l.record.numero_contrat.padStart(15, '0'), l.record.date_echeance, l.record.id_impaye];
  return [...lines].sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) { if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; } return 0; });
}
