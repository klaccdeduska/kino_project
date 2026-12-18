import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { bookingConfirmation } from '../src/mail/booking-confirmation';
import { MailService } from '../src/mail/mail.service';

async function preview() {
  process.env.MAIL_MODE = 'mailpit';
  const mail = new MailService();
  const content = await readFile('../frontend/public/images/posters/1.jpg');
  const inbox = 'http://127.0.0.1:8025/api/v1';
  const read = async (path: string) => {
    const response = await fetch(inbox + path, {
      signal: AbortSignal.timeout(5000),
    });
    assert.ok(response.ok);
    return response.json();
  };
  await read('/info');
  for (const language of ['en', 'et', 'ru'] as const) {
    const orderId = randomUUID();
    const message = await bookingConfirmation(
      {
        owner: { email: 'demo@bubliki.test', language },
        orderId,
        sessionId: 1,
        title: 'Dune: Part Two',
        duration: 166,
        startsAt: new Date('2026-12-19T16:30:00Z'),
        cinema: 'Poppy Bagel',
        city: 'Tallinn',
        hall: 'Hall 2',
        format: '2D',
        ageRating: '12+',
        poster: { content, contentType: 'image/jpeg' },
        tickets: [
          {
            seat: 'C-4',
            code: randomUUID(),
            category: 'adult',
            seatType: 'standard',
            priceCents: 800,
          },
          {
            seat: 'C-5',
            code: randomUUID(),
            category: 'student',
            seatType: 'standard',
            priceCents: 700,
          },
        ],
      },
      new Date('2026-12-18T16:30:00Z'),
    );
    const id = await mail.send(message);
    const list = await read('/messages');
    const item = list.messages.find(
      (m: { MessageID: string }) => m.MessageID === id.replace(/[<>]/g, ''),
    );
    assert.ok(item);
    const received = await read('/message/' + item.ID);
    assert.equal(received.Subject, message.subject);
    assert.ok(received.HTML.includes(orderId));
    assert.ok(received.Text.includes('15:30'));
    assert.equal(received.Inline[0].ContentID, 'poster@bubliki.test');
    assert.equal(received.Inline.length, 3);
    assert.equal(received.Attachments[0].FileName, 'BUBLIKI-Tickets.pdf');
    console.log(language, item.ID, message.subject);
  }
}
preview().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
