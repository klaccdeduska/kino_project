import { bookingConfirmation, type Confirmation } from './booking-confirmation';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const data: Confirmation = {
  owner: { email: 'demo@bubliki.test', language: 'ru' },
  title: 'A & B <test>',
  sessionId: 22,
  orderId: 'abc',
  duration: 120,
  startsAt: new Date('2026-12-18T16:30:00Z'),
  cinema: 'Poppy Bagel',
  city: 'Tallinn',
  hall: 'Hall 2',
  format: '2D',
  ageRating: '12+',
  tickets: [
    {
      code: '11111111-2222-4333-8444-555555555555',
      seat: 'C-4',
      category: 'adult',
      seatType: 'standard',
      priceCents: 800,
    },
    {
      code: '11111111-2222-4333-8444-555555555556',
      seat: 'C-5',
      category: 'child',
      seatType: 'standard',
      priceCents: 600,
    },
  ],
};

it('uses the owner address, escapes titles and shows the Tallinn cutoff including the boundary', async () => {
  const message = await bookingConfirmation(
    data,
    new Date('2026-12-18T13:30:00Z'),
  );
  expect(message.to).toBe(data.owner.email);
  expect(message.html).toContain('A &amp; B &lt;test&gt;');
  expect(message.html).not.toContain('cid:poster');
  expect(message.text).toContain('18:30 – 20:30');
  expect(message.text).toContain('15:30');
  expect(message.text).toContain('14,00');
  expect(message.text).toContain('/tickets/abc?sessionId=22');
});

it('does not offer cancellation after the deadline', async () => {
  const message = await bookingConfirmation(
    data,
    new Date('2026-12-18T13:30:01Z'),
  );
  expect(message.text).toContain('Срок отмены истёк');
  expect(message.html).not.toContain('15:30');
});

it('calculates elapsed hours across the Tallinn spring clock change', async () => {
  const message = await bookingConfirmation(
    { ...data, startsAt: new Date('2026-03-29T02:30:00Z') },
    new Date('2026-03-28T15:00:00Z'),
  );
  expect(message.text).toContain('05:30');
  expect(message.text).toContain('01:30');
});

it('embeds each original code in seat order and includes a single PDF', async () => {
  const mail = await bookingConfirmation(data);
  const files = mail.attachments ?? [];
  const pdfs = files.filter((f) => f.contentType === 'application/pdf');
  expect(pdfs).toHaveLength(1);
  expect(pdfs[0].content.subarray(0, 5).toString()).toBe('%PDF-');
  const images = files.filter((f) => f.contentType === 'image/png');
  expect(images).toHaveLength(2);
  images.forEach((image, index) => {
    const png = PNG.sync.read(image.content);
    const decoded = jsQR(
      new Uint8ClampedArray(png.data),
      png.width,
      png.height,
    );
    expect(decoded?.data).toBe(data.tickets[index].code);
    expect(mail.html).toContain('cid:' + image.cid);
  });
});

it('rejects duplicate admission codes', async () => {
  await expect(
    bookingConfirmation({
      ...data,
      tickets: [data.tickets[0], data.tickets[0]],
    }),
  ).rejects.toThrow('unique admission code');
});
