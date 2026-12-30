// Notes, tonalités et transposition. Aucune dépendance.
// tpc : position d'une note sur la ligne des quintes, comme dans MuseScore (14 = Do, 15 = Sol, 13 = Fa…).
export const DIV = 480; // divisions par noire
const LIGNE = 'FCGDAEB';
const DEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FR = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const ALT = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };

export function lettre(tpc) { return { step: LIGNE[(tpc + 1) % 7], alter: Math.floor((tpc + 1) / 7) - 2 }; }
export function nomTpc(tpc) { const { step, alter } = lettre(tpc); return FR[step] + ALT[alter]; }
export function nomAnglais(tpc) { const { step, alter } = lettre(tpc); return step + ALT[alter]; }
const NOMS_PC = [14, 9, 16, 11, 18, 13, 20, 15, 10, 17, 12, 19].map(nomTpc);
export const nomMidi = (n) => NOMS_PC[((n % 12) + 12) % 12];
export function octaveDe(pitch, tpc) { const { step, alter } = lettre(tpc); return (pitch - DEMI[step] - alter) / 12 - 1; }

// Évite les doubles dièses et doubles bémols, illisibles dans certaines tonalités.
export function simplifier(tpc) { while (tpc > 26) tpc -= 12; while (tpc < 6) tpc += 12; return tpc; }

// Une tonalité est repérée par son armure (quintes : Fa = -1, Sol = 1) et son mode.
export const normaliser = (q) => { while (q > 5) q -= 12; while (q < -6) q += 12; return q; };
export const tonique = (q, mode) => q + (mode === 'mineur' ? 17 : 14);
export const nomTon = (q, mode) => nomTpc(tonique(q, mode)) + (mode === 'mineur' ? ' mineur' : '');
export const nomTonCourt = (q, mode) => nomTpc(tonique(q, mode));

// Les 12 tonalités, dans le cycle des quartes, à partir de celle du fichier.
export function cycle(q0) { return Array.from({ length: 12 }, (_, i) => normaliser(q0 - i)); }

// Décalage à appliquer pour aller d'une armure à une autre : au plus près.
// À égale distance (triton), on descend si la partition est aiguë, sinon on monte.
export function decalage(de, vers, aigu) {
  const quintes = vers - de;
  let demis = ((quintes * 7) % 12 + 12) % 12;
  if (demis > 6 || (demis === 6 && aigu)) demis -= 12;
  return { quintes, demis };
}
export function transposer(note, dec) { return { ...note, pitch: note.pitch + dec.demis, tpc: simplifier(note.tpc + dec.quintes) }; }

// Texte d'un accord à partir de l'écriture de MuseScore (t = Δ, 0 = ø, o = °).
export function suffixe(nom) {
  if (!nom) return '';
  return nom.replace(/^(t|\^|maj7?|Maj7?|M7|ma7?)(?=$|[^a-z])/, 'Δ').replace(/^0(7?)/, 'ø').replace(/^(o|dim)(7?)/, '°$2')
    .replace(/^(min|mi|m)(?!a)/, '-').replace(/b(?=\d)/g, '♭').replace(/#(?=\d)/g, '♯');
}
export function accordTexte(a, dec) {
  const f = (t) => nomAnglais(simplifier(t + (dec ? dec.quintes : 0)));
  return (a.root == null ? '' : f(a.root)) + suffixe(a.nom) + (a.bass == null ? '' : '/' + f(a.bass));
}
