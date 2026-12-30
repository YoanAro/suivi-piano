# Suivi piano

Application web pour suivre sa progression au piano : exercices écrits dans MuseScore et transposés dans les 12 tonalités, écoute du clavier MIDI, standards, progrès.

Site : https://yoanaro.github.io/suivi-piano/ (Chrome)

- Aucune donnée personnelle ici : elles restent dans le navigateur et dans un dossier choisi par l'utilisateur (`catalogue.json` et un `journal-AAAA.json` par an, lisibles sans l'application).
- Aucune étape de construction : du HTML, du CSS et des modules JavaScript.
- À chaque version : changer `js/version.js` **et** `CACHE` dans `sw.js`.
- Tests : `node tests/calculs.test.mjs`

| Fichier | Rôle |
|---|---|
| `js/mscz.js` | Lit un fichier MuseScore |
| `js/musique.js`, `js/partition.js` | Transposent et dessinent la partition |
| `js/jeu.js` | Compare ce qui est joué à ce qui est attendu |
| `js/progres.js` | Calcule niveaux, séance et étapes à partir du journal |
| `js/donnees.js` | Enregistre, sauvegarde, restaure |
| `js/pages/` | Les écrans |

Licences des composants : Verovio 6.5.0 (LGPL-3.0, voir `verovio/COPYING.LESSER`, source : https://github.com/rism-digital/verovio), Barlow Condensed (SIL OFL, voir `polices/LICENCE.txt`).
