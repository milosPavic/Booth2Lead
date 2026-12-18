# Booth2Lead · Razvoj

- [Plan razvoja](ROADMAP.md) sadrži funkcije, radne predloge paketa i plan javnog sajta.
- [Podešavanja](settings.php) određuju lokacije radnih i testnih podataka u odnosu na koren projekta i ograničenje dubine kolekcija.
- [Lokalni ruter](router.php) isključuje ovaj folder iz pristupa preko PHP razvojnog servera. Koristi pokretače iz korena projekta i foldera test. Apache koristi lokalni `.htaccess`. Na drugim serverima izuzmi `/devp/` iz javnog pristupa.

| Namena | Adresa | Podaci |
| --- | --- | --- |
| Editor i PWA | http://127.0.0.1:8765/ | `data/` |
| Probni editor i PWA | http://127.0.0.1:8768/ | `test/data/` |

Pokretač testnog servera postavlja `B2L_TEST=1`. Vrednost važi samo za lokalni razvojni server. Ključeve i lozinke čuvaj van web korena, kroz promenljive okruženja servera.

| Promenljiva | Namena |
| --- | --- |
| `B2L_ADMIN_HASH` | Lozinka za administraciju u obliku heša za PHP password_verify |
| `B2L_SHOW` | Sajam na namenskom hostu PWA |
| `B2L_PWA_URL` | Adresa aplikacije za posetioce |
| `B2L_PUBLIC_URL` | Javna HTTPS adresa za privatne linkove i prijavu telefonom |
| `B2L_MAIL_FROM` | Adresa sa koje se šalju poruke |
| `B2L_BADGE_KEY` | Ključ za čuvanje pristupnih podataka Badge API |

[Pokretanje i postavljanje](../../README.md) · [Testiranje](../../test/README.md)
