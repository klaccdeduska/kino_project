import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';

export interface CinemaMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: {
    filename: string;
    content: Buffer;
    contentType: string;
    cid?: string;
  }[];
}

export function mailMode() {
  return process.env.MAIL_MODE === 'smtp' ? 'smtp' : 'mailpit';
}

function transport() {
  const remote = mailMode() === 'smtp';
  const port = Number(
    remote ? process.env.SMTP_PORT || 587 : process.env.MAILPIT_PORT || 1025,
  );
  if (
    remote &&
    (!process.env.SMTP_HOST ||
      !process.env.SMTP_USER ||
      !process.env.SMTP_PASSWORD ||
      !process.env.MAIL_FROM ||
      !process.env.FRONTEND_URL ||
      ![465, 587].includes(port))
  )
    throw new Error('Incomplete SMTP configuration');
  return createTransport({
    host: remote ? process.env.SMTP_HOST : '127.0.0.1',
    port,
    secure: remote && port === 465,
    requireTLS: remote && port === 587,
    ignoreTLS: !remote,
    auth: remote
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

@Injectable()
export class MailService {
  async verify() {
    await transport().verify();
  }

  async send(message: CinemaMail) {
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(message.to))
      throw new Error('Invalid ticket recipient');
    const result = await transport().sendMail({
      from: process.env.MAIL_FROM ?? 'BUBLIKI Cinema <tickets@bubliki.test>',
      to: { name: '', address: message.to },
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments,
    });
    return result.messageId;
  }
}
