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

export function creerMemes({ contexte, actif, sonActif, volume, repos, auDebut = () => {}, peutJouer = () => true, auFin = () => {}, auBilan = () => {}, attenteMax = 6000, reessai = 250 }) {
  const fichiers = {};               // id -> { url, tampon|lecteur, duree, avertissement }
  const dernier = new Map();         // id du mème -> heure du dernier passage
  const spectateurs = new Map();     // pseudo -> heure de son dernier mème JOUÉ
  let courant = null, attente = null, libreA = 0, minuteur = 0, minuteurAttente = 0;
  const EXTENSIONS = ['mov', 'MOV', 'mp4', 'MP4', 'webm', 'mp3', 'm4a', 'ogg', 'wav']; // vidéos d'abord

  // Requête bornée : un HEAD/GET qui pend ne bloque plus le préchargement.
  async function fetchBorne(url, options, delai) {
    if (typeof AbortController === 'undefined') return fetch(url, options);
    const controleur = new AbortController();
    const t = setTimeout(() => controleur.abort(), delai);
    try { return await fetch(url, { ...options, signal: controleur.signal }); }
    finally { clearTimeout(t); }
  }
  const avecDelai = (promesse, delai) => Promise.race([promesse,
    new Promise((_, rejet) => setTimeout(() => rejet(new Error('délai dépassé')), delai))]);

  // Essaie les extensions jusqu'à un son réellement jouable (E29) :
  // un .mov indécodable ne masque plus le .mp3 lisible à côté.
  async function charger(m) {
    const essais = [];
    for (const x of EXTENSIONS) {
      const url = `meme-${m.id}.${x}`;
      let present = false;
      try { present = (await fetchBorne(url, { method: 'HEAD', cache: 'no-cache' }, 6000)).ok; } catch {}
      if (!present) continue;
      try {
        const reponse = await fetchBorne(url, { cache: 'no-cache' }, 10000);
        if (reponse.ok === false) throw new Error('HTTP ' + reponse.status);
        const octets = await avecDelai(reponse.arrayBuffer(), 10000);
        const decodeur = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 44100);
        const tampon = await avecDelai(decodeur.decodeAudioData(octets), 10000);
        fichiers[m.id] = { url, tampon, duree: tampon.duration, essais,
          avertissement: tampon.duration > 15
            ? `⚠ ${m.nom} : ${Math.round(tampon.duration)} s décodées gardées en mémoire (~${Math.round(tampon.duration * tampon.sampleRate * tampon.numberOfChannels * 4 / 1048576)} Mo), lecture tronquée à 10 s — un fichier court serait plus léger.`
            : '' };
        auBilan(); return;
      } catch { essais.push(url + ' indécodable'); }
      // Secours : un lecteur audio ordinaire lit la piste son du fichier.
      try {
        const a = new Audio();
        const lisible = await avecDelai(new Promise(ok => {
          a.onloadedmetadata = () => ok(true); a.onerror = () => ok(false);
          a.preload = 'auto'; a.src = url;
        }), 10000);
        if (lisible) {
          fichiers[m.id] = { url, lecteur: a, duree: a.duration || 0, essais,
            avertissement: a.duration > 15 ? `⚠ ${m.nom} : fichier de ${Math.round(a.duration)} s, lecture tronquée à 10 s.` : '' };
          auBilan(); return;
        }
        essais.push(url + ' illisible');
      } catch { essais.push(url + ' illisible'); }
    }
    fichiers[m.id] = essais.length ? { illisible: true, essais } : {};
    auBilan();
  }
  const precharger = () => Promise.all(MEMES.map(charger));
  const jouable = m => !!(fichiers[m.id]?.tampon || fichiers[m.id]?.lecteur);

  async function jouer(m, pseudo) {
    if (!sonActif()) return false; // sons coupés : Marco n'est jamais bloqué par un mème muet
    const moi = courant = { m, sortie: null, source: null, lecteur: null };
    dernier.set(m.id, Date.now());
    if (pseudo) { // cooldown spectateur consommé à la lecture seulement
      spectateurs.set(String(pseudo).toLowerCase(), Date.now());
      if (spectateurs.size > 2000) spectateurs.clear();
    }
    auDebut();
    const f = fichiers[m.id] || {};
    const finir = apres => { if (courant !== moi) return; clearTimeout(minuteur); minuteur = setTimeout(() => { if (courant === moi) arreter(true); }, apres); };
    finir(DUREE_MAX);
    try {
      if (f.tampon) {
        const a = contexte(), gain = moi.sortie = a.createGain();
        gain.gain.value = Math.min(1.6, Math.max(0, volume())); // plafond anti-saturation
        gain.connect(a.destination); // sans cette connexion, le mème décodé est muet
        const s = moi.source = a.createBufferSource(); s.buffer = f.tampon; s.connect(gain); s.start();
        finir(Math.min(DUREE_MAX, f.tampon.duration * 1000 + 200));
      } else if (f.lecteur) {
        const l = moi.lecteur = f.lecteur;
        l.muted = false;
        l.volume = Math.min(1, Math.max(0, volume() / 1.6)); // aligné sur le plafond décodé 1,6
        l.currentTime = 0;
        l.onended = () => finir(200);
        await l.play();
      } else finir(0);
    } catch { finir(0); } // erreur audio : libération immédiate, pas 10 s de blocage
    return true;
  }

  // Un mème en attente ne démarre que si l'arbitre audio l'autorise (Marco ne
  // parle pas) et après la respiration entre mèmes ; attente totale bornée
  // (12 s max depuis le message) au lieu de surgir hors contexte.
  function programmerAttente() {
    clearTimeout(minuteurAttente);
    if (!attente) return;
    minuteurAttente = setTimeout(() => {
      if (!attente) return;
      if (courant) { programmerAttente(); return; }
      if (!actif() || !sonActif() || Date.now() > attente.limite) { attente = null; return; }
      if (Date.now() >= libreA && peutJouer()) { const { m, pseudo } = attente; attente = null; jouer(m, pseudo); }
      else programmerAttente();
    }, reessai);
  }
  function arreter(enchainer) {
    clearTimeout(minuteur);
    if (courant) { courant.lecteur?.pause(); try { courant.source?.stop(); } catch {} courant.sortie?.disconnect(); libreA = Date.now() + PAUSE_ENTRE; }
    courant = null;
    auFin(); // l'arbitre peut prononcer la phrase qui attendait
    if (!enchainer) { attente = null; clearTimeout(minuteurAttente); return; }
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
    if (!jouable(m)) { // pas de fichier : Marco réagira verbalement, anti-spam du mème consommé
      dernier.set(m.id, t);
      return 'sansfichier';
    }
    if (!sonActif()) { dernier.set(m.id, t); return 'muet'; } // réaction de Marco, aucun blocage audio
    const limite = t + Math.min(12000, attenteMax + PAUSE_ENTRE);
    if (courant || !peutJouer() || t < libreA) {
      attente = { m, pseudo, limite: Math.min(limite, Math.max(t + attenteMax, libreA)) };
      programmerAttente(); return 'attente';
    }
    jouer(m, pseudo); return 'joue';
  }

  return {
    lire, precharger,
    tester(id) {
      const m = MEMES.find(x => x.id === id);
      if (!m || !jouable(m) || !actif() || !sonActif()) return false; // cohérent avec les interrupteurs
      arreter(false);
      if (peutJouer()) jouer(m);
      else { attente = { m, limite: Date.now() + attenteMax }; programmerAttente(); }
      return true;
    },
    arreter: () => arreter(false),
    raz() { arreter(false); dernier.clear(); spectateurs.clear(); libreA = 0; },
    get enCours() { return courant?.m.id || null; },
    bilan: () => MEMES.flatMap(m => {
      const f = fichiers[m.id] || {};
      const lignes = [];
      if (!f.url && !f.illisible) lignes.push(`⚠ ${m.nom} : fichier manquant (meme-${m.id}.mov)`);
      else if (f.illisible) lignes.push(`✗ ${m.nom} : aucun fichier lisible (${(f.essais || []).join(', ')})`);
      else if (jouable(m)) lignes.push(`✓ ${m.nom} : son prêt (${f.url}${f.duree ? ', ' + Math.round(f.duree) + ' s' : ''})`);
      else lignes.push(`… ${m.nom} : chargement en cours`);
      if (f.essais?.length && jouable(m)) lignes.push(`  (essayé avant : ${f.essais.join(', ')})`);
      if (f.avertissement) lignes.push(f.avertissement);
      return lignes;
    }),
  };
}
