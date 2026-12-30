// Clavier MIDI : branchement automatique et notes horodatées.
export const midi = { etat: 'inconnu', nom: '', surNote: null, surRelache: null, surEtat: null };
let acces = null;
const changer = (etat, nom = '') => { midi.etat = etat; midi.nom = nom; midi.surEtat?.(); };

function message(e) {
  const [s, n, v] = e.data, type = s & 0xf0;
  if (type === 0x90 && v > 0) midi.surNote?.(n, e.timeStamp || performance.now());
  else if (type === 0x80 || type === 0x90) midi.surRelache?.(n);
}
function brancher() {
  const entrees = [...acces.inputs.values()].filter((p) => p.state !== 'disconnected');
  entrees.forEach((p) => { p.onmidimessage = message; });
  if (entrees.length) changer('branche', entrees.map((p) => p.name.replace(/ MIDI (Out|In)put$/i, '')).join(', ')); else changer('absent');
}
export async function connecter() {
  if (!navigator.requestMIDIAccess) { changer('impossible'); return; }
  try { acces ??= await navigator.requestMIDIAccess(); acces.onstatechange = brancher; brancher(); }
  catch (e) { changer('refuse'); }
}
export async function reconnecter() {
  if (!navigator.requestMIDIAccess) { changer('impossible'); return; }
  try { if ((await navigator.permissions.query({ name: 'midi' })).state === 'granted') await connecter(); else changer('a-connecter'); }
  catch (e) { changer('a-connecter'); }
}
