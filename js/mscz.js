// Lecture d'un fichier MuseScore (.mscz ou .mscx) vers une partition simple, sans passer par un export.
import { DIV } from './musique.js';

async function decompresser(octets) {
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}
// Un .mscz est une archive zip : on y cherche la partition.
async function extraire(buf) {
  const v = new DataView(buf), o = new Uint8Array(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= 0 && i > buf.byteLength - 70000; i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("Ce fichier n'est pas un fichier MuseScore.");
  let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n > 0; n--) {
    const meth = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true);
    const nom = new TextDecoder().decode(o.subarray(p + 46, p + 46 + ln)), loc = v.getUint32(p + 42, true);
    if (nom.endsWith('.mscx') && !nom.includes('/')) {
      const d = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
      const brut = o.subarray(d, d + taille);
      return new TextDecoder().decode(meth === 0 ? brut : await decompresser(brut));
    }
    p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error('Ce fichier ne contient pas de partition.');
}

const DUREES = { whole: 4, half: 2, quarter: 1, eighth: 1 / 2, '16th': 1 / 4, '32nd': 1 / 8, '64th': 1 / 16, breve: 8 };
const enfant = (e, nom) => [...e.children].find((c) => c.tagName === nom);
const enfants = (e, nom) => [...e.children].filter((c) => c.tagName === nom);
const texte = (e, nom) => { const c = enfant(e, nom); return c ? c.textContent.trim() : null; };
const fraction = (s) => { const [a, b] = s.split('/').map(Number); return a / b * 4 * DIV; };

export async function lireFichier(fichier) {
  const buf = await fichier.arrayBuffer();
  const debut = new Uint8Array(buf, 0, 2);
  const xml = debut[0] === 0x50 && debut[1] === 0x4b ? await extraire(buf) : new TextDecoder().decode(buf);
  return lireMscx(xml);
}

export function lireMscx(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const score = doc.querySelector('museScore > Score');
  if (!score) throw new Error("Ce fichier n'est pas un fichier MuseScore.");
  const avis = new Set();
  const titre = [...score.children].find((c) => c.tagName === 'metaTag' && c.getAttribute('name') === 'workTitle')?.textContent.trim() || '';
  const parties = enfants(score, 'Part');
  const clefs = parties.flatMap((p) => enfants(p, 'Staff').map((s) => texte(s, 'defaultClef') || 'G'));
  const nbPiano = parties.length ? enfants(parties[0], 'Staff').length : 1;
  if (parties.length > 1) avis.add("Seul le premier instrument de la partition est utilisé.");
  const portees = enfants(score, 'Staff').slice(0, Math.min(nbPiano, 2));
  const r = { titre, armure: 0, mesures: [], portees: portees.length, clefs: clefs.slice(0, portees.length), notes: [], accords: [] };
  let armureLue = false;

  portees.forEach((st, p) => {
    let num = 4, den = 4, debut = 0;
    enfants(st, 'Measure').forEach((m, im) => {
      const voix = enfants(m, 'voice');
      for (const v of voix) for (const e of v.children) if (e.tagName === 'TimeSig') { num = +texte(e, 'sigN'); den = +texte(e, 'sigD'); }
      const longueur = m.getAttribute('len') ? fraction(m.getAttribute('len')) : num / den * 4 * DIV;
      if (p === 0) r.mesures.push({ num, den, debut, longueur });
      voix.forEach((v, iv) => {
        let t = 0; const nolets = [];
        for (const e of v.children) {
          switch (e.tagName) {
            case 'KeySig': {
              const k = texte(e, 'concertKey') ?? texte(e, 'accidental');
              if (k != null && !armureLue) { r.armure = +k; armureLue = true; }
              else if (k != null && +k !== r.armure) avis.add("La partition change d'armure en route : l'application garde la première.");
              break;
            }
            case 'Clef': if (im === 0 && t === 0) r.clefs[p] = texte(e, 'concertClefType') || r.clefs[p]; break;
            case 'location': { const f = texte(e, 'fractions'); if (f) t += fraction(f); break; }
            case 'Tuplet': nolets.push({ n: +texte(e, 'actualNotes'), pour: +texte(e, 'normalNotes'), id: im + '-' + iv + '-' + t }); break;
            case 'endTuplet': { nolets.pop(); break; }
            case 'Harmony': {
              const h = enfant(e, 'harmonyInfo') || e;
              const root = texte(h, 'root'), bass = texte(h, 'base') ?? texte(h, 'bass');
              r.accords.push({ t: debut + t, m: im, root: root == null ? null : +root, nom: texte(h, 'name') || '', bass: bass == null ? null : +bass });
              break;
            }
            case 'Chord': case 'Rest': {
              if ([...e.children].some((c) => /^(acciaccatura|appoggiatura|grace)/.test(c.tagName))) { avis.add("Les petites notes d'ornement sont ignorées."); break; }
              const type = texte(e, 'durationType');
              const points = +(texte(e, 'dots') || 0);
              let d = type === 'measure' ? (texte(e, 'duration') ? fraction(texte(e, 'duration')) : longueur) : DUREES[type] * DIV * (2 - 1 / 2 ** points);
              for (const n of nolets) d = d * n.pour / n.n;
              if (!Number.isFinite(d)) throw new Error('Une durée de la partition est illisible (mesure ' + (im + 1) + ').');
              const base = { p, v: iv, m: im, t: debut + t, d, type, points, nolet: nolets.length ? { ...nolets[nolets.length - 1] } : null };
              if (e.tagName === 'Chord') {
                base.hauteurs = enfants(e, 'Note').map((n) => {
                  const liens = enfants(n, 'Spanner').filter((s) => s.getAttribute('type') === 'Tie');
                  return { pitch: +texte(n, 'pitch'), tpc: +texte(n, 'tpc'), lieApres: liens.some((s) => enfant(s, 'next')), lieAvant: liens.some((s) => enfant(s, 'prev')) };
                }).sort((a, b) => a.pitch - b.pitch);
              }
              r.notes.push(base);
              t += d;
            }
          }
        }
      });
      debut += longueur;
    });
  });
  if (!r.notes.some((n) => n.hauteurs)) throw new Error('La partition ne contient aucune note.');
  nettoyer(r);
  return { partition: r, avis: [...avis] };
}

// Retire les portées vides et les mesures vides de la fin.
function nettoyer(r) {
  const jouees = [...new Set(r.notes.filter((n) => n.hauteurs).map((n) => n.p))].sort();
  r.mainVide = jouees.length < r.portees;
  r.notes = r.notes.filter((n) => jouees.includes(n.p)).map((n) => ({ ...n, p: jouees.indexOf(n.p) }));
  r.clefs = jouees.map((p) => r.clefs[p]);
  r.mains = jouees.length === 2 ? 'deux' : (r.portees === 2 && jouees[0] === 1) || (r.portees === 1 && r.clefs[0].startsWith('F')) ? 'gauche' : 'droite';
  r.portees = jouees.length;
  const derniere = Math.max(...r.notes.filter((n) => n.hauteurs).map((n) => n.m), ...r.accords.map((a) => a.m));
  r.mesures = r.mesures.slice(0, derniere + 1);
  r.notes = r.notes.filter((n) => n.m <= derniere);
}
