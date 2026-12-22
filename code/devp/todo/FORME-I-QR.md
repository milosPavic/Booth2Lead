# Form creator · popunjavanje telefonom

**Plan za razvoj.** Postojeći Surveys već podržava ocenu, jedan ili više odgovora i slobodan tekst. Urednik može da postavi upitnik na početak, na kraj, u tab ili kao jedini sadržaj. Postojeći QR za prijavu je odvojen tok.

## Isti upitnik, dva načina unosa

1. Proširiti Surveys izborom **On kiosk**, **On phone** ili **Both**. Koristiti isti opis pitanja, obavezna polja, reviziju i serversku proveru. Prvo jedan obrazac po događaju. Više obrazaca dodati posle potvrđene potrebe.
2. Posetilac dodirne **Scan to answer**. Odobren ekran traži novu kratkotrajnu kartu od servera. Kada nema mreže, ponuditi lokalni upitnik, sačuvati ga u IndexedDB i sinhronizovati pri povratku mreže.
3. Telefon otvara javnu mobilnu stranicu preko HTTPS-a, bez instalacije. Vidi samo trenutno odobrena pitanja i izgled. Jedno pitanje po ekranu, potvrda posle uspešnog upisa. Prekinut prenos ne sme da se prikaže kao uspešan.
4. U izveštaju razlikovati kanal i broj ekrana. Odgovor dobija UUID, reviziju i vreme prijema. Sačuvati ga u postojećem toku za odgovore u live/. Ne povezivati sa kontaktom automatski.

## Jedan QR, jedna predaja

- Posmatrati URL kao javan. Ne oslanjati se na skriven interfejs ni na timestamp. Koristiti slučajni token generisan na serveru, samo njegov otisak u privatnom skladištu. Rok proverava server. Bez show koda, ključa uređaja, ličnih podataka ili putanje do fajlova u linku.
- Predlog za pilot je 90 sekundi za otvaranje i do 10 minuta za završetak. Novi QR, izlaz ili reset ukidaju prethodnu neiskorišćenu kartu. Pregled linka ili običan GET ne troše kartu. Prvi potvrđeni POST sa telefona preuzima je za jednu sesiju i unapred određen sajam, ekran, obrazac i reviziju.
- Razmeniti token za ograničenu sesiju kroz HTTPS, ukloniti ga iz adresne trake, isključiti keš i slanje referera, bez eksternih skripti. Ne logovati token. Ograničiti učestalost kreiranja i pokušaja, broj i veličinu odgovora. Mobilna sesija nema ovlašćenja uređaja, editora ili čitanja prethodnih odgovora.
- Pod zaključavanjem proveriti rok, opoziv i status, upisati odgovor pod unapred vezanim UUID-om samo jednom. Posle pada procesa proveriti postojanje tog UUID-a pre nastavka. Ponovljeni prenos istog odgovora može vratiti samo potvrdu. Drugi odgovor se odbija. Na ekranu prikazati samo završetak i generisati nov QR za sledeću osobu.
- Referenca za [jednokratne tokene i rok važenja](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) i [proveru dozvola na serveru](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html).

## Kada prolazi proveru

Dva telefona skeniraju istu sliku, dva paralelna slanja, osvežavanje stranice, prekid posle upisa, istek, promena revizije, opoziv uređaja, povratak na loop, nova poseta i klon sajma. Rezultat mora biti najviše jedan odgovor u pravom sajmu. Proveriti i dugačak upitnik na malom telefonu i lokalnu anketu tokom prekida mreže. Test na fizičkom telefonu zahteva javno dostupnu HTTPS adresu.
