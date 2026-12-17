// Logique du jeu : file d'attente, jugements, cadeaux, connexion Euler Stream, mode test.
import { creerScene } from './scene.js?v=4';
import { chargerCerveau, jugerLocal, habillerVerdict, jugerIA, iaDisponible, oublierPausesIA, etatIA, masqueRapide, verdictSecurite, casSecurite } from './cerveau.js?v=6';
import { MEMES, creerMemes, memeSeul } from './memes.js?v=8';

const $ = id => document.getElementById(id);
const lire = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const hasard = a => a[Math.floor(Math.random() * a.length)];
const el = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };

const MAX_FILE = 40, VISIBLES = 6, DELAI_PREUVE = 40000, REPOS = 15000;
const EXPIRATION_FILE = 180000;   // un visiteur normal attend au plus 3 minutes
const SEUIL_ANTI_FAMINE = 3;      // après 3 prioritaires d'affilée, un normal passe
const MAX_ANNONCES = 6, EXPIRATION_ANNONCE = 30000; // annonces cadeaux plafonnées
const PEREMPTION_EULER = 120000;  // événement Euler de plus de 2 minutes : périmé
const cfg = Object.assign({ voix: true, voixChoisie: '', voixHauteur: .6, voixVitesse: 1.08, sons: true, musique: false, lire: true, zoom: true, menu: true, regles: false, memes: true, memesRepos: 60, memesVolume: 1, rappels: 6 }, lire('videur_cfg', {}));
let stats = Object.assign({ oui: 0, non: 0, benne: 0, messages: 0, cadeaux: 0, pieces: 0, ignores: 0, expires: 0, annoncesPerdues: 0, habitues: {}, donateurs: {} }, lire('videur_stats', {}));
const bruts = [];

const file = [];            // visiteurs en attente
const enPreuve = new Map(); // cle -> visiteur à qui le videur a posé une question
const vip = new Map();      // cle -> priorité offerte par un petit cadeau
const vus = new Map();      // cle -> dernier passage
let courant = null, pause = false, lance = false, generation = 0;
const scene = creerScene($('scene'), 'LE PARADIS');


/* ---------- Logique P1 (arbitre audio, file, annonces, diagnostic) ---------- */
// P1-LOGIQUE-DEBUT
const PRIO = { securite: 0, verdict: 1, cadeau: 2, meme: 2.5, rappel: 3 }; // réaction mème : après les cadeaux, abandonnée si un verdict arrive
const dureeEstimee = (texte, vitesse) => Math.min(25000, Math.max(2500, texte.length / (10 * Math.max(.5, vitesse || 1)) * 1000 + 2500));
// File de parole prioritaire : les verdicts ne se perdent pas pendant un mème,
// les rappels sont abandonnés si l'audio est occupé, un minuteur de secours
// libère l'arbitre si la fin de phrase n'arrive jamais.
function creerArbitreAudio({ prononcer, annulerPrononciation, memeEnCours, programmer = setTimeout, annulerMinuteur = clearTimeout }) {
  let enCours = null, file = [], seq = 0, secours = 0, repriseMinuteur = 0;
  function terminer(item) {
    if (enCours !== item) return;
    annulerMinuteur(secours); enCours = null; pomper();
  }
  function pomper() {
    if (enCours || !file.length) return;
    if (memeEnCours()) { // la phrase attend la fin du mème, elle n'est pas perdue
      annulerMinuteur(repriseMinuteur);
      repriseMinuteur = programmer(pomper, 250);
      return;
    }
    const item = enCours = file.shift();
    secours = programmer(() => { // fin de phrase jamais reçue : on libère
      if (enCours !== item) return;
      enCours = null; try { annulerPrononciation(); } catch {} pomper();
    }, dureeEstimee(item.texte, item.vitesseEffective));
    try { prononcer(item, () => terminer(item)); } catch { terminer(item); }
  }
  function vider() {
    file = []; annulerMinuteur(repriseMinuteur); annulerMinuteur(secours);
    if (enCours) { enCours = null; try { annulerPrononciation(); } catch {} }
  }
  function dire(item) {
    item = { vite: 1, priorite: PRIO.verdict, enchaine: false, force: false, ...item, seq: seq++ };
    if (item.force) vider(); // bouton test du panneau : parole immédiate
    else if (item.priorite >= PRIO.rappel && (enCours || file.length || memeEnCours())) return false;
    if (!item.enchaine && item.priorite <= PRIO.verdict) file = file.filter(p => p.priorite === PRIO.securite);
    if (file.length >= 8) { // plafond : on abandonne la phrase la moins prioritaire
      let idx = -1;
      file.forEach((p, i) => { if (p.priorite > item.priorite && (idx < 0 || p.priorite >= file[idx].priorite)) idx = i; });
      if (idx < 0) return false;
      file.splice(idx, 1);
    }
    file.push(item);
    file.sort((a, b) => a.priorite - b.priorite || a.seq - b.seq);
    pomper();
    return true;
  }
  return {
    dire, vider, reprise: pomper,
    get occupe() { return !!enCours || file.length > 0; },
    get enAttente() { return file.length; },
    peutMeme: () => !enCours && !file.some(p => p.priorite <= PRIO.cadeau),
  };
}
const estPrioritaireFile = v => !!(v.vip || v.reponse || v.prioritaire);
// Prochain visiteur : la tête de file, sauf anti-famine (après N prioritaires
// d'affilée, le plus ancien visiteur normal passe).
function choisirProchain(file, consecutifs, seuil = SEUIL_ANTI_FAMINE) {
  if (!file.length) return null;
  if (estPrioritaireFile(file[0]) && consecutifs >= seuil) {
    let idx = -1;
    file.forEach((v, i) => { if (!estPrioritaireFile(v) && (idx < 0 || (v.arrivee || 0) < (file[idx].arrivee || 0))) idx = i; });
    if (idx >= 0) return { index: idx, consecutifs: 0 };
  }
  return { index: 0, consecutifs: estPrioritaireFile(file[0]) ? consecutifs + 1 : 0 };
}
// Expiration discrète des visiteurs normaux trop anciens ; exempte() protège
// prioritaires, preuves et cas de sécurité.
function expirationsFile(file, maintenant, delai, exempte) {
  const retires = [], restants = [];
  for (const v of file) (maintenant - (v.arrivee || maintenant) > delai && !exempte(v) ? retires : restants).push(v);
  return { retires, restants };
}
const valeurAnnonce = c => (c.pieces || 0) * (c.n || 1);
const trierAnnonces = liste => [...liste].sort((a, b) => b.niveau - a.niveau || valeurAnnonce(b) - valeurAnnonce(a) || a.t - b.t);
// Plafond d'annonces : on garde les plus importantes, les petites en trop sont abandonnées.
function plafonnerAnnonces(liste, max = MAX_ANNONCES) {
  if (liste.length <= max) return { gardees: liste, abandonnees: 0 };
  const gardees = trierAnnonces(liste).slice(0, max);
  return { gardees, abandonnees: liste.length - gardees.length };
}
// Prochaine annonce à jouer : gros cadeaux d'abord ; un petit cadeau annoncé
// trop tard est abandonné (son effet VIP, lui, a déjà été appliqué). Les
// niveaux 2 et 3 ne sont jamais abandonnés : leur effet se joue ici.
function prochaineAnnonce(liste, maintenant, delaiPetit = EXPIRATION_ANNONCE) {
  let abandonnees = 0;
  for (let i = liste.length - 1; i >= 0; i--) {
    if (liste[i].niveau === 1 && maintenant - liste[i].t > delaiPetit) { liste.splice(i, 1); abandonnees++; }
  }
  if (!liste.length) return { annonce: null, abandonnees };
  const triees = trierAnnonces(liste);
  liste.length = 0; liste.push(...triees.slice(1));
  return { annonce: triees[0], abandonnees };
}
// Événement manifestement périmé (horodatage ancien et fiable). Sans
// horodatage, ou horodatage dans le futur donc douteux : on ne rejette pas.
const estPerime = (ts, maintenant, delai = PEREMPTION_EULER) =>
  !!ts && ts <= maintenant + 60000 && maintenant - ts > delai;
function noterTypeInconnu(liste, type, max = 12) {
  const connu = liste.find(x => x.type === type);
  if (connu) { connu.n++; return true; }
  if (liste.length >= max) return false;
  liste.push({ type, n: 1 }); return true;
}
function noterLikeBrut(liste, valeur, retenu, t, max = 8) {
  liste.push({ valeur, retenu, t });
  if (liste.length > max) liste.splice(0, liste.length - max);
}
// P1-LOGIQUE-FIN

/* ---------- Sons (synthétisés) ---------- */
let audio = null, bruitBlanc = null;
function ctx() {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}
function note(f, d, type = 'sine', vol = .12, quand = 0, fin = f) {
  const a = ctx(), t = a.currentTime + quand, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, fin), t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + .02);
}
const son = {
  oui: () => [523, 659, 784, 1047].forEach((f, i) => note(f, .22, 'triangle', .14, i * .08)),
  non: () => { note(160, .35, 'sawtooth', .12, 0, 110); note(150, .45, 'square', .08, .18, 70); },
  preuve: () => { note(392, .18, 'triangle', .12); note(494, .3, 'triangle', .12, .16, 560); },
  arrivee: () => note(880, .07, 'sine', .06),
  cadeau: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => note(f, .3, 'sine', .11, i * .07)),
};
const jouer = n => { if (cfg.sons) try { son[n](); } catch {} };
let battement = 0;
function musique() {
  clearInterval(battement);
  if (!cfg.musique || !lance) return;
  let pas = 0, prochain = ctx().currentTime + .1;
  battement = setInterval(() => {
    const a = ctx();
    if (prochain < a.currentTime) prochain = a.currentTime;
    while (prochain < a.currentTime + .3) {
      const q = prochain - a.currentTime;
      note(130, .2, 'sine', .16, q, 45);
      note([55, 55, 65, 49][Math.floor(pas / 4) % 4] * 2, .18, 'triangle', .07, q + .24);
      note(7000, .03, 'square', .012, q + .24);
      pas++; prochain += 60 / 124;
    }
  }, 100);
}
/* ---------- Voix de Marco (synthèse vocale de la tablette) ---------- */
const bornerVoix = (v, min, max, defaut) => { if (v === null || v === undefined || v === '') return defaut; v = Number(v); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut; };
cfg.voixChoisie = typeof cfg.voixChoisie === 'string' ? cfg.voixChoisie : '';
cfg.voixHauteur = bornerVoix(cfg.voixHauteur, .3, 1.2, .6);
cfg.voixVitesse = bornerVoix(cfg.voixVitesse, .8, 1.4, 1.08);
let voixFr = null, voixDisponibles = [];
const idVoix = v => v.voiceURI || (v.name + '|' + v.lang);
function voixFrancaises(liste) {
  const vues = new Map();
  for (const v of liste || []) {
    if (!v || !String(v.lang || '').toLowerCase().startsWith('fr')) continue;
    const id = idVoix(v);
    if (!vues.has(id)) vues.set(id, v);
  }
  return [...vues.values()];
}
const formatReglageVoix = v => v.toFixed(2).replace('.', ',');
function majReglagesVoix() {
  const hauteur = $('hauteurVoix'), vitesse = $('vitesseVoix');
  if (hauteur) hauteur.value = cfg.voixHauteur;
  if (vitesse) vitesse.value = cfg.voixVitesse;
  if ($('valHauteurVoix')) $('valHauteurVoix').textContent = formatReglageVoix(cfg.voixHauteur);
  if ($('valVitesseVoix')) $('valVitesseVoix').textContent = formatReglageVoix(cfg.voixVitesse);
}
function majListeVoix() {
  const liste = $('choixVoix'), etat = $('etatVoix'), test = $('testVoix');
  majReglagesVoix();
  if (!liste || !etat) return;
  const disponible = !!window.speechSynthesis;
  liste.replaceChildren(el('option', '', 'Automatique (première voix française)'));
  liste.firstChild.value = '';
  for (const v of voixDisponibles) {
    const o = el('option', '', v.name + ' (' + v.lang + ')');
    o.value = idVoix(v); liste.append(o);
  }
  // Si la voix enregistrée n'est pas (encore) là, l'affichage retombe sur
  // « Automatique » sans effacer le choix : voiceschanged pourra le restaurer.
  liste.value = voixDisponibles.some(v => idVoix(v) === cfg.voixChoisie) ? cfg.voixChoisie : '';
  liste.disabled = !disponible || !voixDisponibles.length;
  if (test) test.disabled = !disponible;
  for (const id of ['hauteurVoix', 'vitesseVoix']) if ($(id)) $(id).disabled = !disponible;
  etat.textContent = !disponible
    ? 'Synthèse vocale non disponible sur cet appareil : Marco restera silencieux, le jeu continue.'
    : !voixDisponibles.length
      ? 'Aucune voix française trouvée sur la tablette pour le moment. Marco utilisera la voix par défaut de l’appareil si elle existe.'
      : voixDisponibles.length + ' voix française' + (voixDisponibles.length > 1 ? 's' : '') + ' trouvée' + (voixDisponibles.length > 1 ? 's' : '') + ' sur la tablette. Essaie-les avec le bouton Tester la voix.';
}
function choisirVoix() {
  if (!window.speechSynthesis) { voixFr = null; voixDisponibles = []; majListeVoix(); return; }
  try { voixDisponibles = voixFrancaises(speechSynthesis.getVoices()); }
  catch { voixDisponibles = []; }
  voixFr = voixDisponibles.find(v => idVoix(v) === cfg.voixChoisie) || voixDisponibles[0] || null;
  majListeVoix();
}
if (window.speechSynthesis) { choisirVoix(); speechSynthesis.onvoiceschanged = choisirVoix; } else majListeVoix();
const arbitre = creerArbitreAudio({
  memeEnCours: () => !!memes.enCours,
  annulerPrononciation: () => window.speechSynthesis?.cancel(),
  prononcer(item, finir) {
    scene.parler(Math.min(4, item.texte.length * .06));
    const u = new SpeechSynthesisUtterance(item.texte.replace(/[\p{Extended_Pictographic}«»]/gu, ''));
    u.lang = voixFr?.lang || 'fr-FR'; if (voixFr) u.voice = voixFr;
    u.pitch = cfg.voixHauteur; u.rate = item.vitesseEffective;
    u.onend = finir; u.onerror = finir;
    speechSynthesis.speak(u);
  },
});
function dire(texte, vite = 1, enchaine = false, force = false, priorite = PRIO.verdict) {
  if (!window.speechSynthesis || (!force && !cfg.voix)) return false;
  return arbitre.dire({ texte, vite, enchaine, force, priorite, vitesseEffective: Math.min(1.6, cfg.voixVitesse * vite) });
}

/* ---------- Mèmes du chat (indépendants : ils ne mettent rien en attente) ---------- */
const memes = creerMemes({
  zone: $('meme'), contexte: ctx,
  actif: () => cfg.memes && !pause, sonActif: () => cfg.sons, volume: () => cfg.memesVolume,
  repos: () => cfg.memesRepos * 1000,
  peutJouer: () => arbitre.peutMeme(), // un mème ne coupe plus une phrase de Marco : il attend
  auFin: () => arbitre.reprise(),      // phrase en attente prononcée dès la fin du mème
});

/* ---------- Réaction de Marco à un message « mème seul » ---------- */
const REACTIONS_MEME = {
  'sus': ['Sus ?! Je te surveille, toi.', 'Sus… tu caches quoi, exactement ?', 'Quelqu’un a dit sus ? Tout le monde reste calme.'],
  'allo-doudou': ['Allô doudou ? Ici c’est le Paradis, pas la garderie.', 'Allô doudou… ton doudou n’est pas sur la liste.', 'Allô doudou ? Marco écoute, mais Marco ne câline pas.'],
  'degat': ['Dégât, dégât ? Pas dans ma boîte !', 'Dégât, dégât… je surveille les verres, moi.', 'Dégât, dégât ? Le seul dégât ici, c’est ton style.'],
  'quoicoubeh': ['Quoicoubeh ?! …Bien joué, mais ça ne fait pas entrer.', 'Quoicoubeh ! Je l’ai dit, je suis tombé dedans.', 'Quoicoubeh… ok, celle-là elle passe. Toi, on verra.'],
};
const ETIQUETTES_MEME = { 'sus': '👀 SUS !', 'allo-doudou': '📞 ALLÔ DOUDOU !', 'degat': '💥 DÉGÂT, DÉGÂT !', 'quoicoubeh': '🤔 QUOICOUBEH !' };
let minuteurReaction = 0;
function reactionMeme(m, nom) {
  const texte = hasard(REACTIONS_MEME[m.id] || ['Je t’ai entendu !']);
  const z = $('reactionMeme'); // réaction visible même si Marco est en plein verdict
  z.replaceChildren(document.createTextNode(ETIQUETTES_MEME[m.id] || m.nom), el('small', '', '@' + nom));
  z.classList.add('visible');
  clearTimeout(minuteurReaction);
  minuteurReaction = setTimeout(() => z.classList.remove('visible'), 3500);
  if (!courant && !arbitre.occupe) bulle(texte, nom, 3500);
  dire(texte, 1, true, false, PRIO.meme); // via l'arbitre : ne coupe ni verdict ni cadeau
}

/* ---------- Affichage ---------- */
// Réduit la police jusqu'à ce que le texte tienne dans sa zone
function ajuster(cible, zone, depart) {
  for (let t = depart; t >= 2.4; t -= .2) { cible.style.fontSize = t + 'cqw'; if (cible.offsetHeight <= zone.clientHeight - 6) break; }
}
const passages = new Map(); // qui est déjà venu pendant ce LIVE
const pauseMs = ms => new Promise(r => setTimeout(r, ms));
// Sous-titres qui apparaissent mot par mot pendant que Marco parle
let jetonTexte = 0;
async function parler(texte, qui, classe, vite = 1, enchaine = false, priorite = PRIO.verdict) {
  clearTimeout(minuteurBulle);
  const jeton = ++jetonTexte, d = el('div'); if (qui) d.append(el('small', '', '@' + qui));
  const s = el('span', classe || '', texte); d.append(s); $('bulle').replaceChildren(d);
  ajuster(d, $('bulle'), 4.9); s.textContent = '';
  dire(texte, vite, enchaine, false, priorite);
  const mots = texte.split(' ');
  for (let i = 0; i < mots.length; i++) {
    if (jeton !== jetonTexte) return;
    s.textContent += (i ? ' ' : '') + mots[i];
    await pauseMs((90 + mots[i].length * 38) / vite);
  }
  await pauseMs(420 / vite);
}
function banniere(texte, couleur) {
  const b = $('banniere'); b.style.display = 'none'; if (!texte) return;
  void b.offsetWidth; b.textContent = texte; b.style.color = couleur; b.style.display = 'block';
}
let minuteurBulle = 0;
function bulle(texte, qui, duree = 4000) {
  clearTimeout(minuteurBulle); jetonTexte++;
  const d = el('div'); if (qui) d.append(el('small', '', '@' + qui)); d.append(document.createTextNode(texte));
  $('bulle').replaceChildren(d); ajuster(d, $('bulle'), 4.9);
  if (duree) minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), duree);
}
function carte(v, d, attente) {
  const c = $('carte');
  $('consigne').style.display = v ? 'none' : '';
  if (!v) { c.style.display = 'none'; return; }
  c.className = 'calque ' + (d || ''); c.style.display = 'block'; c.style.visibility = '';
  c.querySelector('b').textContent = (stats.donateurs[v.nom] ? '💎 ' : '') + '@' + v.nom + (v.vip ? '  ⭐ VIP' : '');
  const ph = $('photo'); ph.style.backgroundImage = ''; ph.textContent = v.nom.slice(0, 1).toUpperCase();
  if (v.photo) { const img = new Image(); img.referrerPolicy = 'no-referrer'; img.onload = () => { ph.style.backgroundImage = 'url(' + JSON.stringify(v.photo) + ')'; ph.textContent = ''; }; img.src = v.photo; }
  const p = c.querySelector('p'); p.textContent = v.masque ? '••• message masqué •••' : attente ? '••• message reçu •••' : '« ' + v.message + ' »';
  for (let t = 4.6; t >= 2.2; t -= .2) { p.style.fontSize = t + 'cqw'; if (c.scrollHeight <= c.clientHeight) break; }
}
function tampon(texte, couleur) {
  const t = $('tampon'); t.style.display = texte ? 'block' : 'none';
  const s = el('span', '', texte); s.style.color = couleur || '#fff'; t.replaceChildren(s);
}
function compteurs() {
  $('nOui').textContent = stats.oui; $('nNon').textContent = stats.non; $('nBenne').textContent = stats.benne;
  const dons = classementDons && Object.keys(stats.donateurs).length > 0;
  const top = Object.entries(dons ? stats.donateurs : stats.habitues).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $('vip').classList.toggle('dons', dons);
  $('vip').replaceChildren(el('div', 'titre', dons ? 'TOP 💎\nCADEAUX' : 'TOP 🏆\nENTRÉES'), ...[0, 1, 2].map(i => {
    const [n, s] = top[i] || ['à prendre', ''], d = el('div');
    d.append(el('i', '', ['🥇', '🥈', '🥉'][i]), el('b', '', String(s)), el('u', '', n)); return d;
  }));
  $('stats').textContent = `Messages : ${stats.messages} · Entrés : ${stats.oui} · Recalés : ${stats.non} · Cadeaux : ${stats.cadeaux} (${stats.pieces} pièces) · Non traités (trop de monde) : ${stats.ignores} · Expirés (attente trop longue) : ${stats.expires || 0} · Annonces cadeaux abandonnées : ${stats.annoncesPerdues || 0} · Images/s : ${Math.round(scene.fps)} · ${etatIA.dernier || 'IA non utilisée'} (${etatIA.appels} appels)`;
  ecrire('videur_stats', stats);
}
const court = (n, max = 15) => n.length > max ? n.slice(0, max - 1) + '…' : n;
function majAttente() {
  const lignes = [...enPreuve.values()].slice(-2).map(v => el('div', '', `🤨 @${court(v.nom, 12)}, réponds dans le chat : « ${v.question} »`));
  $('nFile').textContent = file.length;
  $('attente').replaceChildren(...lignes.slice(-1));
  const q = $('attente').firstChild;
  if (q) for (let t = 3.6; t >= 2; t -= .2) { q.style.fontSize = t + 'cqw'; if (q.scrollHeight <= q.clientHeight + 1) break; }
}

let classementDons = false;
setInterval(() => { if (Object.keys(stats.donateurs).length) { classementDons = !classementDons; compteurs(); } }, 8000);
function eclair(couleur) {
  const f = $('flash'); f.classList.remove('on'); void f.offsetWidth;
  f.style.boxShadow = `inset 0 0 18cqw 5cqw ${couleur}`; f.classList.add('on');
}

/* ---------- File d'attente ---------- */
function ranger() {
  file.forEach((v, i) => {
    if (i < VISIBLES) {
      if (!v.perso) { v.perso = scene.arrivant(v.nom); v.rang = -1; }
      if (v.rang !== i) { v.rang = i; scene.placer(v.perso, i, 1.8); }
    } else if (v.perso) { scene.retirer(v.perso); v.perso = null; }
  });
  majAttente();
}
// filtre immédiat : une insulte ne doit jamais s'afficher, même avant le verdict
const grossier = m => masqueRapide(m) || !!jugerLocal(m).masque;
function ajouterMessage(nom, message, photo) {
  message = String(message).replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!nom || !message || !lance) return;
  stats.messages++;
  // « SUS » seul (ou autre déclencheur) : mème + réaction de Marco, pas une demande d'entrée.
  const seul = cfg.memes && !pause && !grossier(message) ? memeSeul(message) : null;
  if (seul) {
    const r = memes.lire(nom, message);
    if (r === 'joue' || r === 'attente' || r === 'sansfichier') reactionMeme(seul, nom);
    return; // ni file, ni verdict, ni entrée ; en repos/anti-spam, pas de réaction non plus
  }
  if (!grossier(message)) memes.lire(nom, message);
  const k = nom.toLowerCase();
  const attendu = enPreuve.get(k);
  if (attendu) { // c'est la réponse à la question du videur : prioritaire
    enPreuve.delete(k); clearTimeout(attendu.expire);
    const v = { ...attendu, message, avant: attendu.message, verdict: null, demande: false, reponse: true, prioritaire: true, arrivee: Date.now(), masque: grossier(message) };
    file.unshift(v); v.rang = -1; ranger(); return;
  }
  if (courant?.k === k) return;
  const deja = file.find(v => v.k === k);
  if (deja) { if (deja.reponse) return; if (deja.message !== message) Object.assign(deja, { message, verdict: null, demande: false, masque: grossier(message) }); return; }
  if (!vip.has(k) && Date.now() - (vus.get(k) || 0) < REPOS) return;
  const v = { nom: nom.slice(0, 30), k, message, vip: vip.has(k), prioritaire: vip.has(k), arrivee: Date.now(), masque: grossier(message), photo };
  if (v.vip) { vip.delete(k); file.unshift(v); }
  else {
    if (file.length >= MAX_FILE) { stats.ignores++; return; }
    file.push(v);
  }
  jouer('arrivee'); ranger();
}

/* ---------- Jugements (IA par petits lots, sinon local) ---------- */
let appelEnCours = false, dernierAppel = 0;
const cleIA = () => lire('videur_cle_ia', '');
const local = v => habillerVerdict(v.message, jugerLocal(v.message, v.reponse ? v.question : ''), v.reponse);
function preparer() {
  if (appelEnCours || !cleIA() || !iaDisponible() || pause) return;
  const auVideur = courant && !courant.verdict && !courant.demande && courant.attendIA;
  const lot = file.filter(v => !v.verdict && !v.demande).slice(0, auVideur ? 2 : 3); // lots de 3 max : moins de réponses mélangées
  if (auVideur) lot.unshift(courant);
  if (!lot.length) return;
  // économiser le quota : attendre un petit groupe, sauf si quelqu'un est déjà au videur
  const urgent = courant && !courant.verdict;
  if (!urgent && Date.now() - dernierAppel < (lot.length >= 3 ? 7000 : 12000)) return;
  appelEnCours = true; dernierAppel = Date.now();
  const envoyes = lot.map(v => (v.demande = true, { message: v.message, question: v.reponse ? v.question : '', avant: v.avant, deja: passages.get(v.k) || 0 }));
  jugerIA(envoyes, cleIA()).then(r => {
    lot.forEach((v, i) => { if (v.message === envoyes[i].message) v.verdict = r[i] ? habillerVerdict(v.message, r[i], v.reponse) : local(v); });
    majEtatIA();
  }).finally(() => appelEnCours = false);
}
async function obtenirVerdict(v) {
  if (v.verdict) return v.verdict;
  const garde = verdictSecurite(v.message); // détresse / mineur : réponse fixe, sans passer par l'IA
  if (garde) return v.verdict = garde;
  v.attendIA = true;
  if (cleIA() && iaDisponible()) {
    const fin = Date.now() + 9500;
    while (!v.verdict && Date.now() < fin && (iaDisponible() || v.demande)) { preparer(); await new Promise(r => setTimeout(r, 120)); }
  }
  return v.verdict || (v.verdict = local(v));
}

/* ---------- Phrases de refus (ne changent jamais la décision) ---------- */
const REFUS_NEUTRES = [
  'Désolé mon pote, ce soir c’est pas pour toi !', 'Même pas en rêve, la porte est fermée !',
  'La sortie, c’est par là !', 'Pas ce soir, champion.', 'Le trottoir t’a gardé une place.',
  'Allez, bisous, rentre bien !', 'Retente ta chance, je suis là toute la nuit.',
];
const REFUS_PAR_MOTIF = {
  tenue: ['Reviens avec une meilleure tenue !', 'Reviens quand ton miroir aura dit oui.'],
  pyjama: ['Reviens avec une meilleure tenue !', 'La boîte à dodo, c’est chez toi.'],
  pantalon: ['Sans pantalon, sans entrée. C’est la base !'],
  bagarre: ['Allez, circule, y’a rien à voir !', 'Ici on casse rien, à part ton élan.'],
  ivre: ['Rentre en taxi, champion. Pas dans ma boîte.', 'Un verre d’eau et au lit !'],
  titre: ['Ma liste est formelle : t’es pas dessus !', 'Même avec un mot de ta mère, c’est non.'],
  dj: ['Ma liste est formelle : t’es pas dessus !'],
  argent: ['Le videur est incorruptible. En principe.'],
  fauche: ['La maison ne fait pas crédit…'],
  refusjeu: ['Alors pourquoi faire la queue ? Bonne nuit.'],
};
let dernierRefus = '';
function phraseRefus(motif) { // jamais une phrase qui contredit le motif du refus
  const liste = REFUS_PAR_MOTIF[motif] || REFUS_NEUTRES;
  let p = hasard(liste);
  if (liste.length > 1 && p === dernierRefus) p = liste[(liste.indexOf(p) + 1) % liste.length];
  return dernierRefus = p;
}
// pas de moquerie en plus sur un message de détresse ou un mineur
const delicat = (v, d) => d.securite || d.delicat || d.gag === 'triste' || d.gag === 'mineur' || /mourir|suicid|en finir|me tuer|plus envie de vivre|d[ée]prim|triste|harcel|\b(1[0-7]|[1-9]) ans\b/i.test(v.message);
function chute(v, d, vite) { return delicat(v, d) ? null : parler(phraseRefus(d.intention || d.gag), v.nom, '', vite, true); }

/* ---------- Rappels likes et abonnement (entre deux visiteurs, jamais pendant une réponse) ---------- */
const RAPPELS = { like: 'Hésite pas à tapoter et à mettre le cœur du jour !', abo: 'Hésite pas à t’abonner, ça me ferait super plaisir !' };
let echeances = { like: 0, abo: 0 }, dernierRappel = 0, rappelEnCours = false;
function programmerRappels() { // premier « like » vite, « abonnement » à mi-chemin, puis en alternance
  const p = cfg.rappels * 60000, t = Date.now();
  echeances = { like: t + p / 3, abo: t + p * 5 / 6 }; dernierRappel = t;
}
function rappeler() {
  const p = cfg.rappels * 60000, t = Date.now();
  if (!p || rappelEnCours || file.length > 6 || t - dernierRappel < Math.min(120000, p / 2)) return false;
  const [quoi, quand] = Object.entries(echeances).sort((a, b) => a[1] - b[1])[0];
  if (t < quand) return false;
  if (cadeauOccupe || memes.enCours || arbitre.occupe) { echeances[quoi] = t + 60000; return false; } // audio occupé : rappel abandonné, on réessaiera dans une minute
  rappelEnCours = true; echeances[quoi] = t + p; dernierRappel = t;
  if (!courant) scene.emote('salut', 'content', 2.5);
  parler(RAPPELS[quoi], null, '', 1, false, PRIO.rappel).then(() => pauseMs(1200)).finally(() => {
    rappelEnCours = false; dernierRappel = Date.now();
    minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), 1500);
  });
  return true;
}

/* ---------- Trois derniers abonnés ---------- */
const DUREE_ABOS = 6 * 3600000; // la liste survit à un rechargement pendant le même LIVE
let abonnes = (lire('videur_abonnes', []) || [])
  .filter(a => a && typeof a.nom === 'string' && a.nom && Date.now() - a.t < DUREE_ABOS)
  .map(a => ({ nom: a.nom.slice(0, 24), k: String(a.k || a.nom).toLowerCase(), paye: !!a.paye, t: a.t }))
  .filter((a, i, l) => l.findIndex(x => x.k === a.k) === i).slice(0, 3);
const bilanAbos = { recus: 0, sociaux: 0, bruts: [] };
function majAbonnes() {
  $('abonnes').replaceChildren(el('div', 'titre', 'DERNIERS ABONNÉS'), ...[0, 1, 2].map(i => {
    const a = abonnes[i];
    return el('div', a ? 'nom' : 'nom vide', a ? (a.paye ? '⭐ ' : '') + a.nom : i ? '·' : 'et toi ? 😉');
  }));
  $('etatAbos').textContent = `Abonnements reçus depuis l’ouverture : ${bilanAbos.recus} · messages « sociaux » reçus : ${bilanAbos.sociaux}`;
}
function abonner(nom, paye, essai = false) {
  if (!lance && !essai) return; // les essais du panneau marchent aussi avant le lancement
  const k = String(nom).toLowerCase();
  if (abonnes[0]?.k === k) { // même personne déjà en tête : seule l'étoile payante peut s'ajouter
    if (paye && !abonnes[0].paye) { abonnes[0].paye = true; if (!essai) { bilanAbos.recus++; ecrire('videur_abonnes', abonnes.filter(a => !a.essai)); } majAbonnes(); }
    return;
  }
  abonnes = [{ nom: nom.slice(0, 24), k, paye: !!paye, t: Date.now(), essai }, ...abonnes.filter(a => a.k !== k)].slice(0, 3);
  if (!essai) { bilanAbos.recus++; ecrire('videur_abonnes', abonnes.filter(a => !a.essai)); } // les essais ne sont jamais enregistrés
  majAbonnes();
}

/* ---------- Déroulement ---------- */
let prioritairesConsecutifs = 0;
const exempteExpiration = v => v._exempte ||= estPrioritaireFile(v) || v.masque || !!v.verdict?.securite || casSecurite(v.message, v.verdict) || casSecurite(v.avant, null);
function purgerFile() {
  if (!file.length) return;
  const { retires, restants } = expirationsFile(file, Date.now(), EXPIRATION_FILE, exempteExpiration);
  if (!retires.length) return;
  for (const v of retires) if (v.perso) { scene.retirer(v.perso); v.perso = null; }
  file.length = 0; file.push(...restants);
  stats.expires = (stats.expires || 0) + retires.length; // discret : compteur panneau, aucune annonce
  compteurs(); ranger();
}
async function servir() {
  if (courant || pause || !lance) return;
  purgerFile();
  if (rappelEnCours || rappeler()) return;
  if (!file.length) return;
  const choix = choisirProchain(file, prioritairesConsecutifs);
  prioritairesConsecutifs = choix.consecutifs;
  const g = generation, v = courant = file.splice(choix.index, 1)[0];
  const vite = file.length > 8 ? 1.8 : file.length > 3 ? 1.3 : 1, foule = file.length > 6;
  const perdu = () => g !== generation;
  if (!v.perso) v.perso = scene.arrivant(v.nom);
  ranger();
  if (v.verdict?.masque) v.masque = true; // verdict déjà préparé : appliquer son masquage dès l'arrivée
  banniere(''); carte(v, '', !v.verdict); // verdict inconnu : pseudo + « message reçu », jamais le texte brut
  await scene.presenter(v.perso, vite);
  if (perdu()) return;
  preparer();
  if (!v.verdict) { scene.reflechir(v.perso); bulle('Hmm…', null, 0); }
  const [res] = await Promise.all([obtenirVerdict(v), scene.attendre(.4 / vite)]);
  if (perdu()) return;
  let d = res;
  if (v.reponse && d.d === 'preuve') d = { ...d, d: 'non' };
  v.masque = v.masque || d.masque;
  // un cadeau ne force jamais l'entrée sur un cas de sécurité (mineur, arme, bagarre, ivre, insulte, masqué)
  if (v.vip && d.d !== 'oui' && !d.masque && !casSecurite(v.message, d) && !casSecurite(v.avant, null)) d = { d: 'oui', replique: 'Un VIP ? Pour toi, je ferme les yeux. Entre !', gag: 'aucun' };
  carte(v); // verdict connu : le texte ne s'affiche que s'il n'est pas masqué
  // Marco répète le message, seulement après le verdict de masquage
  if (cfg.lire && !foule && !v.masque && !v.reponse && v.message.length <= 70) { scene.reflechir(v.perso); await parler('« ' + v.message + ' » ?', v.nom, 'lu', vite); }
  if (perdu()) return;
  const fois = passages.get(v.k) || 0;
  passages.set(v.k, fois + 1); if (passages.size > 2000) passages.clear();
  vus.set(v.k, Date.now()); if (vus.size > 2000) vus.clear();
  let replique = d.replique;
  if (fois && d.source === 'local' && !v.reponse) replique = hasard(['Encore toi ?! ', 'Ah, te revoilà… ', 'Tu t’accroches, hein ? ']) + replique;
  // La scène : gag, gros plan, réplique
  if (d.gag && d.gag !== 'aucun' && !v.reponse && !(foule && Math.random() < .6)) { $('carte').style.visibility = 'hidden'; await scene.gag(v.perso, d.gag); $('carte').style.visibility = ''; }
  if (perdu()) return;
  if (cfg.zoom && !foule) scene.zoom(true);
  await parler(replique + (d.d === 'preuve' ? ' ' + d.question : ''), v.nom, '', vite, false, d.securite || d.delicat ? PRIO.securite : PRIO.verdict);
  if (perdu()) return;
  scene.zoom(false); carte(v, d.d);
  if (d.d === 'preuve') {
    jouer('preuve'); tampon('PREUVE ?', '#ffd23f'); eclair('#ffd23f'); scene.marquer(v.perso, 'preuve');
    await scene.demanderPreuve(v.perso); if (perdu()) return;
    v.question = d.question; v.verdict = null; v.demande = false;
    enPreuve.set(v.k, v);
    v.expire = setTimeout(() => { if (enPreuve.delete(v.k)) { bulle('Trop tard pour ta preuve, ' + v.nom + ' !', null, 3000); stats.non++; compteurs(); majAttente(); } }, DELAI_PREUVE);
    scene.retirer(v.perso); v.perso = null;
  } else if (d.d === 'oui') {
    stats.oui++; if (stats.habitues[v.nom] !== undefined || Object.keys(stats.habitues).length < 500) stats.habitues[v.nom] = (stats.habitues[v.nom] || 0) + 1;
    jouer('oui'); tampon('ENTRÉ ✓', '#3ddc84'); eclair('#3ddc84'); scene.marquer(v.perso, 'oui'); banniere('BIENVENUE AU PARADIS !', '#3ddc84');
    await scene.accepter(v.perso, Math.floor(Math.random() * 4), v.vip);
  } else if (!d.securite && (['arme', 'insulte'].includes(d.gag) || (d.masque && Math.random() < .5))) {
    stats.benne++;
    jouer('non'); tampon('BANNI ✕', '#ff4d66'); eclair('#ff2244'); scene.marquer(v.perso, 'non'); banniere('À LA BENNE !', '#ffb300');
    await Promise.all([scene.jeter(v.perso), chute(v, d, vite)]);
  } else {
    stats.non++;
    jouer('non'); tampon(d.securite ? 'PAS CE SOIR' : 'RECALÉ ✕', '#ff4d66'); eclair('#ff2244'); scene.marquer(v.perso, 'non'); banniere(d.intention === 'detresse' ? 'PRENDS SOIN DE TOI' : d.securite ? 'À BIENTÔT' : 'RENTRE CHEZ TOI !', '#ff4d66');
    await Promise.all([scene.refuser(v.perso, Math.floor(Math.random() * 4)), chute(v, d, vite)]);
  }
  if (perdu()) return;
  compteurs(); carte(null); tampon(''); banniere(''); courant = null; ranger();
  vus.set(v.k, Date.now());
  minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), 1500);
  await scene.attendre(.25 / vite);
}
// Quand la file est vide, Marco vit sa vie et interpelle le public
let calme = Date.now();
setInterval(() => {
  if (!lance || pause || courant || file.length || cadeauOccupe || rappelEnCours) { calme = Date.now(); return; }
  if (Date.now() - calme < 9000) return;
  calme = Date.now();
  scene.tic(hasard(['montre', 'muscles', 'baille', 'danse', 'lunettes']));
  if (Math.random() < .7) { const t = hasard(['Alors, personne veut entrer ?', 'Allez, invente-moi une bonne excuse.', 'Je m’ennuie… écrivez quelque chose !', 'Le premier qui me fait rire passe.', 'J’ai tout entendu dans ma vie. Surprends-moi.', 'Pas de timidité, le trottoir est froid.']); bulle(t, null, 4000); dire(t, 1, false, false, PRIO.rappel); }
}, 1000);
function abandonner(viderFile) {
  generation++; arbitre.vider();
  if (courant?.perso) scene.retirer(courant.perso);
  courant = null; carte(null); tampon(''); banniere(''); jetonTexte++; scene.zoom(false); $('bulle').replaceChildren();
  scene.emote('crois', 'neutre', .1);
  if (viderFile) { for (const v of file) if (v.perso) scene.retirer(v.perso); file.length = 0; for (const v of enPreuve.values()) clearTimeout(v.expire); enPreuve.clear(); vip.clear(); }
  ranger();
}
setInterval(() => { preparer(); servir(); }, 200);
setInterval(() => { purgerFile(); if ($('panneau').classList.contains('ouvert')) majDiagnostic(); }, 5000);

/* ---------- Cadeaux ---------- */
const series = new Map();
let fileCadeaux = [], cadeauOccupe = false;
function cadeau(e) {
  if (!lance) return;
  // les séries TikTok donnent un compteur cumulé : ne compter que l'augmentation
  let n = Math.max(1, e.repet);
  if (e.groupe || e.type === 1) {
    const k = e.cle + '|' + e.gid + '|' + (e.groupe || ''), avant = series.get(k);
    const deja = avant && Date.now() - avant.t < 15000 ? avant.n : 0;
    series.set(k, { n: e.fin ? 0 : n, t: Date.now() }); if (series.size > 500) series.clear();
    n -= deja; if (n <= 0) return;
  }
  stats.cadeaux += n; stats.pieces += e.pieces * n;
  if (e.pieces > 0 && (stats.donateurs[e.nom] !== undefined || Object.keys(stats.donateurs).length < 500)) stats.donateurs[e.nom] = (stats.donateurs[e.nom] || 0) + e.pieces * n;
  const niveau = e.pieces >= 100 ? 3 : e.pieces >= 10 ? 2 : 1;
  const deja = fileCadeaux.find(c => c.cle === e.cle && c.cadeau === e.cadeau);
  if (deja) deja.n += n;
  else {
    fileCadeaux.push({ ...e, n, niveau, t: Date.now() });
    const { gardees, abandonnees } = plafonnerAnnonces(fileCadeaux);
    if (abandonnees) { fileCadeaux = gardees; stats.annoncesPerdues = (stats.annoncesPerdues || 0) + abandonnees; }
  }
  if (niveau > 1) { const q = enPreuve.get(e.cle); if (q && !q.masque && !casSecurite(q.message, q.verdict)) { clearTimeout(q.expire); enPreuve.delete(e.cle); majAttente(); } }
  if (niveau === 1) {
    const v = file.find(x => x.k === e.cle);
    if (v) { v.vip = true; v.prioritaire = true; file.splice(file.indexOf(v), 1); file.unshift(v); v.rang = -1; ranger(); }
    else { vip.set(e.cle, true); }
  }
  compteurs(); annoncer();
}
function annoncer() {
  if (cadeauOccupe || !fileCadeaux.length || pause) return;
  const { annonce: c, abandonnees } = prochaineAnnonce(fileCadeaux, Date.now());
  if (abandonnees) { stats.annoncesPerdues = (stats.annoncesPerdues || 0) + abandonnees; compteurs(); }
  if (!c) return;
  cadeauOccupe = true;
  const quoi = (c.cadeau || 'un cadeau') + (c.n > 1 ? ' ×' + c.n : '');
  const s = el('span', '', `🎁 @${court(c.nom)} offre ${court(quoi, 20)}`); $('cadeau').replaceChildren(s); $('cadeau').style.display = 'block';
  jouer('cadeau');
  scene.effetCadeau(c.niveau); eclair(['#ff4d9d', '#ffd23f', '#ffffff'][c.niveau - 1]);
  let phrase;
  if (c.niveau === 3) {
    phrase = hasard([`TOURNÉE GÉNÉRALE ! Merci ${c.nom} ! Tout le monde entre !`, `${c.nom} est le roi de la nuit ! Ouvrez les portes !`]);
    scene.feteGenerale(8); scene.pluie(200, 0, 3.5, .5);
    scene.emote('danse', 'content', 6);
    const tous = [], restants = [];
    for (const v of file) (v.masque || casSecurite(v.message, v.verdict) || casSecurite(v.avant, null) ? restants : tous).push(v);
    file.length = 0; file.push(...restants); // les cas de sécurité restent en file, Marco les jugera normalement
    if (restants.length) phrase = `TOURNÉE GÉNÉRALE ! Merci ${c.nom} ! Tout le monde entre… enfin, presque : Marco veille.`;
    stats.oui += tous.length;
    tous.forEach((v, i) => { if (v.perso) { const p = v.perso; setTimeout(async () => { await scene.aller(p, -.2, -.6, 2.6, 'danse'); await scene.aller(p, 0, -2.2, 2.6, 'danse'); scene.retirer(p); }, i * 250); } });
    ranger();
  } else if (c.niveau === 2) {
    const concerne = file.find(x => x.k === c.cle) || (courant?.k === c.cle ? courant : null) || enPreuve.get(c.cle);
    if (concerne && (concerne.masque || casSecurite(concerne.message, concerne.verdict) || casSecurite(concerne.avant, null))) {
      // cadeau remercié, mais il n'achète pas l'entrée sur un cas de sécurité : Marco juge normalement
      phrase = `Merci ${c.nom} ! Beau cadeau… mais là, Marco juge quand même.`;
      scene.emote('salut', 'content', 2);
    } else {
      phrase = hasard([`${c.nom}, tapis rouge ! Tu passes en VIP !`, `Oh ! ${c.nom} régale. Entrée VIP immédiate !`]);
      scene.feteGenerale(3); scene.emote('salut', 'content', 2.5);
      if (courant?.k !== c.cle && !file.some(v => v.k === c.cle)) { const v = { nom: c.nom, k: c.cle, message: c.cadeau || '🎁', vip: true, prioritaire: true, arrivee: Date.now(), verdict: { d: 'oui', replique: 'Place au VIP ! Entre, c’est chez toi.' } }; file.unshift(v); ranger(); }
      else { const v = file.find(x => x.k === c.cle) || courant; v.vip = true; v.prioritaire = true; v.verdict = { d: 'oui', replique: 'Pour un VIP comme toi ? La porte est ouverte.' }; if (v !== courant) { file.splice(file.indexOf(v), 1); file.unshift(v); v.rang = -1; ranger(); } }
    }
  } else {
    phrase = hasard([`Merci ${c.nom} ! Ton prochain passage est en VIP.`, `Une petite attention ? ${c.nom}, je te retiens. VIP !`]);
    if (!courant) scene.emote('salut', 'content', 2);
  }
  bulle(phrase, null, 3500); dire(phrase, 1, false, false, PRIO.cadeau);
  setTimeout(() => { $('cadeau').style.display = 'none'; cadeauOccupe = false; annoncer(); }, fileCadeaux.length > 2 ? 1700 : 3200);
}

/* ---------- Objectif de likes : barre visible dès le lancement, même à zéro ---------- */
const PALIER = 1000;
let likes = 0;
function majLikes() {
  $('likes').style.display = 'block';
  $('likes').querySelector('i').style.width = (likes % PALIER) / PALIER * 100 + '%';
  $('likes').querySelector('span').textContent = `❤️ ${likes % PALIER} / ${PALIER} → FÊTE`;
}
function aimer(n) {
  const avant = Math.floor(likes / PALIER); likes += n; // comptés même avant le lancement
  majLikes();
  if (lance && Math.floor(likes / PALIER) > avant) {
    scene.feteGenerale(7); jouer('cadeau'); banniere('OBJECTIF LIKES : C’EST LA FÊTE !', '#ff6fb5');
    if (!courant) scene.emote('danse', 'content', 5);
    setTimeout(() => { if (!courant) banniere(''); }, 3500);
  }
}


/* ---------- Diagnostic Euler Stream (panneau uniquement, aucune donnée perso) ---------- */
const diag = { chat: 0, cadeaux: 0, cadeauxSansPieces: 0, likes: 0, abonnes: 0, sociaux: 0, inconnus: 0, perimes: 0, invalides: 0, doublons: 0,
  dernier: 0, typesInconnus: [], likesBruts: [] };
let diagMinuteur = 0;
function majDiagnostic() {
  const z = $('diagEuler'); if (!z) return;
  const age = diag.dernier ? Math.round((Date.now() - diag.dernier) / 1000) : null;
  const quand = diag.dernier ? new Date(diag.dernier).toLocaleTimeString('fr-FR') + (age > 5 ? ` (il y a ${age} s)` : '') : 'aucun pour le moment';
  const inconnus = diag.typesInconnus.map(x => `${x.type} ×${x.n}`).join(', ') || 'aucun';
  const likes = diag.likesBruts.map(x => `${x.valeur}→${x.retenu}`).join(' · ') || 'aucun';
  z.textContent = `Diagnostic Euler (depuis l’ouverture de la page)\nChat : ${diag.chat} · Cadeaux : ${diag.cadeaux} · Likes : ${diag.likes} · Abonnés : ${diag.abonnes} · Sociaux : ${diag.sociaux}\nCadeaux sans valeur : ${diag.cadeauxSansPieces} · Inconnus : ${diag.inconnus} · Périmés rejetés : ${diag.perimes} · Illisibles : ${diag.invalides} · Doublons : ${diag.doublons}\nDernier événement : ${quand}\nTypes inconnus : ${inconnus}\nLikes bruts reçus (valeur→retenue) : ${likes}`;
}
function noterDiag() { // affichage au plus une fois par seconde, même sous flood
  if (diagMinuteur) return;
  diagMinuteur = setTimeout(() => { diagMinuteur = 0; majDiagnostic(); }, 1000);
}

/* ---------- Connexion Euler Stream (reprise de « Trouve le mot ») ---------- */
const nombre = v => v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v);
const horodatage = d => { let ts = nombre(d.common?.createTime ?? d.createTime); if (ts && ts < 1e11) ts *= 1000; return ts || null; };
function extraire(paquet) {
  if (!paquet || typeof paquet !== 'object') return [];
  const liste = Array.isArray(paquet.messages) ? paquet.messages : [paquet], out = [];
  for (const m of liste) {
    if (!m) continue;
    const type = String(m.type || m.event || ''), d = m.data || {}, u = d.user || {};
    const chat = type === 'WebcastChatMessage' || type === 'chat', don = type === 'WebcastGiftMessage' || type === 'gift';
    if (type === 'WebcastLikeMessage' || type === 'like') { const brut = nombre(d.likeCount ?? d.count ?? d.like_count); const n = brut || 1; out.push({ genre: 'like', n: Math.min(n, 1000), brut, ts: horodatage(d), id: String(d.common?.msgId || d.msgId || '') || null }); continue; }
    // abonnement : message « social » de type suivi (un partage n'en est pas un), ou abonnement payant
    const social = type === 'WebcastSocialMessage' || type === 'social';
    const affichage = String(d.common?.displayText?.displayType ?? d.common?.displayText?.key ?? d.displayType ?? '');
    const paye = type === 'WebcastSubNotifyMessage' || type === 'subscribe';
    const suivi = type === 'follow' || (social && !/share/i.test(affichage) && (/follow/i.test(affichage) || Number(d.action) === 1));
    if (social) out.push({ genre: 'social', brut: m, ts: horodatage(d) });
    if (!chat && !don && !suivi && !paye && !social) { out.push({ genre: 'inconnu', typeBrut: (type || '(sans type)').slice(0, 60), ts: horodatage(d) }); continue; }
    const nom = u.uniqueId || u.displayId || u.unique_id || u.display_id || d.uniqueId || u.nickname;
    if (typeof nom !== 'string') { out.push({ genre: 'inconnu', typeBrut: (type + ' (sans pseudo)').slice(0, 60), ts: horodatage(d) }); continue; }
    const ts = horodatage(d);
    const id = d.common?.msgId || d.msgId || m.msgId;
    const base = { nom, cle: nom.toLowerCase(), ts: ts || null, id: id && id !== '0' ? String(id) : null };
    if (suivi || paye) { out.push({ ...base, genre: 'abo', paye, brut: m }); continue; }
    if (chat) {
      const im = u.profilePictureUrl || u.profilePicture || u.avatarThumb || u.avatar_thumb;
      const photo = [typeof im === 'string' ? im : null, im?.url?.[0], im?.urls?.[0], im?.urlList?.[0], im?.url_list?.[0]].find(x => typeof x === 'string' && x.startsWith('https://'));
      const texte = d.comment ?? d.content; if (typeof texte === 'string') out.push({ ...base, genre: 'chat', texte, photo }); continue;
    }
    const g = d.giftDetails || d.gift || d.extendedGiftInfo || {};
    const groupe = d.groupId ?? d.group_id;
    out.push({ ...base, genre: 'cadeau', gid: String(d.giftId ?? g.id ?? d.gift_id ?? g.giftName ?? '?'), cadeau: g.giftName || g.name || d.giftName || null,
      pieces: nombre(g.diamondCount ?? g.diamond_count ?? d.diamondCount) || 0,
      repet: nombre(d.repeatCount ?? d.repeat_count) || 1, fin: !!nombre(d.repeatEnd ?? d.repeat_end),
      type: nombre(g.giftType ?? g.type ?? d.giftType), groupe: groupe && String(groupe) !== '0' ? String(groupe) : null, brut: m });
  }
  return out;
}
const ids = new Set();
function recevoir(data) {
  if (typeof data !== 'string') { diag.invalides++; noterDiag(); return etat('Message au format inattendu.', 'att'); }
  let evts; try { evts = extraire(JSON.parse(data)); } catch { diag.invalides++; noterDiag(); return; }
  for (const e of evts) {
    diag.dernier = Date.now();
    if (e.id && e.genre !== 'social') { if (ids.has(e.id)) { diag.doublons++; continue; } ids.add(e.id); if (ids.size > 3000) ids.delete(ids.values().next().value); }
    if (estPerime(e.ts, Date.now())) { diag.perimes++; continue; } // trop ancien : compté, pas rejoué
    if (e.genre === 'inconnu') { diag.inconnus++; noterTypeInconnu(diag.typesInconnus, e.typeBrut); }
    else if (e.genre === 'social') { diag.sociaux++; bilanAbos.sociaux++; bilanAbos.bruts.push(e.brut); if (bilanAbos.bruts.length > 25) bilanAbos.bruts.shift(); majAbonnes(); }
    else if (e.genre === 'abo') { diag.abonnes++; abonner(e.nom, e.paye); }
    else if (e.genre === 'like') { diag.likes++; noterLikeBrut(diag.likesBruts, e.brut === null ? '(absent)' : e.brut, e.n, Date.now()); aimer(e.n); }
    else if (e.genre === 'cadeau') { diag.cadeaux++; if (!e.pieces) diag.cadeauxSansPieces++; bruts.push(e.brut); if (bruts.length > 25) bruts.shift(); cadeau(e); }
    else { diag.chat++; ajouterMessage(e.nom, e.texte, e.photo); }
  }
  noterDiag();
}
let ws = null, essais = 0, minuterie = 0, voulu = false;
function etat(t, c) { $('etat').textContent = t; $('etatP').className = 'calque ' + (c || ''); }
function connecter() {
  clearTimeout(minuterie);
  const pseudo = lire('tlm_pseudo', ''), cle = lire('tlm_cle', '');
  if (!pseudo || !cle) return etat('Saisis le pseudo et la clé.', '');
  fermer(); voulu = true; etat('Connexion…', 'att');
  const s = ws = new WebSocket('wss://ws.eulerstream.com?uniqueId=' + encodeURIComponent(pseudo) + '&apiKey=' + encodeURIComponent(cle));
  s.onopen = () => etat('Connecté.', 'ok');
  s.onmessage = e => { essais = 0; recevoir(e.data); };
  s.onclose = e => {
    if (s !== ws) return;
    ws = null;
    const fatals = { 4400: 'pseudo ou clé invalide', 4401: 'clé API refusée', 4403: 'accès refusé à ce compte' };
    if (fatals[e.code]) { voulu = false; return etat('Arrêt : ' + fatals[e.code] + ' (code ' + e.code + ')', ''); }
    if (!voulu) return etat('Déconnecté', '');
    let delai = Math.min(30, 2 ** Math.min(++essais, 5));
    if (e.code === 4404) delai = 15; if (e.code === 4429) delai = 60;
    etat(({ 4404: 'LIVE non détecté', 4429: 'trop de connexions', 4005: 'LIVE terminé' }[e.code] || 'Coupure') + ' (code ' + e.code + ') · nouvel essai dans ' + delai + ' s', 'att');
    minuterie = setTimeout(connecter, delai * 1000);
  };
}
function fermer() { if (ws) { const s = ws; ws = null; s.close(); } }
const reconnecter = () => { if (voulu && !ws) { essais = 0; connecter(); } };
addEventListener('online', reconnecter);
let verrou = null;
async function veille() { try { if (navigator.wakeLock) verrou = await navigator.wakeLock.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { veille(); reconnecter(); if (lance) ctx(); } });

/* ---------- Mode test ---------- */
const NOMS = ['lea.mrl', 'kevin_93', 'sofiane', 'mimi_la_star', 'tonton.gerard', 'jade', 'noah.off', 'ines_dnc', 'bigboss', 'chloe', 'yanis', 'mamie_disco', 'enzo', 'sarah.k', 'dj_pantoufle', 'lucas', 'amina', 'theo_le_vrai'];
const PHRASES = ['Je suis venu danser', 'Je viens mettre le bordel', 'Je connais le DJ', "J'ai oublié mon pantalon", 'Je suis le propriétaire', "Bonsoir monsieur, je peux entrer s'il vous plaît ?", "C'est mon anniversaire !", 'Votre costume est magnifique', "J'ai trop bu", 'Je viens avec mon poney', "J'ai 14 ans", 'Promis je ne ferai pas de bagarre', "J'ai pas d'argent", 'Je viens en claquettes chaussettes', 'La banane du mardi chante en violet', 'Mon copain m’a quitté, j’ai besoin de me changer les idées'];
let nTest = 0, auto = 0;
const testeur = () => hasard(NOMS) + '_' + (++nTest);
const faux = (niveau, nom) => ({ nom, cle: nom.toLowerCase(), gid: 't' + niveau, cadeau: ['Rose', 'Couronne', 'Lion'][niveau - 1], pieces: [1, 30, 500][niveau - 1], repet: 1, fin: true, type: 2, groupe: null });

/* ---------- Commandes ---------- */
function majEtatIA() { $('etatIA').textContent = cleIA() ? (etatIA.dernier || 'Clé enregistrée') : 'Mode simplifié (sans clé)'; }
// enlève la barre du navigateur et la barre d'état (causes habituelles d'une bande sombre)
function pleinEcran() {
  if (document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches) return;
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch {}
}
const actions = {
  pause() { pause = !pause; $('bPause').textContent = pause ? '⏵ Reprendre' : '⏸ Pause'; if (pause) { arbitre.vider(); memes.arreter(); } else annoncer(); },
  passer() { abandonner(false); },
  plein() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); },
  vider() { abandonner(true); },
  spectateur() { $('panneau').classList.remove('ouvert'); $('roue').style.display = 'none'; $('cadre').classList.add('spectateur'); pleinEcran(); },
  fermer() { $('panneau').classList.remove('ouvert'); },
  envoyer() { const t = $('saisie').value.trim(); if (t) { ajouterMessage(enPreuve.size ? enPreuve.values().next().value.nom : testeur(), t); $('saisie').value = ''; $('panneau').classList.remove('ouvert'); } },
  foule() { for (let i = 0; i < 8; i++) ajouterMessage(testeur(), hasard(PHRASES)); $('panneau').classList.remove('ouvert'); },
  auto() {
    if (auto) { clearInterval(auto); auto = 0; }
    else auto = setInterval(() => { const q = [...enPreuve.values()][0]; if (q && Math.random() < .5) ajouterMessage(q.nom, hasard(['Je te jure, regarde mon badge', 'Il adore la house et les frites', 'Euh… non en fait'])); else if (file.length < 5) ajouterMessage(testeur(), hasard(PHRASES)); }, 3000);
    $('bAuto').textContent = auto ? 'Arrêter le continu' : 'Spectateurs en continu';
  },
  don1() { cadeau(faux(1, file[1]?.nom || testeur())); }, don2() { cadeau(faux(2, testeur())); }, don3() { cadeau(faux(3, testeur())); },
  connecter() {
    const p = $('pseudo').value.trim().replace(/^@/, ''), c = $('cle').value.trim();
    if (p) ecrire('tlm_pseudo', p); if (c) ecrire('tlm_cle', c); $('cle').value = '';
    $('cle').placeholder = lire('tlm_cle', '') ? '•••••• enregistrée' : '';
    connecter();
  },
  deconnecter() { voulu = false; clearTimeout(minuterie); fermer(); etat('Déconnecté', ''); },
  oublier() { actions.deconnecter(); try { ['tlm_cle', 'videur_cle_ia'].forEach(k => localStorage.removeItem(k)); } catch {} $('cle').placeholder = ''; $('cleIA').placeholder = ''; majEtatIA(); },
  rapport() {
    if (!bruts.length) return etat('Aucun cadeau reçu depuis l’ouverture de la page.', '');
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(bruts, null, 1)], { type: 'application/json' })); a.download = 'rapport-cadeaux.json'; a.click();
  },
  async testerIA() {
    const c = $('cleIA').value.trim(); if (c) ecrire('videur_cle_ia', c); $('cleIA').value = '';
    if (!cleIA()) return majEtatIA();
    $('cleIA').placeholder = '•••••• enregistrée'; $('etatIA').textContent = 'Test en cours…';
    oublierPausesIA();
    const [r] = await jugerIA([{ message: 'Je ne viens pas pour me battre, juste pour danser' }], cleIA());
    $('etatIA').textContent = r ? `✅ L’IA répond : « ${r.replique} »` : '❌ ' + etatIA.dernier + '. Le mode simplifié prend le relais.';
  },
  oublierIA() { try { localStorage.removeItem('videur_cle_ia'); } catch {} $('cleIA').placeholder = ''; majEtatIA(); },
  likes() { aimer(300); },
  fauxAbo() { abonner('TEST_' + hasard(NOMS), false, true); $('panneau').classList.remove('ouvert'); },
  rapportAbos() {
    if (!bilanAbos.bruts.length) return void ($('etatAbos').textContent = 'Aucun message social reçu depuis l’ouverture de la page.');
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(bilanAbos.bruts, null, 1)], { type: 'application/json' })); a.download = 'rapport-abonnes.json'; a.click();
  },
  stopMeme() { memes.arreter(); },
  gags() { ['Je viens chanter', 'J’ai oublié mon pantalon', 'Je viens avec mon poney', 'Je te donne un billet', 'Votre costume est magnifique', 'Je suis le président', 'C’est mon anniversaire', 'J’ai un couteau'].forEach(t => ajouterMessage(testeur(), t)); $('panneau').classList.remove('ouvert'); },
  raz() { likes = 0; majLikes(); passages.clear(); memes.raz(); abonnes = []; ecrire('videur_abonnes', []); bilanAbos.recus = 0; majAbonnes(); stats = { benne: 0, oui: 0, non: 0, messages: 0, cadeaux: 0, pieces: 0, ignores: 0, expires: 0, annoncesPerdues: 0, habitues: {}, donateurs: {} }; classementDons = false; compteurs(); },
};
$('panneau').addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) actions[a](); });
$('saisie').addEventListener('keydown', e => { if (e.key === 'Enter') actions.envoyer(); });
$('roue').onclick = () => { compteurs(); majDiagnostic(); $('panneau').classList.toggle('ouvert'); };
let appui = 0;
$('titre').addEventListener('pointerdown', () => appui = setTimeout(() => { $('cadre').classList.remove('spectateur'); $('roue').style.display = ''; $('panneau').classList.add('ouvert'); }, 900));
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('titre').addEventListener(ev, () => clearTimeout(appui));
$('titre').addEventListener('contextmenu', e => e.preventDefault());
for (const [id, k] of [['cVoix', 'voix'], ['cSons', 'sons'], ['cMusique', 'musique'], ['cLire', 'lire'], ['cZoom', 'zoom'], ['cMenu', 'menu'], ['cRegles', 'regles']]) {
  $(id).checked = cfg[k];
  $(id).onchange = () => { cfg[k] = $(id).checked; ecrire('videur_cfg', cfg); if (k === 'musique') musique(); if (k === 'menu') majMenu(); if (k === 'voix' && !cfg.voix) arbitre.vider(); };
}
const majMenu = () => $('menu').style.display = cfg.menu ? '' : 'none';
majMenu();

/* ---------- Réglages de la voix de Marco ---------- */
$('choixVoix').onchange = () => { cfg.voixChoisie = $('choixVoix').value; ecrire('videur_cfg', cfg); choisirVoix(); };
$('hauteurVoix').oninput = () => { cfg.voixHauteur = bornerVoix($('hauteurVoix').value, .3, 1.2, .6); majReglagesVoix(); };
$('hauteurVoix').onchange = () => ecrire('videur_cfg', cfg);
$('vitesseVoix').oninput = () => { cfg.voixVitesse = bornerVoix($('vitesseVoix').value, .8, 1.4, 1.08); majReglagesVoix(); };
$('vitesseVoix').onchange = () => ecrire('videur_cfg', cfg);
$('testVoix').onclick = () => {
  if (!window.speechSynthesis) return majListeVoix();
  if (memes.enCours) { $('etatVoix').textContent = 'Un mème est en cours : attends sa fin, puis reteste la voix.'; return; }
  dire('Bienvenue au Paradis Club. Moi c’est Marco. Ici, c’est moi qui décide qui rentre.', 1, false, true);
};
choisirVoix();
$('pseudo').value = lire('tlm_pseudo', '');
if (lire('tlm_cle', '')) $('cle').placeholder = '•••••• enregistrée';
if (cleIA()) $('cleIA').placeholder = '•••••• enregistrée';
majEtatIA(); compteurs();

/* ---------- Réglages des mèmes ---------- */
for (const m of MEMES) {
  const b = el('button', 'cmd', '▶ ' + m.nom); b.dataset.meme = m.id;
  b.onclick = () => { if (!lance) return; if (memes.tester(m.id)) $('panneau').classList.remove('ouvert'); else majFichiers(); };
  $('testMemes').append(b);
}
$('cMemes').checked = cfg.memes;
$('cMemes').onchange = () => { cfg.memes = $('cMemes').checked; ecrire('videur_cfg', cfg); if (!cfg.memes) memes.arreter(); };
$('reposMemes').value = cfg.memesRepos;
$('reposMemes').onchange = () => { cfg.memesRepos = Number($('reposMemes').value); ecrire('videur_cfg', cfg); };
const majFichiers = () => $('fichiersMemes').textContent = memes.bilan().join('\n');
memes.precharger().then(majFichiers);
$('volumeMemes').value = cfg.memesVolume;
$('volumeMemes').onchange = () => { cfg.memesVolume = Number($('volumeMemes').value); ecrire('videur_cfg', cfg); };
$('rappels').value = cfg.rappels;
$('rappels').onchange = () => { cfg.rappels = Number($('rappels').value); ecrire('videur_cfg', cfg); programmerRappels(); };
majAbonnes(); majLikes();

/* ---------- Panneau des règles (affichage seul, le jeu continue) ---------- */
let fermetureRegles = 0;
function regles(ouvrir, duree = 30000) {
  clearTimeout(fermetureRegles);
  $('regles').classList.toggle('ouvert', ouvrir); $('comment').setAttribute('aria-expanded', ouvrir);
  $('cadre').classList.toggle('regles-ouvertes', ouvrir); scene.abaisser(ouvrir);
  if (ouvrir) fermetureRegles = setTimeout(() => regles(false), duree);
}
$('comment').onclick = () => regles(!$('regles').classList.contains('ouvert'));
$('regles').onclick = () => regles(false); // toucher le panneau (ou ✕) le ferme
setInterval(() => { if (cfg.regles && lance && !pause) regles(true, 15000); }, 180000);

addEventListener('pointerdown', () => { if (lance) ctx(); });
$('lancer').onclick = () => {
  pleinEcran(); lance = true; majLikes(); programmerRappels(); $('accueil').remove(); ctx(); veille(); musique();
  bulle('Bonsoir ! Qui veut entrer ?', null, 5000); dire('Bonsoir ! Qui veut entrer ?'); scene.emote('salut', 'content', 2.5);
  if (lire('tlm_pseudo', '') && lire('tlm_cle', '')) connecter();
};
chargerCerveau().then(() => { $('lancer').disabled = false; $('lancer').textContent = 'Ouvrir la boîte'; })
  .catch(() => { $('lancer').textContent = 'Fichier mots.json introuvable'; });
window.videur = { abonnes: () => abonnes, rappeler: q => { echeances[q] = 0; dernierRappel = 0; }, phraseRefus, memes, ajouterMessage, cadeau, recevoir, etat: () => ({ file: file.length, preuves: enPreuve.size, occupe: !!courant, stats }), diag: () => diag, arbitre, scene };
