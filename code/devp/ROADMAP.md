# Booth2Lead — plan razvoja

## Sajt, prijava i paketi

**Planirano pre javnog lansiranja.** Klijent na sajtu bira paket i prijavljuje se u online editor. Osoblje na štandu instalira PWA i unosi Show code. Posetioci koriste ekran bez naloga.

1. **Sajt i prijava.** Početna strana predstavlja proizvod, prikazuje pakete i vodi na prijavu. Klijent može da obnovi lozinku i da pozove članove tima u svoj radni prostor.
2. **Odvojeni klijenti.** Svaki sajam ima vlasnika. Server na svakom zahtevu proverava članstvo i dozvole za sajam, fajlove, izvoz kontakata i upravljanje uređajima. Postojeći lokalni podaci prelaze u jedan početni radni prostor. Show code služi samo za povezivanje uređaja uz odobrenje.
3. **Paketi.** Svaki paket određuje dostupne module i limite. Kandidati za limite su broj aktivnih sajmova, broj povezanih ekrana i prostor za medije. U okviru paketa klijent bira šta uključuje za pojedini sajam. Server proverava ograničenja. Svi ekrani istog štanda i dalje koriste istu konfiguraciju.
4. **Promena paketa.** Prikaži uticaj promene pre potvrde. Sačuvaj već prikupljene kontakte i omogući slanje zapisa koji čekaju na uređajima. Prekid interneta ne sme prekinuti lokalnu posetu.

Pre objave proveriti dva nezavisna klijenta i dva uređaja jednog štanda. Prvi klijent ne sme da pristupi podacima drugog ni preko direktnih linkova iz editora. Na štandu katalog mora biti isti, a posete razdvojene. Nazivi paketa, cene, konkretni limiti i način naplate ostaju otvoreni.

### Predlog paketa za razmatranje

| Paket | Aktivni sajmovi | Ekrani po sajmu | Moduli |
| --- | --- | --- | --- |
| Starter | 1 | 1 | Products, Media, prikupljanje kontakata, analitika i osnovni brending |
| Professional | 5 | 5 | Starter, Games, Survey, prilagođeni brending i doplata za Badge API |
| Enterprise | Po dogovoru | Po dogovoru | Professional i ugovorene integracije |

Ovo su radni predlozi. Uporediti jednokratni Event Pass za jedan sajam i godišnju pretplatu za klijente koji izlažu više puta. Za svaki Badge API posebno proveriti licencu organizatora sajma.

- **Dashboard** prikazuje aktivne sajmove, povezane uređaje, kontakte i odvojeni status sadržaja i slanja podataka.
- **Super Admin** služi našem timu za upravljanje klijentima, paketima i licencama.
- **Redosled razvoja** ide od naloga i prostora kompanije preko dashboarda, paketa i administracije do javnog sajta sa cenama i registracijom.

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
