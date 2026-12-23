# Show + Board · jedna aplikacija sa dva prozora

Pokreni Booth2Lead **jednom**. Za oba monitora koristiš isti sajam, jedan Chrome profil, jedan broj uređaja i jedan slot. Kod sajma unosiš samo pri prvom povezivanju.

| Prozor | Šta radi |
| --- | --- |
| **Show** na ekranu osetljivom na dodir | Posetilac pregleda sadržaj, igra i bira da li želi da podeli rezultat. Glavni prozor vodi posetu i sinhronizaciju. |
| **Board** na monitoru ili TV-u | Prikazuje podeljene rezultate sa ovog kioska. Dodir na rezultat ostavlja rang-listu na ekranu. Ovaj prozor ne beleži dodatne posete. |

## Postavljanje na štandu

1. U editoru uključi **Modules → Leaderboard** i najmanje jednu igru. Poveži TV sa računarom i u Windowsu izaberi **Extend**.
2. Pokreni **Booth2Lead Kiosk**. Za prvo povezivanje i preuzimanje sadržaja potrebna je mreža. Sačekaj **Ready offline**.
3. Izaberi **Show + Board**. Za rang-listu jedne igre izaberi njeno ime u **TV view**. Za zbirni prikaz izaberi **All games**.
4. Pokretač za Windows 1.1 i aplikacija v80 prepoznaju proširene ekrane. U **Show screen** izaberi broj dodirnog ekrana, u **TV screen** broj TV-a. Pri izboru zauzetog broja ekrani zamene mesta. Pritisni **Next**. Oba prozora zauzimaju ceo ekran.

Ako Windows prepozna jedan dodirni monitor, on je prvi izbor za Show. Inače se koristi glavni monitor. Računar pamti par ekrana u lokalnom profilu. Posle ponovnog pokretanja na istom rasporedu već je i meni na izabranom ekranu. Posle promene kablova ili brojeva monitora ponovo pokreni kiosk i proveri izbor.

Ako koristiš običan browser, **Windowed**, stariji pokretač ili Windows vidi samo jedan ekran, ostaje ručno otvaranje. Dozvoli iskačući prozor samo za adresu kioska ako Chrome to zatraži. Premesti ga na TV i pritisni ikonicu za ceo ekran.

![Izbor monitora na probnom računaru](todo/screen-pair.png)

## TV view

Za jednu igru ceo ekran prikazuje mesto, ime i bodove. Ako je u sajmu uključena samo jedna igra, lista se bira automatski. Naziv sajma i igre se ne ponavljaju. Iz Games postoji samo strelica za povratak. Namenski TV radi bez komandi posetioca.

| Izbor | Šta publika vidi |
| --- | --- |
| **All games** | Sve igre istovremeno. Svaka ima svoj poredak i do tri mesta. Niski ekrani prikazuju jedno ili dva mesta. |
| Naziv igre u grupi **One game** | Do osam najboljih u izabranoj igri. Nova pobeda u drugoj igri ostavlja ovu listu na ekranu. |
| **Rotate every 12s** | Igre se smenjuju na 12 sekundi. Čim ima rezultata, smenjuju se samo popunjene liste. |

Podrazumevani izbor je **All games**. Uređaj pamti izbor za taj sajam kad pritisneš **Next**. Isti meni postoji za samostalni **Leaderboard** sa rezultatima servera. Ako radi samo jedna igra, njena lista se otvara direktno. Za promenu prikaza na ulaznom ekranu pritisni **F4** i unesi kod sajma.

Primeri iz Chrome-a koriste probna imena i kopiju Milana. Oznaka v1 pripada probnom sajmu.

![Sve igre na TV-u](todo/tv-all-1280.png)

[Uspravan ekran](todo/tv-all-720.png) · [Jedna igra na TV-u](todo/top-1280.png) · [Jedna igra uspravno](todo/top-720.png) · [Povratak u Games](todo/top-visitor.png) · [Izbor pri pokretanju](todo/tv-chooser.png)

## Rad bez interneta

Posle pobede igrač može da izabere **Add to leaderboard**, upiše ime ili nadimak i potvrdi **Share score**. Poredak se osvežava odmah. Samo režim rotacije prelazi na igru u kojoj je podeljen rezultat. U jednoj poseti za svaku igru računa se najbolji podeljeni rezultat.

Lokalna lista ostaje sačuvana posle ponovnog pokretanja. Kada se veza vrati, aplikacija šalje rezultate serveru. Za objedinjene rezultate sa više računara izaberi **Leaderboard** na zasebno uparenom uređaju sa vezom do servera. Ako prekine veza, pojavljuje se upozorenje uz poslednje primljene rezultate.

## Komande za osoblje

- Ako je zatvoren samo drugi prozor, na uvodnom ekranu glavnog prozora pritisni **Ctrl + Alt + S**, unesi kod sajma i izaberi **Reopen leaderboard**. Radi i bez mreže.
- Za povratak na izbor sajmova pritisni **F4** na uvodnom ekranu i unesi kod sajma. Rang-lista se tada zatvara.
- Za ovu postavku koristi podrazumevani profil. Pokretanje sa `--profile=2` pravi zaseban uređaj koji pri povezivanju zauzima dodatni slot.

## Provera na dva fizička monitora

[Windows provera](../../test/verify-windows-screens.py) prošla je na dva monitora u režimu Extend sa probnom kopijom Milana. Obuhvata ceo ekran, zamenu mesta, ponovno pokretanje bez mreže, ponovno otvaranje TV-a iz menija za osoblje i jedan slot. [Test dva prozora](../../test/verify-two-screens.py) proverava i naknadno slanje. Sledeće tačke proveri i na opremi konkretnog štanda. Koristi probni sajam.

- [ ] Proveri da je **Show** na dodirnom ekranu, a rang-lista preko celog TV-a. Dodir na glavnom ekranu treba da upravlja igrom i dok se lista na TV-u menja.
- [ ] Proveri vidljivost **All games** u portretu i pejzažu. Izaberi jednu igru u **TV view** i proveri da podeljeni rezultat druge igre ne menja prikaz.
- [ ] Isključi mrežu posle preuzimanja i podeli probni rezultat. Proveri da je čitljiv sa mesta na kojem će stajati publika.
- [ ] Pokreni aplikaciju ponovo bez mreže, potvrdi **Show + Board** i proveri da je rezultat sačuvan.
- [ ] Zatvori samo rang-listu i vrati je kroz **Reopen leaderboard**.
- [ ] Vrati mrežu i proveri da je probni rezultat na serveru prikazan jednom i da je zauzet jedan slot.
