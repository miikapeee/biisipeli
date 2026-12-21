# Kenen biisi?

Suomenkielinen seurapeli 3–20 pelaajalle yhdellä laitteella.

[Pelaa selaimessa](https://miikapeee.github.io/biisipeli/)

1. Lisää pelaajat ja valitse kierrosmäärä ja kategoriapaketit.
2. Anna jokaisen kirjoittaa oma biisi salassa.
3. Kopioi kappaleen hakuteksti ja soita kappale itse valitsemassasi musiikkisovelluksessa. Ajastin ei ohjaa toistoa.
4. Arvatkaa kappaleiden valitsijat yksi kerrallaan tai koko kierros kerralla.
5. Paljastakaa vastaukset ja katsokaa pisteet.

Peli tallentaa keskeneräiset valinnat, viimeisimmät porukat, omat kategoriat ja kymmenen pelin tulokset selaimen paikalliseen tallennustilaan. Valinnat piilotetaan käyttöliittymässä. Saman laitteen käyttäjät voivat päästä tietoihin käsiksi selaimen työkaluilla. Sivuston tietojen tyhjentäminen poistaa tallennukset.

## Kehitys

Avaa index.html selaimessa tai tarjoile hakemisto paikallisella HTTP-palvelimella. Sivusto käyttää tavallista JavaScriptiä ilman käännösvaihetta. Aja pisteytystestit komennolla `node --test game.test.js`.

GitHub Pages julkaisee gh-pages-haaran juuren. Muuta sw.js:n välimuistin versionumeroa aina kun päivität tiedostoja. Testaa ennen julkaisua ja päivitä gh-pages samaan commitiin kuin main. Offline-käyttö vaatii ensin onnistuneen latauksen HTTPS-osoitteesta ja selaimen tuen. Musiikki toistetaan erikseen.
