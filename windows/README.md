# Booth2Lead na Windows ekranu na dodir

`Booth-Chrome.ps1` je pomoćna skripta za namenski izložbeni nalog. **Plan** je podrazumevana radnja i ništa ne menja. Podešavanje računara uradi pre sajma, uz dostupnu administratorsku prijavu za oporavak. Radni Windows nalog ostavi odvojen.

## Odvoji posetioce i administraciju

Postavi dva odvojena HTTPS hosta sa istim folderom `code` kao korenom i istim privatnim folderom `data`. Podesi promenljive posebno za svaki PHP proces ili host.

- Administracija koristi `B2L_ADMIN_HASH` iz [glavnog uputstva](../README.md). Ostavi `B2L_SHOW` nepodešen.
- Host za posetioce koristi `B2L_SHOW=milan-2027` ili oznaku stvarnog sajma. Koren preusmerava na /pwa/. Na editoru podesi B2L_PWA_URL na isti javni URL sa završnim /pwa/. PHP odbija administrativne operacije i zahteve za katalog drugog sajma. Za `Apply` skripta proverava odgovor API-ja i oznaku `X-Booth2Lead-Show`. Običan lokalni editor na portu 8765 ne služi za primenu pravila.
- Posetiocu nemoj dati administratorsku prijavu. Sadržaj sa poznatom direktnom adresom fajla može se preuzeti. Za poverljiv sadržaj potrebna je dodatna zaštita na serveru. Kiosk ne prikazuje spoljne sajtove.

## Priprema na izložbenom računaru

Napravi poseban standardni Windows nalog `Booth2Lead`. Prijavi se na taj nalog i pokreni PowerShell bez povišenih ovlašćenja u ovom folderu. Zameni primer tačnim URL-om svog hosta. Proveri plan pre bilo kakve izmene.

```powershell
$url = 'https://visitor.example.org/pwa/'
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
2. Pri prvom povezivanju unesi **Show code** iz menija editora. U **Sync status** uporedi ID zahteva na oba ekrana i odaberi **Approve**. Na početnoj strani zadrži dodir četiri sekunde u gornjem levom uglu ili pritisni Ctrl+Alt+S. Proveri **Saved on this display**. Isključi mrežu, pokreni isti profil, probaj sadržaje i napravi probni zahtev. Vrati mrežu i proveri sinhronizaciju i broj uređaja u administraciji.
3. Ako se koristi skener, podesi ga u USB HID režimu tastature. U **Modules** uključi Badge scanner, proveri prefiks za sajam i završni Enter. Testiraj pravi bedž na prijavi i proveri njegov zapis u Leads. Ukloni tastaturu i onemogući posetiocima pristup drugim ulazima.
4. Proveri izlazak iz igre, povratak na početak posle neaktivnosti i pražnjenje korpe. Ne briši profil dok su zahtevi u redu za slanje.

## Vraćanje Chrome pravila

Na istom izložbenom nalogu zatvori Chrome i pokreni sledeću komandu. Skripta uklanja samo zabeležene vrednosti koje se nisu promenile od primene. Ostaju profil i podaci sajta. Ponovo pokreni Chrome i proveri pravila.

```powershell
.\Booth-Chrome.ps1 -Action Restore -ShowUrl $url
```
