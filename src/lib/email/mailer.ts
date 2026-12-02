import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Envoi d'emails transactionnels via SMTP (Brevo, Mailjet, SES, Gmail…).
 * En développement sans SMTP configuré, l'email est affiché dans la console
 * (pratique pour récupérer un lien de réinitialisation).
 * Un échec d'envoi ne doit jamais casser le parcours utilisateur : on journalise.
 */
export type EmailMessage = { to: string; subject: string; html: string; text: string };

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!process.env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  return transporter;
}

export async function sendEmail(message: EmailMessage): Promise<boolean> {
  const from = process.env.EMAIL_FROM ?? "Boutique <no-reply@example.ma>";
  const t = getTransporter();
  if (!t) {
    console.warn(
      `[email] SMTP non configuré — email non envoyé :\nÀ : ${message.to}\nObjet : ${message.subject}\n${message.text}`,
    );
    return false;
  }
  try {
    await t.sendMail({ from, ...message });
    return true;
  } catch (error) {
    console.error("[email] Échec d'envoi :", error);
    if (process.env.NODE_ENV !== "production") console.warn(`[email] Contenu :\n${message.text}`);
    return false;
  }
}
