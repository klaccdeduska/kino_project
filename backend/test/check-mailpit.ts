import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { MailModule } from '../src/mail/mail.module';
import { MailService } from '../src/mail/mail.service';

async function checkMailpit() {
  process.env.MAIL_MODE = 'mailpit';
  const inbox = 'http://127.0.0.1:8025';
  const app = await NestFactory.createApplicationContext(MailModule, {
    logger: false,
  });
  try {
    const to = 'demo@bubliki.test';
    const subject =
      'BUBLIKI Cinema · Проверка почты ' + randomUUID().slice(0, 8);
    const text =
      'Локальная почта работает. Это тестовое письмо, билеты не оформлялись.';
    const read = async (path: string) => {
      const response = await fetch(inbox + path, {
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error('Mailpit HTTP ' + response.status);
      return response.json();
    };
    await read('/api/v1/info');
    await app.get(MailService).send({
      to,
      subject,
      text,
      html: '<h1>BUBLIKI Cinema</h1><p>' + text + '</p>',
      attachments: [
        {
          filename: 'test.txt',
          content: Buffer.from(text),
          contentType: 'text/plain',
        },
      ],
    });
    const list = await read('/api/v1/messages');
    const item = list.messages.find(
      (m: { Subject: string }) => m.Subject === subject,
    );
    assert.ok(item, 'Test message missing from Mailpit');
    const mail = await read('/api/v1/message/' + item.ID);
    assert.equal(mail.To[0].Address, to);
    assert.ok(mail.Text.includes(text));
    assert.ok(mail.HTML.includes(text));
    assert.equal(mail.Attachments[0].FileName, 'test.txt');
    console.log('Mailpit OK', inbox, subject);
  } finally {
    await app.close();
  }
}

checkMailpit().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
