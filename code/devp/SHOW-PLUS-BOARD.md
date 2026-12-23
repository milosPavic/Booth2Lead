# Show + Board · jedna aplikacija sa dva prozora

Pokreni Booth2Lead **jednom**. Za oba monitora koristiš isti sajam, jedan Chrome profil, jedan broj uređaja i jedan slot. Kod sajma unosiš samo pri prvom povezivanju.

| Prozor | Šta radi |
| --- | --- |
| **Show** na ekranu osetljivom na dodir | Posetilac pregleda sadržaj, igra i bira da li želi da podeli rezultat. Glavni prozor vodi posetu i sinhronizaciju. |
| **Board** na monitoru ili TV-u | Prikazuje osam najboljih podeljenih rezultata po igri sa ovog kioska. Dodir na rezultat ostavlja rang-listu na ekranu. Ovaj prozor ne beleži dodatne posete. |

## Postavljanje na štandu

1. U editoru uključi **Modules → Leaderboard** i najmanje jednu igru. Poveži TV sa računarom i u Windowsu izaberi **Extend**.
2. Pokreni **Booth2Lead Kiosk**. Za prvo povezivanje i preuzimanje sadržaja potrebna je mreža. Sačekaj **Ready offline**.
3. Na izboru sajma izaberi **Show + Board → Next**. Aplikacija sama otvara drugi prozor. Ako Chrome blokira otvaranje, dozvoli iskačuće prozore za adresu kioska i ponovo pritisni **Next**.
4. Premesti prozor rang-liste na TV. Pritisni ikonicu **Full screen** gore desno. Oznaka **This PC** potvrđuje da prikazuješ lokalne rezultate.

## Rad bez interneta

Posle pobede igrač može da izabere **Add to leaderboard**, upiše ime ili nadimak i potvrdi **Share score**. Drugi prozor odmah prelazi na tu igru i osvežava poredak. U jednoj poseti za svaku igru računa se najbolji podeljeni rezultat.

Lokalna lista ostaje sačuvana posle ponovnog pokretanja. Kada se veza vrati, aplikacija šalje rezultate serveru. **This PC** i dalje prikazuje samo rezultate ovog kioska. Za objedinjene rezultate sa više računara izaberi **Leaderboard** na zasebno uparenom uređaju sa vezom do servera.

## Komande za osoblje

- Ako je zatvoren samo drugi prozor, na uvodnom ekranu glavnog prozora pritisni **Ctrl + Alt + S**, unesi kod sajma i izaberi **Reopen leaderboard**. Radi i bez mreže.
- Za povratak na izbor sajmova pritisni **F4** na uvodnom ekranu i unesi kod sajma. Rang-lista se tada zatvara.
- Za ovu postavku koristi podrazumevani profil. Pokretanje sa `--profile=2` pravi zaseban uređaj koji pri povezivanju zauzima dodatni slot.

## Provera na dva fizička monitora

[Automatski test u Chrome-u](../../test/verify-two-screens.py) prošao je sa dva prozora. Sledeće korake još treba potvrditi na opremi za štand. Koristi probni sajam jer se podeljeni rezultati po povratku veze šalju na server.

- [ ] Proveri da je **Show** na dodirnom ekranu, a rang-lista preko celog TV-a. Dodir na glavnom ekranu treba da upravlja igrom i dok se lista na TV-u menja.
- [ ] Isključi mrežu posle preuzimanja i podeli probni rezultat. Proveri da je čitljiv sa mesta na kojem će stajati publika.
- [ ] Pokreni aplikaciju ponovo bez mreže, potvrdi **Show + Board** i proveri da je rezultat sačuvan.
- [ ] Zatvori samo rang-listu i vrati je kroz **Reopen leaderboard**.
- [ ] Vrati mrežu i proveri da je probni rezultat na serveru prikazan jednom i da je zauzet jedan slot.
