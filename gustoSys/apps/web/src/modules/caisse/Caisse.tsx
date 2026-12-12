import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Minus, PauseCircle, Percent, Plus, Trash2, Inbox, Archive, ShoppingBag, UtensilsCrossed, Bike, ChevronUp, ChevronDown } from 'lucide-react';
import { get, set } from 'idb-keyval';
import { formatEuro, formatTaux, validerPaiements, type ModeConso, type PaiementSaisi } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, Modale } from '../../components/ui';
import { api, ApiErreur, ErreurReseau, messageErreur } from '../../lib/api';
import { cache, mettreEnFile, nouvelUuid, numeroProvisoire, signalerEnLigne, useReseau } from '../../lib/horsLigne';
import { useSession } from '../../lib/session';
import type { Catalogue, ProduitCatalogue, SessionCaisse, TicketApi } from '../../lib/types';
import { corpsVente, detailLigne, nouvelleCle, totaux, type LignePanier, type Panier } from './panier';
import { ModaleProduit } from './ModaleProduit';
import { ModalePaiement } from './ModalePaiement';
import { ModaleAttente, ModaleHistorique, ModaleOuverture, ModaleRemise } from './Modales';
import { Imprimer, TicketImprime } from './Impression';
import { documentTicket, documentTiroir, envoyer, eposActif, lireReglages } from '../../lib/imprimante';

const MODES: { valeur: ModeConso; libelle: string; icone: typeof UtensilsCrossed }[] = [
  { valeur: 'SUR_PLACE', libelle: 'Sur place', icone: UtensilsCrossed },
  { valeur: 'EMPORTER', libelle: 'À emporter', icone: ShoppingBag },
  { valeur: 'LIVRAISON', libelle: 'Livraison', icone: Bike },
];

const panierVide = (mode: ModeConso = 'SUR_PLACE'): Panier => ({ uuid: nouvelUuid(), modeConso: mode, lignes: [], remise: null });

export function Caisse() {
  const { utilisateur, peut } = useSession();
  const reseau = useReseau();
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [session, setSession] = useState<SessionCaisse | null | undefined>(undefined);
  const [categorie, setCategorie] = useState<number | null>(null);
  const [panier, setPanier] = useState<Panier>(() => panierVide());
  const [configurer, setConfigurer] = useState<{ produit: ProduitCatalogue; ligne?: LignePanier } | null>(null);
  const [modale, setModale] = useState<null | 'paiement' | 'remise' | 'attente' | 'historique' | 'tiroir' | 'nomAttente'>(null);
  const [attente, setAttente] = useState<Panier[]>([]);
  const [impression, setImpression] = useState<{ ticket: TicketApi; duplicata: boolean } | null>(null);
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes' | 'info'; texte: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [ticketOuvert, setTicketOuvert] = useState(false);
  const [libelleAttente, setLibelleAttente] = useState('');
  const [motifTiroir, setMotifTiroir] = useState('');

  const chargerCatalogue = useCallback(async () => {
    try {
      const c = await api<Catalogue>('/caisse/catalogue');
      await cache.catalogue.ecrire(c);
      setCatalogue(c);
      signalerEnLigne(true);
    } catch (e) {
      if (e instanceof ErreurReseau) {
        signalerEnLigne(false);
        const c = await cache.catalogue.lire();
        if (c) setCatalogue(c);
        else setMessage({ type: 'erreur', texte: 'Hors ligne et aucun catalogue en mémoire : connectez la tablette une première fois.' });
      } else setMessage({ type: 'erreur', texte: messageErreur(e) });
    }
  }, []);

  const chargerSession = useCallback(async () => {
    try {
      const r = await api<{ session: SessionCaisse | null }>('/caisse/session');
      await cache.session.ecrire(r.session);
      setSession(r.session);
    } catch (e) {
      if (e instanceof ErreurReseau) setSession((await cache.session.lire()) ?? null);
      else setMessage({ type: 'erreur', texte: messageErreur(e) });
    }
  }, []);

  const chargerAttente = useCallback(async () => {
    try {
      const l = await api<{ contenu: Panier }[]>('/caisse/attente');
      const locaux = (await get<Panier[]>('attente-locale')) ?? [];
      setAttente([...l.map((x) => x.contenu), ...locaux]);
    } catch {
      setAttente((await get<Panier[]>('attente-locale')) ?? []);
    }
  }, []);

  useEffect(() => {
    chargerCatalogue();
    chargerSession();
    chargerAttente();
  }, [chargerCatalogue, chargerSession, chargerAttente]);

  const produits = useMemo(() => new Map((catalogue?.produits ?? []).map((p) => [p.id, p])), [catalogue]);
  const categories = useMemo(() => (catalogue?.categories ?? []).filter((c) => c.actif), [catalogue]);
  useEffect(() => {
    if (categorie === null && categories.length) setCategorie(categories[0].id);
  }, [categories, categorie]);
  const visibles = useMemo(() => (catalogue?.produits ?? []).filter((p) => p.actif && p.categorieId === categorie).sort((a, b) => a.ordre - b.ordre), [catalogue, categorie]);
  const calcul = useMemo(() => totaux(panier, produits), [panier, produits]);
  const nbArticles = panier.lignes.reduce((s, l) => s + l.quantite, 0);
  const dispo = (p: ProduitCatalogue) => (panier.modeConso === 'SUR_PLACE' ? p.disponibleSurPlace : p.disponibleEmporter);

  const ajouterLigne = (l: LignePanier) => {
    setPanier((p) => {
      const existe = p.lignes.find((x) => x.cle === l.cle);
      if (existe) return { ...p, lignes: p.lignes.map((x) => (x.cle === l.cle ? l : x)) };
      // Fusionne avec une ligne strictement identique.
      const sig = (x: LignePanier) => JSON.stringify([x.produitId, x.options, x.supplements, x.composants, x.commentaire]);
      const identique = p.lignes.find((x) => sig(x) === sig(l));
      if (identique) return { ...p, lignes: p.lignes.map((x) => (x === identique ? { ...x, quantite: Math.min(99, x.quantite + l.quantite) } : x)) };
      return { ...p, lignes: [...p.lignes, l] };
    });
  };

  const toucherProduit = (p: ProduitCatalogue) => {
    if (!dispo(p)) return;
    if (p.estFormule || p.groupesOptions.length || p.supplements.length) setConfigurer({ produit: p });
    else ajouterLigne({ cle: nouvelleCle(), produitId: p.id, nom: p.nom, quantite: 1, options: [], supplements: [], composants: [], commentaire: '' });
  };

  const quantite = (cle: string, delta: number) =>
    setPanier((p) => ({ ...p, lignes: p.lignes.flatMap((l) => (l.cle !== cle ? [l] : l.quantite + delta <= 0 ? [] : [{ ...l, quantite: Math.min(99, l.quantite + delta) }])) }));

  const encaisser = async (paiements: PaiementSaisi[]) => {
    if (!calcul || !catalogue || !utilisateur) return;
    setOccupe(true);
    const corps = { ...corpsVente(panier), paiements, creeLocalAt: new Date().toISOString() };
    try {
      const r = await api<{ ticket: TicketApi }>('/caisse/tickets', { corps });
      const rendu = r.ticket.paiements.reduce((s, p) => s + (p.renduCents ?? 0), 0);
      setMessage({ type: 'succes', texte: `Ticket n° ${r.ticket.numeroJour} enregistré — ${formatEuro(r.ticket.totalTtcCents)}${rendu ? ` · Rendu : ${formatEuro(rendu)}` : ''}` });
      setImpression({ ticket: r.ticket, duplicata: false });
      terminerVente();
      chargerCatalogue();
      window.dispatchEvent(new Event('gusto:stock-modifie'));
    } catch (e) {
      if (e instanceof ErreurReseau) {
        // Mode hors ligne : la vente est conservée sur la tablette et sera synchronisée.
        signalerEnLigne(false);
        const num = await numeroProvisoire();
        const verif = validerPaiements(calcul.totalTtcCents, paiements, { plafondTitreRestoCents: catalogue.etablissement.plafondTitreRestoCents });
        await mettreEnFile({ clientUuid: panier.uuid, corps: { ...corps, numeroProvisoire: num }, creeLe: corps.creeLocalAt, numeroProvisoire: num, totalTtcCents: calcul.totalTtcCents });
        setImpression({ ticket: ticketLocal(num, corps.creeLocalAt, verif.paiements), duplicata: false });
        setMessage({ type: 'info', texte: `Hors ligne : vente ${num} enregistrée sur la tablette (${formatEuro(calcul.totalTtcCents)}${verif.renduCents ? ` · Rendu : ${formatEuro(verif.renduCents)}` : ''}). Elle sera transmise au retour du réseau.` });
        terminerVente();
      } else {
        setMessage({ type: 'erreur', texte: messageErreur(e) });
        if (e instanceof ApiErreur && e.status === 409) chargerSession();
      }
    } finally {
      setOccupe(false);
    }
  };

  const ticketLocal = (num: string, quand: string, paiements: { mode: string; montantCents: number; recuCents?: number; renduCents?: number }[]): TicketApi => ({
    id: 0, sequence: 0, numeroJour: 0, numeroProvisoire: num, dateJour: '', type: 'VENTE', modeConso: panier.modeConso,
    sousTotalTtcCents: calcul!.sousTotalTtcCents, remiseCents: calcul!.remiseCents, totalHtCents: calcul!.totalHtCents, totalTvaCents: calcul!.totalTvaCents, totalTtcCents: calcul!.totalTtcCents,
    motifAnnulation: null, creeHorsLigne: true, creeLocalAt: quand, hash: '', serveur: { nom: utilisateur!.nom },
    lignes: panier.lignes.map((l, i) => {
      const lc = calcul!.lignes[i];
      return { id: i, produitId: l.produitId, libelle: l.nom, quantite: l.quantite, prixUnitaireTtcCents: lc.prixUnitaireTtcCents, tauxBp: lc.tauxBp, remiseCents: lc.remiseCents, totalTtcCents: lc.totalTtcCents, totalHtCents: lc.totalHtCents, totalTvaCents: lc.totalTvaCents, commentaire: l.commentaire || null,
        detailsJson: JSON.stringify({ options: l.options, supplements: l.supplements, composants: l.composants.length ? l.composants.map((c) => ({ libelle: c.nom, options: c.options })) : undefined }) };
    }),
    paiements: paiements.map((p) => ({ mode: p.mode, montantCents: p.montantCents, recuCents: p.recuCents ?? null, renduCents: p.renduCents ?? null })),
    ventilationTva: calcul!.ventilation.map((v) => ({ tauxBp: v.tauxBp, baseHtCents: v.htCents, tvaCents: v.tvaCents, ttcCents: v.ttcCents })),
  });

  const terminerVente = () => {
    if (panier.libelleAttente) supprimerAttente(panier.uuid, false);
    setPanier(panierVide(panier.modeConso));
    setModale(null);
    setTicketOuvert(false);
  };

  const mettreEnAttente = async () => {
    const p = { ...panier, libelleAttente: libelleAttente.trim() || `Ticket ${attente.length + 1}` };
    try {
      await api('/caisse/attente', { methode: 'PUT', corps: { clientUuid: p.uuid, libelle: p.libelleAttente, contenu: p } });
    } catch (e) {
      if (!(e instanceof ErreurReseau)) return setMessage({ type: 'erreur', texte: messageErreur(e) });
      const locaux = (await get<Panier[]>('attente-locale')) ?? [];
      await set('attente-locale', [...locaux.filter((x) => x.uuid !== p.uuid), p]);
    }
    setMessage({ type: 'info', texte: `« ${p.libelleAttente} » mis en attente.` });
    setPanier(panierVide(panier.modeConso));
    setLibelleAttente('');
    setModale(null);
    chargerAttente();
  };

  const supprimerAttente = async (uuid: string, recharger = true) => {
    await api(`/caisse/attente/${encodeURIComponent(uuid)}`, { methode: 'DELETE' }).catch(() => undefined);
    const locaux = (await get<Panier[]>('attente-locale')) ?? [];
    await set('attente-locale', locaux.filter((x) => x.uuid !== uuid));
    if (recharger) chargerAttente();
    else setAttente((l) => l.filter((x) => x.uuid !== uuid));
  };

  const ouvrirTiroir = async () => {
    try {
      await api('/caisse/tiroir', { corps: { motif: motifTiroir || 'Ouverture sans vente' } });
      if (eposActif()) {
        await envoyer(documentTiroir());
        setMessage({ type: 'info', texte: 'Tiroir ouvert. Ouverture enregistrée dans le journal d’audit.' });
      } else {
        setMessage({ type: 'info', texte: 'Ouverture du tiroir enregistrée dans le journal d’audit (aucune imprimante réseau configurée : ouvrez le tiroir à la clé).' });
      }
    } catch (e) {
      setMessage({ type: 'erreur', texte: messageErreur(e) });
    }
    setMotifTiroir('');
    setModale(null);
  };

  if (session === undefined || (!catalogue && !message)) return <Chargement texte="Préparation de la caisse…" />;
  if (session === null) {
    return reseau.enLigne ? <ModaleOuverture onOuverte={chargerSession} /> : <div className="p-6"><Alerte>Caisse non ouverte et serveur injoignable : l’ouverture nécessite le réseau.</Alerte></div>;
  }
  if (!catalogue) return <div className="p-6"><Alerte>{message?.texte}</Alerte></div>;

  return (
    <div className="grid h-[calc(100dvh-57px-env(safe-area-inset-top))] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_420px] lg:grid-rows-1">
      {/* Grille produits */}
      <section className="flex min-h-0 flex-col" aria-label="Produits">
        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900" role="tablist">
          {categories.map((c) => (
            <button key={c.id} role="tab" aria-selected={categorie === c.id} onClick={() => setCategorie(c.id)}
              className="min-h-14 shrink-0 rounded-2xl px-5 text-base font-extrabold text-white shadow-sm transition active:scale-95"
              style={{ backgroundColor: c.couleur, opacity: categorie === c.id ? 1 : 0.55, outline: categorie === c.id ? '3px solid currentColor' : undefined, outlineOffset: 2, color: '#fff' }}>
              {c.nom}
            </button>
          ))}
        </div>
        {message && (
          <div className="px-3 pt-3" onClick={() => setMessage(null)}>
            <Alerte type={message.type}>{message.texte}</Alerte>
          </div>
        )}
        <div className="grid flex-1 auto-rows-[minmax(6.5rem,auto)] grid-cols-2 content-start gap-3 overflow-y-auto p-3 sm:grid-cols-3 xl:grid-cols-4">
          {visibles.map((p) => {
            const ok = dispo(p);
            return (
              <button key={p.id} type="button" onClick={() => toucherProduit(p)} disabled={!ok}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl p-3 text-left shadow-sm ring-1 transition active:scale-[0.97] ${ok ? 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-700' : 'cursor-not-allowed bg-slate-200 text-slate-500 ring-slate-300 grayscale dark:bg-slate-800 dark:ring-slate-700'}`}
                style={{ borderLeft: `10px solid ${ok ? p.couleur : '#94a3b8'}` }}
                aria-label={`${p.nom}, ${formatEuro(p.prixTtcCents)}${ok ? '' : ', indisponible'}`}>
                {p.photoUrl && <img src={p.photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-15" />}
                <span className="relative text-lg font-bold leading-tight">{p.nom}</span>
                <span className="relative mt-2 flex flex-wrap items-end justify-between gap-1">
                  <span className="chiffre text-xl font-extrabold">{formatEuro(p.prixTtcCents)}</span>
                  {!ok && <Badge couleur="rouge">Indisponible</Badge>}
                  {ok && (p.groupesOptions.length > 0 || p.estFormule) && <Badge couleur="gris">Options</Badge>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ticket en cours */}
      <aside className={`flex min-h-0 flex-col border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:border-l lg:border-t-0 ${ticketOuvert ? 'fixed inset-x-0 bottom-0 top-[calc(57px+env(safe-area-inset-top))] z-30' : ''} lg:static`} aria-label="Ticket en cours">
        <button type="button" className="flex min-h-14 items-center justify-between px-4 font-bold lg:hidden" onClick={() => setTicketOuvert((o) => !o)}>
          <span>Ticket · {nbArticles} article(s)</span>
          <span className="flex items-center gap-2 chiffre">{formatEuro(calcul?.totalTtcCents ?? 0)} {ticketOuvert ? <ChevronDown /> : <ChevronUp />}</span>
        </button>
        <div className={`${ticketOuvert ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col lg:flex`}>
          <div className="grid grid-cols-3 gap-1 p-2">
            {MODES.map((m) => (
              <button key={m.valeur} type="button" aria-pressed={panier.modeConso === m.valeur} onClick={() => setPanier((p) => ({ ...p, modeConso: m.valeur }))}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl text-sm font-bold ${panier.modeConso === m.valeur ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                <m.icone className="h-5 w-5" />{m.libelle}
              </button>
            ))}
          </div>
          <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto px-2 dark:divide-slate-800">
            {panier.lignes.length === 0 && <li className="p-8 text-center text-slate-400">Touchez un produit pour l’ajouter.</li>}
            {panier.lignes.map((l, i) => {
              const p = produits.get(l.produitId);
              const lc = calcul?.lignes[i];
              const indispo = p && !dispo(p);
              return (
                <li key={l.cle} className="flex items-center gap-2 py-2">
                  <button type="button" className="flex-1 text-left" onClick={() => p && setConfigurer({ produit: p, ligne: l })}>
                    <div className="font-bold">{l.nom} {indispo && <Badge couleur="rouge">Indisponible</Badge>}</div>
                    {detailLigne(l).map((d, k) => <div key={k} className="text-sm text-slate-500 dark:text-slate-400">{d}</div>)}
                    {lc && <div className="text-xs text-slate-400">TVA {formatTaux(lc.tauxBp)}{lc.fragments.length > 1 ? ' (mixte)' : ''}</div>}
                  </button>
                  <div className="flex items-center gap-1">
                    <Bouton variante="secondaire" className="px-2" onClick={() => quantite(l.cle, -1)} aria-label={`Retirer un ${l.nom}`}>{l.quantite === 1 ? <Trash2 className="h-5 w-5" /> : <Minus className="h-5 w-5" />}</Bouton>
                    <span className="chiffre w-7 text-center text-lg font-extrabold">{l.quantite}</span>
                    <Bouton variante="secondaire" className="px-2" onClick={() => quantite(l.cle, 1)} aria-label={`Ajouter un ${l.nom}`}><Plus className="h-5 w-5" /></Bouton>
                  </div>
                  <div className="chiffre w-20 text-right font-bold">{formatEuro(lc?.sousTotalTtcCents ?? 0)}</div>
                </li>
              );
            })}
          </ul>
          <div className="space-y-1 border-t border-slate-200 p-3 dark:border-slate-800">
            {calcul && (
              <>
                {calcul.remiseCents > 0 && (
                  <div className="flex justify-between text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>Remise {panier.remise?.type === 'POURCENT' ? formatTaux(panier.remise.valeur) : ''} {panier.valideurRemise ? `(validée par ${panier.valideurRemise})` : ''}</span>
                    <span className="chiffre">−{formatEuro(calcul.remiseCents)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm text-slate-500"><span>Total HT</span><span className="chiffre">{formatEuro(calcul.totalHtCents)}</span></div>
                {calcul.ventilation.map((v) => (
                  <div key={v.tauxBp} className="flex justify-between text-sm text-slate-500"><span>TVA {formatTaux(v.tauxBp)}</span><span className="chiffre">{formatEuro(v.tvaCents)}</span></div>
                ))}
              </>
            )}
            <div className="flex justify-between text-3xl font-extrabold"><span>Total</span><span className="chiffre">{formatEuro(calcul?.totalTtcCents ?? 0)}</span></div>
          </div>
          <div className="grid grid-cols-5 gap-1 px-2">
            <Bouton variante="secondaire" className="flex-col gap-0 px-1 text-xs" disabled={!calcul} onClick={() => setModale('remise')}><Percent className="h-5 w-5" />Remise</Bouton>
            <Bouton variante="secondaire" className="flex-col gap-0 px-1 text-xs" disabled={!calcul} onClick={() => setModale('nomAttente')}><PauseCircle className="h-5 w-5" />Attente</Bouton>
            <Bouton variante="secondaire" className="relative flex-col gap-0 px-1 text-xs" onClick={() => setModale('attente')}>
              <Inbox className="h-5 w-5" />Rappel
              {attente.length > 0 && <span className="absolute right-1 top-1 rounded-full bg-marque-700 px-1.5 text-[10px] text-white">{attente.length}</span>}
            </Bouton>
            <Bouton variante="secondaire" className="flex-col gap-0 px-1 text-xs" disabled={!reseau.enLigne} onClick={() => setModale('historique')}><History className="h-5 w-5" />Tickets</Bouton>
            <Bouton variante="secondaire" className="flex-col gap-0 px-1 text-xs" disabled={!reseau.enLigne} onClick={() => setModale('tiroir')}><Archive className="h-5 w-5" />Tiroir</Bouton>
          </div>
          <div className="flex gap-2 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <Bouton variante="secondaire" grand disabled={!panier.lignes.length} onClick={() => setPanier(panierVide(panier.modeConso))} aria-label="Vider le ticket"><Trash2 /></Bouton>
            <Bouton variante="succes" grand className="flex-1 text-2xl" disabled={!calcul || panier.lignes.some((l) => { const p = produits.get(l.produitId); return !p || !p.actif; })} onClick={() => setModale('paiement')}>
              Encaisser {calcul ? formatEuro(calcul.totalTtcCents) : ''}
            </Bouton>
          </div>
        </div>
      </aside>

      {configurer && (
        <ModaleProduit produit={configurer.produit} produits={produits} mode={panier.modeConso} initiale={configurer.ligne} stocks={catalogue.stocks}
          onFermer={() => setConfigurer(null)} onValider={(l) => { ajouterLigne(l); setConfigurer(null); }} />
      )}
      {modale === 'paiement' && calcul && (
        <ModalePaiement totalCents={calcul.totalTtcCents} plafondTrCents={catalogue.etablissement.plafondTitreRestoCents} occupe={occupe} onFermer={() => setModale(null)} onValider={encaisser} />
      )}
      {modale === 'remise' && calcul && (
        <ModaleRemise sousTotalCents={calcul.sousTotalTtcCents} horsLigne={!reseau.enLigne} onFermer={() => setModale(null)}
          onValider={(r, jeton, valideur) => { setPanier((p) => ({ ...p, remise: r, jetonRemise: jeton, valideurRemise: valideur })); setModale(null); }} />
      )}
      {modale === 'attente' && (
        <ModaleAttente tickets={attente} onFermer={() => setModale(null)} onSupprimer={(u) => supprimerAttente(u)}
          onRappeler={(p) => {
            if (panier.lignes.length && !panier.libelleAttente) return setMessage({ type: 'erreur', texte: 'Mettez d’abord le ticket en cours en attente ou videz-le.' });
            setPanier(p);
            setModale(null);
          }} />
      )}
      {modale === 'nomAttente' && (
        <Modale titre="Mettre en attente" onFermer={() => setModale(null)} pied={<Bouton variante="succes" onClick={mettreEnAttente}>Mettre en attente</Bouton>}>
          <Champ libelle="Nom du ticket (table, client…)"><input className="champ" autoFocus value={libelleAttente} onChange={(e) => setLibelleAttente(e.target.value)} placeholder="Table 4, Karim au téléphone…" maxLength={60} /></Champ>
          <div className="mt-3 flex flex-wrap gap-2">{['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Téléphone', 'Terrasse'].map((t) => <Bouton key={t} variante="secondaire" onClick={() => setLibelleAttente(t)}>{t}</Bouton>)}</div>
        </Modale>
      )}
      {modale === 'historique' && <ModaleHistorique onFermer={() => setModale(null)} onImprimer={(t, d) => { setImpression({ ticket: t, duplicata: d }); chargerCatalogue(); }} />}
      {modale === 'tiroir' && (
        <Modale titre="Ouvrir le tiroir-caisse" onFermer={() => setModale(null)} pied={<Bouton onClick={ouvrirTiroir}>Ouvrir et journaliser</Bouton>}>
          <p className="mb-3 text-slate-600 dark:text-slate-300">Toute ouverture sans vente est enregistrée dans le journal d’audit.</p>
          <div className="mb-3 flex flex-wrap gap-2">{['Échange de monnaie', 'Dépôt banque', 'Erreur de rendu'].map((m) => <Bouton key={m} variante="secondaire" onClick={() => setMotifTiroir(m)}>{m}</Bouton>)}</div>
          <Champ libelle="Motif"><input className="champ" value={motifTiroir} onChange={(e) => setMotifTiroir(e.target.value)} maxLength={200} /></Champ>
        </Modale>
      )}
      {impression && (
        <Imprimer
          onTermine={() => setImpression(null)}
          epos={() => {
            // Tiroir ouvert automatiquement après un encaissement en espèces (pas sur un duplicata).
            const tiroir = !impression.duplicata && lireReglages().tiroirAuto && impression.ticket.paiements.some((p) => p.mode === 'ESPECES');
            return documentTicket(impression.ticket, catalogue.etablissement, { duplicata: impression.duplicata, tiroir });
          }}
        >
          <TicketImprime ticket={impression.ticket} etablissement={catalogue.etablissement} duplicata={impression.duplicata} />
        </Imprimer>
      )}
      {!peut('caisse') && null}
    </div>
  );
}
