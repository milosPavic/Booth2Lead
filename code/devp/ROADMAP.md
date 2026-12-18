# Booth2Lead — plan razvoja

## Urađeno lokalno

- Odvojena javna prezentacija, paketi bez cena, kontakt forma i upiti vlasniku sajta. Prijava u editor je na `/studio.php`.
- Windows pokretač za Google Chrome, kiosk i opcioni prozor za prodaju. Prva priprema preuzima sve potrebne fajlove. Provera keša i automatski zvuk videa po sajmu.
- Zajednički host za više sajmova preko `B2L_VISITOR_ONLY=1`. Proverena sinhronizacija odvojenih lokalnih hostova.
- Pregledač posle odobrenja i preuzimanja prikazuje `/pwa/#UUID`. Oznaka se pamti i u kolačiću. Uređaj se vraća na aktivni sajam koristeći lokalni zapis u IndexedDB.

## Jedna PWA za desktop, tablet i telefon

Svi uređaji na istom štandu koriste isti katalog, podešavanja i kod sajma. Raspored se prilagođava ekranu, a analitika i kontakti ostaju razdvojeni po uređaju.

| Uređaj | Način korišćenja | Šta još proveriti |
| --- | --- | --- |
| Desktop | Windows pokretač u kiosk režimu ili prozoru za prodaju, na Mac-u PWA | Ekran na dodir, skener i ponovno pokretanje bez mreže |
| Tablet | PWA u pregledaču ili sa početnog ekrana | Portret, pejzaž i zaključavanje na jednu aplikaciju |
| Telefon | Ista PWA na manjem ekranu | Meni, katalog, korpa, forme i tastatura na uskom ekranu |

- [ ] Proveriti tok od otvaranja kataloga do slanja upita na sva tri tipa uređaja. Na telefonu proveriti i da tastatura ostavlja vidljivim aktivno polje i dugme za nastavak.
- [ ] Na macOS-u prvo testirati PWA iz [Safari Dock-a](https://support.apple.com/en-gb/104996) i [Chrome-a](https://support.google.com/chrome/answer/9658361?hl=en). Upariti iz otvorene web aplikacije i proveriti ponovno pokretanje bez mreže. Zaključavanje celog uređaja proveriti odvojeno.
- [ ] Ako bude potreban poseban Mac pokretač za distribuciju van App Store-a, proceniti trošak [Apple Developer ID potpisa i notarizacije](https://developer.apple.com/help/account/certificates/create-developer-id-certificates). Za Windows pokretač i installer tražiti ponudu za [Code Signing za Microsoft Authenticode](https://www.ssl.rs/en/certificates/digicert-code-signing/).

### Tablet kao kiosk

Osoblje otvara namensku HTTPS adresu `/pwa/`. Na početnom ekranu unosi šestocifreni heksadecimalni kod sajma, zatim odobrava uređaj u editoru i čeka kraj preuzimanja. Na istom profilu sledeći put se otvara poslednji aktivni sajam. Drugi uređaj treba svoje odobrenje čak i sa kopiranim linkom. Posle brisanja podataka sajta potrebno je ponovno povezivanje.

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

**Status · Planirano**

Na štandu sa četiri kioska posetioci mogu da igraju istu igru, a na posebnom televizoru da vide zajedničku rang-listu. Za oba prikaza koriste se ista PWA i isti **Show Code**.

### Podešavanje

- Izlagač uključuje modul **Leaderboard** za ceo sajam u online editoru. Kada je modul isključen, kiosk se pokreće kao i do sada.
- Pri prvom povezivanju uređaja sa sajmom osoblje bira **Interactive Kiosk** ili **Leaderboard**. Aplikacija pamti izbor lokalno za taj sajam. Osoblje ga može promeniti kroz **Staff Settings**.
- Svi kiosci zadržavaju zajednički katalog i igre. Izbor režima određuje samo ulogu ekrana.

### Prikazi

| Režim | Šta posetilac vidi |
| --- | --- |
| **Interactive Kiosk** | Posle igre vidi svoj rezultat i plasman za tu igru. Bez interneta vidi rang-listu tog kioska. |
| **Leaderboard** | Na posebnom ekranu vidi rezultate sa svih povezanih kioska po igrama, u bojama izlagača. Prikaz se automatski osvežava, radi uspravno i vodoravno i ne beleži posete ili kontakte. |

Na javnoj rang-listi prikazuju se inicijali ili nadimak i rezultat. Mejl, podaci sa bedža i sadržaj korpe ostaju van javnog prikaza.

### Veza i rad bez interneta

Za zajedničku rang-listu uživo svaki uređaj se povezuje direktno sa Booth2Lead serverom preko interneta. Mogu koristiti različite mreže, uključujući mobilni hotspot. Na štandu se ne instalira server i ne podešava posebna lokalna mreža.

Ako veza nestane, igre nastavljaju da rade. Kiosk čuva rezultate lokalno. Poseban ekran zadržava poslednju primljenu rang-listu sa vremenom ažuriranja. Po povratku veze kiosci šalju rezultate, a server prihvata svaki rezultat samo jednom.

### Provera pre objave

- [ ] Posle ponovnog pokretanja svaki uređaj pamti izabrani režim.
- [ ] Rezultati sa dva kioska na različitim mrežama stižu na isti ekran i prikazuju se odvojeno po igrama.
- [ ] Posle prekida i ponovnog slanja isti rezultat se na rang-listi vidi samo jednom.
- [ ] Ekran rang-liste ne prikazuje kontaktne podatke i ne povećava broj poseta u analitici.
