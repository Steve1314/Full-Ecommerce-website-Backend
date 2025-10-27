import nodemailer from "nodemailer";

const {
  SMTP_HOST = "",
  SMTP_PORT = "587",
  SMTP_USER = "",
  SMTP_PASS = "",
  SMTP_FROM = "no-reply@example.com",
} = process.env;

export const mailer =
  SMTP_HOST && SMTP_USER
    ? nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT),
        secure: Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      })
    : null;

export async function sendMail(opts: { to: string; subject: string; html: string; text?: string }) {
  if (!mailer) return { ok: false, skipped: true, reason: "No SMTP configured" };
  await mailer.sendMail({ from: SMTP_FROM, ...opts });
  return { ok: true };
}
