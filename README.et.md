# BUBLIKI Cinema

[English](README.md) · **Eesti** · [Русский](README.ru.md)

BUBLIKI on õppeprojekt, mille näidiskataloogis on 126 filmi. MariaDB hoiab broneeringuid ja istekohtade saadavust. Prinditavad piletid salvestatakse kasutatavasse brauserisse ja demoostu eest raha ei võeta.

## Esimene käivitus

Paigalda Node.js 24.12 või uuem, Git ja Docker Desktop koos Compose v2-ga. Käivita Docker Desktop ja käivita järgmised käsud:

```sh
git clone https://github.com/klaccdeduska/kino_project.git
cd kino_project
npm run setup
npm run dev
```

Ava [veebirakendus](http://localhost:5173). Kui PowerShell blokeerib npm-i, kasuta `npm.cmd`.

**Järgmistel käivitustel** ava Docker Desktop ja käivita projekti juurkaustas ainult `npm run dev`. Päeva esimene käivitus värskendab näidiskava. Käsitsi värskendamiseks kasuta käsku `npm run db:refresh-sessions`.

Pärast sõltuvuste või migratsioonide muutmist peata serverid ja käivita `npm run setup`. Ajakohased sõltuvused jäetakse vahele. Mõlema rakenduse sõltuvuste uuesti paigaldamiseks käivita `npm run setup -- --clean`.

## Proovi demot

Ava film, vali tulevane seanss ja istekoht ning logi broneeringu kinnitamiseks sisse. Seejärel saad pileti printida. Demoajakava algab homsest Tallinna aja järgi ning kasutab 30- ja 70-päevaseid perioode. Ajakava värskendamiseks käivita projekti juurkaustas `npm run db:refresh-sessions`. Laienduse 50 valitud filmile saad lisada näidisseansi käsuga `npm run db:schedule-expansion`.

Omanik ja administraatorid saavad hallata filme ja seansse. Omanik saab anda ja eemaldada administraatori õigusi. [Halduspaneel](http://localhost:5173/admin) · [Piletikontroll](http://localhost:5173/ticket-check) · [Halduspaneeli juhend](docs/README.md#admin-et)

[Lisakäsud, kontrollid ja tõrkeotsing](docs/README.md#eesti) · [SRS](SRS.md)
