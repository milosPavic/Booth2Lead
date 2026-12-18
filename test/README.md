# Lokalna proba

1. Na Windowsu pokreni `Start-Test.cmd` iz ovog foldera. Otvori [testni editor](http://127.0.0.1:8768/studio.php) ili [testnu PWA](http://127.0.0.1:8768/pwa/). Editor nosi oznaku **TEST**. Prilikom prve posete napravi vlasnika testnog prostora sa izmišljenim podacima. Lozinka radnog editora ostaje odvojena. Za kraj zatvori prozor probnog servera.
2. Za automatske provere iz korena projekta pokreni `python test/run.py`. Potrebni su Python 3, Node.js i PHP iz sistemske putanje. Provere koriste demo sajam Milan kao polaznu tačku i prave probne sajmove sa novim identifikatorima.
3. Proveri da se posle 60 sekundi mirovanja pojavi **Touch to continue**. Dodir treba da ga skloni. Posle ukupno 120 sekundi bez dodira korpa i kontakt moraju biti prazni. Za probu vizitkarte koristi link koji ispiše `test-card.py` i otvori **Preview**.

Za proveru kolekcija otvori link koji ispiše `test-collections.py`. Označi slike, promeni granu i osveži editor. Prevuci Seating u Lighting, pa na donju ivicu Furniture. Proveri da su sve potkolekcije prešle zajedno. Vrati Seating u Furniture. U **Preview** otvori Furniture, zatim Seating i Armchairs. Proveri da Media i Products zadrže izbor kada obe kartice imaju sadržaj te grane.

Oba servera koriste isti `code/`. Testni server koristi bazu `booth2lead_test`. Fajlovi, privatna konfiguracija i podaci za automatsku prijavu testova (`runner.json`) čuvaju se u `test/data/`, a PWA na drugom portu ima poseban keš i lokalni red za slanje. Pokretač testnog servera isključuje PHP mail i cURL i ne koristi adrese i ključeve radnog servera. Koristi izmišljene kontakte. Za automatizovane provere uvek pokreni priloženi testni server. Promena broja porta sama po sebi ne bira testnu bazu.

Za proveru dva hosta koristi testni server na 8768 i dodatni proces iz korena projekta u posebnom PowerShell prozoru. Otvori samo testni režim i koristi testne podatke.

```powershell
$env:B2L_TEST='1'
$env:B2L_VISITOR_ONLY='1'
php -d disable_functions=mail,curl_init -S 127.0.0.1:8772 -t code code/devp/router.php
```

Pokreni `python test/verify-visitor-host.py` iz korena projekta. Provera koristi dva sajma, po dva uređaja i ponovnu isporuku istih kontakata.

Pokreni `node test/test-display-url.cjs` za proveru URL-a i kolačića pri pokretanju bez mreže. U stvarnom pregledaču otvori `/pwa/` na testnom serveru. Odobreni ekran dobija adresu `/pwa/#UUID`. Otvaranje osnovne adrese u istom profilu treba da vrati istu oznaku. Kopija linka u novom profilu mora da otvori unos koda. Za proveru tableta koristi testni HTTPS host.
