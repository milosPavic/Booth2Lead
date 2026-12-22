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
| [ASCA 2027](https://www.ascassociation.com/annualconference/exhibitors-sponsors/lead-retrieval-guide) | Cvent Badge API Kit |
| [ASCO 2026](https://events.jspargo.com/ASCO26/CUSTOM/PDF26/leadretrieval2026.pdf#page=2) | SPARGO Mobile Developer’s Kit |

## Koji profili postoje u editoru

Osam adaptera ima kod za konkretan protokol. Sedam koristi mrežni zahtev sa servera, a jedan čita podatke lokalno na serveru. Još tri izbora zahtevaju ugovor, uzorak i podešavanje posebnog paketa. **Nijedan novi adapter ovde nema potvrdu sa stvarnog plaćenog sajma.** Ugovor se proverava za svaku godinu, izlagača i štand. Badge ID only čuva izvorni sken odvojeno od ovih profila.

| Dobavljač i izvor | Šta imamo | Šta još proveriti |
| --- | --- | --- |
| [Maritz SWAP](https://md.experientswap.com/content/exhibitor/DevelopersKit.pdf) | LeadInfo v1, API ključ, aktivacija za događaj i zaseban broj osoblja za svaki ekran. | Uskladiti aktuelni paket i kodove grešaka sa primerom sa štanda. |
| [CDS / XPress](https://www.xpressleadpro.com/portal/public/) | LeadPro v2, stariji GETBADGEINFO, format sa znakom dolara, lokalno i UTC vreme. | Tražiti format za izdanje događaja. [Narudžbenica](https://s23.a2zinc.net/clients/Diversified/seg2026/CUSTOM/PDFs/Lead-Retrieval-Order-Form.pdf) potvrđuje paket, ne i verziju. |
| [CompuSystems](https://www.compusystems.com/images/eblast/LeadAPI_User_Guide.pdf#page=7) | LeadAPI JSON POST, broj bedža i inicijali iz QR polja. | Potvrditi položaj polja, nedostupne podatke i izveštaj o duplim očitavanjima. |
| [MCI Plus Lead](https://pluslead.mcievents.com/sdk) | SDK capture, polja profila i identifikator kontakta. | Dobavljač opisuje probni kod 0 i bedž 0. Dozvola za stvarni poziv proverava se posebno. |
| [American Tradeshow Services](https://www.american-tradeshow.com/lead-retrieval) | Raniji lokalni profil za AAP 2026 sa 19 polja i odobrenom lozinkom. | Proveriti nov raspored za svaki sajam. |
| [Cadmium Eventscribe](https://eventscribe.support.gocadmium.com/support/solutions/articles/16000195090-developer-kit-api-overview-technical-documentation) | [Specifikacija](https://devkit.leadretrieval.gocadmium.com/swagger/index.html) za lookup. Sadržaj QR URL-a se prenosi kao podatak, ključ štanda u zaglavlju. | Testirati probni GUID sa ključem konkretnog štanda. Proveriti da li su dozvoljene naknadne pretrage. |
| [Cvent BadgeKit](https://developers-eur.cvent.com/docs/legacy-api/badgekit/Authentication) | Severna Amerika. Autorizacija na serveru, zatim [pretraga po referenci](https://developers-eur.cvent.com/docs/legacy-api/badgekit/Attendees_Object) u okviru jednog izlagača i događaja. Ne preuzimati kućnu adresu. | Potrebna je referenca sa bedža. Potvrditi tačno kodiranje, dozvole i ograničenja broja zahteva. Pre opterećenja razmotriti keširanje tokena po izlagaču i događaju do njegovog isteka. |
| [Eveos EasyContact](https://support.eveos.com/en/easycontact/api/) | [Javni ugovor](https://backend.eveos.com/openapi/easycontact-public-v1-en.json) na backend.eveos.com. U testeru je dozvoljen samo fiktivni primer EVEOS-TEST-OK sa uključenim testMode. | Proveriti da su adresa, pristup i polja isti u paketu organizatora. Obična pretraga kreira kontakt. |
| [SPARGO](https://events.jspargo.com/ASCO26/CUSTOM/PDF26/leadretrieval2026.pdf#page=2) | Zaključan šablon. Narudžbenica opisuje paket za mobilni uređaj. | Dobiti tehničko uputstvo za konkretan sajam. |
| [Streampoint](https://apidocs.streampoint.com/) | Zaključan šablon. Postoji dokumentacija za njihov opšti REST API. | Tražiti odvojenu dozvolu za očitavanje bedža sa nalogom izlagača. |
| [eShow eConnect](https://goeshow.com/econnect/) | Zaključan šablon. Potvrđen je proizvod za očitavanje. | Tražiti protokol za spoljnog dobavljača, dozvolu i testni bedž. |

[Expo Pass](https://support.expopass.com/en/articles/9005189-expo-pass-lead-retrieval-and-api-kits) izričito isključuje spoljne API pakete za skeniranje. Uklonjen iz ponuđenih integracija. Za drugi krug razmotriti [ExpoBadge](https://www.expobadge.com/) koji poziva izlagače da zatraže primer i paket.

## Kako se izvršava jedan sken

Kenvue je razdvojio pretragu na serveru i čitanje polja iz samog teksta. U ranijim projektima Emirates i Sika pregledane su odvojene funkcije za barcode, CSV i pozive dobavljaču. U Booth2Lead koriste se zajednički profil i izvoz. Stari ključevi, primeri stvarnih posetilaca i izvorni kod klijenata ostaju van dokumentacije.

1. Na odobrenom kiosku potvrđen sken prvo ide u IndexedDB. Server čuva zaštićeni original vezan za UUID pre obrade. Novi pokušaj koristi isti zapis.
2. U `code/badge-hooks.php` vezati klasu za konkretan identifikator. Podrazumevani `beforeScan` i `afterScan` prosleđuju vrednost bez promene. U njima ne pozivati mrežu, ne upisivati fajlove i ne ponavljati naplativ upit.
3. `beforeScan` prima radnu kopiju teksta i može da proveri ili prilagodi format. Check format ovde radi proveru bez izdvajanja kontakta ili poziva dobavljaču. Podaci skena nikad ne biraju adresu servera.
4. Lokalni dekoder ili adapter za tačno određenog dobavljača vraća zapis. `afterScan` obrađuje uspešan rezultat pre zajedničke provere i mapiranja polja. U slučaju greške ostaje original i razlog neuspeha. Nema automatskog slanja drugom dobavljaču.
5. Lažni transport za testove u `test/test-badges.php` proverava metodu, URL, zaglavlja, polja i greške. `test/test-badge-kits.php` pokriva zaključane šablone. `test/verify-scan-backups.py` proverava editor, prekid veze i potvrdu originalnog skena.

## Aktivacija

Zatražiti kit, uzorak odgovora, testni bedž, cenu po uređaju ili upitu, uslove ponavljanja i dozvolu naknadnog slanja. Uporediti tačan ugovor. Za HTTPS POST sa JSON telom administrator postavlja privatni `badge-kits.json` u folder koji određuje promenljiva `B2L_PRIVATE_DIR`. Testni primer sa nepostojećim domenom sledi.

```json
{"spargo":{
  "approved":false,
  "endpoint":"https://example.invalid/lookup",
  "host":"example.invalid",
  "request":{"barcode":"code","event":"eventId","token":"apiKey"},
  "response":{"first":"data.0.firstName","last":"data.0.lastName","email":"data.0.email","company":"data.0.company","badge_id":"data.0.id"}
}}
```

Odobriti samo provereni profil. Ako licenca zahteva drugi format, autentikaciju ili protokol, proširiti adapter uz test pre odobrenja. Promena mape zahteva ponovnu potvrdu podešavanja. Klijent bira sajam i dobavljača, unosi dobijene ključeve u editoru, proverava format i posebno potvrđuje probni upit koji može biti naplativ. Ključevi i pravi skenovi ne pripadaju repozitorijumu. Pre rada testirati dva ekrana, gubitak veze, obnovu, izvoz i sprečavanje ponovne naplate. Ako ishod poziva nije poznat, prvo proveriti portal dobavljača.
