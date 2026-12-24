// Mèmes déclenchés par le chat. Ce module est indépendant du reste du jeu :
// il n'attend rien et ne bloque ni Marco, ni l'IA, ni les cadeaux.
//
// Les mèmes sont UNIQUEMENT SONORES : rien ne s'affiche, Marco reste visible.
//
//
// POUR AJOUTER UN MÈME : copier une ligne de la liste MEMES, changer « id », « nom » et « motif »,
// puis mettre le fichier à côté de index.html (nom en minuscules) :
//   meme-<id>.mp3 / .m4a  son léger, essayé en premier (décodage iOS le plus fiable)
//   meme-<id>.mov / .MOV / .mp4 / .MP4  (ou .webm) vidéo : seul son SON est joué
// Aucun bruitage de remplacement : sans fichier, le mème reste muet et le panneau le signale.

// « motif » s'applique au message en minuscules, sans accents ni ponctuation.
// Les gens écrivent rarement correctement dans le chat : chaque motif couvre
// les fautes et variantes courantes (sussy, alo dou, dega dega, koi koubeh…),
// en plus des répétitions de lettres. Garde-fou : les mots entiers seulement
// (\b), pour ne pas déclencher sur une phrase normale qui contient un mot proche.
const NOYAUX = {
  'sus': String.raw`(?:su+s+|su+ss+y+|so+ss+)`,
  'allo-doudou': String.raw`(?:a+l+o+ ?(?:mon |ma |le )?d+o+u+(?: ?d+o+u+)?|a+l+o+d+o+u+d+o+u+)`,
  'degat': String.raw`dega+(?:ts?|s)?`,
  'quoicoubeh': String.raw`(?:quoi|koi) ?(?:cou+|kou+|ku+) ?be+h*`,
  'huss': String.raw`(?:hu+ss+|hu+s|ho+uss+|o+uss+)`,
  // v34 : 3 mèmes safe (étiquette + danse, sons originaux synthétisés)
  'absolute-cinema': String.raw`(?:absolu+t+e* ?(?:cinema|sinema|cinemaa+)|absolu ?cinema)`,
  'aura-1000': String.raw`(?:aura+ ?(?:plus ?)?(?:1000|1 ?000|mille|1k)|(?:1000|mille) ?aura+)`,
  'cooked': String.raw`(?:(?:on|nous) (?:est|ai|es) |je suis |t ?es |tu es |il est |elle est )?(?:cooked|couked|cookd|cooke)`,
};
// Répétitions avec ou sans espaces : dans le chat (et au clavier mobile),
// « husshusshuss », « degatdegat » ou « sussus » arrivent aussi.
export const MEMES = [
  { id: 'sus', nom: 'SUS', motif: new RegExp(String.raw`\b${NOYAUX.sus}(?: ?${NOYAUX.sus})*\b`) },
  { id: 'allo-doudou', nom: 'Allô Doudou', motif: new RegExp(String.raw`\b${NOYAUX['allo-doudou']}\b`) },
  { id: 'degat', nom: 'Dégât, dégât', motif: new RegExp(String.raw`\b${NOYAUX.degat}(?: ?${NOYAUX.degat})?\b`) },
  { id: 'quoicoubeh', nom: 'QUOICOUBEH', motif: new RegExp(String.raw`\b${NOYAUX.quoicoubeh}(?: ?${NOYAUX.quoicoubeh})*\b`) },
  { id: 'huss', nom: 'Huss Huss Huss', motif: new RegExp(String.raw`\b${NOYAUX.huss}(?: ?${NOYAUX.huss}){0,4}\b`) },
  { id: 'absolute-cinema', nom: 'Absolute Cinema', motif: new RegExp(String.raw`\b${NOYAUX['absolute-cinema']}\b`) },
  { id: 'aura-1000', nom: 'Aura +1000', motif: new RegExp(String.raw`\b${NOYAUX['aura-1000']}\b`) },
  { id: 'cooked', nom: 'On est cooked', motif: new RegExp(String.raw`\b${NOYAUX.cooked}\b`) },
];

const DUREE_MAX = 10000;      // aucun mème ne reste plus longtemps à l'écran
const PAUSE_ENTRE = 8000;     // respiration entre deux mèmes
const REPOS_SPECTATEUR = 90000;

export const normaliser = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const trouverMeme = message => {
  const t = normaliser(message);
  const m = MEMES.find(x => x.motif.test(t));
  if (m) return m;
  // « doudou » tout seul : accepté en message seul uniquement. Dans une
  // phrase (« je viens avec mon doudou »), c'est une vraie demande, pas un mème.
  if (/^(d+o+u+d+o+u+)( d+o+u+d+o+u+)*$/.test(t)) return MEMES[1];
  return memeColle(message); // répétitions collées : « husshusshuss » est un mème
};
// Message qui ne contient QUE le déclencheur du mème (répétitions, ponctuation,
// émojis et petits mots de remplissage ignorés) : ce n'est pas une demande
// d'entrée. « c'est sus », « trop sus », « quel dégât » comptent comme seuls.
const MOTIFS_SEULS = {
  'sus': new RegExp(String.raw`^(?:c est |trop |tres |vraiment |mdr |lol )*${NOYAUX.sus}(?: ?${NOYAUX.sus})*$`),
  'allo-doudou': new RegExp(String.raw`^(?:${NOYAUX['allo-doudou']}|d+o+u+d+o+u+)(?: (?:${NOYAUX['allo-doudou']}|d+o+u+d+o+u+))*$`),
  'degat': new RegExp(String.raw`^(?:quel |quelle |oh )?${NOYAUX.degat}(?: ?${NOYAUX.degat})*$`),
  'quoicoubeh': new RegExp(String.raw`^${NOYAUX.quoicoubeh}(?: ?${NOYAUX.quoicoubeh})*$`),
  'huss': new RegExp(String.raw`^${NOYAUX.huss}(?: ?${NOYAUX.huss}){0,4}$`), // huss répété 1 à 5 fois, collé ou non
  'absolute-cinema': new RegExp(String.raw`^(?:c est |trop |mdr |lol |wow )*${NOYAUX['absolute-cinema']}(?: ${NOYAUX['absolute-cinema']})*$`),
  'aura-1000': new RegExp(String.raw`^(?:c est |trop |mdr |lol |wow )*${NOYAUX['aura-1000']}(?: ${NOYAUX['aura-1000']})*$`),
  'cooked': new RegExp(String.raw`^(?:c est |trop |mdr |lol |a+ie+ )*${NOYAUX.cooked}(?: ${NOYAUX.cooked})*$`),
};
// Filet explicite « collé » : le message sans aucun espace, composé uniquement
// de répétitions du noyau (« husshusshuss », « sussus », « degatdegat »…).
// Indépendant des motifs ci-dessus : même si un motif évolue, un mème collé
// reste un mème seul, jamais un visiteur à juger. Ancrage total : « hussein »
// et « suspect » ne passent pas.
const MOTIFS_COLLES = {
  'sus': new RegExp(String.raw`^(?:${NOYAUX.sus})+$`),
  'allo-doudou': new RegExp(String.raw`^(?:${NOYAUX['allo-doudou']}|d+o+u+d+o+u+)+$`),
  'degat': new RegExp(String.raw`^(?:${NOYAUX.degat})+$`),
  'quoicoubeh': new RegExp(String.raw`^(?:${NOYAUX.quoicoubeh})+$`),
  'huss': new RegExp(String.raw`^(?:${NOYAUX.huss})+$`),
  'absolute-cinema': /^(?:absolutecinema|absolucinema|absolutesinema)+$/,
  'aura-1000': /^(?:aura1000|auraplus1000|1000aura)+$/,
  'cooked': /^(?:onestcooked|cooked|jesuiscooked)+$/,
};
export const memeColle = message => {
  const t = normaliser(message).replace(/ /g, '');
  return MEMES.find(m => MOTIFS_COLLES[m.id].test(t)) || null;
};
export const memeSeul = message => {
  const t = normaliser(message);
  return MEMES.find(m => MOTIFS_SEULS[m.id].test(t)) || memeColle(message);
};
export const VERSION_MEMES = 34;

export function creerMemes({ contexte, actif, sonActif, volume, repos, auDebut = () => {}, peutJouer = () => true, auFin = () => {}, auBilan = () => {}, attenteMax = 6000, reessai = 250 }) {
  const fichiers = {};               // id -> { url, tampon|lecteur, duree, avertissement }
  const dernier = new Map();         // id du mème -> heure du dernier passage
  const spectateurs = new Map();     // pseudo -> heure de son dernier mème JOUÉ
  let courant = null, attente = null, libreA = 0, minuteur = 0, minuteurAttente = 0;
  // Diagnostic mèmes (panneau, aucune donnée personnelle) : ce qui a été
  // détecté, joué, ou abandonné et pourquoi. Sert à comprendre un live muet.
  const stats = { detectes: 0, joues: 0, attentes: 0, repos: 0, occupes: 0,
    sansFichier: 0, muets: 0, expires: 0, audioBloque: 0, dernier: '' };
  const noter = (m, quoi) => { stats.dernier = `${m.nom} : ${quoi} à ${new Date().toLocaleTimeString('fr-FR')}`; };
  const EXTENSIONS = ['mp3', 'm4a', 'mov', 'MOV', 'mp4', 'MP4', 'webm', 'ogg', 'wav']; // sons légers d'abord : décodage iOS fiable, préchargement rapide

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
          a.preload = 'auto'; a.playsInline = true; a.src = url;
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
      spectateurs.set(String(pseudo).toLowerCase() + '|' + m.id, Date.now()); // par spectateur ET par mème
      if (spectateurs.size > 2000) spectateurs.clear();
    }
    auDebut();
    const f = fichiers[m.id] || {};
    const finir = apres => { if (courant !== moi) return; clearTimeout(minuteur); minuteur = setTimeout(() => { if (courant === moi) arreter(true); }, apres); };
    finir(DUREE_MAX);
    try {
      if (f.tampon) {
        const a = contexte();
        // iOS : un contexte suspendu (pas de geste, retour d'une autre app,
        // interruption) joue en silence. On tente la reprise, et si elle
        // échoue on le compte au diagnostic au lieu de faire semblant.
        if (a.state && a.state !== 'running') {
          try { await avecDelai(Promise.resolve(a.resume?.()), 800); } catch {}
          if (a.state !== 'running') { stats.audioBloque++; noter(m, 'audio bloqué par iOS (contexte suspendu)'); finir(0); return true; }
        }
        stats.joues++; noter(m, 'son joué');
        const gain = moi.sortie = a.createGain();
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
        await l.play(); // iOS peut refuser hors geste utilisateur
        stats.joues++; noter(m, 'son joué');
      } else finir(0);
    } catch { stats.audioBloque++; noter(m, 'lecture refusée par le navigateur'); finir(0); } // libération immédiate, pas 10 s de blocage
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
      if (!actif() || !sonActif() || Date.now() > attente.limite) { stats.expires++; noter(attente.m, 'abandonné en attente (Marco occupé trop longtemps)'); attente = null; return; }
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
    stats.detectes++;
    const t = Date.now(), k = String(pseudo).toLowerCase() + '|' + m.id; // cooldown par mème, jamais global
    if (t - (dernier.get(m.id) || 0) < repos() || t - (spectateurs.get(k) || 0) < REPOS_SPECTATEUR
        || courant?.m === m || attente?.m === m) { stats.repos++; noter(m, 'détecté mais en repos anti-spam'); return 'repos'; }
    if (attente) { stats.occupes++; noter(m, 'détecté mais un autre mème attendait'); return 'occupe'; }
    if (!jouable(m)) { // pas de fichier : Marco réagira verbalement, anti-spam du mème consommé
      dernier.set(m.id, t); stats.sansFichier++; noter(m, 'détecté mais fichier pas prêt/absent');
      return 'sansfichier';
    }
    if (!sonActif()) { dernier.set(m.id, t); stats.muets++; noter(m, 'détecté mais bruitages coupés'); return 'muet'; } // réaction de Marco, aucun blocage audio
    const limite = t + Math.min(12000, attenteMax + PAUSE_ENTRE);
    if (courant || !peutJouer() || t < libreA) {
      attente = { m, pseudo, limite: Math.min(limite, Math.max(t + attenteMax, libreA)) };
      stats.attentes++; noter(m, 'en attente de la fin de phrase de Marco');
      programmerAttente(); return 'attente';
    }
    jouer(m, pseudo); return 'joue';
  }

  // À appeler sur un geste utilisateur (tap « Ouvrir la boîte », toucher
  // l'écran) et au retour au premier plan : débloque le contexte audio et
  // les lecteurs de secours sur iOS, où un play() hors geste est refusé.
  async function debloquer() {
    try {
      const a = contexte();
      if (a.state && a.state !== 'running') await avecDelai(Promise.resolve(a.resume?.()), 800).catch(() => {});
      if (a.createBuffer && a.createBufferSource && a.destination) {
        const src = a.createBufferSource();
        src.buffer = a.createBuffer(1, 1, a.sampleRate || 44100);
        src.connect(a.destination); src.start();
      }
    } catch {}
    for (const f of Object.values(fichiers)) {
      if (!f.lecteur || courant?.lecteur === f.lecteur) continue;
      try {
        f.lecteur.muted = true;
        await avecDelai(Promise.resolve(f.lecteur.play()), 800);
        f.lecteur.pause(); f.lecteur.currentTime = 0; f.lecteur.muted = false;
      } catch { try { f.lecteur.muted = false; } catch {} }
    }
  }
  return {
    lire, precharger, debloquer,
    get stats() { return { ...stats }; },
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
    }).concat([
      `Diagnostic mèmes : ${stats.detectes} détecté(s) · ${stats.joues} son(s) joué(s) · ${stats.attentes} en attente · ${stats.repos} en repos anti-spam · ${stats.occupes} occupé(s) · ${stats.sansFichier} sans fichier · ${stats.muets} muet(s) · ${stats.expires} expiré(s) · ${stats.audioBloque} audio bloqué`,
      stats.dernier ? `Dernier mème : ${stats.dernier}` : 'Dernier mème : aucun pour le moment',
    ]),
  };
}
