'use strict';
const API = '/console/api';
const LIB = { RABBITMQ_JSON: 'RabbitMQ JSON', REST_JSON: 'API REST', BATCH_CSV: 'Batch CSV (SFTP/CFT)', SQL: 'Extraction SQL' };
const MODE = { RABBITMQ_JSON: 'asynchrone', REST_JSON: 'synchrone', BATCH_CSV: 'asynchrone', SQL: 'batch' };
const etat = { flux: [], code: null, def: null, yaml: '', brouillon: null, onglet: 'tester', resultat: null };

const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const puce = (t, c = '') => `<span class="puce ${esc(c || t)}">${esc(t)}</span>`;
const lib = c => LIB[c] || c || '?';

async function api(methode, chemin, corps, type = 'application/json') {
  const opt = { method: methode, headers: {} };
  if (corps instanceof FormData) opt.body = corps;
  else if (corps !== undefined) { opt.headers['Content-Type'] = type; opt.body = type === 'application/json' ? JSON.stringify(corps) : corps; }
  const r = await fetch(API + chemin, opt);
  const t = await r.text();
  const d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(d?.erreur || `HTTP ${r.status}`);
  return d;
}

/* ---------------- Liste des flux ---------------- */
async function chargerListe(selection) {
  etat.flux = await api('GET', '/flux');
  $('#liste-flux').innerHTML = etat.flux.map(f => `
    <div class="carte ${f.code === etat.code ? 'active' : ''}" data-code="${esc(f.code)}">
      <div class="ligne"><span class="code">${esc(f.code)}</span>${puce(f.statut || '—')}</div>
      <div class="lib">${esc(f.libelle || '')}</div>
      <div class="ligne"><span class="puce cx">${esc(lib(f.pattern?.entree))} → ${esc(lib(f.pattern?.sortie))}</span></div>
      <div class="lib" style="margin-top:4px">${esc(f.pattern?.cardinalite || '')}</div>
    </div>`).join('');
  document.querySelectorAll('.carte').forEach(c => c.onclick = () => ouvrir(c.dataset.code));
  if (selection) ouvrir(selection);
}

async function ouvrir(code) {
  const d = await api('GET', '/flux/' + encodeURIComponent(code));
  etat.code = code; etat.def = d.definition; etat.yaml = d.yaml; etat.brouillon = null; etat.resultat = null;
  document.querySelectorAll('.carte').forEach(c => c.classList.toggle('active', c.dataset.code === code));
  afficher();
}

/* ---------------- Vue d'un flux ---------------- */
function afficher() {
  const d = etat.def;
  const p = d.pattern || {};
  $('#principal').innerHTML = `
    <div class="ligne"><h1>${esc(d.code)} – ${esc(d.libelle || '')}</h1>${puce(d.statut || '—')}${etat.brouillon ? puce('non enregistré', 'att') : ''}</div>
    <div class="doux">${esc(d.version || '')} · fiche ${esc(d.fiche || '—')}</div>
    <div class="chaine" style="margin-top:12px">
      <div class="maillon"><div class="t">CI-A · ${esc(lib(p.entree))} <span class="puce">${esc(MODE[p.entree] || '')}</span></div><div class="d">${esc(d.entree?.endpoint || '')}</div></div>
      <div class="fleche">→</div>
      <div class="maillon"><div class="t">Middleware · ${esc(p.cardinalite || '')}</div><div class="d">Contrôles du contrat · mapping · transcodifications · ${d.entree?.politiqueAnomalie === 'TRANSMETTRE' ? 'anomalies transmises et journalisées' : 'non-conformes rejetés'}</div></div>
      <div class="fleche">→</div>
      <div class="maillon"><div class="t">CI-B · ${esc(lib(p.sortie))} <span class="puce">${esc(MODE[p.sortie] || '')}</span></div><div class="d">${esc(d.sortie?.endpoint || '')}</div></div>
    </div>
    <div class="onglets">
      ${['tester:Tester', 'fiche:Fiche du flux', 'yaml:Définition YAML'].map(o => { const [k, t] = o.split(':'); return `<button data-o="${k}" class="${etat.onglet === k ? 'actif' : ''}">${t}</button>`; }).join('')}
    </div>
    <div id="contenu"></div>`;
  document.querySelectorAll('.onglets button').forEach(b => b.onclick = () => { etat.onglet = b.dataset.o; afficher(); });
  ({ tester: ongletTester, fiche: ongletFiche, yaml: ongletYaml })[etat.onglet]();
}

/* ---------------- Onglet Tester ---------------- */
function ongletTester() {
  const d = etat.def;
  const exemples = d.exemples || [];
  const etapes = d.sortie?.etapes || [];
  $('#contenu').innerHTML = `
    <div class="deux">
      <div class="panneau">
        <div class="ligne"><b>Entrée (${esc(lib(d.entree?.type))})</b>
          <select id="exemple">${exemples.map((e, i) => `<option value="${i}">${esc(e.nom)}</option>`).join('')}<option value="-1">Saisie libre</option></select></div>
        <div class="doux" id="origine" style="margin:6px 0"></div>
        <textarea id="entree" spellcheck="false"></textarea>
      </div>
      <div class="panneau">
        <b>Options d'exécution</b>
        <table class="options" style="margin-top:6px"><tbody id="options"></tbody></table>
        <button class="btn" id="ajout-option" style="margin-top:6px">+ option</button>
        ${etapes.length ? `<h2>Réponses simulées de ${esc(lib(d.sortie.type))}</h2>
          <table><thead><tr><th>Étape</th><th>Statut HTTP</th><th>Corps de réponse</th></tr></thead><tbody>
          ${etapes.map(e => `<tr><td><b>${esc(e.nom)}</b><div class="doux">${esc(e.methode || 'POST')} ${esc(e.chemin)}</div></td>
            <td><select data-etape="${esc(e.nom)}" class="statut-sim">${[200, 201, 409, 400, 401, 404, 422, 500, 503].map(s => `<option ${s === (e.simulation?.statut ?? 200) ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
            <td><input data-corps="${esc(e.nom)}" value="${esc(e.simulation?.corps || '')}" style="width:100%"></td></tr>`).join('')}
          </tbody></table>
          <div class="doux" style="font-size:12px;margin-top:4px">Succès ${esc(JSON.stringify(etapes[0].codes?.succes || []))} · rejet sans retry ${esc(JSON.stringify(etapes[0].codes?.rejet || []))} · retry ${esc(JSON.stringify(etapes[0].codes?.retry || []))}. Pour un lot : statuts par ligne séparés par des virgules (ex. 200,422,503) dans une option <code>reponse.${esc(etapes[0].nom)}</code>.</div>` : ''}
        <div style="margin-top:12px"><button class="btn primaire" id="executer">▶ Exécuter le test</button></div>
      </div>
    </div>
    <div id="resultat"></div>`;
  const choisir = () => {
    const i = +$('#exemple').value;
    const ex = exemples[i];
    $('#entree').value = ex ? ex.entree : '';
    $('#origine').textContent = ex ? 'Origine : ' + (ex.origine || '') : '';
    const opts = { dateTraitement: '', ...(ex?.options || {}) };
    $('#options').innerHTML = Object.entries(opts).map(([k, v]) => ligneOption(k, v)).join('');
  };
  $('#exemple').onchange = choisir;
  $('#ajout-option').onclick = () => $('#options').insertAdjacentHTML('beforeend', ligneOption('', ''));
  $('#executer').onclick = executer;
  choisir();
  if (etat.resultat) afficherResultat(etat.resultat);
}

const ligneOption = (k, v) => `<tr><td><input class="opt-k" value="${esc(k)}" placeholder="clé"></td><td><input class="opt-v" value="${esc(v)}" placeholder="valeur"></td></tr>`;

async function executer() {
  const options = {};
  document.querySelectorAll('#options tr').forEach(tr => { const k = $('.opt-k', tr).value.trim(); if (k) options[k] = $('.opt-v', tr).value; });
  document.querySelectorAll('.statut-sim').forEach(s => { if (!options['reponse.' + s.dataset.etape]) options['reponse.' + s.dataset.etape] = s.value; });
  document.querySelectorAll('[data-corps]').forEach(i => { options['corps.' + i.dataset.corps] = i.value; });
  const ex = (etat.def.exemples || [])[+$('#exemple').value];
  if (ex) options.exemple = ex.nom;
  $('#executer').disabled = true;
  try {
    etat.resultat = await api('POST', '/tester', { code: etat.brouillon ? null : etat.code, yaml: etat.brouillon ? etat.yaml : null, entree: $('#entree').value, options });
    afficherResultat(etat.resultat);
  } catch (e) {
    $('#resultat').innerHTML = `<div class="alerte ko">${esc(e.message)}</div>`;
  } finally { $('#executer').disabled = false; }
}

function afficherResultat(r) {
  const cmp = r.comparaisons || [];
  $('#resultat').innerHTML = `
    <div class="panneau">
      <div class="ligne"><h2 style="margin:0">Résultat</h2>${puce(r.statut)}<span class="doux">${esc(r.pattern || '')}</span></div>
      <div class="doux" style="margin-top:4px">${esc(r.resume || '')}</div>
      ${cmp.length ? `<h2>Comparaison avec la fiche</h2>${cmp.map(c => `<div>${c.identique ? '<span class="ok-txt">✔</span>' : '<span class="ko-txt">✘</span>'} <b>${esc(c.sortie)}</b> ${c.identique ? '<span class="doux">identique à la fiche</span>' : esc(c.difference || '')}</div>`).join('')}` : ''}
      <h2>Étapes</h2><div class="etapes">${(r.etapes || []).map(e => `<div>${puce(e.statut)} <b>${esc(e.nom)}</b> <span class="doux">${esc(e.detail || '')}</span></div>`).join('')}</div>
    </div>
    <div class="panneau"><h2 style="margin-top:0">Unités traitées</h2><div class="defile"><table>
      <thead><tr><th>#</th><th>Identifiant</th><th>Statut</th><th>Code</th><th>Message / anomalies</th></tr></thead><tbody>
      ${(r.unites || []).map(u => `<tr><td>${u.numero}</td><td><code>${esc(u.identifiant || '')}</code></td><td>${puce(u.statut || '—')}</td><td>${esc(u.code || '')}</td>
        <td>${esc(u.message || '')}${(u.anomalies || []).length ? '<div class="doux">' + u.anomalies.map(a => esc(a.code + ' · ' + a.message)).join('<br>') + '</div>' : ''}
        ${(u.trace || []).length ? `<details><summary class="doux">Trace du mapping (${u.trace.length} champs)</summary><table><thead><tr><th>Cible</th><th>Source</th><th>Valeur source</th><th>Règle</th><th>Valeur</th></tr></thead><tbody>
          ${u.trace.map(t => `<tr><td><b>${esc(t.cible)}</b></td><td><code>${esc(t.source)}</code></td><td>${esc(t.valeurSource)}</td><td class="doux">${esc(t.regle)}</td><td>${t.anomalie ? `<span class="ko-txt">${esc(t.anomalie)}</span>` : esc(t.valeur)}</td></tr>`).join('')}
        </tbody></table></details>` : ''}</td></tr>`).join('')}
      </tbody></table></div></div>
    <div class="panneau"><h2 style="margin-top:0">Sorties produites (simulées)</h2>
      ${(r.sorties || []).length ? r.sorties.map(s => `<div class="sortie">
        <div class="entete">${puce(s.type, 'cx')}<b>${esc(s.nom)}</b><span class="doux">${esc(s.destination || '')}</span>${s.statutSimule ? puce('HTTP ' + s.statutSimule, s.statutSimule < 300 ? 'ok' : s.statutSimule < 500 ? 'ko' : 'att') : ''}</div>
        ${s.commentaire ? `<div class="doux">${esc(s.commentaire)}</div>` : ''}
        ${s.entetes ? `<pre>${esc(Object.entries(s.entetes).map(([k, v]) => k + ': ' + v).join('\n'))}</pre>` : ''}
        ${s.contenu ? `<pre>${esc(formater(s.contenu))}</pre>` : ''}
        ${s.reponseSimulee ? `<div class="doux">Réponse simulée : <code>${esc(s.reponseSimulee)}</code></div>` : ''}
      </div>`).join('') : '<div class="doux">Aucune sortie.</div>'}
    </div>`;
}

function formater(t) { return t; } // le serveur indente déjà le JSON ; JSON.parse perdrait les zéros des montants (1523.50)

/* ---------------- Onglet Fiche ---------------- */
function ongletFiche() {
  const d = etat.def;
  const regles = (titre, l) => `<h2>${esc(titre)}</h2><div class="defile"><table><thead><tr><th>Champ cible</th><th>Origine</th><th>Transformations</th><th>Condition</th><th>Obl.</th></tr></thead><tbody>
    ${(l || []).map(r => `<tr><td><b>${esc(r.cible)}</b>${r.type ? ' <span class="doux">' + esc(r.type) + '</span>' : ''}</td>
      <td>${r.constante != null ? 'constante <code>' + esc(r.constante) + '</code>' : r.modele ? '<code>' + esc(r.modele) + '</code>' : r.source ? '<code>' + esc(r.source) + '</code>' : '<span class="doux">vide</span>'}</td>
      <td>${(r.transformations || []).map(t => '<code>' + esc(t) + '</code>').join(' → ')}${r.description && r.description.startsWith('TODO') ? '<div class="ko-txt">' + esc(r.description) + '</div>' : ''}</td>
      <td>${esc(r.condition || '')}</td><td>${r.obligatoire ? 'O' : r.obligatoireSi ? 'C' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  $('#contenu').innerHTML = `
    <div class="panneau"><b>Description</b><div style="margin-top:6px">${esc(d.pattern?.description || '')}</div>
      ${d.entree?.mode || d.sortie?.mode ? `<div class="doux" style="margin-top:6px">Entrée : ${esc(d.entree?.mode || '—')} · Sortie : ${esc(d.sortie?.mode || '—')}</div>` : ''}</div>
    <div class="panneau">
      <h2 style="margin-top:0">Contrat d'entrée (CI-A) – contrôles techniques</h2>
      ${d.entree?.lot ? `<div>Lot CSV : entête <code>${esc((d.entree.lot.colonnes || []).join(';'))}</code> ${d.entree.lot.trailer ? '· trailer contrôlé (nombre de lignes, somme ' + esc(d.entree.lot.champSomme || '') + ')' : ''}</div>` : ''}
      ${d.entree?.cleDoublon ? `<div>Clé de doublon : <code>${esc(d.entree.cleDoublon)}</code></div>` : ''}
      <div class="defile"><table><thead><tr><th>Champ</th><th>Type</th><th>Obl.</th><th>Contrôle</th></tr></thead><tbody>
      ${(d.entree?.champs || []).map(c => `<tr><td><code>${esc(c.nom)}</code></td><td>${esc(c.type || '')}${c.format ? ' (' + esc(c.format) + ')' : ''}</td><td>${c.obligatoire ? 'O' : c.obligatoireSi ? 'C : ' + esc(c.obligatoireSi) : 'F'}</td>
        <td>${[c.longueurMax ? 'max ' + c.longueurMax : '', c.longueur ? 'longueur ' + c.longueur : '', c.regex ? 'format ' + c.regex : '', c.valeurs ? 'valeurs ' + c.valeurs.join(', ') : ''].filter(Boolean).map(esc).join(' · ')}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
    <div class="panneau">
      ${d.mapping ? regles('Mapping vers ' + lib(d.sortie?.type) + (d.sortie?.fichier?.nom ? ' – ' + d.sortie.fichier.nom : ''), d.mapping) : ''}
      ${(d.sortie?.etapes || []).map(e => regles(`Étape ${e.nom} – ${e.methode || 'POST'} ${e.chemin}`, e.corps) + (e.entetes ? `<div class="doux">En-têtes : ${Object.entries(e.entetes).map(([k, v]) => esc(k) + ' = <code>' + esc(v) + '</code>').join(' · ')}</div>` : '')).join('')}
      ${d.sortie?.fichier?.trailer ? `<div class="doux" style="margin-top:6px">Trailer : <code>${esc(d.sortie.fichier.trailer)}</code></div>` : ''}
    </div>
    <div class="panneau"><h2 style="margin-top:0">Tables de correspondance (§ 7)</h2>
      ${Object.entries(d.transcos || {}).map(([n, t]) => `<details><summary><b>${esc(n)}</b> <span class="doux">${Object.keys(t).length} entrées</span></summary><table>${Object.entries(t).map(([k, v]) => `<tr><td><code>${esc(k)}</code></td><td>${esc(v === '' ? '(vide)' : v)}</td></tr>`).join('')}</table></details>`).join('') || '<span class="doux">Aucune.</span>'}
    </div>
    <div class="panneau"><h2 style="margin-top:0">Catalogue des erreurs</h2><div class="defile"><table><thead><tr><th>Code</th><th>Niveau</th><th>Cause</th><th>Traitement</th><th>Rejeu</th></tr></thead><tbody>
      ${(d.erreurs || []).map(e => `<tr><td><b>${esc(e.code)}</b></td><td>${esc(e.niveau)}</td><td>${esc(e.cause)}</td><td>${esc(e.traitement)}</td><td>${esc(e.rejeu)}</td></tr>`).join('')}</tbody></table></div>
      ${(d.champsSensibles || []).length ? `<div class="doux" style="margin-top:8px">Données sensibles (masquées dans les journaux) : ${d.champsSensibles.map(esc).join(', ')}</div>` : ''}
    </div>
    ${(d.notes || []).length ? `<div class="panneau"><h2 style="margin-top:0">Points ouverts et notes</h2>${d.notes.map(n => `<div class="${n.startsWith('IMPORT') ? 'alerte' : ''}">${esc(n)}</div>`).join('')}</div>` : ''}`;
}

/* ---------------- Onglet YAML ---------------- */
function ongletYaml() {
  $('#contenu').innerHTML = `
    <div class="panneau">
      <div class="doux" style="margin-bottom:6px">Définition déclarative du flux. Modifiez-la puis testez-la (onglet Tester) ou enregistrez-la : le flux est rechargé sans redémarrage.</div>
      <textarea id="yaml" spellcheck="false" style="min-height:480px">${esc(etat.yaml)}</textarea>
      <div class="ligne" style="margin-top:8px">
        <button class="btn" id="tester-yaml">Tester cette version</button>
        <button class="btn primaire" id="enregistrer">Enregistrer le flux</button>
        <span id="msg-yaml" class="doux"></span>
      </div>
    </div>`;
  $('#tester-yaml').onclick = () => { etat.yaml = $('#yaml').value; etat.brouillon = true; etat.onglet = 'tester'; afficher(); };
  $('#enregistrer').onclick = enregistrer;
}

async function enregistrer() {
  try {
    const yaml = $('#yaml') ? $('#yaml').value : etat.yaml;
    const r = await api('POST', '/flux', yaml, 'text/plain');
    await chargerListe(r.code);
  } catch (e) { const m = $('#msg-yaml'); if (m) { m.className = 'ko-txt'; m.textContent = e.message; } else alert(e.message); }
}

/* ---------------- Import d'une fiche ---------------- */
$('#fichier-fiche').onchange = async ev => {
  const f = ev.target.files[0];
  if (!f) return;
  const fd = new FormData(); fd.append('fiche', f);
  $('#principal').innerHTML = '<div class="vide">Analyse de la fiche…</div>';
  try {
    const r = await api('POST', '/fiches/importer', fd);
    etat.code = r.definition.code; etat.def = r.definition; etat.yaml = r.yaml; etat.brouillon = true; etat.resultat = null; etat.onglet = 'fiche';
    afficher();
    $('#contenu').insertAdjacentHTML('afterbegin', `
      <div class="panneau">
        <div class="ligne"><h2 style="margin:0">Fiche importée : ${esc(f.name)}</h2>${r.existe ? puce('remplacera le flux existant', 'att') : puce('nouveau flux', 'ok')}</div>
        <h2>Pattern détecté à partir des contrats d'interface</h2>
        <div class="defile"><table><thead><tr><th>CI</th><th>Rôle</th><th>Connecteur</th><th>Transport et endpoint</th><th>Format</th></tr></thead><tbody>
          ${r.contrats.map(c => `<tr><td><b>${esc(c.ci)}</b></td><td>${c.role === 'ENTREE' ? 'entrée du middleware' : c.role === 'SORTIE' ? 'sortie du middleware' : '?'}</td><td>${puce(lib(c.connecteur), 'cx')}</td><td class="doux">${esc(c.transport)}</td><td class="doux">${esc(c.format)}</td></tr>`).join('')}
        </tbody></table></div>
        <div style="margin-top:8px">${Object.entries(r.statistiques).map(([k, v]) => puce(k + ' : ' + v)).join(' ')}</div>
        ${r.avertissements.length ? `<h2>À vérifier avant enregistrement</h2>${r.avertissements.map(a => `<div class="alerte">${esc(a)}</div>`).join('')}` : ''}
        <div class="ligne" style="margin-top:10px">
          <button class="btn" id="imp-tester">Tester le brouillon</button>
          <button class="btn" id="imp-yaml">Relire / corriger le YAML</button>
          <button class="btn primaire" id="imp-enregistrer">Enregistrer le flux</button>
        </div>
      </div>`);
    $('#imp-tester').onclick = () => { etat.onglet = 'tester'; afficher(); };
    $('#imp-yaml').onclick = () => { etat.onglet = 'yaml'; afficher(); };
    $('#imp-enregistrer').onclick = enregistrer;
  } catch (e) {
    $('#principal').innerHTML = `<div class="alerte ko">${esc(e.message)}</div>`;
  } finally { ev.target.value = ''; }
};

chargerListe().then(() => { if (etat.flux.length) ouvrir(etat.flux[0].code); })
  .catch(e => { $('#principal').innerHTML = `<div class="alerte ko">Console indisponible : ${esc(e.message)}</div>`; });
