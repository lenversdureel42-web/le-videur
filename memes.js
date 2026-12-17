// Mèmes déclenchés par le chat. Ce module est indépendant du reste du jeu :
// il n'attend rien et ne bloque ni Marco, ni l'IA, ni les cadeaux.
//
// POUR AJOUTER UN MÈME : copier un bloc de la liste MEMES, changer « id » et « motif ».
// Fichiers facultatifs, à mettre à côté de index.html (noms en minuscules) :
//   meme-<id>.mp4 (ou .webm, .mov)      vidéo avec son : utilisée en priorité
//   meme-<id>.png / .jpg / .gif / .webp image animée par le jeu
//   meme-<id>.mp3 / .m4a / .ogg / .wav  son
// Sans fichier, l'animation et le bruitage intégrés sont utilisés.

// « motif » s'applique au message en minuscules, sans accents ni ponctuation.
export const MEMES = [
  { id: 'sus', nom: 'SUS', motif: /\bsu+s+\b/,
    titre: 'SUS', texte: 'Très, très suspect…', emoji: '🤨', effet: 'zoom', fond: '#b3122e',
    notes: [[220, .5, 'sawtooth', 0, 208], [233, .5, 'sawtooth', .55, 220], [196, 1.1, 'sawtooth', 1.1, 98]] },
  { id: 'allo-doudou', nom: 'Allô Doudou', motif: /\ba+l+o+ ?d+o+u+ ?d+o+u+\b/,
    titre: 'ALLÔ DOUDOU ?', texte: 'Tu m’entends ?', emoji: '📱', effet: 'sonne', fond: '#c2257f',
    notes: [0, .12, .24, .36, .9, 1.02, 1.14, 1.26].map((q, i) => [i % 2 ? 1175 : 932, .1, 'square', q]) },
  { id: 'degat', nom: 'Dégât, dégât', motif: /\bdega+ts? ?dega+ts?\b/,
    titre: 'DÉGÂT, DÉGÂT !', texte: 'Madame la directrice !', emoji: '💥', effet: 'secousse', fond: '#c25a00',
    notes: [0, .5, 1, 1.5].flatMap(q => [[620, .25, 'sawtooth', q, 880], [880, .25, 'sawtooth', q + .25, 620]]) },
  { id: 'quoicoubeh', nom: 'QUOICOUBEH', motif: /\bquoi ?cou+ ?be+h*\b/,
    titre: 'QUOICOUBEH', texte: 'Tu t’es fait avoir !', emoji: '🤪', effet: 'rebond', fond: '#5a2bd0',
    notes: [[392, .15, 'triangle', 0, 784], [330, .15, 'triangle', .2, 659], [262, .15, 'triangle', .4, 523], [523, .6, 'square', .65, 131]] },
];

const DUREE_MAX = 10000;      // aucun mème ne reste plus longtemps à l'écran
const PAUSE_ENTRE = 8000;     // respiration entre deux mèmes
const REPOS_SPECTATEUR = 90000;

export const normaliser = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const trouverMeme = message => { const t = normaliser(message); return MEMES.find(m => m.motif.test(t)) || null; };

export function creerMemes({ zone, contexte, actif, sonActif, repos, auDebut }) {
  const fichiers = {};               // id -> { video, image, son }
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
  async function precharger() {
    await Promise.all(MEMES.map(async m => {
      const video = await chercher(m.id, ['mp4', 'webm', 'mov', 'MOV']);
      const image = video ? null : await chercher(m.id, ['gif', 'png', 'jpg', 'jpeg', 'webp']);
      const son = video ? null : await chercher(m.id, ['mp3', 'm4a', 'ogg', 'wav']);
      const f = fichiers[m.id] = { video, image, son };
      if (son) f.octets = await fetch(son).then(r => r.arrayBuffer()).catch(() => null);
      if (video) { f.element = document.createElement('video'); Object.assign(f.element, { src: video, preload: 'auto', playsInline: true }); }
      if (image) new Image().src = image;
    }));
  }

  function synthese(m, sortie) {
    const a = contexte(), t0 = a.currentTime;
    for (const [f, d, type, q, fin = f] of m.notes) {
      const o = a.createOscillator(), g = a.createGain(), t = t0 + q;
      o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(fin, t + d);
      g.gain.setValueAtTime(.14, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + d + .02);
    }
  }

  function element(tag, classe, texte) { const e = document.createElement(tag); e.className = classe; if (texte !== undefined) e.textContent = texte; return e; }

  async function jouer(m, pseudo) {
    const moi = courant = { m, sortie: null, video: null };
    dernier.set(m.id, Date.now());
    auDebut();
    const f = fichiers[m.id] || {};
    const boite = element('div', 'mBoite ' + m.effet); boite.style.setProperty('--fond', m.fond);
    const legende = () => element('div', 'mQui', pseudo ? `${m.nom} · @${pseudo.slice(0, 18)}` : m.nom);
    const dessin = () => {
      boite.classList.remove('media');
      const visuel = f.image ? element('img', 'mVisuel') : element('div', 'mEmoji', m.emoji);
      if (f.image) { visuel.src = f.image; visuel.alt = ''; }
      boite.replaceChildren(visuel, element('div', 'mTitre', m.titre), element('div', 'mTexte', m.texte), legende());
    };
    const finir = apres => { if (courant !== moi) return; clearTimeout(minuteur); minuteur = setTimeout(() => { if (courant === moi) arreter(true); }, apres); };
    const son = async () => {
      if (!sonActif()) return 0;
      const a = contexte(), sortie = moi.sortie = a.createGain(); sortie.connect(a.destination);
      if (f.octets) {
        try {
          f.tampon ||= await a.decodeAudioData(f.octets.slice(0));
          if (courant !== moi) return 0;
          const s = a.createBufferSource(); s.buffer = f.tampon; s.connect(sortie); s.start();
          return f.tampon.duration * 1000;
        } catch {} // fichier illisible : on joue le bruitage intégré
      }
      synthese(m, sortie); return 0;
    };
    let replie = false; // une seule fois, même si la vidéo signale deux erreurs
    const sansVideo = async () => { if (replie) return; replie = true; moi.video = null; v_stop(); dessin(); finir(DUREE_MAX); const d = await son(); finir(Math.min(DUREE_MAX, Math.max(4000, d + 300))); };

    const v_stop = () => f.element?.pause();
    zone.replaceChildren(boite); zone.style.display = 'flex';
    if (!f.element) return sansVideo();
    const v = moi.video = f.element;
    boite.classList.add('media'); v.className = 'mVisuel'; v.muted = !sonActif(); v.currentTime = 0;
    boite.replaceChildren(v, legende());
    finir(DUREE_MAX);
    v.onended = () => finir(300);
    v.onerror = () => { if (courant === moi) sansVideo(); };
    try { await v.play(); }
    catch { try { v.muted = true; await v.play(); } catch { if (courant === moi) sansVideo(); } }
  }

  function arreter(enchainer) {
    clearTimeout(minuteur);
    if (courant) { courant.video?.pause(); courant.sortie?.disconnect(); libreA = Date.now() + PAUSE_ENTRE; }
    courant = null; zone.style.display = 'none'; zone.replaceChildren();
    if (!enchainer) { attente = null; return; }
    if (attente) setTimeout(() => { if (!courant && attente) { const [m, p] = attente; attente = null; jouer(m, p); } }, PAUSE_ENTRE);
  }

  // Appelé pour chaque commentaire. Renvoie ce qui s'est passé (utile pour les tests).
  function lire(pseudo, message) {
    const m = actif() ? trouverMeme(message) : null;
    if (!m) return null;
    const t = Date.now(), k = String(pseudo).toLowerCase();
    if (t - (dernier.get(m.id) || 0) < repos()) return 'repos';
    if (t - (spectateurs.get(k) || 0) < REPOS_SPECTATEUR) return 'repos';
    if (courant?.m === m || attente?.[0] === m) return 'repos';
    if ((courant || t < libreA) && attente) return 'occupe';
    spectateurs.set(k, t); if (spectateurs.size > 2000) spectateurs.clear();
    if (courant) { attente = [m, pseudo]; return 'attente'; }
    if (t < libreA) { attente = [m, pseudo]; setTimeout(() => { if (!courant && attente) { const [n, p] = attente; attente = null; jouer(n, p); } }, libreA - t); return 'attente'; }
    jouer(m, pseudo); return 'joue';
  }

  return {
    lire, precharger,
    tester(id) { const m = MEMES.find(x => x.id === id); if (!m) return; arreter(false); jouer(m, ''); },
    arreter: () => arreter(false),
    raz() { arreter(false); dernier.clear(); spectateurs.clear(); libreA = 0; },
    get enCours() { return courant?.m.id || null; },
    bilan: () => MEMES.map(m => { const f = fichiers[m.id] || {}, l = [f.video, f.image, f.son].filter(Boolean); return `${m.nom} : ${l.length ? l.join(' + ') : 'animation provisoire'}`; }),
  };
}
