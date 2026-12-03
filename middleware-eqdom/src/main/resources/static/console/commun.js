'use strict';
/* Composants et utilitaires partagés de la console (aucune dépendance). */
const API = '/console/api';
const LIB = { RABBITMQ_JSON: 'RabbitMQ JSON', REST_JSON: 'API REST', BATCH_CSV: 'Batch CSV (SFTP/CFT)', SQL: 'Extraction SQL' };
const PROTO = { RABBITMQ_JSON: 'AMQPS', REST_JSON: 'HTTPS · REST', BATCH_CSV: 'SFTP · CSV', SQL: 'JDBC · SQL' };
const MODE = { RABBITMQ_JSON: 'asynchrone', REST_JSON: 'synchrone', BATCH_CSV: 'asynchrone', SQL: 'batch' };
/* Le rôle n'est pas fourni par l'API (voir TODO_API.md) : les données sensibles restent masquées partout. */
const ROLE_VOIT_DONNEES_SENSIBLES = false;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lib = c => LIB[c] || c || '?';

async function api(methode, chemin, corps, type = 'application/json') {
  const opt = { method: methode, headers: {} };
  if (corps instanceof FormData) opt.body = corps;
  else if (corps !== undefined) { opt.headers['Content-Type'] = type; opt.body = type === 'application/json' ? JSON.stringify(corps) : corps; }
  const r = await fetch(API + chemin, opt);
  const t = await r.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch { d = t; }
  if (!r.ok) throw new Error(d?.erreur || d?.message || `HTTP ${r.status}`);
  return d;
}

/* ---------- Formats français ---------- */
const FMT_NOMBRE = new Intl.NumberFormat('fr-FR');
const FMT_MONTANT = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const estNombre = v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v));
const nombre = v => estNombre(v) ? FMT_NOMBRE.format(Number(v)) : '—';
const montant = v => estNombre(v) ? FMT_MONTANT.format(Number(v)) : (v ? esc(v) : '—');
const pourcent = v => estNombre(v) ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v) + ' %' : '—';
const p2 = n => String(n).padStart(2, '0');
function dateFr(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (isNaN(d)) return esc(t);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
const heureFr = t => { if (!t) return '—'; const d = new Date(t); return isNaN(d) ? esc(t) : `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const heure = dateFr;

/* ---------- Masquage RIB / IBAN / téléphone ---------- */
function masquer(v) {
  const s = String(v ?? '');
  const brut = s.replace(/[\s.-]/g, '');
  if (!/^\+?\d{9,}$/.test(brut) && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,}$/i.test(brut)) return s;
  return brut.slice(0, 4) + '…' + brut.slice(-4);
}
const masquerTexte = s => String(s ?? '').replace(/\+?\d[\d ]{8,}\d|\b[A-Z]{2}\d{2}[A-Z0-9]{10,}\b/g, m => masquer(m));
const SENSIBLE = /iban|rib|tel|phone|mobile|gsm/i;
const valeurAffichee = (champ, v, sensibles = []) =>
  !ROLE_VOIT_DONNEES_SENSIBLES && (sensibles.includes(champ) || SENSIBLE.test(champ)) ? masquer(v) : String(v ?? '');

/* ---------- Pastilles d'état (texte toujours présent) ---------- */
const NIVEAUX = {
  ok: ['ok', 'OK', 'ACCEPTE', 'TRAITE', 'VALIDE', 'DEPOSE', 'DEMARRE', 'REJOUE', 'Actif', 'Déposé', 'Rejoué'],
  att: ['att', 'BROUILLON', 'DOUBLON', 'A_REJOUER', 'PARTIEL', 'OK_AVEC_ANOMALIES', 'TRANSMIS_AVEC_ANOMALIES', 'AUCUN', 'ARRETE', 'RECU', 'Dégradé', 'En retry', 'Avertissement', 'Suspendu'],
  ko: ['ko', 'REJETE', 'ECHEC', 'ERREUR', 'IGNORE', 'TRAILER_INCOHERENT', 'NON_DEPOSE', 'En alerte', 'Critique', 'À traiter', 'Non déposé'],
  tag: ['cx', 'tag'],
};
function niveau(t) {
  for (const [n, l] of Object.entries(NIVEAUX)) if (l.includes(t)) return n;
  return 'info';
}
const pastille = (texte, n) => `<span class="pastille ${n || niveau(texte)}">${esc(texte)}</span>`;
const puce = (t, c = '') => pastille(t, niveau(c || t));
const etiquette = t => `<span class="pastille tag">${esc(t)}</span>`;

/* État d'un flux d'après son connecteur. */
const ETAT_CONNECTEUR = { DEMARRE: ['Actif', 'ok'], ARRETE: ['Suspendu', 'att'], ERREUR: ['En alerte', 'ko'], NON_PILOTABLE: ['Planifié', 'info'] };
function etatFlux(cx) {
  if (!cx) return ['Non raccordé', 'info'];
  if (cx.etat === 'DEMARRE' && ((cx.dlq || 0) > 0 || (cx.compteurs?.echecsDepot || 0) > 0)) return ['Dégradé', 'att'];
  return ETAT_CONNECTEUR[cx.etat] || [cx.etat, 'info'];
}
const pastilleFlux = cx => { const [t, n] = etatFlux(cx); return pastille(t, n); };

/* ---------- Composants ---------- */
const kpi = (libelle, valeur, detail = '', n = '') =>
  `<div class="kpi"><span class="libelle">${esc(libelle)}</span><span class="valeur ${n ? n + '-txt' : ''}">${valeur}</span><span class="detail">${detail}</span></div>`;
const carte = (titre, corps, droite = '', classe = '') =>
  `<section class="carte ${classe}"><div class="carte-titre"><h2>${esc(titre)}</h2>${droite}</div>${corps}</section>`;
const etatVide = (titre, texte = '') => `<div class="vide"><b>${esc(titre)}</b>${texte}</div>`;
const NON_DISPO = '<span class="doux" title="Donnée non fournie par l\'API : voir TODO_API.md">non disponible</span>';
const entetePage = (titre, sous = '', actions = '', fil = '') =>
  `<header class="entete-page"><div>${fil ? `<nav class="fil" aria-label="Fil d'Ariane">${fil}</nav>` : ''}<h1>${titre}</h1>${sous ? `<div class="sous-titre">${sous}</div>` : ''}</div><div class="barre-actions">${actions}</div></header>`;

function notifier(texte, n = 'ok') {
  const d = document.createElement('div');
  d.className = 'alerte ' + n;
  d.textContent = texte;
  $('#notif').append(d);
  setTimeout(() => d.remove(), 6000);
}

/* Confirmation obligatoire des actions sensibles ; motif obligatoire si demandé. */
function confirmer({ titre, message = '', libelle = 'Confirmer', destructif = false, motif = false, mention = '' }) {
  return new Promise(resoudre => {
    const d = $('#dialogue');
    d.setAttribute('aria-labelledby', 'dlg-titre');
    d.innerHTML = `<form method="dialog">
      <h2 id="dlg-titre">${esc(titre)}</h2>
      <div>${message}</div>
      ${motif ? '<div class="champ" style="margin-top:12px"><label for="dlg-motif">Motif (obligatoire)</label><textarea id="dlg-motif" required minlength="3"></textarea></div>' : ''}
      ${mention ? `<p class="mention">${esc(mention)}</p>` : ''}
      <div class="actions-dlg">
        <button class="btn" value="non" formnovalidate>Annuler</button>
        <button class="btn ${destructif ? 'destructif' : 'principal'}" value="oui">${esc(libelle)}</button>
      </div></form>`;
    d.onclose = () => resoudre(d.returnValue === 'oui' ? { motif: $('#dlg-motif')?.value.trim() || '' } : null);
    d.returnValue = '';
    d.showModal();
  });
}

function telechargerTexte(nom, contenu, type = 'text/plain;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type }));
  a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
