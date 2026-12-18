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

@Injectable()
export class MailService {
  private readonly transport = createTransport({
    host: '127.0.0.1',
    port: Number(process.env.MAILPIT_PORT ?? 1025),
    secure: false,
    ignoreTLS: true,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  async send(message: CinemaMail) {
    const result = await this.transport.sendMail({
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
