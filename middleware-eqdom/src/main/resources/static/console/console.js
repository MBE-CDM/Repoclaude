'use strict';
/* Détail d'un flux et outils de test (Tester, Connecteur, Fiche, YAML), import de fiche, fichiers. */
const etat = { flux: [], code: null, def: null, yaml: '', brouillon: null, onglet: 'vue', resultat: null, cx: null, rabbit: null };

/* ---------------- Détail d'un flux : chargement, en-tête, actions ---------------- */
async function rechargerFlux(code) {
  etat.flux = await api('GET', '/flux');
  cache.defs = {};
  if (!code) return;
  etat.brouillon = null;
  const cible = '#/flux/' + encodeURIComponent(code);
  if (location.hash === cible) ouvrir(code); else location.hash = cible;
}

async function ouvrir(code) {
  const [d, cx] = await Promise.all([
    api('GET', '/flux/' + encodeURIComponent(code)),
    api('GET', '/connecteurs/' + encodeURIComponent(code)).catch(() => null)]);
  etat.code = code; etat.def = d.definition; etat.yaml = d.yaml; etat.brouillon = null; etat.resultat = null; etat.origine = d.origine; etat.cx = cx;
  afficher();
}

const ONGLETS = [['vue', "Vue d'ensemble"], ['contrats', "Contrats d'interface"], ['mapping', 'Mapping'], ['lots', 'Lots'], ['planification', 'Planification'], ['historique', 'Historique des versions'],
  null, ['tester', 'Tester'], ['connecteur', 'Connecteur (test)'], ['fiche', "Fiche d'interface"], ['yaml', 'Définition YAML']];

function afficher() {
  const d = etat.def, cx = etat.brouillon ? null : etat.cx;
  const lot = cx?.lotEnCours;
  arreterRafraichissement();
  $('#principal').innerHTML = `
    ${entetePage(`${esc(d.code)} · ${esc(d.libelle || '')}`,
      `<span class="ligne">${etat.brouillon ? pastille('Brouillon non enregistré', 'att') : pastilleFlux(cx)}${etiquette('contrat ' + (d.version || '—'))}<span class="doux">statut de la fiche : ${esc(d.statut || '—')}</span></span>
       <div style="margin-top:8px;max-width:820px">${esc(d.pattern?.description || '')}</div>`,
      `${cx?.etat === 'DEMARRE' ? '<button class="btn" id="act-suspendre">Suspendre le flux</button>' : cx?.etat === 'ARRETE' ? '<button class="btn" id="act-reprendre">Reprendre le flux</button>' : ''}
       <button class="btn" id="act-fiche">Fiche d'interface</button>
       ${lot ? `<button class="btn principal" id="act-cloturer" ${lot.lignes ? '' : 'disabled title="Le lot en cours est vide"'}>Clôturer le lot maintenant</button>` : ''}`,
      `<a href="#/tableau">Tableau de bord</a> › <a href="#/flux">Flux &amp; contrats</a> › <span aria-current="page">${esc(d.code)}</span>`)}
    ${!etat.brouillon && etat.origine === 'IMPORTE_REMPLACE_LIVRE' ? `<div class="alerte">Ce flux vient d'une fiche importée et <b>remplace la définition livrée</b> du middleware. <button class="btn petit" id="revenir-livre">Revenir à la version livrée</button></div>` : ''}
    <div class="onglets" role="tablist" aria-label="Sections du flux">
      ${ONGLETS.map(o => o ? `<button role="tab" aria-selected="${etat.onglet === o[0]}" data-o="${o[0]}" class="${etat.onglet === o[0] ? 'actif' : ''}">${o[1]}</button>` : '<span class="sep" aria-hidden="true"></span>').join('')}
    </div>
    <div id="contenu" role="tabpanel"></div>`;
  $$('.onglets button').forEach(b => b.onclick = () => changerOnglet(b.dataset.o));
  $('#act-fiche').onclick = () => changerOnglet('fiche');
  $('#act-suspendre') && ($('#act-suspendre').onclick = () => actionFlux('/arreter', { titre: `Suspendre ${d.code} ?`, message: 'Le listener est arrêté : les nouveaux messages restent dans la file et le lot en cours est conservé.', libelle: 'Suspendre le flux', destructif: true }));
  $('#act-reprendre') && ($('#act-reprendre').onclick = () => actionFlux('/demarrer', { titre: `Reprendre ${d.code} ?`, message: 'Le listener redémarre et consomme les messages en attente.', libelle: 'Reprendre le flux' }));
  $('#act-cloturer') && ($('#act-cloturer').onclick = () => actionFlux('/cloturer', { titre: `Clôturer le lot ${d.code} maintenant ?`, message: `Le lot en cours (<b>${nombre(lot.lignes)}</b> ligne(s), montant <b>${montant(lot.somme)}</b>) est clôturé avant le cut-off et déposé sur <span class="mono">${esc(lot.depot)}</span>.`, libelle: 'Clôturer et déposer' }));
  $('#revenir-livre') && ($('#revenir-livre').onclick = async () => {
    if (!(await confirmer({ titre: 'Revenir à la version livrée ?', message: `La version importée de ${esc(d.code)} est supprimée ; la définition livrée est rechargée.`, libelle: 'Revenir à la version livrée', destructif: true }))) return;
    try { await api('DELETE', '/flux/' + encodeURIComponent(d.code) + '/import'); await rechargerFlux(d.code); } catch (e) { notifier(e.message, 'ko'); }
  });
  ({ vue: ongletVue, contrats: ongletContrats, mapping: ongletMapping, lots: ongletLots, planification: ongletPlanification, historique: ongletHistorique,
     tester: ongletTester, connecteur: ongletConnecteur, fiche: ongletFiche, yaml: ongletYaml }[etat.onglet] || ongletVue)();
  if (!etat.brouillon && ['vue', 'lots', 'contrats'].includes(etat.onglet)) minuterie = setInterval(rafraichirFlux, 5000);
}

function changerOnglet(o) {
  etat.onglet = o;
  if (!etat.brouillon && etat.code) history.replaceState(null, '', '#/flux/' + encodeURIComponent(etat.code) + '/' + o);
  afficher();
}

async function rafraichirFlux() {
  const cx = await api('GET', '/connecteurs/' + encodeURIComponent(etat.code)).catch(() => null);
  if (etat.brouillon || !$('#contenu') || document.querySelector('dialog[open]')) return;
  if (JSON.stringify(cx) !== JSON.stringify(etat.cx)) { etat.cx = cx; afficher(); }
}

/* Actions sensibles : confirmation, appel de l'API existante, puis rafraîchissement. */
async function actionFlux(chemin, conf) {
  if (!(await confirmer({ ...conf, mention: 'L’action est tracée dans le journal du connecteur.' }))) return;
  try { await api('POST', '/connecteurs/' + encodeURIComponent(etat.code) + chemin); notifier(conf.libelle + ' : effectué.'); }
  catch (e) { notifier(e.message, 'ko'); }
  etat.cx = await api('GET', '/connecteurs/' + encodeURIComponent(etat.code)).catch(() => etat.cx);
  afficher();
}

async function etatRabbit() {
  try {
    const r = await api('GET', '/rabbitmq');
    etat.rabbit = r;
    $('#etat-rabbit').innerHTML = r.connecte ? pastille('RabbitMQ connecté', 'ok') : pastille('RabbitMQ injoignable', 'ko');
    $('#etat-rabbit').title = (r.adresse || '') + (r.erreur ? ' – ' + r.erreur : '') + (r.files ? '\nFiles créées : ' + r.files.join(', ') : '');
  } catch { etat.rabbit = null; $('#etat-rabbit').innerHTML = pastille('Connecteurs désactivés', 'info'); }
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
        <div class="ligne" style="margin-top:12px"><button class="btn primaire" id="executer">▶ Exécuter le test (simulé)</button>
          ${d.entree?.type === 'RABBITMQ_JSON' ? '<button class="btn" id="publier-rmq">Publier dans RabbitMQ (comme XLoan)</button>' : ''}</div>
        <div class="doux" style="font-size:12px;margin-top:4px">« Exécuter le test » simule tout et n'envoie rien.${d.entree?.type === 'RABBITMQ_JSON' ? ' « Publier dans RabbitMQ » envoie réellement les messages sur la file de la fiche (un message par objet du tableau) ; suivez-les dans l\u2019onglet Connecteur.' : ''}</div>
        <div id="retour-rmq"></div>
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
  $('#publier-rmq') && ($('#publier-rmq').onclick = async () => {
    const b = $('#publier-rmq'); b.disabled = true;
    try {
      const r = await api('POST', '/connecteurs/' + encodeURIComponent(etat.code) + '/injecter', $('#entree').value, 'text/plain');
      $('#retour-rmq').innerHTML = `<div class="alerte ok">${esc(r.resultat)}</div>`;
    } catch (e) { $('#retour-rmq').innerHTML = `<div class="alerte ko">${esc(e.message)}</div>`; }
    finally { b.disabled = false; etatRabbit(); }
  });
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
      <div class="doux" style="margin-bottom:8px">Les fichiers sont modifiables ci-dessous : « Enregistrer » les écrit dans le dépôt local (bouton « Fichiers » en haut), « Télécharger » les enregistre sur ce poste.</div>
      ${(r.sorties || []).length ? r.sorties.map((s, i) => `<div class="sortie">
        <div class="entete">${puce(s.type, 'cx')}<b>${esc(s.nom)}</b><span class="doux">${esc(s.destination || '')}</span>${s.statutSimule ? puce('HTTP ' + s.statutSimule, s.statutSimule < 300 ? 'ok' : s.statutSimule < 500 ? 'ko' : 'att') : ''}</div>
        ${s.commentaire ? `<div class="doux">${esc(s.commentaire)}</div>` : ''}
        ${s.entetes ? `<pre>${esc(Object.entries(s.entetes).map(([k, v]) => k + ': ' + v).join('\n'))}</pre>` : ''}
        ${s.type === 'FICHIER' && s.contenu ? `<textarea class="fichier-edit" data-i="${i}" spellcheck="false">${esc(s.contenu)}</textarea>
          <div class="ligne" style="margin-top:6px"><button class="btn primaire" data-enreg="${i}">Enregistrer dans le dépôt</button><button class="btn" data-telech="${i}">Télécharger</button><span class="doux" id="enreg-${i}"></span></div>`
          : s.contenu ? `<pre>${esc(formater(s.contenu))}</pre>` : ''}
        ${s.reponseSimulee ? `<div class="doux">Réponse simulée : <code>${esc(s.reponseSimulee)}</code></div>` : ''}
      </div>`).join('') : '<div class="doux">Aucune sortie.</div>'}
    </div>`;
  const sorties = r.sorties || [];
  const sem = sorties.find(x => x.nom === 'semaphore');
  const texte = i => document.querySelector(`.fichier-edit[data-i="${i}"]`).value;
  document.querySelectorAll('[data-telech]').forEach(b => b.onclick = () => telecharger(nomFichier(sorties[b.dataset.telech].destination), texte(b.dataset.telech)));
  document.querySelectorAll('[data-enreg]').forEach(b => b.onclick = async () => {
    const s = sorties[b.dataset.enreg];
    const chemin = cheminDepot(s.destination);
    const espace = s.nom === 'compteRendu' ? 'middleware' : 'hub';
    const semaphore = s.nom === 'fichier' && sem ? nomFichier(sem.destination) : '';
    try {
      const res = await api('PUT', `/fichiers?espace=${espace}&chemin=${encodeURIComponent(chemin)}${semaphore ? '&semaphore=' + encodeURIComponent(semaphore) : ''}`, texte(b.dataset.enreg), 'text/plain');
      $('#enreg-' + b.dataset.enreg).innerHTML = `<span class="ok-txt">✔ enregistré : ${esc(res.emplacement)}${semaphore ? ' (+ ' + esc(semaphore) + ')' : ''}</span>`;
    } catch (e) { $('#enreg-' + b.dataset.enreg).innerHTML = `<span class="ko-txt">${esc(e.message)}</span>`; }
  });
}

/* ---------------- Fichiers (dépôts locaux) ---------------- */
const nomFichier = d => String(d || 'fichier.txt').split('/').pop();
function cheminDepot(d) {
  d = String(d || '');
  const m = d.match(/^[a-z]+:\/\/[^/]+(\/.*)$/i);
  return m ? m[1] : d.startsWith('/') ? d : '/' + nomFichier(d);
}
function telecharger(nom, contenu) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type: 'text/plain;charset=utf-8' }));
  a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function ouvrirFichiers(selection) {
  const d = await api('GET', '/fichiers');
  const LIBE = { hub: 'Déposés par le middleware (SFTP du Hub, simulé)', middleware: 'Reçus par le middleware (SFTP du middleware : lots entrants, comptes rendus)' };
  $('#zone-fichiers').innerHTML = `
    <div class="deux">
      <div>${Object.entries(d).map(([e, v]) => `<div class="panneau"><h2 style="margin-top:0">${esc(LIBE[e])}</h2><div class="doux" style="margin-bottom:6px"><code>${esc(v.racine)}</code></div>
        ${v.fichiers.length ? `<table>${v.fichiers.map(f => `<tr><td><a href="#" data-e="${e}" data-c="${esc(f.chemin)}">${esc(f.chemin)}</a></td><td class="doux">${f.taille} o</td><td class="doux">${dateFr(f.modifie)}</td></tr>`).join('')}</table>` : '<div class="doux">Aucun fichier.</div>'}</div>`).join('')}
      </div>
      <div class="panneau" id="editeur">
        <h2 style="margin-top:0">Éditeur</h2>
        <div class="ligne"><select id="f-espace"><option value="hub">Déposés (hub)</option><option value="middleware">Reçus (middleware)</option></select>
          <input id="f-chemin" placeholder="/in/fpay-01/MON_FICHIER.csv" style="flex:1;min-width:200px"></div>
        <textarea id="f-contenu" spellcheck="false" style="margin-top:8px;min-height:360px"></textarea>
        <div class="ligne" style="margin-top:8px">
          <button class="btn primaire" id="f-enreg">Enregistrer</button>
          <label class="doux"><input type="checkbox" id="f-sem"> créer le sémaphore .ok</label>
          <button class="btn" id="f-telech">Télécharger</button>
          <button class="btn" id="f-suppr">Supprimer</button>
          <span id="f-msg"></span>
        </div>
      </div>
    </div>`;
  const msg = (t, ok = true) => $('#f-msg').innerHTML = `<span class="${ok ? 'ok-txt' : 'ko-txt'}">${esc(t)}</span>`;
  const charger = async (e, c) => {
    $('#f-espace').value = e; $('#f-chemin').value = c;
    const r = await fetch(API + `/fichiers/contenu?espace=${e}&chemin=${encodeURIComponent(c)}`);
    $('#f-contenu').value = await r.text(); $('#f-msg').innerHTML = '';
  };
  document.querySelectorAll('[data-c]').forEach(a => a.onclick = ev => { ev.preventDefault(); charger(a.dataset.e, a.dataset.c); });
  $('#f-enreg').onclick = async () => {
    const c = $('#f-chemin').value.trim(); if (!c) return msg('indiquez un chemin', false);
    const sem = $('#f-sem').checked ? nomFichier(c).replace(/\.[^.]+$/, '') + '.ok' : '';
    try { await api('PUT', `/fichiers?espace=${$('#f-espace').value}&chemin=${encodeURIComponent(c)}${sem ? '&semaphore=' + encodeURIComponent(sem) : ''}`, $('#f-contenu').value, 'text/plain'); ouvrirFichiers([$('#f-espace').value, c, $('#f-contenu').value]); }
    catch (e) { msg(e.message, false); }
  };
  $('#f-telech').onclick = () => telecharger(nomFichier($('#f-chemin').value), $('#f-contenu').value);
  $('#f-suppr').onclick = async () => {
    const c = $('#f-chemin').value.trim(); if (!c || !confirm('Supprimer ' + c + ' ?')) return;
    try { await api('DELETE', `/fichiers?espace=${$('#f-espace').value}&chemin=${encodeURIComponent(c)}`); ouvrirFichiers(); } catch (e) { msg(e.message, false); }
  };
  if (selection) { $('#f-espace').value = selection[0]; $('#f-chemin').value = selection[1]; $('#f-contenu').value = selection[2]; msg('✔ enregistré'); }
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
      ${Object.entries(d.transcos || {}).map(([n, t]) => tableCorrespondance(n, t, (d.referentiels || {})[n])).join('') || '<span class="doux">Aucune.</span>'}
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
    const code = (yaml.match(/^code:\s*(\S+)/m) || [])[1];
    const existant = etat.flux.find(f => f.code === code);
    if (existant && etat.brouillon && !confirm(`Un flux ${code} existe déjà (${existant.statut}${existant.origine === 'LIVRE' ? ', version livrée' : ''}).\nL'enregistrer le remplacera.\n\nContinuer ?`)) return;
    const r = await api('POST', '/flux', yaml, 'text/plain');
    await rechargerFlux(r.code);
  } catch (e) { const m = $('#msg-yaml'); if (m) { m.className = 'ko-txt'; m.textContent = e.message; } else alert(e.message); }
}

/* ---------------- Import d'une fiche ---------------- */
$('#fichier-fiche').onchange = async ev => {
  const f = ev.target.files[0];
  if (!f) return;
  const fd = new FormData(); fd.append('fiche', f);
  $('#principal').innerHTML = '<div class="vide">Analyse de la fiche…</div>'; arreterRafraichissement();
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

/* ---------------- Connecteurs (listener par flux) ---------------- */
let minuterie = null;
function arreterRafraichissement() { if (minuterie) clearInterval(minuterie); minuterie = null; }
const ETATS = { DEMARRE: 'ok', ARRETE: 'att', ERREUR: 'ko', NON_PILOTABLE: '' };
const LIBC = { recus: 'reçus', acceptes: 'acceptés', rejetes: 'rejetés', doublons: 'doublons', erreursTechniques: 'erreurs techniques', lotsDeposes: 'fichiers déposés', echecsDepot: 'échecs de dépôt' };

function ongletConnecteur() {
  $('#contenu').innerHTML = '<div id="cx">Chargement…</div>';
  rafraichirConnecteur();
  minuterie = setInterval(() => { if (!document.querySelector('#cx textarea:focus')) rafraichirConnecteur(true); }, 3000);
}

async function rafraichirConnecteur(silencieux) {
  try { dessinerConnecteur(await api('GET', '/connecteurs/' + encodeURIComponent(etat.code))); }
  catch (e) { if (!silencieux) $('#cx').innerHTML = `<div class="alerte ko">${esc(e.message)}</div>`; }
}

function exempleInjection(c) {
  const ex = (etat.def.exemples || [])[0];
  return ex ? ex.entree : '';
}

function dessinerConnecteur(c) {
  const cx = $('#cx'); if (!cx) return;
  const saisie = $('#cx-entree')?.value;
  const pilotable = c.etat !== 'NON_PILOTABLE';
  const action = { 'Listener RabbitMQ': 'Publier sur la file (comme XLoan)', 'Répertoire surveillé (lot + .ok)': 'Déposer le lot + .ok', 'API exposée (synchrone)': 'Appeler l’API' }[c.typeListener];
  const lot = c.lotEnCours;
  cx.innerHTML = `
    <div class="panneau">
      <div class="ligne" style="justify-content:space-between">
        <div class="ligne">${puce(c.typeListener, 'cx')}${puce(c.etat, ETATS[c.etat])}</div>
        <div class="ligne">${pilotable ? (c.etat === 'DEMARRE' ? '<button class="btn" id="cx-arreter">Arrêter le listener</button>' : '<button class="btn primaire" id="cx-demarrer">Démarrer le listener</button>') : ''}</div>
      </div>
      <div style="margin-top:8px"><code>${esc(c.listener)}</code></div>
      ${c.typeListener === 'Listener RabbitMQ' && c.etat === 'DEMARRE' ? '<div class="doux" style="margin-top:6px">Listener démarré : chaque message publié est consommé aussitôt, la file reste donc à 0. Les messages acceptés vont dans le lot en cours, les rejetés en DLQ. Pour voir la file se remplir, arrêtez le listener puis publiez.</div>' : ''}
      ${c.erreur ? `<div class="alerte ko">${esc(c.erreur)}</div>` : ''}
      <div class="compteurs">${Object.entries(c.compteurs).map(([k, v]) => `<div><b>${v}</b><span>${esc(LIBC[k] || k)}</span></div>`).join('')}
        ${c.fileEnAttente !== undefined ? `<div><b>${c.fileEnAttente < 0 ? '—' : c.fileEnAttente}</b><span>en file</span></div><div class="${c.dlq > 0 ? 'ko-txt' : ''}"><b>${c.dlq < 0 ? '—' : c.dlq}</b><span>en DLQ</span></div>` : ''}
      </div>
    </div>
    ${lot ? `<div class="panneau">
      <div class="ligne" style="justify-content:space-between"><h2 style="margin:0">Lot en cours</h2><button class="btn primaire" id="cx-cloturer" ${lot.lignes ? '' : 'disabled'}>Clôturer et déposer</button></div>
      <div class="ligne" style="margin-top:8px">${puce(lot.lignes + ' ligne(s)', lot.lignes ? 'cx' : '')}<span>somme ${esc(lot.somme)}</span><span class="doux">depuis ${esc(heure(lot.depuis))}</span>
      <span class="doux">cut-off : ${esc(lot.cutoff || 'manuel')}</span></div>
      <div class="doux" style="margin-top:4px">Dépôt : ${esc(lot.depot)}</div>
    </div>` : ''}
    ${pilotable ? `<div class="panneau">
      <h2 style="margin-top:0">Injecter une entrée de test par le vrai canal</h2>
      <div class="doux" style="margin-bottom:6px">${c.typeListener === 'Listener RabbitMQ' ? 'Un tableau JSON est publié en un message par objet.' : c.typeListener.startsWith('Répertoire') ? 'Le lot est déposé dans le répertoire surveillé avec son sémaphore .ok, puis traité ; le compte rendu est déposé pour l’émetteur.' : 'La requête est envoyée à l’API exposée ; la réponse HTTP s’affiche ci-dessous.'}</div>
      <textarea id="cx-entree" style="min-height:140px"></textarea>
      <div class="ligne" style="margin-top:8px">
        ${c.typeListener.startsWith('Répertoire') ? '<input id="cx-nom" placeholder="nom du lot (ex. SORT_20261127_001.csv)" style="min-width:280px">' : ''}
        <button class="btn primaire" id="cx-injecter" ${c.etat === 'ERREUR' ? 'disabled' : ''}>${esc(action || 'Envoyer')}</button>
        ${c.fileEnAttente !== undefined ? '<button class="btn" id="cx-dlq">Lire et vider la DLQ</button>' : ''}
      </div>
      <div id="cx-retour"></div>
    </div>` : `<div class="alerte">Flux batch : pas de listener. Le job est lancé par l'ordonnanceur ; utilisez l'onglet Tester pour vérifier le mapping.</div>`}
    <div class="panneau"><h2 style="margin-top:0">Fichiers déposés</h2>
      ${c.lots.length ? `<div class="defile"><table><tr><th>Fichier</th><th>Lignes</th><th>Somme</th><th>Statut</th><th>Clôturé</th><th>Destination</th><th></th></tr>
      ${c.lots.map(l => `<tr><td><a href="#" data-voir="${esc(l.nom)}">${esc(l.nom)}</a></td><td>${l.lignes}</td><td>${esc(l.somme)}</td><td>${puce(l.statut, l.statut === 'DEPOSE' ? 'ok' : 'ko')}${l.erreur ? `<div class="ko-txt">${esc(l.erreur)}</div>` : ''}</td><td>${esc(heure(l.clotureLe))}</td><td class="doux">${esc(l.destination || '')}</td>
        <td>${l.statut !== 'DEPOSE' ? `<button class="btn" data-redeposer="${esc(l.nom)}">Redéposer</button>` : ''}</td></tr>`).join('')}</table></div>` : '<div class="doux">Aucun fichier.</div>'}
      <pre id="cx-fichier" hidden></pre>
    </div>
    <div class="panneau"><h2 style="margin-top:0">Journal</h2>
      <div class="defile"><table><tr><th>Heure</th><th>Type</th><th>Statut</th><th>Identifiant</th><th>Code</th><th>Détail</th></tr>
      ${c.journal.map(e => `<tr><td class="doux">${dateFr(e.horodatage)}</td><td>${esc(e.type)}</td><td>${puce(e.statut, e.statut === 'DEPOSE' || e.statut === 'DEMARRE' ? 'ok' : e.statut === 'ERREUR' || e.statut === 'IGNORE' ? 'ko' : e.statut)}</td><td>${esc(e.identifiant || '')}</td><td>${esc(e.code || '')}</td><td>${esc(e.message || '')}</td></tr>`).join('')}</table></div>
    </div>`;
  const t = $('#cx-entree'); if (t) t.value = saisie ?? exempleInjection(c);
  const act = async (chemin, apres) => { try { const r = await api('POST', '/connecteurs/' + encodeURIComponent(c.code) + chemin); if (apres) apres(r); rafraichirConnecteur(); } catch (e) { alert(e.message); rafraichirConnecteur(); } };
  $('#cx-demarrer') && ($('#cx-demarrer').onclick = () => act('/demarrer'));
  $('#cx-arreter') && ($('#cx-arreter').onclick = () => act('/arreter'));
  $('#cx-cloturer') && ($('#cx-cloturer').onclick = () => act('/cloturer'));
  document.querySelectorAll('[data-redeposer]').forEach(b => b.onclick = () => act('/lots/' + encodeURIComponent(b.dataset.redeposer) + '/redeposer'));
  document.querySelectorAll('[data-voir]').forEach(a => a.onclick = async ev => {
    ev.preventDefault();
    const r = await fetch(API + '/connecteurs/' + encodeURIComponent(c.code) + '/lots/' + encodeURIComponent(a.dataset.voir));
    const p = $('#cx-fichier'); p.hidden = false; p.textContent = await r.text();
  });
  $('#cx-dlq') && ($('#cx-dlq').onclick = async () => {
    try { const l = await api('POST', '/connecteurs/' + encodeURIComponent(c.code) + '/dlq/vider');
      $('#cx-retour').innerHTML = `<h2>DLQ : ${l.length} message(s) retiré(s)</h2>` + l.map(m => `<pre>${esc(m)}</pre>`).join(''); rafraichirConnecteur(); }
    catch (e) { alert(e.message); }
  });
  $('#cx-injecter') && ($('#cx-injecter').onclick = async () => {
    const nom = $('#cx-nom')?.value || '';
    try {
      const r = await api('POST', '/connecteurs/' + encodeURIComponent(c.code) + '/injecter' + (nom ? '?nom=' + encodeURIComponent(nom) : ''), $('#cx-entree').value, 'text/plain');
      dessinerConnecteur(r.connecteur);
      $('#cx-retour').innerHTML = `<div class="alerte ok">${esc(r.resultat)}</div>` + (r.reponse ? `<pre>${esc(r.reponse)}</pre>` : '') + (c.typeListener === 'Listener RabbitMQ' ? '<div class="doux">Les messages sont consommés de façon asynchrone : les compteurs se mettent à jour automatiquement.</div>' : '');
    } catch (e) { $('#cx-retour').innerHTML = `<div class="alerte ko">${esc(e.message)}</div>`; }
  });
}

/* Table de correspondance : la table de la fiche (§ 7) avec ses libellés, le code réellement transmis et le point ouvert. */
function tableCorrespondance(nom, t, ref, erreurs = etat.def?.erreurs) {
  const codeRejet = ((erreurs || []).find(e => /table/i.test(e.cause || '')) || {}).code || 'rejet';
  const n = Object.keys(t).length;
  if (!ref) return `<details><summary><b>${esc(nom)}</b> <span class="doux">${n} entrées</span></summary><table>${Object.entries(t).map(([k, v]) => `<tr><td><code>${esc(k)}</code></td><td>${esc(v === '' ? '(vide)' : v)}</td></tr>`).join('')}</table></details>`;
  // Clé simple (« Type contrat ») ou composée (« Code banque + Motif banque (Sort) » → 007|20)
  const ics = String(ref.colonneCle || '').split(' + ').map(c => ref.colonnes.indexOf(c)), iv = ref.colonnes.indexOf(ref.colonneValeur);
  const ic = ics[0];
  const cleDe = l => ics.map(i => String(l[i] ?? '').replace('(vide)', '').trim()).join('|');
  const attendu = l => { const v = String(l[iv] ?? '').split(/\s+/)[0]; return v === '—' || v === '-' ? '' : v; };
  // Une clé présente plusieurs fois dans la fiche : la première ligne fait foi, les suivantes sont des doublons
  const premiere = new Map(); ref.lignes.forEach((l, i) => { if (!premiere.has(cleDe(l))) premiere.set(cleDe(l), i); });
  const doublon = (l, i) => premiere.get(cleDe(l)) !== i;
  const contradictoires = ref.lignes.filter((l, i) => doublon(l, i) && attendu(l) !== attendu(ref.lignes[premiere.get(cleDe(l))])).length;
  const ecarts = ref.lignes.filter((l, i) => !doublon(l, i) && t[cleDe(l)] !== ((ref.choix || {})[cleDe(l)] ?? attendu(l))).length;
  return `<details open><summary><b>${esc(nom)}</b> <span class="doux">${n} entrées · reçu : ${esc(ref.colonneCle)} → transmis : ${esc(ref.colonneValeur)}</span> ${ecarts ? puce(ecarts + ' écart(s) avec la fiche', 'ko') : puce('conforme à la fiche', 'ok')}${contradictoires ? ' ' + puce(contradictoires + ' doublon(s) contradictoire(s) dans la fiche', 'att') : ''}</summary>
    ${ref.description ? `<div class="doux" style="margin:6px 0">${esc(ref.description)}</div>` : ''}
    <div class="defile"><table><thead><tr>${ref.colonnes.map((c, i) => `<th>${esc(c)}${ics.includes(i) ? ' <span class="puce cx">reçu</span>' : ''}${i === iv ? ' <span class="puce cx">transmis</span>' : ''}</th>`).join('')}<th>Code transmis par le middleware</th></tr></thead><tbody>
    ${ref.lignes.map((l, n) => { const k = cleDe(l), code = t[k], choix = (ref.choix || {})[k];
      const contradiction = doublon(l, n) && attendu(l) !== attendu(ref.lignes[premiere.get(k)]);
      return `<tr>${l.map((c, i) => `<td>${ics.includes(i) || i === iv ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}<td>${code === undefined ? puce('absent', 'ko') : code === '' ? '<span class="doux">(non transmis)</span>' : `<code>${esc(code)}</code>`}${choix ? ' <span class="puce att">choix à confirmer</span>' : ''}${contradiction ? ' ' + puce('doublon : ligne ignorée, à arbitrer', 'att') : ''}</td></tr>`; }).join('')}
    <tr><td colspan="${ref.colonnes.length}" class="doux">Toute autre valeur de « ${esc(ref.colonneCle)} »</td><td>${puce('rejet ' + codeRejet, 'ko')}</td></tr>
    </tbody></table></div>
    ${ref.pointOuvert ? `<div class="alerte">${esc(ref.pointOuvert)}</div>` : ''}
  </details>`;
}
