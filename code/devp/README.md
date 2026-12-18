# Booth2Lead · Razvoj

- [Plan razvoja](ROADMAP.md) sadrži funkcije, radne predloge paketa i plan javnog sajta.
- [Prodaja i naplata iz Srbije](PRODAJA-I-NAPLATA.md) obuhvata američko tržište, predložene cene, partnersku prodaju, izbor procesora i aktivaciju licenci.
- [Podešavanja](settings.php) određuju lokacije radnih i testnih podataka u odnosu na koren projekta i ograničenje dubine kolekcija.
- [Lokalni ruter](router.php) isključuje ovaj folder iz pristupa preko PHP razvojnog servera. Koristi pokretače iz korena projekta i foldera test. Apache koristi lokalni `.htaccess`. Na drugim serverima izuzmi `/devp/` iz javnog pristupa.

| Namena | Adresa | Podaci |
| --- | --- | --- |
| Editor i PWA | http://127.0.0.1:8765/ | `booth2lead` i `data/` |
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

## MariaDB i prva prijava

`local-db.ps1 main` i `local-db.ps1 test` koriste XAMPP u `D:\xampp`. Za drugi raspored izmeni putanje na početku skripte. Instanca sluša samo na `127.0.0.1:3317` u okviru Windows profila. Podaci su u `%LOCALAPPDATA%\Booth2Lead\Database3317\server`. Administratorski ključ `admin.xml` je vezan za taj Windows profil. Pokretač ponovo startuje bazu posle restarta računara. Zatvaranje PHP prozora ostavlja bazu aktivnom.

Pri prvom pokretanju nastaju `data/database.php` i za test `test/data/database.php` sa različitim korisnicima baze. Jedna instalacija koristi jedan par baza. Ako baza već postoji, a lokalna konfiguracija nedostaje, vrati odgovarajuću privatnu konfiguraciju iz rezervne kopije. Ne stavljaj ove fajlove, `runner.json` ili tajne u Git ili javni folder.

Za prenos zaustavi upise u stari editor i napravi kopiju `studio.sqlite` i otpremljenih fajlova. Za čitanje stare baze potreban je PDO SQLite. [Migracija](migrate.php) učitava [šemu](schema.sql), poredi sve prenete redove i beleži verziju po uspešnom završetku. Izvorna SQLite datoteka ostaje kao snimak stanja pre prenosa. Naknadne izmene se čuvaju samo u MariaDB. Sačuvaj logički izvoz MariaDB zajedno sa fajlovima u `data/` i odvojenom kopijom ključeva pre svake nadogradnje.

Prvi vlasnik može da se prijavi za početni prostor samo preko lokalnog PHP razvojnog servera na loopback adresi. Otvori ga odmah po instalaciji sa pouzdanog Windows naloga. Redovna registracija pravi novu kompaniju. Prijava traje do odjave, zatvaranja sesije pregledača ili isteka 12 sati. Sačuvaj lozinku jer obnova još nije uključena.

Za izdvojeni server pripremi praznu bazu i postavi `B2L_MIGRATE_*` samo za `php code/devp/migrate.php main`. Primer DSN je `mysql:host=127.0.0.1;port=3306;dbname=booth2lead;charset=utf8mb4`. Zatim pokreni PHP sa `B2L_DB_*`. Ako prenosiš postojeću MariaDB instalaciju, uvezi njen logički izvoz u praznu bazu sa istom šemom i kopiraj otpremljene fajlove i ključeve. Pre javnog pristupa proveri vlasnika i isključi razvojni server. Javni HTTPS endpoint ne dodeljuje vlasništvo nad uvezenim sajmovima.

## CAPTCHA u editoru

Šema v2 dodaje `studio_captchas`. Pokretači primenjuju nadogradnju obe baze pri njihovom sledećem pokretanju. Na hostingu ponovo pokreni CLI migraciju za svako okruženje. PHP GD generiše PNG na serveru. Provera se vezuje za namenu i adresu klijenta, ističe za pet minuta i troši se pri prvom pokušaju. Server ograničava zahteve za slike i prijave. Proveri stvarnu adresu klijenta na svom proksiju pre puštanja u rad.

Slika je lokalna provera za prototip. Za javni sajt planiraj pristupačnu alternativu, dodatno ograničenje saobraćaja i praćenje neuspešnih prijava. Pogledaj [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#captcha).

Šema v3 dodaje `site_inquiries` za kontakt formu. Za editor koristi `/studio.php`. Za izradu instalera za sajam koristi [podešavanje adrese](kiosk-host.txt) i [uputstvo za Windows](../../windows/README.md). Jedan zajednički host za kioske omogućava povezivanje po kodu sajma. Pre puštanja oba hosta obavezno proveri HTTPS, dostupnost svih fajlova i zabranu administratorskih API poziva na hostu za kioske.
