# Booth2Lead — plan razvoja

[Radna lista, prodaja i istraživanja](todo/README.md) · [Mobilni upitnici i jednokratni QR](todo/FORME-I-QR.md)

- [x] Clone show u radnom prostoru i podešavanjima. Nova verzija 1, poseban kod, sopstveni fajlovi i prazni rezultati.
- [x] Na ulazu Show koristi podešeni uvodni ekran, a Leaderboard prikazuje samo rezultate. U desktop aplikaciji postoji i Show + Board.
- [x] Popunjavanje ankete telefonom ili na kiosku. Jednokratna predaja, provera isteka na serveru, zajednički izvoz i lokalni unos bez interneta.

## Sledeće po redu

1. [x] Pojednostaviti folder sajma na `shows/<uuid>/{content,media,live}`. Proveriti stari raspored, nastavak prenosa i zaštitu pristupa.
2. [x] Sačuvati potvrđeni sken u IndexedDB pre slanja i odvojeno u `live/` na serveru pre poziva organizatoru. Obe kopije nose isti UUID. Ponovno slanje čuva original i ne troši novu pretragu. Omogućiti proveru i oporavak sačuvanih skenova uz kontrolu pristupa. Pre produkcije odrediti period čuvanja i automatizovati brisanje.
3. [x] Primeniti zajednički profil po uzoru na `mmUser` iz Kenvue. Objediniti ime, prezime, firmu, poziciju, kontakt, adresu, broj bedža i izvor podataka u Leads i CSV. Podatke držati odvojeno od anonimne analitike.
4. [x] [Mapirati američke sajmove](todo/SAJMOVI-I-API.md), dobavljače i podržane formate. Cilj je deset izbora sa jasnim uslovima aktivacije. Posle kupovine svaki plaćeni API proveriti na testnom bedžu uz dozvolu organizatora.
5. [x] Uvesti jedan cenovnik za sajt, editor i buduću naplatu. Definisati valutu, period, ekran po licenci, module i doplate. Cena potvrđene kupovine ostaje sačuvana. Uskladiti različite nazive paketa u prodajnom predlogu i na sajtu.
6. [ ] Dodate su stranice Privacy i Ordering & support. Pre objave dovršiti javne stranice i informacije o prodavcu, podršci, privatnosti i uslovima. Proveriti hosting sa PHP-om, MariaDB i trajnim privatnim diskom iza [Cloudflare proxy-ja](https://developers.cloudflare.com/learning-paths/prevent-ddos-attacks/baseline/proxy-dns-records/). [Workers koristi privremeni prostor za upis](https://developers.cloudflare.com/workers/runtime-apis/nodejs/fs/). Isprobati sinhronizaciju, download i povratak iz rezervne kopije pre javnog puštanja.
7. [x] Dodati Spin Wheel kao opcioni modul uz zajednički ekran rezultata. Zatim proveriti interesovanje za kviz o proizvodima, foto-štand i potragu za QR kodovima po uzoru na [Captello](https://www.captello.com/activations-engagement). Proveriti uslove za nagrade pre uključivanja naplate.

8. [x] Mapa po uzoru na Veolia. Klijent bira sliku mape i postavlja tačke na dodir. Tačka otvara proizvod ili opis grada sa medijima. Kolekcija može biti dostupna samo preko mape, bez prikaza u opštim filterima. Sačuvati rad bez mreže i položaj tačaka u portretu i pejzažu.
9. [x] Pregledani raniji projekti Blue Pony. Veolia (2022) ima 22 primera po gradovima, sa opisom, PDF-om i videom. Vanderlande (2025) ima 24 rešenja sa koordinatama, koristima, detaljima i videom. Modul Map već pokriva izbor proizvoda na slici. Sledeće proširenje može biti prelazak sa plana hale na uvećani plan sektora. Patterson (2021) vodi do tri studije slučaja. Za kiosk koristiti lokalne stranice sa medijima bez ugrađivanja sajtova. U Ovid Quiz i John Middleton Quiz (2019) pronađeni su snimci demonstracija. Za kviz predvideti bodovanje na osnovu odgovora i isti završni ekran kao u Games.

### Mape i skeniranje bedževa

- [x] Dodati nivoe mape za državu, oblast i lokaciju. Povezati ih sa kolekcijama. Uvećati deo mape ili otvoriti posebnu sliku. Razdvojiti privremenu grupu obližnjih tačaka od oblasti koju zadaje urednik.
- [x] Uvesti `beforeScan` i `afterScan` za svaki profil, uz podrazumevane funkcije koje prosleđuju vrednost bez izmene. Čuvati original pre obrade. Razdvojiti lokalno čitanje sadržaja od plaćene pretrage. Pregledati Kenvue i starije aplikacije.
- [x] U [pregledu dobavljača](todo/SAJMOVI-I-API.md) za jedanaest profila označiti javni protokol, komercijalni paket i uslove za test. Evidentirati koji su stvarno implementirani i potvrđeni, uz tačan sajam i godinu.
- [ ] Za svaki pribavljen paket proveriti obradu probnog bedža, obavezna polja, jednokratnu naplatu, prekid mreže, ponovljeni sken i izvoz. Ne aktivirati novi izvor podataka bez provere ugovora za konkretan sajam.

### Kasnije · Create show with AI

Klijent odabere folder, doda kratak opis željenog sajma i dobije nacrt sa kolekcijama, proizvodima, dokumentima, mapom i izgledom. Pre obrade prikazati koji materijali se koriste i tražiti odobrenje za eksterni servis. Izostaviti privatne podatke, skenove, kontakte i ključeve. Označiti nepoznate podatke i povezati sadržaj sa izvornim fajlovima. Posle provere u Preview klijent odobrava objavu.

### Prodaja preko partnera u SAD

Za početak proceniti direktnu prodaju iz Srbije uz proviziju za preporuke. Ako kupac traži lokalnog dobavljača, razmotriti ugovorenog američkog preprodavca licenci. Razjasniti pravo distribucije, cenu, fakturisanje, odgovornost za povraćaje, poreske obaveze i podršku. Pristup podacima posetilaca ne dolazi automatski uz prodajni ugovor. Pre aktivacije proveriti [ograničenja Stripe-a za naplatu u ime drugih](https://stripe.com/legal/restricted-businesses), [podržane zemlje kod Paddle-a](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle) i [uslove za igre i nagrade](https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle/).

## Urađeno lokalno

- **Survey v78** ima On kiosk, On phone i Both. [Scan to answer](todo/FORME-I-QR.md) koristi 90 sekundi za preuzimanje i 10 minuta za popunjavanje. Na štandu proveriti kamerom na fizičkom telefonu posle podešavanja javne HTTPS adrese.

- Odvojena javna prezentacija, paketi bez cena, kontakt forma i upiti vlasniku sajta. Prijava u editor je na `/studio.php`.
- Windows pokretač za Google Chrome, kiosk i opcioni prozor za prodaju. Prva priprema preuzima sve potrebne fajlove. Provera keša i automatski zvuk videa po sajmu.
- Zajednički host za više sajmova preko `B2L_VISITOR_ONLY=1`. Proverena sinhronizacija odvojenih lokalnih hostova.
- Kratak kod sajma upućuje na stalan URL `/app/<UUID>/`. Povezivanje koristi slobodno mesto, podrazumevano jedno po sajmu. U editoru su **Devices**, **New code**, **Disconnect** i **Block**.
- Meni pri pokretanju nudi izbor sačuvanog sajma ili unos novog koda. Opciono odbrojavanje traje 10 sekundi. Svaki sajam ima svoj keš i ključeve. Windows installer opciono dodaje drugi Chrome profil.

## Jedna PWA za desktop, tablet i telefon

Svi uređaji na istom štandu koriste isti katalog, podešavanja i kod sajma. Raspored se prilagođava ekranu, a analitika i kontakti ostaju razdvojeni po uređaju.

| Uređaj | Način korišćenja | Šta još proveriti |
| --- | --- | --- |
| Desktop | Windows pokretač u kiosk režimu ili prozoru za prodaju, na Mac-u PWA | Ekran na dodir, skener i ponovno pokretanje bez mreže |
| Tablet | PWA u pregledaču ili sa početnog ekrana | Portret, pejzaž i zaključavanje na jednu aplikaciju |
| Telefon | Ista PWA na manjem ekranu | Meni, katalog, korpa, forme i tastatura na uskom ekranu |

- [x] U lokalnom Chrome-u na dimenzijama desktopa, tableta i telefona proveren je tok od kataloga do slanja upita. Tri nezavisna profila sa istim sadržajem sačuvala su po jedan upit bez interneta. Posle ponovnog povezivanja potvrđena su tri zasebna kontakta bez duplikata. Provera obuhvata rotaciju, aktivno polje, tastaturu i komande za nastavak i slanje.
- [ ] Ponoviti tu proveru na fizičkim uređajima sa sistemskim gestovima i tastaturom, uključujući iPad i Android.
- [ ] Na macOS-u prvo testirati PWA iz [Safari Dock-a](https://support.apple.com/en-gb/104996) i [Chrome-a](https://support.google.com/chrome/answer/9658361?hl=en). Upariti iz otvorene web aplikacije i proveriti ponovno pokretanje bez mreže. Zaključavanje celog uređaja proveriti odvojeno.
- [ ] Ako bude potreban poseban Mac pokretač za distribuciju van App Store-a, proceniti trošak [Apple Developer ID potpisa i notarizacije](https://developer.apple.com/help/account/certificates/create-developer-id-certificates). Za Windows pokretač i installer tražiti ponudu za [Code Signing za Microsoft Authenticode](https://www.ssl.rs/en/certificates/digicert-code-signing/).

### Tablet kao kiosk

Osoblje otvara namensku HTTPS adresu `/app/`, unosi šest znakova koda sajma i čeka prvo potpuno preuzimanje. Pri sledećem pokretanju bira sajam. Na novom uređaju kopirani URL traži povezivanje. Pre brisanja podataka sajta proveri slanje kontakata i oslobodi mesto u editoru.

- [ ] Na iPad-u prvo dodati [web aplikaciju na početni ekran](https://support.apple.com/guide/ipad/ipad8f1f7a29/ipados), zatim je otvoriti sa ikone, povezati i isprobati [Guided Access](https://support.apple.com/en-us/111795) sa šifrom za izlaz.
- [ ] Na Android tabletu proveriti [kačenje aplikacije uz PIN](https://support.google.com/android/answer/9455138). Za uređaje pod upravljanjem testirati [kiosk režim sa dozvoljenom adresom](https://developers.google.com/android/management/policies/dedicated-devices).
- [ ] Na obe platforme proveriti izlazak sistemskim gestovima, ponovno pokretanje bez mreže, medije, portret, pejzaž i slanje sačuvanih poseta po povratku mreže. Prikaz preko celog ekrana sam po sebi ne zaključava uređaj.

## Pre prve instalacije na štandu

- Dodati stvarnu HTTPS adresu u `code/devp/kiosk-host.txt`, postaviti oba hosta i izraditi potpisani installer za klijente. Proveriti Windows ograničenja, skener, zvuk i restart bez mreže na namenskom računaru.

## Nalozi i platforma

- MariaDB, zasebna testna baza i proveren prenos iz SQLite sa očuvanim kodovima i vezama uređaja.
- Prvi vlasnik, prijava, odjava, lokalna CAPTCHA pri registraciji i posle tri neuspele prijave i nova kompanija po registraciji. Provera pristupa sajmovima, fajlovima, kontaktima i uređajima po kompaniji.
- **Your shows** sa pretragom, pregledom, kopiranjem, brojem kontakata i poseta, poslednjim statusom sadržaja i slanja podataka sa ekrana.
- Tabele za pakete, module i pretplate sa radnim nazivima. Cene, naplata i ograničenja nisu aktivni.

## Predstavljanje firme — za kasnije

- [ ] Kada budemo spremni, dopuniti stranicu **About** kratkim opisom ko smo, gde radimo i čime se bavimo. Do tada zadržati fokus na proizvodu.

## Sajt, prijava i paketi

**Planirano pre javnog lansiranja.** Klijent na sajtu bira paket i prijavljuje se u online editor. Osoblje na štandu instalira Windows pokretač i unosi Show code. Posetioci koriste ekran bez naloga.

1. **Sajt i prijava.** Planirati pristupačnu alternativu slikovnom kodu za javni sajt. Početna strana predstavlja proizvod, prikazuje pakete i vodi na prijavu. Klijent može da obnovi lozinku i da pozove članove tima u svoj radni prostor.
2. **Timovi.** Dodati potvrdu adrese i dozvole članova po ulogama. Proveriti promenu i ukidanje pristupa članu tima u otvorenoj sesiji.
3. **Paketi.** Svaki paket određuje dostupne module i limite. Kandidati za limite su broj aktivnih sajmova, broj povezanih ekrana i prostor za medije. U okviru paketa klijent bira šta uključuje za pojedini sajam. Server proverava ograničenja. Svi ekrani istog štanda i dalje koriste istu konfiguraciju.
4. **Promena paketa.** Prikaži uticaj promene pre potvrde. Sačuvaj već prikupljene kontakte i omogući slanje zapisa koji čekaju na uređajima. Prekid interneta ne sme prekinuti lokalnu posetu.

Pre objave proveriti dva nezavisna klijenta i dva uređaja jednog štanda. Prvi klijent ne sme da pristupi podacima drugog ni preko direktnih linkova iz editora. Na štandu katalog mora biti isti, a posete razdvojene. Nazivi paketa, cene, konkretni limiti i način naplate ostaju otvoreni.

### Prodaja i naplata iz Srbije

[Predlog prodaje i naplate](PRODAJA-I-NAPLATA.md) obuhvata Event Pass i Event Pro po sajmu, godišnje pakete Annual i Agency, pripremu sadržaja, partnersku prodaju i računicu prihoda. Prvi kandidat za kartice je Paddle. Za direktne poslovne kupce predviđena je opcija devizne uplate.

Pre uključivanja naplate proveriti prihvat igre 21, uskladiti ponudu sa sajtom i bazom i testirati aktivaciju preko **Activate Show** uz rad bez mreže.

### Raniji predlog paketa za poređenje

| Paket | Aktivni sajmovi | Ekrani po sajmu | Moduli |
| --- | --- | --- | --- |
| Starter | 1 | 1 | Products, Media, prikupljanje kontakata, analitika i osnovni brending |
| Professional | 5 | 5 | Starter, Games, Survey, prilagođeni brending i doplata za Badge API |
| Enterprise | Po dogovoru | Po dogovoru | Professional i ugovorene integracije |

Ovo su radni predlozi. Uporediti jednokratni Event Pass za jedan sajam i godišnju pretplatu za klijente koji izlažu više puta. Za svaki Badge API posebno proveriti licencu organizatora sajma.

- **Super Admin** služi našem timu za upravljanje klijentima, paketima i licencama.
- **Redosled razvoja** ide od potvrde emaila, obnove lozinke i timova preko paketa i administracije do javnog sajta sa cenama i registracijom.

## Kolekcije

**Dostupno u lokalnoj verziji.** U editoru je levo stablo sa slikama i brojem direktno dodeljenih stavki. Desno su Media i Products sa pretragom i automatskim čuvanjem. CSV kolona `Collection` podržava putanje. Prevlačenje premešta celu granu na jedno novo mesto. Okvir označava novog roditelja, a linija označava redosled među kolekcijama na istom nivou. Nema dupliranja grane.

Do tri nivoa, na primer **Furniture → Seating → Armchairs**. Na štandu Products i Media ostaju odvojeni tabovi. Izbor nadređene kolekcije obuhvata i podređene. Na svakom nivou mogu se birati slika ili ikonica. Skrivanje cele grane zadržava pojedinačne postavke za kasnije uključivanje.

## Leaderboard

**Dostupno u aplikaciji v80.** Uključi **Modules → Leaderboard** za sajam sa bar jednom aktivnom igrom. Posle pobede igrač može da podeli ime ili nadimak, opcioni inicijal i bodove. Za svaku igru uzima se najbolja podeljena runda te posete. Na vrhu liste je osam rezultata.

- **Show** otvara interaktivni prikaz. Rang-lista je dostupna iz Games.
- **Show → Attract loop → Leaderboard** prikazuje rang-listu nakon završetka posete ili neaktivnosti. Dodir prati opciju **When tapped**.
- **Leaderboard** na početnom izboru otvara samo rezultate, bez dodatnog checkboxa, Attract loop-a i ulaza u posetu. Dodir po rezultatima ostavlja rang-listu na ekranu. U režimu rotacije može se dodirnuti i naziv igre. Aplikacija pamti ulogu po uređaju i sajmu. Povratak na izbor ide preko osoblja i koda sajma. Svaki upareni uređaj zauzima jedan slot.

- [**Show + Board**](SHOW-PLUS-BOARD.md) koristi jedan profil i jedan slot. Windows pokretač 1.1 raspoređuje Show i TV na izabrane ekrane. Zapamćeni raspored i lokalni rezultati rade i posle ponovnog pokretanja bez mreže. Provereno na dva monitora u režimu Extend. Na štandu proveriti prepoznavanje dodirnog ekrana, skener i čitljivost iz publike.

Svi ekrani dobijaju isti katalog. Zajednička rang-lista proverava server svakih pet sekundi. Bez mreže zadržava poslednje rezultate primljene tokom rada za aktivnu verziju sajma i prikazuje vreme provere. Kiosk prihvata rezultat bez interneta i šalje ga kada se veza vrati. Posle hladnog starta bez mreže ekran čeka vezu za prvo učitavanje.

Naredni koraci su opisani u [smernicama za JSON module](app_architecture.txt). Pre izlaska na sajam proveri dva stvarna uređaja na odvojenim mrežama i vidljivost TV ekrana sa udaljenosti.

### TV view · prikaz na zasebnom ekranu

- [x] **All games** podrazumevano prikazuje po jednu rang-listu za svaku aktivnu igru, bez listanja i promene igre. Na TV-u se vide tri najbolja rezultata po igri. Na niskim ekranima staju jedan ili dva.
- [x] **One game** u listi grupiše nazive igara. Izaberi ime da stalno vidiš do osam najboljih za tu igru. Rezultat iz druge igre ne menja prikaz.
- [x] **Rotate every 12s** uključuje rotaciju. Kada postoje rezultati, preskače prazne liste. U drugom prozoru novi rezultat odmah otvara odgovarajuću igru.

Prikaz se bira pri prvom pokretanju i u meniju sačuvanih sajmova za **Leaderboard** i **Show + Board**. Kada je jedna igra uključena, otvara se direktno. Izbor se pamti na uređaju za svaki sajam. Games i Attract loop ostaju isti. Ako igra nestane iz kataloga, prikazuju se preostale igre. Ako se sve isključe, namenski ekran tokom rada ostaje na obaveštenju bez otvaranja posete.

[Primeri prikaza i postupak za osoblje](SHOW-PLUS-BOARD.md#tv-view). Provereno u Chrome-u na probnom Milanu sa devet igara. Na štandu proveriti udaljenost čitanja i ponašanje na dva fizička monitora.

### Provera kapaciteta pre prodaje većeg broja licenci

Simulirati 1.000 i 1.500 istovremeno aktivnih ekrana na planiranom hostingu. Posebno izmeriti prvo preuzimanje medija, redovne provere, rezultate uživo, aktivne posete i slanje zaostalih podataka posle prekida veze. Razdvojiti mnogo sajmova od jednog sajma sa mnogo ekrana. Pratiti broj SQL konekcija, trajanje zahteva (p95/p99), zauzeće PHP procesa, prenos, čekanje na fajlove i greške. Uporediti broj potvrđenih i stvarno sačuvanih jedinstvenih zapisa.

## UUID sajma

- [x] V65 koristi isti stalni UUID u adresi kioska, putanji na serveru i lokalnim podacima aplikacije.
- [x] MySQL povezuje kratki PIN sa UUID-om. Promena PIN-a čuva adresu i podatke. Pristup zahteva i proveren ključ uređaja.
- [x] Prenos postojećih foldera i nadogradnja starog offline profila provereni su uz sačuvane medije i neposlatu posetu.
- [ ] Pre javne objave dodati nadzor i zaštitu od raspodeljenih pokušaja unosa kodova na hostingu.

## Prava upisa po sajmu

- [x] Svaki sajam ima `shows/<uuid>/` sa odvojenim folderima `content/`, `media/` i `live/`. Konfiguracija glavnog servera je van projekta.

- [x] V64 koristi `app/ajax.php` za kiosk i `api.php` za editor. Prethodne adrese kioska vode do istog kontrolera.
- [x] Potvrđen uređaj upisuje samo u `live/` svog sajma. Editor objavljuje `content/`, koristi servisne brave i opoziva dozvole uređaja.
- [x] Provereni su stari klijenti, promena koda, odjava, dva različita sajma i folder bez aktivne objave.
- [ ] Pri izboru hostinga proveriti odvojene sistemske dozvole PHP procesa za editor i kiosk.

## Analitika završenih poseta

- [x] Kiosk v63 čuva radnje u IndexedDB tokom posete. Završenu posetu šalje jednom, pod istim UUID-om i posle prekida mreže.
- [x] PHP dopisuje jedan JSON red u privatni `live/analytics.log` po sajmu. Ponovni prijem istog UUID-a sa istog uređaja vraća potvrdu bez dupliranja.
- [x] Provereno je konkurentno slanje sa tri PHP procesa, prekinut poslednji upis, povratak mreže, oporavak posete posle naglog zatvaranja i prikaz u editoru.
- [x] Editor prikazuje i stare posete. Starije aplikacije šalju međustanja po starom protokolu do prelaska na v63.
- [ ] Na hostingu izmeriti vreme provere UUID-a i učitavanja izveštaja na najvećem očekivanom sajmu. Uključiti grupno slanje offline poseta.
