import { bookingConfirmation, type Confirmation } from './booking-confirmation';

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
    { seat: 'C-4', category: 'adult', seatType: 'standard', priceCents: 800 },
    { seat: 'C-5', category: 'child', seatType: 'standard', priceCents: 600 },
  ],
};

it('uses the owner address, escapes titles and shows the Tallinn cutoff including the boundary', () => {
  const message = bookingConfirmation(data, new Date('2026-12-18T13:30:00Z'));
  expect(message.to).toBe(data.owner.email);
  expect(message.html).toContain('A &amp; B &lt;test&gt;');
  expect(message.html).not.toContain('cid:');
  expect(message.text).toContain('18:30 – 20:30');
  expect(message.text).toContain('15:30');
  expect(message.text).toContain('14,00');
  expect(message.text).toContain('/tickets/abc?sessionId=22');
});

it('does not offer cancellation after the deadline', () => {
  const message = bookingConfirmation(data, new Date('2026-12-18T13:30:01Z'));
  expect(message.text).toContain('Срок отмены истёк');
  expect(message.html).not.toContain('15:30');
});

it('calculates elapsed hours across the Tallinn spring clock change', () => {
  const message = bookingConfirmation(
    { ...data, startsAt: new Date('2026-03-29T02:30:00Z') },
    new Date('2026-03-28T15:00:00Z'),
  );
  expect(message.text).toContain('05:30');
  expect(message.text).toContain('01:30');
});
