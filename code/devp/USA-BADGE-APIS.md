# SAD · preuzimanje podataka sa bedža

Uzorak zvaničnih stranica izlagača ukazuje na Maritz i CDS kao dobar prvi izbor za testiranje, zatim CompuSystems. Uzorak ne predstavlja statistiku tržišnog udela. Za svaki sajam proveriti godinu, paket i pravo korišćenja API-ja. Naziv dobavljača sam po sebi ne određuje protokol.

| Izvor organizatora | Dobavljač na stranici |
| --- | --- |
| [CES](https://www.ces.tech/about-ces/official-ces-vendors) | Maritz |
| [SEMA Show 2026](https://semashow.com/sites/default/files/pdfs/lead-retrieval.pdf#page=2) | CDS / Maritz XPress Leads |
| [PACK EXPO International](https://www.packexpointernational.com/exhibiting/first-time-exhibitors) | XPress Leads / Maritz |
| [NAB Show 2026](https://www.nabshow.com/article/2026-nab-show-get-to-know-our-vendors/) | Maritz |
| [National Restaurant Association Show 2026](https://cdn.informaconnect.com/platform/files/public/2025-12/2026OSP_LeadRetrieval_OrderForm.pdf#page=1) | Maritz |
| [HIMSS](https://himss.exhibitor-hub.informaconnect.com/support/solutions/articles/150000214308-lead-retrieval-faq) | CompuSystems |
| [NRF Big Show](https://nrfbigshow.nrf.com/attend/faqs) | Maritz |
| [RSNA](https://www.rsna.org/annual-meeting/exhibitors-and-sponsors/current-exhibitors/first-time-rsna-exhibitors) | CDS |

## Deset profila u editoru

1. Maritz SWAP, LeadInfo v1. HTTPS sadržaj QR koda ostaje podatak, uređaj ga ne otvara. Svaki ekran ima poseban ID osoblja.
2. XPress / CDS, format sa znakom dolara i vremenom skeniranja.
3. CompuSystems, format sa uspravnim crtama i inicijalima.
4. MCI Plus Lead, SDK capture.
5. ATS, samo ranije podržani raspored od 19 polja i ovlašćena lozinka za dati događaj.
6. [Expo Pass](https://support.expopass.com/en/articles/9005189-expo-pass-lead-retrieval-and-api-kits).
7. Cvent.
8. SPARGO.
9. Streampoint SPS Leads.
10. eShow.

Za izbore 6–10 pripremljeni su šabloni. Izbor kandidata se oslanja na [Captello spisak dobavljača](https://captello-knowledge-base.help.usepylon.com/articles/3883282615-which-event-providers-do-you-integrate-with) i dokument o Expo Pass paketima. Nema potvrde da svi prihvataju isti format. Opcija Badge ID only postoji zasebno. Simulacije ne potvrđuju da organizator dozvoljava pristup.

## Aktivacija

Zatražiti kit, uzorak odgovora, testni bedž, cenu po uređaju ili upitu, uslove ponavljanja i dozvolu naknadnog slanja. Uporediti tačan ugovor. Za HTTPS POST sa JSON telom administrator postavlja privatni `BOOTH_PRIVATE_DIR/badge-kits.json`. Testni primer sa nepostojećim domenom sledi.

```json
{"expopass":{
  "approved":false,
  "endpoint":"https://example.invalid/lookup",
  "host":"example.invalid",
  "request":{"barcode":"code","event":"eventId","token":"apiKey"},
  "response":{"first":"data.0.firstName","last":"data.0.lastName","email":"data.0.email","company":"data.0.company","badge_id":"data.0.id"}
}}
```

Odobriti samo provereni profil. Ako licenca zahteva drugi format, autentikaciju ili protokol, proširiti adapter uz test pre odobrenja. Promena mape zahteva ponovnu potvrdu podešavanja. Klijent bira sajam i dobavljača, unosi dobijene ključeve u editoru, proverava format i posebno potvrđuje probni upit koji može biti naplativ. Ključevi i pravi skenovi ne pripadaju repozitorijumu. Pre rada testirati dva ekrana, gubitak veze, obnovu, izvoz i sprečavanje ponovne naplate. Ako ishod poziva nije poznat, prvo proveriti portal dobavljača.
