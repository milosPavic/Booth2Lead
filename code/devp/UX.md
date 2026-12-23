# Booth2Lead · UX pravila i provera interfejsa

Ova pravila važe za nove module i za izmene postojećih ekrana u editoru, kiosku, mobilnom prikazu i na TV-u. Primenjujemo ih zajedno sa [arhitekturom aplikacije](app_architecture.txt).

## Pre crtanja ekrana

U jednoj rečenici opiši ko koristi ekran, šta želi da uradi i po čemu će znati da je uspeo. Odredi šta se dešava posle dodira, povratka, prekida veze i isteka vremena. Ako postojeći modul već rešava isti zadatak, prvo probaj njegov obrazac.

Za svaku vidljivu stavku proveri da li pomaže korisniku da prepozna sledeći potez, uporedi podatke, vidi ishod ili otkloni grešku. Ako korisnik nema razlog da je vidi u tom trenutku, skloni je sa tog ekrana. Ulepšavanje samo po sebi nije razlog za dodatnu kontrolu, animaciju ili korak.

| Ko koristi ekran | Zadatak | Šta treba da vidi |
| --- | --- | --- |
| Posetilac na ulazu | Započne posetu | Jasan poziv na dodir. Dodir praznog prostora prati podrazumevani ulaz. Direktan izbor vodi na odabrani modul. |
| Posetilac u katalogu | Pronađe i sačuva stavku | Aktivni filter, naslov, stanje korpe i prepoznatljiv povratak na isti spisak. |
| Igrač | Igra, vidi ishod i odluči o deljenju | Vreme i bodovi na stalnom mestu. Na kraju rezultat, nova igra, povratak i opciono deljenje. |
| Publika ispred TV-a | Pronađe ime i uporedi rezultat | Poredak čitljiv sa udaljenosti. Nema komandi koje zahtevaju dodir na TV-u. |
| Osoblje | Pokrene sajam ili reši problem | Izbor prikaza, potvrda spremnosti za rad bez mreže, posebno stanje slanja i stanje sadržaja. |
| Urednik | Pripremi sadržaj i proveri objavu | Jasne akcije, označen izbor, validacija uz polje i pregled stvarnog prikaza. |

## Pravila za sve module

1. **Razumljive komande.** Vidljivo dugme ima jednu predvidljivu posledicu. Koristi iste reči, ikone i položaje za iste radnje. U editoru koristi narandžastu za akcije i izbor. U kiosku koristi boje klijenta. Obeleži stanje i oblikom, tekstom ili oznakom kako boja ne bi bila jedini signal.
2. **Dosledan povratak.** Strelica ulevo vraća jedan korak u okviru posete. Proveri da se vrate očekivani tab, filter i mesto na spisku. Za izlaz iz posete koristi odvojenu komandu. Povratak na izbor sajma pripada osoblju. Ikonica bez teksta dobija pristupačan naziv.
3. **Dodir.** Naša polazna mera za samostalne kontrole kioska je najmanje 44 × 44 CSS px aktivne površine, sa dovoljno razmaka. Za čestu akciju ostavi više. Ikonica može biti manja. Proveri stvarnu visinu montaže. Ne oslanjaj se na hover, donju ivicu visokog ekrana ili precizan miš. Tastatura ne sme da zakloni aktivno polje i potvrdu.
4. **Čitljivost.** Za običan tekst cilj je kontrast najmanje 4,5 prema 1, za veliki najmanje 3 prema 1. Proveri i boje klijenta, sliku iza teksta, svetlu i tamnu temu. Brojeve za poređenje poravnaj udesno, imena ulevo. Za tajmer i bodove koristi cifre jednake širine. Rezultat ne sme nestati iza dugog imena.
5. **Povratna informacija.** Dodir odmah menja vidljivo stanje. Ponovljeni dodir tokom slanja ne pravi drugi zahtev. Razlikuj lokalno sačuvano, poslato i potvrđeno. Ako veza nestane, sačuvaj unos i pokaži sledeći korak pravoj osobi. Ne potvrđuj isporuku mejla bez potvrde isporuke.
6. **Manje koraka i grešaka.** Traži samo potrebna polja u trenutku kada su potrebna. Ako podatak ili opcioni modul nedostaje, izostavi i njegov naslov i prazan prostor. Brisanje i oslobađanje slota moraju jasno navesti posledicu. Zaštiti neposlate podatke.
7. **Privatnost.** Proveri šta vidi sledeći posetilac nakon izlaza, slanja i isteka vremena. Na javni TV šalji samo dobrovoljno podeljeno ime, rezultat i podatke za prikaz. Kontakte, skenove i tehničke detalje ostavi u odgovarajućem zaštićenom prikazu.
8. **Stabilan raspored.** Osvežavanje ne sme da premešta komande ispod prsta. Proveri prazno stanje, jednu stavku, pun kapacitet, dugačke nazive, prekid veze i ponovno otvaranje. Koristi zajedničke komponente i životni ciklus stranice.

## Primer primene na rang-listu

Uzor su raniji MBCC Timer i Sika Timer. Na ekranu za jednu igru naslov **Leaderboard** je gore, a ispod su mesto, javno ime i bodovi u tri poravnate kolone. Nema naziva sajma, ponovljenog imena igre, stalnog statusa uspešne veze ili lažnih dugmadi na rezultatima. Već podeljeni rezultati ostaju vidljivi pri prekidu veze uz diskretno upozorenje kada je lista sa servera zastarela.

Iz Games postoji strelica za povratak levo. Na namenskom TV-u nema izlaza za publiku. U režimu Attract dodir vodi na ulaz. Kada je prikazano više igara, svaka lista treba da bude jasno identifikovana. Pravila bodovanja ostaju ista. [Režimi rada na dva monitora](SHOW-PLUS-BOARD.md).

## Provera pre završetka izmene

- Obavi glavni zadatak od ulaza do očekivanog ishoda. Vrati se, ponovi i proveri stanje nakon reseta.
- Pregledaj snimke u portretu i pejzažu. Proveri najmanji podržani prikaz, tipični kiosk i veličinu TV-a. Izmeri dodirne površine, vidljivost sadržaja i kontrast. Proveri da se slojevi međusobno ne zaklanjaju.
- Za rad bez mreže proveri hladan start posle preuzimanja, zatim prekid usred zadatka i povratak veze. Utvrdi da je svaka potvrđena radnja sačuvana jednom.
- Kad se pronađe greška, dodaj ponovljivu proveru gde je to izvodljivo. Za rang-listu postoje [test rasporeda](../../test/verify-board-layout.py), [test prikaza](../../test/verify-board-views.py) i [Windows test na dva monitora](../../test/verify-windows-screens.py).
- Na opremi za štand zamoli osobu koja prvi put vidi aplikaciju da bez navođenja obavi zadatak. Na primer, neka pronađe svoj rezultat sa mesta gde stoji publika, pa se na kiosku vrati u Games. Zabeleži uspeh, zastoj, pogrešne dodire i potrebnu pomoć. Ponovi posle izmene.
- U izveštaju razdvoji šta je provereno u kodu, šta u browseru, šta na opremi i šta sa stvarnim korisnicima. Za potvrdu upotrebljivosti na sajmu potrebna je proba u tim uslovima.

## Izvori i razlog za korišćenje

- [Steve Krug, Don’t Make Me Think, Revisited](https://sensible.com/dont-make-me-think/) pomaže pri odabiru jasne navigacije i proveri prvog utiska.
- [Don Norman, The Design of Everyday Things](https://jnd.org/the-design-of-everyday-things-revised-and-expanded-edition/) objašnjava kako izgled komande sugeriše radnju i kako povratna informacija otkriva ishod.
- [Nielsen Norman Group, 10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) služi za pregled doslednosti, kontrole korisnika, stanja sistema i sprečavanja grešaka.
- [GOV.UK Design System, Table](https://design-system.service.gov.uk/components/table/) daje primer poravnanja brojeva radi poređenja.
- [W3C, kontrast teksta](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) i [veličina kontrola](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html) daju merljive kriterijume. Mera 44 × 44 potiče iz pojačanog kriterijuma nivoa AAA. Koristimo je kao projektni cilj za dodirne kontrole. Ove provere same ne potvrđuju usklađenost sa celim standardom.
