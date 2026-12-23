# Survey · popunjavanje telefonom

Od aplikacije v78 jedan upitnik po sajmu može da se popuni na kiosku ili telefonu. **Survey → Questions → Answer on** određuje način unosa. Mesto u aplikaciji bira se posebno u **Display mode**.

| Izbor | Ekran na štandu |
| --- | --- |
| On kiosk | Pitanja na ekranu. Ovo je početna vrednost za postojeće ankete. |
| On phone | Posetilac dodirne **Scan to answer** i skenira novi QR. |
| Both | Uz prvo pitanje može da izabere **Scan to answer**. Dugme **Answer here** vraća ga na kiosk. |

**Preview** prikazuje pitanja bez kreiranja QR-a i upisa rezultata. Kad nema javne adrese ili mreže, i **On phone** i **Both** nude lokalni unos. Završena anketa na kiosku čeka u IndexedDB do potvrde servera. Kiosk čuva započeti unos pri povratku veze.

## Pregled

Primeri su iz dva probna upitnika u Chrome-u. Levo je mobilna stranica posle preuzimanja QR-a. Desno je kartica Survey na uspravnom kiosku sa pitanjima iz Milana.

| Telefon | Kiosk u portretu |
| --- | --- |
| ![Ocena na mobilnoj stranici](survey-phone.png) | ![Izbor proizvoda u anketi na kiosku](survey-kiosk.png) |

## Priprema na štandu

1. Na serveru postavi `B2L_PUBLIC_URL` na javnu HTTPS adresu aplikacije. Proveri dostupnost `/phone/survey.php` i `/app/ajax.php` na toj adresi. Oba moraju imati pristup istom privatnom skladištu sajmova. Direktno otvaranje prazne stranice bez koda traži nov QR.
2. Uključi **Enable survey**, odaberi način unosa, sačuvaj preko **Save survey** i sinhronizuj ekran. Posle promene adrese ponovo objavi sajam kako bi kiosk preuzeo izmenjenu dostupnost telefona.
3. Na pravom telefonu preko mobilne mreže skeniraj kod i dodirni **Start survey**. Odgovori na pitanja i sačekaj **Thank you!**. Proveri **Survey → Results** i kolonu **Channel** u CSV-u. Isti QR na drugom telefonu mora biti odbijen.
4. Isključi mrežu kioska, pošalji lokalni odgovor, pa vrati mrežu. Proveri da je red za slanje prazan i da izveštaj razlikuje **Phone** i **Kiosk** za isti ekran.

## Rokovi i privatnost

- Ovlašćeni kiosk traži kod na dodir. Prikaz QR-a važi 90 sekundi za preuzimanje. Običan GET i automatski pregled linka ne troše kod. Server prihvata samo prvi uspešan zahtev **Start survey**.
- Server koristi zaseban slučajni token za narednih 10 minuta. Kiosk može nastaviti rad sa drugim posetiocem dok telefon završava anketu. Ekran dobija samo stanje, bez odgovora sa telefona. Neiskorišćen kod prestaje da važi po izdavanju novog ili kad server primi otkazivanje. Pri prekidu veze važi najduže do isteka.
- QR nosi UUID sajma, oznaku za pronalaženje zapisa ekrana i slučajni token u fragmentu adrese. Kod za uparivanje i ključ ekrana ostaju privatni. Mobilna stranica uklanja fragment, koristi lokalne resurse, isključuje keširanje dokumenta i slanje referera. Tokeni su u privatnom JSON-u sačuvani samo kao otisci. Ne beležiti tela zahteva u logovima.
- Telefon u `sessionStorage` čuva kratkotrajnu dozvolu. Posle osvežavanja može ponovo da otvori preuzetu anketu, ali se neposlati odgovori brišu. Ako veza pukne pri slanju, ostavi stranicu otvorenu i ponovi slanje pre isteka. Samo potvrda servera završava unos na telefonu.
- Opoziv dozvole uređaja, isključivanje mobilnog unosa ili promena pitanja prekidaju stari mobilni tok. Kiosk može naknadno da pošalje prethodnu sačuvanu reviziju iz lokalnog reda.
- Ograničenja su 12 novih kodova u minutu po ekranu, 30 zahteva po preuzetoj sesiji i 128 KiB za predaju. Pre javne objave ograniči i učestalost spoljašnjih zahteva na hostingu.

## Zapisi po sajmu

`app/ajax.php` proverava dozvolu ekrana pri izdavanju koda. `survey-link.php` vezuje novu sesiju za sajam, dozvolu uređaja, reviziju i UUID popunjavanja. Po ekranu postoji jedan zaključan zapis u `live/survey-links/`. Nove karte čiste istekle sesije. `survey.php` proverava oba kanala i upisuje odgovor u `live/responses/<xx>/<uuid>.json`. Ponovljeno slanje istog odgovora dobija potvrdu, promenjeni odgovor za isti UUID server odbija. Ako telefon završi prvi baš pri gubitku veze, kiosk uklanja lokalni duplikat tek kad server potvrdi isti UUID, ekran i reviziju. Odgovori se automatski ne vezuju za kontakte. Slobodan tekst može sadržati lične podatke.

`python test/verify-survey-phone.py` koristi odvojene Chrome profile i dva lokalna PHP procesa. Pokriva preuzimanje, istek, paralelno slanje, promenu revizije, opoziv, offline red i izvoz. Provera kamerom na fizičkom telefonu ostaje za javni HTTPS host.

Referenca za [jednokratne tokene i rok važenja](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) i [proveru dozvola na serveru](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html).
