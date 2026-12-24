const nodemailer = require('nodemailer');

let cachedTransporter = null;

function isSmtpEnabled() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return cachedTransporter;
}

async function sendEmail({ to, subject, html, text }) {
  if (!isSmtpEnabled()) {
    console.log(`\n[DEV EMAIL] To: ${to} | Subject: ${subject}\n${text}\n`);
    return { delivered: false, devPreview: true };
  }

  const transporter = getTransporter();
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `FriendApp <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
    text,
  });
  return { delivered: true, devPreview: false };
}

module.exports = { sendEmail, isSmtpEnabled };
