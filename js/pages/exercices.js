import { h, bouton, carres, pluriel } from '../dom.js';
import { D, enregistrer, journalDe } from '../donnees.js';
import { etat, NIVEAUX, MAX_OUVERTS } from '../progres.js';
import { nomTon, cycle, decalage, normaliser } from '../musique.js';
import { lireFichier } from '../mscz.js';
import { numeroter, dessiner } from '../partition.js';
import { moyenneAigue } from './entrainement.js';

const STYLES = ['Jazz', 'Latin', 'Rag et stride', 'Autre'];
let edition = false;
export const occupee = () => edition;
export function quitter() { edition = false; }

export function afficher(el, [quoi, id]) {
  edition = false;
  if (quoi === 'ajouter') return ajouter(el);
  if (quoi === 'modifier') { const ex = D.exercices.find((e) => e.id === id); if (ex) return formulaire(el, ex, []); }
  liste(el);
}
const ouverts = () => D.exercices.filter((e) => e.ouvert && !etat(e, journalDe(e.id)).valide);

function liste(el) {
  const l = D.exercices.map((e) => ({ e, et: etat(e, journalDe(e.id)) })).sort((a, b) => a.e.cree - b.e.cree);
  const ouv = l.filter((x) => x.e.ouvert && !x.et.valide), res = l.filter((x) => !x.e.ouvert && !x.et.valide), val = l.filter((x) => x.et.valide);
  const refaire = () => { el.replaceChildren(); liste(el); };
  const ligne = ({ e, et }) => h('li', {},
    h('div', { classe: 'nom' }, h('a', { href: '#entrainement/' + e.id }, e.nom), h('span', {}, e.style + ' · ' + (et.valide || et.tons[0].valide ? et.nbValides + ' tonalités sur 12' : NIVEAUX[et.niveau]))),
    carres(et.niveau, 5, 'Niveau ' + et.niveau + ' sur 5 : ' + NIVEAUX[et.niveau]),
    h('div', { classe: 'rangee' },
      !et.valide && (e.ouvert ? bouton('Mettre en réserve', async () => { await enregistrer('exercices', { ...e, ouvert: false }); refaire(); }, 'lien')
        : bouton('Ouvrir', async () => { if (ouverts().length >= MAX_OUVERTS) { avis.textContent = 'Tu as déjà ' + MAX_OUVERTS + ' exercices ouverts. Termines-en un, ou mets-en un en réserve.'; avis.scrollIntoView({ block: 'center' }); return; } await enregistrer('exercices', { ...e, ouvert: true }); refaire(); }, 'petit')),
      h('a', { href: '#exercices/modifier/' + e.id }, 'Modifier')));
  const avis = h('p', { classe: 'avis', role: 'status' });
  const bloc = (titre, x, vide) => [h('h2', {}, titre), x.length ? h('ul', { classe: 'liste' }, x.map(ligne)) : h('p', {}, vide)];
  el.append(h('div', { classe: 'entete' }, h('h1', {}, 'Exercices'), h('a', { classe: 'bouton', href: '#exercices/ajouter' }, 'Ajouter un exercice')), avis,
    ...bloc(`Ouverts, ${ouv.length} sur ${MAX_OUVERTS}`, ouv, 'Ouvre un exercice de ta réserve pour commencer.'),
    ...bloc('En réserve', res, 'Ta réserve est vide.'), ...(val.length ? bloc('Validés', val, '') : []));
}

function ajouter(el) {
  const erreur = h('p', { classe: 'avis', role: 'alert' });
  const lire = async (f) => {
    if (!f) return; erreur.textContent = '';
    try {
      const { partition, avis } = await lireFichier(f);
      const t = partition.titre && !/^(partition sans titre|untitled)/i.test(partition.titre) ? partition.titre : f.name.replace(/\.(mscz|mscx)$/i, '').replace(/[_]+/g, ' ');
      formulaire(el, { nom: t, style: 'Jazz', partition: numeroter(partition), armure: normaliser(partition.armure), mode: 'majeur', depart: 60, vise: 100, libre: partition.mainVide, swing: false, lien: '' }, avis);
    } catch (e) { erreur.textContent = /not supported|decod|Invalid/i.test(e.message) ? 'Ce fichier est illisible. Dépose un fichier MuseScore (.mscz).' : e.message; }
  };
  const champ = h('input', { type: 'file', accept: '.mscz,.mscx', id: 'fichier', onchange: (e) => lire(e.target.files[0]) });
  const zone = h('label', { classe: 'depot', for: 'fichier' }, h('strong', {}, 'Dépose ton fichier MuseScore'), h('span', {}, 'ou clique pour le choisir. Écris-le dans une seule tonalité, l\'application fait les 11 autres.'), champ);
  for (const n of ['dragover', 'dragenter']) zone.addEventListener(n, (e) => { e.preventDefault(); zone.classList.add('dessus'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dessus'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('dessus'); lire(e.dataTransfer.files[0]); });
  el.replaceChildren(h('h1', {}, 'Ajouter un exercice'), erreur, zone, h('p', {}, h('a', { href: '#exercices' }, 'Retour aux exercices')));
}

function formulaire(el, ex, avis) {
  edition = true;
  const neuf = !ex.id, f = {}, etatEx = neuf ? null : etat(ex, journalDe(ex.id)), fige = !neuf && etatEx.essais > 0;
  let q = ex.armure;
  const c = (cle, texte, entree, aide) => { f[cle] = entree; entree.id = 'c-' + cle; return h('div', { classe: 'champ' }, h('label', { for: entree.id }, texte), entree, aide && h('small', {}, aide)); };
  const case_ = (cle, texte, aide) => { f[cle] = h('input', { type: 'checkbox', checked: !!ex[cle] }); return h('label', { classe: 'case-a-cocher' }, f[cle], h('span', {}, texte, aide && h('small', {}, aide))); };
  const nombre = (cle) => h('input', { type: 'number', min: '30', max: '300', value: String(ex[cle]) });
  const sel = (l, v, p = {}) => h('select', p, l.map(([a, b]) => h('option', { value: String(a), selected: String(a) === String(v) }, b)));
  const apercu = h('div', { classe: 'panneau partition' }), choix = h('div', { classe: 'tons', role: 'group', 'aria-label': 'Voir dans une autre tonalité' });
  const tons = () => (f.mode ? f.mode.value : ex.mode);
  const origine = () => (f.armure ? +f.armure.value : ex.armure);
  async function voir() {
    choix.replaceChildren(...cycle(origine()).map((k) => bouton(nomTon(k, tons()), () => { q = k; voir(); }, 'bascule', { 'aria-pressed': String(k === q) })));
    const voulu = q;
    try { const svg = await dessiner(ex.partition, q, decalage(origine(), q, moyenneAigue(ex.partition)), Math.max(320, apercu.clientWidth - 48), 66); if (voulu === q) { const b = h('div', { classe: 'feuille' }); b.innerHTML = svg; apercu.replaceChildren(b); } }
    catch (e) { apercu.replaceChildren(h('p', { classe: 'attente' }, e.message)); }
  }
  const optionsTon = () => cycle(0).sort((a, b) => a - b).map((k) => [k, nomTon(k, tons())]);
  const erreur = h('p', { classe: 'avis', role: 'alert' });
  const lire = () => ({ ...ex, nom: f.nom.value.trim(), style: f.style.value, armure: origine(), mode: f.mode.value, depart: Math.round(+f.depart.value), vise: Math.round(+f.vise.value), swing: f.swing.checked, libre: f.libre.checked, lien: f.lien.value.trim() });
  const verifier = (o) => {
    if (!o.nom) return ['Donne un nom à ton exercice.', f.nom];
    if (!(o.depart >= 30 && o.depart <= 300)) return ['Le tempo de départ doit être entre 30 et 300.', f.depart];
    if (!(o.vise >= o.depart && o.vise <= 300)) return ['Le tempo visé doit être au moins égal au tempo de départ.', f.vise];
    if (o.lien && !/^https?:\/\//i.test(o.lien)) return ['Le lien doit commencer par https://', f.lien];
    return null;
  };
  const garder = async (ouvrir) => {
    const o = lire(), pb = verifier(o);
    if (pb) { erreur.textContent = pb[0]; pb[1].focus(); return; }
    if (neuf) o.ouvert = ouvrir;
    edition = false; const e = await enregistrer('exercices', o);
    location.hash = neuf && ouvrir ? 'entrainement/' + e.id : 'exercices';
  };
  const place = ouverts().length < MAX_OUVERTS;
  el.replaceChildren(h('h1', {}, neuf ? 'Nouvel exercice' : 'Modifier'), avis.length ? h('div', { classe: 'avis' }, avis.map((a) => h('p', {}, a))) : '', choix, apercu,
    h('form', { onsubmit: (e) => { e.preventDefault(); garder(place); } },
      c('nom', 'Nom', h('input', { type: 'text', value: ex.nom, maxlength: '80' })), c('style', 'Style', sel(STYLES.map((s) => [s, s]), ex.style)),
      c('depart', 'Tempo de départ', nombre('depart'), 'Assez lent pour jouer proprement.'), c('vise', 'Tempo visé', nombre('vise')),
      c('armure', 'Tonalité du fichier', sel(optionsTon(), ex.armure, { disabled: fige, onchange: () => { q = origine(); voir(); } }), fige ? 'Fixée depuis ton premier essai.' : 'Lue dans l\'armure. Corrige-la si besoin.'),
      c('mode', 'Mode', sel([['majeur', 'Majeur'], ['mineur', 'Mineur']], ex.mode, { onchange: () => { const v = f.armure.value; f.armure.replaceChildren(...optionsTon().map(([a, b]) => h('option', { value: String(a), selected: String(a) === v }, b))); voir(); } })),
      c('lien', 'Lien vers la source', h('input', { type: 'url', value: ex.lien, placeholder: 'https://' }), 'Vidéo ou page où tu l\'as trouvé. Facultatif.'),
      h('div', { classe: 'champ' }, case_('swing', 'Croches swing'), case_('libre', 'L\'autre main est libre', 'Elle joue ce qu\'elle veut, rien n\'est vérifié de ce côté.')),
      erreur,
      h('div', { classe: 'rangee' }, h('button', { type: 'submit', classe: 'principal' }, neuf ? (place ? 'Ajouter et ouvrir' : 'Ajouter à la réserve') : 'Enregistrer'),
        neuf && place && bouton('Ajouter à la réserve', () => garder(false), 'second'), h('a', { href: '#exercices' }, 'Annuler'),
        !neuf && bouton('Supprimer', async (e) => { const b = e.currentTarget; if (b.dataset.sur) { edition = false; await enregistrer('exercices', { ...ex, supprime: true }); location.hash = 'exercices'; } else { b.dataset.sur = 1; b.textContent = 'Confirmer la suppression'; } }, 'lien danger'))));
  voir();
}
