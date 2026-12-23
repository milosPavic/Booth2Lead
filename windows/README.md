# Booth2Lead na Windows ekranu na dodir

## Jedan installer za sve sajmove

Windows paket sadrži pokretač za postojeći Google Chrome. Google Chrome i .NET Framework 4.8 treba da budu na Windows računaru. PHP i MariaDB rade na centralnom serveru. Zatvori prethodni režim pre promene, jer isti Windows nalog i profil čuvaju isti identitet, preuzeti katalog i red za slanje.

1. Na računaru za pripremu verzije koriste se ugrađeni C# kompajler za .NET Framework i Inno Setup 6.
2. Za lokalnu probu pokreni `Booth2Lead.cmd` iz korena projekta, a zatim `powershell.exe -NoProfile -File .\windows\Build-Kiosk.ps1 -Local`. Rezultat je `windows\build\Booth2Lead-Kiosk-Local-Setup.exe`, vezan za `http://127.0.0.1:8765/app/`. Ta adresa važi samo na računaru sa lokalnim serverom.
3. Za rad na drugim računarima u [kiosk-host.txt](../code/devp/kiosk-host.txt) dodaj jedan red sa stvarnom javnom HTTPS adresom koja se završava sa `/app/`. Pokreni `powershell.exe -NoProfile -File .\windows\Build-Kiosk.ps1`. Rezultat je `windows\build\Booth2Lead-Kiosk-Setup.exe`. Isti paket važi za sve štandove. Pre spoljne distribucije potpiši pokretač i instalacioni paket svojim sertifikatom.
4. Instaliraj paket na izložbenom nalogu. Otvori **Booth2Lead Kiosk** na desktopu. Prvo povezivanje zahteva mrežu. Unesi kod sajma iz editora. Ako ima slobodnog mesta, server odmah povezuje uređaj. Sačekaj da se preuzmu svi fajlovi. Ako veza pukne tokom pripreme, pokušaj ponovo. Fajlovi koji su već sačuvani se koriste ponovo.
5. Pri sledećem pokretanju odaberi sajam i pritisni **Next**. Opcija **Start last show in 10s** uključuje automatski nastavak. Bez mreže radi poslednja preuzeta verzija. Novi katalog se prikazuje između poseta tek kad su stigli svi potrebni fajlovi. Ostaviti aplikaciju otvorenu dok se kontakti, ankete i analitika ne pošalju. Pre brisanja profila proveriti oba statusa sinhronizacije.

## Dva monitora na jednom računaru

**Show + Board** je jedna aplikacija sa dva prozora. [Kontrolna lista za probu na štandu](../code/devp/SHOW-PLUS-BOARD.md)

1. Poveži drugi monitor ili TV i u Windowsu odaberi **Extend**. U editoru uključi **Modules → Leaderboard** i bar jednu igru.
2. Pokreni **Booth2Lead Kiosk** jednom. Prvi put poveži sajam dok imaš internet i sačekaj **Ready offline**. Na izboru sajma odaberi **Show + Board**. Ako je dostupno više igara, u **TV view** izaberi sve igre, naziv jedne igre ili rotaciju. Pritisni **Next**. Ako Chrome spreči otvaranje drugog prozora, dozvoli iskačuće prozore samo za adresu kioska i ponovo pritisni **Next**.
3. Premesti prozor rang-liste na drugi monitor, pa pritisni ikonicu za ceo ekran gore desno. Glavni prozor ostaje za posetioce. Za ponovni izbor režima pritisni **F4** na uvodnom ekranu i unesi kod sajma. Time se zatvara i drugi prozor. Ako je neko zatvorio samo rang-listu, na glavnom uvodnom ekranu otvori **Ctrl + Alt + S**, unesi kod sajma i izaberi **Reopen leaderboard**.
4. U režimu **Show + Board** oznaka **This PC** označava lokalne rezultate za taj sajam. Oba prozora koriste isti profil i jedan slot. Posle **Share score** lokalni poredak se osvežava čak i bez veze. Stalni prikaz jedne igre ostaje na njoj. Povratak interneta šalje rezultate na server. Lokalna lista i dalje prikazuje samo rezultate tog računara.

Za rang-listu koja objedinjuje više računara koristi **Leaderboard** na zasebno uparenom ekranu sa vezom do servera. Opcija `--profile=2` pravi nezavisan uređaj sa sopstvenim podacima.

## Dva načina prikaza

- **Booth2Lead Kiosk** pokreće `--kiosk`. Ovo je podrazumevani način.
- Prodajnom timu tokom instalacije označi opciju za drugu prečicu **Booth2Lead Windowed**. Otvara se prozor aplikacije koji može da se pomera i menja veličinu. Za korisnika koji radi i u drugim programima koristi redovan Windows nalog bez pravila za zaključan štand.
- Za tačne dimenzije dopiši parametre iza putanje u polju **Target** prečice. Prvi primer je za prozor na glavnom monitoru, drugi za uspravni ekran levo od njega.

```text
"…\Booth2Lead-Kiosk.exe" --windowed --width=1280 --height=800 --x=40 --y=40
"…\Booth2Lead-Kiosk.exe" --windowed --width=720 --height=1280 --x=-720 --y=0
```

**Update on startup** prvo proverava aplikaciju, zatim sve sajmove sačuvane u istom profilu. Računari podrazumevano imaju uključenu opciju. Na telefonima i tabletima sa Androidom ili iPadOS-om je isključena. Izbor se pamti po profilu. Ako se veza vrati dok čekaš u meniju, uključena opcija ponavlja proveru. Slanje sačuvanih kontakata i analitike radi nezavisno od ovog izbora.

Na ekranu **Choose a show** dugme **Update** stoji između **Enter new code** i **Next**. Dostupno je kad je **Update on startup** isključeno, uređaj je na mreži i provera nije u toku. Ručno ažuriranje proverava aplikaciju pa sve sačuvane sajmove. Izbor sajma ostaje isti i pokretanje čeka **Next**.

Mali krug uz verziju aplikacije vidi se tokom ručne provere i preuzimanja. Posle promene uz ažuriranu stavku prikazuju se prethodna i nova verzija, na primer **v9 → v10**. Bez mreže ostaje poslednja kompletna kopija. Tokom prikaza sajma oznaka **#1 · v10** dole desno označava uređaj 1 i verziju sajma 10. Verzija aplikacije je u meniju za izbor sajma i u statusu sinhronizacije.

Za uklanjanje pritisni **×** pored naziva sajma ili u meniju za osoblje otvori **Sync status → Remove show**. Proveri naziv i potvrdi. Ako ima neposlatih podataka, moraju prvo da se sinhronizuju. Katalog i preuzeti fajlovi tog sajma brišu se sa uređaja. Sajam, kontakti i analitika ostaju u editoru. Uklanjanje oslobađa isti slot kao **Disconnect** u editoru. Ako nije bilo veze, pokreni aplikaciju sa vezom da dovrši oslobađanje slota. Za ponovno povezivanje koristi važeći kod sajma.

Za lokalno testiranje preko `Booth2Lead.cmd` pritisni **F5** u otvorenom sajmu. Kiosk šalje sačuvane podatke i osvežava sadržaj bez ponovnog pokretanja. Ostaju otvoreni isti ekran, korpa i započeta igra. Ako je otvorena forma ili bi nova podešavanja promenila pravila započete igre ili uklonila izbor iz korpe, preuzeti katalog stupa na snagu posle posete. **Alt + F5** preuzima i programske fajlove. Puno osvežavanje otvara istu stranicu u novoj anonimnoj probnoj poseti. Prethodna korpa, kontakt, odgovori na anketu i rezultat ostaju izvan nove posete. Otvorena igra kreće od početka. Pri pokretanju aplikacije sa desktopa i dalje se prikazuje izbor sajma. Na serveru za klijente obe prečice ostaju zaključane.

Za povratak na **Choose a show** pritisni **F4** na početnom ekranu ili dok se vrti uvodni video, pa unesi **Show code** tog sajma. Tokom posete prvo izaberi **End visit** ili **Exit**.

Za meni osoblja između poseta pritisni **Ctrl + Alt + S** ili zadrži dodir četiri sekunde u gornjem levom uglu. Unesi isti **Show code** kao pri povezivanju. Sačuvaj ga za osoblje preko ikonice za kopiranje ispod naziva sajma u editoru. Posle **New code** sinhronizuj uređaje pre odlaska na sajam. Bez mreže se koristi poslednji sinhronizovani kod. Kod je potreban i za uklanjanje preko **×**. **Refresh app** osvežava i aplikaciju i sadržaj i vraća isti sajam. **Sync with server** proverava podatke i katalog bez ponovnog pokretanja aplikacije. Posle osvežavanja proveri da li ima podataka koji čekaju slanje.

Za više sajmova na istom uređaju dovoljan je jedan profil. **Change show** otvara meni i zaustavlja odbrojavanje. **Enter new code** dodaje sajam. Svaki sajam ima stalni URL i zaseban keš. Za istovremeni rad dva nezavisna ekrana ili potpuno odvojene Chrome podatke, u installeru po izboru dodaj **Booth2Lead Kiosk - Profile 2**. Pokretač koristi `--profile=2` i folder `%LOCALAPPDATA%\Booth2Lead\Kiosk-2`. Isto važi za brojeve 2–9999. Parametar može da se kombinuje sa `--windowed` i pozicijom prozora. Broj profila je lokalni izbor. Broj uređaja i mesto na sajmu dodeljuje server pri povezivanju. Dva profila povezana na isti sajam zauzimaju dva mesta.

Za oba režima pokretač podrazumevano koristi `%LOCALAPPDATA%\Booth2Lead\Kiosk`. Chrome dobija opciju `--autoplay-policy=no-user-gesture-required` u posebnom procesu. Ona važi za ceo taj proces, pa taj profil koristi samo za kiosk. Zvuk uključi po sajmu u **Attract loop**, uz snimak koji ima audio kanal. Aplikacija ne pomera miš, ne šalje klikove i ne menja jačinu zvuka u Windowsu. Kod upravljanih računara proveri [Chrome pravila za automatski zvuk](https://developer.chrome.com/blog/autoplay/) i [AutoplayAllowlist](https://chromeenterprise.google/policies/autoplay-allowlist/) za konkretan sajt. Pokretač sa `--check` proverava parametre i detekciju Chromea bez otvaranja prozora.

## Namenski nalog i zaključavanje

`--kiosk` sakriva kontrole browsera. Za ograničenje pristupa drugim programima na izložbenom računaru pripremljen je [primer za Windows 10](AssignedAccess-Win10.xml). Proveri putanje za poseban lokalni nalog Booth2Lead, Chrome i instalirani pokretač. XML opisuje dva dozvoljena programa, skriven taskbar i automatsko pokretanje pri prijavi. IT tim primenjuje [Assigned Access](https://learn.microsoft.com/en-us/windows/configuration/assigned-access/configuration-file) na namenskom računaru i proverava izlaz za administratora. Windows 11 zahteva odgovarajuću konfiguraciju Start menija za svoju verziju. Installer ne menja sistemska pravila.

`Booth-Chrome.ps1` je pomoćna skripta za namenski izložbeni nalog. **Plan** je podrazumevana radnja i ništa ne menja. Podešavanje računara uradi pre sajma, uz dostupnu administratorsku prijavu za oporavak. Radni Windows nalog ostavi odvojen.

## Odvoji posetioce i administraciju

Postavi dva odvojena HTTPS hosta sa istim folderom `code` kao korenom i istim privatnim folderom `data`. Podesi promenljive posebno za svaki PHP proces ili host.

- Administracija koristi [nalog kompanije](../README.md). Na tom hostu ostavi `B2L_SHOW` nepodešen. Kiosk se povezuje kodom sajma dok ima slobodnih mesta.
- Host za posetioce koristi `B2L_VISITOR_ONLY=1` za sve sajmove. Koren preusmerava na /app/. Opcioni `B2L_SHOW` ograničava host na jedan sajam. PHP odbija administrativne operacije i zahteve za katalog bez ključa uređaja za određeni sajam. Za `Apply` skripta proverava odgovor API-ja i oznaku `X-Booth2Lead-Visitor`. Običan lokalni editor na portu 8765 ne služi za primenu pravila.
- Posetiocu nemoj dati administratorsku prijavu. Sadržaj sa poznatom direktnom adresom fajla može se preuzeti. Za poverljiv sadržaj potrebna je dodatna zaštita na serveru. Kiosk ne prikazuje spoljne sajtove.

## Priprema na izložbenom računaru

Napravi poseban standardni Windows nalog `Booth2Lead`. Prijavi se na taj nalog i pokreni PowerShell bez povišenih ovlašćenja u ovom folderu. Zameni primer tačnim URL-om svog hosta. Proveri plan pre bilo kakve izmene.

```powershell
$url = 'https://visitor.example.org/app/'
.\Booth-Chrome.ps1 -Action Plan -ShowUrl $url
```

**Apply** pokušava da upiše Chrome pravila za **sve Chrome profile trenutnog Windows naloga** u `HKCU`. Izbegava prepisivanje zatečenih vrednosti. Ako nema dozvole za upis ili već postoje pravila, uključi administratora uređaja. Za upravljane uređaje proveri [Google uputstvo za pravila Chromea](https://support.google.com/chrome/a/answer/187202?hl=en) i [ograničavanje URL-ova](https://support.google.com/chrome/a/answer/7532419?hl=en).

```powershell
.\Booth-Chrome.ps1 -Action Apply -ShowUrl $url
```

Zatvori i ponovo pokreni Chrome. Proveri `chrome://policy`, posebno prihvaćena pravila za URL-ove, preuzimanja, štampu i alate za programere. Za običnu probu pokretanja možeš koristiti samo **Start**. Koristi isti namenski profil između pokretanja da zadržiš identitet, preuzete materijale i red za sinhronizaciju.

```powershell
.\Booth-Chrome.ps1 -Action Start -ShowUrl $url
```

## Provera pre izlaganja

1. **Windows se zaključava posebno.** Proveri sa administratorom ograničenja dozvoljenih programa za konkretno izdanje Windowsa. Chrome pokrenut preko `--kiosk` sam po sebi ne zaključava sistem. Microsoft opisuje opseg [Assigned Access](https://learn.microsoft.com/en-us/windows/configuration/kiosk-single-app) i [kontrolu prevlačenja sa ivica](https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-lockdown). Proveri gestove na pravom ekranu, uključujući prevlačenje sa svake ivice, dugi dodir i uvećanje. Proveri i oporavak posle zatvaranja aplikacije i restarta računara.
2. Pri prvom povezivanju unesi **Show code** iz menija editora. U **Sync status** proveri broj uređaja i zauzetost mesta. Na početnoj strani zadrži dodir četiri sekunde u gornjem levom uglu ili pritisni Ctrl+Alt+S, pa unesi **Show code**. Proveri **Saved on this display**. Isključi mrežu, pokreni isti profil, probaj sadržaje i napravi probni zahtev. Vrati mrežu i proveri sinhronizaciju i broj uređaja u administraciji.
3. Ako se koristi skener, podesi ga u USB HID režimu tastature. U **Modules** uključi Badge scanner, proveri prefiks za sajam i završni Enter. Testiraj pravi bedž na prijavi i proveri njegov zapis u Leads. Ukloni tastaturu i onemogući posetiocima pristup drugim ulazima.
4. Proveri izlazak iz igre, povratak na početak posle neaktivnosti i pražnjenje korpe. Ne briši profil dok su zahtevi u redu za slanje.

## Vraćanje Chrome pravila

Na istom izložbenom nalogu zatvori Chrome i pokreni sledeću komandu. Skripta uklanja samo zabeležene vrednosti koje se nisu promenile od primene. Ostaju profil i podaci sajta. Ponovo pokreni Chrome i proveri pravila.

```powershell
.\Booth-Chrome.ps1 -Action Restore -ShowUrl $url
```
