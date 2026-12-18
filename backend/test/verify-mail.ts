import 'dotenv/config';
import { MailService, mailMode } from '../src/mail/mail.service';

new MailService().verify().then(
  () => console.log(`Connection verified (${mailMode()}). No message sent.`),
  (error: { code?: string }) => {
    console.error(`Mail verification failed (${mailMode()}, ${error.code ?? 'configuration'}).`);
    process.exitCode = 1;
  },
);
