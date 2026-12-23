# Booth2Lead · šta radimo sledeće

[Pogledaj tri snimka mape na telefonu](PREGLED.md) · [Sajmovi i skeneri](SAJMOVI-I-API.md)

Ova stranica je ulaz za planiranje razvoja, razgovore sa izlagačima i pregled prodaje. [Glavni roadmap](../ROADMAP.md) sadrži širi plan i istoriju odluka. [Arhitektura](../app_architecture.txt) opisuje pravila za kod i podatke.

| Red | Stanje | Ishod i provera |
| --- | --- | --- |
| 1 | Provereno na test serveru | **Clone show** iz All shows ili Show settings. Proveriti nov kod, v1, odvojene fajlove i prazan događaj. |
| 2 | Provereno u Chrome-u | **Leaderboard** na ulazu otvara samo rezultate. U režimu **Show** uvodna rang-lista koristi When tapped. |
| 2a | Provereno na dva monitora | [Show + Board](../SHOW-PLUS-BOARD.md) automatski raspoređuje ekrane na Windowsu. Na konkretnom štandu proveriti montažu, dodir i skener. |
| 2b | Provereno u Chrome-u | [TV view](../SHOW-PLUS-BOARD.md#tv-view) za sve igre, jednu igru ili rotaciju. Proveriti čitljivost sa mesta publike. |
| 3 | Provereno u Chrome-u | **Map** sa oblastima, grupama bliskih tačaka i pretragom koja ističe pogodak. Proveriti desktop, telefon, povratak i rad bez mreže. |
| 4 | Simulirano | **Bedževi**. Uporediti [protokole](SAJMOVI-I-API.md), odvojiti lokalno čitanje od pretrage po licenci. Za svaki aktivan događaj tražiti testni bedž. |
| 5 | Provereno u Chrome-u | [Survey i jednokratni QR](FORME-I-QR.md). Na javnom HTTPS hostu proveriti skeniranje kamerom telefona i zajednički izvoz. |
| 6 | Pre prve prodaje | [Ponuda i istraživanje tržišta](TRZISTE.md). Potvrditi cenu, broj ekrana i obim podrške pilotom kod izlagača. |
| 7 | Pre širenja | Test izolacije dva klijenta, vraćanje jednog događaja iz rezervne kopije, odvojeni status sinhronizacije sadržaja i podataka, prava vlasnika i osoblja, rokovi brisanja podataka i evidencija izmena. Izmeriti paralelne zahteve za 1.000 i 1.500 licenci. |
| 8 | Kasnije | AI priprema nacrt sajma iz foldera uz pregled pre objave. Više igara birati na osnovu pilot projekata. |

## Ponavljanje događaja

Klon prenosi poslednju sačuvanu postavku, brending, kolekcije, proizvode, medije, mapu, pitanja, pravila igara i izgled forme. Novi UUID, kod, verzija i folder pripadaju novom sajmu. Kontakti, posete, skenovi, analitika, zahtevi, uređaji, bodovi, preuzete nagrade, odgovori i istorija ostaju u originalu. Proveriti naziv, štand, nagrade, saglasnosti i primaoce pre rada. Uključiti licencu za bedževe, telefon i slanje mejlova po potrebi. Zakup i aktivacija plaćenih licenci ostaju zaseban posao.

## Pravilo za istraživanje

Za svaki novi nalaz zabeležiti ko je korisnik, gde je izvor, na koju godinu se odnosi, šta treba izmeriti i koja odluka zavisi od toga. Ne čuvati ključeve, stvarne bedževe ili podatke posetilaca ovde.
