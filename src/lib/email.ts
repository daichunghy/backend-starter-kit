import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

/**
 * Email provider abstraction. When SMTP_HOST is set, mail is sent via
 * nodemailer/SMTP; otherwise it is logged (dev fallback) so the kit works
 * with zero setup. Verification/reset flows enqueue "email" jobs whose
 * handler calls sendEmail().
 */
export interface EmailMessage { to: string; subject: string; text: string; html?: string }

let transporter: Transporter | null = null;
export const emailEnabled = Boolean(env.SMTP_HOST);

function getTransporter(): Transporter {
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transporter;
}

export async function sendEmail(message: EmailMessage): Promise<{ delivered: boolean; provider: "smtp" | "dev-log" }> {
  if (!emailEnabled) {
    logger.info("email (dev log transport)", { to: message.to, subject: message.subject, text: message.text });
    return { delivered: false, provider: "dev-log" };
  }
  await getTransporter().sendMail({ from: env.EMAIL_FROM, ...message });
  logger.info("email sent via SMTP", { to: message.to, subject: message.subject });
  return { delivered: true, provider: "smtp" };
}

export function verificationEmail(to: string, token: string): EmailMessage {
  const link = `${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  return { to, subject: "Verify your email", text: `Verify your email: ${link}`, html: `<p><a href="${link}">Verify your email</a></p>` };
}
export function passwordResetEmail(to: string, token: string): EmailMessage {
  const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  return { to, subject: "Reset your password", text: `Reset your password: ${link}`, html: `<p><a href="${link}">Reset your password</a></p>` };
}
