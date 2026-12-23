# Lokalna proba

1. Na Windowsu pokreni `Start-Test.cmd` iz ovog foldera. Otvori [testni editor](http://127.0.0.1:8768/studio.php) ili [testnu PWA](http://127.0.0.1:8768/app/). Editor nosi oznaku **TEST**. Prilikom prve posete napravi vlasnika testnog prostora sa izmišljenim podacima. Lozinka radnog editora ostaje odvojena. Za kraj zatvori prozor probnog servera.
2. Za automatske provere iz korena projekta pokreni `python test/run.py`. Potrebni su Python 3, Node.js i PHP iz sistemske putanje. Provere koriste demo sajam Milan kao polaznu tačku i prave probne sajmove sa novim identifikatorima.
3. Proveri da se posle 60 sekundi mirovanja pojavi **Touch to continue**. Dodir treba da ga skloni. Posle ukupno 120 sekundi bez dodira korpa i kontakt moraju biti prazni. Za probu vizitkarte koristi link koji ispiše `test-card.py` i otvori **Preview**.

Za proveru kolekcija otvori link koji ispiše `test-collections.py`. Označi slike, promeni granu i osveži editor. Prevuci Seating u Lighting, pa na donju ivicu Furniture. Proveri da su sve potkolekcije prešle zajedno. Vrati Seating u Furniture. U **Preview** otvori Furniture, zatim Seating i Armchairs. Proveri da Media i Products zadrže izbor kada obe kartice imaju sadržaj te grane.

Oba servera koriste isti `code/`. Testni server koristi bazu `booth2lead_test`. Fajlovi, privatna konfiguracija i podaci za automatsku prijavu testova (`runner.json`) čuvaju se u `test/data/`. Svaki probni sajam ima `media/`, `content/` i `live/` u `test/data/shows/<uuid>/`, a PWA na drugom portu ima poseban keš i lokalni red za slanje. Pokretač testnog servera isključuje PHP mail i cURL i ne koristi adrese i ključeve radnog servera. Koristi izmišljene kontakte. Za automatizovane provere uvek pokreni priloženi testni server. Promena broja porta sama po sebi ne bira testnu bazu.

Za proveru dva hosta koristi testni server na 8768 i dodatni proces iz korena projekta u posebnom PowerShell prozoru. Otvori samo testni režim i koristi testne podatke.

```powershell
$env:B2L_TEST='1'
$env:B2L_VISITOR_ONLY='1'
php -d disable_functions=mail,curl_init -S 127.0.0.1:8772 -t code code/devp/router.php
```

Pokreni `python test/verify-visitor-host.py` iz korena projekta. Provera koristi dva sajma, po dva uređaja i ponovnu isporuku istih kontakata.

Pokreni `node test/test-display-url.cjs` za proveru URL-a i kolačića pri pokretanju bez mreže. Pokreni `python test/verify-desktop.py` sa instaliranim Playwright paketom i Chromeom za proveru dva profila, dva sajma, promene koda, ograničenja uređaja, prebacivanja bez mreže i naknadnog slanja kontakata. Test pokreće Chrome bez prozora. Napravljeni testni sajmovi ostaju u testnoj bazi. Za proveru fizičkog tableta koristi testni HTTPS host.

`python test/verify-analytics.py` upoređuje radnje na dva probna ekrana sa redom za slanje, odgovorom servera i tabelama Analytics i Leads. Proverava odvojenu analitiku i povezivanje uz saglasnost, ponovljeni mejl, slanje posle prekida veze, izvore stavki iz korpe, povratak na proizvod, F5, Alt + F5, neaktivnost, Preview i isključeno praćenje. Proverava da tokom posete nema upisa u `analytics.log`, da drugi prozor ne zatvara aktivnu posetu i da sledeće pokretanje oporavlja prekinutu posetu. Za osnovni scenario očekuje tri posete, četiri pregleda medija, dva prikaza istog proizvoda, jedan jedinstveni kontakt i jedan zahtev sa dve stavke.

`python test/verify-show-uuid.py` simulira instalaciju sa starim lokalnim ključevima. Proverava prenos bez mreže, sačuvane medije, PIN osoblja, slanje neposlate posete i promenu koda bez promene slota ili UUID-a.

`python test/test-show-writes.py` proverava dozvole PHP koda za upis u `content/` i `live/`. `test-accounts.py` proverava da li su pristup editora i pristup uređaja odvojeni i uz stare adrese.

`python test/test-show-layout.py` proverava prenos na `content/` i `live/`, istovremeni prvi pristup, oporavak nakon prekida i zaštitu postojećih fajlova.

`python test/verify-survey-phone.py` pokreće dva privremena PHP servera i Chrome sa odvojenim prozorima za kiosk, editor i telefon. Proverava jednokratni QR, paralelne zahteve, rokove, opoziv uređaja, prekid veze i izvoz. Test koristi lokalne adrese. Za [proveru kamerom telefona](../code/devp/todo/FORME-I-QR.md) potreban je javni HTTPS host.

`python test/test-show-json.py` proverava i da kiosk ne menja `content/` i da objava nove verzije čuva `live/`. Test pokreće tri privremena PHP procesa bez baze. Proverava objavu i preuzimanje kataloga, čitanje dela medija, dozvole, prenos u `content/` i `live/`, status, anonimne posete, konkurentno slanje anketa, ponavljanje zahteva, oporavak oštećenog indeksa, bodovanje sve tri igre i sadržaj javnog odgovora.

Za dodatnu lokalnu proveru postavi promenljivu okruženja `B2L_SIMULATE_DISPLAYS` na `1500` samo za taj test. Osam klijenata prvo šalje statuse za 1.500 različitih uređaja, zatim čita rang-listu za iste uređaje. Izlaz sadrži trajanje, broj zahteva po sekundi i p95 za svaku grupu. Kapacitet hostinga treba proveriti zasebno.

`python test/verify-two-screens.py` proverava dva prozora istog kioska, rad bez mreže, pamćenje rezultata posle ponovnog pokretanja, prikaz preko celog ekrana i naknadno slanje na server.

`python test/verify-board-layout.py` proverava jednu igru u šest veličina, poravnanje, izjednačene bodove, kontrast i povratak u Games. [UX pravila](../code/devp/UX.md) opisuju i proveru sa posetiocima.

`python test/verify-windows-screens.py` otvara vidljive Chrome prozore preko dva monitora. Pokreni na Windowsu u režimu Extend dok su slobodna oba ekrana. Test koristi izolovan privremeni profil, probni Milan i C# kod instalera. Proverava automatski raspored, zamenu ekrana, ponovno pokretanje bez mreže i vraćanje zatvorenog TV-a. Ne menja Windows raspored monitora.

`python test/verify-leaderboard.py` proverava podešavanja editora, Preview, zaseban ekran, dva igrača, poslednji prikaz bez mreže, sinhronizaciju, timeout, izlaz za osoblje i blokiranje uređaja na testnom serveru.

`python test/verify-module-registry.py` dodaje tekstualni i interaktivni tab samo u privremenu kopiju koda. Proverava podešavanja u editoru, validaciju na serveru, Preview, rad bez mreže na dva uređaja, reset posete, slanje brojača po povratku veze i isključivanje taba. Potrebna je ista testna baza kao za ostale testove kioska.

`python test/verify-navigation.py` registruje dva probna modula u izolovanom Chrome profilu. Proverava automatski GET parametar, nezavisno pamćenje tabova, tri nivoa kolekcija, oba filtera ALL, životni ciklus stranica, uklanjanje slušalaca i reset posete pri povratku na video.

`python test/verify-refresh.py` proverava automatsko ažuriranje na ekranu za izbor sajma i ručno osvežavanje iz menija za osoblje. Test proverava i F5 u toku posete, očuvanje korpe i partije, odloženu promenu nagrada, potpuno učitavanje preko Alt + F5, povratak na isti GET URL, pomeraj liste i filtera, ponašanje kad proizvod nestane, ažuriranje fajla iz keša i sadržaja, prekid odbrojavanja, očuvanje uređaja, izolaciju posete i ponovno pokretanje bez mreže.

`python test/verify-startup.py` testira raspored početne forme na osam veličina ekrana, automatski i ručni prelazak na novu verziju aplikacije, stanje dugmeta **Update**, zadržavanje izabranog sajma, osvežavanje više sajmova, izbor ažuriranja na telefonu, povratak veze, zadržavanje prethodne verzije pri grešci, potvrdu uklanjanja, zaštitu neposlatih kontakata i oslobađanje slota nakon povratka veze. Koristi privremeni PHP server povezan samo sa testnom bazom i nov Chrome profil.

`python test/verify-showcase.py` proverava položaj ulaznih kartica i meri položaj tabova i naslova stranica Products, Media i Games na 12 veličina ekrana. Poredi i širinu kartica, položaj naslova na karticama i tipografiju u sva četiri izgleda.

`python test/verify-welcome.py` proverava raspored uvodnih dugmadi u tri izgleda na 11 veličina ekrana. Proverava i oznaku uređaja i verzije sajma tokom pregleda sadržaja.

`python test/verify-staff.py` proverava pristup preko dodira i prečice, maskiranje koda, promenu koda bez izmene kataloga, prijavu bez mreže i pauzu posle pet pogrešnih pokušaja.

`python test/verify-media.py` proverava raspored i nezavisno poništavanje filtera za kolekcije i tip fajla, listanje medija, sličice i pražnjenje korpe, unos mejla u istom prozoru, prečicu F4, rad bez mreže i prikaz u editoru.

`python test/verify-board-views.py` proverava **TV view** na dva uređaja sa devet igara, odvojenim lokalnim i zajedničkim rezultatima, promenom orijentacije, prekidom mreže, ponovnim pokretanjem i isključivanjem igara. Za probu na opremi koristi [kontrolnu listu](../code/devp/SHOW-PLUS-BOARD.md).

`python test/verify-visitor-journey.py` koristi tri nezavisna Chrome profila i dimenzije desktopa, tableta i telefona. Proverava dodavanje proizvoda i slike, unos preko ekranske tastature i rotaciju u toku unosa. Posle dva povezivanja na mrežu proverava da su stigla tačno tri kontakta i tri zasebne anonimne posete. Ne šalje prave mejlove.

`python test/verify-contact-forms.py` proverava sve četiri kombinacije prijave na ulazu i slanja iz korpe, početne postavke novog sajma, prikaz u editoru i na dva uređaja, saglasnost, povezivanje pregleda, CSV, naknadno slanje posle izmene pravila i unos preko jednokratnog QR koda na lokalnom serveru. Test koristi izdvojenu bazu i ne šalje stvarne mejlove.

`python test/verify-offline-restart.py` proverava prekid veze na QR ekranu, zamenu unosom na kiosku, ponovno pokretanje Chrome-a u istom privremenom profilu sa ugašenim testnim serverom i automatsko slanje sa početnog menija uz isključen **Update on startup**. Dve posete sa istim mejlom i njihove korpe ostaju zasebne. Proveravaju se i anonimni pregledi, unos ankete i zahtev za nagradu. Test prati broj zapisa koji čekaju, potvrdu servera u editoru, na kiosku i u meniju za osoblje i uklanjanje zelene oznake pri gubitku veze.

`python test/verify-games.py` proverava dugmad **New game** i **←** u svim igrama, položaj i zaustavljanje tajmera, prikaz bodova i završne ekrane bez zatamnjenja i zamućenja u devet veličina prozora. Obuhvata i pobedu, poraz i nerešeno u igri 21, bodove za nagrade, analitiku, preuzimanje nagrade bez mreže i kasniju sinhronizaciju.

`python test/verify-game-images.py` proverava izbor vidljivosti slike, grupno dodavanje fotografija za igru, pregled pre čuvanja i igru na dva kioska bez mreže. Za 24 karte se koriste 4 fotografije u 3 različita izgleda. Proverava se i izdvajanje fotografija iz galerije, kolekcija, proizvoda i nasumičnog izbora u drugim igrama.

`python test/verify-video-tips.py` proverava prikaz saveta za video na računaru i telefonu u Media library, pri povezivanju fajlova sa CSV redovima i u Attract loop. Ne otprema fajlove i ne menja sajam.

- `python test/verify-scan-backups.py` proverava lokalnu kopiju, prekid veze i potvrdu servera.
- `python test/verify-contact-forms.py` proverava kiosk, telefon, mmUser i stalan redosled CSV kolona sa zasebnim I agree.
- `python test/verify-spin-wheel.py` proverava bodove, nagradu i odlazak iz igre na dva ekrana bez mreže.
- `python test/verify-map.py` proverava postavljanje tačke, granu Modules only i otvaranje proizvoda posle osvežavanja u offline režimu.
