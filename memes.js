// Mèmes déclenchés par le chat. Ce module est indépendant du reste du jeu :
// il n'attend rien et ne bloque ni Marco, ni l'IA, ni les cadeaux.
//
// Les mèmes sont UNIQUEMENT SONORES : rien ne s'affiche, Marco reste visible.
//
//
// POUR AJOUTER UN MÈME : copier une ligne de la liste MEMES, changer « id », « nom » et « motif »,
// puis mettre le fichier à côté de index.html (nom en minuscules) :
//   meme-<id>.mov / .MOV / .mp4 / .MP4  (ou .webm) vidéo : seul son SON est joué, en priorité
//   meme-<id>.mp3 / .m4a / .ogg / .wav  son
// Aucun bruitage de remplacement : sans fichier, le mème reste muet et le panneau le signale.

// « motif » s'applique au message en minuscules, sans accents ni ponctuation.
export const MEMES = [
  { id: 'sus', nom: 'SUS', motif: /\bsu+s+\b/ },
  { id: 'allo-doudou', nom: 'Allô Doudou', motif: /\ba+l+o+ ?d+o+u+ ?d+o+u+\b/ },
  { id: 'degat', nom: 'Dégât, dégât', motif: /\bdega+ts? ?dega+ts?\b/ },
  { id: 'quoicoubeh', nom: 'QUOICOUBEH', motif: /\bquoi ?cou+ ?be+h*\b/ },
];

const DUREE_MAX = 10000;      // aucun mème ne reste plus longtemps à l'écran
const PAUSE_ENTRE = 8000;     // respiration entre deux mèmes
const REPOS_SPECTATEUR = 90000;

export const normaliser = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const trouverMeme = message => { const t = normaliser(message); return MEMES.find(m => m.motif.test(t)) || null; };
// Message qui ne contient QUE le déclencheur du mème (répétitions, ponctuation
// et émojis ignorés) : ce n'est pas une demande d'entrée.
const MOTIFS_SEULS = {
  'sus': /^(su+s+)( su+s+)*$/,
  'allo-doudou': /^(a+l+o+ ?d+o+u+ ?d+o+u+)( a+l+o+ ?d+o+u+ ?d+o+u+)*$/,
  'degat': /^(dega+ts?)( dega+ts?)+$/, // le déclencheur est déjà doublé : au moins deux fois
  'quoicoubeh': /^(quoi ?cou+ ?be+h*)( quoi ?cou+ ?be+h*)*$/,
};
export const memeSeul = message => { const t = normaliser(message); return MEMES.find(m => MOTIFS_SEULS[m.id].test(t)) || null; };

export function creerMemes({ contexte, actif, sonActif, volume, repos, auDebut = () => {}, peutJouer = () => true, auFin = () => {}, attenteMax = 6000, reessai = 250 }) {
  const fichiers = {};               // id -> { nom du fichier, son décodé ou lecteur de secours }
  const dernier = new Map();         // id du mème -> heure du dernier passage
  const spectateurs = new Map();     // pseudo -> heure de son dernier mème
  let courant = null, attente = null, libreA = 0, minuteur = 0;

  async function chercher(id, extensions) {
    for (const x of extensions) {
      const url = `meme-${id}.${x}`;
      try { if ((await fetch(url, { method: 'HEAD', cache: 'no-cache' })).ok) return url; } catch {}
    }
    return null;
  }
  const EXTENSIONS = ['mov', 'MOV', 'mp4', 'MP4', 'webm', 'mp3', 'm4a', 'ogg', 'wav']; // vidéos d'abord

  // Le son est extrait et décodé dès l'ouverture de la page : la vidéo n'est jamais affichée.
  async function charger(m) {
    const url = await chercher(m.id, EXTENSIONS);
    if (!url) return fichiers[m.id] = {};
    const f = fichiers[m.id] = { url };
    try {
      const octets = await (await fetch(url)).arrayBuffer();
      const decodeur = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 44100);
      f.tampon = await decodeur.decodeAudioData(octets);
    } catch { // secours : un lecteur audio ordinaire lit la piste son du fichier
      const a = new Audio();
      const lisible = await new Promise(ok => { a.onloadedmetadata = () => ok(true); a.onerror = () => ok(false); setTimeout(() => ok(false), 15000); a.preload = 'auto'; a.src = url; });
      if (lisible) f.lecteur = a; else f.illisible = true;
    }
  }
  const precharger = () => Promise.all(MEMES.map(charger));
  const jouable = m => !!(fichiers[m.id]?.tampon || fichiers[m.id]?.lecteur);

  async function jouer(m) {
    const moi = courant = { m, sortie: null, source: null, lecteur: null };
    dernier.set(m.id, Date.now());
    auDebut();
    const f = fichiers[m.id] || {};
    const finir = apres => { if (courant !== moi) return; clearTimeout(minuteur); minuteur = setTimeout(() => { if (courant === moi) arreter(true); }, apres); };
    finir(DUREE_MAX);
    if (f.tampon) {
      const a = contexte(), gain = moi.sortie = a.createGain();
      gain.gain.value = sonActif() ? Math.min(1.6, volume()) : 0; // plafond anti-saturation
      gain.connect(a.destination); // sans cette connexion, le mème décodé est muet
      const s = moi.source = a.createBufferSource(); s.buffer = f.tampon; s.connect(gain); s.start();
      finir(Math.min(DUREE_MAX, f.tampon.duration * 1000 + 200));
    } else {
      const l = moi.lecteur = f.lecteur;
      l.muted = !sonActif(); l.volume = Math.min(1, Math.max(0, volume())); l.currentTime = 0; // volume aussi en mode secours
      l.onended = () => finir(200);
      try { await l.play(); } catch { finir(0); }
    }
  }

  // Un mème en attente ne démarre que si l'arbitre audio l'autorise (Marco ne
  // parle pas) et après la respiration entre mèmes ; passé sa limite, il est
  // abandonné proprement au lieu de surgir trop tard.
  function programmerAttente() {
    if (!attente) return;
    setTimeout(() => {
      if (!attente || courant) { if (attente) programmerAttente(); return; }
      if (!actif() || Date.now() > attente.limite) { attente = null; return; }
      if (Date.now() >= libreA && peutJouer()) { const { m } = attente; attente = null; jouer(m); }
      else programmerAttente();
    }, reessai);
  }
  function arreter(enchainer) {
    clearTimeout(minuteur);
    if (courant) { courant.lecteur?.pause(); try { courant.source?.stop(); } catch {} courant.sortie?.disconnect(); libreA = Date.now() + PAUSE_ENTRE; }
    courant = null;
    auFin(); // l'arbitre peut prononcer la phrase qui attendait
    if (!enchainer) { attente = null; return; }
    programmerAttente();
  }

  // Appelé pour chaque commentaire. Renvoie ce qui s'est passé (utile pour les tests).
  function lire(pseudo, message) {
    const m = actif() ? trouverMeme(message) : null;
    if (!m) return null;
    const t = Date.now(), k = String(pseudo).toLowerCase();
    if (t - (dernier.get(m.id) || 0) < repos()) return 'repos';
    if (t - (spectateurs.get(k) || 0) < REPOS_SPECTATEUR) return 'repos';
    if (courant?.m === m || attente?.m === m) return 'repos';
    if (attente) return 'occupe';
    if (!jouable(m)) { // pas de fichier : Marco réagira verbalement, anti-spam consommé quand même
      dernier.set(m.id, t); spectateurs.set(k, t); if (spectateurs.size > 2000) spectateurs.clear();
      return 'sansfichier';
    }
    spectateurs.set(k, t); if (spectateurs.size > 2000) spectateurs.clear();
    if (courant) { attente = { m, limite: t + DUREE_MAX + PAUSE_ENTRE + attenteMax }; programmerAttente(); return 'attente'; }
    if (!peutJouer()) { attente = { m, limite: t + attenteMax }; programmerAttente(); return 'attente'; } // Marco parle : le mème attend
    if (t < libreA) { attente = { m, limite: libreA + attenteMax }; programmerAttente(); return 'attente'; }
    jouer(m); return 'joue';
  }

  return {
    lire, precharger,
    tester(id) { const m = MEMES.find(x => x.id === id); if (!m || !jouable(m)) return false; arreter(false); if (peutJouer()) jouer(m); else { attente = { m, limite: Date.now() + attenteMax }; programmerAttente(); } return true; },
    arreter: () => arreter(false),
    raz() { arreter(false); dernier.clear(); spectateurs.clear(); libreA = 0; },
    get enCours() { return courant?.m.id || null; },
    bilan: () => MEMES.map(m => {
      const f = fichiers[m.id] || {};
      if (!f.url) return `⚠ ${m.nom} : fichier manquant (meme-${m.id}.mov)`;
      if (f.illisible) return `✗ ${m.nom} : ${f.url} illisible sur cet appareil`;
      return jouable(m) ? `✓ ${m.nom} : son prêt (${f.url})` : `… ${m.nom} : chargement de ${f.url}`;
    }),
  };
}
