# Booth2Lead — prodaja i naplata iz Srbije

**Radni predlog od 18. decembra 2026.** Cene su u američkim dolarima. Na javnom sajtu klijent i dalje traži ponudu. Naplata i automatska aktivacija licenci tek su u planu.

## Kome prodajemo

Prvo tržište je SAD. Početi od postojećih kontakata, posebno firmi koje prave štandove (exhibit houses), iznajmljuju ekrane na dodir i AV opremu ili organizuju produkciju događaja. Drugi kanal su direktne prodaje izlagačima.

Na demonstraciji pokazati kako izlagač jednom pripremi katalog u editoru, poveže četiri ekrana i prikupi zahteve posetilaca čak i kada nestane interneta. Po povratku veze tim vidi koje su materijale posetioci tražili i koliko je kontakata stiglo sa svakog ekrana.

Za prvog kupca ponuditi jedan sajam. Posle sajma proveriti koliko često izlaže i da li mu se isplati godišnja licenca. Agencijama koje rade za više brendova ponuditi partnerski model.

## Paketi za proveru sa kupcima

| Ponuda | Predložena cena | Šta kupac dobija |
| --- | ---: | --- |
| Event Pass | $149 po sajmu | Jedan ekran, proizvodi, mediji i prikupljanje kontakata |
| Event Pro | $299 po sajmu | Do četiri ekrana, sve iz Event Pass paketa, igre, ankete i analitika |
| Annual | $1.490 godišnje | Više sajmova za jednog klijenta |
| Agency | Od $3.990 godišnje | Više klijenata i sajmova |
| Custom setup | Od $500 po projektu | Naš tim priprema sadržaj za klijenta |

Licence za skeniranje bedževa preko API-ja organizatora obračunavati posebno za svaki sajam. Za Annual i Agency dogovoriti broj istovremenih sajmova, ekrana i prostor za medije pre objave cena.

**Partnerska prodaja.** Kao probnu ponudu agencija bi kupovala Event Pro po $199 po sajmu, a klijentu ponudila kompletan projekat za $500–1.000 sa pripremom sadržaja i podrškom. Pre ugovaranja utvrditi ko pruža podršku tokom sajma i ko naplaćuje krajnjem klijentu.

**Poređenje sa tržištem.** U trenutku provere [Tellcase Pro](https://tellcase.com/trade-show-touchscreen-kiosk) koštao je $149 mesečno za do pet kioska, a [Tendro](https://tendro.com/pricing) $499 po događaju za tim koji prikuplja kontakte telefonom. Ponude se razlikuju po trajanju licence, uređajima i funkcijama.

## Kako naplatiti iz Srbije

Za prve poslovne kupce razmotriti fakturu i direktnu uplatu na poslovni devizni račun. Za samostalnu kupovinu karticom prvi kandidat je **Paddle**, uz odobrenje naloga i proizvoda.

| Opcija | Kada je koristiti | Šta proveriti |
| --- | --- | --- |
| [Paddle](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle) | Jednokratna licenca ili godišnja pretplata | Srbija nije na listi isključenih zemalja. Proveriti proizvod i uslove isplate pre integracije. |
| [Bankovni transfer](https://www.otpbanka.rs/privreda/platni-promet-privreda/medjunarodni-platni-promet-privreda/) | Direktna prodaja firmama i veći ugovori | Preuzeti instrukcije banke za priliv u USD i potvrditi potrebnu dokumentaciju. |
| [UniCredit Pay by Link](https://www.unicreditbank.rs/rs/sme/pay-by-link.html) | Slanje linka za plaćanje uz pojedinačnu ponudu | Proveriti ugovaranje, prihvat američkih kartica, valutu naplate i naknade. |
| [Stripe](https://stripe.com/global) | Ponovo razmotriti ako se dostupnost promeni | Srbija u trenutku provere nije na listi zemalja za direktno otvaranje standardnog naloga za naplatu. |

Paddle kao Merchant of Record prodaje softver kupcu, obrađuje plaćanje i rešava porez na prodaju i PDV za transakcije koje vodi. Sa knjigovođom u Srbiji posebno potvrditi oblik poslovanja, knjiženje isplata i lokalne poreske obaveze.

Prema [cenovniku](https://www.paddle.com/pricing), standardna naknada je 5% + $0,50 po naplati. [Isplate](https://www.paddle.com/help/manage/get-paid/when-and-how-do-i-get-paid) su mesečne, uz minimalni prag od $100. Za međunarodnu isplatu u USD preko SWIFT-a predvideti [naknadu od $15 po transferu](https://www.paddle.com/help/manage/get-paid/is-there-a-fee-taken-for-payouts) i proveriti dodatne troškove banke.

**Igra 21.** U postojećoj igri nema uloga ni novčanih nagrada. [Paddle ograničava igre na sreću](https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle). Opisati modul prilikom prijave i tražiti potvrdu da prihvataju proizvod pre integracije.

## Primer prihoda za Event Pro

Ako je osnovica po transakciji $299, naknada iznosi $15,45, a posle naknade ostaje **$283,55 po licenci**.

| Prodatih licenci mesečno | Bruto prodaja | Posle standardne naknade |
| ---: | ---: | ---: |
| 5 | $1.495 | $1.417,75 |
| 10 | $2.990 | $2.835,50 |
| 30 | $8.970 | $8.506,50 |
| 100 | $29.900 | $28.355,00 |

Računica ilustruje nekoliko obima prodaje. Za procenu zarade treba uračunati i poreze, isplate, konverziju valuta, eventualne povraćaje, hosting i podršku. Broj prodatih licenci je pretpostavka.

## Predloženi tok kupovine

1. Klijent otvara besplatan nalog, pravi sajam i isprobava sadržaj u **Preview** prikazu.
2. U editoru bira **Activate Show**, odabira paket i plaća.
3. Plaćena licenca omogućava aktivaciju sajma. Za direktni transfer predlog je ručna potvrda ovlašćenog administratora posle evidentiranog priliva. Za kartice server proverava potvrdu procesora. Ponovljena potvrda iste uplate aktivira licencu samo jednom.
4. Osoblje pokreće Windows aplikaciju ili otvara posebnu adresu `/app/` na tabletu, unosi **Show code** i čeka prvo potpuno preuzimanje sadržaja ako ima slobodnog mesta. Kod za povezivanje ne služi kao dokaz uplate.
5. Pri sinhronizaciji server proverava licencu. Za već aktivirane ekrane predvideti rezervni period rada bez mreže. Dogovoriti trajanje pre puštanja naplate.
6. Prekid mreže ili promena paketa ne smeju prekinuti posetu niti sprečiti naknadno slanje već sačuvanih kontakata, anketa i analitike.

Limit ekrana određuje koliko uređaja može da se poveže. Svi ekrani istog štanda dele katalog i podešavanja. Posete i kontakti ostaju razdvojeni po uređaju.

## Pre prve prodaje

- [ ] Sa bankom i knjigovođom potvrditi instrukcije za priliv iz inostranstva na račun firme u Srbiji i način knjiženja.
- [ ] Ponovo proveriti dostupnost domena `booth2lead.com` kod registrara. [Verisign registar](https://rdap.verisign.com/com/v1/domain/booth2lead.com) pri proveri nije vratio zapis. Domen nije rezervisan ovom proverom.
- [ ] Pripremiti hosting sa HTTPS-om i uneti konačnu adresu kioska u [kiosk-host.txt](kiosk-host.txt) pre izrade produkcijskog instalera.
- [ ] Proveriti spremnost kupaca da plate Event Pass ili Event Pro. Uskladiti izabrane nazive i limite sa sajtom i bazom pre uključivanja naplate.
- [ ] Za [Paddle proveru domena](https://www.paddle.com/help/start/account-verification/what-is-domain-verification) pripremiti opis proizvoda, cene, podatke o prodavcu, uslove korišćenja, politiku privatnosti i pravila povraćaja novca.
- [ ] Potvrditi prihvat igre 21, način isplate i uslove za dodatnu uslugu pripreme sadržaja.
- [ ] Pre automatske prodaje testirati uspešnu i odbijenu uplatu, ponovljenu potvrdu, povraćaj, prekid veze i restart aktiviranog kioska bez interneta.

[Plan razvoja](ROADMAP.md) · [Razvojna dokumentacija](README.md)
