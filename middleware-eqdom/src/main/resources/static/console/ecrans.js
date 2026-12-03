'use strict';
/* Écrans d'exploitation : routage, tableau de bord, détail flux, rejets / DLQ, pages secondaires.
   Toutes les données viennent de l'API existante ; ce qui manque est listé dans TODO_API.md. */

const cache = { defs: {} };
const SYSTEMES_CONNUS = ['Hub de paiement', 'SAGE', 'Infocentre', 'API Notification', 'API Scoring', 'Recover'];

async function definitions() {
  await Promise.all(etat.flux.map(async f => {
    if (!cache.defs[f.code]) cache.defs[f.code] = (await api('GET', '/flux/' + encodeURIComponent(f.code))).definition;
  }));
  return cache.defs;
}
const connecteurs = () => api('GET', '/connecteurs').catch(() => null);
const parCode = cxs => Object.fromEntries((cxs || []).map(c => [c.code, c]));

/* Système à chaque extrémité d'un flux, déduit de la description du pattern et des endpoints de la définition. */
const MOTS_SYSTEMES = [[/xloan/i, 'CLS XLoan'], [/hub/i, 'Hub de paiement'], [/infocentre/i, 'Infocentre'], [/sage/i, 'SAGE'], [/notif/i, 'API Notification'], [/scor/i, 'API Scoring'], [/recover/i, 'Recover']];
function systeme(texte) {
  let meilleur = null, pos = Infinity;
  for (const [re, nom] of MOTS_SYSTEMES) { const m = String(texte || '').search(re); if (m >= 0 && m < pos) { pos = m; meilleur = nom; } }
  return meilleur;
}
function extremites(d) {
  const cible = systeme(d.sortie?.endpoint) || systeme(d.sortie?.fichier?.nom) || 'Système externe';
  let source = systeme(d.pattern?.description) || systeme(d.entree?.endpoint) || 'Système externe';
  if (source === cible) source = systeme(String(d.pattern?.description || '').replace(new RegExp(cible.split(' ')[0], 'ig'), '')) || source;
  return { source, cible };
}
const dernierPassage = cx => cx?.journal?.[0]?.horodatage || null;
const erreursDe = cx => (cx?.compteurs?.rejetes || 0) + (cx?.compteurs?.erreursTechniques || 0) + (cx?.compteurs?.echecsDepot || 0);
const TYPES_MESSAGE = ['MESSAGE', 'RABBITMQ', 'API', 'LIGNE', 'LOT', 'TEST', 'INJECTION'];
function rejetsDe(cxs) {
  return (cxs || []).flatMap(c => (c.journal || [])
    .filter(e => (e.statut === 'REJETE' || e.statut === 'ERREUR') && !['LISTENER', 'CLOTURE', 'DEPOT', 'COMPTE_RENDU'].includes(e.type))
    .map(e => ({ ...e, flux: c.code, cle: [c.code, e.horodatage, e.identifiant, e.code].join('|') })));
}

/* ======================= Routage ======================= */
const ROUTES = {
  tableau: ecranTableau, flux: ecranFlux, messages: ecranMessages, rejets: ecranRejets, systemes: ecranSystemes,
  transcos: ecranTranscos, planification: ecranPlanification, audit: ecranAudit, parametres: ecranParametres,
};
async function router() {
  arreterRafraichissement();
  const [chemin, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [route = 'tableau', a, b] = chemin.split('/');
  const r = ROUTES[route] ? route : 'tableau';
  $$('.menu a.item').forEach(x => {
    const actif = x.dataset.route === r;
    x.classList.toggle('actif', actif);
    if (actif) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current');
  });
  try {
    if (r === 'flux' && a) { etat.onglet = b || 'vue'; await ouvrir(decodeURIComponent(a)); }
    else await ROUTES[r](new URLSearchParams(qs || ''));
  } catch (e) {
    $('#principal').innerHTML = `<div class="alerte ko">Écran indisponible : ${esc(e.message)}</div>`;
  }
}
window.addEventListener('hashchange', () => { router(); $('#principal').focus({ preventScroll: true }); window.scrollTo(0, 0); });

/* ======================= Écran 1 – Tableau de bord ======================= */
async function ecranTableau() {
  const [cxs, defs] = await Promise.all([connecteurs(), definitions()]);
  dessinerTableau(cxs, defs);
  minuterie = setInterval(async () => { if (!document.querySelector('#recherche:focus')) dessinerTableau(await connecteurs(), defs); }, 10000);
}

function dessinerTableau(cxs, defs) {
  const idx = parCode(cxs);
  const somme = k => (cxs || []).reduce((s, c) => s + (c.compteurs?.[k] || 0), 0);
  const recus = somme('recus'), ko = somme('rejetes') + somme('erreursTechniques');
  const taux = recus ? (recus - ko) / recus * 100 : null;
  const avecDlq = (cxs || []).filter(c => c.dlq > 0);
  const dlq = (cxs || []).reduce((s, c) => s + Math.max(0, c.dlq || 0), 0);
  const dlqConnue = (cxs || []).some(c => c.dlq !== undefined && c.dlq >= 0);
  const lots = (cxs || []).flatMap(c => c.lots || []);
  const deposes = lots.filter(l => l.statut === 'DEPOSE').length;
  const actifs = (cxs || []).filter(c => c.etat === 'DEMARRE').length;
  const pilotables = (cxs || []).filter(c => c.etat !== 'NON_PILOTABLE').length;

  /* Cartographie : systèmes reliés au middleware, état agrégé à partir des connecteurs des flux concernés */
  const sys = {};
  for (const f of etat.flux) {
    const d = defs[f.code]; if (!d) continue;
    const { source, cible } = extremites(d);
    for (const [nom, type] of [[source, d.entree?.type], [cible, d.sortie?.type]]) {
      if (nom === 'CLS XLoan') continue;
      (sys[nom] ||= { nom, protos: new Set(), cx: [] }).protos.add(PROTO[type] || type);
      sys[nom].cx.push(idx[f.code]);
    }
  }
  const ordre = { ko: 0, att: 1, ok: 2, info: 3 };
  const listeSys = [...Object.values(sys).map(s => {
    const etats = s.cx.map(etatFlux).sort((a, b) => ordre[a[1]] - ordre[b[1]]);
    const [t, n] = etats[0] || ['Non raccordé', 'info'];
    return { nom: s.nom, protos: [...s.protos].join(' · '), etat: n === 'ok' ? 'OK' : t, n };
  }), ...SYSTEMES_CONNUS.filter(n => !sys[n]).map(nom => ({ nom, protos: 'aucun flux défini', etat: 'Non raccordé', n: 'info' }))];

  /* Alertes : erreurs de connecteur, rejets, échecs de dépôt */
  const alertes = (cxs || []).flatMap(c => [
    ...(c.erreur ? [{ h: null, niv: 'Critique', n: 'ko', flux: c.code, msg: c.erreur }] : []),
    ...(c.journal || []).filter(e => ['ERREUR', 'ECHEC', 'REJETE'].includes(e.statut)).map(e => ({
      h: e.horodatage, niv: e.statut === 'REJETE' ? 'Avertissement' : 'Critique', n: e.statut === 'REJETE' ? 'att' : 'ko', flux: c.code,
      msg: (e.code ? e.code + ' – ' : '') + masquerTexte(e.message) })),
  ]).sort((a, b) => (b.h ? new Date(b.h) : Infinity) - (a.h ? new Date(a.h) : Infinity)).slice(0, 6);

  $('#principal').innerHTML = `
    ${entetePage('Tableau de bord des échanges', `Actualisé le ${dateFr(new Date())} · compteurs depuis le démarrage du middleware`,
      `<form id="form-recherche" role="search" class="barre-actions">
         <label class="sr-only" for="recherche">Rechercher</label>
         <input id="recherche" type="search" placeholder="Code flux, id_avis, lot…" style="min-width:240px">
         <label class="sr-only" for="periode">Période</label>
         <select id="periode" title="Seule la période « depuis le démarrage » est fournie par l'API (voir TODO_API.md)">
           <option>Depuis le démarrage</option><option disabled>Aujourd'hui (non disponible)</option><option disabled>7 derniers jours (non disponible)</option>
         </select>
       </form>`)}
    ${cxs ? '' : '<div class="alerte">Connecteurs désactivés (profil <code>console</code> non actif) : seules les définitions de flux sont affichées.</div>'}
    <div class="kpis">
      ${kpi('Messages traités', nombre(recus), 'évolution vs veille : ' + NON_DISPO)}
      ${kpi('Taux de succès', taux === null ? '—' : pourcent(taux), 'objectif ≥ 99,5 %' + (taux !== null ? ' · ' + (taux >= 99.5 ? pastille('atteint', 'ok') : pastille('sous l\'objectif', 'ko')) : ''))}
      ${kpi('Messages en DLQ', dlqConnue ? nombre(dlq) : '—', avecDlq.length ? avecDlq.map(c => `${esc(c.code)} : ${nombre(c.dlq)}`).join(' · ') : dlqConnue ? 'aucun message' : 'RabbitMQ injoignable', dlq ? 'ko' : '')}
      ${kpi('Lots déposés', `${nombre(deposes)} / ${nombre(lots.length)}`, lots.length - deposes ? `${nombre(lots.length - deposes)} non déposé(s)` : '20 derniers lots par flux')}
      ${kpi('Latence p95', '—', NON_DISPO)}
    </div>
    <div class="grille deux-tiers">
      ${carte('Cartographie des échanges', `
        <div class="carto">
          <div class="carto-bloc carto-source"><b>CLS XLoan</b><small>Gestion des crédits · émetteur et destinataire</small><small class="mono">AMQPS · HTTPS</small></div>
          <div class="carto-fleche" aria-hidden="true">⇄</div>
          <div class="carto-bloc carto-mw"><b>Middleware</b><small>${nombre(actifs)} / ${nombre(pilotables)} listeners actifs</small><small>${nombre(etat.flux.length)} flux définis</small><small>nœuds actifs : non disponible</small></div>
          <div class="carto-fleche" aria-hidden="true">⇄</div>
          <ul class="carto-cibles">${listeSys.map(s => `<li><span class="point ${s.n}" aria-hidden="true"></span><b>${esc(s.nom)}</b>${pastille(s.etat, s.n)}<span class="mono">${esc(s.protos)}</span></li>`).join('')}</ul>
        </div>`)}
      ${carte('Alertes récentes', (alertes.length ? `<ul class="alertes">${alertes.map(a => `<li><div class="meta">${pastille(a.niv, a.n)}<span>${a.h ? heureFr(a.h) : 'maintenant'}</span><a href="#/flux/${esc(a.flux)}" class="mono">${esc(a.flux)}</a></div><div>${esc(a.msg)}</div></li>`).join('')}</ul>`
        : etatVide('Aucune alerte', 'Aucun rejet ni erreur dans les journaux des connecteurs.')) + '<p style="margin:12px 0 0"><a href="#/rejets">Voir les rejets et la DLQ →</a></p>')}
    </div>
    ${carte('Flux du jour', `<div class="defile"><table>
      <thead><tr><th>Code</th><th>Libellé</th><th>Source → cible</th><th>Transport</th><th>Dernier passage</th><th class="num">Volume</th><th class="num">Erreurs</th><th>État</th></tr></thead>
      <tbody id="flux-jour">${etat.flux.map(f => {
        const d = defs[f.code] || {}, cx = idx[f.code], { source, cible } = extremites(d), err = erreursDe(cx);
        return `<tr data-cherche="${esc((f.code + ' ' + f.libelle).toLowerCase())}"><td><a class="mono" href="#/flux/${esc(f.code)}">${esc(f.code)}</a></td><td>${esc(f.libelle)}</td><td>${esc(source)} → ${esc(cible)}</td>
          <td class="mono">${esc(PROTO[f.pattern?.entree] || '')} → ${esc(PROTO[f.pattern?.sortie] || '')}</td><td>${dateFr(dernierPassage(cx))}</td>
          <td class="num">${cx ? nombre(cx.compteurs?.recus || 0) : '—'}</td><td class="num ${err ? 'ko-txt' : ''}">${cx ? nombre(err) : '—'}</td><td>${pastilleFlux(cx)}</td></tr>`; }).join('')}</tbody>
      </table></div>`)}`;

  $('#form-recherche').onsubmit = ev => {
    ev.preventDefault();
    const q = $('#recherche').value.trim(); if (!q) return;
    const f = etat.flux.find(x => x.code.toLowerCase() === q.toLowerCase());
    location.hash = f ? '#/flux/' + encodeURIComponent(f.code) : '#/rejets?q=' + encodeURIComponent(q);
  };
  $('#recherche').oninput = () => {
    const q = $('#recherche').value.trim().toLowerCase();
    $$('#flux-jour tr').forEach(tr => tr.hidden = q && !tr.dataset.cherche.includes(q));
  };
}

/* ======================= Écran 2 – Onglets du détail d'un flux ======================= */
function etapesChaine(d, cx) {
  const c = cx?.compteurs || {};
  const e = d.entree || {}, s = d.sortie || {};
  const dernier = cx?.lots?.[0];
  const recep = { RABBITMQ_JSON: 'Réception MQ', BATCH_CSV: 'Réception du lot SFTP', REST_JSON: 'Réception API', SQL: 'Extraction SQL' }[e.type] || 'Réception';
  const etapes = [
    { t: recep, d: e.amqp?.queue || e.repertoire || e.endpoint || '', v: cx ? `${nombre(c.recus || 0)} reçu(s)${cx.fileEnAttente > 0 ? ' · ' + nombre(cx.fileEnAttente) + ' en file' : ''}` : '',
      n: !cx ? '' : cx.etat === 'ERREUR' ? 'ko' : cx.etat === 'DEMARRE' && c.recus ? 'ok' : '' },
    { t: 'Contrôle du contrat', d: `${(e.champs || []).length} champ(s) contrôlé(s) · rejets → ${e.amqp ? 'DLQ' : 'compte rendu'}`,
      v: cx ? `${nombre(c.rejetes || 0)} rejet(s)${cx.dlq > 0 ? ' · ' + nombre(cx.dlq) + ' en DLQ' : ''}` : '', n: !cx ? '' : (c.rejetes || cx.dlq > 0) ? 'ko' : c.acceptes ? 'ok' : '' },
    { t: 'Mapping & transcodification', d: `${(d.mapping || s.etapes?.flatMap(x => x.corps || []) || []).length} règle(s) · ${Object.keys(d.transcos || {}).length} table(s)`,
      v: cx ? `${nombre(c.acceptes || 0)} accepté(s)` : '', n: !cx ? '' : c.erreursTechniques ? 'ko' : c.acceptes ? 'ok' : '' },
  ];
  if (cx?.lotEnCours) etapes.push({ t: 'Lot en cours', d: `prochain cut-off : ${esc(cx.lotEnCours.cutoff || 'clôture manuelle')}`,
    v: `${nombre(cx.lotEnCours.lignes)} ligne(s) · ${montant(cx.lotEnCours.somme)}`, n: cx.lotEnCours.lignes ? 'att' : '' });
  else etapes.push({ t: s.type === 'REST_JSON' ? 'Appels unitaires' : 'Constitution du lot', d: s.type === 'REST_JSON' ? 'une requête par unité' : 'lot produit par le job batch', v: '', n: '' });
  const depot = { BATCH_CSV: 'Dépôt SFTP', REST_JSON: 'Appel API ' + (systeme(s.endpoint) || ''), RABBITMQ_JSON: 'Publication MQ', SQL: 'Écriture SQL' }[s.type] || 'Sortie';
  etapes.push({ t: depot, d: s.repertoire || s.endpoint || '', v: dernier ? `${esc(dernier.nom)} · ${dernier.statut === 'DEPOSE' ? 'déposé' : 'non déposé'}` : cx ? `${nombre(c.lotsDeposes || 0)} déposé(s)` : '',
    n: !cx ? '' : (dernier && dernier.statut !== 'DEPOSE') || c.echecsDepot ? 'ko' : dernier ? 'ok' : '' });
  return etapes;
}

function ongletVue() {
  const d = etat.def, cx = etat.brouillon ? null : etat.cx;
  const c = cx?.compteurs || {};
  const LIBN = { ok: 'terminé', ko: 'en erreur', att: 'en cours', '': 'en attente' };
  $('#contenu').innerHTML = `
    ${carte('Chaîne de traitement', `<ol class="chaine5" style="list-style:none;margin:0;padding:0">${etapesChaine(d, cx).map((e, i) => `
      <li class="etape ${e.n}"><span class="num">Étape ${i + 1} · ${LIBN[e.n]}</span><b>${esc(e.t)}</b><span class="d mono">${esc(e.d)}</span>${e.v ? `<span>${e.v}</span>` : ''}</li>`).join('')}</ol>
      ${cx ? '' : '<p class="doux" style="margin:12px 0 0">Connecteur non disponible : la chaîne affiche la définition seule.</p>'}`)}
    ${cx ? `<div class="kpis">
      ${kpi('Reçus', nombre(c.recus || 0))}${kpi('Acceptés', nombre(c.acceptes || 0))}${kpi('Rejetés', nombre(c.rejetes || 0), '', c.rejetes ? 'ko' : '')}
      ${cx.dlq !== undefined ? kpi('En DLQ', cx.dlq < 0 ? '—' : nombre(cx.dlq), '', cx.dlq > 0 ? 'ko' : '') : ''}
      ${kpi('Lots déposés', nombre(c.lotsDeposes || 0), c.echecsDepot ? nombre(c.echecsDepot) + ' échec(s) de dépôt' : '')}
    </div>` : ''}
    ${cx ? carte('Derniers événements', journalTable((cx.journal || []).slice(0, 8))) : ''}`;
}

const journalTable = j => j.length ? `<div class="defile"><table><thead><tr><th>Date</th><th>Type</th><th>Statut</th><th>Identifiant</th><th>Code</th><th>Détail</th></tr></thead><tbody>
  ${j.map(e => `<tr><td>${dateFr(e.horodatage)}</td><td>${esc(e.type)}</td><td>${puce(e.statut)}</td><td class="mono">${esc(masquer(e.identifiant || ''))}</td><td class="mono">${esc(e.code || '')}</td><td>${esc(masquerTexte(e.message))}</td></tr>`).join('')}
  </tbody></table></div>` : etatVide('Aucun événement');

function ongletContrats() {
  const d = etat.def, cx = etat.brouillon ? null : etat.cx;
  const { source, cible } = extremites(d);
  const num = String(d.code).replace(/\D/g, '').padStart(2, '0');
  const connexion = (type, cote) => {
    if (type === 'RABBITMQ_JSON') return etat.rabbit ? (etat.rabbit.connecte ? pastille('Connecté', 'ok') : pastille('Injoignable', 'ko')) : pastille('Non vérifiée', 'info');
    if (!cx) return pastille('Non vérifiée', 'info');
    if (cote === 'sortie' && type === 'BATCH_CSV') return cx.compteurs?.echecsDepot ? pastille('Dépôt en échec', 'ko') : pastille('OK', 'ok');
    return pastilleFlux(cx);
  };
  const contrat = (cote, ci, de, vers) => {
    const c = d[cote] || {}, a = c.amqp, f = c.fichier;
    const lignes = [
      ['Transport', `${esc(lib(c.type))} · ${esc(MODE[c.type] || '')}`],
      ...(a ? [['Exchange', a.exchange], ['Routing key', a.routingKey], ['File', a.queue], ['DLQ', a.dlq], ['Prefetch', a.prefetch]].map(([k, v]) => [k, `<span class="mono">${esc(v ?? '—')}</span>`]) : []),
      ...(a ? [['Retry', 'erreur technique : 1 s / 3 s / 9 s puis DLQ ; rejet fonctionnel : DLQ sans retry']] : []),
      ...(c.repertoire ? [['Répertoire / chemin', `<span class="mono">${esc(c.repertoire)}</span>`]] : []),
      ...(c.endpoint ? [['Endpoint', `<span class="mono">${esc(c.endpoint)}</span>`]] : []),
      ...(f ? [['Fichier', `<span class="mono">${esc(f.nom)}</span>`], ['Format', `CSV « ${esc(f.separateur || ';')} » · ${esc(f.finDeLigne || '')}${f.entete ? ' · entête' : ''}${f.trailer ? ' · trailer' : ''}${f.semaphore ? ' · sémaphore ' + esc(f.semaphore) : ''}`]] : []),
      ...(c.lot ? [['Format', `CSV · colonnes <span class="mono">${esc((c.lot.colonnes || []).length)}</span>${c.lot.trailer ? ' · trailer contrôlé' : ''}`]] : []),
      ...(cote === 'sortie' && cx?.lotEnCours ? [['Cut-off', esc(cx.lotEnCours.cutoff || 'clôture manuelle')]] : []),
      ['Mode', esc(c.mode || '—')],
      ['État de connexion', connexion(c.type, cote)],
    ];
    return carte(`CI-${num}-${ci} · ${de} → ${vers}`, `<dl class="dl">${lignes.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`, etiquette(PROTO[c.type] || c.type));
  };
  $('#contenu').innerHTML = `<div class="grille deux">${contrat('entree', 'A', source, 'Middleware')}${contrat('sortie', 'B', 'Middleware', cible)}</div>`;
}

/* Valeur d'exemple d'un champ source dans le premier exemple de la fiche (JSON ou CSV). */
function valeursExemple(d) {
  const ex = (d.exemples || [])[0]; if (!ex) return {};
  const plat = {};
  const aplatir = (o, p = '') => Object.entries(o || {}).forEach(([k, v]) => v && typeof v === 'object' && !Array.isArray(v) ? aplatir(v, p + k + '.') : (plat[p + k] = v));
  try { const j = JSON.parse(ex.entree); aplatir(Array.isArray(j) ? j[0] : j); return plat; } catch { /* CSV */ }
  const l = String(ex.entree).split(/\r?\n/).filter(Boolean);
  if (l.length > 1) { const sep = l[0].includes(';') ? ';' : ','; const h = l[0].split(sep), v = l[1].split(sep); h.forEach((k, i) => plat[k.trim()] = v[i]); }
  return plat;
}

function ongletMapping() {
  const d = etat.def;
  const regles = d.mapping || (d.sortie?.etapes || []).flatMap(e => e.corps || []);
  const ex = valeursExemple(d);
  const sensibles = d.champsSensibles || [];
  const controle = r => {
    if (r.constante != null || r.modele) return pastille('OK', 'ok');
    if (!r.source) return pastille('Vide', 'info');
    if (!(r.source in ex)) return Object.keys(ex).length ? pastille('Absent de l\'exemple', r.obligatoire ? 'ko' : 'att') : pastille('Pas d\'exemple', 'info');
    if (r.description?.startsWith('TODO')) return pastille('Écart', 'att');
    return pastille('OK', 'ok');
  };
  $('#contenu').innerHTML = `
    ${carte('Mapping', regles.length ? `<div class="defile"><table>
      <thead><tr><th>Donnée source</th><th>Exemple</th><th>Colonne ${esc(systeme(d.sortie?.endpoint) || 'cible')}</th><th>Transformation</th><th>Contrôle</th></tr></thead>
      <tbody>${regles.map(r => `<tr><td class="mono">${r.constante != null ? 'constante' : esc(r.source || r.modele || '—')}</td>
        <td class="mono">${r.constante != null ? esc(r.constante) : r.source && r.source in ex ? esc(valeurAffichee(r.cible, valeurAffichee(r.source, ex[r.source], sensibles), sensibles)) : '—'}</td>
        <td class="mono"><b>${esc(r.cible)}</b></td><td class="mono">${(r.transformations || []).map(esc).join(' → ') || '—'}${r.condition ? `<div class="doux">si ${esc(r.condition)}</div>` : ''}</td><td>${controle(r)}</td></tr>`).join('')}</tbody>
      </table></div><p class="doux" style="margin:10px 0 0">Exemple : « ${esc((d.exemples || [])[0]?.nom || 'aucun')} ». Données sensibles masquées : ${esc(sensibles.join(', ') || 'aucune déclarée')}.</p>` : etatVide('Aucune règle de mapping'))}
    ${carte('Tables de correspondance (§ 7)', Object.entries(d.transcos || {}).map(([n, t]) => tableCorrespondance(n, t, (d.referentiels || {})[n])).join('') || etatVide('Aucune table'))}`;
}

function ongletLots() {
  const cx = etat.brouillon ? null : etat.cx;
  if (!cx) { $('#contenu').innerHTML = carte('Derniers lots', etatVide('Connecteur non disponible', 'Les lots sont suivis par le connecteur (profil console).')); return; }
  const lot = cx.lotEnCours;
  $('#contenu').innerHTML = `
    ${lot ? carte('Lot en cours', `<div class="kpis" style="margin:0">${kpi('Lignes', nombre(lot.lignes))}${kpi('Montant total', montant(lot.somme))}${kpi('Depuis', dateFr(lot.depuis))}${kpi('Cut-off', esc(lot.cutoff || 'manuel'))}</div>
      <p class="doux" style="margin:12px 0 0">Dépôt : <span class="mono">${esc(lot.depot)}</span></p>`, '', 'mise-en-avant') : ''}
    ${carte('Derniers lots', (cx.lots || []).length ? `<div class="defile"><table>
      <thead><tr><th>Nom</th><th>Clôture</th><th class="num">Lignes</th><th class="num">Montant total</th><th>Contrôle trailer</th><th>Statut de dépôt</th><th>Acquittement Hub</th><th>Action</th></tr></thead>
      <tbody>${cx.lots.map(l => `<tr><td class="mono"><a href="#" data-voir="${esc(l.nom)}">${esc(l.nom)}</a></td><td>${dateFr(l.clotureLe)}</td><td class="num">${nombre(l.lignes)}</td><td class="num">${montant(l.somme)}</td>
        <td>${l.statut === 'TRAILER_INCOHERENT' ? pastille('Incohérent', 'ko') : pastille('OK', 'ok')}</td>
        <td>${l.statut === 'DEPOSE' ? pastille('Déposé', 'ok') : pastille('Non déposé', 'ko')}${l.deposeLe ? `<div class="doux">${dateFr(l.deposeLe)}</div>` : ''}${l.erreur ? `<div class="ko-txt">${esc(l.erreur)}</div>` : ''}</td>
        <td>${NON_DISPO}</td>
        <td>${l.statut === 'DEPOSE' ? '<button class="btn petit" disabled title="Régénération non exposée par l\'API (TODO_API.md)">Régénérer</button>'
          : l.statut === 'TRAILER_INCOHERENT' ? '—' : `<button class="btn petit" data-redeposer="${esc(l.nom)}">Redéposer</button>`}</td></tr>`).join('')}</tbody>
      </table></div><pre id="lot-contenu" hidden></pre>` : etatVide('Aucun lot clôturé'))}`;
  $$('[data-redeposer]').forEach(b => b.onclick = () => actionFlux('/lots/' + encodeURIComponent(b.dataset.redeposer) + '/redeposer',
    { titre: 'Redéposer ' + b.dataset.redeposer + ' ?', message: 'Le fichier conservé est redéposé sur la destination du flux.', libelle: 'Redéposer' }));
  $$('[data-voir]').forEach(a => a.onclick = async ev => {
    ev.preventDefault();
    const r = await fetch(API + '/connecteurs/' + encodeURIComponent(etat.code) + '/lots/' + encodeURIComponent(a.dataset.voir));
    const p = $('#lot-contenu'); p.hidden = false; p.textContent = masquerTexte(await r.text());
  });
}

function planificationDe(d, cx) {
  const e = d.entree?.type, s = d.sortie?.type;
  if (e === 'SQL') return ['Job batch', 'lancé par l\'ordonnanceur d\'exploitation', 'info'];
  if (e === 'REST_JSON') return ['Temps réel', 'traitement synchrone à chaque appel', 'ok'];
  if (e === 'BATCH_CSV') return ['Scrutation', 'lot traité à l\'arrivée du sémaphore .ok', 'ok'];
  if (s === 'BATCH_CSV') return cx?.lotEnCours?.cutoff ? ['Cut-off planifié', cx.lotEnCours.cutoff, 'ok'] : ['Clôture manuelle', 'aucun cut-off configuré', 'att'];
  return ['Temps réel', 'consommation continue', 'ok'];
}
function ongletPlanification() {
  const d = etat.def, cx = etat.brouillon ? null : etat.cx;
  const [t, det, n] = planificationDe(d, cx);
  $('#contenu').innerHTML = carte('Planification', `<dl class="dl">
    <dt>Déclenchement</dt><dd>${pastille(t, n)}</dd><dt>Détail</dt><dd class="mono">${esc(det)}</dd>
    <dt>Démarrage automatique</dt><dd>${NON_DISPO}</dd><dt>Prochaine exécution</dt><dd>${NON_DISPO}</dd></dl>
    <p class="doux" style="margin:12px 0 0">Le cut-off se règle dans <span class="mono">application-console.yml</span> (<span class="mono">middleware.connecteurs.flux.${esc(d.code)}.cutoff</span>).</p>`);
}

function ongletHistorique() {
  const d = etat.def;
  const ORIG = { LIVRE: 'version livrée', IMPORTE: 'importée depuis une fiche', IMPORTE_REMPLACE_LIVRE: 'importée, remplace la version livrée' };
  $('#contenu').innerHTML = carte('Historique des versions', `<div class="defile"><table><thead><tr><th>Version</th><th>Fiche</th><th>Statut</th><th>Origine</th></tr></thead>
    <tbody><tr class="selection"><td class="mono">${esc(d.version || '—')}</td><td class="mono">${esc(d.fiche || '—')}</td><td>${puce(d.statut || '—')}</td><td>${esc(ORIG[etat.origine] || (etat.brouillon ? 'brouillon' : '—'))}</td></tr></tbody></table></div>
    <p class="doux" style="margin:12px 0 0">Seule la version en service est connue : l'historique des versions n'est pas conservé par l'API (TODO_API.md).</p>`);
}

/* ======================= Écran 3 – Rejets et DLQ ======================= */
const rejetsEtat = { selection: null, coches: new Set(), dlq: {} };

async function ecranRejets(params) {
  const [cxs, defs] = await Promise.all([connecteurs(), definitions()]);
  const tous = rejetsDe(cxs);
  const filtres = { flux: params.get('flux') || '', code: params.get('code') || '', statut: params.get('statut') || 'A_TRAITER', q: params.get('q') || '' };
  const codes = [...new Set(tous.map(r => r.code).filter(Boolean))].sort();
  const dlqTotal = (cxs || []).reduce((s, c) => s + Math.max(0, c.dlq || 0), 0);

  $('#principal').innerHTML = `
    ${entetePage('Rejets et Dead Letter Queue', `<b>${nombre(tous.length)}</b> message(s) à traiter dans les journaux · <b>${nombre(dlqTotal)}</b> message(s) en DLQ`,
      `<button class="btn" id="exporter">Exporter CSV</button>
       <button class="btn principal" id="rejouer-sel" disabled aria-describedby="sans-rejeu">Rejouer la sélection</button>`)}
    <p id="sans-rejeu" class="alerte info">Rejouer, Corriger puis rejouer et Ignorer ne sont pas encore exposés par l'API du middleware : les boutons restent inactifs (voir TODO_API.md). Le journal des connecteurs conserve les 30 derniers événements par flux.</p>
    <section class="carte"><form class="filtres" id="filtres">
      <div class="champ"><label for="f-flux">Flux</label><select id="f-flux"><option value="">Tous</option>${etat.flux.map(f => `<option ${f.code === filtres.flux ? 'selected' : ''}>${esc(f.code)}</option>`).join('')}</select></div>
      <div class="champ"><label for="f-code">Code erreur</label><select id="f-code"><option value="">Tous</option>${codes.map(c => `<option ${c === filtres.code ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="champ"><label for="f-statut">Statut</label><select id="f-statut">${[['A_TRAITER', 'À traiter'], ['REJOUE', 'Rejoué'], ['IGNORE', 'Ignoré']].map(([k, t]) => `<option value="${k}" ${k === filtres.statut ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="champ large"><label for="f-q">Recherche</label><input id="f-q" type="search" value="${esc(filtres.q)}" placeholder="id_avis, contrat, eventId…"></div>
    </form></section>
    <div class="maitre-detail">
      <section class="carte" aria-label="Liste des rejets"><div id="liste-rejets"></div></section>
      <aside class="carte" id="detail-rejet" aria-live="polite"></aside>
    </div>`;

  const lireFiltres = () => ({ flux: $('#f-flux').value, code: $('#f-code').value, statut: $('#f-statut').value, q: $('#f-q').value.trim() });
  const filtrer = f => tous.filter(r => f.statut === 'A_TRAITER'
    && (!f.flux || r.flux === f.flux) && (!f.code || r.code === f.code)
    && (!f.q || [r.identifiant, r.message, r.code, r.flux].join(' ').toLowerCase().includes(f.q.toLowerCase())));

  const dessiner = () => {
    const f = lireFiltres(), lignes = filtrer(f);
    history.replaceState(null, '', '#/rejets?' + new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'statut' && v === 'A_TRAITER'))).toString());
    $('#liste-rejets').innerHTML = lignes.length ? `<div class="defile"><table>
      <thead><tr><th><input type="checkbox" id="tout" aria-label="Tout sélectionner"></th><th>Heure</th><th>Flux</th><th>Code erreur</th><th>Cause</th><th>Clé métier</th><th class="num">Essais</th><th>Statut</th></tr></thead>
      <tbody>${lignes.map(r => `<tr class="cliquable ${rejetsEtat.selection === r.cle ? 'selection' : ''}" data-cle="${esc(r.cle)}">
        <td><input type="checkbox" data-coche="${esc(r.cle)}" ${rejetsEtat.coches.has(r.cle) ? 'checked' : ''} aria-label="Sélectionner le rejet ${esc(masquer(r.identifiant || ''))}"></td>
        <td>${dateFr(r.horodatage)}</td><td class="mono">${esc(r.flux)}</td>
        <td>${r.code ? `<button class="btn lien mono" data-code="${esc(r.code)}" aria-label="Filtrer sur le code ${esc(r.code)}">${esc(r.code)}</button>` : '—'}</td>
        <td>${esc(masquerTexte(r.message))}</td><td class="mono">${esc(masquer(r.identifiant || '—'))}</td>
        <td class="num">${r.statut === 'REJETE' ? '1' : '<span title="1 essai + retries techniques">4</span>'}</td><td>${pastille('À traiter', 'ko')}</td></tr>`).join('')}</tbody>
      </table></div>` : etatVide(f.statut === 'A_TRAITER' ? 'Aucun rejet' : 'Aucun message ' + (f.statut === 'REJOUE' ? 'rejoué' : 'ignoré'),
        f.statut === 'A_TRAITER' ? 'Aucun rejet ne correspond aux filtres.' : 'Le statut Rejoué / Ignoré n\'est pas encore fourni par l\'API (TODO_API.md).');
    $('#rejouer-sel').textContent = rejetsEtat.coches.size ? `Rejouer la sélection (${rejetsEtat.coches.size})` : 'Rejouer la sélection';
    $$('#liste-rejets tr[data-cle]').forEach(tr => tr.onclick = ev => {
      if (ev.target.closest('input,button')) return;
      rejetsEtat.selection = tr.dataset.cle; dessiner();
    });
    $$('[data-coche]').forEach(c => c.onchange = () => { c.checked ? rejetsEtat.coches.add(c.dataset.coche) : rejetsEtat.coches.delete(c.dataset.coche); dessiner(); });
    $('#tout') && ($('#tout').onchange = ev => { lignes.forEach(r => ev.target.checked ? rejetsEtat.coches.add(r.cle) : rejetsEtat.coches.delete(r.cle)); dessiner(); });
    $$('[data-code]').forEach(b => b.onclick = () => { $('#f-code').value = b.dataset.code; dessiner(); });
    detailRejet(tous.find(r => r.cle === rejetsEtat.selection) || null, defs, cxs);
    $('#exporter').onclick = () => {
      const csv = ['heure;flux;code_erreur;cause;cle_metier;statut', ...lignes.map(r => [dateFr(r.horodatage), r.flux, r.code || '', masquerTexte(r.message), masquer(r.identifiant || ''), 'A_TRAITER']
        .map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';'))].join('\r\n');
      telechargerTexte('rejets_' + new Date().toISOString().slice(0, 10) + '.csv', '﻿' + csv, 'text/csv;charset=utf-8');
    };
  };
  $('#filtres').oninput = dessiner;
  $('#filtres').onsubmit = ev => ev.preventDefault();
  dessiner();
}

function detailRejet(r, defs, cxs) {
  const zone = $('#detail-rejet');
  if (!r) { zone.innerHTML = etatVide('Aucun rejet sélectionné', 'Cliquez une ligne pour afficher son détail.'); return; }
  const d = defs[r.flux] || {}, cx = parCode(cxs)[r.flux] || {};
  const cat = (d.erreurs || []).find(e => e.code === r.code);
  const fileOrigine = d.entree?.amqp?.queue || d.entree?.repertoire || d.entree?.endpoint || '—';
  const messages = rejetsEtat.dlq[r.flux] || null;
  const sansApi = 'title="Non exposé par l\'API du middleware (TODO_API.md)" disabled';
  zone.innerHTML = `
    <div class="carte-titre"><h2>${esc(r.flux)} · ${esc(r.code || 'erreur')}</h2>${pastille('À traiter', 'ko')}</div>
    <div>${esc(masquerTexte(r.message))}</div>
    <div class="encart-erreur"><b>${esc(cat?.cause || (r.statut === 'ERREUR' ? 'Erreur technique' : 'Rejet fonctionnel'))}</b>
      ${cat ? `<div>Traitement : ${esc(cat.traitement)}</div><div>Rejeu : ${esc(cat.rejeu)}</div>` : r.statut === 'ERREUR' ? '<div>Le message a été réessayé (1 s / 3 s / 9 s) puis envoyé en DLQ.</div>' : ''}</div>
    <dl class="dl">
      <dt>Clé métier</dt><dd class="mono">${esc(masquer(r.identifiant || '—'))}</dd>
      <dt>eventId / traceId</dt><dd>${NON_DISPO}</dd>
      <dt>File d'origine</dt><dd class="mono">${esc(fileOrigine)}</dd>
      <dt>Date</dt><dd>${dateFr(r.horodatage)}</dd>
    </dl>
    <h2>Données du message</h2>
    ${messages ? ordonner(messages, r).map(([m, lie], i) => donneesMessage(m, r, d, i, lie, cat)).join('')
      : `<p class="doux">Le journal ne conserve pas le contenu du message.${cx.dlq > 0 ? ` La DLQ de ${esc(r.flux)} contient ${nombre(cx.dlq)} message(s).` : ''}</p>
         ${cx.dlq > 0 ? `<button class="btn" id="lire-dlq">Lire la DLQ de ${esc(r.flux)}</button>` : ''}`}
    <div class="barre-actions" style="margin-top:16px">
      <button class="btn principal" ${sansApi}>Rejouer</button>
      <button class="btn" ${sansApi}>Corriger puis rejouer</button>
      <button class="btn destructif" ${sansApi}>Ignorer</button>
    </div>
    <p class="mention">Chaque action sera tracée dans le journal d'audit.</p>`;
  $('#lire-dlq') && ($('#lire-dlq').onclick = async () => {
    if (!(await confirmer({ titre: 'Lire la DLQ de ' + r.flux + ' ?', libelle: 'Lire et retirer', destructif: true,
      message: 'L\'API actuelle ne permet qu\'une lecture <b>destructive</b> : les messages lus sont <b>retirés de la DLQ</b> (20 au maximum). Ils restent affichés ici et exportables, mais ne sont plus dans RabbitMQ.',
      mention: 'L’action est tracée dans le journal du connecteur.' }))) return;
    try {
      const l = await api('POST', '/connecteurs/' + encodeURIComponent(r.flux) + '/dlq/vider');
      rejetsEtat.dlq[r.flux] = l;
      notifier(l.length + ' message(s) lu(s) et retiré(s) de la DLQ.');
      detailRejet(r, defs, cxs);
    } catch (e) { notifier(e.message, 'ko'); }
  });
}

/* Le message lié au rejet sélectionné (même eventId) en premier. */
function ordonner(messages, r) {
  const lie = m => !!r.identifiant && m.includes(r.identifiant);
  return messages.map(m => [m, lie(m)]).sort((a, b) => b[1] - a[1]);
}

function donneesMessage(brut, r, d, i, lie, cat) {
  let j; try { j = JSON.parse(brut); } catch { return `<pre>${esc(masquerTexte(brut))}</pre>`; }
  const plat = {};
  const aplatir = (o, p = '') => Object.entries(o || {}).forEach(([k, v]) => v && typeof v === 'object' && !Array.isArray(v) ? aplatir(v, p + k + '.') : (plat[p + k] = v));
  aplatir(j);
  const cause = String(r.message || '') + ' ' + String(cat?.cause || '');
  const sensibles = d.champsSensibles || [];
  const regles = d.mapping || [];
  const enErreurs = k => cause.includes(k) || regles.some(x => x.source === k && new RegExp('\\b' + x.cible + '\\b').test(r.message || ''));
  return `<details ${i === 0 ? 'open' : ''}><summary>${lie ? '<b>Message de ce rejet</b>' : 'Autre message de la DLQ'}${plat.eventId ? ' · <span class="mono">' + esc(plat.eventId) + '</span>' : ''}</summary>
    <dl class="dl" style="margin:8px 0 12px">${Object.entries(plat).map(([k, v]) => {
      const enErreur = lie && enErreurs(k);
      return `<dt class="mono">${esc(k)}${enErreur ? ' <span class="sr-only">(en erreur)</span>' : ''}</dt><dd class="mono ${enErreur ? 'surligne' : ''}">${esc(valeurAffichee(k, v, sensibles))}</dd>`;
    }).join('')}</dl></details>`;
}

/* ======================= Pages secondaires ======================= */
async function ecranFlux() {
  const [cxs, defs] = await Promise.all([connecteurs(), definitions()]);
  const idx = parCode(cxs);
  const ORIG = { IMPORTE: pastille('importé', 'info'), IMPORTE_REMPLACE_LIVRE: pastille('importé · remplace la version livrée', 'att') };
  $('#principal').innerHTML = `
    ${entetePage('Flux &amp; contrats', `${nombre(etat.flux.length)} flux définis · un flux = une fiche unitaire et ses contrats d'interface CI-A / CI-B`,
      '<button class="btn principal" id="importer">Importer une fiche (.docx)</button>')}
    ${carte('Flux', `<div class="defile"><table><thead><tr><th>Code</th><th>Libellé</th><th>Contrat</th><th>Pattern</th><th>Source → cible</th><th>Fiche</th><th>État</th></tr></thead><tbody>
      ${etat.flux.map(f => { const { source, cible } = extremites(defs[f.code] || {});
        return `<tr><td><a class="mono" href="#/flux/${esc(f.code)}">${esc(f.code)}</a></td><td>${esc(f.libelle)} ${ORIG[f.origine] || ''}</td><td class="mono">${esc(f.version || '')}</td>
        <td>${esc(lib(f.pattern?.entree))} → ${esc(lib(f.pattern?.sortie))}<div class="doux">${esc(f.pattern?.cardinalite || '')}</div></td><td>${esc(source)} → ${esc(cible)}</td><td>${puce(f.statut || '—')}</td><td>${pastilleFlux(idx[f.code])}</td></tr>`; }).join('')}
    </tbody></table></div>`)}`;
  $('#importer').onclick = () => $('#fichier-fiche').click();
}

async function ecranMessages() {
  const cxs = await connecteurs();
  const lots = (cxs || []).flatMap(c => (c.lots || []).map(l => ({ ...l, flux: c.code }))).sort((a, b) => new Date(b.clotureLe) - new Date(a.clotureLe));
  $('#principal').innerHTML = `
    ${entetePage('Messages &amp; lots', 'Lots produits par les connecteurs et fichiers des dépôts locaux')}
    ${carte('Derniers lots', lots.length ? `<div class="defile"><table><thead><tr><th>Flux</th><th>Nom</th><th>Clôture</th><th class="num">Lignes</th><th class="num">Montant total</th><th>Statut de dépôt</th></tr></thead><tbody>
      ${lots.map(l => `<tr><td><a class="mono" href="#/flux/${esc(l.flux)}/lots">${esc(l.flux)}</a></td><td class="mono">${esc(l.nom)}</td><td>${dateFr(l.clotureLe)}</td><td class="num">${nombre(l.lignes)}</td><td class="num">${montant(l.somme)}</td>
        <td>${l.statut === 'DEPOSE' ? pastille('Déposé', 'ok') : pastille('Non déposé', 'ko')}</td></tr>`).join('')}</tbody></table></div>` : etatVide('Aucun lot', cxs ? '' : 'Connecteurs désactivés.'))}
    <section class="carte"><div class="carte-titre"><h2>Fichiers</h2><span class="doux">Cliquez un fichier pour le modifier, puis « Enregistrer ».</span></div><div id="zone-fichiers">Chargement…</div></section>`;
  await ouvrirFichiers();
}

async function ecranSystemes() {
  const cxs = await connecteurs();
  $('#principal').innerHTML = `
    ${entetePage('Systèmes &amp; connecteurs', 'Un connecteur (listener) par flux, choisi selon le type d\'entrée du contrat CI-A')}
    ${carte('Connecteurs', cxs ? `<div class="defile"><table><thead><tr><th>Flux</th><th>Type</th><th>Écoute</th><th class="num">Reçus</th><th class="num">Rejetés</th><th>État</th><th>Action</th></tr></thead><tbody>
      ${cxs.map(c => `<tr><td><a class="mono" href="#/flux/${esc(c.code)}">${esc(c.code)}</a></td><td>${esc(c.typeListener)}</td><td class="mono">${esc(c.listener)}</td>
        <td class="num">${nombre(c.compteurs?.recus || 0)}</td><td class="num">${nombre(c.compteurs?.rejetes || 0)}</td><td>${pastilleFlux(c)}${c.erreur ? `<div class="ko-txt">${esc(c.erreur)}</div>` : ''}</td>
        <td>${c.etat === 'DEMARRE' ? `<button class="btn petit" data-arreter="${esc(c.code)}">Suspendre</button>` : c.etat === 'NON_PILOTABLE' ? '—' : `<button class="btn petit" data-demarrer="${esc(c.code)}">Démarrer</button>`}</td></tr>`).join('')}
    </tbody></table></div>` : etatVide('Connecteurs désactivés', 'Lancez la console avec le profil console (scripts/console.sh).'))}`;
  const action = async (code, chemin, conf) => {
    if (conf && !(await confirmer({ ...conf, mention: 'L’action est tracée dans le journal du connecteur.' }))) return;
    try { await api('POST', '/connecteurs/' + encodeURIComponent(code) + chemin); notifier(code + ' : effectué.'); } catch (e) { notifier(e.message, 'ko'); }
    ecranSystemes();
  };
  $$('[data-arreter]').forEach(b => b.onclick = () => action(b.dataset.arreter, '/arreter', { titre: 'Suspendre ' + b.dataset.arreter + ' ?', message: 'Le listener est arrêté ; le lot en cours est conservé.', libelle: 'Suspendre', destructif: true }));
  $$('[data-demarrer]').forEach(b => b.onclick = () => action(b.dataset.demarrer, '/demarrer'));
}

async function ecranTranscos() {
  const defs = await definitions();
  const avec = etat.flux.filter(f => Object.keys(defs[f.code]?.transcos || {}).length);
  $('#principal').innerHTML = `${entetePage('Transcodifications', 'Tables de correspondance des fiches (§ 7), telles que le middleware les applique')}
    ${avec.map(f => carte(`${f.code} · ${f.libelle}`, Object.entries(defs[f.code].transcos).map(([n, t]) => tableCorrespondance(n, t, (defs[f.code].referentiels || {})[n], defs[f.code].erreurs)).join(''))).join('') || carte('Tables', etatVide('Aucune table'))}`;
}

async function ecranPlanification() {
  const [cxs, defs] = await Promise.all([connecteurs(), definitions()]);
  const idx = parCode(cxs);
  $('#principal').innerHTML = `${entetePage('Planification', 'Déclenchement de chaque flux')}
    ${carte('Flux', `<div class="defile"><table><thead><tr><th>Flux</th><th>Déclenchement</th><th>Détail</th><th>Prochaine exécution</th></tr></thead><tbody>
      ${etat.flux.map(f => { const [t, d, n] = planificationDe(defs[f.code] || {}, idx[f.code]);
        return `<tr><td><a class="mono" href="#/flux/${esc(f.code)}/planification">${esc(f.code)}</a></td><td>${pastille(t, n)}</td><td class="mono">${esc(d)}</td><td>${NON_DISPO}</td></tr>`; }).join('')}
    </tbody></table></div>`)}`;
}

async function ecranAudit() {
  $('#principal').innerHTML = `${entetePage('Journal d\'audit', 'Qui a fait quoi, quand et pourquoi')}
    ${carte('Actions tracées', etatVide('Journal d\'audit non disponible', 'Le middleware n\'expose pas encore de journal d\'audit (TODO_API.md). Les actions sur les connecteurs sont visibles dans le journal de chaque flux (onglet Vue d\'ensemble).'))}`;
}

async function ecranParametres() {
  const v = await api('GET', '/version').catch(() => ({}));
  const r = etat.rabbit;
  $('#principal').innerHTML = `${entetePage('Paramètres', 'Configuration en lecture seule')}
    <div class="grille deux">
      ${carte('Application', `<dl class="dl"><dt>Version</dt><dd class="mono">${esc(v.version || '—')}</dd><dt>Compilée le</dt><dd>${dateFr(v.compileLe)}</dd>
        <dt>Fonctions</dt><dd class="mono">${esc((v.fonctions || []).join(', '))}</dd><dt>Environnement</dt><dd>${NON_DISPO}</dd><dt>Utilisateur / rôle</dt><dd>${NON_DISPO}</dd></dl>`)}
      ${carte('RabbitMQ', r ? `<dl class="dl"><dt>État</dt><dd>${r.connecte ? pastille('Connecté', 'ok') : pastille('Injoignable', 'ko')}</dd><dt>Adresse</dt><dd class="mono">${esc(r.adresse || '—')}</dd>
        ${r.erreur ? `<dt>Erreur</dt><dd>${esc(r.erreur)}</dd>` : ''}<dt>Files</dt><dd class="mono">${esc((r.files || []).join(', ') || '—')}</dd></dl>` : etatVide('Connecteurs désactivés'))}
    </div>`;
}

/* ======================= Démarrage ======================= */
async function majBadgeRejets() {
  const n = rejetsDe(await connecteurs()).length;
  const b = $('#badge-rejets');
  b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  b.setAttribute('aria-label', n + ' rejet(s) à traiter');
}

(async () => {
  etatRabbit(); setInterval(etatRabbit, 15000);
  api('GET', '/version').then(v => { if (v.compileLe) $('#version').textContent = 'Version du ' + dateFr(v.compileLe); }).catch(() => {});
  try { etat.flux = await api('GET', '/flux'); }
  catch (e) { $('#principal').innerHTML = `<div class="alerte ko">Console indisponible : ${esc(e.message)}</div>`; return; }
  majBadgeRejets(); setInterval(majBadgeRejets, 15000);
  router();
})();
