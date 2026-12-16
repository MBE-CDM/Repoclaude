import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import qrcode from 'qrcode-generator';
import { Platform } from 'react-native';
import { supabase } from './supabase';

const VERIFY_URL = process.env.EXPO_PUBLIC_CERTIFICATE_VERIFY_URL ?? 'https://boursemaroc-academie.vercel.app/verifier';

export interface Certificate {
  name: string;
  code: string;
  issuedAt: string;
  /** false en mode démo : le code n'est pas enregistré côté serveur et ne peut pas être vérifié. */
  verifiable: boolean;
}

/**
 * Demande le certificat au serveur : la fonction `generate-certificate` vérifie que les 8 quiz sont réussis,
 * enregistre le certificat et renvoie un code unique. Sans backend, un code de démonstration est produit.
 */
export async function issueCertificate(name: string): Promise<Certificate> {
  if (supabase) {
    const { data, error } = await supabase.functions.invoke('generate-certificate', { body: { name } });
    if (error) throw error;
    return { name: data.name, code: data.verification_code, issuedAt: data.issued_at, verifiable: true };
  }
  const code = `DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  return { name, code, issuedAt: new Date().toISOString(), verifiable: false };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function certificateHtml(c: Certificate): string {
  const url = `${VERIFY_URL}/${encodeURIComponent(c.code)}`;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const date = new Date(c.issuedAt).toLocaleDateString('fr-MA', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
@page{size:A4 landscape;margin:0}
body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#0F1B2D}
.page{box-sizing:border-box;width:297mm;height:210mm;padding:18mm 22mm;border:10px solid #0F2A4A;position:relative}
.band{position:absolute;left:0;right:0;top:0;height:6mm;background:#D62839}
h1{font-size:38px;color:#0F2A4A;margin:14mm 0 4mm}
.name{font-size:34px;font-weight:bold;color:#163C80;margin:6mm 0}
p{font-size:15px;line-height:1.5;max-width:180mm}
.foot{position:absolute;left:22mm;right:22mm;bottom:16mm;display:flex;justify-content:space-between;align-items:flex-end}
.small{font-size:11px;color:#5B6B80;max-width:150mm}
.qr svg{width:32mm;height:32mm}
</style></head><body><div class="page"><div class="band"></div>
<div style="font-weight:bold;letter-spacing:2px;color:#D62839;margin-top:6mm">BOURSEMAROC ACADÉMIE</div>
<h1>Certificat de fin de parcours</h1>
<p>Ce certificat atteste que</p>
<div class="name">${esc(c.name)}</div>
<p>a suivi les 8 modules du parcours d'initiation à la Bourse de Casablanca et réussi l'ensemble des quiz, le ${date}.</p>
<div class="foot"><div class="small">
Code de vérification : <b>${esc(c.code)}</b><br>${c.verifiable ? `Vérifiez ce certificat sur ${esc(VERIFY_URL)}` : 'Certificat de démonstration, non vérifiable.'}<br><br>
Formation à caractère éducatif uniquement. Ce certificat n'est pas un diplôme d'État ni une habilitation professionnelle.
</div><div class="qr">${c.verifiable ? qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) : ''}</div></div>
</div></body></html>`;
}

/** Génère le PDF et ouvre la feuille de partage (mobile) ou la fenêtre d'impression en PDF (web). */
export async function exportCertificate(c: Certificate) {
  const html = certificateHtml(c);
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, width: 842, height: 595 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Mon certificat', UTI: 'com.adobe.pdf' });
  }
}
