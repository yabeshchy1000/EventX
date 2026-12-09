import { env } from "../config/env.js";

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Sends one email through Brevo's HTTPS API (works where SMTP ports are blocked)
async function sendEmail(input: {
  to: string;
  toName: string;
  subject: string;
  text: string;
  html: string;
}) {
  const response = await fetch(BREVO_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": env.mail.apiKey,
    },
    body: JSON.stringify({
      sender: { name: "EventX", email: env.mail.from },
      to: [{ email: input.to, name: input.toName }],
      subject: input.subject,
      textContent: input.text,
      htmlContent: input.html,
    }),
    // Never let a slow mail service hang the request forever
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    // The body explains the problem (e.g. sender not verified). It never contains our key.
    throw new Error(`Brevo responded ${response.status}: ${await response.text()}`);
  }
}

export async function sendVerificationEmail(to: string, name: string, code: string) {
  await sendEmail({
    to,
    toName: name,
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