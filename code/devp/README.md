# Booth2Lead · Razvoj

[Plan, istraživanja, prodaja i snimci](todo/README.md)

- [UX pravila i provera interfejsa](UX.md) važe za svaki novi modul i promenu postojećih ekrana.
- [Arhitektura aplikacije](app_architecture.txt) objašnjava modularni razvoj i privatne JSON fajlove na serveru.

- [Show + Board · jedna aplikacija sa dva prozora](SHOW-PLUS-BOARD.md) opisuje postavljanje drugog monitora, rad bez mreže i proveru na štandu.
- [Plan razvoja](ROADMAP.md) sadrži funkcije, radne predloge paketa i plan javnog sajta.
- [Prodaja i naplata iz Srbije](PRODAJA-I-NAPLATA.md) obuhvata američko tržište, predložene cene, partnersku prodaju, izbor procesora i aktivaciju licenci.
- [Podešavanja](settings.php) određuju lokacije radnih i testnih podataka u odnosu na koren projekta i ograničenje dubine kolekcija.
- [Lokalni ruter](router.php) isključuje ovaj folder iz pristupa preko PHP razvojnog servera. Koristi pokretače iz korena projekta i foldera test. Apache koristi lokalni `.htaccess`. Na drugim serverima izuzmi `/devp/` iz javnog pristupa.

| Namena | Adresa | Podaci |
| --- | --- | --- |
| Editor i PWA | http://127.0.0.1:8765/ | `booth2lead` i `shows/` |
| Probni editor i PWA | http://127.0.0.1:8768/ | `booth2lead_test` i `test/data/` |

Pokretač testnog servera postavlja `B2L_TEST=1`. Vrednost važi samo za lokalni razvojni server. Ključeve i lozinke čuvaj van web korena, kroz promenljive okruženja servera.

| Promenljiva | Namena |
| --- | --- |
| `B2L_DB_DSN`, `B2L_DB_USER`, `B2L_DB_PASSWORD` | Veza PHP aplikacije sa radnom bazom na hostingu, uz SELECT, INSERT, UPDATE i DELETE |
| `B2L_MIGRATE_DSN`, `B2L_MIGRATE_USER`, `B2L_MIGRATE_PASSWORD` | Poseban nalog za instalaciju šeme preko CLI, sa dozvolom za kreiranje tabela |
| `B2L_ALLOW_REGISTRATION` | Postavi na `1` samo kada želiš da dozvoliš zasebne registracije preko HTTPS-a |
| `B2L_SHOW` | Sajam na namenskom hostu PWA |
| `B2L_VISITOR_ONLY` | Postavi `1` na zasebnom hostu za sve instalirane kioske, sa istom bazom i privatnim fajlovima kao editor |
| `B2L_SITE_OWNER_EMAIL` | Email vlasnika prve kompanije zaduženog za upite sa javnog sajta na hostingu |
| `B2L_PUBLIC_URL` | Javna HTTPS adresa za privatne linkove i prijavu telefonom |
| `B2L_MAIL_FROM` | Adresa sa koje se šalju poruke |
| `B2L_BADGE_KEY` | Ključ za čuvanje pristupnih podataka Badge API |

[Pokretanje i postavljanje](../../README.md) · [Testiranje](../../test/README.md)

## Novi tab za posetioce

Za tab sa tekstom dodaj jednu definiciju u niz `modules` u `code/schema.json`. Primer je program sajma.

```json
{
  "name": "agenda",
  "title": "Agenda",
  "icon": "book-open",
  "description": "Show the event schedule.",
  "visitor": true,
  "fields": [
    { "name": "message", "type": "textarea", "title": "Schedule", "required": true }
  ]
}
```

- `name` je jedinstvena oznaka za editor, podatke sajma, adresu `?page=agenda` i analitiku. Koristi mala engleska slova, brojeve i crtice. Počni slovom. Ime polja počni malim slovom i koristi slova i brojeve. Izaberi ikonu iz biblioteke aplikacije.
- Novi tab je isključen dok ga klijent ne uključi u **Modules** i sačuva sadržaj. Editor generiše formu. PHP proverava polja `text` do 95 i `textarea` do 500 znakova i čuva ih u `moduleContent.agenda` uz sajam. Kada se tab isključi, tekst ostaje u editoru. Posle sinhronizacije kiosk više ne dobija taj tekst i odbija staru adresu.
- Početni ekran, gornji meni, Preview i kiosk koriste isti registar. Tab nasleđuje boje, fontove, zaglavlje i prostor za skrolovanje. Podrazumevani prikaz ispisuje tekst po redosledu polja. Pri isključivoj anketi ostali tabovi su skriveni.
- Ako je analitika uključena, **Analytics → Module activity** prikazuje broj poseta u kojima je tab otvoren (**Visits**) i broj otvaranja uključujući povratke sa drugog taba (**Opens**). Brojači su deo anonimne posete. Kiosk ih šalje po završetku posete. Server dopisuje jedan JSON red u `live/analytics.log`. Preview ih ne šalje.

Za ponašanje specifično za tab dodaj `code/modules/agenda.js`. Ovo je primer sa dugmetom za prikaz programa.

```js
hooks.render = ({ values, ctx }) => ctx?.state.expanded
  ? `<p>${esc(values.message)}</p>`
  : btn('schedule', 'Show schedule');
hooks.onShow = ctx => ctx.onAction('schedule', () => {
  ctx.state.expanded = true;
  visitorNav.refresh();
});
hooks.onHide = ctx => ctx.resetState();
```

`hooks.render` vraća HTML unutar zajedničkog okvira. Koristi `esc` za tekst iz editora. U malom pregledu `ctx` može biti prazan. Dostupni su i `beforeShow`, `beforeHide`, `update` i `onReset` iz tabele ispod. Opcioni `hooks.coverId(available)` vraća ID vidljive slike. Za dodatne javne GET parametre definiši `hooks.route.read` i `hooks.route.write` prema primeru u odeljku Navigator. Izostavi `resetState()` ako želiš da stanje ostane pri promeni taba do kraja posete.

`code/visitor-modules.php` pakuje definicije i instalirane JS fajlove za Preview i kiosk. Samo razvojni tim postavlja taj kod. U editor se unosi sadržaj. Za nove vrste podataka, pravila nagrada ili spoljne servise treba posebno implementirati serversku obradu i po potrebi offline red za slanje.

Pri objavi nove definicije ili koda podigni verziju aplikacije u `code/app/boot.js` i `code/app/sw.js` da instalirani kiosci preuzmu novi paket. Za lokalnu proveru koristi **Alt + F5** za aplikaciju i **F5** za sadržaj sajma. Izmena teksta u editoru zahteva samo sinhronizaciju sajma.

`python test/verify-module-registry.py` proverava ceo tok na privremenoj kopiji aplikacije sa dva probna modula.

## Navigator

Svaka stranica iz `code/pages/` registruje se kod `visitorNav`. Isti kod koristi se u editoru za Preview i na kiosku. Samo lokalni kiosk upisuje GET parametre u adresu. Novi modul automatski dobija `?page=` sa svojim registrovanim imenom. Za jednostavnu stranicu dovoljni su `onShow` i `onHide`.

```js
visitorNav.register('demo', {
  onShow(ctx) {
    ctx.node.innerHTML = '<button data-act="count"></button><time></time>';
    const button = ctx.node.querySelector('button');
    const clock = ctx.node.querySelector('time');
    ctx.state.count ??= 0;
    button.textContent = ctx.state.count;
    ctx.onAction('count', () => { button.textContent = ++ctx.state.count; });
    ctx.timer = setInterval(() => { clock.textContent = new Date().toLocaleTimeString(); }, 1000);
  },
  onHide(ctx) {
    clearInterval(ctx.timer);
  },
});
```

Za samostalnu stranicu van registra tabova koristi `visitorNav.navigate('demo')`. Uključi njen JS u `code/app/index.php`, `code/index.php` i spisak fajlova u `code/app/sw.js`. U prva dva fajla učitaj modul posle `navigation.js`. Za tab preko `visitor: true` sve tri putanje već učitavaju `visitor-modules.php`.

| Poziv | Kada se izvršava |
| --- | --- |
| `beforeShow(ctx)` | Priprema sadržaj pre nego što se čvor doda u dokument. |
| `onShow(ctx)` | Stranica je vidljiva. Pokreni rad i veži događaje uz `{ signal: ctx.signal }`. |
| `beforeHide(ctx)` | Prethodna stranica je još u dokumentu. Po potrebi zaustavi video. |
| `onHide(ctx)` | Čvor je izdvojen, a signal otkazan. Oslobodi tajmere i druge resurse pre uklanjanja sadržaja. |
| `update(ctx)` | Osvežava trenutni prikaz unutar iste posete. |
| `onReset()` | Briše podatke modula koji su preživeli promenu taba, uključujući podatke trenutno skrivenih stranica. |

### Stanje i klikovi

- `ctx.on(target, event, handler)`, `ctx.onClick(selector, handler)` i `ctx.onAction(name, handler)` vežu događaje za stranicu. Navigator ih uklanja pre `onHide`. Registruj ih jednom u `onShow`. Klikovi na podgrupe i filtere ostaju aktivni i posle ponovnog iscrtavanja sadržaja.
- `ctx.state` pripada samo toj stranici tokom tekuće posete. U njemu čuvaj vrednosti koje želiš da vratiš pri promeni taba. Tajmeri i reference na DOM pripadaju tekućem prikazu, kao `ctx.timer` u primeru. Za stranicu koja svaki put treba da počne prazna pozovi `ctx.resetState()` u `onHide`.
- `ctx.setParams({ collection: id })` menja parametre, osvežava prikaz i upisuje adresu. Ako je modul sam iscrtao sadržaj, prosledi `false` kao drugi argument. U adresu ulaze samo polja iz `route.write`.
- `visitorNav.openTab(name, availableItems())` vraća poslednju stranicu tog taba. `visitorNav.navigate(name, params)` otvara konkretnu stranicu. Za stranicu detalja podesi `tab` na ime roditeljskog taba. Na primer, `product` pripada tabu `products`. Povratak sa drugog taba otvara isti detalj, a dodir na aktivni tab vraća listu.
- `saveState()` i `restoreState()` se izvršavaju automatski za tabove. Obeleži kontejner za vertikalno pomeranje atributom `data-page-scroll`, a traku filtera atributom `data-page-filters`. `visitorNav.clearState()` briše memoriju svih tabova na kraju posete. Pri punom osvežavanju prenose se samo javna adresa i položaj aktivne stranice.

`visitorNav.refresh()` poziva `update` i usklađuje adresu. Ako se sadržaj već promenio, `visitorNav.syncUrl()` ažurira samo adresu. Za dodatna javna polja definiši `route.write(ctx)` koji vraća objekat i `route.read(query, available)` koji proverava izbor u trenutnom katalogu i vraća `{ params }` ili `null` kada stranica nije dostupna. Pogledaj [Games](../pages/games.js) i [Media](../pages/gallery.js). `route.name` menja ime u adresi. `route: false` isključuje stranicu iz GET navigacije. U URL nikad ne upisuj kontakte, kod sajma, podatke iz obrazaca ili celu sesiju.

Prelazak između tabova zadržava korpu i aktivnu posetu. Koristi `finish(false)` za kraj posete. Povratak na početni ekran, video ili samostalnu anketu preko `returnToIdle()` pokreće `masterReset()`. Pre čišćenja aplikacija beleži posetu. Lokalni red za slanje, preuzeti sadržaj i povezani uređaj ostaju sačuvani.

## Privatni folderi servera

Za svaki sajam sačuvaj ceo `shows/<uuid>/`. Folder `media/` sadrži fajlove koje je klijent otpremio. U `content/` su verzije, a u `live/` zapisi sa štanda. Zajednički demo sadržaj je u `code/assets/`. Kao javni koren koristi samo `code/`. Prilikom nadogradnje sačuvaj `shows/.htaccess`.

Lokalni Windows server koristi `%LOCALAPPDATA%\Booth2Lead\config`. Za drugi server podesi `B2L_PRIVATE_DIR` na apsolutnu privatnu putanju van sajta. Tu su `database.php`, lokalni `badge.key` ako se koristi, keš pregleda i privremeni fajlovi starijih editora. Bazu je moguće povezati i pomoću `B2L_DB_*`. Nalozi i uparivanje i dalje koriste MariaDB.

### Uklanjanje jednog nivoa foldera

Ako je sajam već u `shows/<uuid>/_data/`, sačuvaj rezervnu kopiju i zaustavi upise za vreme prenosa. Iz korena projekta pokreni `php code/devp/import-show-json.php main layout`. Za izolovane probe koristi `test layout`. Ovaj postupak radi bez SQL konekcije. Premešta `live/` pa `content/` direktno u `shows/<uuid>/` i uklanja prazan `_data/`. Ako je prenos prekinut ponovi istu komandu. Ako oba foldera sadrže istoimeni direktorijum, prvo proveri konflikt. Nepoznati fajlovi ostaju sačuvani.

### Prenos starog foldera

1. Zaustavi upise i sačuvaj rezervnu kopiju celog starog `data/` i baze.
2. Prenesi `database.php` i, ako postoji, `badge.key` u privatni folder servera. Arhiviraj stari `studio.sqlite` van projekta. Za prvi uvoz iz SQLite stavi izvor u privatni folder pre pokretanja `migrate.php`.
3. Prenesi svaki folder iz `data/shows/` u `shows/`. Ako isto ime već postoji, proveri obe kopije pre nastavka. Zadrži stare otpremljene fajlove u `data/` do provere.
4. Pokreni `php code/devp/import-show-json.php main media`. Alat proverava vlasnika, kopira otpremanja za sve sačuvane verzije i isporuke i poredi kontrolne sume. Ponovljeno pokretanje treba da prijavi nula novih kopija. Za prvi prenos nacrta i anketa pokreni pun uvoz bez `media`.
5. Proveri editor, kiosk i linkove za preuzimanje. Tek zatim skloni stari `data/` van projekta. Testni server ima sopstveni `test/data/`.

## MariaDB i prva prijava

`local-db.ps1 main` i `local-db.ps1 test` koriste XAMPP u `D:\xampp`. Za drugi raspored izmeni putanje na početku skripte. Instanca sluša samo na `127.0.0.1:3317` u okviru Windows profila. Podaci su u `%LOCALAPPDATA%\Booth2Lead\Database3317\server`. Administratorski ključ `admin.xml` je vezan za taj Windows profil. Pokretač ponovo startuje bazu posle restarta računara. Zatvaranje PHP prozora ostavlja bazu aktivnom.

Pri prvom pokretanju nastaju `%LOCALAPPDATA%\Booth2Lead\config\database.php` i za test `test/data/database.php` sa različitim korisnicima baze. Jedna instalacija koristi jedan par baza. Ako baza već postoji, a lokalna konfiguracija nedostaje, vrati odgovarajuću privatnu konfiguraciju iz rezervne kopije. Ne stavljaj ove fajlove, `runner.json` ili tajne u Git ili javni folder.

Za prenos zaustavi upise u stari editor i napravi kopiju `studio.sqlite` i otpremljenih fajlova. Za čitanje stare baze potreban je PDO SQLite. [Migracija](migrate.php) učitava [šemu](schema.sql), poredi sve prenete redove i beleži verziju po uspešnom završetku. Izvorna SQLite datoteka ostaje kao snimak stanja pre prenosa. Objavljene postavke, anonimne posete i rezultati koriste i privatne JSON fajlove u `shows/`. Sačuvaj logički izvoz MariaDB zajedno sa fajlovima u `shows/` i odvojenom kopijom ključeva pre svake nadogradnje.

Prvi vlasnik može da se prijavi za početni prostor samo preko lokalnog PHP razvojnog servera na loopback adresi. Otvori ga odmah po instalaciji sa pouzdanog Windows naloga. Redovna registracija pravi novu kompaniju. Prijava traje do odjave, zatvaranja sesije pregledača ili isteka 12 sati. Sačuvaj lozinku jer obnova još nije uključena.

Za izdvojeni server pripremi praznu bazu i postavi `B2L_MIGRATE_*` samo za `php code/devp/migrate.php main`. Primer DSN je `mysql:host=127.0.0.1;port=3306;dbname=booth2lead;charset=utf8mb4`. Zatim pokreni PHP sa `B2L_DB_*`. Ako prenosiš postojeću MariaDB instalaciju, uvezi njen logički izvoz u praznu bazu sa istom šemom i kopiraj otpremljene fajlove i ključeve. Pre javnog pristupa proveri vlasnika i isključi razvojni server. Javni HTTPS endpoint ne dodeljuje vlasništvo nad uvezenim sajmovima.

## CAPTCHA u editoru

Šema v2 dodaje `studio_captchas`. Pokretači primenjuju nadogradnju obe baze pri njihovom sledećem pokretanju. Na hostingu ponovo pokreni CLI migraciju za svako okruženje. PHP GD generiše PNG na serveru. Provera se vezuje za namenu i adresu klijenta, ističe za pet minuta i troši se pri prvom pokušaju. Server ograničava zahteve za slike i prijave. Proveri stvarnu adresu klijenta na svom proksiju pre puštanja u rad.

Slika je lokalna provera za prototip. Za javni sajt planiraj pristupačnu alternativu, dodatno ograničenje saobraćaja i praćenje neuspešnih prijava. Pogledaj [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#captcha).

Šema v3 dodaje `site_inquiries` za kontakt formu. Za editor koristi `/studio.php`. Za izradu instalera za sajam koristi [podešavanje adrese](kiosk-host.txt) i [uputstvo za Windows](../../windows/README.md). Jedan zajednički host za kioske omogućava povezivanje po kodu sajma. Pre puštanja oba hosta obavezno proveri HTTPS, dostupnost svih fajlova i zabranu administratorskih API poziva na hostu za kioske.

## Putanje sajmova i šema v4

Migracija dodaje `show_routes` za stabilan UUID po sajmu i `show_display_limits` za posebna ograničenja broja uređaja po sajmu. Kada nema posebnog ograničenja, važi limit paketa aktivne pretplate ili `BOOTH_DEFAULT_DISPLAY_SLOTS` iz `settings.php`. Postojeći ekrani ostaju povezani. Novi kratki kod se generiše ručno preko **New code**.

`POST /app/ajax.php?op=pair` prima `code` i `byUuid: true` u telu. PHP u MariaDB povezuje `show_codes` sa `show_routes` i vraća `showId` i `url`. `ajax.php?op=register` na toj putanji proverava PIN i slobodan slot. Kiosk pamti UUID sajma i svoj ključ. Novi uređaj i svaki sledeći zahtev za podatke proveravaju se na serveru. Za oba koraka unosa koda važi zajedničko ograničenje od deset pogrešnih pokušaja po IP adresi u kalendarskom minutu. Pri postavljanju na javni server proveri kako proxy prijavljuje IP adrese i dodaj zaštitu od raspodeljenih pokušaja.

UUID u `/app/<uuid>/` je ujedno ime foldera `shows/<uuid>/`. Promena PIN-a ili vidljivog naziva čuva ovu adresu, uređaje i podatke. Stari klijenti mogu poslati prethodnu oznaku uz važeću dozvolu. Kiosk v65 prebacuje zapise za već uparene uređaje na UUID bez ponovnog zauzimanja slota.

`code/app/ajax.php` je jedini kontroler za kiosk i telefon. Prihvata samo dozvoljene operacije. PHP proverava sajam, rutu i ključ uređaja pre upisa u `live/`. Raniji `app/api.php` i `pwa/api.php` prosleđuju zahteve istom kontroleru, uključujući postojeće adrese medija. `code/api.php` koristi nalog i prava na sajam za objavu `content/` i upravljanje medijima. Backend koristi servisne brave u `live/` i može da opozove dozvolu uređaja. Provere putanja u `show-files.php` važe u PHP kodu. Za dodatnu izolaciju na hostingu koristi odvojene sistemske naloge i dozvole za procese.

Za Apache uključi `mod_rewrite` i dozvoli pravila iz `code/app/.htaccess`. Lokalni server koristi `code/devp/router.php`. Na drugom hostu interno preslikaj `/app/<UUID>/` na `/app/index.php`, a `/app/<UUID>/ajax.php` i `/app/<UUID>/api.php` na `/app/ajax.php`. Sačuvaj izvorni `REQUEST_URI` i parametre. Koristi jedan skup programskih fajlova za sve sajmove.

### Prelazak sa `/pwa/` na `/app/`

Aktuelni installer i svi novi klijenti koriste `/app/`. UUID sajma, identitet uređaja i red za slanje ostaju isti. Zadrži isti domen, protokol, port i Chrome profil. Stare prečice prosleđuju na novu putanju. Na ranijoj instalaciji sačekaj da pregledač ažurira aplikaciju preko mreže pa proveri ponovno pokretanje bez veze.

Uz `code/app/` objavi i mali folder `code/pwa/`. Njegov `sw.js` omogućava ažuriranje instaliranog pregledača. Njegov `api.php` podržava ranije verzije dok se ažuriraju. Na serverima bez Apache pravila primeni i preslikavanja za `/pwa/<UUID>/` i `/pwa/<UUID>/api.php` na odgovarajuće ulazne datoteke u `/pwa/`. Koristi originalni URI za oba prefiksa.

## Bodovanje i šema v5

Migracija dodaje tabele `game_rules` za pravila po verziji sajma, `game_claims` za kodove i `prize_status` za red čekanja po uređaju. Pokreni migraciju pre zamene aplikacije. Lokalna komanda je `powershell.exe -NoProfile -File .\code\devp\local-db.ps1 main`. Za izolovanu test bazu koristi `test` umesto `main`.

Kiosk šalje anoniman zahtev za nagradu odvojeno od kontakata i analitike. Server proverava pristup uređaja, ponovo računa poene iz prijavljenih ishoda prema pravilima preuzete verzije i bira nagradu. Rezultati potiču sa uređaja. Sistem ne dokazuje da je čovek stvarno odigrao svaki potez i ne prepoznaje istog posetioca u novoj anonimnoj poseti. Namenjeno je nadziranim štandovima. Za vredne nagrade predvideti dodatnu kontrolu osoblja.

`python test/verify-games.py` proverava sve tri igre i potvrdu nagrade nakon povratka veze. `python test/test-prizes.py` proverava obračun, dva ekrana, prethodne verzije i ponovljene zahteve.

## Prenos postojećih anketa

Podaci svakog sajma su u `shows/<uuid>/`, van javnog foldera `code/`. Čuvaj ceo direktorijum sajma pri objavi nove verzije. Editor ili alat za prenos razvrstava postojeće fajlove pod zaključavanjem. Pre pokretanja kioska za stare sajmove pokreni uvoz. Ako objava nedostaje, kiosk dobija HTTP 503 i ne menja sadržaj. Pre promene rasporeda napravi rezervnu kopiju i završi zahteve koji koriste staru verziju serverskog koda.

- `content/` čuva `app.json`, verzije, pravila igara i pitanja anketa. Editor objavljuje izmene, a kiosk preuzima filtrirani `catalog.json`. Privatni `editor.json` ostaje na serveru.
- `live/` čuva dozvole i stanje uređaja, `analytics.log`, odgovore, rezultate i rang-listu. Pri objavi sadržaja sačuvaj ovaj folder i prethodne verzije pitanja i pravila zbog naknadnog slanja sa offline ekrana.

Novi moduli koriste `showContentFolder($slug)` za sadržaj i `showLiveFolder($slug)` za podatke sa štanda. Pri prekidu prenosa sledeći uvoz ili pristup iz editora nastavlja posao. Ako na odredištu već postoji fajl istog imena, prenos prijavljuje sukob i čuva obe kopije.

Za prelazak sa verzije v64 napravi rezervnu kopiju i zaustavi upise dok radiš prenos. Pokreni `php code/devp/import-show-json.php main folders`. Komanda koristi postojeći UUID, dodeljuje ga sajmovima bez rute i preimenuje ceo folder `show-<slug>` u `<uuid>`. Ako postoje oba foldera, prekida rad bez spajanja. Ponovljeno izvršavanje preskače prenete foldere. Za test okruženje koristi `test` umesto `main`.

Za prelazak sa starijeg rasporeda ili uvoz anketa iz MariaDB napravi rezervnu kopiju, zaustavi izmene i pokreni `php code/devp/import-show-json.php main` iz korena projekta. Za testnu bazu koristi `test` umesto `main`. Skripta čita istoriju, proverava konfiguracije, priprema kataloge za sajmove bez objave i prenosi formulare, odgovore i potvrde u JSON. Prikazuje samo broj zapisa. Jedini upis u bazu tokom pripreme je dodela ranije nepostojećih UUID adresa. Uvoz istorijskih zapisa koristi transakciju samo za čitanje. Ponovljeni prenos proverava postojeće zapise i prijavljuje neslaganje. Redovna ažuriranja već prenetih anketa rade direktno sa fajlovima.
