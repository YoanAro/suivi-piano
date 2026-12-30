'use strict';
const VERSION = 'test-4';
const $ = (id) => document.getElementById(id);
const NOMS = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
const resultat = { version: VERSION, navigateur: navigator.userAgent.replace(/^.*(Chrome\/\d+).*$/, '$1') };

// --- Mémoire du navigateur (IndexedDB) ---
const base = new Promise((ok, non) => {
  const r = indexedDB.open('suivi-piano-test', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('cles');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => non(r.error);
});
async function lire(cle) {
  const b = await base;
  return new Promise((ok, non) => { const r = b.transaction('cles').objectStore('cles').get(cle); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
}
async function ecrire(cle, v) {
  const b = await base;
  return new Promise((ok, non) => { const t = b.transaction('cles', 'readwrite'); t.objectStore('cles').put(v, cle); t.oncomplete = ok; t.onerror = () => non(t.error); });
}

function noter(cle, valeur) { resultat[cle] = valeur; afficher(); ecrire('resultat', resultat).catch(() => {}); }
function afficher() { $('rapport').textContent = Object.entries(resultat).map(([k, v]) => k + ' : ' + v).join('\n'); }
function reussi(section) { $(section).classList.add('ok'); }
function dire(id, texte, probleme) { $(id).textContent = texte; $(id).classList.toggle('probleme', !!probleme); }

// --- 1. Clavier MIDI ---
const touches = {};
for (let i = 0; i < 14; i++) {
  const t = document.createElement('b');
  touches[60 + 12 * Math.floor(i / 7) + [0, 2, 4, 5, 7, 9, 11][i % 7]] = t;
  $('clavier').append(t);
}
for (let i = 0; i < 14; i++) {
  if (![0, 1, 3, 4, 5].includes(i % 7)) continue;
  const t = document.createElement('s');
  t.style.left = (i + 1) * 100 / 14 + '%';
  touches[61 + 12 * Math.floor(i / 7) + [0, 2, 4, 5, 7, 9, 11][i % 7]] = t;
  $('clavier').append(t);
}
const LICK = [66, 67, 70, 74, 77, 81, 79, 77, 81, 82, 81, 79, 78, 76, 75, 73, 72];
const X = [216.5, 265.6, 301.3, 336.9, 372.6, 417.2, 461.7, 506.3, 570, 614.6, 659.2, 703.8, 753.5, 798.1, 847.9, 897.7, 966];
let pos = 0, octave = 0, recues = 0, ratees = new Set();
const pluriel = (n) => n + (n > 1 ? ' fausses notes' : ' fausse note');
function dessiner() {
  $('curseur').setAttribute('x', X[Math.min(pos, 16)] - 22);
  $('curseur').style.display = pos < 17 ? '' : 'none';
  $('ratees').replaceChildren(...[...ratees].map((i) => {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', X[i] - 22); r.setAttribute('y', 34); r.setAttribute('width', 44); r.setAttribute('height', 172);
    return r;
  }));
}
function recommencer() { pos = 0; appliquerMiseAJour(); ratees = new Set(); dire('lick-etat', 'Joue ton lick en Fa, à ton rythme. L\'octave est libre.'); dessiner(); }

// Une fausse note compte pour la note attendue, et on passe à la suivante.
// Deux cas à part, pour ne pas décaler toute la phrase :
// la note qu'on vient de rater est rejouée (on l'ignore), ou une note a été sautée.
function noteJouee(n) {
  recues++;
  if (recues === 1) { reussi('t-midi'); noter('clavier', 'notes reçues'); }
  if (pos >= 17) { const t = touches[n - octave]; if (t) t.className = 'joue'; return; }
  if (pos === 0) octave = Math.round((n - LICK[0]) / 12) * 12;
  const m = n - octave, attendue = LICK[pos], touche = touches[m];
  let juste = true;
  if (m === attendue) { pos++; dire('lick-etat', 'Juste.'); }
  else if (pos > 0 && ratees.has(pos - 1) && m === LICK[pos - 1]) dire('lick-etat', 'Correction ignorée, continue.');
  else if (pos < 16 && m === LICK[pos + 1]) { ratees.add(pos); pos += 2; dire('lick-etat', NOMS[attendue % 12] + ' sauté, continue.'); }
  else { juste = false; ratees.add(pos); pos++; dire('lick-etat', NOMS[n % 12] + ' au lieu de ' + NOMS[attendue % 12] + ', continue.'); }
  if (touche) touche.className = juste ? 'joue' : 'faux';
  if (pos >= 17) {
    dire('lick-etat', ratees.size ? 'Terminé : ' + pluriel(ratees.size) + ', en rouge sur la partition.' : 'Terminé, sans erreur.');
    noter('lick', 'terminé, ' + ratees.size + ' fausse(s) note(s)');
  }
  dessiner();
}
function message(e) {
  const [s, n, v] = e.data, type = s & 0xf0;
  if (type === 0x90 && v > 0) noteJouee(n);
  else if (type === 0x80 || (type === 0x90 && v === 0)) { const t = touches[n - octave]; if (t) t.className = ''; }
}
$('rejouer').onclick = recommencer;
$('midi-btn').onclick = async () => {
  if (!navigator.requestMIDIAccess) { dire('midi-etat', 'Ce navigateur ne lit pas les claviers. Ouvre cette page dans Chrome.', true); noter('clavier', 'MIDI absent'); return; }
  try {
    const acces = await navigator.requestMIDIAccess();
    const brancher = () => {
      const entrees = [...acces.inputs.values()];
      entrees.forEach((p) => { p.onmidimessage = message; });
      if (!entrees.length) { dire('midi-etat', 'Chrome est prêt, mais aucun clavier n\'est branché. Vérifie le câble USB et que le Nord est allumé.', true); return; }
      const liste = entrees.map((p) => p.name).join(', ');
      dire('midi-etat', 'Clavier trouvé : ' + liste);
      noter('appareil', liste);
      $('midi-btn').hidden = true; $('lick').hidden = false; dessiner();
    };
    acces.onstatechange = brancher;
    brancher();
  } catch (e) {
    dire('midi-etat', 'Chrome a refusé l\'accès au clavier. Clique sur l\'icône à gauche de l\'adresse et autorise les appareils MIDI.', true);
    noter('clavier', 'refusé (' + e.name + ')');
  }
};

// --- 2. Copie automatique dans un dossier ---
async function copier(dossier) {
  const texte = JSON.stringify({ format: 1, date: new Date().toISOString(), resultat }, null, 2);
  const f = await dossier.getFileHandle('suivi-piano-test.json', { create: true });
  const w = await f.createWritable();
  await w.write(texte); await w.close();
  if (await (await f.getFile()).text() !== texte) throw new Error('relecture différente');
}
async function sauver(nouveau) {
  if (!window.showDirectoryPicker) { dire('sauve-etat', 'Ce navigateur ne sait pas écrire dans un dossier. Ouvre cette page dans Chrome.', true); noter('sauvegarde', 'absente'); return; }
  try {
    let d = nouveau ? null : await lire('dossier');
    if (!d || await d.requestPermission({ mode: 'readwrite' }) !== 'granted') d = await window.showDirectoryPicker({ mode: 'readwrite' });
    await copier(d);
    await ecrire('dossier', d);
    reussi('t-sauve');
    noter('sauvegarde', 'écrite et relue');
    noter('dossier', d.name);
    dire('sauve-etat', 'Fichier écrit et relu dans « ' + d.name + ' ». Recharge la page pour voir si la copie repart toute seule.');
    $('sauve-btn').hidden = true; $('changer-btn').hidden = false;
  } catch (e) {
    if (e.name === 'AbortError') return;
    dire('sauve-etat', 'La copie n\'a pas marché (' + e.name + '). Réessaie avec un autre dossier.', true);
    noter('sauvegarde', 'échec (' + e.name + ')');
  }
}
$('sauve-btn').onclick = () => sauver(false);
$('changer-btn').onclick = () => sauver(true);
async function reprendreSauvegarde() {
  const d = await lire('dossier');
  if (!d) return;
  $('changer-btn').hidden = false; noter('dossier', d.name);
  if (await d.queryPermission({ mode: 'readwrite' }) === 'granted') {
    await copier(d);
    reussi('t-sauve'); noter('copie après rechargement', 'automatique');
    dire('sauve-etat', 'Copie refaite toute seule dans « ' + d.name + ' ».');
    $('sauve-btn').hidden = true;
  } else {
    noter('copie après rechargement', 'un clic nécessaire');
    dire('sauve-etat', 'Chrome demande une confirmation après chaque ouverture. S\'il le propose, choisis « Autoriser à chaque visite ».');
    $('sauve-btn').textContent = 'Reprendre la copie';
  }
}

// --- 3. Sans internet ---
async function enLigne() {
  try { return (await fetch('ping.txt?' + Date.now(), { cache: 'no-store' })).ok; } catch (e) { return false; }
}
// Une nouvelle version s'installe en arrière-plan : on recharge dès qu'elle est prête,
// sauf si un lick est en cours (on attend alors la fin).
let miseAJour = false;
function appliquerMiseAJour() { if (miseAJour && (pos === 0 || pos >= 17)) location.reload(); }
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { miseAJour = true; appliquerMiseAJour(); });
}
const attendre = (promesse, ms) => Promise.race([promesse, new Promise((_, non) => setTimeout(() => non(new Error('trop long')), ms))]);
async function garderLaPage() {
  if (!('serviceWorker' in navigator)) throw new Error('fonction absente');
  const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  const sw = r.installing || r.waiting || r.active;
  await attendre(new Promise((ok, non) => {
    const voir = () => { if (sw.state === 'activated') ok(); else if (sw.state === 'redundant') non(new Error('installation refusée')); };
    sw.addEventListener('statechange', voir); voir();
  }), 60000);
  const cle = (await caches.keys()).find((k) => k.startsWith('suivi-piano'));
  return cle ? (await (await caches.open(cle)).keys()).length : 0;
}
async function horsLigne(garde) {
  if (!await enLigne()) { reussi('t-hors'); noter('sans internet', 'fonctionne'); dire('hors-etat', 'Réussi : la page s\'est ouverte sans internet.'); return; }
  try {
    const n = await garde;
    noter('fichiers gardés', n);
    if (resultat['sans internet']) { reussi('t-hors'); dire('hors-etat', 'Déjà réussi : la page s\'ouvre sans internet.'); }
    else dire('hors-etat', 'PRÊT. Coupe le wifi, puis recharge avec Cmd + R. N\'utilise pas Cmd + Maj + R : ce raccourci ignore la copie gardée.');
  } catch (e) {
    noter('fichiers gardés', 'échec (' + e.message + ')');
    dire('hors-etat', 'PAS PRÊT, ne coupe pas le wifi : Chrome n\'a pas gardé la page (' + e.message + '). Copie le résultat et envoie-le-moi.', true);
  }
}

$('copier').onclick = async () => {
  try { await navigator.clipboard.writeText($('rapport').textContent); $('copier').textContent = 'Copié'; }
  catch (e) { getSelection().selectAllChildren($('rapport')); }
};

$('version').textContent = 'Version ' + VERSION;
(async () => {
  const garde = garderLaPage();
  garde.catch(() => {});
  Object.assign(resultat, await lire('resultat').catch(() => ({})), { version: VERSION });
  afficher();
  if (navigator.storage && navigator.storage.persist) noter('mémoire protégée', await navigator.storage.persist() ? 'oui' : 'non');
  await reprendreSauvegarde().catch((e) => dire('sauve-etat', 'La copie n\'a pas pu reprendre (' + e.name + ').', true));
  await horsLigne(garde);
})();
