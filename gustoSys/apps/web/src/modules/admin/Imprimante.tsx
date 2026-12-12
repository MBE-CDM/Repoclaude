import { useState } from 'react';
import { ExternalLink, Printer } from 'lucide-react';
import { Alerte, Bouton, Champ } from '../../components/ui';
import { api, messageErreur } from '../../lib/api';
import { documentTest, documentTiroir, ecrireReglages, envoyer, lireReglages, type ReglagesImprimante } from '../../lib/imprimante';

/** Réglages de l'imprimante thermique de CET appareil (tablette, iPhone…). */
export function ReglagesImprimanteForm() {
  const [r, setR] = useState<ReglagesImprimante>(lireReglages);
  const [msg, setMsg] = useState<{ t: 'succes' | 'erreur' | 'info'; m: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const maj = (p: Partial<ReglagesImprimante>) => setR((x) => ({ ...x, ...p }));
  const ipValide = /^[a-z0-9.-]+(:\d+)?$/i.test(r.adresse.trim());
  const pageAppMixte = location.protocol === 'https:' && !r.https;

  const enregistrer = () => {
    ecrireReglages({ ...r, adresse: r.adresse.trim() });
    setMsg({ t: 'succes', m: 'Réglages enregistrés sur cet appareil.' });
  };
  const tester = async (quoi: 'ticket' | 'tiroir') => {
    setOccupe(true);
    setMsg(null);
    try {
      const reglages = { ...r, adresse: r.adresse.trim() };
      if (quoi === 'tiroir') {
        // L'ouverture du tiroir est toujours journalisée (exigence anti-fraude).
        await api('/caisse/tiroir', { corps: { motif: 'Test du tiroir depuis les réglages imprimante' } });
        await envoyer(documentTiroir(), reglages);
      } else {
        await envoyer(documentTest(reglages), reglages);
      }
      setMsg({ t: 'succes', m: quoi === 'tiroir' ? 'Tiroir ouvert (ouverture journalisée).' : 'Ticket de test envoyé.' });
    } catch (e) {
      setMsg({ t: 'erreur', m: messageErreur(e) });
    } finally {
      setOccupe(false);
    }
  };

  return (
    <div className="carte max-w-3xl space-y-4 p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Printer className="h-6 w-6" /> Imprimante de cet appareil</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Ces réglages sont propres à l’appareil (tablette, iPhone). En mode « Navigateur », le ticket passe par l’impression du système (AirPrint, PDF). En mode « Imprimante réseau ePOS », il est envoyé directement à une imprimante thermique Epson compatible ePOS-Print (TM-m30, TM-T20III, TM-T88VI…) sur le même Wi-Fi, qui ouvre aussi le tiroir-caisse.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Champ libelle="Mode d’impression">
          <select className="champ" value={r.mode} onChange={(e) => maj({ mode: e.target.value as ReglagesImprimante['mode'] })}>
            <option value="navigateur">Navigateur (AirPrint / PDF)</option>
            <option value="epos">Imprimante réseau ePOS (Epson)</option>
          </select>
        </Champ>
        {r.mode === 'epos' && (
          <>
            <Champ libelle="Adresse IP de l’imprimante" aide="Imprimée sur le ticket d’état (bouton Feed maintenu à l’allumage).">
              <input className="champ" inputMode="decimal" placeholder="192.168.1.50" value={r.adresse} onChange={(e) => maj({ adresse: e.target.value })} />
            </Champ>
            <Champ libelle="Identifiant du périphérique"><input className="champ" value={r.deviceId} onChange={(e) => maj({ deviceId: e.target.value })} /></Champ>
            <Champ libelle="Largeur">
              <select className="champ" value={r.colonnes} onChange={(e) => maj({ colonnes: Number(e.target.value) })}>
                <option value={48}>80 mm — 48 caractères</option>
                <option value={42}>80 mm — 42 caractères</option>
                <option value={32}>58 mm — 32 caractères</option>
              </select>
            </Champ>
            <label className="flex items-center gap-3"><input type="checkbox" className="h-6 w-6" checked={r.https} onChange={(e) => maj({ https: e.target.checked })} /> Connexion HTTPS (recommandé)</label>
            <label className="flex items-center gap-3"><input type="checkbox" className="h-6 w-6" checked={r.tiroirAuto} onChange={(e) => maj({ tiroirAuto: e.target.checked })} /> Ouvrir le tiroir après un paiement en espèces</label>
          </>
        )}
      </div>
      {r.mode === 'epos' && pageAppMixte && <Alerte type="avertissement">GustoSys est servi en HTTPS : le navigateur bloquera une imprimante en HTTP. Activez HTTPS sur l’imprimante (Epson Web Config) et cochez « Connexion HTTPS ».</Alerte>}
      {r.mode === 'epos' && r.https && ipValide && (
        <Alerte type="info">
          Première fois sur cet appareil : ouvrez{' '}
          <a className="inline-flex items-center gap-1 font-semibold underline" href={`https://${r.adresse.trim()}/`} target="_blank" rel="noreferrer">https://{r.adresse.trim()} <ExternalLink className="h-4 w-4" /></a>{' '}
          et acceptez le certificat de l’imprimante (Safari : « Afficher les détails » → « Visiter ce site web »), puis revenez tester.
        </Alerte>
      )}
      {msg && <Alerte type={msg.t}>{msg.m}</Alerte>}
      <div className="flex flex-wrap gap-2">
        <Bouton onClick={enregistrer}>Enregistrer</Bouton>
        {r.mode === 'epos' && (
          <>
            <Bouton variante="secondaire" disabled={!ipValide || occupe} onClick={() => tester('ticket')}>Imprimer un test</Bouton>
            <Bouton variante="secondaire" disabled={!ipValide || occupe} onClick={() => tester('tiroir')}>Tester le tiroir</Bouton>
          </>
        )}
      </div>
    </div>
  );
}
