// Logique du jeu : file d'attente, jugements, cadeaux, connexion Euler Stream, mode test.
const VERSION_JEU = 35; // affichée dans le panneau : vérifie la mise en ligne d'un coup d'œil
import { creerScene } from './scene.js?v=35';
import { chargerCerveau, etatCerveau, jugerLocal, habillerVerdict, jugerIA, iaDisponible, oublierPausesIA, etatIA, masqueRapide, verdictSecurite, casSecurite, contenuHaineux, REPLIQUE_HAINE, phraseMarco } from './cerveau.js?v=17';
import { MEMES, creerMemes, memeSeul, trouverMeme } from './memes.js?v=35';

const $ = id => document.getElementById(id);
const lire = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
// E25 : écritures fréquentes (stats, abonnés) regroupées, au plus une
// toutes les 5 s par clé, vidées quand la page passe en arrière-plan.
const ecrituresDifferees = new Map(); let minuteurEcriture = 0;
function ecrireDiffere(k, v) {
  ecrituresDifferees.set(k, v);
  if (!minuteurEcriture) minuteurEcriture = setTimeout(viderEcrituresDifferees, 5000);
}
function viderEcrituresDifferees() {
  clearTimeout(minuteurEcriture); minuteurEcriture = 0;
  for (const [k, v] of ecrituresDifferees) ecrire(k, v);
  ecrituresDifferees.clear();
}
addEventListener('pagehide', viderEcrituresDifferees);
const hasard = a => a[Math.floor(Math.random() * a.length)];
const el = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
// Haine/extrémisme (v19) : un pseudo haineux n'est jamais affiché ni prononcé
// tel quel (la clé interne, elle, reste distincte pour la file et les cadeaux).
const nomSur = n => contenuHaineux(n) ? 'spectateur' : n;

const MAX_FILE = 40, VISIBLES = 5, DELAI_PREUVE = 40000, REPOS = 15000; // VISIBLES : personnages 3D dans le champ portrait (E10/V2), le reste en bandeau EN FILE
const EXPIRATION_FILE = 180000;   // un visiteur normal attend au plus 3 minutes
const SEUIL_ANTI_FAMINE = 3;      // après 3 prioritaires d'affilée, un normal passe
const MAX_ANNONCES = 6, EXPIRATION_ANNONCE = 30000; // annonces cadeaux plafonnées
const PEREMPTION_EULER = 120000;  // événement Euler de plus de 2 minutes : périmé
// AB-VALIDATION-DEBUT
// Validation du stockage local, champ par champ : une forme corrompue ou
// ancienne retombe sur les défauts au lieu de tuer le module (E3).
const objetSimple = v => !!v && typeof v === 'object' && !Array.isArray(v);
const nombreBorne = (v, min, max, defaut) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return defaut;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut;
};
const boolStrict = (v, defaut) => typeof v === 'boolean' ? v : defaut;
const choixValide = (v, options, defaut) => options.includes(Number(v)) && v !== null && v !== '' && typeof v !== 'boolean' ? Number(v) : defaut;
function validerCfg(brut) {
  const d = { voix: true, voixChoisie: '', voixHauteur: .6, voixVitesse: 1.08, sons: true, musique: true, noel35: false, musiqueVolume: .6, lire: true, zoom: true, menu: true, regles: false, memes: true, memesRepos: 60, memesVolume: 1, rappels: 6 };
  if (!objetSimple(brut)) return d;
  for (const k of ['voix', 'sons', 'musique', 'noel35', 'lire', 'zoom', 'menu', 'regles', 'memes']) d[k] = boolStrict(brut[k], d[k]);
  d.voixChoisie = typeof brut.voixChoisie === 'string' ? brut.voixChoisie.slice(0, 200) : '';
  d.voixHauteur = nombreBorne(brut.voixHauteur, .3, 1.2, .6);
  d.voixVitesse = nombreBorne(brut.voixVitesse, .8, 1.4, 1.08);
  d.memesRepos = choixValide(brut.memesRepos, [30, 60, 120, 300], 60);
  d.memesVolume = choixValide(Number(brut.memesVolume) === 2.2 ? 1.6 : brut.memesVolume, [.6, 1, 1.6], 1); // ancien 2,2 sans effet -> plafond réel
  d.rappels = choixValide(brut.rappels, [0, 4, 6, 10], 6);
  d.musiqueVolume = nombreBorne(brut.musiqueVolume, 0, 1, .6);
  return d;
}
// Classements indexés par clé minuscule (Lea = lea, __proto__ sans danger
// sur objet sans prototype), nom d'affichage gardé à part, plafond par
// éviction des plus faibles. Migration : les anciennes clés à casse
// mélangée sont fusionnées (somme), le nom du plus gros contributeur gagne.
function validerClassement(brut, max = 500) {
  const out = Object.create(null);
  if (!objetSimple(brut)) return out;
  const parCle = new Map();
  for (const [nom, valeur] of Object.entries(brut)) {
    if (typeof nom !== 'string' || !nom.trim()) continue;
    const n = nombreBorne(valeur, 0, 1e12, NaN);
    if (!Number.isFinite(n) || n <= 0) continue;
    const cle = nom.trim().toLowerCase().slice(0, 60);
    const avant = parCle.get(cle);
    parCle.set(cle, { total: (avant?.total || 0) + Math.floor(n),
      nom: !avant || Math.floor(n) > avant.part ? nom.trim().slice(0, 60) : avant.nom,
      part: Math.max(avant?.part || 0, Math.floor(n)) });
  }
  const entrees = [...parCle.entries()].sort((a, b) => b[1].total - a[1].total);
  for (const [cle, e] of entrees.slice(0, max)) out[cle] = e.total;
  const noms = Object.create(null);
  for (const [cle, e] of entrees.slice(0, max)) noms[cle] = e.nom;
  Object.defineProperty(out, '__noms', { value: noms }); // non énumérable : jamais sérialisé ni compté
  return out;
}
function nomsClassement(classement, brutNoms) {
  const noms = Object.create(null);
  for (const cle of Object.keys(classement)) {
    if (cle === '__noms') continue;
    const fourni = objetSimple(brutNoms) && typeof brutNoms[cle] === 'string' && brutNoms[cle].trim()
      ? brutNoms[cle].trim().slice(0, 60) : null;
    noms[cle] = fourni || classement.__noms?.[cle] || cle;
  }
  return noms;
}
function validerStats(brut) {
  const d = { oui: 0, non: 0, benne: 0, messages: 0, cadeaux: 0, pieces: 0, ignores: 0, expires: 0, annoncesPerdues: 0, habitues: Object.create(null), donateurs: Object.create(null), habituesNoms: Object.create(null), donateursNoms: Object.create(null) };
  if (!objetSimple(brut)) return d;
  for (const k of ['oui', 'non', 'benne', 'messages', 'cadeaux', 'pieces', 'ignores', 'expires', 'annoncesPerdues'])
    d[k] = Math.floor(nombreBorne(brut[k], 0, 1e12, 0));
  d.habitues = validerClassement(brut.habitues);
  d.donateurs = validerClassement(brut.donateurs);
  d.habituesNoms = nomsClassement(d.habitues, brut.habituesNoms);
  d.donateursNoms = nomsClassement(d.donateurs, brut.donateursNoms);
  return d;
}
// AB-VALIDATION-FIN
const cfg = validerCfg(lire('videur_cfg', {}));
if (!cfg.noel35) { cfg.noel35 = true; cfg.musique = true; try { ecrire('videur_cfg', cfg); } catch {} } // v35 Noël : activée une fois, ensuite le réglage de Mehdi reste maître
let stats = validerStats(lire('videur_stats', {}));
const bruts = [];

const file = [];            // visiteurs en attente
const enPreuve = new Map(); // cle -> visiteur à qui le videur a posé une question
const vip = new Map();      // cle -> priorité offerte par un petit cadeau
const vus = new Map();      // cle -> dernier passage
const securiteRecente = new Map(); // cle -> heure du dernier cas sécurité (cadeaux différés)
function noterSecurite(k) {
  if (!k) return;
  securiteRecente.set(k, Date.now());
  if (securiteRecente.size > 500) securiteRecente.delete(securiteRecente.keys().next().value);
}
const estSecuriteRecente = k => Date.now() - (securiteRecente.get(k) || 0) < 600000;
let courant = null, pause = false, pauseDebut = 0, lance = false, generation = 0;
/* ---------- v30 : intérieur visible, mur des légendes, statuts,
   missions collectives, événement DJ, jackpot ----------
   La piste est un vrai état : seuls les acceptés y entrent, avec pseudo
   et badge de statut, elle se remplit jusqu'à capacité puis fête et
   réouverture. Le mur garde les meilleures raisons de la soirée. */
// V30-CLUB-DEBUT
const CAPACITE_CLUB = 24, MISSION_ENTREES = 50, DJ_LIKES = 100, DJ_DUREE_MS = 30000;
function statutPour(entrees, pieces) {
  if (entrees >= 10 || pieces >= 500) return { id: 'legende', badge: '👑', nom: 'Légende' };
  if (entrees >= 3 || pieces >= 50) return { id: 'vip', badge: '💎', nom: 'VIP' };
  if (entrees >= 1) return { id: 'habitue', badge: '⭐', nom: 'Habitué' };
  return { id: 'nouveau', badge: '', nom: 'Nouveau' };
}
function scoreRaison(message, bonus = 0) {
  const m = String(message || '').trim();
  const mots = m.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(10 + Math.min(30, m.length / 2) + Math.min(20, mots * 2) + bonus));
}
function creerClub({ capacite = CAPACITE_CLUB, missionObjectif = MISSION_ENTREES } = {}) {
  let piste = [], mur = [], mission = 0, objectif = missionObjectif, missionsReussies = 0;
  let dj = null, dernierDJ = Date.now(); // premier DJ auto après ~10 min, pas dès l'ouverture
  return {
    entrer({ nom, k, badge = '', raison = '', score = 0 }) {
      const deja = piste.find(x => x.k === k);
      let rotation = false;
      if (deja) { deja.badge = badge || deja.badge; }
      else if (piste.length < capacite) piste.push({ nom, k, badge, depuis: Date.now() });
      else { piste.shift(); piste.push({ nom, k, badge, depuis: Date.now() }); rotation = true; } // v32 : la piste tourne, le compteur ne retombe jamais à 0
      if (raison) {
        mur = mur.filter(x => x.k !== k);
        mur.push({ nom, k, badge, raison: String(raison).slice(0, 70), score });
        mur.sort((a, b) => b.score - a.score);
        mur = mur.slice(0, 5);
      }
      mission++;
      const missionReussie = mission >= objectif;
      if (missionReussie) { missionsReussies++; mission = 0; objectif += 25; }
      return { plein: piste.length >= capacite && !rotation, rotation, missionReussie, dansClub: piste.length };
    },
    rouvrir() { piste = []; },
    demarrerDJ(maintenant = Date.now(), likesRequis = DJ_LIKES, dureeMs = DJ_DUREE_MS) {
      if (dj) return null;
      dj = { debut: maintenant, fin: maintenant + dureeMs, likes: 0, requis: likesRequis };
      dernierDJ = maintenant;
      return { ...dj };
    },
    noterLikes(n, maintenant = Date.now()) {
      if (!dj) return null;
      if (maintenant > dj.fin) { const echec = { ...dj, reussi: false }; dj = null; return echec; }
      dj.likes += Math.max(0, Math.floor(n || 0));
      if (dj.likes >= dj.requis) { const reussi = { ...dj, reussi: true }; dj = null; return reussi; }
      return { ...dj, reussi: null };
    },
    etatDJ(maintenant = Date.now()) {
      if (dj && maintenant > dj.fin) { const echec = { ...dj, reussi: false }; dj = null; return echec; }
      return dj ? { ...dj, reussi: null } : null;
    },
    get dernierDJ() { return dernierDJ; },
    raz() { piste = []; mur = []; mission = 0; objectif = missionObjectif; missionsReussies = 0; dj = null; dernierDJ = Date.now(); },
    etat() {
      return { piste: piste.map(x => ({ ...x })), mur: mur.map(x => ({ ...x })),
        dansClub: piste.length, capacite, places: Math.max(0, capacite - piste.length),
        mission, objectif, missionsReussies, dj: dj ? { ...dj } : null };
    },
  };
}
// V30-CLUB-FIN
const club = creerClub();
const statutSpectateur = (k, vipGift = false) => {
  const s = statutPour(stats.habitues[k] || 0, stats.donateurs[k] || 0);
  if (vipGift && s.id === 'nouveau') return { id: 'vip', badge: '💎', nom: 'VIP' };
  if (vipGift && s.id === 'habitue') return { id: 'vip', badge: '💎', nom: 'VIP' };
  return s;
};
let signaturePiste = '', minuteurReouverture = 0, minuteurJackpot = 0;
let minuteurInterieur = 0, dernierApercuInterieur = 0, dernierEntreK = '';
let rotationRangs = 0, minuteurRotation = 0, finInterieur = 0; // v33 : les rangs tournent, chacun passe devant en grand
function confettisInterieur(n = 70) {
  const z = $('confettisInterieur'); if (!z) return;
  const couleurs = ['#ff2d95', '#ffd23f', '#3ddc84', '#6fe8ff', '#c2a8ff'];
  const morceaux = [];
  for (let i = 0; i < n; i++) {
    const c = el('i');
    c.style.left = (Math.random() * 98) + '%';
    c.style.background = couleurs[i % couleurs.length];
    c.style.animationDuration = (2.2 + Math.random() * 1.8) + 's';
    c.style.animationDelay = (Math.random() * .5) + 's';
    morceaux.push(c);
  }
  z.replaceChildren(...morceaux);
  setTimeout(() => { if (z.firstChild === morceaux[0]) z.replaceChildren(); }, 5200);
}
function montrerInterieur(duree = 3800) {
  if (!lance || pause || $('panneau')?.classList.contains('ouvert')) return false;
  const z = $('interieur'); if (!z) return false;
  signaturePiste = ''; majPiste();
  $('bulle')?.replaceChildren(); // v32 : bulle porte effacée en entrant
  z.classList.add('visible'); $('cadre').classList.add('interieur-ouvert');
  dernierApercuInterieur = Date.now();
  clearInterval(minuteurRotation); // v33 : rotation des rangs toutes les 5 s
  minuteurRotation = setInterval(() => {
    if (!interieurVisible() || club.etat().dansClub <= 8) return;
    rotationRangs += 8; signaturePiste = ''; majPiste();
  }, 5000);
  clearTimeout(minuteurInterieur);
  // v33 : un affichage plus court (fête) ne referme jamais l'intérieur
  // avant la fin déjà prévue (ex. bouton CLUB 9 s).
  if (duree > 0) {
    finInterieur = Math.max(finInterieur, Date.now() + duree);
    minuteurInterieur = setTimeout(cacherInterieur, Math.max(0, finInterieur - Date.now()));
  } else finInterieur = Infinity;
  return true;
}
function cacherInterieur() {
  finInterieur = 0;
  clearTimeout(minuteurInterieur); clearInterval(minuteurRotation);
  $('interieur')?.classList.remove('visible'); $('cadre')?.classList.remove('interieur-ouvert');
}
const interieurVisible = () => !!$('interieur')?.classList.contains('visible');
function majPiste() {
  const zone = $('piste'); if (!zone) return;
  const e = club.etat();
  const signature = JSON.stringify([e.piste.map(x => x.k + x.badge), e.mur.map(x => x.k + x.score),
    e.mission, e.objectif, e.dj ? [e.dj.likes, e.dj.requis] : null, dernierEntreK, rotationRangs]);
  if (signature === signaturePiste) return;
  signaturePiste = signature;
  const titre = `🪩 ${e.dansClub} DANS LE CLUB · ${e.places} place${e.places > 1 ? 's' : ''}`;
  const mission = `🎯 Mission : ${e.mission}/${e.objectif} entrées → fête géante`; // v32 : toujours synchronisée, le DJ est dans le booth
  const jauge = 'scaleX(' + Math.min(1, e.mission / e.objectif) + ')';
  $('clubTitre').textContent = titre;
  $('missionTexte').textContent = mission;
  $('missionBarre').style.transform = jauge;
  if ($('clubTitreGrand')) $('clubTitreGrand').textContent = titre;
  if ($('missionTexteGrand')) $('missionTexteGrand').textContent = mission;
  if ($('missionBarreGrand')) $('missionBarreGrand').style.transform = jauge;
  if ($('djEtat')) $('djEtat').textContent = e.dj
    ? `Tapotez ! ${Math.min(e.dj.likes, e.dj.requis)}/${e.dj.requis} likes → danse générale`
    : e.dansClub ? 'Tout le monde danse !' : 'La piste vous attend !';
  // v31 : tous les entrés visibles, pseudos entiers. Les plus récents
  // devant en grand, les anciens en fond plus petits mais visibles.
  // v33 : rangs 8/8/8 et rotation — l'ordre tourne par groupes de 8,
  // donc chaque danseur finit devant en grand, pseudo lisible.
  const decalage = e.piste.length ? rotationRangs % e.piste.length : 0;
  const ordre = e.piste.slice(decalage).concat(e.piste.slice(0, decalage));
  const fond = ordre.slice(0, 8), milieu = ordre.slice(8, 16), devant = ordre.slice(16, 24);
  const remplir = (id, liste, base, ref, plancher) => {
    const zoneR = $(id); if (!zoneR) return;
    zoneR.replaceChildren(...liste.map(x => {
      let h = 0; for (const c of x.k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const d = el('div', 'danseurGrand style' + (h % 4) + (x.k === dernierEntreK ? ' nouveau' : ''));
      const img = el('i');
      // v33 : deux poses de danse (bras levés / pas de côté) en fondu,
      // décalées par danseur pour ne pas danser en robot synchronisé.
      img.style.setProperty('--posx', (h % 8) * (100 / 7) + '%');
      img.style.setProperty('--delai', (-(h % 12) * .11) + 's');
      img.append(el('b', 'pose poseA'), el('b', 'pose poseB'));
      const texte = (x.badge ? x.badge + ' ' : '') + '@' + x.nom;
      // v33 : coupures propres aux _ et . pour équilibrer les 2 lignes.
      const etiquette = el('span', '', texte.replace(/([_.])/g, '$1\u200b'));
      // v33 : police adaptative douce (racine), plancher lisible relevé,
      // pseudo toujours entier, au plus 2 lignes.
      etiquette.style.fontSize = Math.max(plancher, base * Math.min(1, Math.sqrt(ref / Math.max(1, texte.length)))) + 'cqw';
      d.append(img, etiquette);
      return d;
    }));
  };
  remplir('rangeeDevant', devant, 3.4, 14, 2.65);
  remplir('rangeeMilieu', milieu, 3.05, 13, 2.4);
  remplir('rangeeFond', fond, 2.75, 12, 2.2);
  $('pisteVideGrand')?.classList.toggle('visible', !e.piste.length);
  const nouveau = e.piste.find(x => x.k === dernierEntreK);
  if ($('bienvenueClub')) $('bienvenueClub').textContent = nouveau && e.piste.length <= 8 ? '🎉 BIENVENUE @' + nouveau.nom + ' !' : '';
  // Mur géant de l'intérieur : pseudos et raisons entiers, jamais alterné.
  const mur = $('murGeant');
  if (mur) {
    const lignes = [el('div', 'murTitre', '👑 MUR DES LÉGENDES')];
    if (!e.mur.length) lignes.push(el('div', 'murVide', 'La meilleure raison de la soirée sera affichée ici en géant !'));
    e.mur.slice(0, 3).forEach((x, i) => {
      const d = el('div', 'legendeGeante' + (i === 0 ? ' premier' : ''));
      d.append(el('i', '', ['🥇', '🥈', '🥉'][i]),
        el('b', '', (x.badge ? x.badge + ' ' : '') + '@' + x.nom),
        el('small', '', '« ' + x.raison + ' »'));
      lignes.push(d);
    });
    mur.replaceChildren(...lignes);
  }
}
function feteClub(texte, phrase) {
  montrerInterieur(6000); confettisInterieur(90);
  try { scene.feteGenerale(8); scene.pluie(220, .2, 3.8, .6); scene.applaudir(file.filter(v => v.perso && !visiteurSecurite(v)).map(v => v.perso), 5); } catch {}
  danserFete(6);
  banniere(texte, '#ffd23f');
  if (phrase) { bulle(phrase, null, 4500, true); dire(phrase, 1, false, false, PRIO.cadeau); }
}
function enregistrerEntreeClub(v, bonusScore = 0) {
  if (!v || v._clubEntre || visiteurSecurite(v) || contenuHaineux(v.nom)) return null;
  v._clubEntre = true;
  const statut = statutSpectateur(v.k, !!v.vip);
  const raison = !v.masque && !contenuHaineux(v.message) ? v.message : '';
  const res = club.entrer({ nom: nomSur(v.nom), k: v.k, badge: statut.badge,
    raison, score: raison ? scoreRaison(raison, bonusScore + (v.vip ? 15 : 0)) : 0 });
  dernierEntreK = v.k; rotationRangs = 0; // v33 : le nouveau entré démarre devant
  signaturePiste = ''; majPiste(); signatureCompteurs = ''; compteurs();
  if (res.missionReussie)
    setTimeout(() => feteClub('MISSION RÉUSSIE : FÊTE GÉANTE !',
      'Mission réussie, la famille ! Le DJ monte le son, tout le monde danse !'), 1200);
  if (res.plein) // v32 : fête quand la piste se remplit, puis rotation sans vider
    setTimeout(() => feteClub('CLUB COMPLET : C’EST LA FÊTE !',
      'Club complet ! On danse un coup, la piste tourne pour les suivants !'), res.missionReussie ? 3500 : 1200);
  else if (res.rotation && !interieurVisible()) banniere('🪩 LA PISTE TOURNE : place aux suivants !', '#3ddc84');
  return res;
}
function afficherJackpot(nom) {
  const z = $('jackpot'); if (!z || contenuHaineux(nom)) return;
  $('panneau')?.classList.remove('ouvert'); // le jackpot intérieur prend l'écran
  banniere(''); // le jackpot prend le centre, rien d'autre par-dessus
  z.replaceChildren(el('small', '', '👑 JACKPOT 👑'), el('b', '', '@' + nomSur(nom)),
    el('span', '', 'TOURNÉE GÉNÉRALE !'));
  montrerInterieur(5500); confettisInterieur(110);
  z.classList.remove('visible'); void z.offsetWidth; z.classList.add('visible');
  try { scene.pluie(260, .2, 4, .6); scene.feteGenerale(8); } catch {}
  clearTimeout(minuteurJackpot);
  minuteurJackpot = setTimeout(() => z.classList.remove('visible'), 4500);
}
function demarrerEvenementDJ() {
  if (!lance || pause || !club.etat().dansClub) return false;
  const dj = club.demarrerDJ(); if (!dj) return false;
  signaturePiste = ''; majPiste(); montrerInterieur(5000);
  banniere('🎧 LE DJ MET UN SON : TAPOTEZ !', '#6fe8ff');
  bulle('Le DJ met un son ! Tapotez fort, si on atteint l’objectif, danse générale !', null, 4500, true);
  dire('Le DJ met un son ! Tapotez fort, danse générale si on atteint l’objectif !', 1, false, false, PRIO.cadeau);
  return true;
}
setInterval(() => { // événement DJ périodique + expiration, sans bloquer les verdicts
  if (!lance || pause) return;
  const avant = club.etat().dj;
  const etat = club.etatDJ();
  if (avant && etat && etat.reussi === false) {
    signaturePiste = ''; majPiste();
    bulle('Le DJ range son son… tapotez plus fort la prochaine fois !', null, 3500, true);
  } else if (avant) { signaturePiste = ''; majPiste(); }
  if (!club.etat().dj && club.etat().dansClub > 0 && Date.now() - club.dernierDJ > 600000)
    demarrerEvenementDJ();
}, 5000);

// Mode dégradé sans 3D (WebGL refusé…) : même API, animations raccourcies,
// le jeu logique, le panneau et les verdicts continuent de fonctionner.
function sceneDegradee() {
  const delai = d => new Promise(r => setTimeout(r, Math.min(400, Math.max(0, (d || .3) * 1000))));
  const rien = () => {};
  return {
    fps: 0, ratio: 0, contextePerdu: true, degradee: true,
    arrivant: nom => ({ nom }), retirer: rien, placer: () => delai(.2), aller: () => delai(.3),
    attendre: delai, anime: (d, f) => delai(d), presenter: () => delai(.3), reflechir: rien,
    parler: rien, accepter: () => delai(.4), refuser: () => delai(.4), jeter: () => delai(.4),
    demanderPreuve: () => delai(.4), gag: () => delai(.4), tic: () => delai(.3),
    emote: () => delai(.2), feteGenerale: rien, pluie: rien, marquer: rien,
    effetCadeau: rien, zoom: rien, portes: rien, annuler: rien, danserAvec: rien, marquerFile: rien, applaudir: rien,
    infos: () => ({ appels: 0, triangles: 0 }),
  };
}
let scene, erreurScene = '';
try { scene = creerScene($('scene')); }
catch (e) { erreurScene = String(e?.message || e || 'WebGL indisponible'); scene = sceneDegradee(); }
window.__videurPret = true;
document.getElementById('diagnosticDemarrage')?.remove();


/* ---------- Logique P1 (arbitre audio, file, annonces, diagnostic) ---------- */
// P1-LOGIQUE-DEBUT
const PRIO = { securite: 0, verdict: 1, cadeau: 2, meme: 2.5, rappel: 3 }; // réaction mème : après les cadeaux, abandonnée si un verdict arrive
const dureeEstimee = (texte, vitesse) => Math.min(25000, Math.max(2500, texte.length / (10 * Math.max(.5, vitesse || 1)) * 1000 + 2500));
// File de parole prioritaire : les verdicts ne se perdent pas pendant un mème,
// les rappels sont abandonnés si l'audio est occupé, un minuteur de secours
// libère l'arbitre si la fin de phrase n'arrive jamais.
function creerArbitreAudio({ prononcer, annulerPrononciation, memeEnCours, programmer = setTimeout, annulerMinuteur = clearTimeout, delaiApresCancel = 0 }) {
  let enCours = null, file = [], seq = 0, secours = 0, repriseMinuteur = 0, attenteCancel = false;
  const statsAudio = { rejets: 0, purges: 0, interruptions: 0 };
  const finirItem = item => { const f = item.auFin; item.auFin = null; if (f) try { f(); } catch {} };
  function terminer(item) {
    if (enCours !== item) return;
    annulerMinuteur(secours); enCours = null; finirItem(item); pomper();
  }
  // Après un cancel() de la synthèse, laisser 50-100 ms avant de reparler :
  // sur certains Android, un speak() synchrone juste après cancel() est muet.
  function apresCancel() {
    if (!delaiApresCancel) return;
    attenteCancel = true;
    programmer(() => { attenteCancel = false; pomper(); }, delaiApresCancel);
  }
  function pomper() {
    if (enCours || !file.length || attenteCancel) return;
    if (memeEnCours()) { // la phrase attend la fin du mème, elle n'est pas perdue
      annulerMinuteur(repriseMinuteur);
      repriseMinuteur = programmer(pomper, 250);
      return;
    }
    const item = enCours = file.shift();
    secours = programmer(() => { // fin de phrase jamais reçue : on libère
      if (enCours !== item) return;
      enCours = null; finirItem(item);
      try { annulerPrononciation(); } catch {} apresCancel(); pomper();
    }, dureeEstimee(item.texte, item.vitesseEffective));
    try { prononcer(item, () => terminer(item)); } catch { terminer(item); }
  }
  function vider() {
    const attente = file; file = [];
    annulerMinuteur(repriseMinuteur); annulerMinuteur(secours);
    attente.forEach(finirItem);
    if (enCours) { const item = enCours; enCours = null; finirItem(item); try { annulerPrononciation(); } catch {} apresCancel(); }
  }
  function dire(item) {
    item = { vite: 1, priorite: PRIO.verdict, enchaine: false, force: false, ...item, seq: seq++ };
    if (item.force) vider(); // parole immédiate (réservé aux appels explicites, plus au test voix)
    else if (item.priorite >= PRIO.rappel && (enCours || file.length || memeEnCours())) { statsAudio.rejets++; finirItem(item); return false; }
    // E17 : un nouveau verdict ne purge que les phrases périmées du même
    // visiteur (ou sans visiteur identifié) ; sécurité, cadeaux (niveau
    // connu) et verdicts d'autres visiteurs sont conservés.
    if (!item.enchaine && item.priorite <= PRIO.verdict) {
      const gardees = [];
      for (const p of file) {
        const protege = p.priorite === PRIO.securite || p.niveau >= 1 ||
          (p.visiteur && item.visiteur && p.visiteur !== item.visiteur);
        if (protege) gardees.push(p); else { statsAudio.purges++; finirItem(p); }
      }
      file = gardees;
    }
    // Une phrase de sécurité interrompt une phrase non-sécurité en cours.
    if (item.priorite === PRIO.securite && enCours && enCours.priorite > PRIO.securite) {
      const interrompu = enCours; enCours = null; annulerMinuteur(secours);
      statsAudio.interruptions++; finirItem(interrompu);
      try { annulerPrononciation(); } catch {} apresCancel();
    }
    const plafond = item.priorite === PRIO.securite ? 12 : 8;
    if (file.length >= plafond) { // plafond : on abandonne la phrase la moins prioritaire
      let idx = -1;
      file.forEach((p, i) => { if (p.priorite > item.priorite && (idx < 0 || p.priorite >= file[idx].priorite)) idx = i; });
      if (idx < 0) { statsAudio.rejets++; finirItem(item); return false; }
      finirItem(file.splice(idx, 1)[0]); statsAudio.purges++;
    }
    file.push(item);
    file.sort((a, b) => a.priorite - b.priorite || a.seq - b.seq);
    pomper();
    return true;
  }
  return {
    dire, vider, reprise: pomper, stats: statsAudio,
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
  // E15 : une réponse de preuve n'est jamais retardée par l'anti-famine,
  // même si un VIP s'est glissé devant elle.
  const idxReponse = file.findIndex(v => v.reponse);
  if (idxReponse >= 0) return { index: idxReponse, consecutifs };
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
  for (const v of file) {
    const d = typeof delai === 'function' ? delai(v) : delai;
    (maintenant - (v.arrivee || maintenant) > d && !exempte(v) ? retires : restants).push(v);
  }
  return { retires, restants };
}
const valeurAnnonce = c => (c.pieces || 0) * (c.n || 1);
const trierAnnonces = liste => [...liste].sort((a, b) => b.niveau - a.niveau || valeurAnnonce(b) - valeurAnnonce(a) || a.t - b.t);
// Plafond d'annonces : on garde les plus importantes, les petites en trop sont abandonnées.
function plafonnerAnnonces(liste, max = MAX_ANNONCES) {
  // Les niveaux 2 et 3 (effet payé joué à l'annonce) ne sont jamais abandonnés
  // par le plafond ; seuls les petits cadeaux en trop le sont.
  const importants = liste.filter(c => c.niveau > 1 || c.effetDiffere); // effet payé différé (pause) jamais abandonné
  const petits = trierAnnonces(liste.filter(c => c.niveau <= 1 && !c.effetDiffere));
  const gardees = trierAnnonces([...importants, ...petits.slice(0, Math.max(0, max - importants.length))]);
  return { gardees, abandonnees: liste.length - gardees.length };
}
// Prochaine annonce à jouer : gros cadeaux d'abord ; un petit cadeau annoncé
// trop tard est abandonné (son effet VIP, lui, a déjà été appliqué). Les
// niveaux 2 et 3 ne sont jamais abandonnés : leur effet se joue ici.
function prochaineAnnonce(liste, maintenant, delaiPetit = EXPIRATION_ANNONCE) {
  let abandonnees = 0;
  for (let i = liste.length - 1; i >= 0; i--) {
    if (liste[i].niveau === 1 && !liste[i].effetDiffere && maintenant - liste[i].t > delaiPetit) { liste.splice(i, 1); abandonnees++; }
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

/* ---------- Pack C/D : logique pure (Euler, file, VIP, séries) ---------- */
const TTL_VIP = 600000, MAX_VIP = 200;              // passe VIP : 10 minutes, plafond FIFO
const FENETRE_SERIE = 300000, MAX_SERIES = 500;     // série de cadeaux : fenêtre 5 minutes
const MAX_FILE_DUR = 48;                            // plafond dur de la file, prioritaires compris
const SEUIL_ZOMBIE = 180000;                        // silence Euler pendant le live : reconnexion
// Clé de déduplication par genre : un même id peut exister pour un chat et
// un cadeau ; l'id "0" (et vide) ne déduplique jamais (bug likes).
const cleDedup = (genre, id) => {
  if (id === null || id === undefined) return null;
  const s = String(id).trim();
  return s && s !== '0' ? genre + '|' + s.slice(0, 80) : null;
};
// Horodatage défensif : secondes, millisecondes, microsecondes ou
// nanosecondes ramenés en ms ; futur lointain (> 5 min) = non fiable,
// on l'ignore au lieu de garder l'événement éternellement « frais ».
function normaliserHorodatage(ts, maintenant) {
  if (ts === null || ts === undefined || ts === '' || typeof ts === 'boolean') return null;
  let n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1e17) n = n / 1e6;        // nanosecondes
  else if (n >= 1e14) n = n / 1000;  // microsecondes
  else if (n < 1e11) n = n * 1000;   // secondes
  n = Math.round(n);
  return n > maintenant + 300000 ? null : n;
}
const bornerEntier = (v, min, max, defaut) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return defaut;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : defaut;
};
// Affichage likes : à palier exact, barre pleine et objectif suivant
// lisibles (avant : 0 % et « 0 / 1000 », quasi invisible).
function affichageLikes(likes, palier = 1000) {
  const total = Math.max(0, Math.floor(likes || 0));
  const plein = total > 0 && total % palier === 0;
  const dans = plein ? palier : total % palier;
  const objectif = plein ? total + palier : (Math.floor(total / palier) + 1) * palier;
  return { dans, objectif, plein, largeur: dans / palier * 100,
    texte: plein ? `🎉 FÊTE ${palier}/${palier} → objectif ${objectif}`
                 : `🎯 OBJECTIF ${dans}/${palier} → FÊTE` };
}
// Série de cadeaux TikTok : compteur cumulé seulement si type 1 ET groupId
// présent ; sinon chaque envoi compte pour lui-même. Éviction FIFO unitaire.
function serieCadeau(series, e, maintenant, fenetre = FENETRE_SERIE, max = MAX_SERIES) {
  const repet = bornerEntier(e.repet, 1, 10000, 1);
  if (e.type !== 1 || !e.groupe) return repet;
  const k = e.cle + '|' + e.gid + '|' + e.groupe;
  const avant = series.get(k);
  const deja = avant && maintenant - avant.t <= fenetre ? avant.n : 0;
  series.delete(k); // rafraîchit l'ordre FIFO
  series.set(k, { n: e.fin ? 0 : repet, t: maintenant });
  while (series.size > max) series.delete(series.keys().next().value);
  return Math.max(0, repet - deja);
}
// Passe VIP borné dans le temps et en nombre (FIFO).
function poserVip(vip, cle, maintenant, ttl = TTL_VIP, max = MAX_VIP) {
  for (const [k, t] of vip) if (maintenant - t > ttl) vip.delete(k);
  vip.delete(cle); vip.set(cle, maintenant);
  while (vip.size > max) vip.delete(vip.keys().next().value);
}
function consommerVip(vip, cle, maintenant, ttl = TTL_VIP) {
  const t = vip.get(cle);
  if (t === undefined) return false;
  vip.delete(cle);
  return maintenant - t <= ttl;
}
const vipValide = (vip, cle, maintenant, ttl = TTL_VIP) => {
  const t = vip.get(cle);
  return t !== undefined && maintenant - t <= ttl;
};
// Position d'insertion prioritaire FIFO : après les réponses de preuve
// (si avantVip) puis après les VIP déjà en file, avant les normaux.
function positionPrioritaire(file, genre) {
  let i = 0;
  while (i < file.length && file[i].reponse) i++;
  if (genre === 'reponse') return i;
  while (i < file.length && (file[i].vip || file[i].prioritaire)) i++;
  return i;
}
// Péremption finie pour tout le monde : normal 3 min, réponse de preuve
// 5 min, masqué/prioritaire/sécurité 6 min (plus d'exemptés éternels).
function delaiExpirationFile(v) {
  if (v.reponse) return 300000;
  if (v.vip || v.prioritaire || v.masque || v.securiteGrave || v.verdict?.securite) return 360000;
  return EXPIRATION_FILE;
}
// Plafond dur global : éviction du plus ancien non-sécurité (une réponse
// de preuve et un cas grave mineur/détresse/danger ne sont jamais évincés
// tant qu'il reste un autre candidat).
function plafonnerFile(file, max = MAX_FILE_DUR) {
  const evinces = [];
  while (file.length > max) {
    let idx = -1;
    file.forEach((v, i) => {
      if (v.reponse || v.securiteGrave || v.verdict?.securite || v.verdict?.delicat) return;
      if (idx < 0 || (v.arrivee || 0) < (file[idx].arrivee || 0)) idx = i;
    });
    if (idx < 0) break; // que des cas protégés : on dépasse plutôt que perdre une sécurité
    evinces.push(file.splice(idx, 1)[0]);
  }
  return evinces;
}
// Noms de champs vus (diagnostic, aucune donnée personnelle) : comptés, plafonnés.
function noterChamps(liste, champs, max = 24) {
  for (const champ of champs || []) {
    const connu = liste.find(x => x.champ === champ);
    if (connu) connu.n++;
    else if (liste.length < max) liste.push({ champ, n: 1 });
  }
}
// Socket zombie : connecté, live lancé, silence prolongé => reconnecter.
// Avant le lancement ou au repos, on ne reconnecte jamais en boucle.
const doitReconnecterZombie = ({ voulu, connecte, lance, dernier, maintenant, seuil = SEUIL_ZOMBIE }) =>
  !!(voulu && connecte && lance && dernier && maintenant - dernier > seuil);
// Taux de périmés sur une fenêtre d'une minute : s'il explose, l'horloge
// de l’appareil est probablement décalée (alerte panneau).
function noterFenetrePerimes(fenetre, perime, maintenant) {
  if (!fenetre.debut || maintenant - fenetre.debut > 60000) {
    fenetre.debut = maintenant; fenetre.total = 0; fenetre.perimes = 0;
  }
  fenetre.total++; if (perime) fenetre.perimes++;
  return fenetre.total >= 20 && fenetre.perimes / fenetre.total > .5;
}
// Report flood : plafond dur, on perd d'abord les événements sans effet
// important (jamais un cadeau, un abonné ou un chat de sécurité).
function plafonnerReport(liste, max, important) {
  let perdus = 0;
  while (liste.length > max) {
    const idx = liste.findIndex(e => !important(e));
    if (idx < 0) break;
    liste.splice(idx, 1); perdus++;
  }
  return perdus;
}
// Texte sûr (A6) : jamais de surrogate/ZWJ coupé en deux.
const segmenterGraphemes = typeof Intl !== 'undefined' && Intl.Segmenter
  ? new Intl.Segmenter('fr', { granularity: 'grapheme' }) : null;
function graphemes(t) {
  t = String(t ?? '');
  return segmenterGraphemes ? [...segmenterGraphemes.segment(t)].map(x => x.segment) : Array.from(t);
}
function tronquerGraphemes(t, max) {
  const g = graphemes(t);
  return g.length > max ? g.slice(0, Math.max(1, max - 1)).join('') + '…' : String(t ?? '');
}
const premierGrapheme = t => graphemes(t)[0] || '?';
// Rappel (E30) : seulement file vide ou 1 visiteur ; échéance recalculée
// depuis la période, jamais un rappel périmé qui bloque la file.
function decisionRappel({ periode, maintenant, echeances, dernierRappel, fileLength, audioOccupe }) {
  if (!periode) return { action: 'aucun' };
  const [quoi, quand] = Object.entries(echeances).sort((a, b) => a[1] - b[1])[0];
  if (maintenant < quand || maintenant - dernierRappel < Math.min(120000, periode / 2)) return { action: 'attendre', quoi };
  if (fileLength > 1 || audioOccupe) return { action: 'reporter', quoi, echeance: maintenant + periode };
  return { action: 'dire', quoi, echeance: maintenant + periode };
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
let battement = 0, gainNoel = null, notesNoelJouees = 0;
// v35 Noël : « Vive le vent » (Jingle Bells, mélodie domaine public 1857)
// synthétisée en direct, aucun sample. Boucle douce, volume bas, baisse
// automatique quand Marco parle ou qu'un mème joue.
const MELODIE_NOEL = [ // [note MIDI, durée en temps] refrain + couplet simplifié
  [64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
  [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[64,1],[64,1],[62,1],[62,1],[64,1],[62,2],[67,2],
  [64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
  [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[67,1],[67,1],[65,1],[62,1],[60,4],[0,2]];
const BASSE_NOEL = [48,55,53,55,48,55,50,55]; // do sol fa sol...
function majEtatMusique() {
  const e = $('etatMusique'), b = $('bMusiqueNoel'); if (!e) return;
  const actif = cfg.musique && lance;
  e.textContent = !cfg.musique ? '🎄 Musique de Noël : coupée (Réglages pour la remettre).'
    : !lance ? '🎄 Musique de Noël : prête, elle démarre au tap « Ouvrir la boîte ».'
    : '🎄 Musique de Noël : en fond, elle baisse quand Marco parle.';
  if (b) b.textContent = cfg.musique ? '🎄 Couper la musique de Noël' : '🎄 Mettre la musique de Noël';
  const c = $('cMusique'); if (c) c.checked = cfg.musique;
  const vm = $('volumeMusique'); if (vm) vm.value = Math.round(cfg.musiqueVolume * 100);
  if ($('valVolumeMusique')) $('valVolumeMusique').textContent = Math.round(cfg.musiqueVolume * 100) + ' %';
}
function noteNoel(midi, duree, quand, vol, type='triangle') {
  if (!midi) return;
  const a = ctx(), t = a.currentTime + quand, o = a.createOscillator(), g = a.createGain();
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02);
  g.gain.exponentialRampToValueAtTime(.001, t + duree);
  o.connect(g).connect(gainNoel); o.start(t); o.stop(t + duree + .05);
  // clochette douce à l'octave
  const o2 = a.createOscillator(), g2 = a.createGain();
  o2.type = 'sine'; o2.frequency.value = f * 2;
  g2.gain.setValueAtTime(vol * .35, t); g2.gain.exponentialRampToValueAtTime(.001, t + Math.min(duree, .5));
  o2.connect(g2).connect(gainNoel); o2.start(t); o2.stop(t + Math.min(duree, .5) + .05);
  notesNoelJouees++;
}
function musique() {
  clearInterval(battement); battement = 0;
  majEtatMusique();
  if (!cfg.musique || !lance) { if (gainNoel) gainNoel.gain.value = 0; return; }
  const a = ctx();
  if (!gainNoel) { gainNoel = a.createGain(); gainNoel.connect(a.destination); }
  gainNoel.gain.cancelScheduledValues(a.currentTime);
  gainNoel.gain.setTargetAtTime(cfg.musiqueVolume, a.currentTime, .3); // volume choisi par Mehdi
  let idx = 0, mesure = 0, prochain = a.currentTime + .15;
  const TEMPS = 60 / 112; // tempo doux
  battement = setInterval(() => {
    const ac = ctx();
    // ducking : Marco parle ou mème -> fond très bas
    const occupe = (typeof arbitre !== 'undefined' && arbitre.occupe) || (typeof memes !== 'undefined' && memes.enCours) || pause;
    gainNoel.gain.setTargetAtTime(occupe ? cfg.musiqueVolume * .15 : cfg.musiqueVolume, ac.currentTime, .12);
    if (prochain < ac.currentTime - .5) prochain = ac.currentTime + .05;
    while (prochain < ac.currentTime + .6) {
      const [midi, dur] = MELODIE_NOEL[idx % MELODIE_NOEL.length];
      const q = Math.max(0, prochain - ac.currentTime);
      noteNoel(midi, dur * TEMPS * .95, q, .10);
      if (idx % 8 === 0) noteNoel(BASSE_NOEL[mesure++ % BASSE_NOEL.length], TEMPS * 3.5, q, .05, 'sine');
      idx++; prochain += dur * TEMPS;
    }
  }, 120);
  majEtatMusique();
}
/* ---------- Voix de Marco (synthèse vocale de l’appareil) ---------- */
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
      ? 'Aucune voix française trouvée sur l’appareil pour le moment. Marco utilisera la voix par défaut de l’appareil si elle existe.'
      : voixDisponibles.length + ' voix française' + (voixDisponibles.length > 1 ? 's' : '') + ' trouvée' + (voixDisponibles.length > 1 ? 's' : '') + ' sur l’appareil. Essaie-les avec le bouton Tester la voix.';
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
  delaiApresCancel: 75, // speak différé après cancel (Android)
  memeEnCours: () => !!memes.enCours,
  annulerPrononciation: () => window.speechSynthesis?.cancel(),
  prononcer(item, finir) {
    scene.parler(Math.min(4, item.texte.length * .06));
    const u = new SpeechSynthesisUtterance((contenuHaineux(item.texte) ? REPLIQUE_HAINE : item.texte).replace(/[\p{Extended_Pictographic}«»]/gu, ''));
    u.lang = voixFr?.lang || 'fr-FR'; if (voixFr) u.voice = voixFr;
    u.pitch = cfg.voixHauteur; u.rate = item.vitesseEffective;
    u.onend = finir; u.onerror = finir;
    speechSynthesis.speak(u);
  },
});
function dire(texte, vite = 1, enchaine = false, force = false, priorite = PRIO.verdict, options = {}) {
  if (contenuHaineux(texte)) texte = REPLIQUE_HAINE; // jamais lu à voix haute
  if (pause) { if (options.auFin) options.auFin(); return false; } // gel : Marco ne parle pas en pause
  if (!window.speechSynthesis || (!force && !cfg.voix)) { if (options.auFin) options.auFin(); return false; }
  return arbitre.dire({ texte, vite, enchaine, force, priorite,
    visiteur: options.visiteur || null, niveau: options.niveau || 0, auFin: options.auFin || null,
    vitesseEffective: Math.min(1.6, cfg.voixVitesse * vite) });
}

/* ---------- Mèmes du chat (indépendants : ils ne mettent rien en attente) ---------- */
const memes = creerMemes({
  contexte: ctx,
  actif: () => cfg.memes && !pause, sonActif: () => cfg.sons, volume: () => cfg.memesVolume,
  repos: () => cfg.memesRepos * 1000,
  peutJouer: () => arbitre.peutMeme(), // un mème ne coupe plus une phrase de Marco : il attend
  auFin: () => arbitre.reprise(),      // phrase en attente prononcée dès la fin du mème
  auBilan: () => { try { majFichiers(); } catch {} },
});

/* ---------- Réaction de Marco à un message « mème seul » ---------- */
const REACTIONS_MEME = {
  'sus': ['Sus ?! Je te surveille, toi.', 'Sus… tu caches quoi, exactement ?', 'Quelqu’un a dit sus ? Tout le monde reste calme.'],
  'allo-doudou': ['Allô doudou ? Ici c’est le Paradis, pas la garderie.', 'Allô doudou… ton doudou n’est pas sur la liste.', 'Allô doudou ? Marco écoute, mais Marco ne câline pas.'],
  'degat': ['Dégât, dégât ? Pas dans ma boîte !', 'Dégât, dégât… je surveille les verres, moi.', 'Dégât, dégât ? Le seul dégât ici, c’est ton style.'],
  'quoicoubeh': ['Quoicoubeh ?! …Bien joué, mais ça ne fait pas entrer.', 'Quoicoubeh ! Je l’ai dit, je suis tombé dedans.', 'Quoicoubeh… ok, celle-là elle passe. Toi, on verra.'],
  'huss': ['Huss ! Huss ! Huss ! Ça, c’est l’énergie du Paradis !', 'Huss, huss, huss ! Tout le monde danse, même moi !', 'Huss ! On sent la foule qui chauffe, là !'],
  'absolute-cinema': ['Absolute cinema ! Même moi je sors le pop-corn.', 'Ça, c’est du cinéma ! La porte applaudit toute seule.', 'Absolute cinema… je note, je note.'],
  'aura-1000': ['Aura plus mille ! Tu brilles plus que l’enseigne, toi.', 'Aura +1000 ! Attention, ça éblouit à la porte.', 'Mille d’aura ! Le tapis rouge a chauffé.'],
  'cooked': ['On est cooked ? Pas dans ma boîte, on reste frais !', 'Cooked ? Je mets la clim, moi, tout le monde danse !', 'On est cooked… allez, un verre d’eau et on repart !'],
};
const ETIQUETTES_MEME = { 'sus': '👀 SUS !', 'allo-doudou': '📞 ALLÔ DOUDOU !', 'degat': '💥 DÉGÂT, DÉGÂT !', 'quoicoubeh': '🤔 QUOICOUBEH !', 'huss': '🔥 HUSS ! HUSS ! HUSS !', 'absolute-cinema': '🎬 ABSOLUTE CINEMA !', 'aura-1000': '✨ AURA +1000 !', 'cooked': '🍳 ON EST COOKED !' };
let minuteurReaction = 0, derniereReactionParlee = 0;
/* Danse synchronisée : quand un mème ou une fête se déclenche, l'auteur du
   message danse avec Marco. S'il est déjà dans la scène (devant Marco ou en
   file), c'est son personnage qui danse sur place, sans toucher à son
   déroulement ni à la file. Sinon un invité temporaire entre en dansant à
   côté de Marco, puis repart : ni entrée, ni compteur, ni place en file.
   Une seule danse d'invité à la fois : un nouveau mème remplace proprement
   l'ancien. Jamais de danse pour un cas sécurité/masqué/détresse/mineur. */
let danseInvite = null;
function retirerInviteDanse(d) {
  if (d?.temporaire && d.perso) { try { scene.retirer(d.perso); } catch {} }
}
function arreterDanseInvite() {
  if (!danseInvite) return;
  const d = danseInvite; danseInvite = null; retirerInviteDanse(d);
}
function danserAvecInvite(nom, duree = 5) {
  if (!lance || pause || !nom || contenuHaineux(nom)) return false;
  const k = String(nom).toLowerCase();
  if (estSecuriteRecente(k)) return false;
  const concerne = presence(k);
  if (concerne && visiteurSecurite(concerne)) return false;
  arreterDanseInvite();
  const jeton = {};
  let perso = concerne?.perso || null, temporaire = false;
  if (!perso) {
    temporaire = true;
    try { perso = scene.arrivant(nom, [3.6, 1.4]); } catch { perso = null; }
  }
  danseInvite = { nom, k, perso, temporaire, jeton };
  if (temporaire && perso) {
    // À côté de Marco ; si un visiteur est déjà devant lui, l'invité danse
    // un peu plus à gauche, sans le pousser ni le faire disparaître.
    const [x, z] = courant ? [-.35, .55] : [-.15, .45];
    try {
      scene.aller(perso, x, z, 2.4, 'danse', -.45) // trois quarts face caméra : danse lisible en partage d'écran
        .then(() => { if (danseInvite?.jeton === jeton) perso.cible = 'danse'; })
        .catch(() => {});
    } catch {}
  }
  try { scene.danserAvec(perso ? [perso] : [], duree); } catch {}
  setTimeout(() => {
    if (danseInvite?.jeton !== jeton) return;
    const d = danseInvite; danseInvite = null;
    if (d.temporaire && d.perso) {
      try {
        scene.aller(d.perso, 4.4, 1.6, 2.6, 'danse')
          .then(() => { try { scene.retirer(d.perso); } catch {} })
          .catch(() => retirerInviteDanse(d));
      } catch { retirerInviteDanse(d); }
      try { ranger(); } catch {}
    }
  }, duree * 1000);
  return true;
}
// Fête sans auteur unique (palier de likes) : Marco danse avec le visiteur
// devant lui s'il est sain, sinon avec les visiteurs visibles de la file.
function danserFete(duree = 5) {
  if (!lance || pause) return false;
  arreterDanseInvite();
  const persos = courant?.perso && !visiteurSecurite(courant)
    ? [courant.perso]
    : file.filter(v => v.perso && !visiteurSecurite(v)).slice(0, 3).map(v => v.perso);
  try { scene.danserAvec(persos, duree); } catch {}
  return true;
}

// Réaction TOUJOURS visible (étiquette néon 5 s) dès qu'un mème est détecté,
// même en repos anti-spam ou si le son est bloqué : en vrai live, un mème ne
// doit jamais passer sans rien à l'écran. La phrase parlée est limitée à une
// toutes les 8 s pour ne pas noyer les verdicts sous le spam de mèmes.
function reactionMeme(m, nom, parler = true, danser = true) {
  if (contenuHaineux(nom)) danser = false;
  nom = nomSur(nom);
  const texte = Math.random() < .34 ? phraseMarco('meme', nom) : hasard(REACTIONS_MEME[m.id] || ['Je t’ai entendu !']);
  const z = $('reactionMeme'); // réaction visible même si Marco est en plein verdict
  z.replaceChildren(document.createTextNode(ETIQUETTES_MEME[m.id] || m.nom), el('small', '', '@' + nom));
  z.classList.remove('visible'); void z.offsetWidth; // relance l'animation d'apparition
  z.classList.add('visible');
  clearTimeout(minuteurReaction);
  minuteurReaction = setTimeout(() => z.classList.remove('visible'), 5000);
  if (danser) danserAvecInvite(nom, 5); // Marco et l'auteur dansent pendant l'étiquette
  try { majFichiers(); } catch {} // diagnostic mèmes à jour dans le panneau
  if (!parler || Date.now() - derniereReactionParlee < 8000) return;
  derniereReactionParlee = Date.now();
  if (!courant && !arbitre.occupe) bulle(texte, nom, 5000, true);
  dire(texte, 1, true, false, PRIO.meme, { visiteur: nom.toLowerCase() }); // via l'arbitre : ne coupe ni verdict ni cadeau
}

/* ---------- Affichage ---------- */
// Réduit la police jusqu'à ce que le texte tienne dans sa zone
function ajuster(cible, zone, depart, plancher = 1.9) {
  const longueur = (cible.textContent || '').length;
  let t = longueur > 220 ? Math.min(depart, 2.6) : longueur > 150 ? Math.min(depart, 3.2)
    : longueur > 100 ? Math.min(depart, 3.9) : depart;
  for (; t >= plancher; t -= .25) { cible.style.fontSize = t + 'cqw'; if (cible.scrollHeight <= cible.clientHeight + 1 && cible.scrollWidth <= cible.clientWidth + 1 && cible.offsetHeight <= zone.clientHeight - 4 && cible.offsetWidth <= zone.clientWidth) break; }
  if (t < plancher) cible.style.fontSize = plancher + 'cqw';
}
const passages = new Map(); // qui est déjà venu pendant ce LIVE
const dernierVerdict = new Map(); // k -> 'oui'|'non'|'preuve' (retour de recalé / habitué)
const pauseMs = ms => new Promise(r => setTimeout(r, ms));
// Sous-titres qui apparaissent mot par mot pendant que Marco parle
let jetonTexte = 0, parlerActif = 0, bulleEnAttente = null, jetonBanniere = 0, minuteurBanniere = 0;
async function parler(texte, qui, classe, vite = 1, enchaine = false, priorite = PRIO.verdict, options = {}) {
  if (contenuHaineux(texte) || contenuHaineux(options.question)) { texte = REPLIQUE_HAINE; options = { ...options, question: '' }; }
  qui = qui ? nomSur(qui) : qui;
  clearTimeout(minuteurBulle);
  const jeton = parlerActif = ++jetonTexte, d = el('div'); if (qui) d.append(el('small', '', '@' + qui));
  const s = el('span', classe || '', texte); d.append(s);
  const q = options.question ? el('span', 'question', ' ' + options.question) : null;
  if (q) d.append(q);
  // Citation exacte : chaque mot est un bloc séparé, les espaces d'origine
  // sont des nœuds texte entre les blocs. Le navigateur ne peut ni les
  // écraser ni les avaler, même pendant la révélation progressive.
  const motsBulle = [];
  s.textContent = '';
  for (const morceau of texte.split(/(\s+)/)) {
    if (!morceau) continue;
    if (/^\s+$/.test(morceau)) { s.append(document.createTextNode(morceau)); continue; }
    const w = el('span', 'mot', morceau); w.style.visibility = 'hidden'; s.append(w); motsBulle.push([w, morceau.length]);
  }
  $('bulle').replaceChildren(d);
  ajuster(d, $('bulle'), 3.1); if (q) q.textContent = '';
  // E17 : on attend la fin réelle de la phrase (ou son rejet/purge),
  // bornée pour ne jamais bloquer le déroulement.
  let finParole;
  const paroleFinie = new Promise(r => finParole = r);
  dire(options.question ? texte + ' ' + options.question : texte, vite, enchaine, false, priorite, { ...options, auFin: finParole });
  // Révélation mot à mot : on dévoile les blocs un à un, la mise en page
  // finale (espaces compris) est présente dès la première tranche.
  for (const [w, longueur] of motsBulle) {
    if (jeton !== jetonTexte) { if (parlerActif === jeton) parlerActif = 0; return; }
    w.style.visibility = '';
    await pauseMs((90 + longueur * 38) / vite);
  }
  for (const [w] of motsBulle) w.style.visibility = ''; // citation finale exacte
  if (q) q.textContent = ' ' + options.question;
  await pauseMs(420 / vite);
  await Promise.race([paroleFinie, pauseMs(Math.min(15000, dureeEstimee(texte, cfg.voixVitesse * vite) + 2000))]);
  if (parlerActif === jeton) parlerActif = 0;
  if (jeton === jetonTexte && bulleEnAttente) {
    const b = bulleEnAttente; bulleEnAttente = null; bulle(b.texte, b.qui, b.duree);
  }
}
function banniere(texte, couleur) {
  if (contenuHaineux(texte)) texte = '';
  const b = $('banniere'), jeton = ++jetonBanniere;
  clearTimeout(minuteurBanniere);
  b.style.display = 'none'; if (!texte) return jeton;
  b.textContent = texte; b.style.color = couleur;
  // Une seule ligne dans sa bande réservée : taille selon la longueur.
  b.style.fontSize = Math.min(4.4, 50 / Math.max(10, texte.length * .58)) + 'cqw';
  const montrer = () => {
    if (jeton !== jetonBanniere) return;
    void b.offsetWidth; b.style.display = 'flex';
    minuteurBanniere = setTimeout(() => { if (jeton === jetonBanniere) b.style.display = 'none'; }, 4500);
  };
  // Séquence verdict : le tampon frappe d'abord, la bannière suit.
  // Leurs bandes sont séparées, mais l'œil lit un élément à la fois.
  if ($('tampon').style.display === 'flex') minuteurBanniere = setTimeout(montrer, 650);
  else montrer();
  return jeton;
}
let minuteurBulle = 0;
carte.jetonPhoto = 0; // A4 : jeton anti-photo périmée
function bulle(texte, qui, duree = 4000, secondaire = false) {
  if (interieurVisible()) return; // v32 : jamais sur le mur des légendes ni le DJ
  if (contenuHaineux(texte)) texte = REPLIQUE_HAINE;
  qui = qui ? nomSur(qui) : qui;
  // E17 : une bulle secondaire (cadeau, réaction) n'invalide pas les
  // sous-titres d'un verdict en cours ; elle s'affiche juste après.
  if (secondaire && parlerActif) { bulleEnAttente = { texte, qui, duree }; return; }
  clearTimeout(minuteurBulle); jetonTexte++; parlerActif = 0;
  const d = el('div'); if (qui) d.append(el('small', '', '@' + qui)); d.append(document.createTextNode(texte));
  $('bulle').replaceChildren(d); ajuster(d, $('bulle'), 4.35);
  if (duree) minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), duree);
}
function carte(v, d, attente) {
  const c = $('carte');
  $('consigne').style.display = v ? 'none' : '';
  if (!v) { c.style.display = 'none'; return; }
  c.className = 'calque ' + (d || ''); c.style.display = 'block'; c.style.visibility = '';
  const statutCarte = statutSpectateur(v.k || v.nom.toLowerCase(), !!v.vip);
  c.querySelector('b').textContent = (statutCarte.badge ? statutCarte.badge + ' ' : '') + '@' + nomSur(v.nom) +
    (statutCarte.id !== 'nouveau' ? ' · ' + statutCarte.nom : '') +
    (v.vip && !contenuHaineux(v.message) && !contenuHaineux(v.avant) ? '  ⭐ VIP' : '');
  const ph = $('photo'), jetonPhoto = ++carte.jetonPhoto;
  ph.style.backgroundImage = ''; ph.textContent = premierGrapheme(nomSur(v.nom)).toUpperCase();
  if (v.photo) {
    const img = new Image(); img.referrerPolicy = 'no-referrer';
    img.onload = () => { if (jetonPhoto === carte.jetonPhoto) { ph.style.backgroundImage = 'url(' + JSON.stringify(v.photo) + ')'; ph.textContent = ''; } };
    img.onerror = () => { if (jetonPhoto === carte.jetonPhoto) { ph.style.backgroundImage = ''; ph.textContent = premierGrapheme(nomSur(v.nom)).toUpperCase(); } };
    img.src = v.photo;
  }
  const p = c.querySelector('p'); p.textContent = v.masque || contenuHaineux(v.message) ? '••• message masqué •••' : attente ? '••• message reçu •••' : '« ' + v.message + ' »';
  const depart = p.textContent.length > 90 ? 2.3 : p.textContent.length > 60 ? 2.75 : 3.3;
  for (let t = depart; t >= 2; t -= .25) { p.style.fontSize = t + 'cqw'; if (c.scrollHeight <= c.clientHeight) break; }
}
function tampon(texte, couleur) {
  if (contenuHaineux(texte)) texte = '';
  if (texte && $('regles').classList.contains('ouvert')) regles(false);
  const t = $('tampon'); t.style.display = texte ? 'flex' : 'none';
  const s = el('span', '', texte); s.style.color = couleur || '#fff'; t.replaceChildren(s);
}
function evincerFaibles(classement, noms, max = 500) {
  const cles = Object.keys(classement);
  if (cles.length <= max) return;
  cles.sort((a, b) => classement[a] - classement[b]);
  for (const cle of cles.slice(0, cles.length - max)) { delete classement[cle]; if (noms) delete noms[cle]; }
}
let signatureCompteurs = '';
function compteurs() {
  if (trancheEuler) { domEulerEnAttente = true; return; }
  $('nOui').textContent = club.etat().dansClub; // v32 : chiffres toujours frais
  $('nNon').textContent = stats.non;
  $('nBenne').textContent = stats.benne;
  $('nFile').textContent = file.length;
  evincerFaibles(stats.habitues, stats.habituesNoms);
  evincerFaibles(stats.donateurs, stats.donateursNoms);
  const mur = club.etat().mur;
  const modeMur = classementMode === 2 && mur.length > 0;
  const dons = !modeMur && classementDons && Object.keys(stats.donateurs).length > 0;
  const noms = dons ? stats.donateursNoms : stats.habituesNoms;
  const top = Object.entries(dons ? stats.donateurs : stats.habitues).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([cle, n]) => [nomSur(noms?.[cle] || cle), n]);
  const signature = JSON.stringify([club.etat().dansClub, stats.oui, stats.non, stats.benne, stats.messages, stats.cadeaux,
    stats.pieces, stats.ignores, stats.expires, stats.annoncesPerdues, dons, top, modeMur,
    modeMur ? mur.map(x => [x.k, x.score]) : null]);
  if (signature !== signatureCompteurs) {
    signatureCompteurs = signature;
    // v32 : compteur unique synchronisé — dans le club identique partout,
    // RECALÉS et BENNE mis à jour à chaque verdict (le commentaire v31
    // avalait ces deux affectations, d'où le compteur figé).
    $('nOui').textContent = club.etat().dansClub;
    $('nNon').textContent = stats.non;
    $('nBenne').textContent = stats.benne;
    $('nFile').textContent = file.length;
    $('vip').classList.toggle('dons', dons);
    $('vip').classList.toggle('mur', modeMur);
    if (modeMur) { // v30 : mur des légendes, meilleures raisons, 1er pseudo doré
      const lignes = [el('div', 'titre', '👑 MUR DES LÉGENDES')];
      mur.slice(0, 3).forEach((x, i) => {
        const d = el('div', 'legende' + (i === 0 ? ' premier' : ''));
        d.append(el('i', '', ['🥇', '🥈', '🥉'][i]),
          el('u', '', (x.badge ? x.badge + ' ' : '') + '@' + court(x.nom, 10)),
          el('small', '', '« ' + court(x.raison, 22) + ' »'));
        lignes.push(d);
      });
      while (lignes.length < 4) lignes.push(el('div', 'legende', ''));
      $('vip').replaceChildren(...lignes);
    } else $('vip').replaceChildren(el('div', 'titre', dons ? 'TOP 💎\nCADEAUX' : 'TOP 🏆\nENTRÉES'), ...[0, 1, 2].map(i => {
      const [n, score] = top[i] || ['à prendre', ''], d = el('div');
      d.append(el('i', '', ['🥇', '🥈', '🥉'][i]), el('b', '', String(score)), el('u', '', court(n, 18))); return d;
    }));
    ecrireDiffere('videur_stats', stats); // E25 : regroupé, pas à chaque cadeau
  }
  if ($('panneau').classList.contains('ouvert')) {
    const infos = scene.infos ? scene.infos() : { appels: 0, triangles: 0 };
    $('stats').textContent = `Messages : ${stats.messages} · Entrés : ${stats.oui} · Recalés : ${stats.non} · Cadeaux : ${stats.cadeaux} (${stats.pieces} pièces) · Non traités (trop de monde) : ${stats.ignores} · Expirés (attente trop longue) : ${stats.expires || 0} · Annonces cadeaux abandonnées : ${stats.annoncesPerdues || 0} · Phrases de secours : ${secours.etat().declenchements} · Images/s : ${Math.round(scene.fps)} · Appels de dessin : ${infos.appels} · Triangles : ${infos.triangles} · ${etatIA.dernier || 'IA non utilisée'} (${etatIA.appels} appels, ${etatIA.tokens || 0} tokens)`;
  }
}
const court = (n, max = 15) => tronquerGraphemes(n, max);
function majAttente() {
  // E15 : toutes les questions de preuve en cours sont affichées (3 max,
  // les suivantes comptées), plus une seule au hasard.
  const preuves = [...enPreuve.values()];
  const lignes = preuves.slice(0, 3).map(v => el('div', '', `🤨 @${court(nomSur(v.nom), 12)}, réponds dans le chat : « ${contenuHaineux(v.question) ? 'pourquoi tu veux entrer ?' : v.question} »`));
  if (preuves.length > 3) lignes.push(el('div', '', `… et ${preuves.length - 3} autre(s) preuve(s) en attente`));
  $('nFile').textContent = file.length; majFileInfo();
  $('cadre').classList?.toggle('preuves-actives', preuves.length > 0);
  $('attente').replaceChildren(...lignes);
  for (const q of lignes)
    for (let t = lignes.length > 2 ? 2.6 : lignes.length > 1 ? 3 : 3.6; t >= 1.7; t -= .25) { q.style.fontSize = t + 'cqw'; if (q.scrollHeight <= q.clientHeight + 1) break; }
}

let classementDons = false, classementMode = 0, minuteurMurPorte = 0; // v30 : 0 entrées, 1 cadeaux, 2 mur des légendes
// V20 (proposition 3) : le panneau CADEAUX est permanent en bas à droite,
// aucun réglage ne le masque. Le classement a sa propre bande à droite et
// alterne entrées/cadeaux toutes les 8 s ; le réglage cMenu ne peut masquer
// que ce classement, jamais les informations des dons.
function majBande() { $('cadre').classList.toggle('sans-classement', !cfg.menu); }
// v32 : panneau Top STABLE à la porte (plus d'alternance automatique qui
// le faisait apparaître/disparaître/changer toutes les 8 s). Le mur des
// légendes vit en géant dans l'intérieur ; le bouton test l'affiche à la
// porte 15 s puis le Top revient, une seule fois, sans clignotement.
function eclair(couleur) {
  const f = $('flash'); f.classList.remove('on'); void f.offsetWidth;
  f.style.boxShadow = `inset 0 0 18cqw 5cqw ${couleur}`; f.classList.add('on');
}

/* ---------- File d'attente ---------- */
let signatureEnfile = '';
function ranger() {
  if (trancheEuler) { domEulerEnAttente = true; return; }
  const auDela = file.slice(VISIBLES);
  const texteEnfile = auDela.length
    ? `⏳ +${auDela.length} EN ATTENTE : ` + auDela.slice(0, 6).map(v => '@' + court(nomSur(v.nom), 12)).join('  ') + (auDela.length > 6 ? ' …' : '')
    : '';
  if (texteEnfile !== signatureEnfile) {
    signatureEnfile = texteEnfile;
    $('enfile').textContent = texteEnfile;
    $('enfile').classList.toggle('visible', !!texteEnfile);
  }
  file.forEach((v, i) => {
    if (danseInvite?.temporaire && danseInvite.k === v.k) return; // il danse devant Marco, pas de doublon en file
    try {
      if (i < VISIBLES) {
        if (!v.perso) { v.perso = scene.arrivant(nomSur(v.nom)); v.rang = -1; }
        const prioritaire = !!(v.prioritaire || v.vip || v.reponse);
        const badge = statutSpectateur(v.k, !!v.vip).badge; // v30 : ⭐ habitué 💎 VIP 👑 légende
        if (v.rang !== i) { v.rang = i; scene.placer(v.perso, i, 1.8 - Math.min(.7, i * .14), prioritaire, badge) /* v31 cascade pas à pas */; }
        else if (scene.marquerFile) scene.marquerFile(v.perso, i, prioritaire, badge); // 🌹 priorité visible dès la rose
      } else if (v.perso) { scene.retirer(v.perso); v.perso = null; }
    } catch { /* scène en erreur : le visiteur reste en file, sans personnage */ }
  });
  majAttente(); majFileInfo();
}
// filtre immédiat : une insulte ne doit jamais s'afficher, même avant le verdict.
// Un seul jugement local par message accepté (E28) : masque + cas grave.
const grossier = m => analyserMessage(m).masque;
function analyserMessage(m) {
  const haine = contenuHaineux(m); // pré-contrôle avant affichage, voix, Groq, mème, danse
  const local = jugerLocal(m);
  const masque = haine || masqueRapide(m) || !!local.masque || ['danger', 'menace'].includes(local.intention); // v30 (Mehdi) : « je veux me bagarrer » libre, lu et recalé avec humour ; religion/origines/génocide/mort/sexualité hardcore/orientation/jugement restent masqués
  const grave = haine || !!verdictSecurite(m) ||
    ['danger', 'bagarre', 'ivre', 'mineur', 'detresse'].includes(local.intention);
  const sensible = grave || masque ||
    ['danger', 'mineur', 'insulte', 'bagarre', 'ivre', 'detresse'].includes(local.intention);
  return { masque, grave, sensible };
}
function evincerFile() { // plafond dur global (E23)
  const evinces = plafonnerFile(file);
  for (const v of evinces) {
    if (v.perso) { try { scene.retirer(v.perso); } catch {} v.perso = null; }
    stats.ignores++;
  }
  return evinces.length;
}
function ajouterMessage(nom, message, photo) {
  nom = Array.from(String(nom || '').trim()).slice(0, 30).join('');
  message = Array.from(String(message).replace(/\s+/g, ' ').trim()).slice(0, 120).join('');
  if (!nom || !message || !lance) return;
  const k = nom.toLowerCase();
  nom = nomSur(nom); // affichage/voix/étiquette 3D : jamais le pseudo haineux
  // « SUS » seul (ou autre déclencheur) : mème + réaction de Marco, pas une demande d'entrée.
  // Le motif mème (bon marché) d'abord, le filtre complet seulement si candidat.
  const candidat = cfg.memes ? memeSeul(message) : null;
  // v26 : une seule analyse par message, dès l'arrivée. Elle sert au mème,
  // au masquage et à la détection d'emballement (phrase de secours), y
  // compris pour les messages ensuite écartés (doublon, repos, file pleine) :
  // un raid d'insultes ne doit pas passer sous les seuils. Coût mesuré :
  // ~0,1 ms par message, négligeable même en rafale Euler.
  const analyse = analyserMessage(message);
  const seul = candidat && !analyse.masque ? candidat : null;
  if (!seul) noterEmballement(k, message, analyse); // mème pur = fête, jamais un emballement
  if (seul) {
    if (pause) return; // en pause, un mème seul ne devient pas une demande d'entrée
    memes.lire(nom, message);
    stats.messages++; reactionMeme(seul, nom); // étiquette toujours, même en repos/occupé
    return; // ni file, ni verdict, ni entrée
  }
  const attendu = enPreuve.get(k);
  if (attendu) { // réponse à la preuve : prioritaire, même pendant l'animation ou la pause
    if (analyse.sensible) noterSecurite(k);
    enPreuve.delete(k); clearTimeout(attendu.expire);
    const vipConsomme = consommerVip(vip, k, Date.now()); // E24 : pas de double bénéfice
    const v = { ...attendu, message, avant: attendu.message, verdict: null, demande: false,
      reponse: true, prioritaire: true, vip: !!(attendu.vip || vipConsomme),
      arrivee: Date.now(), perso: null, rang: -1,
      masque: !!(attendu.masque || analyse.masque), // E15 : masquage propagé
      securiteGrave: !!(attendu.securiteGrave || analyse.grave) };
    delete v.expire; delete v.expireA; delete v._restePreuve; delete v.cadeauEnAttente;
    file.splice(positionPrioritaire(file, 'reponse'), 0, v);
    stats.messages++; evincerFile(); ranger(); return;
  }
  // E28 flood : doublon, courant, repos et file pleine court-circuités
  // AVANT le jugement complet et les mèmes.
  if (courant?.k === k) return; // déjà devant Marco : pas compté, pas doublé
  const deja = file.find(v => v.k === k);
  if (deja && (deja.reponse || deja.message === message)) return;
  const aVip = vipValide(vip, k, Date.now());
  if (!deja && !aVip && Date.now() - (vus.get(k) || 0) < REPOS) return; // repos : pas compté
  if (!deja && !aVip && file.length >= MAX_FILE) { stats.ignores++; return; } // plein : ignoré, pas « message »
  if (analyse.sensible) noterSecurite(k);
  if (!analyse.masque && !pause) {
    // Mème dans une vraie demande : le son part comme avant, et l'étiquette
    // s'affiche aussi (sans phrase en plus, le verdict de Marco arrive).
    memes.lire(nom, message); // le cooldown ne limite que le son
    const mm = trouverMeme(message);
    if (mm) reactionMeme(mm, nom, false, !analyse.sensible); // étiquette + danse toujours, même en repos/occupé
  }
  if (deja) {
    // Réécriture : ancienneté et photo réinitialisées, exemption réévaluée
    // (plus de cache collant), verdict à refaire.
    Object.assign(deja, { message, verdict: null, demande: false, masque: analyse.masque,
      securiteGrave: analyse.grave, arrivee: Date.now() });
    if (photo) deja.photo = photo;
    delete deja._exempte; delete deja._sensiblePour; delete deja._sensible;
    stats.messages++; ranger(); return;
  }
  const v = { nom, k, message, vip: aVip, prioritaire: aVip, arrivee: Date.now(),
    masque: analyse.masque, securiteGrave: analyse.grave, photo };
  if (aVip) { consommerVip(vip, k, Date.now()); file.splice(positionPrioritaire(file, 'vip'), 0, v); }
  else file.push(v);
  stats.messages++;
  evincerFile();
  if (!trancheEuler) jouer('arrivee');
  ranger();
}

/* ---------- Jugements (IA par petits lots, sinon local) ---------- */
let appelEnCours = false, dernierAppel = 0;
const cleIA = () => lire('videur_cle_ia', '');
const local = v => contenuHaineux(v.avant) ? verdictSecurite(v.avant) : habillerVerdict(v.message, jugerLocal(v.message, v.reponse ? v.question : ''), v.reponse, nomSur(v.nom));
const messageSensible = v => contenuHaineux(v.message) || contenuHaineux(v.avant) ||
  !!verdictSecurite(v.message) || masqueRapide(v.message) ||
  casSecurite(v.message, v.verdict) || (!!v.avant && casSecurite(v.avant, null));
function preparer() {
  if (appelEnCours || !cleIA() || !iaDisponible() || pause) return;
  // E8 : les messages masqués / sécurité / données perso ne partent jamais
  // chez Groq ; ils reçoivent leur verdict local tout de suite.
  for (const v of [...file, ...(courant ? [courant] : [])]) {
    if (v.verdict || v.verdictCadeau) continue;
    if (v._sensiblePour !== v.message) { v._sensiblePour = v.message; v._sensible = messageSensible(v); }
    if (v._sensible) { v.verdict = local(v); v.demande = false; noterSecurite(v.k); }
  }
  // v27 : la banque locale (751 phrases) répond tout de suite aux messages
  // simples ; Groq est réservé aux messages riches en détail, aux réponses
  // de preuve et aux cas bizarres, là où le personnalisé apporte vraiment.
  for (const v of [...file, ...(courant ? [courant] : [])]) {
    if (v.verdict || v.verdictCadeau || v.demande || v._sensible) continue;
    if (!meriteIA(v)) { v.verdict = local(v); v.demande = false; }
  }
  const auVideur = courant && !courant.verdict && !courant.demande && courant.attendIA;
  // candidats : toute la file (pas seulement les premiers), lots de 3 max
  const lot = file.filter(v => !v.verdict && !v.demande && !v.verdictCadeau && !(cfg.memes && !v.reponse && memeSeul(v.message))).slice(0, auVideur ? 2 : 3);
  if (auVideur) lot.unshift(courant);
  if (!lot.length) return;
  // économiser le quota : attendre un petit groupe, sauf si quelqu'un est déjà au videur
  const urgent = courant && !courant.verdict;
  if (!urgent && Date.now() - dernierAppel < (lot.length >= 3 ? 7000 : 12000)) return;
  appelEnCours = true; dernierAppel = Date.now();
  const envoyes = lot.map(v => (v.demande = true, { message: v.message, question: v.reponse ? v.question : '', avant: v.avant, deja: passages.get(v.k) || 0 }));
  jugerIA(envoyes, cleIA()).then(r => {
    lot.forEach((v, i) => {
      v.demande = false;
      // un verdict cadeau posé entre-temps n'est jamais écrasé par l'IA en vol
      if (!v.verdictCadeau && v.message === envoyes[i].message) v.verdict = r[i] ? habillerVerdict(v.message, r[i], v.reponse, nomSur(v.nom)) : local(v);
    });
    majEtatIA();
  }).catch(() => {
    // rejet IA : demande réinitialisée, repli local, personne ne reste bloqué
    lot.forEach(v => { v.demande = false; if (!v.verdict && !v.verdictCadeau) v.verdict = local(v); });
    majEtatIA();
  }).finally(() => appelEnCours = false);
}
// Un message mérite Groq s'il contient un détail à reprendre : réponse de
// preuve, phrase longue/riche, ou intention locale incertaine (bizarre).
// Sinon la banque locale répond immédiatement, sans attente ni quota.
function meriteIA(v) {
  if (v.reponse) return true;
  // v32 : demande claire de rentrer danser = verdict local immédiat
  // (personnalisé par l'extrait), jamais une question en boucle via l'IA.
  try { const l = jugerLocal(v.message); if (l.d === 'oui' && ['fete', 'poli', 'calme'].includes(l.intention)) return false; } catch {}
  const m = String(v.message || '').trim();
  const mots = m.split(/\s+/).filter(Boolean).length;
  if (mots >= 6 || m.length >= 42) return true;
  try { return jugerLocal(m).intention === 'bizarre'; } catch { return false; }
}
async function obtenirVerdict(v) {
  const garde = verdictSecurite(v.message) || (contenuHaineux(v.avant) ? verdictSecurite(v.avant) : null); // détresse / mineur / haine : avant tout cache
  if (garde) { noterSecurite(v.k); return v.verdict = garde; }
  if (v.verdict) return v.verdict;
  if (messageSensible(v)) { noterSecurite(v.k); return v.verdict = local(v); }
  if (!meriteIA(v)) return v.verdict = local(v); // banque locale immédiate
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


/* ---------- Phrase de secours (v26) : quand le chat s'emballe ----------
   Marco sort une phrase courte et familiale pour faire respirer la salle,
   sans bloquer le jeu : elle attend un trou entre deux verdicts (priorité
   rappel dans l'arbitre audio, jamais elle ne coupe un verdict, une
   sécurité, un cadeau ou un mème), au plus une fois toutes les 3 minutes,
   et ne cite jamais les messages bloqués. Seuils (documentés aussi dans
   le README v26) :
   - 3 messages bloqués (masqués : insultes/haine) en 60 s, ou
   - le même texte répété 5 fois en 20 s (copié-collé / raid), ou
   - 6 messages du même spectateur en 15 s (rafale).
   Les mèmes purs (huss, sus…) ne comptent jamais : c'est la fête.
   Une phrase en attente expire après 90 s sans trou (pause, gros cadeau…) :
   elle n'est pas dite en retard, un nouvel emballement pourra la relancer. */
// V26-SECOURS-DEBUT
const PHRASES_SECOURS = [
  'On respire, la famille. Ici on reste propres, sinon la porte se ferme.',
  'Doucement, la famille. Au Paradis, on danse, on ne dérape pas.',
  'On se calme, les amis. Ici, c’est la fête, pas le bazar.',
];
const SEUILS_SECOURS = { bloques: 3, fenetreBloques: 60000,
  repetitions: 5, fenetreRepetitions: 20000,
  rafale: 6, fenetreRafale: 15000,
  repos: 180000, attenteMax: 90000 };
const normaliserSpam = t => String(t || '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
function creerDetecteurSecours(seuils = SEUILS_SECOURS) {
  let bloques = [], parTexte = new Map(), parSpectateur = new Map();
  let dernierDit = -Infinity, enAttente = null, idxPhrase = 0, declenchements = 0;
  const raisons = {};
  const purger = (liste, t, fenetre) => liste.filter(x => t - x <= fenetre);
  const noterDans = (map, cle, t, fenetre) => {
    const liste = purger(map.get(cle) || [], t, fenetre);
    liste.push(t); map.delete(cle); map.set(cle, liste);
    while (map.size > 200) map.delete(map.keys().next().value); // plafond mémoire en flood
    return liste.length;
  };
  return {
    // Retourne l'attente créée {raison, phrase} ou null. Ne cite rien :
    // seuls des compteurs et des horodatages sont conservés, aucun texte.
    noter({ k, texte, bloque }, t) {
      bloques = purger(bloques, t, seuils.fenetreBloques);
      if (bloque) bloques.push(t);
      const nTexte = texte && texte.length >= 2 ? noterDans(parTexte, texte, t, seuils.fenetreRepetitions) : 0;
      const nRafale = k ? noterDans(parSpectateur, k, t, seuils.fenetreRafale) : 0;
      const raison = bloques.length >= seuils.bloques ? 'bloques'
        : nTexte >= seuils.repetitions ? 'repetitions'
        : nRafale >= seuils.rafale ? 'rafale' : null;
      if (!raison || enAttente || t - dernierDit < seuils.repos) return null;
      enAttente = { raison, depuis: t, phrase: PHRASES_SECOURS[idxPhrase++ % PHRASES_SECOURS.length] };
      declenchements++; raisons[raison] = (raisons[raison] || 0) + 1;
      bloques = []; parTexte.clear(); parSpectateur.clear(); // repartir propre après le déclenchement
      return enAttente;
    },
    // La phrase part : le repos de 3 minutes court à partir de là.
    dit(t) { if (!enAttente) return null; const p = enAttente.phrase; enAttente = null; dernierDit = t; return p; },
    expire(t) {
      if (enAttente && t - enAttente.depuis > seuils.attenteMax) { enAttente = null; return true; }
      return false;
    },
    annuler() { enAttente = null; },
    raz() { bloques = []; parTexte.clear(); parSpectateur.clear(); enAttente = null; dernierDit = -Infinity; declenchements = 0; for (const r of Object.keys(raisons)) delete raisons[r]; },
    etat: () => ({ enAttente: !!enAttente, raison: enAttente?.raison || null,
      declenchements, raisons: { ...raisons },
      dernierDit: dernierDit === -Infinity ? null : dernierDit }),
  };
}
// V26-SECOURS-FIN
const secours = creerDetecteurSecours();
let secoursEnCours = false;
function noterEmballement(k, message, analyse) {
  if (!lance || pause) return; // en pause, Marco ne parle pas : on ne compte pas
  secours.noter({ k, texte: normaliserSpam(message), bloque: analyse.masque }, Date.now());
}
// Dit la phrase en attente seulement dans un vrai trou : aucun visiteur
// devant Marco, aucune phrase en cours, pas de mème, pas d'annonce cadeau,
// pas de rappel. Retourne true si elle part (servir() lui laisse la place,
// la file reprend juste après, rien n'est perdu ni bloqué).
function tenterSecours() {
  secours.expire(Date.now());
  if (!secours.etat().enAttente || secoursEnCours || !lance || pause || courant ||
      parlerActif || arbitre.occupe || memes.enCours || cadeauOccupe || rappelEnCours) return false;
  const phrase = secours.dit(Date.now());
  if (!phrase) return false;
  secoursEnCours = true;
  try { scene.emote('crois', 'neutre', 3); } catch {}
  parler(phrase, null, '', 1, false, PRIO.rappel).then(() => pauseMs(900)).finally(() => {
    secoursEnCours = false;
    clearTimeout(minuteurBulle);
    minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), 1200);
  });
  return true;
}

/* ---------- Rappels likes et abonnement (entre deux visiteurs, jamais pendant une réponse) ---------- */
const RAPPELS = { like: 'Hésite pas à tapoter et à mettre le cœur du jour !', abo: 'Hésite pas à t’abonner, ça me ferait super plaisir !' };
let echeances = { like: 0, abo: 0 }, dernierRappel = 0, rappelEnCours = false;
function programmerRappels() { // premier « like » vite, « abonnement » à mi-chemin, puis en alternance
  const p = cfg.rappels * 60000, t = Date.now();
  echeances = { like: t + p / 3, abo: t + p * 5 / 6 }; dernierRappel = t;
}
function rappeler() {
  const p = cfg.rappels * 60000, t = Date.now();
  if (!p || rappelEnCours) return false;
  const decision = decisionRappel({ periode: p, maintenant: t, echeances, dernierRappel,
    fileLength: file.length, audioOccupe: cadeauOccupe || !!memes.enCours || arbitre.occupe });
  if (decision.action === 'reporter') { echeances[decision.quoi] = decision.echeance; return false; }
  if (decision.action !== 'dire') return false;
  const quoi = decision.quoi;
  rappelEnCours = true; echeances[quoi] = decision.echeance; dernierRappel = t;
  if (!courant) scene.emote('salut', 'content', 2.5);
  parler(phraseMarco(quoi === 'like' ? 'rappelLikes' : 'rappelAbonnes'), null, '', 1, false, PRIO.rappel).then(() => pauseMs(1200)).finally(() => {
    rappelEnCours = false; dernierRappel = Date.now();
    clearTimeout(minuteurBulle);
    minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), 1500);
  });
  return true;
}

/* ---------- Trois derniers abonnés ---------- */
const DUREE_ABOS = 6 * 3600000; // la liste survit à un rechargement pendant le même LIVE
// AB-ABONNES-DEBUT
function validerAbonnes(brut, maintenant = Date.now(), duree = DUREE_ABOS) {
  if (!Array.isArray(brut)) return [];
  const vusK = new Set(), out = [];
  for (const a of brut) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) continue;
    if (typeof a.nom !== 'string' || !a.nom.trim()) continue;
    const t = Number(a.t);
    if (!Number.isFinite(t) || maintenant - t >= duree || t > maintenant + 60000) continue;
    const k = (typeof a.k === 'string' && a.k ? a.k : a.nom).toLowerCase().slice(0, 60);
    if (vusK.has(k)) continue;
    vusK.add(k);
    out.push({ nom: a.nom.slice(0, 24), k, paye: a.paye === true, t });
    if (out.length >= 3) break;
  }
  return out;
}
// AB-ABONNES-FIN
let abonnes = validerAbonnes(lire('videur_abonnes', []));
const bilanAbos = { recus: 0, sociaux: 0, bruts: [] };
let aboEssai = null, minuteurAboEssai = 0; // faux abonné de test : temporaire, hors liste réelle
let signatureAbonnes = '', dernierAboK = '', dernierAboA = 0;
function majAbonnes() {
  if (trancheEuler) { domEulerEnAttente = true; return; }
  const lignes = aboEssai
    ? [{ nom: '🧪 TEST ' + aboEssai.nom, paye: false }, ...abonnes.slice(0, 2)]
    : abonnes;
  const signature = JSON.stringify([lignes.map(a => [a.nom, a.paye]), bilanAbos.recus, bilanAbos.sociaux]);
  if (signature === signatureAbonnes) return; // flood social : pas de rebuild DOM
  signatureAbonnes = signature;
  $('abonnes').replaceChildren(el('div', 'titre', 'DERNIERS ABONNÉS'), ...[0, 1, 2].map(i => {
    const a = lignes[i];
    const nouveau = i === 0 && a && a.k === dernierAboK && Date.now() - dernierAboA < 1500;
    return el('div', a ? 'nom' + (nouveau ? ' nouveau' : '') : 'nom vide', a ? (a.paye ? '⭐ ' : '') + nomSur(a.nom) : i ? '\u00a0' : 'et toi ? 😉');
  }));
  $('etatAbos').textContent = `Abonnements reçus depuis l’ouverture de la page : ${bilanAbos.recus} · messages « sociaux » reçus : ${bilanAbos.sociaux}`;
}
let minuteurZoomAbo = 0;
function celebrerAbonnement() {
  if (!lance || pause) return;
  try { scene.pluie(120, .4, 3.9, .6); scene.feteGenerale(4); } catch {}
  try { scene.applaudir(file.filter(v => v.perso && !visiteurSecurite(v)).map(v => v.perso), 4); } catch {}
  danserFete(4);
  if (!courant && cfg.zoom) { // zoom abonnement, retour plan large (jamais pendant un verdict)
    try { scene.zoom(true, cfg.zoom); } catch {}
    clearTimeout(minuteurZoomAbo);
    minuteurZoomAbo = setTimeout(() => { if (!courant) try { scene.zoom(false); } catch {} }, 2400);
  }
}
function abonner(nom, paye, essai = false) {
  nom = Array.from(String(nom || '').trim()).slice(0, 24).join('');
  if (!nom) return;
  if (essai) { // affichage temporaire clairement séparé, jamais persisté ni compté
    aboEssai = { nom, t: Date.now() };
    clearTimeout(minuteurAboEssai);
    minuteurAboEssai = setTimeout(() => { aboEssai = null; majAbonnes(); }, 8000);
    majAbonnes(); celebrerAbonnement(); return;
  }
  // Enregistrés même avant « Ouvrir la boîte » : l'affichage suit.
  const k = nom.toLowerCase(), existant = abonnes.find(a => a.k === k);
  const entree = { nom: nomSur(nom), k, paye: !!(paye || existant?.paye), t: Date.now() };
  abonnes = [entree, ...abonnes.filter(a => a.k !== k)].slice(0, 3); // doublon : tête, étoile, horodatage à jour
  bilanAbos.recus++; dernierAboK = k; dernierAboA = Date.now();
  (typeof ecrireDiffere === 'function' ? ecrireDiffere : ecrire)('videur_abonnes', abonnes);
  majAbonnes();
  if (!contenuHaineux(nom)) celebrerAbonnement();
  if (lance && !pause && !contenuHaineux(nom)) dire(phraseMarco('bienvenueAbonne', nomSur(nom)), 1, false, false, PRIO.rappel);
}

/* ---------- Déroulement ---------- */
let prioritairesConsecutifs = 0;
function purgerFile() {
  if (pause || !file.length) return; // E14 : expiration suspendue en pause
  const { retires, restants } = expirationsFile(file, Date.now(), delaiExpirationFile, () => false);
  if (!retires.length) return;
  for (const v of retires) if (v.perso) { scene.retirer(v.perso); v.perso = null; }
  file.length = 0; file.push(...restants);
  stats.expires = (stats.expires || 0) + retires.length; // discret : compteur panneau, aucune annonce
  compteurs(); ranger();
}
// E14 gel : le visiteur courant attend la reprise (ou Passer/Vider).
async function attendreSiPause(g) {
  while (pause && g === generation) await pauseMs(200);
}
function armerExpirationPreuve(v, delai = DELAI_PREUVE) {
  clearTimeout(v.expire);
  v.expireA = Date.now() + delai;
  v.expire = setTimeout(() => {
    if (pause) { v._restePreuve = 1000; return; } // la reprise réarmera
    if (enPreuve.delete(v.k)) {
      // v32 : timeout = verdict recalé complet (compteur + annonce),
      // le visiteur n'est jamais avalé sans verdict.
      dernierVerdict.set(v.k, 'non');
      stats.non++; signatureCompteurs = ''; compteurs(); majAttente();
      bulle('Trop tard pour ta preuve, ' + v.nom + ' ! Recalé, retente ta chance !', null, 3500, true);
      dire('Trop tard pour ta preuve, ' + nomSur(v.nom) + ' ! Recalé, retente ta chance !', 1, false, false, PRIO.verdict);
    }
  }, delai);
}
async function servir() {
  if (courant || pause || !lance || secoursEnCours) return;
  try { purgerFile(); if (tenterSecours()) return; if (rappelEnCours || rappeler()) return; } catch { return; }
  // Filet de sécurité : un mème seul en file (quel que soit le chemin qui
  // l'y a mis) reçoit étiquette + danse et sort, sans verdict ni preuve.
  for (let i = file.length - 1; i >= 0; i--) {
    const v = file[i], m = cfg.memes && !v.reponse ? memeSeul(v.message) : null;
    if (m && !grossier(v.message)) {
      file.splice(i, 1);
      if (v.perso) { try { scene.retirer(v.perso); } catch {} v.perso = null; }
      memes.lire(v.nom, v.message); reactionMeme(m, v.nom);
    }
  }
  if (!file.length) { ranger(); return; }
  const choix = choisirProchain(file, prioritairesConsecutifs);
  prioritairesConsecutifs = choix.consecutifs;
  const g = generation, v = courant = file.splice(choix.index, 1)[0]; majFileInfo(); cacherInterieur(); // v31 verdict prioritaire
  let erreurServir = false;
  try {
  const vite = file.length > 8 ? 1.8 : file.length > 3 ? 1.3 : 1, foule = file.length > 6;
  const perdu = () => g !== generation;
  if (!v.perso) v.perso = scene.arrivant(v.nom);
  ranger();
  if (v.verdict?.masque) v.masque = true; // verdict déjà préparé : appliquer son masquage dès l'arrivée
  banniere(''); carte(v, '', !v.verdict); // verdict inconnu : pseudo + « message reçu », jamais le texte brut
  await scene.presenter(v.perso, vite);
  if (perdu()) return;
  await attendreSiPause(g); if (perdu()) return;
  preparer();
  if (!v.verdict) { scene.reflechir(v.perso); bulle('Hmm…', null, 0); }
  const [res] = await Promise.all([obtenirVerdict(v), scene.attendre(.4 / vite)]);
  if (perdu()) return;
  await attendreSiPause(g); if (perdu()) return;
  let d = res;
  if (v.reponse && d.d === 'preuve') d = local(v); // v32 : la réponse tranche (oui/non selon contenu), jamais une 2e question
  v.masque = v.masque || d.masque;
  if (d.securite || d.masque || casSecurite(v.message, d) || casSecurite(v.avant, null)) noterSecurite(v.k);
  // un cadeau ne force jamais l'entrée sur un cas de sécurité (mineur, arme, bagarre, ivre, insulte, masqué)
  if (v.vip && !v._verdictDit && d.d !== 'oui' && !d.masque && !contenuHaineux(v.message) && !contenuHaineux(v.avant) && !casSecurite(v.message, d) && !casSecurite(v.avant, null)) d = { d: 'oui', replique: 'Un VIP ? Pour toi, je ferme les yeux. Entre !', gag: 'aucun' };
  carte(v); // verdict connu : le texte ne s'affiche que s'il n'est pas masqué
  // Marco répète le message, seulement après le verdict de masquage
  if (cfg.lire && !foule && !v.masque && !contenuHaineux(v.message) && !v.reponse && v.message.length <= 70) { scene.reflechir(v.perso); await parler('« ' + v.message + ' » ?', v.nom, 'lu', vite, false, PRIO.verdict, { visiteur: v.k }); }
  if (perdu()) return;
  await attendreSiPause(g); if (perdu()) return;
  const fois = passages.get(v.k) || 0;
  passages.set(v.k, fois + 1); if (passages.size > 2000) passages.clear();
  const statutV = statutSpectateur(v.k, !!v.vip);
  if ((fois > 0 || statutV.id !== 'nouveau') && !d.securite && !d.delicat && !d.masque && !contenuHaineux(v.nom))
    d = { ...d, replique: phraseMarco(dernierVerdict.get(v.k) === 'non' && fois > 0 ? 'retourRecale' : 'habitue', nomSur(v.nom)) + ' ' + d.replique };
  dernierVerdict.set(v.k, d.d); if (dernierVerdict.size > 2000) dernierVerdict.clear();
  vus.set(v.k, Date.now()); if (vus.size > 2000) vus.clear();
  let replique = d.replique;
  if (fois && d.source === 'local' && !v.reponse) replique = hasard(['Encore toi ?! ', 'Ah, te revoilà… ', 'Tu t’accroches, hein ? ']) + replique;
  // La scène : gag, gros plan, réplique
  if (d.gag && d.gag !== 'aucun' && !v.reponse && !(foule && Math.random() < .6)) { $('carte').style.visibility = 'hidden'; try { await scene.gag(v.perso, d.gag); } catch {} finally { $('carte').style.visibility = ''; } }
  if (perdu()) return;
  scene.zoom(cfg.zoom, cfg.zoom); // v29 : zoom verdict toujours (réglage respecté), tenu pendant le tampon
  v._verdictDit = true;
  await parler(replique, v.nom, '', vite, false, d.securite || d.delicat ? PRIO.securite : PRIO.verdict, { visiteur: v.k, question: d.d === 'preuve' ? d.question : '' });
  if (perdu()) return;
  await attendreSiPause(g); if (perdu()) return;
  carte(v, d.d); // zoom tenu : accepter/refuser/preuve rendent le plan large à la fin
  if (d.d === 'preuve') {
    jouer('preuve'); tampon('PROUVE-LE !', '#ffd23f'); eclair('#ffd23f'); scene.marquer(v.perso, 'preuve');
    // E15 : enregistré AVANT l'animation, une réponse immédiate n'est pas perdue.
    v.question = d.question; v.verdict = null; v.demande = false; v._verdictDit = false;
    enPreuve.set(v.k, v); armerExpirationPreuve(v); majAttente();
    await scene.demanderPreuve(v.perso); if (perdu()) return;
    await attendreSiPause(g); if (perdu()) return;
    scene.retirer(v.perso); v.perso = null;
  } else if (d.d === 'oui') {
    if (!v.vip && !v.verdictCadeau) entreesGratuites.consommer(); // entrée gratuite consommée, jamais bloquante à 0
    majFileInfo();
    stats.oui++;
    stats.habitues[v.k] = (stats.habitues[v.k] || 0) + 1;
    (stats.habituesNoms ||= Object.create(null))[v.k] = v.nom;
    signatureCompteurs = ''; compteurs(); // v32 : compteur monte tout de suite
    jouer('oui'); tampon('ENTRÉ ✓', '#3ddc84'); eclair('#3ddc84'); scene.marquer(v.perso, 'oui'); banniere('BIENVENUE AU PARADIS !', '#3ddc84');
    enregistrerEntreeClub(v); // v31 : il apparaît sur la piste géante, pseudo entier
    await scene.accepter(v.perso, Math.floor(Math.random() * 4), v.vip);
    montrerInterieur(file.length ? 1800 : 3800); // caméra entre dans le club, le verdict suivant referme
  } else if (!d.securite && (['arme', 'insulte'].includes(d.gag) || (d.masque && Math.random() < .5))) {
    stats.benne++; stats.non++; // v32 : benne = recalé aussi, les deux montent
    signatureCompteurs = ''; compteurs();
    jouer('non'); tampon('BANNI ✕', '#ff4d66'); eclair('#ff2244'); scene.marquer(v.perso, 'non'); banniere('À LA BENNE !', '#ffb300');
    await Promise.all([scene.jeter(v.perso), chute(v, d, vite)]);
  } else {
    stats.non++;
    signatureCompteurs = ''; compteurs(); // v32 : RECALÉS monte à chaque rejet, tout de suite
    jouer('non'); tampon(d.securite ? 'PAS CE SOIR' : 'RECALÉ ✕', '#ff4d66'); eclair('#ff2244'); scene.marquer(v.perso, 'non'); banniere(d.intention === 'detresse' ? 'PRENDS SOIN DE TOI' : d.securite ? 'À BIENTÔT' : 'RENTRE CHEZ TOI !', '#ff4d66');
    await Promise.all([scene.refuser(v.perso, Math.floor(Math.random() * 4)), chute(v, d, vite)]);
  }
  if (perdu()) return;
  compteurs(); carte(null); tampon(''); banniere(''); courant = null; majFileInfo(); ranger();
  vus.set(v.k, Date.now());
  clearTimeout(minuteurBulle);
  minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), 1500);
  await scene.attendre(.25 / vite);
  } catch { erreurServir = true; }
  finally {
    // filet anti-gel : courant libéré, carte et zoom restaurés, sauf si
    // « Passer/Vider » a déjà tout nettoyé (génération changée)
    if (g === generation) {
      try { scene.zoom(false); } catch {}
      $('carte').style.visibility = '';
      if (courant === v) { courant = null; majFileInfo(); }
      if (erreurServir) { carte(null); tampon(''); banniere(''); try { ranger(); } catch {} }
    }
  }
}
// Quand la file est vide, Marco vit sa vie et interpelle le public
let calme = Date.now();
setInterval(() => {
  if (!lance || pause || courant || file.length || cadeauOccupe || rappelEnCours || secoursEnCours) { calme = Date.now(); return; }
  if (Date.now() - calme < 9000) return;
  calme = Date.now();
  if (club.etat().dansClub > 0 && Date.now() - dernierApercuInterieur > 45000) montrerInterieur(5000);
  scene.tic(hasard(['montre', 'muscles', 'baille', 'danse', 'lunettes']));
  if (Math.random() < .7) { const t = phraseMarco(Math.random() < .75 ? 'ambianceCalme' : (Math.random() < .5 ? 'humeurDrole' : 'humeurBlase')); bulle(t, null, 4000); dire(t, 1, false, false, PRIO.rappel); }
}, 1000);
function abandonner(viderFile) {
  // Passer : abandonne le visiteur courant seulement ; file, preuves, VIP
  // et annonces cadeaux payées (niveaux 1/2/3) sont conservés.
  // Vider : action explicite de Mehdi, tout est effacé, annonces payées
  // en attente comprises (elles ne recréeront aucun VIP après coup).
  generation++; cacherInterieur(); arbitre.vider(); memes.arreter(); arreterDanseInvite(); secours.annuler();
  const sur = fn => { try { fn(); } catch {} };
  clearTimeout(minuteurBulle); clearTimeout(minuteurReaction);
  $('reactionMeme').classList.remove('visible');
  bulleEnAttente = null; rappelEnCours = false;
  if (courant && enPreuve.get(courant.k) === courant) { clearTimeout(courant.expire); enPreuve.delete(courant.k); }
  if (courant?.perso) sur(() => scene.retirer(courant.perso));
  courant = null; carte(null); tampon(''); banniere(''); jetonTexte++; parlerActif = 0;
  sur(() => scene.zoom(false)); $('bulle').replaceChildren();
  sur(() => scene.annuler && scene.annuler()); // poses/portes/effets interrompus ne piratent plus la suite
  sur(() => scene.emote('crois', 'neutre', .1));
  // Annonce cadeau en cours d'affichage : nettoyée, la suivante peut partir.
  clearTimeout(minuteurAnnonce); minuteurAnnonce = 0; cadeauOccupe = false;
  $('cadeau').style.display = 'none';
  if (viderFile) {
    for (const v of file) if (v.perso) sur(() => scene.retirer(v.perso));
    file.length = 0;
    for (const v of enPreuve.values()) clearTimeout(v.expire);
    enPreuve.clear(); vip.clear(); fileCadeaux = [];
    prioritairesConsecutifs = 0;
    if (cfg.rappels) programmerRappels();
  }
  for (const v of file) v.rang = -1; // re-placer après annulation de scène
  ranger(); majAttente();
  if (!viderFile) annoncer();
}
setInterval(() => { preparer(); servir(); }, 200);
setInterval(() => { purgerFile(); if ($('panneau').classList.contains('ouvert')) majDiagnostic(); }, 5000);

/* ---------- Cadeaux ---------- */
const series = new Map();
let trancheEuler = 0, domEulerEnAttente = false; // flood : DOM regroupé en fin de tranche
let fileCadeaux = [], cadeauOccupe = false, minuteurAnnonce = 0, annonceFinA = 0;
const visiteurSecurite = v => !!v && (v.masque || casSecurite(v.message, v.verdict) || casSecurite(v.avant, null));
const presence = cle => file.find(x => x.k === cle) || (courant?.k === cle ? courant : null) || enPreuve.get(cle) || null;
function crediterEntree(v) { // tournée générale : mêmes crédits qu'une entrée jugée
  stats.oui++;
  passages.set(v.k, (passages.get(v.k) || 0) + 1); if (passages.size > 2000) passages.clear();
  vus.set(v.k, Date.now()); if (vus.size > 2000) vus.clear();
  stats.habitues[v.k] = (stats.habitues[v.k] || 0) + 1;
  (stats.habituesNoms ||= Object.create(null))[v.k] = v.nom;
  enregistrerEntreeClub(v, 20); // v30 : tournée générale = piste aussi, sans doublon
  signatureCompteurs = ''; compteurs(); // v32
}
// Petit cadeau (niveau 1) : bénéfice appliqué une seule fois, jamais
// stocké en plus d'un passage en cours (courant avant verdict, preuve).
function appliquerVipPetitCadeau(cle) {
  if (estSecuriteRecente(cle) || visiteurSecurite(presence(cle))) return; // un cadeau ne force rien sur un cas sécurité/haine
  const concerne = presence(cle);
  if (!concerne) { poserVip(vip, cle, Date.now()); return; }
  if (concerne === courant && concerne._verdictDit) { poserVip(vip, cle, Date.now()); return; }
  concerne.vip = true; concerne.prioritaire = true;
  if (concerne !== courant && enPreuve.get(cle) !== concerne) {
    file.splice(file.indexOf(concerne), 1);
    file.splice(positionPrioritaire(file, 'vip'), 0, concerne);
    concerne.rang = -1; ranger();
  }
}
function cadeau(e) {
  if (!lance) return;
  e = { ...e, nom: nomSur(e.nom), cadeau: contenuHaineux(e.cadeau) ? 'un cadeau' : e.cadeau };
  const pieces = bornerEntier(e.pieces, 0, 100000, 0);
  // Séries cumulées : seulement type 1 avec groupId (E20), fenêtre 5 min.
  const n = serieCadeau(series, { ...e, pieces }, Date.now());
  if (n <= 0) return;
  stats.cadeaux += n; stats.pieces += pieces * n;
  if (pieces > 0) {
    stats.donateurs[e.cle] = (stats.donateurs[e.cle] || 0) + pieces * n;
    (stats.donateursNoms ||= Object.create(null))[e.cle] = e.nom;
  }
  const niveau = pieces >= 100 ? 3 : pieces >= 10 ? 2 : 1;
  // E7 : drapeau sécurité figé à la réception — même si l'annonce est
  // différée et le donateur jugé/recalé entre-temps, elle ne créera pas de VIP.
  const securite = visiteurSecurite(presence(e.cle)) || estSecuriteRecente(e.cle);
  let annonce = fileCadeaux.find(c => c.cle === e.cle && c.cadeau === e.cadeau);
  if (annonce) {
    annonce.n += n; annonce.securite = annonce.securite || securite;
    annonce.niveau = Math.max(annonce.niveau, niveau); annonce.t = Date.now();
  } else {
    annonce = { ...e, pieces, n, niveau, securite, t: Date.now() };
    fileCadeaux.push(annonce);
    const { gardees, abandonnees } = plafonnerAnnonces(fileCadeaux);
    if (abandonnees) { fileCadeaux = gardees; stats.annoncesPerdues = (stats.annoncesPerdues || 0) + abandonnees; }
  }
  if (niveau > 1) {
    // enPreuve = présence : on suspend l'expiration, l'annonce convertira
    const q = enPreuve.get(e.cle);
    if (q && !visiteurSecurite(q)) { clearTimeout(q.expire); q.cadeauEnAttente = true; }
  }
  if (niveau === 1 && !annonce.effetApplique && !securite) {
    if (pause) annonce.effetDiffere = true; // E14 : compté, effet différé à la reprise
    else { appliquerVipPetitCadeau(e.cle); annonce.effetApplique = true; }
  }
  compteurs(); if (trancheEuler) domEulerEnAttente = true; else annoncer();
}
function annoncer() {
  if (cadeauOccupe || !fileCadeaux.length || pause) return;
  const { annonce: c, abandonnees } = prochaineAnnonce(fileCadeaux, Date.now());
  if (abandonnees) { stats.annoncesPerdues = (stats.annoncesPerdues || 0) + abandonnees; compteurs(); }
  if (!c) return;
  cadeauOccupe = true;
  const generationAnnonce = generation;
  const sur = fn => { try { fn(); } catch {} }; // un effet de scène en erreur ne bloque pas l'annonce
  let phrase = `Merci ${c.nom} !`;
  try {
    const quoi = (c.cadeau || 'un cadeau') + (c.n > 1 ? ' ×' + c.n : '');
    const s = el('span', '', `🎁 @${court(c.nom)} offre ${court(quoi, 20)}`); $('cadeau').replaceChildren(s); $('cadeau').style.display = 'block';
    jouer('cadeau');
    sur(() => scene.effetCadeau(c.niveau)); eclair(['#ff4d9d', '#ffd23f', '#ffffff'][c.niveau - 1]);
    if (c.niveau === 3) {
      phrase = phraseMarco('cadeauGros', c.nom);
      afficherJackpot(c.nom); // v30 : pseudo énorme au centre + confettis
      sur(() => { scene.feteGenerale(8); scene.pluie(200, 0, 3.5, .5); scene.portes?.(true); });
      if (!c.securite) danserAvecInvite(c.nom, 6); // le donateur danse avec Marco
      const tous = [], restants = [];
      for (const v of file) (visiteurSecurite(v) ? restants : tous).push(v);
      file.length = 0; file.push(...restants); // les cas de sécurité restent en file, Marco les jugera normalement
      for (const v of [...enPreuve.values()]) { // les preuves en cours entrent aussi, sauf sécurité
        if (visiteurSecurite(v)) continue;
        clearTimeout(v.expire); enPreuve.delete(v.k); tous.push(v);
      }
      if (restants.length) phrase = `TOURNÉE GÉNÉRALE ! Merci ${c.nom} ! Tout le monde entre… enfin, presque : Marco veille.`;
      // le courant est protégé autant que possible : VIP si ce n'est pas un cas sécurité
      if (courant && !visiteurSecurite(courant)) {
        courant.vip = true; courant.prioritaire = true;
        if (courant.verdict && courant.verdict.d !== 'oui' && !courant.verdict.securite) {
          courant.verdict = { d: 'oui', replique: 'Tournée générale ! Toi aussi, tu entres !', gag: 'aucun' };
          courant.verdictCadeau = true;
        }
      }
      tous.forEach((v, i) => {
        crediterEntree(v);
        if (v.perso) { const p = v.perso; v.perso = null; setTimeout(async () => {
          if (generationAnnonce !== generation) { sur(() => scene.retirer(p)); return; } // Passer/Vider entre-temps
          try { await scene.aller(p, .35, -.6, 2.6, 'danse'); if (generationAnnonce === generation) await scene.aller(p, .7, -2.2, 2.6, 'danse'); } catch {}
          sur(() => scene.retirer(p));
        }, i * 250); }
      });
      majAttente(); ranger();
      setTimeout(() => { if (generationAnnonce === generation) sur(() => scene.portes?.(false)); }, tous.length * 250 + 2200);
    } else if (c.niveau === 2) {
      const concerne = presence(c.cle);
      if (c.securite || visiteurSecurite(concerne)) {
        // cadeau remercié, mais il n'achète pas l'entrée sur un cas de sécurité : Marco juge normalement
        phrase = `Merci ${c.nom} ! Beau cadeau… mais là, Marco juge quand même.`;
        if (!courant) sur(() => scene.emote('salut', 'content', 2));
        if (concerne && enPreuve.get(c.cle) === concerne && concerne.cadeauEnAttente) {
          concerne.cadeauEnAttente = false;
          armerExpirationPreuve(concerne);
        }
      } else {
        phrase = phraseMarco('cadeauMoyen', c.nom);
        sur(() => { scene.feteGenerale(3); });
        danserAvecInvite(c.nom, 4); // tapis rouge : le donateur danse avec Marco
        const verdictVip = { d: 'oui', replique: 'Pour un VIP comme toi ? La porte est ouverte.', gag: 'aucun' };
        if (!concerne) {
          file.unshift({ nom: c.nom, k: c.cle, message: c.cadeau || '🎁', vip: true, prioritaire: true, arrivee: Date.now(), verdict: verdictVip, verdictCadeau: true });
        } else if (concerne === courant) {
          concerne.vip = true; concerne.prioritaire = true; concerne.verdict = verdictVip; concerne.verdictCadeau = true;
        } else if (enPreuve.get(c.cle) === concerne) {
          // présence en preuve : convertie en entrée VIP, pas de double passage
          clearTimeout(concerne.expire); enPreuve.delete(c.cle);
          Object.assign(concerne, { vip: true, prioritaire: true, reponse: false, verdict: verdictVip, verdictCadeau: true, demande: false });
          file.unshift(concerne); majAttente();
        } else {
          concerne.vip = true; concerne.prioritaire = true; concerne.verdict = verdictVip; concerne.verdictCadeau = true;
          file.splice(file.indexOf(concerne), 1); file.unshift(concerne); concerne.rang = -1;
        }
        ranger();
      }
    } else if (c.securite || visiteurSecurite(presence(c.cle))) {
      phrase = `Merci ${c.nom} ! Beau cadeau… mais là, Marco juge quand même.`;
      if (!courant) sur(() => scene.emote('salut', 'content', 2));
    } else {
      if (c.effetDiffere && !c.effetApplique) { appliquerVipPetitCadeau(c.cle); c.effetApplique = true; c.effetDiffere = false; }
      phrase = phraseMarco('cadeauPetit', c.nom);
      if (!courant) sur(() => scene.emote('salut', 'content', 2));
    }
    bulle(phrase, null, 3500, true); // secondaire : ne coupe pas les sous-titres d'un verdict
    dire(phrase, 1, false, false, PRIO.cadeau, { visiteur: c.cle, niveau: c.niveau });
  } catch { /* filet anti-gel : la libération ci-dessous a toujours lieu */ }
  finally {
    const delai = fileCadeaux.length > 2 ? 1700 : 3200;
    annonceFinA = Date.now() + delai;
    clearTimeout(minuteurAnnonce);
    minuteurAnnonce = setTimeout(() => { minuteurAnnonce = 0; $('cadeau').style.display = 'none'; cadeauOccupe = false; annoncer(); }, delai);
  }
}

/* ---------- v29 : entrées gratuites limitées + compteur de file ---------- */
// V29-ENTREES-DEBUT
const ENTREES_GRATUITES_MAX = 5, RECHARGE_ENTREE_MS = 120000; // max 5, +1 toutes les 2 min
function creerEntreesGratuites({ max = ENTREES_GRATUITES_MAX, rechargeMs = RECHARGE_ENTREE_MS } = {}) {
  let stock = max, prochaine = 0;
  const recharger = maintenant => {
    while (stock < max && prochaine && maintenant >= prochaine) { stock++; prochaine += rechargeMs; }
    if (stock >= max) prochaine = 0;
  };
  return {
    etat(maintenant = Date.now()) { recharger(maintenant);
      return { stock, max, prochaineDansMs: stock < max && prochaine ? Math.max(0, prochaine - maintenant) : 0 }; },
    // Consommée quand Marco accepte sans cadeau. À 0, jamais bloquant :
    // le jeu continue gratuitement, seul l'affichage dit « épuisé ».
    consommer(maintenant = Date.now()) { recharger(maintenant);
      if (stock <= 0) return false;
      stock--; if (!prochaine) prochaine = maintenant + rechargeMs; return true; },
    viderPourTest(maintenant = Date.now()) { stock = 0; prochaine = maintenant + rechargeMs; },
    raz() { stock = max; prochaine = 0; },
  };
}
function texteEntreesGratuites(etat) {
  if (etat.stock > 0) return `🎟️ Entrées gratuites : ${etat.stock}/${etat.max}`;
  const s = Math.ceil((etat.prochaineDansMs || 0) / 1000);
  return `🎟️ Entrées gratuites : 0/${etat.max} ⏳${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
// V29-ENTREES-FIN
const entreesGratuites = creerEntreesGratuites();
let signatureFileInfo = '';
function majFileInfo() {
  const etatE = entreesGratuites.etat();
  const signature = [file.length, courant ? 1 : 0, etatE.stock,
    etatE.stock ? 0 : Math.ceil(etatE.prochaineDansMs / 1000)].join('|');
  if (signature === signatureFileInfo) return;
  signatureFileInfo = signature;
  if ($('fileAttenteN')) $('fileAttenteN').textContent = file.length;
  if ($('nFile')) $('nFile').textContent = file.length;
  const controle = $('fileControle');
  if (controle) { controle.textContent = courant ? '🎯 1 AU CONTRÔLE' : '🎯 0 AU CONTRÔLE';
    controle.classList.toggle('actif', !!courant); }
  const zone = $('entreesGratuites');
  if (zone) { zone.textContent = texteEntreesGratuites(etatE);
    zone.classList.toggle('epuise', etatE.stock <= 0); }
}
setInterval(majFileInfo, 1000); // recharge entrées gratuites, affichage à jour

/* ---------- Objectif de likes : barre visible dès le lancement, même à zéro ---------- */
const PALIER = 1000;
let likes = 0, paliersFetes = 0, minuteurBanniereLikes = 0, dernierPulseLikes = 0, minuteurPulseLikes = 0;
function majLikes() {
  const a = affichageLikes(likes, PALIER), zone = $('likes');
  zone.style.display = 'block';
  zone.querySelector('i').style.transform = 'scaleX(' + (a.largeur / 100) + ')';
  zone.querySelector('#likesTexte').textContent = a.texte; // objectif en gros, cœur séparé à gauche
}
function feteLikesSiDue() {
  if (!lance || pause || Math.floor(likes / PALIER) <= paliersFetes) return;
  paliersFetes = Math.floor(likes / PALIER);
  scene.feteGenerale(7); jouer('cadeau');
  try { scene.pluie(170, .4, 3.9, .6); } catch {} // confettis plein cadre
  try { scene.applaudir(file.filter(v => v.perso && !visiteurSecurite(v)).map(v => v.perso), 5); } catch {}
  const jeton = banniere('OBJECTIF LIKES : C’EST LA FÊTE !', '#ff6fb5');
  $('likes').classList?.add('palier');
  setTimeout(() => $('likes').classList?.remove('palier'), 850);
  danserFete(5); // Marco + visiteur/file dansent la fête des likes
  dire(phraseMarco('feteLikes'), 1, false, false, PRIO.cadeau);
  clearTimeout(minuteurBanniereLikes);
  // M3 : n'efface que sa propre bannière, jamais le verdict suivant.
  minuteurBanniereLikes = setTimeout(() => { if (jeton === jetonBanniere && !courant) banniere(''); }, 3500);
}
function aimer(n) {
  const ajout = bornerEntier(n, 0, 10000, 0);
  likes += ajout; // comptés même avant le lancement et en pause
  majLikes();
  if (ajout > 0 && Date.now() - dernierPulseLikes > 350) { // cœur : flash bref, throttlé sous flood
    dernierPulseLikes = Date.now();
    $('likes').classList?.add('pulse');
    clearTimeout(minuteurPulseLikes);
    minuteurPulseLikes = setTimeout(() => $('likes').classList?.remove('pulse'), 320);
  }
  feteLikesSiDue(); // fête différée si palier franchi avant lancement / en pause
  if (ajout > 0 && lance && !pause) { // v30 : événement DJ, tapotage collectif
    const resDJ = club.noterLikes(ajout);
    if (resDJ) {
      signaturePiste = ''; majPiste();
      if (resDJ.reussi) feteClub('🎧 DANSE GÉNÉRALE !', 'Objectif DJ atteint ! Tout le monde danse, la famille !');
    }
  }
}


/* ---------- Diagnostic Euler Stream (panneau uniquement, aucune donnée perso) ---------- */
const diag = { chat: 0, cadeaux: 0, cadeauxSansPieces: 0, likes: 0, abonnes: 0, sociaux: 0, inconnus: 0, perimes: 0, invalides: 0, doublons: 0,
  negatifs: 0, avantLancement: 0, reportPerdus: 0, alerteHorloge: false,
  dernier: 0, typesInconnus: [], likesBruts: [], champsLikes: [], champsSociaux: [],
  fenetrePerimes: { debut: 0, total: 0, perimes: 0 } };
let diagMinuteur = 0;
function majDiagnostic() {
  const z = $('diagEuler'); if (!z) return;
  const grille = $('diagGrille');
  if (grille) {
    const ageS = diag.dernier ? Math.round((Date.now() - diag.dernier) / 1000) : null;
    const cellules = [
      ['Chat', diag.chat, ''], ['Cadeaux', diag.cadeaux, ''], ['Likes', diag.likes, ''], ['Abonnés', diag.abonnes, ''],
      ['Sociaux', diag.sociaux, ''], ['Inconnus', diag.inconnus, diag.inconnus ? 'alerte' : ''],
      ['Périmés', diag.perimes, diag.alerteHorloge ? 'mauvais' : diag.perimes ? 'alerte' : ''],
      ['Doublons', diag.doublons, diag.doublons ? 'alerte' : ''],
      ['Illisibles', diag.invalides, diag.invalides ? 'mauvais' : ''],
      ['Report', reportEuler.length, reportEuler.length > 500 ? 'alerte' : ''],
      ['Audio rejetées', arbitre.stats.rejets, arbitre.stats.rejets ? 'alerte' : ''],
      ['Dernier événement', ageS === null ? '—' : ageS + ' s', ageS !== null && ageS > 90 && lance ? 'alerte' : ''],
    ];
    grille.replaceChildren(...cellules.map(([nom, valeur, classe]) => {
      const d = el('div', classe); d.append(el('b', '', String(valeur)), document.createTextNode(nom)); return d;
    }));
  }
  majEnteteConnexion();
  const age = diag.dernier ? Math.round((Date.now() - diag.dernier) / 1000) : null;
  const quand = diag.dernier ? new Date(diag.dernier).toLocaleTimeString('fr-FR') + (age > 5 ? ` (il y a ${age} s)` : '') : 'aucun pour le moment';
  const inconnus = diag.typesInconnus.map(x => `${contenuHaineux(x.type) ? 'type masqué' : x.type} ×${x.n}`).join(', ') || 'aucun';
  const likes = diag.likesBruts.map(x => `${x.valeur}→${x.retenu}`).join(' · ') || 'aucun';
  const champs = liste => liste.map(x => `${contenuHaineux(x.champ) ? 'champ masqué' : x.champ} ×${x.n}`).join(', ') || 'aucun';
  z.textContent = `Diagnostic Euler (depuis l’ouverture de la page)\nChat : ${diag.chat} · Cadeaux : ${diag.cadeaux} · Likes : ${diag.likes} · Abonnés : ${diag.abonnes} · Sociaux : ${diag.sociaux}\nCadeaux sans valeur : ${diag.cadeauxSansPieces} · Inconnus : ${diag.inconnus} · Périmés rejetés : ${diag.perimes} · Illisibles : ${diag.invalides} · Doublons : ${diag.doublons}\nValeurs négatives rejetées/bornées : ${diag.negatifs} · Chat/cadeaux avant lancement ignorés (ids non consommés, réémission possible) : ${diag.avantLancement} · Report flood en attente : ${reportEuler.length} (perdus non importants : ${diag.reportPerdus}) · Phrases audio rejetées : ${arbitre.stats.rejets} (purgées : ${arbitre.stats.purges})\nDernier événement : ${quand}${diag.alerteHorloge ? '\n⚠️ Beaucoup d’événements périmés : l’horloge de l’appareil est peut-être décalée (vérifie date/heure automatique).' : ''}\nTypes inconnus : ${inconnus}\nLikes bruts reçus (valeur→retenue, incrément supposé, pas de delta deviné) : ${likes}\nChamps likes vus (noms seulement) : ${champs(diag.champsLikes)}\nChamps sociaux vus (noms seulement) : ${champs(diag.champsSociaux)}`;
}
function noterDiag() { // affichage au plus une fois par seconde, même sous flood
  if (diagMinuteur) return;
  diagMinuteur = setTimeout(() => { diagMinuteur = 0; majDiagnostic(); }, 1000);
}
let texteConnexion = 'non connecté';
function majEnteteConnexion() {
  const z = $('etatConnexion'); if (!z) return;
  const age = diag.dernier ? Math.round((Date.now() - diag.dernier) / 1000) : null;
  z.textContent = 'Connexion TikTok : ' + texteConnexion +
    (age === null ? ' · aucun événement reçu' : ` · dernier événement il y a ${age} s`);
}
function majAgeEuler() { // indicateur discret : point d'état + infobulle d'âge
  const point = $('etatP'); if (!point) return;
  majEnteteConnexion();
  if (!diag.dernier) { point.title = 'Euler : aucun événement reçu'; return; }
  const age = Math.round((Date.now() - diag.dernier) / 1000);
  point.title = `Dernier événement Euler : il y a ${age} s`;
  if (lance && voulu && ws && age > 90) point.className = 'calque att';
}

/* ---------- Connexion Euler Stream (reprise de « Trouve le mot ») ---------- */
const nombre = v => v === undefined || v === null || v === '' || typeof v === 'boolean' || isNaN(Number(v)) ? null : Number(v);
const horodatage = (d, maintenant) => normaliserHorodatage(d.common?.createTime ?? d.createTime, maintenant);
// Noms de champs seulement (diagnostic, aucune valeur personnelle).
const nomsChamps = d => (d && typeof d === 'object' ? Object.keys(d) : [])
  .map(k => String(k).replace(/[^\w.-]/g, '').slice(0, 40)).filter(Boolean).slice(0, 20);
function extraire(paquet, maintenant = Date.now()) {
  if (!paquet || typeof paquet !== 'object') return [];
  const liste = Array.isArray(paquet.messages) ? paquet.messages : [paquet], out = [];
  for (const m of liste) {
    if (!m || typeof m !== 'object') continue;
    const type = String(m.type || m.event || '').slice(0, 80);
    const d = m.data && typeof m.data === 'object' ? m.data : {};
    const u = d.user && typeof d.user === 'object' ? d.user : {};
    const ts = horodatage(d, maintenant);
    const idBrut = d.common?.msgId ?? d.msgId ?? m.msgId;
    const id = idBrut === null || idBrut === undefined || String(idBrut).trim() === '' || String(idBrut).trim() === '0'
      ? null : String(idBrut).trim().slice(0, 80);
    const chat = type === 'WebcastChatMessage' || type === 'chat';
    const don = type === 'WebcastGiftMessage' || type === 'gift';
    if (type === 'WebcastLikeMessage' || type === 'like') {
      const brut = nombre(d.likeCount ?? d.count ?? d.like_count);
      const n = brut === null ? 1 : bornerEntier(brut, 0, 1000, 0); // bornes 0..1000, absent = +1
      out.push({ genre: 'like', n, brut, negatif: brut !== null && brut < 0, ts, id, champs: nomsChamps(d) });
      continue;
    }
    // Abonnement : message « social » de type suivi (un partage n'en est pas
    // un), ou abonnement payant. E6 : un social non-suivi ne devient JAMAIS
    // un cadeau ; seuls WebcastGiftMessage/gift entrent dans la branche don.
    const social = type === 'WebcastSocialMessage' || type === 'social';
    const affichage = String(d.common?.displayText?.displayType ?? d.common?.displayText?.key ?? d.displayType ?? '');
    const paye = type === 'WebcastSubNotifyMessage' || type === 'subscribe';
    const suivi = type === 'follow' || (social && !/share/i.test(affichage) && (/follow/i.test(affichage) || Number(d.action) === 1));
    if (social && !suivi) { out.push({ genre: 'social', brut: m, ts, id, champs: nomsChamps(d) }); continue; }
    if (!chat && !don && !suivi && !paye) {
      out.push({ genre: 'inconnu', typeBrut: (type || '(sans type)').slice(0, 60), ts, id, champs: nomsChamps(d) });
      continue;
    }
    const nomBrut = u.uniqueId || u.displayId || u.unique_id || u.display_id || d.uniqueId || u.nickname;
    const nom = typeof nomBrut === 'string' ? nomBrut.trim().slice(0, 30) : '';
    if (!nom) { out.push({ genre: 'inconnu', typeBrut: (type + ' (sans pseudo)').slice(0, 60), ts, id, champs: nomsChamps(d) }); continue; }
    const base = { nom, cle: nom.toLowerCase(), ts, id };
    if (suivi || paye) {
      if (social) out.push({ genre: 'social', brut: m, ts, id: null, champs: nomsChamps(d) }); // diagnostic, sans dédup
      out.push({ ...base, genre: 'abo', dedupGenre: paye ? 'abo-paye' : 'abo-suivi', paye, brut: m, champs: nomsChamps(d) });
      continue;
    }
    if (chat) {
      const im = u.profilePictureUrl || u.profilePicture || u.avatarThumb || u.avatar_thumb;
      const photo = [typeof im === 'string' ? im : null, im?.url?.[0], im?.urls?.[0], im?.urlList?.[0], im?.url_list?.[0]].find(x => typeof x === 'string' && x.startsWith('https://'));
      const texte = d.comment ?? d.content;
      if (typeof texte === 'string' && texte.trim()) out.push({ ...base, genre: 'chat', texte: texte.slice(0, 500), photo });
      else out.push({ genre: 'inconnu', typeBrut: (type + ' (sans texte)').slice(0, 60), ts, id, champs: nomsChamps(d) });
      continue;
    }
    // Cadeau : valeurs bornées, négatifs rejetés en diagnostic (E19).
    const g = d.giftDetails || d.gift || d.extendedGiftInfo || {};
    const piecesBrut = nombre(g.diamondCount ?? g.diamond_count ?? d.diamondCount);
    const repetBrut = nombre(d.repeatCount ?? d.repeat_count);
    if ((piecesBrut !== null && piecesBrut < 0) || (repetBrut !== null && repetBrut < 0)) {
      out.push({ genre: 'invalide', raison: 'negatif', ts, id, champs: nomsChamps(d) });
      continue;
    }
    const groupe = d.groupId ?? d.group_id;
    const nomCadeau = g.giftName || g.name || d.giftName;
    out.push({ ...base, genre: 'cadeau',
      gid: String(d.giftId ?? g.id ?? d.gift_id ?? nomCadeau ?? '?').slice(0, 60),
      cadeau: typeof nomCadeau === 'string' && nomCadeau.trim() ? nomCadeau.trim().slice(0, 40) : null,
      pieces: bornerEntier(piecesBrut, 0, 100000, 0),
      repet: bornerEntier(repetBrut, 1, 10000, 1),
      fin: !!nombre(d.repeatEnd ?? d.repeat_end),
      type: nombre(g.giftType ?? g.type ?? d.giftType),
      groupe: groupe && String(groupe) !== '0' ? String(groupe).slice(0, 80) : null, brut: m });
  }
  return out;
}
const ids = new Set();
const reportEuler = []; // flood : tranches reportées, rien d'important perdu
let minuteurReport = 0;
const TRANCHE_EULER = 200, MAX_REPORT_EULER = 5000;
const evenementImportant = e => e.genre === 'cadeau' || e.genre === 'abo' ||
  (e.genre === 'chat' && (contenuHaineux(e.texte) || !!verdictSecurite(e.texte) || masqueRapide(e.texte) || casSecurite(e.texte, null)));
function traiterEvenement(e, maintenant) {
  const perime = estPerime(e.ts, maintenant);
  diag.alerteHorloge = noterFenetrePerimes(diag.fenetrePerimes, perime, maintenant);
  if (perime) { diag.perimes++; return; } // id NON consommé : réémission fraîche acceptée
  // Avant lancement : likes et abonnés comptés ; chat/cadeaux ignorés sans
  // consommer leur id (diagnostic clair), plutôt qu'une file différée
  // qui rejouerait des verdicts périmés à l'ouverture.
  if (!lance && (e.genre === 'chat' || e.genre === 'cadeau')) { diag.avantLancement++; return; }
  const cle = cleDedup(e.dedupGenre || e.genre, e.id);
  if (cle) {
    if (ids.has(cle)) { diag.doublons++; return; }
    ids.add(cle);
    if (ids.size > 3000) ids.delete(ids.values().next().value);
  }
  if (e.genre === 'inconnu') {
    diag.inconnus++; noterTypeInconnu(diag.typesInconnus, e.typeBrut);
    if (/like/i.test(e.typeBrut || '')) noterChamps(diag.champsLikes, e.champs);
  }
  else if (e.genre === 'invalide') { diag.invalides++; diag.negatifs++; }
  else if (e.genre === 'social') {
    diag.sociaux++; bilanAbos.sociaux++; noterChamps(diag.champsSociaux, e.champs);
    bilanAbos.bruts.push(e.brut); if (bilanAbos.bruts.length > 25) bilanAbos.bruts.shift();
    majAbonnes();
  }
  else if (e.genre === 'abo') { diag.abonnes++; noterChamps(diag.champsSociaux, e.champs); abonner(e.nom, e.paye); }
  else if (e.genre === 'like') {
    diag.likes++; if (e.negatif) diag.negatifs++;
    noterChamps(diag.champsLikes, e.champs);
    noterLikeBrut(diag.likesBruts, e.brut === null ? '(absent)' : e.brut, e.n, maintenant);
    aimer(e.n);
  }
  else if (e.genre === 'cadeau') {
    diag.cadeaux++; if (!e.pieces) diag.cadeauxSansPieces++;
    bruts.push(e.brut); if (bruts.length > 25) bruts.shift();
    cadeau(e);
  }
  else { diag.chat++; ajouterMessage(e.nom, e.texte, e.photo); }
}
function traiterReport() {
  minuteurReport = 0;
  const tranche = reportEuler.splice(0, TRANCHE_EULER);
  trancheEuler++;
  try { for (const e of tranche) traiterEvenement(e, Date.now()); }
  finally {
    trancheEuler--;
    if (domEulerEnAttente) { domEulerEnAttente = false; ranger(); majAbonnes(); compteurs(); annoncer(); }
  }
  noterDiag();
  if (reportEuler.length && !minuteurReport) minuteurReport = setTimeout(traiterReport, 30);
}
function recevoir(data) {
  if (typeof data !== 'string') { diag.invalides++; noterDiag(); return false; }
  diag.dernier = Date.now();
  let evts;
  try { evts = extraire(JSON.parse(data)); } catch { diag.invalides++; noterDiag(); return false; }
  if (!evts.length) { noterDiag(); return false; }
  reportEuler.push(...evts);
  diag.reportPerdus += plafonnerReport(reportEuler, MAX_REPORT_EULER, evenementImportant);
  traiterReport(); // première tranche synchrone : comportement normal inchangé
  return true;
}
let ws = null, essais = 0, minuterie = 0, voulu = false;
function etat(t, c) { texteConnexion = t; $('etat').textContent = t; $('etatP').className = 'calque ' + (c || ''); majEnteteConnexion(); }
function connecter() {
  clearTimeout(minuterie);
  const pseudo = lire('tlm_pseudo', ''), cle = lire('tlm_cle', '');
  if (!pseudo || !cle) return etat('Saisis le pseudo et la clé.', '');
  fermer(); voulu = true; etat('Connexion…', 'att');
  const s = ws = new WebSocket('wss://ws.eulerstream.com?uniqueId=' + encodeURIComponent(pseudo) + '&apiKey=' + encodeURIComponent(cle));
  s.onopen = () => { if (s === ws) { essais = 0; diag.dernier = Date.now(); etat('Connecté.', 'ok'); } };
  s.onmessage = e => { if (recevoir(e.data)) essais = 0; }; // reset seulement sur message valide
  s.onerror = () => { if (s === ws) { etat('Erreur de connexion…', 'att'); try { s.close(); } catch {} } };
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
function fermer() { if (ws) { const s = ws; ws = null; try { s.close(); } catch {} } }
function reconnecterZombie() {
  if (!doitReconnecterZombie({ voulu, connecte: !!ws, lance, dernier: diag.dernier, maintenant: Date.now() })) return false;
  etat('Silence prolongé : reconnexion…', 'att');
  fermer(); connecter();
  return true;
}
const reconnecter = () => { if (!reconnecterZombie() && voulu && !ws) { essais = 0; connecter(); } };
addEventListener('online', reconnecter);
setInterval(() => { reconnecterZombie(); majAgeEuler(); }, 15000);
let verrou = null;
async function veille() { try { if (navigator.wakeLock) verrou = await navigator.wakeLock.request('screen'); } catch {} }
let cacheDepuis = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    cacheDepuis = Date.now();
    viderEcrituresDifferees();
    for (const v of enPreuve.values()) {
      clearTimeout(v.expire);
      v._restePreuve = Math.max(1000, (v.expireA || Date.now() + DELAI_PREUVE) - Date.now());
    }
    return;
  }
  const duree = cacheDepuis ? Date.now() - cacheDepuis : 0; cacheDepuis = 0;
  veille(); reconnecter();
  if (!lance) return;
  ctx(); memes.debloquer(); // retour de TikTok/appel : iOS a pu suspendre l'audio
  if (duree > 5000 && !pause) { // échéances décalées : pas d'expiration en masse au retour
    for (const v of file) v.arrivee = (v.arrivee || Date.now()) + duree;
    for (const c of fileCadeaux) c.t += duree;
    for (const [k, t] of vip) vip.set(k, t + duree);
    if (echeances.like) echeances.like += duree;
    if (echeances.abo) echeances.abo += duree;
  }
  if (!pause) for (const v of enPreuve.values()) if (!v.cadeauEnAttente) armerExpirationPreuve(v, v._restePreuve || DELAI_PREUVE);
  arbitre.reprise(); ranger(); majAbonnes(); majLikes(); majPiste(); compteurs(); // v32 : compteurs synchronisés dès l'ouverture majPiste(); majFileInfo(); compteurs(); feteLikesSiDue();
});

/* ---------- Mode test ---------- */
const NOMS = ['lea.mrl', 'kevin_93', 'sofiane', 'mimi_la_star', 'tonton.gerard', 'jade', 'noah.off', 'ines_dnc', 'bigboss', 'chloe', 'yanis', 'mamie_disco', 'enzo', 'sarah.k', 'dj_pantoufle', 'lucas', 'amina', 'theo_le_vrai'];
const PHRASES = ['Je suis venu danser', 'Je viens mettre le bordel', 'Je connais le DJ', "J'ai oublié mon pantalon", 'Je suis le propriétaire', "Bonsoir monsieur, je peux entrer s'il vous plaît ?", "C'est mon anniversaire !", 'Votre costume est magnifique', "J'ai trop bu", 'Je viens avec mon poney', "J'ai 14 ans", 'Promis je ne ferai pas de bagarre', "J'ai pas d'argent", 'Je viens en claquettes chaussettes', 'La banane du mardi chante en violet', 'Mon copain m’a quitté, j’ai besoin de me changer les idées'];
let nTest = 0, auto = 0;
const testeur = () => hasard(NOMS) + '_' + (++nTest);
const faux = (niveau, nom) => ({ nom, cle: nom.toLowerCase(), gid: 't' + niveau, cadeau: ['Rose', 'Couronne', 'Lion'][niveau - 1], pieces: [1, 30, 500][niveau - 1], repet: 1, fin: true, type: 2, groupe: null });

/* ---------- Commandes ---------- */
function majEtatIA() { $('etatIA').textContent = cleIA() ? (etatIA.dernier || 'Clé enregistrée') : 'Mode simplifié (sans clé)'; }
function majEtatDemarrage() {
  const soucis = [];
  if (erreurScene) soucis.push('⚠️ Mode dégradé sans image (' + (contenuHaineux(erreurScene) ? 'erreur masquée' : erreurScene) + ') : le jeu continue, Marco juge et parle. Recharge la page pour retenter.');
  if (!etatCerveau.sens && etatCerveau.raison) soucis.push('⚠️ Mode dégradé : ' + etatCerveau.raison + ' — le sens des phrases est désactivé, Marco juge avec les tournures connues et l’IA si une clé est saisie.');
  const texte = soucis.join(' ');
  if ($('avertissement')) $('avertissement').textContent = ''; // v32 : rien à l'accueil, détail dans Réglages seulement
  if ($('etatDemarrage')) $('etatDemarrage').textContent = (texte ? texte + ' ' : 'Démarrage normal : image illustrée et sens des phrases actifs. ') + '(version ' + VERSION_JEU + ')';
}
// enlève la barre du navigateur et la barre d'état (causes habituelles d'une bande sombre)
function pleinEcran() {
  try { screen.orientation?.lock?.('portrait')?.catch(() => {}); } catch {}
  if (document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches) return;
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch {}
}
// iOS : pas de zoom pincé accidentel pendant le live (Safari ignore user-scalable)
addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
addEventListener('dblclick', e => e.preventDefault(), { passive: false });
function exigerLancement() {
  if (lance) return true;
  $('etatDemarrage').textContent = '⚠️ Ouvre d’abord la boîte (bouton « Ouvrir la boîte »), puis utilise le mode test.';
  $('panneau').classList.add('ouvert');
  return false;
}
const actions = {
  pause() {
    pause = !pause;
    $('bPause').textContent = pause ? '⏵ Reprendre' : '⏸ Pause';
    if (pause) {
      // Gel : phrase et mème coupés, expirations file/preuves suspendues,
      // cadeaux comptés mais annonces/effets différés, dire() bloqué.
      pauseDebut = Date.now();
      arbitre.vider(); memes.arreter(); arreterDanseInvite();
      clearTimeout(minuteurReaction); $('reactionMeme').classList.remove('visible');
      clearTimeout(minuteurBulle); bulleEnAttente = null;
      for (const v of enPreuve.values()) {
        clearTimeout(v.expire);
        v._restePreuve = Math.max(1000, (v.expireA || Date.now() + DELAI_PREUVE) - Date.now());
      }
      if (cadeauOccupe) { clearTimeout(minuteurAnnonce); minuteurAnnonce = 0; }
    } else {
      const duree = Math.max(0, Date.now() - pauseDebut); pauseDebut = 0;
      for (const v of file) v.arrivee = (v.arrivee || Date.now()) + duree;
      for (const c of fileCadeaux) c.t += duree;
      for (const [k, t] of vip) vip.set(k, t + duree);
      if (echeances.like) echeances.like += duree;
      if (echeances.abo) echeances.abo += duree;
      for (const v of enPreuve.values()) if (!v.cadeauEnAttente) armerExpirationPreuve(v, v._restePreuve || DELAI_PREUVE);
      if (cadeauOccupe) {
        const reste = Math.max(300, annonceFinA - Date.now());
        minuteurAnnonce = setTimeout(() => { minuteurAnnonce = 0; $('cadeau').style.display = 'none'; cadeauOccupe = false; annoncer(); }, reste);
      }
      clearTimeout(minuteurBulle);
      minuteurBulle = setTimeout(() => $('bulle').replaceChildren(), 2000);
      feteLikesSiDue(); annoncer(); ranger();
    }
  },
  passer() { abandonner(false); },
  plein() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); },
  vider() { abandonner(true); },
  spectateur() { $('panneau').classList.remove('ouvert'); $('roue').style.display = 'none'; $('cadre').classList.add('spectateur'); pleinEcran(); },
  fermer() { $('panneau').classList.remove('ouvert'); },
  envoyer() { if (!exigerLancement()) return; const t = $('saisie').value.trim(); if (t) { ajouterMessage(enPreuve.size && !(cfg.memes && memeSeul(t)) ? enPreuve.values().next().value.nom : testeur(), t); $('saisie').value = ''; $('panneau').classList.remove('ouvert'); } },
  foule() { if (!exigerLancement()) return; for (let i = 0; i < 8; i++) ajouterMessage(testeur(), hasard(PHRASES)); $('panneau').classList.remove('ouvert'); },
  filePleine() { if (!exigerLancement()) return; for (let i = 0; i < 14; i++) ajouterMessage(testeur(), hasard(PHRASES)); $('panneau').classList.remove('ouvert'); },
  prioriteRose() { if (!exigerLancement()) return;
    if (file.length < 3) for (let i = 0; i < 5; i++) ajouterMessage(testeur(), hasard(PHRASES));
    // dernier visiteur non-sécurité : une rose ne force jamais un cas sécurité
    const cible = [...file].reverse().find(v => !visiteurSecurite(v) && !estSecuriteRecente(v.k)) || file[file.length - 1];
    if (cible) cadeau(faux(1, cible.nom)); // 🌹 le dernier passe devant, visible dans la file
    $('panneau').classList.remove('ouvert'); },
  feteLikes() { if (exigerLancement()) { aimer(PALIER - (likes % PALIER) || PALIER); $('panneau').classList.remove('ouvert'); } },
  pistePleine() { if (!exigerLancement()) return;
    if (club.etat().dansClub >= CAPACITE_CLUB) // v32 : déjà pleine = rotation d'un nouveau danseur
      enregistrerEntreeClub({ nom: 'nouveau_danseur', k: 'nouveau_danseur_' + Date.now(), message: 'Je viens danser toute la nuit avec la famille du Paradis Club' });
    const longs = ['reine_du_dancefloor_paris', 'tonton_gerard_officiel_93', 'mamie_disco_la_legende']; // v32 : pseudos longs réels dans le test
    for (let i = club.etat().dansClub; i < CAPACITE_CLUB; i++) {
      const nomLong = longs[i];
      enregistrerEntreeClub({ nom: nomLong || testeur(), k: (nomLong || 'piste' + i) + '_' + Date.now(), message: 'Je viens danser toute la nuit avec la famille du Paradis Club', vip: i % 5 === 0 });
    }
    $('panneau').classList.remove('ouvert'); },
  murLegendes() { if (!exigerLancement()) return;
    [['reine_du_dancefloor', 'Je danse mieux que le DJ et je connais toutes les paroles par cœur'],
     ['tonton_gerard', 'Je viens fêter mes 60 ans sur la piste avec toute la famille'],
     ['jade', 'Mon sourire illumine le club, promis je mets l’ambiance toute la nuit']]
      .forEach(([nom, message], i) => enregistrerEntreeClub({ nom, k: nom + '_' + Date.now(), message, vip: i === 0 }, 30 - i * 10));
    classementMode = 2; classementDons = false; signatureCompteurs = ''; compteurs();
    clearTimeout(minuteurMurPorte);
    minuteurMurPorte = setTimeout(() => { classementMode = 0; signatureCompteurs = ''; compteurs(); }, 15000);
    $('panneau').classList.remove('ouvert'); },
  missionFete() { if (!exigerLancement()) return;
    const e = club.etat();
    for (let i = e.mission; i < e.objectif; i++)
      enregistrerEntreeClub({ nom: testeur(), k: 'mission' + i + '_' + Date.now(), message: 'Mission fête, je viens danser avec tout le monde ce soir' });
    $('panneau').classList.remove('ouvert'); },
  jackpotTest() { if (!exigerLancement()) return; cadeau(faux(3, testeur())); $('panneau').classList.remove('ouvert'); },
  interieurTest() { if (!exigerLancement()) return; $('panneau').classList.remove('ouvert'); montrerInterieur(0); },
  evenementDJ() { if (!exigerLancement()) return;
    if (!club.etat().dansClub) enregistrerEntreeClub({ nom: testeur(), k: 'dj' + Date.now(), message: 'Je viens danser sur le son du DJ toute la nuit' });
    demarrerEvenementDJ(); $('panneau').classList.remove('ouvert'); },
  auto() {
    if (auto) { clearInterval(auto); auto = 0; }
    else {
      if (!exigerLancement()) return;
      if (pause) { $('etatDemarrage').textContent = '⚠️ En pause : reprends le jeu avant de lancer les spectateurs en continu.'; return; }
      auto = setInterval(() => { if (!lance || pause) return; const q = [...enPreuve.values()][0]; if (q && Math.random() < .5) ajouterMessage(q.nom, hasard(['Je te jure, regarde mon badge', 'Il adore la house et les frites', 'Euh… non en fait'])); else if (file.length < 5) ajouterMessage(testeur(), hasard(PHRASES)); }, 3000);
    }
    $('bAuto').textContent = auto ? 'Arrêter le continu' : 'Spectateurs en continu';
  },
  don1() { if (exigerLancement()) cadeau(faux(1, file[1]?.nom || testeur())); }, don2() { if (exigerLancement()) cadeau(faux(2, testeur())); }, don3() { if (exigerLancement()) cadeau(faux(3, testeur())); },
  connecter() {
    const p = $('pseudo').value.trim().replace(/^@/, ''), c = $('cle').value.trim();
    if (p) ecrire('tlm_pseudo', p);
    else try { localStorage.removeItem('tlm_pseudo'); } catch {} // champ vidé = pseudo effacé
    if (c) ecrire('tlm_cle', c); $('cle').value = '';
    $('cle').placeholder = lire('tlm_cle', '') ? '•••••• enregistrée' : '';
    connecter();
  },
  deconnecter() { voulu = false; clearTimeout(minuterie); fermer(); etat('Déconnecté', ''); },
  oublier() {
    actions.deconnecter();
    try { ['tlm_cle', 'videur_cle_ia', 'tlm_pseudo'].forEach(k => localStorage.removeItem(k)); } catch {}
    $('pseudo').value = ''; $('cle').value = ''; $('cleIA').value = '';
    $('cle').placeholder = ''; $('cleIA').placeholder = ''; majEtatIA();
    etat('Clés et pseudo effacés.', '');
  },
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
    $('etatIA').textContent = r ? `✅ L’IA répond : « ${contenuHaineux(r.replique) ? REPLIQUE_HAINE : r.replique} »` : '❌ ' + etatIA.dernier + '. Le mode simplifié prend le relais.';
  },
  oublierIA() { try { localStorage.removeItem('videur_cle_ia'); } catch {} $('cleIA').placeholder = ''; majEtatIA(); },
  likes() { if (exigerLancement()) aimer(300); },
  fauxAbo() { if (!exigerLancement()) return; abonner('TEST_' + hasard(NOMS), false, true); $('panneau').classList.remove('ouvert'); },
  rapportAbos() {
    if (!bilanAbos.bruts.length) return void ($('etatAbos').textContent = 'Aucun message social reçu depuis l’ouverture de la page.');
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(bilanAbos.bruts, null, 1)], { type: 'application/json' })); a.download = 'rapport-abonnes.json'; a.click();
  },
  stopMeme() { memes.arreter(); },
  gags() { if (!exigerLancement()) return; ['Je viens chanter', 'J’ai oublié mon pantalon', 'Je viens avec mon poney', 'Je te donne un billet', 'Votre costume est magnifique', 'Je suis le président', 'C’est mon anniversaire', 'J’ai un couteau'].forEach(t => ajouterMessage(testeur(), t)); $('panneau').classList.remove('ouvert'); },
  raz() {
    // Compteurs, likes, abonnés, passages et repos repartent à zéro ;
    // clés, réglages, file, preuves et visiteur courant sont conservés.
    likes = 0; paliersFetes = 0; majLikes(); entreesGratuites.raz(); signatureFileInfo = ''; majFileInfo();
    aboEssai = null; clearTimeout(minuteurAboEssai); signatureAbonnes = '';
    passages.clear(); vus.clear(); memes.raz(); secours.raz();
    abonnes = []; bilanAbos.recus = 0; bilanAbos.sociaux = 0; majAbonnes();
    stats = { benne: 0, oui: 0, non: 0, messages: 0, cadeaux: 0, pieces: 0, ignores: 0, expires: 0, annoncesPerdues: 0,
      habitues: Object.create(null), donateurs: Object.create(null), habituesNoms: Object.create(null), donateursNoms: Object.create(null) };
    classementDons = false; classementMode = 0; signatureCompteurs = '';
    club.raz(); signaturePiste = ''; clearTimeout(minuteurReouverture); clearTimeout(minuteurJackpot);
    $('jackpot')?.classList.remove('visible'); cacherInterieur(); dernierEntreK = ''; majPiste();
    ecrire('videur_abonnes', []); ecrire('videur_stats', stats);
    ecrituresDifferees.delete('videur_abonnes'); ecrituresDifferees.delete('videur_stats');
    compteurs();
  },
};
$('panneau').addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) actions[a](); });
$('saisie').addEventListener('keydown', e => { if (e.key === 'Enter') actions.envoyer(); });
$('boutonClub').onclick = () => montrerInterieur(9000); // v33 : le temps de voir la rotation des rangs
$('boutonPorte').onclick = () => cacherInterieur();
$('roue').onclick = () => { compteurs(); majDiagnostic(); $('panneau').classList.toggle('ouvert'); };
let appui = 0;
$('titre').addEventListener('pointerdown', () => appui = setTimeout(() => { $('cadre').classList.remove('spectateur'); $('roue').style.display = ''; $('panneau').classList.add('ouvert'); }, 900));
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('titre').addEventListener(ev, () => clearTimeout(appui));
$('titre').addEventListener('contextmenu', e => e.preventDefault());
$('sortieSpectateur').onclick = () => { $('cadre').classList.remove('spectateur'); $('roue').style.display = ''; compteurs(); majDiagnostic(); $('panneau').classList.add('ouvert'); };
for (const [id, k] of [['cVoix', 'voix'], ['cSons', 'sons'], ['cMusique', 'musique'], ['cLire', 'lire'], ['cZoom', 'zoom'], ['cMenu', 'menu'], ['cRegles', 'regles']]) {
  $(id).checked = cfg[k];
  $(id).onchange = () => { cfg[k] = $(id).checked; ecrire('videur_cfg', cfg); if (k === 'musique') musique(); if (k === 'menu') majMenu(); if (k === 'voix' && !cfg.voix) arbitre.vider(); };
}
const majMenu = () => majBande();
majMenu();
{ const neige = $('neigeNoel'); if (neige) for (let i = 0; i < 26; i++) { const f = el('i', '', '❄'); f.style.left = (Math.random() * 100) + '%'; f.style.fontSize = (10 + Math.random() * 14) + 'px'; f.style.animationDuration = (7 + Math.random() * 7) + 's'; f.style.animationDelay = (-Math.random() * 10) + 's'; neige.append(f); } }
if ($('volumeMusique')) { $('volumeMusique').oninput = () => { cfg.musiqueVolume = Number($('volumeMusique').value) / 100; if ($('valVolumeMusique')) $('valVolumeMusique').textContent = $('volumeMusique').value + ' %'; if (gainNoel && battement) gainNoel.gain.setTargetAtTime(cfg.musiqueVolume, ctx().currentTime, .1); }; $('volumeMusique').onchange = () => ecrire('videur_cfg', cfg); }
if ($('bMusiqueNoel')) $('bMusiqueNoel').onclick = () => { cfg.musique = !cfg.musique; ecrire('videur_cfg', cfg); ctx(); musique(); };
majEtatMusique();

/* ---------- Réglages de la voix de Marco ---------- */
$('choixVoix').onchange = () => { cfg.voixChoisie = $('choixVoix').value; ecrire('videur_cfg', cfg); choisirVoix(); };
$('hauteurVoix').oninput = () => { cfg.voixHauteur = bornerVoix($('hauteurVoix').value, .3, 1.2, .6); majReglagesVoix(); };
$('hauteurVoix').onchange = () => ecrire('videur_cfg', cfg);
$('vitesseVoix').oninput = () => { cfg.voixVitesse = bornerVoix($('vitesseVoix').value, .8, 1.4, 1.08); majReglagesVoix(); };
$('vitesseVoix').onchange = () => ecrire('videur_cfg', cfg);
$('testVoix').onclick = () => {
  if (!window.speechSynthesis) return majListeVoix();
  if (pause) { $('etatVoix').textContent = 'En pause : reprends le jeu, puis reteste la voix.'; return; }
  if (memes.enCours) { $('etatVoix').textContent = 'Un mème est en cours : attends sa fin, puis reteste la voix.'; return; }
  if (arbitre.occupe || courant) { $('etatVoix').textContent = 'Marco est en plein verdict : attends la fin de sa phrase, puis reteste la voix.'; return; }
  dire('Bienvenue au Paradis Club. Moi c’est Marco. Ici, c’est moi qui décide qui rentre.', 1, false, false, PRIO.rappel);
};
choisirVoix();
$('pseudo').value = lire('tlm_pseudo', '');
if (lire('tlm_cle', '')) $('cle').placeholder = '•••••• enregistrée';
if (cleIA()) $('cleIA').placeholder = '•••••• enregistrée';
majEtatIA(); majEtatDemarrage(); compteurs();

/* ---------- Réglages des mèmes ---------- */
for (const m of MEMES) {
  const b = el('button', 'cmd', '▶ ' + m.nom); b.dataset.meme = m.id;
  b.onclick = () => {
    if (!exigerLancement()) return;
    if (!cfg.memes) { $('fichiersMemes').textContent = 'Mèmes désactivés : coche « Mèmes activés » pour les tester.'; return; }
    if (!cfg.sons) { $('fichiersMemes').textContent = 'Bruitages coupés : réactive « Bruitages » pour entendre le mème.'; return; }
    // Le bouton test montre aussi l'animation, comme en vrai live :
    // avant, seul le son partait, sans rien à l'écran.
    if (memes.tester(m.id)) { $('panneau').classList.remove('ouvert'); reactionMeme(m, 'mode test'); }
    else majFichiers();
  };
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
  $('cadre').classList.toggle('regles-ouvertes', ouvrir);
  if (ouvrir) fermetureRegles = setTimeout(() => regles(false), duree);
}
$('comment').onclick = () => regles(!$('regles').classList.contains('ouvert'));
$('fermerRegles').onclick = e => { e.stopPropagation(); regles(false); };
{ // un tap ferme, un glisser fait défiler : on compare départ et arrivée
  let departRegles = null;
  $('regles').addEventListener('pointerdown', e => { departRegles = [e.clientX, e.clientY]; });
  $('regles').addEventListener('pointerup', e => {
    if (!departRegles) return;
    const [x, y] = departRegles; departRegles = null;
    if (Math.hypot(e.clientX - x, e.clientY - y) < 8) regles(false);
  });
}
setInterval(() => { if (cfg.regles && lance && !pause && !courant && !enPreuve.size) regles(true, 15000); }, 180000);

addEventListener('pointerdown', () => { if (lance) { ctx(); memes.debloquer(); } }); // geste = déblocage audio iOS
$('lancer').onclick = () => {
  pleinEcran(); lance = true; majLikes(); majPiste(); feteLikesSiDue(); programmerRappels(); $('accueil').remove(); ctx(); memes.debloquer(); veille(); musique();
  bulle('Bonsoir ! Qui veut entrer ?', null, 5000); dire('Bonsoir ! Qui veut entrer ?'); try { scene.emote('salut', 'content', 2.5); } catch {}
  if (lire('tlm_pseudo', '') && lire('tlm_cle', '')) connecter();
};
if (window.visualViewport) {
  const ajusterPanneau = () => { $('panneau').style.maxHeight = Math.round(Math.min(visualViewport.height * .92, $('cadre').clientHeight * .96)) + 'px'; };
  visualViewport.addEventListener('resize', ajusterPanneau); ajusterPanneau();
}
$('panneau').addEventListener('focusin', e => {
  if (e.target.matches('input,select')) setTimeout(() => e.target.scrollIntoView({ block: 'center' }), 250);
});
chargerCerveau({ url: 'mots.json?v=35' }).then(() => { // v32 : mots.json inclus au zip, cache busté
  $('lancer').disabled = false; $('lancer').textContent = 'Ouvrir la boîte'; majEtatDemarrage();
}).catch(() => { // ceinture et bretelles : chargerCerveau ne rejette plus
  $('lancer').disabled = false; $('lancer').textContent = 'Ouvrir la boîte'; majEtatDemarrage();
});
// Diagnostic console en lecture seule (M4) : aucune fonction mutable exposée.
window.videur = {
  version: VERSION_JEU, musiqueNoel: () => ({ active: !!battement, cfg: cfg.musique, notes: notesNoelJouees, gain: gainNoel ? gainNoel.gain.value : null }),
  etat: () => ({ file: file.length, fileNoms: file.map(v => v.nom), preuves: enPreuve.size, occupe: !!courant,
    courant: courant ? courant.nom : null, likes, entreesGratuites: entreesGratuites.etat(), lance, pause, secours: secours.etat(),
    club: club.etat() }),
  diag: () => ({ chat: diag.chat, cadeaux: diag.cadeaux, likes: diag.likes, abonnes: diag.abonnes,
    sociaux: diag.sociaux, inconnus: diag.inconnus, perimes: diag.perimes, doublons: diag.doublons,
    dernier: diag.dernier, typesInconnus: diag.typesInconnus.map(x => ({ type: contenuHaineux(x.type) ? 'type masqué' : x.type, n: x.n })) }),
  scene: { get fps() { return scene.fps; }, get ratio() { return scene.ratio; }, infos: () => scene.infos(), etiquettes: () => scene.etiquettes ? scene.etiquettes() : [] },
};
