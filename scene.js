// Scène animée « ultime » (version 22) : hybride propre inspiré des lives
// concurrents (guichet du videur à droite avec boutons rouge/vert, visiteur
// qui marche, pleure recalé, entre par la porte accepté, éjecté au ressort
// refusé, caméra plan large / zoom verdict) SANS copier leur identité :
// notre Paradis Club doré/magenta, notre Marco illustré dans son guichet,
// nos visiteurs bloc stylisés. Même API que la scène v21 : moteur, phrases,
// mèmes, voix et sécurité inchangés. Cible iPhone 16 Pro Max, cadre 9:16,
// zones sûres TikTok, long live, descente qualité auto.
export const VERSION_SCENE = 12; // aligné sur l'import scene.js?v=12 de jeu.js

const rnd = (a, b) => a + Math.random() * (b - a);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const lisse = k => k * k * (3 - 2 * k);

/* Qualité d'image adaptative : netteté maximale iPhone (DPR jusqu'à 3,
   budget 4,2 Mpx), descente/remontée selon les fps avec hystérésis. */
export function ratioMaxPour(largeur, hauteur, dpr = 1) {
  const pixels = Math.max(1, (largeur || 0) * (hauteur || 0));
  const plafondPixels = Math.sqrt(4200000 / pixels);
  return Math.round(Math.max(.85, Math.min(dpr || 1, 3, plafondPixels)) * 100) / 100;
}
export function qualiteSuivante(ratio, fps, ratioMax, etat = {}) {
  const rapides = etat.rapides || 0, repos = etat.repos || 0;
  const borneR = v => Math.round(Math.max(.85, Math.min(ratioMax, v)) * 100) / 100;
  if (repos > 0) return { ratio: borneR(ratio), rapides: 0, repos: repos - 1 };
  if (fps < 45 && ratio > .85) return { ratio: borneR(ratio - (fps < 28 ? .4 : .2)), rapides: 0, repos: 1 };
  if (fps >= 56 && ratio < ratioMax) {
    return rapides + 1 >= 2
      ? { ratio: borneR(ratio + .15), rapides: 0, repos: 1 }
      : { ratio: borneR(ratio), rapides: rapides + 1, repos: 0 };
  }
  return { ratio: borneR(ratio), rapides: 0, repos: 0 };
}

const PEAUX = ['#f1c7a3', '#d9a577', '#b57b4f', '#8a5634', '#5f3a24', '#f6d5bc'];
const HAUTS = ['#ff3d8b', '#25c9e8', '#ffd23f', '#7c4dff', '#3ddc84', '#ff7043', '#f4f4f4', '#e53935', '#2962ff'];
const BAS = ['#1d1f2e', '#2b3a67', '#4a4a55', '#6d4c41', '#101014', '#b0bec5'];
const CHEVEUX = ['#17110d', '#4a2c17', '#c98b3a', '#e8d08a', '#8d2f1f', '#2d2d2d', '#ff5fb0', '#35d0c0'];
export function graine(texte) {
  let h = 2166136261; for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
export function apparence(pseudo) {
  const r = graine(String(pseudo || 'spectateur')), pick = t => t[Math.floor(r() * t.length)];
  return { peau: pick(PEAUX), haut: pick(HAUTS), bas: pick(BAS), cheveux: pick(CHEVEUX),
    coiffe: Math.floor(r() * 5), manches: r() < .5, short: r() < .2,
    large: .9 + Math.floor(r() * 3) * .1, taille: .92 + r() * .13,
    accessoire: Math.floor(r() * 4), motif: Math.floor(r() * 4) };
}

/* Danse synchronisée : Marco et l'invité partagent la même phase. */
export function creerGestionDanse({ programmer = setTimeout, annuler = clearTimeout } = {}) {
  let active = null;
  function restaurer() {
    if (!active) return;
    for (const e of active.entrees) {
      if (e.p.cible === 'danse') e.p.cible = e.cible;
      if (e.p.humeur === 'content') e.p.humeur = e.humeur;
      e.p.phase = e.phase;
    }
    active = null;
  }
  function lancer(persos, duree = 5) {
    arreter();
    const entrees = [...new Set((persos || []).filter(Boolean))]
      .map(p => ({ p, cible: p.cible, humeur: p.humeur, phase: p.phase }));
    if (!entrees.length) return 0;
    const phase = entrees[0].phase;
    for (const e of entrees) { e.p.phase = phase; e.p.cible = 'danse'; e.p.humeur = 'content'; }
    const jeton = {};
    active = { jeton, entrees, minuteur: programmer(() => { if (active?.jeton === jeton) restaurer(); }, Math.max(0, duree) * 1000) };
    return entrees.length;
  }
  function arreter() { if (active) annuler(active.minuteur); restaurer(); }
  return { lancer, arreter, get active() { return !!active; } };
}

/* Positions monde (coordonnées jeu.js héritées) : l'axe X est inversé à
   l'écran pour la v22 — Marco et son guichet à droite (x négatif), le
   visiteur au centre, la file qui recule vers la gauche (x positif),
   la porte au centre-fond (z négatif). */
const PLACE = [0.55, 0.9];
const PORTE_X = -0.1;
const FILE = [[1.5, 0.45], [2.05, 0.18], [2.55, -0.05], [3.0, -0.28], [3.4, -0.5]];

export function creerScene(canvas) {
  let ctx = canvas.getContext('2d', { alpha: false }); // échangeable pour le cache statique
  if (!ctx) throw new Error('Canvas 2D indisponible');
  let W = 0, H = 0, ratio = 2, ratioMax = 3, fps = 60, niveauDegrade = 0;
  let batterieFaible = false, contextePerdu = false;
  try { navigator.getBattery?.().then(b => { const maj = () => batterieFaible = !b.charging && b.level < .25; maj(); b.addEventListener?.('levelchange', maj); b.addEventListener?.('chargingchange', maj); }).catch(() => {}); } catch {}

  /* ---------- Images illustrées ---------- */
  const images = {};
  for (const nom of ['fond-club', 'marco-neutre', 'marco-oui', 'marco-non']) {
    const im = new Image(); im.decoding = 'async';
    im.src = new URL('./' + nom + '.webp?v=22', import.meta.url).href;
    images[nom] = im;
  }
  const prete = im => im && im.complete && im.naturalWidth > 0;

  /* ---------- État ---------- */
  let generationScene = 0, fete = 0, secousse = 0, plan = 0, planVise = 0;
  let zoomPref = true, cameraArmee = 0; // horodatage d'armement caméra verdict
  let porteOuverte = { v: 0 }, porteAffichee = 0;
  let bouton = null, boutonT = 0; // 'oui' | 'non' | 'preuve' : bouton guichet allumé
  const acteurs = new Set(), taches = new Set(), particules = [], emojisVolants = [];
  const gestionDanse = creerGestionDanse();
  const videur = { cible: 'crois', humeur: 'neutre', parle: 0, phase: 0, poseAffichee: 'neutre', fondu: 1, posePrecedente: 'neutre' };
  let flash = null, marquage = null, benneEtat = null, disco = 0;

  function anime(duree, f) {
    return new Promise(fin => {
      const tache = { t: 0, d: Math.max(.01, duree), f, fin };
      taches.add(tache);
    });
  }
  const attendre = d => anime(d, () => {});
  function camera(vise) { if (zoomPref) planVise = vise; }

  /* Coordonnées monde -> écran (avant transformation caméra globale). */
  function proj(x, y, z) {
    const echelle = H * borne(0.105 + z * 0.035, 0.055, 0.17);
    return {
      x: W * (0.475 - x * 0.105),
      y: H * (0.745 + z * 0.045) - y * echelle,
      echelle,
    };
  }

  function arrivant(nom, depuis = [3.3, 0.1]) {
    const p = {
      nom: String(nom || 'spectateur'), cible: 'repos', humeur: 'neutre', phase: Math.random() * 6,
      jeton: 0, app: apparence(nom), alpha: 1, rot: 0, saut: 0, sens: 1, pleure: false, ecrasement: 1, ressort: 0,
      racine: { position: { x: depuis[0], y: 0, z: depuis[1] }, rotation: { y: 0, z: 0 }, scale: { setScalar(s) { p.echellePerso = s; } } },
      echellePerso: 1,
    };
    acteurs.add(p); return p;
  }
  function retirer(p) { if (p) acteurs.delete(p); }
  async function aller(p, x, z, vitesse = 1.6, pose = 'marche') {
    if (!p) return;
    const jeton = ++p.jeton, x0 = p.racine.position.x, z0 = p.racine.position.z;
    const dist = Math.hypot(x - x0, z - z0);
    p.sens = (x - x0) > 0 ? -1 : 1; // x monde croissant = vers la gauche écran
    p.cible = pose;
    await anime(Math.max(.15, dist / Math.max(.2, vitesse)), k => {
      if (p.jeton !== jeton) return;
      p.racine.position.x = x0 + (x - x0) * k;
      p.racine.position.z = z0 + (z - z0) * k;
      p.racine.position.y = Math.abs(Math.sin(k * Math.PI * Math.max(2, dist * 3))) * .05;
    });
    if (p.jeton === jeton) { p.racine.position.y = 0; if (p.cible === pose) p.cible = 'repos'; }
  }

  function pluie(n, x = .4, y = 2.8, z = 0) {
    const couleurs = ['#ff2d95', '#ffd23f', '#25c9e8', '#3ddc84', '#ffffff', '#ff7043'];
    const max = [340, 220, 130, 60][niveauDegrade];
    for (let i = 0; i < n && particules.length < max; i++) {
      particules.push({ x: x + rnd(-1.1, 1.1), y: y + rnd(0, .8), z, vx: rnd(-.25, .25), vy: rnd(-1.5, -.8),
        rot: rnd(0, 6.28), vr: rnd(-6, 6), vie: rnd(1.6, 2.8), couleur: couleurs[i % couleurs.length], taille: rnd(.025, .05) });
    }
  }
  function etoiles(n, x, y, z) {
    const max = [340, 220, 130, 60][niveauDegrade];
    for (let i = 0; i < n && particules.length < max; i++) {
      const a = rnd(0, 6.28), v = rnd(.5, 1.6);
      particules.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v + .6, rot: a, vr: rnd(-8, 8),
        vie: rnd(.5, 1), couleur: ['#ffd23f', '#ffffff', '#ff8fc7'][i % 3], taille: .045, gravite: 2.2, etoile: true });
    }
  }
  function envol(emoji, n, x, y, z, etale = .5, duree = 1.5, taille = .32) {
    for (let i = 0; i < n; i++) emojisVolants.push({ emoji, x: x + rnd(-etale, etale), y, z, t: -i / n * .35, d: duree, taille, dx: rnd(-.3, .3) });
  }
  function reaction(emoji, d = 1.6) { emojisVolants.push({ emoji, x: -1.35, y: 2.7, z: 1.1, t: 0, d, taille: .5, dx: 0, fixe: true }); }
  function feu(x, y) {
    const couleurs = ['#ffd23f', '#ff2d95', '#25c9e8', '#ffffff'];
    for (let i = 0; i < 42; i++) { const a = rnd(0, 6.28), v = rnd(.7, 2.2);
      particules.push({ x, y, z: .6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: 0, vie: rnd(.7, 1.3), couleur: couleurs[i % 4], taille: .03, gravite: 1.6 }); }
    flash = { x, y, t: 0 };
  }
  function allumerBouton(genre) { bouton = genre; boutonT = 0; }

  /* ---------- API jeu (identique v21, caméra/boutons en plus) ---------- */
  const api = {
    arrivant, retirer, aller, attendre, anime, pluie,
    placer(p, i, vitesse) { const [x, z] = FILE[Math.min(i, FILE.length - 1)]; return aller(p, x, z, vitesse, 'marche'); },
    async presenter(p, vitesse = 1) {
      videur.cible = 'crois'; videur.humeur = 'neutre'; bouton = null;
      if (vitesse <= 1.3) { cameraArmee = performance.now(); camera(.38); } // plan moyen : marche vers le guichet
      await aller(p, ...PLACE, 1.5 * vitesse, 'marche');
    },
    reflechir(p) { videur.cible = 'reflechit'; videur.humeur = 'doute'; if (p) p.cible = 'repos'; if (performance.now() - cameraArmee < 25000) camera(.62); },
    parler(duree) { videur.parle = duree; },
    async accepter(p, style, vip) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cible = 'pouce'; videur.humeur = 'content'; allumerBouton('oui');
      if (p) { p.humeur = 'content'; p.pleure = false; }
      camera(.82); // zoom verdict tenu pendant l'entrée par la porte
      await attendre(.45); if (perdu() || !p) return;
      videur.cible = 'ouvre'; porteOuverte.v = 1; pluie(vip ? 140 : 40, .55, 2.6, .2);
      envol('✨', 6, .55, 1.9, .7, .6, 1.4, .3);
      const geste = ['danse', 'saut', 'danse', 'moonwalk'][style % 4];
      if (geste !== 'moonwalk') { p.cible = geste; await attendre(.9); if (perdu()) return; }
      await aller(p, .6, -.65, geste === 'moonwalk' ? 1 : 1.7, geste === 'moonwalk' ? 'moonwalk' : 'marche');
      if (perdu()) return;
      p.alpha = .9; p.echellePerso = .68;
      await aller(p, PORTE_X, -2.35, 2, geste === 'moonwalk' ? 'moonwalk' : 'danse');
      if (perdu()) return;
      retirer(p); porteOuverte.v = 0; videur.cible = 'crois'; videur.humeur = 'neutre';
      bouton = null; planVise = 0; // retour plan large
    },
    async refuser(p, style) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cible = 'stop'; videur.humeur = 'fache'; allumerBouton('non'); secousse = .35;
      if (p) p.humeur = 'surpris';
      camera(.82);
      await attendre(.5); if (perdu() || !p) return;
      const x = p.racine.position.x, z = p.racine.position.z;
      p.pleure = true; p.humeur = 'triste';
      switch (style % 4) {
        case 0: { // Éjection ressort spectaculaire : compression, arc, rotation, larmes
          p.cible = 'panique'; secousse = .5; flash = { x, y: 1.2, t: 0 };
          await anime(.38, k => { p.ecrasement = 1 - k * .32; p.ressort = k; });
          if (perdu()) return;
          etoiles(16, x, .5, z);
          await anime(1.15, k => {
            p.ressort = Math.max(0, 1 - k * 2.2); p.ecrasement = 1 + Math.sin(Math.min(1, k * 3) * Math.PI) * .18;
            p.racine.position.x = x + k * 4.4; p.racine.position.y = Math.sin(k * Math.PI) * 2.1;
            p.racine.position.z = z + k * 1.1; p.rot = -k * 10;
          });
          if (perdu()) return; break;
        }
        case 1: { // Ressort raté : rebonds pleurnichards puis chute
          videur.cible = 'rire'; videur.humeur = 'content'; p.cible = 'panique';
          await anime(.85, k => { p.racine.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * .55 * (1 - k); p.ressort = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k); });
          if (perdu()) return;
          await anime(.6, k => { p.racine.position.y = -k * k * 2.6; p.echellePerso = Math.max(.05, 1 - k * .7); p.alpha = 1 - k; });
          if (perdu()) return; break;
        }
        case 2: // Pleurs, tête basse, sortie à pied vers la gauche
          videur.cible = 'non'; p.cible = 'triste';
          await attendre(1.1); if (perdu()) return; videur.cible = 'crois';
          await aller(p, 4.6, z + 1.2, 1.25, 'marche'); break;
        default: { // Supplie en pleurant, puis ressort moyen
          p.cible = 'supplie'; videur.cible = 'non';
          await attendre(1.25); if (perdu()) return;
          await anime(.32, k => { p.ecrasement = 1 - k * .3; p.ressort = k; });
          if (perdu()) return;
          etoiles(12, x, .5, z);
          await anime(1, k => {
            p.ressort = Math.max(0, 1 - k * 2.2); p.ecrasement = 1;
            p.racine.position.x = x + k * 4.1; p.racine.position.y = Math.sin(k * Math.PI) * 1.7;
            p.racine.position.z = z + k * .9; p.rot = -k * 8;
          });
          if (perdu()) return;
        }
      }
      retirer(p); videur.cible = 'crois'; videur.humeur = 'neutre';
      bouton = null; planVise = 0;
    },
    async demanderPreuve(p) {
      videur.cible = 'preuve'; videur.humeur = 'doute'; allumerBouton('preuve');
      if (p) p.humeur = 'surpris';
      camera(.82);
      await attendre(1.6);
      videur.cible = 'crois'; videur.humeur = 'neutre'; bouton = null; planVise = 0;
    },
    emote(pose, humeur, d) { const g = generationScene; videur.cible = pose; videur.humeur = humeur;
      return attendre(d).then(() => { if (g === generationScene && videur.cible === pose) { videur.cible = 'crois'; videur.humeur = 'neutre'; } }); },
    feteGenerale(d = 5) { fete = d; },
    danserAvec(persos = [], duree = 5) {
      const n = gestionDanse.lancer([videur, ...(persos || [])], duree);
      if (n) { envol('🎶', 7, -.2, 2.1, .7, 1.2); pluie(24, .2, 3.1, .5); }
      return n;
    },
    get fps() { return fps; }, get ratio() { return ratio; }, get contextePerdu() { return contextePerdu; }, videur,
    portes(ouvert) { porteOuverte.v = ouvert ? 1 : 0; },
    infos: () => ({ appels: 16 + acteurs.size * 10 + particules.length, triangles: 0, degrade: niveauDegrade }),
  };

  async function gag(p, nom) {
    const g = generationScene, perdu = () => g !== generationScene;
    if (!p) return;
    const reactions = { chante: '🙉', danse: '🎶', pantalon: '🙈', pyjama: '🥱', bagarre: '💪', arme: '🚨',
      insulte: '🤬', ivre: '🥴', argent: '🤑', animal: '🥰', dj: '🤔', titre: '🤩', compliment: '😊',
      mineur: '🍭', triste: '🥹', anniv: '🎂', mystere: '🤨' };
    if (!(nom in reactions)) return;
    if (nom === 'danse' || nom === 'anniv') { videur.cible = 'danse'; p.cible = 'danse'; videur.humeur = 'content'; envol('🎶', 7, -.2, 2.0, .7, 1.2); if (nom === 'anniv') pluie(90, .3, 3.1, .5); }
    else if (nom === 'bagarre' || nom === 'insulte') { videur.cible = 'stop'; videur.humeur = 'fache'; secousse = .5; p.humeur = 'surpris'; allumerBouton('non'); }
    else if (nom === 'compliment' || nom === 'titre' || nom === 'animal' || nom === 'mineur') { videur.cible = 'pouce'; videur.humeur = 'content'; envol('✨', 8, -1.1, 2.45, 1.1); }
    else if (nom === 'triste') { videur.cible = 'crois'; videur.humeur = 'triste'; p.humeur = 'triste'; p.pleure = true; envol('❤️', 6, .2, 1.8, .7); }
    else { videur.cible = 'reflechit'; videur.humeur = 'doute'; }
    reaction(reactions[nom]);
    await attendre(1.6); if (perdu()) return;
    videur.cible = 'crois'; videur.humeur = 'neutre'; p.cible = 'repos'; bouton = null;
  }
  function tic(genre) {
    const d = { montre: ['reflechit', 'doute', '⌚'], muscles: ['pouce', 'content', '💪'], baille: ['crois', 'neutre', '🥱'], danse: ['danse', 'content', '🕺'], lunettes: ['pouce', 'surpris', '😎'] }[genre];
    if (!d) return attendre(.1);
    videur.cible = d[0]; videur.humeur = d[1]; reaction(d[2], 1.8);
    const g = generationScene;
    return attendre(1.9).then(() => { if (g === generationScene && videur.cible === d[0]) { videur.cible = 'crois'; videur.humeur = 'neutre'; } });
  }
  async function benne(p) {
    const gen = generationScene, perdu = () => gen !== generationScene;
    videur.cible = 'stop'; videur.humeur = 'fache'; allumerBouton('non'); secousse = .4;
    if (p) { p.humeur = 'surpris'; p.pleure = true; }
    camera(.82);
    benneEtat = { k: 0, couvercle: 1 };
    await anime(.4, k => benneEtat.k = k); if (perdu() || !p) return;
    videur.cible = 'pouce'; p.cible = 'panique';
    const x = p.racine.position.x, z = p.racine.position.z;
    await anime(.9, k => { p.racine.position.x = x + (1.35 - x) * k; p.racine.position.y = Math.sin(k * Math.PI) * 1.8 + k * .25; p.racine.position.z = z + (1.5 - z) * k; p.rot = -k * Math.PI * 2; });
    if (perdu()) return;
    await anime(.3, k => { p.racine.position.y = .25 - k * .5; p.echellePerso = Math.max(.05, 1 - k); p.alpha = 1 - k; });
    benneEtat.couvercle = 0; secousse = .45; envol('🍌', 3, 1.35, .85, 1.65); envol('💨', 3, 1.35, .75, 1.65);
    videur.cible = 'pouce'; videur.humeur = 'content'; reaction('😂');
    await attendre(.9); if (perdu()) return;
    await anime(.35, k => benneEtat.k = 1 - k); benneEtat = null; bouton = null; planVise = 0;
  }
  Object.assign(api, {
    gag, tic,
    /* zoom(on, pref) : on = gros plan immédiat (réplique du verdict),
       pref = réglage « Gros plans » de Mehdi, respecté par toute la caméra. */
    zoom(on, pref) {
      if (pref !== undefined) zoomPref = !!pref;
      if (on) { cameraArmee = performance.now(); camera(1); }
      else planVise = 0;
    },
    async jeter(p) { await benne(p); retirer(p); videur.cible = 'crois'; videur.humeur = 'neutre'; },
    marquer(p, genre) {
      if (!p) return;
      allumerBouton(genre);
      if (performance.now() - cameraArmee < 25000) camera(.82); // punch caméra au tampon
      marquage = { p, couleur: { oui: '#3ddc84', non: '#ff3355', preuve: '#ffd23f' }[genre] || '#fff', t: 0, d: genre === 'preuve' ? 2 : 1.2 };
      envol({ oui: '✨', non: '💢', preuve: '❓' }[genre] || '✨', 5, p.racine.position.x, 2.15, p.racine.position.z + .25, .45, 1.2, .3);
    },
    effetCadeau(niveau) {
      if (niveau === 1) { envol('🌹', 5, -.6, 1.1, .8, 1, 1.6, .34); envol('💖', 6, -1.2, 2.0, 1.1, .8, 1.6, .28); return; }
      if (niveau === 2) { envol('🪙', 14, -.2, 1, .9, 1.5, 2, .28); [-1.4, .9, .1].forEach((x, i) => attendre(i * .35).then(() => feu(x, 2.7))); return; }
      for (let i = 0; i < 8; i++) attendre(i * .5).then(() => feu(rnd(-1.6, 1.4), rnd(1.9, 3.3)));
      envol('👑', 6, -.2, 1.3, 1.0, 1.5, 2.2, .27); secousse = .6; disco = 5.5;
    },
    annuler() {
      generationScene++;
      gestionDanse.arreter();
      for (const x of [...taches]) { taches.delete(x); x.fin(); }
      for (const p of acteurs) p.jeton = (p.jeton || 0) + 1;
      videur.cible = 'crois'; videur.humeur = 'neutre'; videur.parle = 0;
      porteOuverte.v = 0; fete = 0; secousse = 0; planVise = 0; benneEtat = null; marquage = null; disco = 0; bouton = null;
    },
  });

  /* ---------- Dessin ---------- */
  function arrondi(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function ellipse(x, y, rx, ry, couleur, alpha = 1) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = couleur;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.283); ctx.fill(); ctx.restore();
  }
  function trait(x1, y1, x2, y2, couleur, epaisseur) {
    ctx.save(); ctx.strokeStyle = couleur; ctx.lineWidth = epaisseur; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  function dessinerFondStatique() {
    ctx.fillStyle = '#170a30'; ctx.fillRect(-W * .2, -H * .2, W * 1.4, H * 1.4);
    const im = images['fond-club'];
    if (prete(im)) {
      const zoomF = 1.02, w = W * zoomF, h = H * zoomF;
      ctx.drawImage(im, (W - w) / 2, H * .028, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#24103f'); g.addColorStop(.6, '#170a30'); g.addColorStop(1, '#12072a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }
  function dessinerFondDynamique(t) {
    // Halo de la porte ouverte + rai de lumière sur le tapis.
    porteAffichee += (porteOuverte.v - porteAffichee) * .09;
    if (porteAffichee > .02) {
      const g = ctx.createRadialGradient(W * .517, H * .5, 0, W * .517, H * .5, W * .36);
      g.addColorStop(0, `rgba(255,190,80,${.5 * porteAffichee})`);
      g.addColorStop(.5, `rgba(255,45,149,${.24 * porteAffichee})`);
      g.addColorStop(1, 'rgba(255,45,149,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalAlpha = .35 * porteAffichee; ctx.fillStyle = '#ffbe50';
      ctx.beginPath(); ctx.moveTo(W * .46, H * .632); ctx.lineTo(W * .575, H * .632);
      ctx.lineTo(W * .70, H * .86); ctx.lineTo(W * .30, H * .86); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // Faisceaux néon.
    if (niveauDegrade < 2) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        const x0 = W * (i ? .94 : .06), ang = (i ? -1 : 1) * (.32 + Math.sin(t * (fete > 0 ? 3.5 : .7) + i) * .16);
        ctx.save(); ctx.translate(x0, H * .05); ctx.rotate(ang);
        const g = ctx.createLinearGradient(0, 0, 0, H * .7);
        g.addColorStop(0, i ? 'rgba(255,45,149,.18)' : 'rgba(255,190,60,.16)'); g.addColorStop(1, 'rgba(255,45,149,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-W * .06, H * .7); ctx.lineTo(W * .06, H * .7); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    if (disco > 0) {
      const x = W * .40, y = H * .30 + Math.sin(t * 2) * H * .008, r = W * .04;
      const g = ctx.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.5, '#b9c6ff'); g.addColorStop(1, '#39406a');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(x, H * .2); ctx.lineTo(x, y - r); ctx.stroke();
    }
  }

  /* Porte du club : la vraie porte vitrée du décor illustré, sublimée par
     une surcouche — cadre doré lumineux, reflets, et ouverture réelle à
     l'acceptation (intérieur éclatant + vantaux qui coulissent). */
  function dessinerPorte(t) {
    const x0 = W * .287, x1 = W * .713, y0 = H * .363, y1 = H * .743;
    const ouv = lisse(borne(porteAffichee, 0, 1));
    if (ouv > .01) {
      // Intérieur du club révélé : lumière dorée/magenta, lustres, silhouettes.
      const gi = ctx.createLinearGradient(0, y0, 0, y1);
      gi.addColorStop(0, '#f7c873'); gi.addColorStop(.35, '#e07b39');
      gi.addColorStop(.68, '#ff5fa8'); gi.addColorStop(1, '#7c1d9e');
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      ctx.globalAlpha = ouv; ctx.fillStyle = gi; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      // Faisceaux et boules de fête à l'intérieur.
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const bx = x0 + (x1 - x0) * (.25 + i * .25), ang = Math.sin(t * 2.4 + i * 2.1) * .5;
        ctx.save(); ctx.translate(bx, y0); ctx.rotate(ang);
        const gb = ctx.createLinearGradient(0, 0, 0, y1 - y0);
        gb.addColorStop(0, 'rgba(255,255,255,.55)'); gb.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gb; ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(-(x1 - x0) * .16, y1 - y0); ctx.lineTo((x1 - x0) * .16, y1 - y0);
        ctx.closePath(); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = '#fff6d8';
      for (let i = 0; i < 22; i++) {
        const x = x0 + ((i * 53.7) % 100) / 100 * (x1 - x0);
        const y = y0 + ((i * 37.3) % 70) / 100 * (y1 - y0);
        ctx.globalAlpha = ouv * (.35 + .6 * Math.abs(Math.sin(t * 2.6 + i * 1.9)));
        ctx.beginPath(); ctx.arc(x, y, W * .0042, 0, 6.283); ctx.fill();
      }
      ctx.restore();
      // Vantaux vitrés coulissants (verre teinté + cadre doré + poignées).
      const demi = (x1 - x0) / 2, glisse = ouv * demi * .94;
      for (const c of [-1, 1]) {
        const vx = c < 0 ? x0 - glisse : x0 + demi + glisse;
        ctx.save();
        ctx.beginPath(); ctx.rect(x0 - demi, y0, (x1 - x0) + demi * 2, y1 - y0); ctx.clip();
        const gv = ctx.createLinearGradient(vx, y0, vx + demi, y1);
        gv.addColorStop(0, 'rgba(255,190,90,.20)'); gv.addColorStop(.5, 'rgba(255,95,168,.14)');
        gv.addColorStop(1, 'rgba(40,10,70,.30)');
        ctx.fillStyle = gv; ctx.fillRect(vx, y0, demi, y1 - y0);
        ctx.strokeStyle = 'rgba(255,210,63,.95)'; ctx.lineWidth = Math.max(2, W * .004);
        ctx.strokeRect(vx + 2, y0 + 2, demi - 4, y1 - y0 - 4);
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = Math.max(1.5, W * .003);
        ctx.beginPath(); ctx.moveTo(vx + demi * .25, y1); ctx.lineTo(vx + demi * .6, y0); ctx.stroke();
        const px = c < 0 ? vx + demi - W * .014 : vx + W * .014;
        trait(px, H * .53, px, H * .62, '#ffd23f', Math.max(3, W * .006));
        ctx.restore();
      }
      // Rai de lumière au sol devant la porte ouverte.
      ctx.save(); ctx.globalAlpha = .38 * ouv; ctx.fillStyle = '#ffbe50';
      ctx.beginPath(); ctx.moveTo(x0 + W * .02, y1); ctx.lineTo(x1 - W * .02, y1);
      ctx.lineTo(W * .78, H * .90); ctx.lineTo(W * .22, H * .90); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Cadre néon doré autour de la porte, toujours présent, pulsation douce.
    ctx.save();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(2.5, W * .005);
    ctx.shadowColor = 'rgba(255,180,0,.95)'; ctx.shadowBlur = W * (.010 + .006 * Math.sin(t * 2));
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.shadowBlur = 0;
    // Seuil lumineux au pied de la porte.
    const gs = ctx.createLinearGradient(x0, 0, x1, 0);
    gs.addColorStop(0, 'rgba(255,45,149,0)'); gs.addColorStop(.5, 'rgba(255,210,63,.95)');
    gs.addColorStop(1, 'rgba(255,45,149,0)');
    ctx.fillStyle = gs; ctx.fillRect(x0 - W * .01, y1 - 2, (x1 - x0) + W * .02, Math.max(3, H * .004));
    ctx.restore();
  }

  /* Cordons : déjà présents dans le décor illustré, rien à dessiner. */
  function dessinerCordons() {}

  function poseMarco() {
    const c = videur.cible;
    if (['pouce', 'ouvre', 'salut', 'rire', 'calin', 'danse', 'muscles', 'micro'].includes(c)) return 'oui';
    if (['stop', 'non', 'doigt', 'facepalm', 'yeux', 'talkie'].includes(c)) return 'non';
    return 'neutre';
  }

  /* Guichet de Marco à droite : fond de cabine + enseigne, Marco illustré
     dedans (buste), comptoir devant avec boutons rouge/ambre/vert. */
  const GUICHET = { x0: .60, x1: .99, haut: .34, comptoir: .74, bas: .828, centre: .72 };
  function dessinerGuichetFond(t) {
    // Aucune cabine, aucun contour : juste un halo néon discret derrière
    // Marco et son ombre au sol, il est debout devant la porte.
    ctx.save();
    const halo = ctx.createRadialGradient(W * .72, H * .58, 0, W * .72, H * .58, W * .30);
    halo.addColorStop(0, 'rgba(255,45,149,.20)'); halo.addColorStop(1, 'rgba(255,45,149,0)');
    ctx.fillStyle = halo; ctx.fillRect(W * .42, H * .26, W * .58, H * .60);
    ellipse(W * .72, H * .828, W * .115, H * .013, '#000000', .5);
    ellipse(W * .72, H * .826, W * .075, H * .008, '#000000', .45);
    ctx.restore();
  }
  function dessinerAmpoules(t) {}
  function dessinerMarco(t) {
    const pose = poseMarco();
    if (pose !== videur.poseAffichee) { videur.posePrecedente = videur.poseAffichee; videur.poseAffichee = pose; videur.fondu = 0; }
    videur.fondu = Math.min(1, videur.fondu + .16);
    const danse = videur.cible === 'danse';
    const respiration = Math.sin(t * 1.7) * H * .0022;
    const rebond = danse ? Math.abs(Math.sin((t + videur.phase) * 7.4)) * H * .030 : 0;
    const parle = videur.parle > 0 ? Math.abs(Math.sin(t * 15)) * H * .0035 : 0;
    const hauteur = H * .50;
    const bas = H * .828 - rebond;
    const centreX = W * GUICHET.centre + (danse ? Math.sin((t + videur.phase) * 7.4) * W * .014 : Math.sin(t * .5) * W * .003);
    const inclinaison = danse ? Math.sin((t + videur.phase) * 7.4) * .06 : Math.sin(t * .43) * .009;
    const dessiner = (nom, alpha) => {
      const im = images['marco-' + nom];
      if (!prete(im) || alpha <= 0) return;
      const w = hauteur * im.naturalWidth / im.naturalHeight;
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.translate(centreX, bas + respiration - parle); ctx.rotate(inclinaison);
      if (niveauDegrade === 0) { ctx.shadowColor = 'rgba(255,170,40,.55)'; ctx.shadowBlur = W * .03; }
      ctx.drawImage(im, -w / 2, -hauteur, w, hauteur);
      ctx.restore();
    };
    if (videur.fondu < 1) dessiner(videur.posePrecedente, 1 - videur.fondu);
    dessiner(videur.poseAffichee, videur.fondu);
  }
  function dessinerComptoir(t, dt) {
    // Boutons verdict flottants, compacts, en bas à droite : lisibles,
    // sans cabine ni cadre autour de Marco.
    boutonT += dt;
    const cy = H * .775;
    ctx.save();
    ctx.fillStyle = 'rgba(13,7,36,.72)';
    arrondi(W * .655, cy - H * .034, W * .33, H * .068, H * .034); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,63,.55)'; ctx.lineWidth = Math.max(1.5, W * .003); ctx.stroke();
    const defs = [
      { genre: 'non', x: .715, couleur: '#ff3355', sombre: '#7a0f28', symbole: '✕' },
      { genre: 'preuve', x: .82, couleur: '#ffb300', sombre: '#7a5200', symbole: '?', petit: true },
      { genre: 'oui', x: .925, couleur: '#3ddc84', sombre: '#0f6b3a', symbole: '✓' },
    ];
    for (const b of defs) {
      const actif = bouton === b.genre;
      const r = W * (b.petit ? .024 : .031) * (actif ? 1 + Math.sin(boutonT * 14) * .08 : 1);
      const cx = W * b.x;
      ellipse(cx, cy + r * .22, r * 1.15, r * 1.15, '#0a0618');
      const gb = ctx.createRadialGradient(cx - r * .35, cy - r * .4, r * .15, cx, cy, r);
      gb.addColorStop(0, actif ? '#ffffff' : b.couleur);
      gb.addColorStop(.45, b.couleur); gb.addColorStop(1, b.sombre);
      ctx.save();
      if (actif) { ctx.shadowColor = b.couleur; ctx.shadowBlur = W * .045; }
      ctx.globalAlpha = actif ? 1 : .68;
      ctx.fillStyle = gb; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = Math.max(1.5, W * .003);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${r * 1.05}px system-ui, sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 3;
      ctx.fillText(b.symbole, cx, cy + r * .05); ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  /* Visiteur bloc stylisé propre : proportions jouet, marche bras/jambes,
     pleurs avec larmes, joie, supplique, panique, danse. */
  function dessinerVisiteur(p, t) {
    const pos = p.racine.position, pr = proj(pos.x, pos.y, pos.z);
    const danse = p.cible === 'danse', marche = ['marche', 'panique', 'moonwalk'].includes(p.cible);
    const saut = p.cible === 'saut' ? Math.abs(Math.sin((t + p.phase) * 6)) * .35 : 0;
    const rebond = danse ? Math.abs(Math.sin((t + p.phase) * 7.4)) * .22 : marche ? Math.abs(Math.sin((t + p.phase) * 9)) * .055 : Math.sin(t * 1.8 + p.phase) * .014;
    const h = pr.echelle * 2.02 * p.app.taille * (p.echellePerso || 1);
    const ySol = pr.y - (rebond + saut) * pr.echelle;
    const w = h * .37 * p.app.large;
    const a = p.app, bal = marche || danse ? Math.sin((t + p.phase) * (danse ? 7.4 : 9)) : 0;
    const triste = p.humeur === 'triste' || p.cible === 'triste';
    ctx.save(); ctx.globalAlpha = borne(p.alpha, 0, 1);
    ellipse(pr.x, pr.y + h * .012, w * .55, h * .034, '#000000', .42 * p.alpha);
    // Ressort sous le visiteur pendant la compression / l'éjection.
    if (p.ressort > .02) {
      const rh = h * .16 * p.ressort, rx = pr.x, ry = pr.y;
      ctx.save(); ctx.strokeStyle = '#cfd8ff'; ctx.lineWidth = Math.max(2.5, w * .045); ctx.lineCap = 'round';
      ctx.beginPath();
      const spires = 4;
      for (let i = 0; i <= spires * 2; i++) {
        const k = i / (spires * 2), x = rx + (i % 2 ? 1 : -1) * w * .30 * (1 - k * .25), y = ry - k * rh;
        if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ellipse(rx, ry + h * .008, w * .38, h * .02, '#39406a');
      ctx.restore();
    }
    ctx.translate(pr.x, ySol - (p.ressort > .02 && pos.y === 0 ? h * .10 * p.ressort : 0));
    ctx.rotate((p.rot || 0) + (danse ? Math.sin((t + p.phase) * 7.4) * .09 : marche ? p.sens * .035 : 0));
    ctx.scale(2 - (p.ecrasement || 1), p.ecrasement || 1); // squash & stretch
    const contour = 'rgba(10,6,32,.55)';
    // Jambes bloc + chaussures (balancement de marche opposé aux bras).
    for (const c of [-1, 1]) {
      const swing = (marche || danse) ? bal * c * .5 : 0;
      ctx.save(); ctx.translate(c * w * .17, -h * .40); ctx.rotate(swing * (p.cible === 'moonwalk' ? -1 : 1));
      ctx.fillStyle = a.short ? a.peau : a.bas;
      arrondi(-w * .13, 0, w * .26, h * .34, w * .09); ctx.fill();
      ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.5, w * .03); ctx.stroke();
      if (a.short) { ctx.fillStyle = a.bas; arrondi(-w * .14, -h * .015, w * .28, h * .13, w * .08); ctx.fill(); }
      ctx.fillStyle = '#f4f4f4'; arrondi(-w * .15, h * .315, w * .34, h * .055, w * .1); ctx.fill();
      ctx.fillStyle = '#ff2d95'; ctx.fillRect(-w * .15, h * .352, w * .34, h * .018);
      ctx.restore();
    }
    // Torse bloc dégradé + motif.
    const g = ctx.createLinearGradient(0, -h * .80, 0, -h * .38);
    g.addColorStop(0, a.haut); g.addColorStop(1, a.haut);
    ctx.fillStyle = g; arrondi(-w * .47, -h * .80, w * .94, h * .44, w * .20); ctx.fill();
    ctx.save(); arrondi(-w * .47, -h * .80, w * .94, h * .44, w * .20); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.20)'; ctx.fillRect(w * .18, -h * .80, w * .29, h * .44);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(-w * .47, -h * .80, w * .16, h * .44);
    if (a.motif === 0) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(0, -h * .60, w * .17, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.font = `${w * .30}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', 0, -h * .595); }
    else if (a.motif === 1) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(-w * .47, -h * .64, w * .94, h * .07); ctx.fillRect(-w * .47, -h * .52, w * .94, h * .045); }
    else if (a.motif === 2) { ctx.fillStyle = 'rgba(10,6,32,.35)'; ctx.beginPath(); ctx.moveTo(-w * .47, -h * .44); ctx.lineTo(0, -h * .72); ctx.lineTo(w * .47, -h * .44); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.5, w * .032);
    arrondi(-w * .47, -h * .80, w * .94, h * .44, w * .20); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.30)'; ctx.fillRect(-w * .47, -h * .425, w * .94, h * .035);
    // Bras bloc : danse levés, supplique joints, panique en l'air, marche balancés.
    for (const c of [-1, 1]) {
      let ang;
      if (danse) ang = c * (2.55 + Math.sin((t + p.phase) * 7.4 + c) * .45);
      else if (p.cible === 'supplie') ang = c * -.55;
      else if (p.cible === 'panique') ang = c * (2.4 + Math.sin(t * 16 + c * 2) * .5);
      else if (p.cible === 'saut' || p.humeur === 'content') ang = c * 2.2;
      else if (triste) ang = c * .12;
      else ang = c * .28 + (marche ? bal * c * .55 : Math.sin(t * 1.8 + p.phase + c) * .06);
      ctx.save(); ctx.translate(c * w * .44, -h * .745); ctx.rotate(ang);
      ctx.fillStyle = a.manches ? a.haut : a.peau;
      arrondi(-w * .105, -h * .01, w * .21, h * .30, w * .10); ctx.fill();
      ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.5, w * .03); ctx.stroke();
      ellipse(0, h * .315, w * .105, w * .105, a.peau);
      ctx.restore();
    }
    // Tête bloc arrondie.
    const teteY = -h * 1.045, teteH = h * .265, teteW = w * .86;
    const penche = triste ? h * .018 : 0;
    ctx.save(); ctx.translate(0, penche); ctx.rotate(triste ? .06 : 0);
    ellipse(-teteW * .52, teteY + teteH * .55, w * .07, w * .09, a.peau);
    ellipse(teteW * .52, teteY + teteH * .55, w * .07, w * .09, a.peau);
    ctx.fillStyle = a.peau; arrondi(-teteW / 2, teteY, teteW, teteH, w * .24); ctx.fill();
    ctx.save(); arrondi(-teteW / 2, teteY, teteW, teteH, w * .24); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.10)'; ctx.fillRect(teteW * .22, teteY, teteW * .28, teteH);
    ctx.restore();
    ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.5, w * .03);
    arrondi(-teteW / 2, teteY, teteW, teteH, w * .24); ctx.stroke();
    // Cheveux selon coiffe.
    ctx.fillStyle = a.cheveux;
    if (a.coiffe === 0) { arrondi(-teteW * .54, teteY - h * .012, teteW * 1.08, teteH * .42, w * .22); ctx.fill(); }
    else if (a.coiffe === 1) { arrondi(-teteW * .54, teteY - h * .012, teteW * 1.08, teteH * .40, w * .22); ctx.fill();
      ellipse(0, teteY - h * .035, w * .17, w * .17, a.cheveux); }
    else if (a.coiffe === 2) { arrondi(-teteW * .54, teteY - h * .012, teteW * 1.08, teteH * .42, w * .22); ctx.fill();
      arrondi(-teteW * .60, teteY + teteH * .2, w * .20, h * .30, w * .09); ctx.fill();
      arrondi(teteW * .60 - w * .20, teteY + teteH * .2, w * .20, h * .30, w * .09); ctx.fill(); }
    else if (a.coiffe === 3) { for (let i = -2; i <= 2; i++) { ctx.beginPath();
      ctx.moveTo(i * w * .13 - w * .07, teteY + teteH * .16); ctx.lineTo(i * w * .13, teteY - h * .075 - (2 - Math.abs(i)) * h * .012);
      ctx.lineTo(i * w * .13 + w * .07, teteY + teteH * .16); ctx.closePath(); ctx.fill(); } }
    else { arrondi(-teteW * .54, teteY - h * .008, teteW * 1.08, teteH * .26, w * .20); ctx.fill(); }
    // Visage.
    const yeuxY = teteY + teteH * .52, ecart = teteW * .21;
    const fx = marche ? p.sens * w * .03 : 0;
    ctx.strokeStyle = '#17110d'; ctx.fillStyle = '#17110d'; ctx.lineCap = 'round';
    if (p.humeur === 'content') {
      ctx.lineWidth = Math.max(2, w * .045);
      for (const c of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + c * ecart, yeuxY + w * .02, w * .075, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
    } else {
      ellipse(fx - ecart, yeuxY, w * .045, w * .065, '#17110d');
      ellipse(fx + ecart, yeuxY, w * .045, w * .065, '#17110d');
      ellipse(fx - ecart + w * .015, yeuxY - w * .022, w * .016, w * .016, '#ffffff');
      ellipse(fx + ecart + w * .015, yeuxY - w * .022, w * .016, w * .016, '#ffffff');
    }
    // Sourcils selon humeur.
    ctx.lineWidth = Math.max(1.8, w * .04);
    for (const c of [-1, 1]) {
      const pente = triste ? c * w * .045 : p.humeur === 'surpris' ? -w * .03 : 0;
      ctx.beginPath();
      ctx.moveTo(fx + c * ecart - w * .07, yeuxY - w * .115 + (triste ? -pente : 0));
      ctx.lineTo(fx + c * ecart + w * .07, yeuxY - w * .115 + (triste ? pente : 0));
      ctx.stroke();
    }
    // Bouche.
    ctx.strokeStyle = '#7a3b2e'; ctx.lineWidth = Math.max(1.8, w * .042);
    ctx.beginPath();
    if (triste) ctx.arc(fx, teteY + teteH * .94, w * .13, Math.PI * 1.18, Math.PI * 1.82);
    else if (p.humeur === 'surpris' || p.cible === 'panique') { ctx.arc(fx, teteY + teteH * .80, w * .07, 0, 6.283); }
    else if (p.humeur === 'content') ctx.arc(fx, teteY + teteH * .70, w * .16, Math.PI * .12, Math.PI * .88);
    else ctx.arc(fx, teteY + teteH * .72, w * .13, Math.PI * .18, Math.PI * .82);
    ctx.stroke();
    ellipse(fx - teteW * .34, teteY + teteH * .74, w * .085, w * .05, '#ff8fa8', .55);
    ellipse(fx + teteW * .34, teteY + teteH * .74, w * .085, w * .05, '#ff8fa8', .55);
    // Accessoires.
    if (a.accessoire === 0) { // lunettes de soleil
      ctx.fillStyle = '#101014';
      arrondi(fx - ecart - w * .11, yeuxY - w * .075, w * .22, w * .15, w * .05); ctx.fill();
      arrondi(fx + ecart - w * .11, yeuxY - w * .075, w * .22, w * .15, w * .05); ctx.fill();
      trait(fx - ecart + w * .11, yeuxY - w * .03, fx + ecart - w * .11, yeuxY - w * .03, '#101014', Math.max(2, w * .035));
    } else if (a.accessoire === 1) { // casquette
      ctx.fillStyle = '#ff2d95';
      ctx.beginPath(); ctx.arc(0, teteY + teteH * .30, teteW * .54, Math.PI, 0); ctx.closePath(); ctx.fill();
      arrondi(-teteW * .54, teteY + teteH * .26, teteW * 1.08, h * .028, h * .014); ctx.fill();
    } else if (a.accessoire === 2) { // boucle d'oreille dorée
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(2, w * .035);
      ctx.beginPath(); ctx.arc(teteW * .52, teteY + teteH * .68, w * .055, 0, 6.283); ctx.stroke();
    }
    // Larmes animées quand il pleure.
    if (p.pleure || triste) {
      ctx.save(); ctx.fillStyle = '#6fd3ff';
      for (const c of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const k = ((t * 1.6 + i / 3 + (c > 0 ? .5 : 0)) % 1);
          const lx = fx + c * (ecart + w * .05 + k * w * .10), ly = yeuxY + w * .05 + k * h * .17;
          ctx.globalAlpha = (1 - k) * .95;
          ctx.beginPath(); ctx.ellipse(lx, ly, w * .032, w * .055, c * .35, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = .5;
        ctx.beginPath(); ctx.ellipse(fx + c * ecart, yeuxY + h * .055, w * .028, h * .05, 0, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
    // Étiquette pseudo : seulement le visiteur principal et le suivant.
    if (pos.z < .7) return;
    ctx.save(); ctx.globalAlpha = borne(p.alpha, 0, 1);
    const texte = p.nom.slice(0, 18);
    ctx.font = `800 ${Math.max(9, h * .042)}px system-ui, sans-serif`;
    const tw = ctx.measureText(texte).width + h * .065;
    ctx.fillStyle = 'rgba(10,6,32,.88)'; arrondi(pr.x - tw / 2, ySol - h * 1.14, tw, h * .088, h * .042); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,63,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(texte, pr.x, ySol - h * 1.095);
    ctx.restore();
  }

  function dessinerBenne(t) {
    if (!benneEtat) return;
    const pr = proj(1.35, 0, 1.5), w = W * .19, h = H * .10;
    const y = pr.y + (1 - benneEtat.k) * H * .25;
    ctx.save();
    ellipse(pr.x, y + h * .02, w * .55, h * .10, '#000', .4);
    const g = ctx.createLinearGradient(0, y - h, 0, y);
    g.addColorStop(0, '#35b06e'); g.addColorStop(1, '#175c38');
    ctx.fillStyle = g; arrondi(pr.x - w / 2, y - h, w, h, w * .07); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
    ctx.save(); ctx.translate(pr.x - w / 2, y - h); ctx.rotate(-benneEtat.couvercle * 1.85);
    ctx.fillStyle = '#1d7a4a'; arrondi(0, -h * .13, w, h * .15, w * .05); ctx.fill(); ctx.restore();
    ctx.font = `${h * .52}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('🗑️', pr.x, y - h * .28);
    ctx.restore();
  }

  function dessinerEffets(t, dt) {
    if (marquage) {
      marquage.t += dt;
      const p = marquage.p, pr = proj(p.racine.position.x, 0, p.racine.position.z);
      const k = marquage.t / marquage.d;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = marquage.couleur; ctx.lineWidth = W * .008;
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y, W * (.07 + k * .10), H * (.014 + k * .02), 0, 0, 6.283); ctx.stroke();
      const g = ctx.createLinearGradient(0, H * .30, 0, pr.y);
      g.addColorStop(0, marquage.couleur + '55'); g.addColorStop(1, marquage.couleur + '00');
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(pr.x - W * .025, H * .30); ctx.lineTo(pr.x + W * .025, H * .30);
      ctx.lineTo(pr.x + W * .10, pr.y); ctx.lineTo(pr.x - W * .10, pr.y); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (k >= 1) marquage = null;
    }
    for (let i = particules.length - 1; i >= 0; i--) {
      const c = particules[i]; c.vie -= dt;
      if (c.vie <= 0) { particules.splice(i, 1); continue; }
      c.x += c.vx * dt; c.y += c.vy * dt; c.vy -= (c.gravite || .25) * dt; c.rot += c.vr * dt;
      const pr = proj(c.x, c.y, c.z), s = c.taille * pr.echelle;
      ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, c.vie); ctx.fillStyle = c.couleur;
      if (c.etoile) {
        ctx.beginPath();
        for (let j = 0; j < 8; j++) { const r = j % 2 ? s * .42 : s; const a = j * Math.PI / 4;
          if (j === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
      } else ctx.fillRect(-s / 2, -s / 4, s, s / 2);
      ctx.restore();
    }
    for (let i = emojisVolants.length - 1; i >= 0; i--) {
      const e = emojisVolants[i]; e.t += dt;
      if (e.t < 0) continue;
      const k = e.t / e.d;
      if (k >= 1) { emojisVolants.splice(i, 1); continue; }
      const pr = proj(e.x + e.dx * k, e.y + (e.fixe ? 0 : k * 1.1), e.z);
      ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 4, k * 8 + .2);
      ctx.font = `${e.taille * pr.echelle}px system-ui, "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(e.emoji, pr.x, pr.y); ctx.restore();
    }
    if (flash) {
      flash.t += dt;
      const pr = proj(flash.x, flash.y, .6), r = W * (.12 + flash.t * .5);
      const g = ctx.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, r);
      g.addColorStop(0, `rgba(255,255,255,${Math.max(0, .8 - flash.t * 2.4)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (flash.t > .4) flash = null;
    }
    if (niveauDegrade < 2) {
      ctx.save(); ctx.fillStyle = '#fff';
      for (let i = 0; i < 26; i++) {
        const x = ((i * 137.5) % 100) / 100 * W, y = ((i * 89.3) % 55) / 100 * H;
        ctx.globalAlpha = .18 + .5 * Math.abs(Math.sin(t * 1.6 + i * 1.7));
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.restore();
    }
  }

  /* ---------- Taille, qualité, boucle + caméra cinématique ---------- */
  let dernierW = 0, dernierH = 0, dernierRatio = 0;
  function taille() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    ratioMax = ratioMaxPour(w, h, devicePixelRatio || 1);
    if (ratio > ratioMax) ratio = ratioMax;
    if (w !== dernierW || h !== dernierH || ratio !== dernierRatio) {
      dernierW = w; dernierH = h; dernierRatio = ratio;
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    }
    W = canvas.width; H = canvas.height;
  }
  addEventListener('resize', taille); taille();

  /* Cache statique (fond, tapis, cordons, cabine) : rendu une fois par
     taille, redessiné en une image par frame — long live plus léger. */
  let cacheStatique = null, cacheW = 0, cacheH = 0, cacheFondPrete = false;
  function rendreCache() {
    if (!cacheStatique) cacheStatique = document.createElement('canvas');
    cacheStatique.width = W; cacheStatique.height = H;
    const vrai = ctx; ctx = cacheStatique.getContext('2d');
    dessinerFondStatique(); dessinerCordons(); dessinerGuichetFond(0);
    ctx = vrai; cacheW = W; cacheH = H; cacheFondPrete = prete(images['fond-club']);
  }
  let t = 0, avant = performance.now(), mesure = 0, nbImages = 0, etatQualite = { rapides: 0, repos: 0 };
  let compteurLent = 0, compteurRapide = 0;
  document.addEventListener('visibilitychange', () => {
    avant = performance.now(); mesure = 0; nbImages = 0; etatQualite = { rapides: 0, repos: 0 };
  });
  function boucle(maintenant) {
    requestAnimationFrame(boucle);
    const brut = (maintenant - avant) / 1000, dt = Math.min(brut, .1); avant = maintenant; t += dt;
    if (brut <= .5) { nbImages++; mesure += brut; }
    if (mesure > 1.5) {
      fps = nbImages / mesure; nbImages = 0; mesure = 0;
      etatQualite = qualiteSuivante(ratio, fps, ratioMax, etatQualite);
      if (etatQualite.ratio !== ratio) { ratio = etatQualite.ratio; taille(); }
      if (fps < 40) { compteurLent++; compteurRapide = 0; }
      else if (fps >= 56) { compteurRapide++; compteurLent = 0; }
      else compteurLent = Math.max(0, compteurLent - 1);
      const vise = compteurLent >= 6 ? 3 : compteurLent >= 4 ? 2 : compteurLent >= 2 ? 1 : niveauDegrade;
      if (batterieFaible) { niveauDegrade = Math.max(niveauDegrade, 1); if (ratio > 1.6) { ratio = 1.6; taille(); } }
      if (vise > niveauDegrade) niveauDegrade = vise;
      else if (niveauDegrade > 0 && compteurRapide >= 3) { niveauDegrade--; compteurRapide = 0; }
    }
    for (const x of [...taches]) {
      x.t += dt; const k = x.d > 0 ? Math.min(1, x.t / x.d) : 1;
      try { x.f(lisse(k), t); } catch { taches.delete(x); x.fin(); continue; }
      if (k >= 1) { taches.delete(x); x.fin(); }
    }
    fete = Math.max(0, fete - dt); disco = Math.max(0, disco - dt);
    videur.parle = Math.max(0, videur.parle - dt);
    if (fete > 0 && Math.random() < dt * [14, 8, 4, 0][niveauDegrade]) pluie(14, rnd(-.8, 1.6), 3.9, rnd(-.3, 1.4));
    plan += (planVise - plan) * (1 - Math.exp(-dt * 3.4)); // mouvements caméra doux
    taille();
    if (!W || !H) return;
    ctx.save();
    if (secousse > 0) { secousse = Math.max(0, secousse - dt); ctx.translate((Math.random() - .5) * secousse * W * .02, (Math.random() - .5) * secousse * H * .012); }
    /* Caméra cinématique globale : plan large d'attente (léger travelling),
       zoom/pan vers visiteur + guichet au verdict, retour large ensuite. */
    const echelleCam = 1.01 + plan * .17;
    const foyerX = W * (.50 + plan * .07) + Math.sin(t * .13) * W * .007 * (1 - plan);
    const foyerY = H * (.545 + plan * .028) + Math.cos(t * .11) * H * .0035 * (1 - plan);
    ctx.translate(W / 2, H * .55);
    ctx.scale(echelleCam, echelleCam);
    ctx.translate(-foyerX, -foyerY);
    if (!cacheStatique || cacheW !== W || cacheH !== H || (!cacheFondPrete && prete(images['fond-club']))) rendreCache();
    ctx.drawImage(cacheStatique, 0, 0, W, H);
    dessinerFondDynamique(t);
    dessinerPorte(t);
    const tries = [...acteurs].sort((a, b) => a.racine.position.z - b.racine.position.z);
    for (const p of tries) if (p.racine.position.z < .4) dessinerVisiteur(p, t);
    dessinerAmpoules(t);
    dessinerMarco(t);
    dessinerComptoir(t, dt);
    for (const p of tries) if (p.racine.position.z >= .4) dessinerVisiteur(p, t);
    dessinerBenne(t);
    dessinerEffets(t, dt);
    ctx.restore();
    // Vignette cinéma légère (hors caméra).
    const v = ctx.createRadialGradient(W / 2, H * .45, H * .3, W / 2, H * .5, H * .85);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(5,2,15,.40)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(boucle);
  return api;
}
