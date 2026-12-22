# Kenen biisi?

Suomenkielinen seurapeli 3–20 pelaajalle. Pelaa yhdellä laitteella tai omilla puhelimilla.

[Pelaa selaimessa](https://miikapeee.github.io/biisipeli/)

1. Lisää pelaajat ja valitse kierrosmäärä ja kategoriapaketit.
2. Anna jokaisen kirjoittaa oma biisi salassa.
3. Kopioi kappaleen hakuteksti ja soita kappale itse valitsemassasi musiikkisovelluksessa. Ajastin ei ohjaa toistoa.
4. Arvatkaa kappaleiden valitsijat yksi kerrallaan tai koko kierros kerralla.
5. Paljastakaa vastaukset ja katsokaa pisteet.

Keskeneräinen yhden laitteen peli tallentuu tähän selaimeen. Tulos- ja porukkahistoria on oletuksena pois päältä. Voit sallia viimeisten viiden porukan ja kymmenen pelin tulosten tallennuksen. [Tietosuoja ja omat tiedot](https://miikapeee.github.io/biisipeli/tietosuoja.html) -sivulla voit myös poistaa historian tai tyhjentää paikalliset pelitiedot. Sulje ensin huone ja muut pelivälilehdet.

## Moninpeli

1. Valitse **Luo moninpeli**. Asetuksissa voit myös jättäytyä itse pois arvauksista.
2. Kaverit skannaavat QR-koodin tai avaavat **Liity peliin** ja kirjoittavat kuusinumeroisen koodin. Pelaajat tarvitsevat omat selaimet ja internetyhteyden. Saman selaimen välilehdet jakavat pelaajatunnisteen.
3. Halutessasi avaa **Yhteinen näyttö** erillisessä selaimessa. Hyväksy pyynnöt ja käynnistä kierros. Huone lukitaan pelin alkaessa.
4. Isäntä käynnistää musiikin itse. Kuuntelun ajastin on vapaaehtoinen. Oletusarvoisesti vain isännän painallus päättää kuuntelun. Kuunteluun tarvitaan vähintään kolme biisiä. Ohitettua biisiä ei pisteytetä.
5. Palaa katkenneeseen peliin samasta selaimesta. Jos isäntä on ollut poissa vähintään 90 sekuntia, pelaaja voi ottaa isännyyden. Sulje huone vasta kun kaikki ovat nähneet tulokset.

### Pelin asetukset

Valitse pikapeli, normaali peli tai bileilta. Omat suosikit tallentuvat selaimeen. Automaattinen eteneminen odottaa normaalisti kaikkien vastauksia. Isännän pelisivun pitää olla näkyvissä, jotta automatiikka voi edetä. Voit keskeyttää pelin tai muuttaa sen tahtia kesken kierroksen valikosta Pelaajat ja asetukset. Kuuntelusta siirrytään automaattisesti vain, jos asetus on päällä ja ajastin on käynnistetty käsin.

Arvaa myös oman biisisi kohdalla, jos peli pyytää. Vastausta ei näytetä eikä lasketa mukaan. Tasapelin ratkaisussa kaikki osallistuvat ja kärkiryhmä saa yhden pisteen oikeasta vastauksesta ilman bonuksia. Uusinta säilyttää huoneen ja osallistujat, mutta nollaa edellisen pelin tulokset.

### Palvelun käyttöönotto

Käytä erillistä tyhjää Supabase Free -projektia. Ota anonyymit kirjautumiset käyttöön ja suorita [setup.sql](supabase/setup.sql) kerran SQL Editorissa. Suorita sitten [upgrade-v2.sql](supabase/upgrade-v2.sql) ja lopuksi [privacy.sql](supabase/privacy.sql). V2-versiosta päivitettäessä riittää privacy.sql. Älä aja aiemman version päivitystä sen jälkeen. Asennus luo oman skeeman, pelifunktion, Realtime-ilmoitukset ja pg_cron-siivouksen. Aseta config.js-tiedostoon projektin URL ja vain julkinen sb_publishable_-avain. Salaista avainta ei tarvita.

Moninpelissä Supabase käsittelee nimimerkit, valinnat, äänet ja pisteet. Asiakas saa vain oman näkymänsä pelitilasta. Realtime jakaa vain muutostiedon. Julkinen avain ei anna oikeutta lukea yksityisiä tauluja. Palvelun hallinnoijalla on tietokantaan ylläpito-oikeudet. Käytä nimimerkkejä ja pidä liittyjien hyväksyntä päällä.

### Tietosuoja ja siivouksen tarkistus

**Käytä privacy.sql-tiedostoa ainoastaan tälle pelille varatussa projektissa.** Se poistaa välittömästi vanhoja anonyymejä käyttäjiä ja istuntoja, myös vanhojen testien ja kesken jääneiden kirjautumisten tunnukset. Tilit, joilla on vielä huone tai jäsenyys, sekä tavalliset tilit säilyvät. Aiemmin myönnetty JWT voi olla voimassa vanhenemiseensa asti, joten pelin rajapinta tarkistaa tunnuksen tietokannasta.

Isännän sulkiessa huoneen sen pelitiedot poistuvat heti. Muut huoneet vanhenevat kahden tunnin toimettomuuden tai 12 tunnin kokonaiskeston jälkeen. Ajastus tarkistaa tilanteen 15 minuutin välein. Viimeisen huoneen poistosta odotetaan vähintään 15 minuuttia ennen tilin poistoa. Ilman huonetta jääneen tunnuksen suoja-aika on tunti. Yritysrajoitusten aikaleimat siivotaan tunnin ja tämän työn suoritushistoria vuorokauden jälkeen. Keskeytynyt projekti voi viivästyttää poistoa.

Tarkista [privacy-status.sql](supabase/privacy-status.sql) SQL Editorissa. Kysely on vain lukuun. Ajastuksen tulee olla käytössä ja ensimmäisen valmistuneen ajon tilan `succeeded`. Poistoa odottavien määrä voi kasvaa tarkistusten välillä. Jos luku ei laske, katso työn `biisipeli-cleanup` suoritusloki Supabasen Cron-näkymässä. Poisto ei koske erillisiä palvelulokeja tai varmuuskopioita. [Authin erillisen lokikopion](https://supabase.com/docs/guides/auth/audit-logs) kirjoitus tietokantaan voidaan kytkeä pois.

Ylläpitäjän tulee arvioida käsittelyperuste sekä täydentää ylläpitäjän nimi ja yksityinen yhteyskanava tietosuojasivulle ennen laajempaa jakelua. Julkinen Issues on vain yleiseen keskusteluun. Tarkista myös projektin alue, tietojenkäsittelyehdot ja mahdolliset siirrot. Pelin järjestäminen ja väärinkäytösten ehkäisy ovat suunnitellun oikeutetun edun tavoitteet. Nimimerkit ja lyhytikäinen tunniste yhdistävät vuorot ja mahdollistavat yhteyden palauttamisen. Yksityisyyden riskejä ovat etenkin tunnistaminen pienessä ryhmässä, kutsulinkin jakaminen ja yhteiskäyttöinen selain. Suojaa pelaajia hyväksymällä liittyjät, rajaamalla huoneen kestoa ja välttämällä oikeita nimiä. Harkitse erillistä pääsyn rajausta, jos pelin on tarkoitus pysyä yksityisenä.

Free-tasolla projekti voi mennä tauolle vähäisen käytön jälkeen. Palauta projekti Supabasen hallintapaneelista. Musiikki ja yhden laitteen peli eivät käytä Supabasea.

### Testaus

Kehitystestejä varten asenna erikseen @electric-sql/pglite 0.6.4 ja Playwright sekä Chrome. Suorita projektin juuresta:

    node tests/privacy.cjs
    node tests/local.cjs
    node tests/db.cjs
    node tests/scale.cjs
    node tests/browser.cjs
    node tests/browser.cjs all

Paikallinen tietokantatesti korvaa käyttäjäistunnot testitunnisteilla. Valitsimella auto testataan oletusautomaatiota. Paikallinen testi ei asenna pg_cronia eikä Realtime-julkaisua. Testaa erikseen Supabasella lisäämällä selaintestin loppuun live. Se luo neljä anonyymiä testitunnistetta sekä testihuoneen ja sulkee huoneen onnistuneen testin päätteeksi.

Selainkirjastot on tallennettu paikallisesti vendor-kansioon. Käytössä ovat @supabase/supabase-js 2.121.0 ja qrcode-generator 2.0.4 (MIT).

## Kehitys

Avaa index.html selaimessa tai tarjoile hakemisto paikallisella HTTP-palvelimella. Sivusto käyttää tavallista JavaScriptiä ilman käännösvaihetta. Aja pisteytystestit komennolla `node --test game.test.js`.

GitHub Pages julkaisee gh-pages-haaran juuren. Muuta sw.js:n välimuistin versionumeroa aina kun päivität tiedostoja. Testaa ennen julkaisua ja päivitä gh-pages samaan commitiin kuin main. Offline-käyttö vaatii ensin onnistuneen latauksen HTTPS-osoitteesta ja selaimen tuen. Musiikki toistetaan erikseen.
