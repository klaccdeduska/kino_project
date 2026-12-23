import type { CinemaMail } from './mail.service';
import QRCode from 'qrcode';
import { ticketPdf } from './ticket-pdf';

const copy = {
  ru: {
    cancelled: 'Бронирование отменено',
    invalid: 'Места освобождены. Билеты и QR-коды этого заказа больше не действуют.',
    present: 'Покажите QR-код при входе',
    attached: 'Все билеты также в приложенном PDF.',
    ready: 'Ваши билеты готовы',
    remaining: 'Неиспользованные билеты',
    subtotal: 'Стоимость этих билетов',
    seat: 'Место',
    type: 'Билет',
    price: 'Цена',
    total: 'Итого',
    order: 'Номер заказа',
    open: 'Открыть билеты',
    zone: 'Время по Таллину',
    until: 'Заказ можно отменить до',
    rule: 'Отмена доступна не позднее чем за 3 часа до сеанса.',
    closed: 'Срок отмены истёк.',
    demo: 'Демо-покупка. Деньги не списаны.',
    adult: 'Взрослый',
    child: 'Детский',
    student: 'Студенческий',
    senior: 'Пенсионный',
    superVip: 'Super VIP',
    accessible: 'Место для коляски',
    pregnancy: 'Льготный',
    parent: 'Родитель с ребёнком',
    disability: 'Льготный',
    companion: 'Сопровождающий',
    standard: 'Стандарт',
    double: 'Диван на двоих',
    vip: 'VIP',
    venues: ['Маковый бублик', 'Кунжутный бублик', 'Румяный бублик'],
    halls: ['Зал 1', 'Зал 2', '3D-зал', 'Панорама', 'Космос'],
  },
  et: {
    cancelled: 'Broneering on tühistatud',
    invalid: 'Kohad on vabastatud. Selle tellimuse piletid ja QR-koodid enam ei kehti.',
    present: 'Näita QR-koodi sissepääsu juures',
    attached: 'Kõik piletid on ka lisatud PDF-failis.',
    ready: 'Sinu piletid on valmis',
    remaining: 'Kasutamata piletid',
    subtotal: 'Nende piletite hind',
    seat: 'Koht',
    type: 'Pilet',
    price: 'Hind',
    total: 'Kokku',
    order: 'Tellimuse number',
    open: 'Ava piletid',
    zone: 'Tallinna aja järgi',
    until: 'Tellimuse saab tühistada kuni',
    rule: 'Tühistada saab hiljemalt 3 tundi enne seanssi.',
    closed: 'Tühistamise tähtaeg on möödas.',
    demo: 'Prooviost. Raha ei võetud.',
    adult: 'Täispilet',
    child: 'Lapsepilet',
    student: 'Tudengipilet',
    senior: 'Pensionäripilet',
    superVip: 'Super VIP',
    accessible: 'Ratastoolikoht',
    pregnancy: 'Sooduspilet',
    parent: 'Lapsevanem lapsega',
    disability: 'Sooduspilet',
    companion: 'Saatja',
    standard: 'Tavakoht',
    double: 'Diivan kahele',
    vip: 'VIP',
    venues: ['Moonibagel', 'Seesamibagel', 'Kuldne bagel'],
    halls: ['Saal 1', 'Saal 2', '3D-saal', 'Panoraam', 'Kosmos'],
  },
  en: {
    cancelled: 'Booking cancelled',
    invalid: 'The seats have been released. Tickets and QR codes for this booking are no longer valid.',
    present: 'Show the QR code at the entrance',
    attached: 'All tickets are also in the attached PDF.',
    ready: 'Your tickets are ready',
    remaining: 'Your unused tickets',
    subtotal: 'Total for these tickets',
    seat: 'Seat',
    type: 'Ticket',
    price: 'Price',
    total: 'Total',
    order: 'Order number',
    open: 'View tickets',
    zone: 'Tallinn time',
    until: 'You can cancel by',
    rule: 'Cancel at least 3 hours before showtime.',
    closed: 'The cancellation deadline has passed.',
    demo: 'Demo purchase. No money was charged.',
    adult: 'Adult',
    child: 'Child',
    student: 'Student',
    senior: 'Senior',
    superVip: 'Super VIP',
    accessible: 'Wheelchair space',
    pregnancy: 'Concession',
    parent: 'Parent with child',
    disability: 'Concession',
    companion: 'Companion',
    standard: 'Standard',
    double: 'Double',
    vip: 'VIP',
    venues: ['Poppy Bagel', 'Sesame Bagel', 'Golden Bagel'],
    halls: ['Hall 1', 'Hall 2', '3D Hall', 'Panorama', 'Cosmos'],
  },
};

export interface Confirmation {
  partial?: boolean;
  owner: { email: string; language: keyof typeof copy };
  orderId: string;
  sessionId: number;
  title: string;
  startsAt: Date;
  duration: number;
  cinema: string;
  city: string;
  hall: string;
  format: string;
  ageRating: string;
  poster?: {
    content: Buffer;
    contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  };
  tickets: {
    code: string;
    seat: string;
    category: import('../movies/ticket-pricing').TicketCategory;
    seatType: import('../movies/ticket-pricing').SeatType;
    priceCents: number;
  }[];
}

function escape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function cancellationConfirmation(data: Confirmation): CinemaMail {
  const {email,language}=data.owner;
  const t=copy[language];
  const when=new Intl.DateTimeFormat(language,{timeZone:'Europe/Tallinn',dateStyle:'long',timeStyle:'short',hourCycle:'h23'}).format(data.startsAt);
  const lines=[data.title,when+' · '+t.zone,t.invalid,t.order+' · '+data.orderId,t.demo];
  return {
    to:email,subject:t.cancelled+' · BUBLIKI Cinema',
    text:[t.cancelled,...lines].join('\n'),
    html:`<div lang="${language}" style="max-width:560px;margin:auto;background:#211c2c;color:#faf8ff;padding:24px;border-radius:16px;font:15px/1.5 Arial,sans-serif;overflow-wrap:anywhere">
    <b style="color:#cbbaff;letter-spacing:3px">BUBLIKI CINEMA</b><h1 style="font-size:24px">${t.cancelled}</h1>
    ${lines.map(line=>'<p>'+escape(line)+'</p>').join('')}</div>`,
  };
}

export async function bookingConfirmation(
  data: Confirmation,
  now = new Date(),
): Promise<CinemaMail> {
  const codes = data.tickets.map((ticket) => ticket.code);
  if (
    !codes.length ||
    codes.some(
      (code) => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code),
    ) ||
    new Set(codes.map((code) => code.toLowerCase())).size !== codes.length
  ) {
    throw new Error('Each ticket must have a unique admission code');
  }
  const { language, email } = data.owner;
  const labels = copy[language];
  const t = data.partial
    ? { ...labels, ready: labels.remaining, total: labels.subtotal }
    : labels;
  const base = new URL(process.env.FRONTEND_URL || 'http://localhost:5173');
  if (!['https:', 'http:'].includes(base.protocol))
    throw new Error('Invalid FRONTEND_URL');
  const url = new URL('/tickets/' + encodeURIComponent(data.orderId), base);
  url.searchParams.set('sessionId', String(data.sessionId));
  const price = new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'EUR',
  });
  const money = (cents: number) => price.format(cents / 100);
  const date = new Intl.DateTimeFormat(language, {
    timeZone: 'Europe/Tallinn',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const time = new Intl.DateTimeFormat(language, {
    timeZone: 'Europe/Tallinn',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const start = data.startsAt;
  const end = new Date(start.getTime() + data.duration * 60000);
  const deadline = new Date(start.getTime() - 3 * 3600000);
  const when =
    date.format(start) +
    ' · ' +
    time.format(start) +
    ' – ' +
    (date.format(start) === date.format(end) ? '' : date.format(end) + ' ') +
    time.format(end);
  const venue = t.venues[copy.en.venues.indexOf(data.cinema)] ?? data.cinema;
  const hall = t.halls[copy.en.halls.indexOf(data.hall)] ?? data.hall;
  const location = [venue, data.city, hall].filter(Boolean).join(' · ');
  const cancellation =
    now <= deadline
      ? t.until +
        ' ' +
        date.format(deadline) +
        ', ' +
        time.format(deadline) +
        '. ' +
        t.rule
      : t.closed;
  const rows = data.tickets.map((ticket) => ({
    seat: ticket.seat,
    type: t[ticket.category] + ' · ' + t[ticket.seatType],
    price: money(ticket.priceCents),
  }));
  const total = money(
    data.tickets.reduce((sum, ticket) => sum + ticket.priceCents, 0),
  );
  const info = [data.ageRating, data.format].filter(Boolean).join(' · ');
  const pages: Array<
    (typeof rows)[number] & { code: string; qr: Buffer; cid: string }
  > = [];
  for (const [index, row] of rows.entries()) {
    const code = codes[index];
    const qr = await QRCode.toBuffer(code, {
      errorCorrectionLevel: 'M',
      margin: 4,
      scale: 10,
    });
    pages.push({ ...row, code, qr, cid: 'seat-' + index + '@bubliki.test' });
  }
  const pdf = await ticketPdf({
    title: data.title,
    info,
    when,
    location,
    pages,
    zone: t.zone,
    seatLabel: t.seat,
    present: t.present,
    demo: t.demo,
  });
  const text = [
    t.ready,
    data.title,
    info,
    when,
    t.zone,
    location,
    '',
    ...rows.map((row) => [row.seat, row.type, row.price].join(' — ')),
    t.total + ' ' + total,
    t.attached,
    '',
    cancellation,
    t.open + ' ' + url.href,
    t.order + ' ' + data.orderId,
    t.demo,
  ].join('\n');
  const cell = 'padding:13px 0;border-bottom:1px solid #42384f;text-align:left';
  const html = `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t.ready}</title></head>
<body style="margin:0;background:#100e15;color:#faf8ff;font:15px/1.5 Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#100e15"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#211c2c" style="max-width:580px;border:1px solid #433456;border-radius:20px;color:#faf8ff">
<tr><td style="padding:24px 5%;text-align:left">
<div style="color:#cbbaff;letter-spacing:3px;font-weight:bold;font-size:13px">BUBLIKI CINEMA</div>
<h1 style="font-size:26px;margin:12px 0 20px;line-height:1.2">${t.ready}</h1>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
${data.poster ? '<td width="82"><img src="cid:poster@bubliki.test" width="70" alt="" style="border-radius:8px;display:block"></td>' : ''}
<td style="color:#faf8ff;overflow-wrap:anywhere"><strong style="font-size:20px">${escape(data.title)}</strong><br>
<span style="color:#d2beff">${escape(info)}</span><br>${escape(when)}<br>
<span style="font-size:13px;color:#cdc3df">${t.zone}</span></td></tr></table>
<p>${escape(location)}</p>
<table width="100%" cellspacing="0" cellpadding="0" style="color:#faf8ff;font-size:14px">
<tr style="color:#c5b7d9"><th style="${cell}">${t.seat}</th><th style="${cell};padding-left:10px">${t.type}</th><th style="${cell};text-align:right">${t.price}</th></tr>
${rows.map((row) => `<tr><td style="${cell}"><b>${escape(row.seat)}</b></td><td style="${cell};padding:12px 10px">${escape(row.type)}</td><td style="${cell};text-align:right;white-space:nowrap">${row.price}</td></tr>`).join('')}
<tr><th colspan="2" style="text-align:left;padding:16px 0">${t.total}</th><td style="text-align:right;font-size:19px;font-weight:bold;color:#d9caff;white-space:nowrap">${total}</td></tr>
</table>
<div style="text-align:center;padding:12px 0 18px">
<b>${t.present}</b>
<div style="font-size:13px;color:#cdc3df">${t.attached}</div>
${pages
  .map(
    (
      page,
    ) => `<div style="display:inline-block;width:208px;max-width:100%;margin-top:16px">
<img src="cid:${page.cid}" width="185" height="185" style="display:block;margin:auto;border-radius:8px" alt="QR · ${escape(page.seat)}">
<div style="padding-top:6px;color:#e3d6ff;font-size:17px;font-weight:bold">${t.seat} ${escape(page.seat)}</div></div>`,
  )
  .join('')}
</div>
<a href="${escape(url.href)}" style="display:block;text-align:center;padding:14px;background:#c4b5fd;color:#21152e;border-radius:10px;font-weight:bold;text-decoration:none">${t.open}</a>
<p style="padding:12px 15px;border-left:3px solid #b9a2ff;background:#30263f;color:#ede5ff;font-size:14px">${escape(cancellation)}</p>
<div style="font-size:12px;color:#c5bbd5;word-break:break-all">${t.order} · ${escape(data.orderId)}</div>
<div style="font-size:12px;color:#c5bbd5">${t.demo}</div>
</td></tr></table></td></tr></table></body></html>`;
  return {
    to: email,
    subject: t.ready + ' · ' + data.title.replace(/[\r\n]/g, ' '),
    text,
    html,
    attachments: [
      ...(data.poster
        ? [
            {
              filename: 'poster.' + data.poster.contentType.split('/')[1],
              cid: 'poster@bubliki.test',
              ...data.poster,
            },
          ]
        : []),
      ...pages.map((page, index) => ({
        filename: 'ticket-' + (index + 1) + '.png',
        cid: page.cid,
        content: page.qr,
        contentType: 'image/png',
      })),
      {
        filename: 'BUBLIKI-Tickets.pdf',
        content: pdf,
        contentType: 'application/pdf',
      },
    ],
  };
}
