# Booth2Lead

**Trade show kiosks & lead capture** · lokalna probna verzija

[Plan razvoja](code/devp/ROADMAP.md) · Sajt, prijava, paketi i Leaderboard

**Jedan štand, jedan zajednički prikaz.** Svi uređaji sa istim kodom sajma dobijaju isti katalog, ulaz, pozadinu, igre, video za čekanje i podešavanja. Brojevi uređaja služe za praćenje poseta i kontakata u Analytics i Leads. Ranije dodele sadržaja po uređaju se zanemaruju. Skrivanje kolekcije ili stavke važi za ceo štand. Svaki posetilac i dalje nezavisno bira šta gleda, igra svoju partiju i ima svoju korpu.

## Sajt i editor

[Sajt](http://127.0.0.1:8765/) prikazuje funkcije, pakete, tim i kontakt. Kontakt forma koristi jednokratni kod i čuva upite odvojeno od podataka sajmova. Lokalni vlasnik prvog radnog prostora vidi **Website inquiries** na stranici **Your shows**. Tamo može da odgovori kroz svoj program za poštu i označi obrađene poruke. Na hostingu postavi `B2L_SITE_OWNER_EMAIL` na adresu tog unapred pripremljenog vlasnika. Poruke sa sajta se ne prosleđuju automatski. [Editor](http://127.0.0.1:8765/studio.php) je online aplikacija. Samostalna aplikacija čuva podatke za rad bez mreže na sajamskom računaru.

## Struktura projekta

- `code/` je zajednički web koren za online editor, API i PWA.
- [code/devp/](code/devp/README.md) čuva plan razvoja i podešavanja za razvoj.
- `shows/<uuid>/` sadrži privatne podatke sajma i otpremljene fajlove. Lokalna konfiguracija servera je u `%LOCALAPPDATA%\Booth2Lead\config`. Za rezervnu kopiju sačuvaj i logički izvoz baze MariaDB, fajlove i ključeve za šifrovanje.
- [test/](test/README.md) sadrži provere i pokretač za zasebnu bazu `booth2lead_test`. Radni editor koristi port 8765, a testni port 8768.

## Proba na Windows računaru

Za rad na drugom računaru preuzmi granu `main` i pokreni `Booth2Lead.cmd`. Nova lokalna instalacija dobija primer **Milan Design Week 2027** sa devet igara i kartom SAD iz `code/devp/milan-demo.json`. Prvi lokalni nalog preuzima demo. Šifra za povezivanje je nova. Git ne prenosi uređaje, kontakte, rezultate ili pristupne podatke. Pokretač čuva postojeće sajmove pri ažuriranju.

Za novi događaj otvori **All shows → Clone show** ili **Show settings → Clone show**. Upiši novi naziv, štand i poruku za posetioce. Klon uzima poslednji sačuvani sadržaj, dobija novi kod i počinje od v1. Nema starih uređaja, poseta, skenova, odgovora, rezultata ni analitike. Ponovo podesi skener, prijavu preko telefona i isporuku emailom ako su potrebni.

U **Map** unesi naziv taba, odaberi sliku, proizvod i po želji ime tačke. Klik na sliku postavlja tačku ili premešta izabranu. **New pin** omogućava više tačaka za isti proizvod. Za sadržaj koji treba da ostane izvan galerije koristi kolekciju **Modules only**. Izlazak iz taba vraća mapu na početni prikaz pri sledećem otvaranju.

Koordinate su procenti slike. X raste sleva nadesno, a Y odozgo nadole. Gornji levi ugao je (0, 0), sredina (50, 50). Klikni na tačku da ručno izmeniš procente. **Pulsating dots** i **Click effect** uključuju se nezavisno za svaku mapu. Posetioci koriste **Locations** za pretragu po nazivu, broju, oznakama ili opisu. Rezultat ističe pronađeni deo teksta. Uvećanje do 8× i pomeranje slike rade i bez interneta.

**New section** otvara oblast. Unesi naziv i po želji izaberi kolekciju da premestiš njene postojeće tačke. Sa **Zoom in on parent map** oblast koristi roditeljsku sliku. Ako biraš novu sliku, proveri procente položaja. Vrati se sa **Back**, pritisni **Move** i dodirni mesto na roditeljskoj slici. **Save changes** čuva celu mapu. Postoje do tri nivoa. Grupe preklopljenih tačaka nastaju automatski na svakom ekranu i nude spisak lokacija i zum. [Pogledaj primer Kalifornije](code/devp/todo/PREGLED.md).

Za uvoz do 250 tačaka ukupno na svim nivoima izaberi **Download template**. U kolonu Product unesi naziv postojećeg proizvoda, njegov SKU iz uvoza ili ID. Ako dva proizvoda imaju isti naziv, koristi ID. Kolone Label i Tags su opcione. Uvoz i izvoz važe za tačke trenutno otvorenog nivoa.

```csv
Product,Label,X,Y,Tags
Linea Armchair,Los Angeles,15.3,57.6,"Southern California, lounge"
Halo Pendant,Chicago,67.3,35.9,lighting
Shell Chair,New York,89.1,34.2,dining
```

**Import CSV** proverava tabelu pre izmene. Dodaj nove tačke ili zameni sve u nacrtu. Pregledaj mapu pa izaberi **Save changes**. **Export pins** čuva koordinate i ID proizvoda za ponovni uvoz.

1. Pokreni `Booth2Lead.cmd`. Pokretač traži PHP i MariaDB u `D:\xampp` ili `C:\xampp` (za drugo mesto postavi `B2L_XAMPP`), pokreće lokalnu bazu na `127.0.0.1:3317` i proverava šemu. Ostavi prozor lokalnog PHP servera otvoren dok koristiš editor.
2. Na [početnoj strani](http://127.0.0.1:8765/) izaberi [Sign in](http://127.0.0.1:8765/studio.php). Pri prvom pokretanju izaberi ime, kompaniju, email i lozinku za **Create owner account**. Taj nalog dobija postojeće sajmove ili primer Forma Studio kod prazne lokalne instalacije. Svaka naredna registracija otvara zaseban prazan prostor. U **Your shows** možeš pretražiti, pregledati, otvoriti, napraviti ili kopirati sajam. Kopija dobija novi kod i zadržava sadržaj i izgled. Uređaji, kontakti, analitika, veze sa Badge API i podešavanja slanja pošte ostaju kod originala. **Show code** je šestocifreni heksadecimalni kod ispod naziva sajma u editoru.
3. U **Media library** dodaj slike, PDF ili video. Meni sa tri tačke otvara izmene, promenu redosleda i vidljivosti. Otvori **Modules** za pregled šest modula i **Analytics → Tracking settings** za uključivanje praćenja.
4. **Preview** prikazuje štand u editoru bez beleženja poseta. Na sajamskom računaru pokreni **Booth2Lead Kiosk** sa desktopa. Pokretač za Windows otvara instalirani Google Chrome u posebnom profilu. [Uputstvo za installer, režim rada u prozoru i zaključavanje](windows/README.md).
5. Posle posete otvori **Analytics** i klikni broj kioska u tabeli. **Leads → Details** prikazuje vreme dolaska, traženi sadržaj i, uz saglasnost, preglede sa vremenom. Za isti kontakt možeš pregledati svaku posetu posebno. **Export CSV** poštuje izabrani filter i čuva red po poseti. Vreme u CSV-u je UTC, a prikaz u editoru prati lokalnu zonu.

**Provera pri prijavi.** Pri otvaranju naloga prepiši šest znakova sa slike. Velika i mala slova važe jednako. Za novu sliku klikni na kružnu strelicu. Kod važi pet minuta i može da se upotrebi samo jednom. Posle tri pogrešne prijave sa iste adrese za isti email, editor traži ovu proveru i pri prijavi. Posetioci, uparivanje uređaja i sinhronizacija ostaju bez CAPTCHA provere.

Adresa editora pamti sajam i otvorenu sekciju. Na primer, [Games za demo štand](http://127.0.0.1:8765/?show=milan-2027&page=games) ostaje otvoren i posle osvežavanja. U izveštajima se pamti i izabrani uređaj. Koristi Back i Forward za povratak na prethodnu sekciju. Pre osvežavanja sačuvaj izmene u formularu.

U CSV koloni **Collection** možeš zadati putanju `Furniture > Seating > Armchairs`. Ako kolekcije još ne postoje, nastaju pri uvozu. Razdvoji više putanja znakom `|`. Kada dve grane imaju isti naziv, upiši celu putanju.

## Jedna ulazna strana

Dodir slike, naslova ili praznog dela ulazne strane otvara podrazumevani tab. Prednost ima **Products**, osim ako izabereš **Media** u podešavanjima proizvoda. Posetilac može odmah da dodirne i dugme željenog taba. Prikazuju se samo tabovi sa dostupnim sadržajem. Ako je prijava uključena, posetilac posle nje nastavlja tamo gde je krenuo. Na vrhu su tabovi i ikona korpe. Broj pored nje pojavljuje se tek kad ima izabranih stavki. Materijali se listaju unutar svog dela ekrana. Broj uređaja ostaje u administraciji.

- U **Product pages → New product** unesi naziv, podnaslov, opis i specifikacije. Dodaj naslovnu sliku ili koristi prvu odgovarajuću sliku među povezanim materijalima. Novi proizvodi važe za ceo štand. **Primary tab** određuje istaknuto dugme i podrazumevani izbor pri direktnom ulasku.
- **Collections** se nalazi iznad **Media library**. U **New collection** dodaj proizvode i materijale u istu kolekciju. Jedna stavka može pripadati više kolekcija. Za naslovnu sliku možeš da postaviš fotografiju ili da izabereš ikonu pretragom po engleskom imenu, recimo `chair`. Uklanjanje kolekcije zadržava proizvode i fajlove.
- U levom panelu izaberi kolekciju. Dugme **+ Subcollection** dodaje granu ispod nje do ukupno tri nivoa. U desnom panelu izaberi **Media** ili **Products**. Klik na karticu dodaje ili uklanja vezu i čuva izmenu. **Selected only** prikazuje direktno odabrane stavke. Brojevi u stablu predstavljaju direktne dodele.
- Za premeštanje stavke označi je u ciljnoj kolekciji i ukloni kvačicu u izvornoj. Ostavi obe kvačice ako stavka treba da bude na oba mesta. Za premeštanje cele grane prevuci njen red u stablu. Na dodirnom ekranu povuci za tačkice na desnoj ivici reda. Narandžasti okvir smešta granu unutar odabrane kolekcije, a linija iznad ili ispod smešta je na isti nivo kao ciljni red. Esc prekida prevlačenje. Alternativno koristi olovku i **Parent collection**. Opcija **Top level** vraća granu na prvi nivo. Strelice pomeraju kolekciju među drugim kolekcijama istog roditelja.
- Na štandu nadređena kolekcija prikazuje i sadržaj svih vidljivih potkolekcija, bez duplikata. Skrivanje roditelja privremeno skriva granu. Pre brisanja roditelja premesti potkolekcije.
- **Products** i **Media** imaju filter po kolekcijama. **In collections** prikazuje materijale iz vidljivih kolekcija. **All media** uključuje i vidljive fajlove bez kolekcije. Materijali koji pripadaju isključivo skrivenim kolekcijama izostaju i iz povezanih materijala, igara i izbora videa iz biblioteke.
- **Video tips** je uz upload u Media library, uz povezivanje CSV fajlova i uz poseban video za Attract loop. Podržani su MP4 i WebM do 100 MB. Za horizontalni ekran preporučujemo 1920 × 1080, a za uspravni 1080 × 1920. Video se čuva bez konverzije. Za 4K proveri reprodukciju na uređaju koji nosiš na sajam.
- U tabu **Media** levo biraš kolekciju, a desno tip fajla (**IMG**, **VID** ili **PDF**). Levo **ALL** prikazuje sve kolekcije uz izabrani tip fajla. Desno **ALL** vraća sve tipove u izabranoj kolekciji. Ako ima mnogo kolekcija, prevuci njihovu listu levo ili desno. Uvećane slike i video prate isti izbor pri listanju. Prikaz proizvoda zadržava sve svoje povezane materijale.
- U korpi se prvo vide odabrane stavke. **×** uklanja jednu stavku, a **Clear basket** traži potvrdu i prazni izbor za tekuću posetu. **Send** skuplja listu i otvara polja za kontakt. Pre potvrde možeš promeniti izbor preko **Edit basket** i zadržati uneti mejl. **Send** sam po sebi ne šalje podatke.
- **Analytics** prikazuje posetu kad se ona završi i kiosk dobije potvrdu servera. Ako nema mreže, poseta čeka u lokalnom redu. Izveštaj odvojeno prikazuje otvaranja proizvoda, preglede medija i zahteve. Materijal dodat iz kolekcije ili sa stranice proizvoda zadržava taj izvor čak i ako posetilac kasnije promeni tab. Podaci o igrama prikazuju broj započetih i završenih partija.

## Moduli

U meniju **Show setup** uređuješ sadržaj i izgled štanda. Klik na naslov **Modules** otvara pregled sa stanjem svakog modula. Izaberi naziv u meniju ili red u pregledu, podesi prekidač i sačuvaj izmene. Isključivanje zadržava sačuvana podešavanja. Dok je uključen **Survey only**, ostali aktivni moduli prikazuju se kao **Paused**.

| Modul | Podešavanja |
| --- | --- |
| Survey | Pitanja, položaj ankete i rezultati |
| Games | Zajednički prekidač za sve igre, izbor igara, fotografija i veličine špila |
| Visitor check-in | Posebna podešavanja za ulaz i Send, opciono ime, saglasnost, povezivanje pregleda i unos telefonom |
| Badge scanner | Čuvanje ID-a ili povezivanje sa registracijom sajma. Može da radi samostalno ili zajedno sa prijavom mejlom. |
| Basket & Email | Korpa, način isporuke, obaveštenja osoblju i ograničenja linkova |
| Digital Business Card | Vizitkarta izlagača sa QR kodom i opcionim unosom mejla |

**Digital Business Card** se uključuje po sajmu. Unesi kontakt izlagača i sačuvaj izmene. Ime kompanije i logo dolaze iz podešavanja štanda. Posetilac bira **Save contact** i skenira QR kod da bi sačuvao vizitkartu. Kod sadrži podatke izlagača i radi bez mreže. U njemu nema podataka posetioca. Ako je unos mejla obavezan, posetilac koji ga je već ostavio tokom posete ne mora ponovo da ga unese. Novi unos uz pristanak beleži se u **Leads**. Modul je u početku isključen.

**Listanje** slika, videa i proizvoda radi pomoću strelica i vodoravnim prevlačenjem. Izabrana kolekcija i korpa ostaju sačuvane. U detalju proizvoda listaju se samo povezane slike i video. PDF zadržava svoje kontrole za stranice.

U grupi **Engagement** su **Leads**, **Analytics** i **Sync status**. U **Analytics → Tracking settings** možeš isključiti prikupljanje novih podataka o pregledima uz očuvanje postojećih izveštaja. Prikupljanje anketa i zahteva iz korpe ima nezavisne prekidače.

## Unos na dodir i preko telefona

U **Modules → Visitor check-in** nezavisno izaberi **At the start of a visit** i **When visitors tap Send**. Drugi prekidač upravlja istom korpom kao **Basket & Email**. Novi sajam podrazumevano traži samo mejl na **Send**. Postojeći sajmovi zadržavaju svoja podešavanja. Ako su oba prekidača isključena, skener bedževa i digitalna vizitkarta i dalje imaju svoja pravila.

Za svaki korak biraš da li se prikazuje polje za ime, da li je potrebna potvrda **I agree** i da li posetilac može da poveže preglede sa kontaktom. Kada je potvrda isključena, posetilac vidi kratko obaveštenje o upotrebi mejla. Ranije unet mejl i datu potvrdu u istoj poseti ne tražimo ponovo. Bez izričitog izbora pregledi ostaju odvojeni od kontakta. Izbor iz korpe ostaje uz zahtev za slanje. U CSV-u **Contact consent** beleži da li je posetilac označio polje, a **Consent checkbox confirmed at** na kom koraku je to uradio. Sam zahtev za materijale nije prijava za marketing.

Posle prijave u gornjoj traci pored dugmeta **Exit** i u korpi vidi se samo skraćena adresa, na primer `jo•••@•••.com`. Ako je prijava preko telefona, server vraća kiosku samo ovakvu oznaku i potvrdu prijave. Za novi početak u korpi izaberi **Not you? Start over**. Posle **Exit**, uspešnog čuvanja zahteva ili isteka vremena neaktivnosti kiosk uklanja oznaku i prazni korpu. Završna anketa je odvojena od kontakta. Sledeća poseta ima nov ID čak i ako se koristi isti mejl.

Dodirni polje za mejl, ime ili tekstualni odgovor u anketi. Tastatura se otvara ispod polja. **Next** prelazi na sledeće polje, a **Done** zatvara tastaturu i vraća obrazac bez slanja. Dugme **#+=** sadrži dodatne znakove i slova č, ć, š, đ i ž. Za mejl postoje prečice za domene. Tastatura radi i bez mreže. Polje za skener ostaje spremno za fizički čitač. Posle Enter prikazuje da li pročitani kod odgovara očekivanom formatu. Potvrdu organizatora proveri u **Leads**.

U **Modules → Visitor check-in** opcija **Offer phone entry by QR code** važi za prijavu i za korpu gosta koji još nije ostavio kontakt. Na povezanom ekranu posetilac bira **Use my phone**, skenira QR svojim telefonom, prepisuje četiri cifre koje se pojave na kiosku, unosi podatke i potvrđuje saglasnost ako je ta opcija uključena. Na kiosku nastavlja tamo gde je stao. Mejl sa telefona ostaje na serveru i može se koristiti za zahtev iz korpe bez ponovnog unošenja.

Za stvarni telefon postavi `B2L_PUBLIC_URL` na javnu HTTPS adresu korena aplikacije, dostupnu i preko mobilne mreže. Proveri da su na toj adresi dostupni `/phone/` i `/app/ajax.php`, da dele istu bazu sa kiosk serverom i da je editor zaštićen. Na instalaciji sa odvojenim domenima podesi istu osnovnu adresu u svim PHP procesima. Sinhronizuj ekrane posle promene. Lokalni `127.0.0.1`, **Preview** i rad bez mreže koriste tastaturu. Telefonu ne treba instalacija aplikacije.

Server generiše QR sa vremenom izdavanja i 32 nasumična bajta. QR važi najviše 90 sekundi i koristi se jednom. Prvo otvaranje menja ga za privremenu vezu sa telefonom. Za unos na telefonu posetilac ima do 120 sekundi dok je ekran aktivan. Posle pet pogrešnih pokušaja povezivanje se prekida. **New QR code** odmah zamenjuje prethodni kod i uparivanje, a neiskorišćeni kod se po isteku automatski obnavlja dok je forma otvorena. **Enter here** vraća tastaturu. Posle prekida mreže server odbija unos bez javljanja kioska duže od 12 sekundi. Važi i podešeno vreme neaktivnosti štanda. Nema dodatnog odbrojavanja za posetioca.

Pre sajma probaj stvarnim telefonom prijavu, promenu QR koda i slanje zahteva iz korpe. Proveri da se stari kod odbija i da se svaki potvrđeni unos vidi jednom u **Leads**. QR za unos služi samo za tu posetu. Privatni link za preuzimanje materijala ima sopstveni rok važenja.

## Povezivanje skenera sa organizatorom

U **Modules → Badge scanner** izaberi profil za taj sajam. Klik na naziv otvara podešavanja. Ako je skener već uključen, profil menjaš u **Badge provider**. Podesi uređaj da radi kao tastatura i dodaje Enter na kraju skena. Za QR koristi čitač koji podržava 2D kodove. Opcioni **Badge prefix** služi za proveru početka koda.

| Profil | Šta je potrebno |
| --- | --- |
| Badge ID only | Bez licence. Čuva tekst skena uz posetu. Koristi kada bedž sadrži samo ID. |
| [Maritz SWAP · MGE360](https://md.swap.mge360.com/content/exhibitor/DevelopersKit.pdf) | API key i Activation code za događaj. Za svaki odobreni ekran unesi zaseban Staff badge ID izlagača. Profil očekuje HTTPS QR i LeadInfo v1. |
| [MCI Plus Lead](https://pluslead.mcievents.com/sdk) | SDK license code. Za demo odgovor sajma upiši `0` u **Test scan** sa dodeljenom licencom. |
| ATS · AAP 2026 | Lozinka organizatora za šifrovani QR sa 19 polja u ovom formatu. Server sam dekodira podatke. |
| XPress LeadPro · v2 | Authorization key, Exhibitor ID i Event code. Ovaj stariji profil koristi broj i prezime iz prvog i četvrtog polja odvojenih znakom `$`. |
| [CompuSystems · LeadAPI](https://www.compusystems.com/images/eblast/LeadAPI_User_Guide.pdf) | Event ID i Access token. Skeniraj ceo štampani ili digitalni QR sa poljima odvojenim uspravnom crtom. |
| Cadmium Eventscribe | Ključ štanda. QR URL ili testni GUID. |
| Cvent BadgeKit NA | Event ID, Exhibitor ID, API key i secret severnoameričkog naloga. Skeniraj referencu posetioca. |
| Eveos EasyContact | Ključ izlagača za backend.eveos.com. Test koristi EVEOS-TEST-OK. |
| SPARGO, Streampoint, eShow | Šabloni zahtevaju proveru i podešavanje dobavljača pre aktivacije. |

[Tehnička dokumentacija i status provere za svaki profil](code/devp/todo/SAJMOVI-I-API.md)

1. Traži od organizatora verziju API-ja, probni bedž i rok važenja licence. Za Maritz prvo odobri ekrane u **Sync status** i osveži editor. Dok nema odobrenih ekrana prikazano je prvo polje. Posle dodavanja ekrana unesi i njegov ID. Sadržaj sajma je isti na svim ekranima.
2. U **Test scan** skeniraj probni bedž. **Check format** proverava oblik koda i prefiks na našem serveru. Ne proverava licencu i ne kontaktira provajdera. Za MCI se ovde proverava samo osnovni format teksta.
3. **Test provider → Confirm test** šalje stvarni zahtev koji može biti naplaćen ili evidentiran kao lead kod provajdera. Za Maritz sa više ekrana odaberi **Test as**. ATS koristi **Test decoding** na sopstvenom serveru. Testovi se ne upisuju u Booth2Lead izveštaje.
4. **Save changes** uključuje odabranu vezu za ceo sajam. Ekrani preuzimaju izmenu pri pokretanju ili između poseta. Možeš koristiti i **Sync with server**. Isključivanje modula čuva podešavanja. Prazna polja označena kao **Saved** zadržavaju postojeće vrednosti.

Posle saglasnosti posetioca PWA čuva sken do sinhronizacije. Kada dobije sken, server dopunjava kontakt. Za isti kod, sajam i verziju veze ponovo koristi rezultat. Svaka nova poseta zadržava svoj zapis. Ako je štand bio bez interneta, sinhronizuj ekrane pre isteka licence.

U **Leads → Details** vidiš status i dostupna polja. **Matched** označava uspeh. Kod **Check badge** prvo proveri poruku i portal provajdera. **Retry lookup → Confirm retry** može da napravi novi naplativi zahtev. **On hold** znači da se veza ili prefiks promenio dok je sken čekao i server ga nije prosledio novom provajderu. Mejl sa registracije ostaje odvojen od adrese koju posetilac unese za korpu. Sam sken ne šalje mejl.

### Podešavanje servera za licence

Za rad sa pravim licencama koristi zaštićen HTTPS server sa prijavom u editor, PHP OpenSSL i za udaljene pozive PHP cURL. Postavi `B2L_BADGE_KEY` kao tajnu serversku promenljivu sa 32 nasumična bajta zapisana u Base64. Ključ generiši jednom na serveru i sačuvaj rezervnu kopiju odvojeno od baze.

```powershell
php -r "echo base64_encode(random_bytes(32)), PHP_EOL;"
```

Ako su editor i PWA na dva domena, oba PHP procesa moraju koristiti isti ključ i istu bazu. Na lokalnoj probi bez ove promenljive aplikacija pravi `%LOCALAPPDATA%\Booth2Lead\config\badge.key` van javnog direktorijuma. Lokalni editor nema administratorsku prijavu. Koristi probne vrednosti. Ne deli fajl sa ključem, ne šalji ga ekranima i ne menjaj ga bez migracije šifrovanih podataka. API ključevi se čuvaju šifrovani na serveru. Uključivanje modula ne kupuje licencu.

## Anketa za posetioce

U **Survey → Questions** unesi naslov, uključi **Enable survey** i izaberi kako se anketa prikazuje. **Preview** služi za probu pitanja i kada je anketa isključena. **Save survey** čuva podešavanja za sve ekrane istog sajma.

| Prikaz | Šta vidi posetilac |
| --- | --- |
| **Survey only** | Anketa odmah pri otvaranju. Posle slanja, isteka vremena ili dodira na **Start over** obrazac se vraća na početak. Sadržaj kataloga ostaje u editoru. |
| **With kiosk → At entry** | Posle dodira ulazne strane, pre eventualne prijave, sledi anketa. Posle popunjavanja ili **Skip survey** posetilac nastavlja na izabrani tab. |
| **With kiosk → Survey tab** | Anketa ima svoj tab. Posetilac može da se vrati na započeta pitanja tokom iste posete. |
| **With kiosk → End of visit** | Posle **End visit** ili potvrđenog zahteva iz korpe sledi anketa koju je moguće preskočiti. Istek vremena zbog neaktivnosti samo završava posetu. |

U **Answer on** izaberi **On kiosk**, **On phone** ili **Both**. Za **Both** se uz prvo pitanje nudi **Scan to answer**. Posetilac ima 90 sekundi da skenira QR i dodirne **Start survey**, pa 10 minuta za popunjavanje na telefonu. Bez mreže na kiosku ili javne HTTPS adrese aplikacija nudi lokalni unos. [Podešavanje i provera na telefonu](code/devp/todo/FORME-I-QR.md).

Ako nema drugih vidljivih sadržaja, uključena anketa se otvara samostalno. **Add question** dodaje pitanje. Izaberi ocenu 1–5, jedan odgovor, više odgovora ili tekst do 500 znakova. Za izbor unesi 2–12 opcija, svaku u poseban red. Dozvoljeno je do 20 pitanja. **Required** se odnosi na odgovor ako posetilac popunjava anketu.

Svaki sajam ima svoj privatni folder `shows/<uuid>/`. Slike, video, PDF i fontovi koje klijent otpremi su u `media/`. U `content/` su katalog, konfiguracija i pravila koja kiosk čita. Kiosk koristi `app/ajax.php` za upis u `live/` aktivnog sajma. Editor objavljuje sadržaj preko `api.php`. UUID iz adrese aplikacije je ujedno ime foldera na serveru. Osoblje za povezivanje unosi samo šest znakova. Promena PIN-a čuva postojeću adresu. Pitanja ankete su u `content/forms/`, a svako popunjavanje dobija svoj JSON fajl u `live/responses/`. Pri prenosu starije instalacije sačuvaj sve fajlove i [uvezi stare ankete](code/devp/README.md#prenos-postojećih-anketa).

**Survey → Results** prikazuje broj odgovora po pitanju, prosečnu ocenu, procente i komentare. Kod višestrukog izbora zbir procenata može preći 100%. **Export CSV** daje red po predatoj anketi za izabranu verziju, uz vreme, broj ekrana i kanal **Kiosk** ili **Phone**. Različite verzije pitanja se prikazuju odvojeno. Odgovori se čuvaju odvojeno od kontakata bez automatskog dodavanja imena ili mejla. Posetilac može sam uneti lične podatke u slobodan tekst. Po povratku veze kiosk šalje sačuvane ankete na server. Na telefonu ponovi slanje na istoj stranici ako veza pukne. Broj neposlatih anketa vidi se u **Sync status**.

## Uvoz iz CSV-a i povezivanje fajlova

U **Product pages** ili **Media library** otvori **Import CSV → Download template**. Možeš koristiti i UTF-8 izvoz iz postojeće baze. Poveži kolone i pregledaj redove pre potvrde. Podržani su zarez, tačka-zarez i tabulator. Primera radi, proizvod i njegove fajlove možeš povezati ovako.

```csv
Product name,Subtitle,Description,Specifications,Image,Related content,Product URL,SKU,Collection
Linea sofa,Two seats,Linen upholstery,Width 180 cm | Depth 90 cm,sofa.jpg,sofa.pdf | sofa.mp4,https://example.org/linea,SOFA-01,Seating
```

```csv
Filename,Media title,Description,Collection
sofa.jpg,Linea sofa,Front view,Seating
sofa.pdf,Specification sheet,,Seating
sofa.mp4,Studio film,,Films
```

U `Image` upiši ime naslovne fotografije, a u `Related content` imena fajlova odvojena znakom `|`. Znak `|` može razdvojiti i više kolekcija ili specifikacija. Koristi jedinstvena imena fajlova i SKU oznake. Ako fajl već postoji u biblioteci, editor ga povezuje po imenu bez obzira na velika i mala slova. Za nedostajuće fajlove sačuvaj uvoz i kasnije ih prevuci u **Match files**. CSV sadrži nazive, a sami fajlovi ostaju u biblioteci. Polje **Product URL** prihvata HTTPS adresu koju posetilac može otvoriti na svojoj stranici sa izabranim proizvodima.

## Korpa i kontakt sa posetiocem

1. Otvori **Modules → Basket & Email** i uključi **Enable basket**. U **Basket delivery** izaberi **Staff follow-up** za naknadno slanje iz **Leads** ili **Automatic email** za slanje čim zahtev stigne na server.
2. U **Staff notification email** možeš uneti adresu osoblja za oba načina rada. Osoblje dobija adresu posetioca, naziv sajma, broj uređaja i spisak stavki. **Reply** odgovara posetiocu. Ako je polje prazno, zahtevi i dalje ostaju u **Leads**.
3. Posetilac označava proizvode i materijale na karticama ili u detaljima, otvara korpu i potvrđuje zahtev sa mejlom i saglasnošću. Kada nema mreže, zahtev se šalje nakon povratka veze. **Preview** služi samo za probu.
4. U **Leads → Details** otvori odgovarajuću posetu. Proveri adresu, izbor i stanje slanja. Link možeš kopirati, opozvati ili izdati novi. Za proizvode se prikazuju slika, opis, specifikacije i opcioni link ka sajtu. Posetilac dobija samo posebno odabrane fajlove.

Link `/share/?id=…` sadrži nasumičan UUID. Domen servisa je vidljiv, a putanje originalnih fajlova i mejl posetioca ostaju na serveru. Svako ko dobije link može ga koristiti do opoziva ili isteka. Podrazumevani rok je 7 dana od stvaranja linka i 10 preuzimanja po fajlu. Podešavanja u **Basket & Email** važe za nove linkove. Rok može biti 1–90 dana, a limit 1–100 preuzimanja po fajlu. Pregled kartice proizvoda ne troši preuzimanje.

Za slanje podesi `B2L_PUBLIC_URL` na javnu HTTPS adresu korena aplikacije, recimo `https://materials.example.org`, i `B2L_MAIL_FROM` na adresu pošiljaoca. Podesi PHP `mail()` sa odgovarajućim transportom za poštu. Ako koristiš zasebne domene za editor i PWA, oba procesa moraju imati odgovarajuća podešavanja i deliti iste podatke. Stanje prihvaćene poruke znači da ju je preuzeo sistem za slanje. Lokalna instalacija bez podešavanja čuva zahteve u **Leads**. Link sa adresom 127.0.0.1 radi samo na tom računaru.

## Branding i igre

**Branding** nudi rasporede Studio, Spotlight, Gallery i Showcase. Showcase koristi velike fotografske kartice i pozadinu iz vidljivog sadržaja štanda. Svaku od četiri boje možeš promeniti preko birača ili HEX vrednosti. Dugmad automatski dobijaju svetli ili tamni natpis. Postavi logo u formatu PNG, JPG ili WebP do 5 MB. Bez logotipa se prikazuju inicijali firme. **Preview** prikazuje i nesačuvane izmene, a **Save changes** ih prosleđuje uređajima.

U **Branding → Background image** koristi **Upload** za zasebnu sliku u PNG, JPG ili WebP formatu ili **From Media** za jednu vidljivu fotografiju iz biblioteke. Klizač **Dim image** ide od 0 do 90%. Spotlight i Showcase koriste fotografiju kao pozadinu početne strane, Studio je prikazuje desno, a Gallery u gornjem baneru. Pregledaj rezultat u **Welcome**, pa klikni **Save changes**. Uklanjanje pozadine vraća podrazumevanu sliku i čuva original u biblioteci. Ako sakriješ ili obrišeš povezanu fotografiju, podrazumevani prikaz se vraća na svim ekranima. Slika je uključena u lokalnu kopiju za rad van mreže.

Naslovi, podnaslovi i osnovni tekst sa dugmadima imaju odvojene liste fontova. Inter je spakovan lokalno. Georgia, Trebuchet MS i Arial koriste fontove instalirane na uređaju i rezervne sistemske fontove. **Custom fonts → Add fonts** prihvata WOFF2, WOFF, TTF i OTF do 5 MB po fajlu. Dodaj fontove za koje imaš pravo korišćenja u aplikaciji. Izaberi ih u odeljku Typography, pa sačuvaj. Uređaji preuzimaju samo izabrane fontove.

U **Modules → Games** uključi **Enable games** i izaberi igre. Za svaku igru zasebno odaberi izvor fotografija.

- **Random from Media** pri novoj partiji bira među slikama dostupnim na štandu, uključujući naknadno dodate slike.
- **Choose images → Add images** otvara biblioteku. Pretraži po nazivu, izaberi kolekciju ili uključi **Selected only**. Izbor se pamti pri promeni strane. **Select page** označava fotografije na trenutnoj strani, do 24 odjednom. **Use selected** potvrđuje izbor za jednu igru. Klik na malu sličicu ispod igre uklanja tu fotografiju iz izbora i zadržava original u biblioteci. **Cancel** odbacuje izmene iz prozora.
- **Choose images → Upload for game** dodaje više slika odjednom i odmah ih bira za tu igru. Posle **Save games** vide se u biblioteci sa oznakom **Games only**. U drugoj igri ih možeš izabrati preko **Add images**. Kiosk preuzima samo slike koje su izabrane za uključene igre. Ne prikazuje ih u galeriji, povezanim materijalima, korpi ili nasumičnom izboru drugih igara.
- Postojećoj slici možeš u **Media library → Edit details → Image visibility** postaviti **Visible in gallery**, **Games only** ili **Hidden everywhere**.
- **Preview** proba trenutni izbor. **Save games** ga čuva za taj sajam. Skriveni materijali se izostavljaju. Puzzle zahteva jednu dostupnu sliku, a Match cards najmanje dve. Igra se pojavljuje kada ima dovoljno slika. Stariji zajednički izbor fotografija ostaje sačuvan zasebno za ove dve igre.

**Puzzle** nasumično bira jednu od dozvoljenih slika, meša 36 delova i menja oblik spojeva. Prevuci deo na odgovarajuće mesto u centralnom kvadratu 6 × 6 ili izaberi deo, pa njegovo mesto. Prazna polja imaju svetlocrveni obris i blago zatamnjenu sliku na 80% neprozirnosti. Uklopljen deo prikazuje original u punoj boji sa zelenim obrisom i kvačicom. **Hint** privremeno posvetli fotografiju. Po završetku svi obrisi i kvačice nestaju.

**Match cards** zahteva najmanje dve slike. Izaberi 16, 20, 24, 30 ili 36 karata, podrazumevano 24. Igra prvo bira originale, zatim crno-bele verzije u belom okviru i na kraju verzije podeljene po dijagonali. Gornja leva polovina takve karte je crno-bela, a donja desna ostaje u boji. Za 24 karte je dovoljno 12 originala, 6 slika u dve verzije ili 4 slike u tri verzije. Svaki par ima dve identične karte. Ako ni tri verzije ne popune špil, preostale parove čine veliki samostalni simboli. Verzije se prikazuju na uređaju i ne zahtevaju preuzimanje dodatnih slika.

**21** je partija protiv računara bez uloga. **Hit** dodaje kartu, **Stand** završava potez. As vredi 1 ili 11, slike 10, a delilac staje na 17. Cilj je biti bliže 21 od delioca bez prekoračenja. Izbor slika se koristi za pozadinu stola. Kada nema dostupne fotografije, sto je jednobojan. Obe igre sa kartama koriste logo klijenta ili njegove inicijale na poleđini.

### Bodovi i nagrade

Sve tri igre koriste isto zaglavlje. Između strelice i dugmeta **New game** stoje napredak, proteklo vreme i bodovi. Sat je uvek na sredini, kreće od **00:00** i staje na kraju partije. Vreme utiče na bodove samo u igri **Puzzle**. Na kraju se preko table prikazuju ishod i rezultat (npr. **12 moves · 100 pts**). Tabla ostaje vidljiva. I tokom partije i na kraju **New game** pokreće novu partiju iste igre, a dugme sa strelicom **←** vraća posetioca na izbor igara.

Svaka završena partija donosi do 100 poena. Prekinuta partija ne donosi poene. U meniju **Games** vidi se zbir završenih partija za svaku igru tokom posete. Kada je dostignut prag za nagradu, **Claim** se pojavljuje i na završnom ekranu. **End visit** i istek vremena poništavaju sve rezultate za sledećeg posetioca.

- **Puzzle** donosi 100 poena do 120 sekundi. Posle toga broj poena je 12.000 podeljeno trajanjem u sekundama, zaokruženo naniže, uz minimum od 10.
- **Match cards** donosi 100 puta broj parova podeljen brojem poteza, zaokruženo na najbliži ceo broj. Dve okrenute karte su jedan potez.
- **21** ima 3, 5, 10 ili 20 deljenja. Podrazumevano je 5. Tri pobede u pet deljenja donose 60 poena. Za ishod partije porede se pobede igrača i delioca. Ako ih imaju jednako, partija je nerešena. Samo osvojena deljenja donose poene.

U **Modules → Games** klikni **Add prize level**, unesi **Winning score** i **Prize name** i sačuvaj. Možeš dodati do 10 nivoa po igri sa različitim pragovima od 1 do 10.000. Bez nivoa se prikazuju samo poeni. **Preview** koristi probni kod.

**Claim** nudi najvišu dostignutu nagradu. Posetilac može da nastavi ka višem nivou ili da potvrdi jednu nagradu po igri tokom posete. Kad se pojavi kod, neka ga pokaže osoblju ili sačuva fotografiju pre završetka posete. Kiosk čuva zahtev lokalno i šalje ga po povratku veze. Osoblje u **Games → Prize claims** proverava kod i potvrđuje preuzimanje pomoću **Mark collected → Confirm pickup**. Uručiti nagradu tek posle uspešne potvrde. Kod se ne može potvrditi dvaput.

### Leaderboard

Uključi **Modules → Leaderboard**. Igrač posle pobede može da izabere **Add to leaderboard**. Opcija je dobrovoljna. Za javni prikaz se koriste izabrano ime ili nadimak, opcioni inicijal i rezultat.

[**Show + Board**](code/devp/SHOW-PLUS-BOARD.md) je jedna aplikacija sa dva prozora. Na računaru sa dva monitora pokreni Booth2Lead jednom, izaberi **Show + Board** i pritisni **Next**. Drugi prozor prikazuje lokalnu rang-listu istog kioska. Uparivanje i prvo preuzimanje traže vezu. Posle toga oba prozora rade bez mreže i dele jedan slot. [Postavljanje drugog monitora](windows/README.md#dva-monitora-na-jednom-računaru).

U [**TV view**](code/devp/SHOW-PLUS-BOARD.md#tv-view) izaberi **All games** za istovremeni prikaz do tri mesta po igri, ime jedne igre za stalnu listu do osam igrača ili **Rotate every 12s** za smenjivanje lista. Izbor se čuva za taj sajam na uređaju. Prikazuje se samo kad ima više igara.

Za više računara koristi **Show** za posetioce i **Leaderboard** za zajedničke rezultate. **Leaderboard** prikazuje samo rezultate i preskače Attract loop. U režimu **Show** lista se otvara iz Games ili kao uvodni ekran posle neaktivnosti. Na uvodnoj rang-listi dodir bilo gde otvara ekran izabran kroz **Attract loop → When tapped**. Za zajedničku listu uživo treba veza sa serverom. [Detalji rada i provera](code/devp/ROADMAP.md#leaderboard).

Pri prenosu sačuvaj i privatni direktorijum `shows/` sa medijima i JSON fajlovima uz bazu. [Arhitektura aplikacije](code/devp/app_architecture.txt) opisuje razdvajanje modula i podataka.

## Attract loop i čitači

U **Attract loop** uključi ili isključi **Show “Touch to continue”**. Polje **Show after** meri sekunde od poslednjeg dodira. Na primer, uz **Show after** 60 i **Inactivity timeout** 120, posle jednog minuta se u gornjem levom uglu pojavljuje odbrojavanje još 60 sekundi. Dodir produžava posetu za ceo interval. Pritisak na sam popup zadržava otvorenu sliku, položaj u PDF-u i sadržaj korpe. Bez dodira, po isteku ukupno 120 sekundi poseta se završava. Upozorenje je podrazumevano uključeno posle 60 sekundi, a za intervale do 60 sekundi pojavljuje se na polovini vremena. Ako je isključeno, isti rok za kraj posete ostaje na snazi.

**Attract loop** vraća ekran na početnu stranu ili na video koji se ponavlja. Zvuk je podrazumevano isključen. Za reprodukciju sa zvukom uključi **Looping video → Play sound on the attract loop** i sačuvaj podešavanja. Mali prikaz u editoru je uvek utišan. Ako Chrome odbije zvuk, aplikacija ponovo pokreće snimak bez zvuka. Podrazumevano vreme je 120 sekundi. Dostupno je dugme za 90 sekundi i ručni unos od 5 do 86.400 sekundi. Video može doći iz biblioteke ili iz posebnog MP4 ili WebM fajla. Dodir otvara početnu stranu ili direktno započinje posetu. Ako video nije dostupan, prikazuje se početna strana. Dok posetilac gleda snimak u plejeru, tajmer neće prekinuti reprodukciju. Po završetku posete korpa i podaci sa ekrana se čiste, a zapisi čekaju sinhronizaciju.

Video koristi sopstvenu traku, dodir za pauzu, premotavanje i uvećanje u aplikaciji. Zatvara se kada se završi. Lokalni PDF.js prikazuje dokument na platnu bez ugrađenih linkova i menija pregledača. Za listanje koristi strelice ili prevuci stranicu vodoravno na uvećanju 1×. Dugme za zum ciklično menja uvećanje do 2×. Čitač čuva do šest nacrtanih strana u memoriji i približno 240 kompresovanih strana u Cache Storage po poreklu sajta, ako uređaj ima prostora. Posle prve strane priprema susedne. Brzina prvog otvaranja novog dokumenta zavisi od složenosti i uređaja.

## Povezivanje i sinhronizacija ekrana

Na svaki računar sa Google Chromeom instaliraj isti Windows paket za svoj server. Na drugim računarima koristi zajednički HTTPS server. Adresa `127.0.0.1` važi samo na računaru sa lokalnim serverom. Pokreni aplikaciju sa desktopa i unesi šest znakova iz **Show code** u editoru. Čuvaj kod među osobljem. Ako je ranije javno deljen, promeni ga pre sledećeg povezivanja.

U editoru **Devices** prikazuje broj zauzetih mesta i ukupan broj ekrana. Novi sajam podrazumevano ima jedno mesto. Klik otvara **Sync status**. Uređaj bez mreže zadržava svoje mesto. **Disconnect** ga oslobađa i za ponovno povezivanje traži važeći kod. **Block** oslobađa mesto i blokira konkretni profil čak i sa kodom. Obe promene deluju na uređaju kad se javi serveru. Prvo pošalji podatke koji čekaju. Ako se uređaj izgubi, promeni i kod preko **New code**. Promena koda ostavlja pristup već povezanih ekrana i njihov sadržaj nepromenjenim.

Pri prvom povezivanju kontroler pronalazi stalni URL sajma `/app/<UUID>/` i proverava slobodno mesto pri registraciji. Svi ekrani istog sajma dobijaju isti URL i katalog. Svaki profil po sajmu dobija poseban identitet, privatni ključ za pristup i uzastopni broj. Oznaka **#1 · v10** dole desno znači uređaj 1 sa verzijom sajma 10. Verzija aplikacije prikazuje se na ekranu za izbor sajma. Brisanje podataka pregledača ili prelazak na drugi profil zahteva novo povezivanje.

U meniju `/app/` izaberi sajam i pritisni **Next**, ili **Enter new code** za drugi sajam. Pritisni **×** uz sajam za uklanjanje lokalne kopije i oslobađanje mesta. **Update on startup** proverava prvo aplikaciju pa sve povezane sajmove. Podrazumevano je uključeno na računaru, isključeno na Androidu i iOS-u. Kada je ova opcija isključena i uređaj je na mreži, pritisni **Update** za jednokratnu proveru aplikacije i svih sajmova. Izabrani sajam ostaje označen i čeka **Next**. Izbor se pamti za ovaj profil, kao i **Start last show in 10s**. Dodir u meniju prekida odbrojavanje. Bez mreže radi poslednji potpuno preuzeti katalog izabranog sajma. Posle posete ostaješ na istom sajmu. Pre polaska proveri pokretanje bez mreže.

Pri prvom povezivanju svakog sajma sačekaj **Ready offline**. U istom profilu možeš kasnije da ugasiš računar i ponovo ga pokreneš bez interneta. Kiosk čuva prijave, zahteve iz korpe, analitiku, odgovore na ankete i zahteve za nagrade u lokalnoj bazi. Kada se veza vrati, otvorena aplikacija ih šalje automatski, čak i iz menija za izbor sajma sa isključenim **Update on startup**. Ako je aplikacija ugašena, pokreni je ponovo kada imaš vezu. Pre brisanja profila ili odjavljivanja uređaja sačekaj zelenu oznaku **Data synced** za taj sajam na uređaju.

Na ekranu **Choose a show** svaki sajam ima svoju oznaku. **Pending** pokazuje ukupan broj zapisa koji čekaju slanje. **Sending** označava slanje u toku. **Data synced** znači da je server potvrdio sve poslate zapise i da je uređaj prijavio da nema novih za slanje. U meniju osoblja **Last server confirmation** pokazuje vreme te provere. Ako piše **Offline**, vreme se odnosi na raniju proveru. Stanje sadržaja i isporuka mejla proveravaju se zasebno.

Unos preko telefona zahteva vezu sa serverom. Pri prekidu mreže posetilac nastavlja unos na ekranu kioska. Korpa ostaje sačuvana. Digitalna vizitkarta izlagača radi bez interneta. Slanje mejla i provera bedža preko servisa organizatora čekaju vezu sa serverom.

Sačuvaj **Show code** za osoblje. U editoru se kopira ispod naziva sajma. Isti kod povezuje ekran, otvara meni osoblja i potvrđuje uklanjanje preko **×**. Za **Next** na već povezanom ekranu nije potreban. Posle **New code** prosledi novi kod osoblju. Povezani ekrani preuzimaju promenu pri sinhronizaciji čak i kad je verzija kataloga ista. Van mreže važi poslednji sinhronizovani kod. Starije instalacije prvo pokreni jednom uz internet. Posle pet pogrešnih pokušaja provera se pauzira minut za taj sajam na tom uređaju. Ovo je zaštita komandi u aplikaciji. Podešavanje Windows kiosk režima ostaje zasebno.

Na lokalnom razvojnom serveru **F5** sinhronizuje sajam uz očuvanje trenutne posete. **Alt + F5** osvežava i aplikaciju. Tokom posete svaki tab pamti svoju stranicu, kolekciju, format i položaj na listi. Iz Media možeš da se vratiš direktno na poslednji otvoreni proizvod. Ponovni dodir na Products vraća listu. Pri punom osvežavanju navigator pamti aktivnu stranicu i otvoreni medij. Na primer, adresa za slike je `?page=media&type=image`. Posle punog osvežavanja kreće nova anonimna probna poseta. Korpa je prazna, a igra ili anketa se otvara od početka. Ako je proizvod uklonjen, vraćaš se na listu dostupnih proizvoda. Novo pokretanje prolazi kroz izbor sajma.

Na početnoj strani ili videu pritisni **F4** i unesi **Show code** za povratak na izbor sajmova. Prečica je isključena tokom posete. Za meni osoblja zadrži prst četiri sekunde u gornjem levom uglu ili pritisni Ctrl+Alt+S i unesi isti kod. **Sync with server** proverava katalog i slanje podataka. **Refresh app** osvežava i aplikaciju, pa ponovo otvara trenutni sajam. **Change show** vraća izbor sajma. Pre isključenja veze sačekaj potvrdu da je katalog spreman za rad van mreže. Dok ima neposlatih podataka, sačuvaj podatke pregledača. Za sinhronizaciju može poslužiti i mobilni hotspot.

U editoru **Devices → Sync status** pokazuje poslednje javljanje, verziju sadržaja i stanje slanja podataka za svaki uređaj. Prikaz se osvežava svakih 10 sekundi. Kada je poslednje javljanje starije od 65 sekundi, prethodna potvrda više nije zelena. Uređaj je u međuvremenu mogao da sačuva podatke bez mreže. Otvorena aplikacija se redovno javlja, približno svakih 20 sekundi. Novi sadržaj primenjuje između poseta. Kontakt i analitika idu sa uređaja na server. **Block** zaustavlja pristup serveru. Uređaj bez mreže saznaje za blokadu pri sledećem povezivanju. Blokada ne briše lokalnu kopiju.

## Kako radi

- `code/app.js` prikazuje editor i izveštaje. `code/app/` je zasebna aplikacija za posetioce. `code/visitor.js` i `code/pages/` dele prikaz između PWA i pregleda u editoru.
- [Navigator](code/navigation.js) registruje stranice iz `code/pages/` i upravlja redosledom prikaza, čišćenjem i GET parametrima za testiranje. [Uputstvo za nove module](code/devp/README.md#navigator) prikazuje `onShow`, `onHide` i reset posete. `player.js` i `pdf-reader.js` upravljaju plejerima.
- `code/app/sync.js` čuva podatke po sajmu u IndexedDB. `code/app/sw.js` deli programske fajlove, a medije čuva u zasebnom kešu po sajmu. Svaki zapis čeka slanje sa identitetom uređaja za svoj sajam. Za potpuno odvojene podatke dva Chrome profila koristi opcioni drugi prečac u [Windows paketu](windows/README.md).
- Upareni ekrani sa važećom dozvolom koriste privatne JSON fajlove za katalog, provere statusa, anonimne posete, ankete i rang-listu. Prijava, uparivanje, kontakti i nagrade i dalje koriste MariaDB. [Detalji i provere](code/devp/app_architecture.txt). Od verzije v63 svaka završena anonimna poseta dobija jedan JSON red u `shows/<uuid>/live/analytics.log`. Server potvrđuje ponovljeno slanje istog UUID-a bez dupliranja. Pregledač uklanja zapis iz reda tek posle potvrde. Izveštaji uključuju i ranije sačuvane posete.
- Svaka poseta dobija svoj UUID. Kontakti se na jednom sajmu grupišu po adresi bez okolnih razmaka i bez razlikovanja velikih i malih slova ili po bedžu kad nema mejla. Korpe ostaju odvojene po poseti. Statistika pregleda sadrži podatke o ekranu i vremenu posete, bez direktnih kontaktnih podataka. Pregledi se u **Leads** povezuju sa kontaktom samo uz poseban pristanak.
- Podaci sajmova i otpremljeni fajlovi su u `shows/`, van javnog foldera. Sačuvaj ceo taj folder za rezervnu kopiju. Uklanjanje stavke iz biblioteke je uklanja iz kataloga, ali originalni fajl može ostati na disku.

## Postavljanje na sopstveni server

Server koristi MariaDB sa InnoDB tabelama i PHP 8.2 sa PDO MySQL, Fileinfo i GD za CAPTCHA slike. PWA zadržava lokalni IndexedDB i red za sinhronizaciju. Za ručno pokretanje iz korena projekta na Windowsu koristi sledeće komande.

```powershell
powershell.exe -NoProfile -File .\code\devp\local-db.ps1 main
php -d upload_max_filesize=100M -d post_max_size=104M -S 127.0.0.1:8765 -t code code/devp/router.php
```

Za probni hosting koristi zaseban HTTPS domen. Kao koren sajta postavi samo `code/` i blokiraj pristup folderu `devp/`. PHP treba pravo upisa u susedni `shows/`. Za privatna podešavanja servera odredi `B2L_PRIVATE_DIR` van javnog foldera. Podatke za prijavu u MariaDB i postupak prenosa opisuje [uputstvo za razvoj](code/devp/README.md). Vlasnika postojećih sajmova podesi lokalno pre izlaganja sajta internetu. Registracija preko interneta je podrazumevano isključena. Za izložbene ekrane koristi poseban profil bez prijave u editor. Za umanjene slike proizvoda na stranici za preuzimanje uključi PHP GD.

**Granice prototipa.** Pre javne upotrebe treba dodati potvrdu adrese, obnovu lozinke, pozive članovima tima i primenu paketa. Ograniči zahteve, slanje pošte i veličinu fajlova na serveru. Dogovori rokove čuvanja kontakata, redovno pravi rezervne kopije i testiraj vraćanje podataka. Skener se ponaša kao tastatura i unosi ID bedža. Opcioni prefiks se podešava po sajmu.

Za namenski Windows računar sa ekranom na dodir pročitaj [Podešavanje Chrome kioska](windows/README.md). Ograničenja u JavaScript-u ne garantuju zaključavanje operativnog sistema.

Fotografije za primer su sa Unsplash-a. Izvori su u `code/assets/credits.txt`. Uključene su licence za Inter, Lucide i PDF.js 6.5.438 sa pratećim komponentama. Pretraživa biblioteka koristi lokalno pripremljene SVG ikone iz Lucide, Font Awesome Free i Google Material Icons. Licence su u `code/assets/lucide-license.txt`, `code/fontawesome-license.txt` i `code/material-license.txt`.

### Rezervne kopije skenova

Posle odobrenja posetioca kiosk trajno stavlja sken u lokalni red pre ulaza. Server čuva zaštićenu kopiju u `live/scans/<uuid-posete>.json` pre poziva dobavljaču. Ista poseta ne može zameniti original drugim skenom. Tek po potvrdi istog UUID-a kiosk u jednoj IndexedDB transakciji čuva šifrovanu kopiju i uklanja poruku iz reda. Osoblje može izvesti kopije preko statusa sinhronizacije uz kod sajma, a vlasnik preko Leads. Izvoz sadrži privatne podatke. Brisanje sajma na uređaju briše i njegov lokalni arhiv. Čuvati `B2L_BADGE_KEY` odvojeno od podataka i uključiti ga u postupak oporavka. Pre produkcije dogovoriti rok čuvanja i brisanja. Bez ključa server ne potvrđuje sken.

### Leads i saglasnost

Svaka poseta ima svoj red u CSV izvozu, uključujući ponovljeni dolazak sa istom adresom. Broj i redosled kolona su isti za prijavu samo emailom, unos preko telefona i registraciju sa bedža. Ručni unos ima prednost nad podacima iz registracije. Opciona dodatna polja za posetioce uključuju se u Visitor check-in.

Kolona **I agree** beleži potvrdu prikazanog teksta. **Yes** označava potvrdu, **No** obuhvata i obrasce bez kućice, a **Unknown** označava raniji zapis bez podatka o izvoru potvrde. **Mixed** u tabeli Leads označava različite odgovore pri ponovljenim posetama. Details prikazuje svaku posetu, a CSV ima zasebne kolone za tekst i vreme. **Linked analytics** ostaje nezavisna opcija.
