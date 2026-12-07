import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = nodemailer.createTransport({
  host: env.mail.host,
  port: env.mail.port,
  secure: env.mail.port === 465,
  requireTLS: env.mail.port !== 465,
  auth: { user: env.mail.user, pass: env.mail.pass },
});

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendVerificationEmail(to: string, name: string, code: string) {
  await transporter.sendMail({
    from: env.mail.from,
    to,
    subject: "Your EventX verification code",
    text: `Hi ${name},\n\nYour EventX verification code is ${code}.\nIt expires in 10 minutes. If you did not request it, ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:420px">
        <h2>Verify your email</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Your EventX verification code is:</p>
        <p style="font-size:32px;letter-spacing:6px;font-weight:bold">${code}</p>
        <p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
      </div>
    `,
  });
}