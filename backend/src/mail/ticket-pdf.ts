import PDFDocument from 'pdfkit';
import { buffer } from 'node:stream/consumers';

interface TicketPage {
  seat: string;
  price: string;
  type: string;
  code: string;
  qr: Buffer;
}

interface TicketDocument {
  title: string;
  info: string;
  when: string;
  location: string;
  zone: string;
  seatLabel: string;
  present: string;
  demo: string;
  pages: TicketPage[];
}

export async function ticketPdf(data: TicketDocument): Promise<Buffer> {
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    size: [400, 640],
    info: { Title: 'BUBLIKI Cinema · ' + data.title, Author: 'BUBLIKI Cinema' },
  });
  doc.registerFont(
    'regular',
    require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'),
  );
  doc.registerFont(
    'bold',
    require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'),
  );
  const ink = '#20192f';
  const purple = '#57408f';
  const muted = '#605871';
  function line(
    text: string,
    y: number,
    size: number,
    color = ink,
    bold = false,
    height = 24,
  ) {
    doc
      .font(bold ? 'bold' : 'regular')
      .fontSize(size)
      .fillColor(color);
    while (size > 9 && doc.heightOfString(text, { width: 348 }) > height)
      doc.fontSize(--size);
    doc.text(text, 26, y, {
      width: 348,
      height,
      align: 'center',
      ellipsis: true,
    });
  }
  for (const [index, page] of data.pages.entries()) {
    doc.addPage();
    doc.roundedRect(10, 10, 380, 620, 15).lineWidth(1).stroke('#d7cfea');
    doc.roundedRect(10, 10, 380, 49, 15).fill(ink);
    doc.rect(10, 39, 380, 20).fill(ink);
    doc
      .font('bold')
      .fontSize(13)
      .fillColor('#ddd0ff')
      .text('BUBLIKI CINEMA', 28, 27);
    doc
      .fontSize(11)
      .text(`${index + 1} / ${data.pages.length}`, 270, 28, {
        width: 100,
        align: 'right',
      });
    line(data.info, 73, 11, purple, true);
    line(data.title, 94, 22, ink, true, 54);
    line(data.when, 151, 13, ink, true, 32);
    line(data.zone, 186, 10, muted);
    line(data.location, 206, 13, ink, false, 32);
    doc.roundedRect(26, 247, 348, 72, 10).fill('#f0ebfb');
    line(data.seatLabel + '   ' + page.seat, 256, 22, purple, true, 28);
    line(page.type + '   /   ' + page.price, 291, 12, ink);
    doc
      .save()
      .dash(4, { space: 4 })
      .moveTo(18, 336)
      .lineTo(382, 336)
      .stroke('#c2b5dc')
      .restore();
    doc.image(page.qr, 107.5, 344, { width: 185 });
    line(data.present, 534, 12, ink, true, 30);
    line(page.code, 568, 11, muted);
    line(data.demo, 599, 10, muted);
  }
  doc.end();
  return buffer(doc);
}
