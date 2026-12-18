# Lokalna proba

1. Na Windowsu pokreni `Start-Test.cmd` iz ovog foldera. Otvori [testni editor](http://127.0.0.1:8768/) ili [testnu PWA](http://127.0.0.1:8768/pwa/). Editor nosi oznaku **TEST**. Za kraj zatvori prozor probnog servera.
2. Za automatske provere iz korena projekta pokreni `python test/run.py`. Potrebni su Python 3, Node.js i PHP iz sistemske putanje. Provere koriste demo sajam Milan kao polaznu tačku i prave probne sajmove sa novim identifikatorima.
3. Proveri da se posle 60 sekundi mirovanja pojavi **Touch to continue**. Dodir treba da ga skloni. Posle ukupno 120 sekundi bez dodira korpa i kontakt moraju biti prazni. Za probu vizitkarte koristi link koji ispiše `test-card.py` i otvori **Preview**.

Za proveru kolekcija otvori link koji ispiše `test-collections.py`. Označi slike, promeni granu i osveži editor. Prevuci Seating u Lighting, pa na donju ivicu Furniture. Proveri da su sve potkolekcije prešle zajedno. Vrati Seating u Furniture. U **Preview** otvori Furniture, zatim Seating i Armchairs. Proveri da Media i Products zadrže izbor kada obe kartice imaju sadržaj te grane.

Oba servera koriste isti `code/`. Baza, fajlovi i ključevi za test čuvaju se u `test/data/`, a PWA na drugom portu ima poseban keš i lokalni red za slanje. Pokretač testnog servera isključuje PHP mail i cURL i ne koristi adrese i ključeve radnog servera. Koristi izmišljene kontakte. Za automatizovane provere uvek pokreni priloženi testni server. Promena broja porta sama po sebi ne bira testnu bazu.
