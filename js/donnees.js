// Données : un catalogue (exercices, morceaux, réglages) et un journal qui ne s'efface jamais.
// Gardées dans le navigateur, et copiées automatiquement dans un dossier choisi par l'utilisateur.
export const FORMAT = 1;
let base;
const promesse = (r) => new Promise((ok, non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
const fin = (t) => new Promise((ok, non) => { t.oncomplete = () => ok(); t.onerror = () => non(t.error); t.onabort = () => non(t.error); });

export const D = { exercices: [], morceaux: [], reglages: {}, journal: [], copie: { etat: 'aucune', nom: '', erreur: '' } };
const ecoutes = new Set();
export const surChangement = (f) => { ecoutes.add(f); return () => ecoutes.delete(f); };
const prevenir = (quoi) => ecoutes.forEach((f) => f(quoi));
export const identifiant = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function ouvrir() {
  const r = indexedDB.open('suivi-piano', 1);
  r.onupgradeneeded = () => {
    const b = r.result;
    b.createObjectStore('exercices', { keyPath: 'id' }); b.createObjectStore('morceaux', { keyPath: 'id' });
    b.createObjectStore('journal', { keyPath: 'id' }); b.createObjectStore('cles');
  };
  base = await promesse(r);
  const t = base.transaction(['exercices', 'morceaux', 'journal', 'cles']);
  const [ex, mo, jo, re] = await Promise.all([promesse(t.objectStore('exercices').getAll()), promesse(t.objectStore('morceaux').getAll()), promesse(t.objectStore('journal').getAll()), promesse(t.objectStore('cles').get('reglages'))]);
  D.exercices = ex.filter((e) => !e.supprime); D.morceaux = mo.filter((e) => !e.supprime);
  D.corbeille = { exercices: ex.filter((e) => e.supprime), morceaux: mo.filter((e) => e.supprime) };
  D.journal = jo.sort((a, b) => a.t - b.t);
  D.reglages = re || {};
  return !!re;
}
async function ecrire(magasin, valeur, cle) {
  const t = base.transaction(magasin, 'readwrite');
  if (cle === undefined) t.objectStore(magasin).put(valeur); else t.objectStore(magasin).put(valeur, cle);
  await fin(t);
}
const lireCle = (cle) => promesse(base.transaction('cles').objectStore('cles').get(cle));

export async function noter(e) {
  const evt = { id: identifiant(), t: Date.now(), ...e };
  await ecrire('journal', evt); D.journal.push(evt); prevenir('journal'); planifierCopie(); return evt;
}
export async function enregistrer(genre, objet, maj) {
  const o = { ...objet, id: objet.id || identifiant(), maj: maj ?? Date.now() };
  o.cree ??= o.maj;
  await ecrire(genre, o);
  const i = D[genre].findIndex((x) => x.id === o.id);
  if (o.supprime) { if (i >= 0) D[genre].splice(i, 1); D.corbeille[genre] = [...D.corbeille[genre].filter((x) => x.id !== o.id), o]; }
  else { D.corbeille[genre] = D.corbeille[genre].filter((x) => x.id !== o.id); if (i >= 0) D[genre][i] = o; else D[genre].push(o); }
  prevenir(genre); planifierCopie(); return o;
}
export async function regler(r) { D.reglages = { ...D.reglages, ...r, maj: Date.now() }; await ecrire('cles', D.reglages, 'reglages'); prevenir('reglages'); planifierCopie(); }
export const journalDe = (id) => D.journal.filter((e) => e.sur === id);

// --- Copie de sauvegarde ---
const catalogue = () => ({ format: FORMAT, application: 'suivi-piano', exercices: [...D.exercices, ...D.corbeille.exercices], morceaux: [...D.morceaux, ...D.corbeille.morceaux], reglages: D.reglages });
export const toutExporter = () => ({ ...catalogue(), date: new Date().toISOString(), journal: D.journal });
let dossier = null, minuterie = null, enCours = Promise.resolve();
const ecrits = {};

async function ecrireFichier(nom, texte) {
  if (ecrits[nom] === texte) return;
  const f = await dossier.getFileHandle(nom, { create: true });
  const w = await f.createWritable(); await w.write(texte); await w.close();
  if ((await (await f.getFile()).text()) !== texte) throw new Error('relecture différente');
  ecrits[nom] = texte;
}
async function copier() {
  if (!dossier) return;
  try {
    await ecrireFichier('catalogue.json', JSON.stringify(catalogue(), null, 1));
    const annees = {};
    for (const e of D.journal) (annees[new Date(e.t).getFullYear()] ??= []).push(e);
    for (const [a, l] of Object.entries(annees)) await ecrireFichier(`journal-${a}.json`, '[\n' + l.map((e) => JSON.stringify(e)).join(',\n') + '\n]');
    changerCopie({ etat: 'ok', date: Date.now(), erreur: '' });
  } catch (e) { changerCopie({ etat: e.name === 'NotAllowedError' ? 'pause' : 'erreur', erreur: e.message }); }
}
function changerCopie(c) { D.copie = { ...D.copie, ...c }; prevenir('copie'); }
function planifierCopie() { if (!dossier) return; clearTimeout(minuterie); minuterie = setTimeout(copierMaintenant, 1500); }
export function copierMaintenant() { clearTimeout(minuterie); enCours = enCours.then(copier); return enCours; }

// Fusionne une sauvegarde avec ce qui est déjà là : rien n'est perdu, le plus récent l'emporte.
export async function fusionner(s) {
  if (s.format > FORMAT) throw new Error("Cette sauvegarde vient d'une version plus récente de l'application.");
  const bilan = { exercices: 0, morceaux: 0, journal: 0 };
  for (const genre of ['exercices', 'morceaux']) {
    const ici = new Map([...D[genre], ...D.corbeille[genre]].map((x) => [x.id, x]));
    const t = base.transaction(genre, 'readwrite');
    for (const x of s[genre] || []) if (x && x.id && (!ici.has(x.id) || (ici.get(x.id).maj || 0) < (x.maj || 0))) { t.objectStore(genre).put(x); bilan[genre]++; }
    await fin(t);
  }
  const connus = new Set(D.journal.map((e) => e.id)), t = base.transaction('journal', 'readwrite');
  for (const e of s.journal || []) if (e && e.id && e.t && !connus.has(e.id)) { t.objectStore('journal').put(e); bilan.journal++; }
  await fin(t);
  if (s.reglages && (s.reglages.maj || 0) > (D.reglages.maj || 0)) await ecrire('cles', s.reglages, 'reglages');
  base.close(); await ouvrir(); prevenir('tout');
  return bilan;
}
async function lireDossier(d) {
  const s = { format: 1, exercices: [], morceaux: [], journal: [] };
  let trouve = false;
  for await (const [nom, f] of d.entries()) {
    if (f.kind !== 'file' || !/^(catalogue|journal-\d{4})\.json$/.test(nom)) continue;
    const c = JSON.parse(await (await f.getFile()).text()); trouve = true;
    if (nom === 'catalogue.json') { if (c.application !== 'suivi-piano') throw new Error('Le fichier catalogue.json de ce dossier vient d\'une autre application.'); Object.assign(s, c); } else s.journal.push(...c);
  }
  return trouve ? s : null;
}
export async function choisirDossier() {
  if (!window.showDirectoryPicker) throw new Error('Ce navigateur ne sait pas écrire dans un dossier. Utilise Chrome.');
  const d = await window.showDirectoryPicker({ mode: 'readwrite', id: 'suivi-piano' });
  const s = await lireDossier(d);
  const bilan = s ? await fusionner(s) : null;
  dossier = d; for (const k in ecrits) delete ecrits[k];
  await ecrire('cles', d, 'dossier'); changerCopie({ nom: d.name });
  await copierMaintenant();
  return bilan;
}
// Au démarrage : reprend le dossier déjà choisi, y compris pendant la page de test.
export async function reprendreCopie(geste) {
  let d = await lireCle('dossier');
  if (!d) { d = await ancienDossier(); if (d) await ecrire('cles', d, 'dossier'); }
  if (!d) return;
  changerCopie({ nom: d.name });
  const p = geste ? await d.requestPermission({ mode: 'readwrite' }) : await d.queryPermission({ mode: 'readwrite' });
  if (p !== 'granted') { changerCopie({ etat: 'pause' }); return; }
  try { const s = await lireDossier(d); if (s) await fusionner(s); } catch (e) { changerCopie({ etat: 'erreur', erreur: e.message }); return; }
  dossier = d; await copierMaintenant();
}
async function ancienDossier() {
  try {
    if (!(await indexedDB.databases()).some((b) => b.name === 'suivi-piano-test')) return null;
    const b = await promesse(indexedDB.open('suivi-piano-test'));
    const d = b.objectStoreNames.contains('cles') ? await promesse(b.transaction('cles').objectStore('cles').get('dossier')) : null;
    b.close(); return d || null;
  } catch (e) { return null; }
}
