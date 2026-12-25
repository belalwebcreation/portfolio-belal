import nodemailer from 'nodemailer'

let transporter

export async function sendMail({ to, subject, text }) {
  const host = process.env.SMTP_HOST
  const from = process.env.SMTP_FROM
  if (!host || !from || !to) return false
  try {
    if (!transporter) {
      const auth = process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined
      transporter = nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        ...(auth ? { auth } : {}),
      })
    }
    await transporter.sendMail({ from, to, subject, text })
    return true
  } catch (error) {
    console.warn('[mail] Notification delivery failed:', error.message)
    return false
  }
}
