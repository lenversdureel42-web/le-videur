// Scène animée « ultime » (version 30 : intérieur visible, file visible étiquetée, zoom verdict tenu, applaudissements) : hybride propre inspiré des lives
// concurrents (guichet du videur à droite avec boutons rouge/vert, visiteur
// qui marche, pleure recalé, entre par la porte accepté, éjecté au ressort
// refusé, caméra plan large / zoom verdict) SANS copier leur identité :
// notre Paradis Club doré/magenta, notre Marco illustré dans son guichet,
// nos visiteurs bloc stylisés. Même API que la scène v21 : moteur, phrases,
// mèmes, voix et sécurité inchangés. Cible iPhone 16 Pro Max, cadre 9:16,
// zones sûres TikTok, long live, descente qualité auto.
export const VERSION_SCENE = 35; // v33 poses danse + pseudos lisibles : étiquettes de file anti-chevauchement mesuré // aligné sur l'import scene.js?v=17 de jeu.js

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

const PEAUX = ['#f6d5bc', '#f1c7a3', '#e3ac7e', '#d9a577', '#b57b4f', '#8a5634', '#6b4226', '#4a2c1a'];
/* Tenues de soirée Paradis Club : 0 costume, 1 robe, 2 veste paillettes,
   3 chemise de soirée, 4 smoking velours, 5 haut bijou doré. */
const HAUTS = ['#23264d', '#7a1230', '#0f5f5c', '#5b2a86', '#8e1f5c', '#123f6e', '#ece5d8', '#1d1d22', '#0e6b4f', '#c9971c'];
const BAS = ['#17182b', '#1d1f2e', '#2b2340', '#101014', '#33241f', '#1c2b4a'];
const CHEVEUX = ['#17110d', '#2d1a10', '#4a2c17', '#8d2f1f', '#c98b3a', '#e8d08a', '#d8d8e0', '#3a2b5c', '#ff5fb0', '#35d0c0'];
/* Teinte éclaircie/ombrée d'une couleur hex, mise en cache (long live). */
const cacheTeintes = new Map();
export function teinte(hex, f) {
  const cle = hex + '|' + f;
  let v = cacheTeintes.get(cle);
  if (v) return v;
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  if (f >= 1) { const k = Math.min(1, f - 1); r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  else { r *= f; g *= f; b *= f; }
  v = `rgb(${r | 0},${g | 0},${b | 0})`;
  if (cacheTeintes.size > 400) cacheTeintes.clear();
  cacheTeintes.set(cle, v);
  return v;
}
export function graine(texte) {
  let h = 2166136261; for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
export function apparence(pseudo) {
  const r = graine(String(pseudo || 'spectateur')), pick = t => t[Math.floor(r() * t.length)];
  const tenue = Math.floor(r() * 6);
  const app = { peau: pick(PEAUX), haut: pick(HAUTS), bas: pick(BAS), cheveux: pick(CHEVEUX),
    tenue,
    // coiffe : 0 court, 1 chignon, 2 long, 3 boucles, 4 crête, 5 bob, 6 queue, 7 rasé
    coiffe: Math.floor(r() * 8),
    manches: tenue === 3 ? r() < .45 : r() < .88, short: false,
    large: .92 + Math.floor(r() * 3) * .09, taille: .93 + r() * .12,
    // accessoire : 0 lunettes dorées, 1 fedora, 2 boucle, 3 nœud papillon, 4 collier, 5 aucun
    accessoire: Math.floor(r() * 6), motif: Math.floor(r() * 4),
    barbe: r() < .30,
    paillettes: Array.from({ length: 30 }, () => [r(), r()]), sprite: 0 };
  if (tenue === 1) { app.barbe = false; if (app.coiffe === 4 || app.coiffe === 7) app.coiffe = 2; }
  if (app.accessoire === 1 && [1, 2, 5, 6].includes(app.coiffe)) app.accessoire = 4; // pas de fedora sur chignon/cheveux longs
  app.sprite = Math.floor(r() * 8); // visiteur illustré 3D (atlas visiteurs.webp), déterministe par pseudo
  if (tenue === 5 && app.haut === '#ece5d8') app.haut = '#c9971c';
  if (tenue === 3 && app.haut === '#1d1d22') app.haut = '#ece5d8';
  return app;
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
const PLACE = [0.45, 0.9];
const PORTE_X = -0.1;
const FILE = [[1.38, 0.36], [1.95, 0.08], [2.45, -0.16], [2.88, -0.38], [3.22, -0.58]]; // v23 polie : file recentrée, jamais rognée à gauche même en zoom

export function creerScene(canvas) {
  let ctx = canvas.getContext('2d', { alpha: false }); // échangeable pour le cache statique
  if (!ctx) throw new Error('Canvas 2D indisponible');
  let W = 0, H = 0, HFULL = 0, OY = 0, ratio = 3, ratioMax = 3, fps = 60, niveauDegrade = 0; // v34 : pleine résolution DPR dès la 1re image (avant ratio 2 : Marco pixellisé tant que les fps ne remontaient pas la qualité) ; descente auto conservée si fps bas
  let batterieFaible = false, contextePerdu = false;
  try { navigator.getBattery?.().then(b => { const maj = () => batterieFaible = !b.charging && b.level < .25; maj(); b.addEventListener?.('levelchange', maj); b.addEventListener?.('chargingchange', maj); }).catch(() => {}); } catch {}

  /* ---------- Images illustrées ---------- */
  const images = {};
  for (const nom of ['fond-club', 'marco-neutre', 'marco-oui', 'marco-non', 'visiteurs']) {
    const im = new Image(); im.decoding = 'async';
    im.src = new URL('./' + nom + '.webp?v=35', import.meta.url).href;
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
  const videur = { cible: 'crois', humeur: 'neutre', parle: 0, phase: 0, poseAffichee: 'neutre', fondu: 1, posePrecedente: 'neutre', avance: 0, cibleAvance: 0 }; // v31 Marco approche au verdict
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
      y: H * (0.832 + z * 0.045) - y * echelle, // v28 : pieds posés sur le tapis, plus en l'air devant la porte
      echelle,
    };
  }

  function arrivant(nom, depuis = [3.3, 0.1]) {
    const p = {
      nom: String(nom || 'spectateur'), cible: 'repos', humeur: 'neutre', phase: Math.random() * 6,
      jeton: 0, app: apparence(nom), alpha: 1, rot: 0, saut: 0, sens: 1, pleure: false, ecrasement: 1, ressort: 0,
      rangFile: null, prioritaireFile: false, applaudit: 0,
      racine: { position: { x: depuis[0], y: 0, z: depuis[1] }, rotation: { y: 0, z: 0 }, scale: { setScalar(s) { p.echellePerso = s; } } },
      echellePerso: 1,
    };
    while ([...acteurs].some(q => q.app.sprite === p.app.sprite)) p.app.sprite = (p.app.sprite + 1) % 8; // jamais deux fois le même visiteur à l'écran
    acteurs.add(p); return p;
  }
  function retirer(p) { if (p) acteurs.delete(p); }
  async function aller(p, x, z, vitesse = 1.6, pose = 'marche') {
    if (!p) return;
    const jeton = ++p.jeton, x0 = p.racine.position.x, z0 = p.racine.position.z;
    const dist = Math.hypot(x - x0, z - z0);
    p.sens = (x - x0) > 0 ? -1 : 1; // x monde croissant = vers la gauche écran
    p.cible = pose;
    let pasPrecedent = 0;
    await anime(Math.max(.15, dist / Math.max(.2, vitesse)), k => {
      if (p.jeton !== jeton) return;
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // départ/arrivée doux, pas de glissement robotique
      p.racine.position.x = x0 + (x - x0) * e;
      p.racine.position.z = z0 + (z - z0) * e;
      const pas = Math.floor(e * Math.max(2, dist * 3));
      p.racine.position.y = Math.abs(Math.sin(e * Math.PI * Math.max(2, dist * 3))) * .045; // appuis au sol entre chaque pas
      if (pose === 'marche' && pas !== pasPrecedent && niveauDegrade < 2) { // poussière de pas sur le tapis
        pasPrecedent = pas;
        particules.push({ x: p.racine.position.x, y: .04, z: p.racine.position.z + .25, vx: rnd(-.08,.08), vy: rnd(.08,.2), rot: 0, vr: 0, vie: .45, couleur: 'rgba(255,215,106,.55)', taille: .028 });
      }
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
    placer(p, i, vitesse, prioritaire, badge) { if (p) { p.rangFile = i; p.prioritaireFile = !!prioritaire; p.badgeStatut = badge || ''; }
      const [x, z] = FILE[Math.min(i, FILE.length - 1)]; return aller(p, x, z, vitesse, 'marche'); },
    marquerFile(p, i, prioritaire, badge) { if (p) { p.rangFile = i; p.prioritaireFile = !!prioritaire; p.badgeStatut = badge || ''; } },
    applaudir(persos = [], duree = 4) { let n = 0;
      for (const p of persos || []) if (p) { p.applaudit = t + duree; envol('👏', 2, p.racine.position.x, 2.35, p.racine.position.z + .3, .3, 1.6, .24); n++; }
      return n; },
    async presenter(p, vitesse = 1) {
      videur.cible = 'crois'; videur.humeur = 'neutre'; bouton = null;
      if (p) p.rangFile = null; // au contrôle : plus de numéro de file
      cameraArmee = performance.now(); camera(.42); videur.cibleAvance = .55; // Marco s'avance vers le visiteur
      await aller(p, ...PLACE, 1.5 * vitesse, 'marche');
    },
    reflechir(p) { videur.cibleAvance = .85; videur.cible = 'reflechit'; videur.humeur = 'doute'; if (p) p.cible = 'repos'; if (performance.now() - cameraArmee < 25000) camera(.62); },
    parler(duree) { videur.parle = duree; },
    async accepter(p, style, vip) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cibleAvance = 1; videur.cible = 'pouce'; videur.humeur = 'content'; allumerBouton('oui');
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
      bouton = null; planVise = 0; videur.cibleAvance = 0; // retour plan large, Marco recule à sa place
    },
    async refuser(p, style) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cibleAvance = 1; videur.cible = 'stop'; videur.humeur = 'fache'; allumerBouton('non'); secousse = .35;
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
      bouton = null; planVise = 0; videur.cibleAvance = 0;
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
    etiquettes: () => etiquettesPosees.map(e => ({ ...e })), // v32 : rects étiquettes (test recouvrement)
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
      if (niveau === 1) { envol('🌹', 5, -.6, 1.1, .8, 1, 1.6, .25); envol('💖', 6, -1.2, 2.0, 1.1, .8, 1.6, .21); return; }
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
    // Pleine hauteur réelle : le décor remplit tout l'écran, aucune bande
    // vide. La scène design 9:16 (H) est décalée de OY ; au-dessus, marbre
    // sombre néon prolongé ; en dessous, tapis rouge et marbre prolongés
    // jusqu'au bas de l'écran, sans déformer Marco, la porte ni la file.
    const hautExt = -OY - H * .02, basExt = H + (HFULL - H - OY) + H * .02;
    const gExt = ctx.createLinearGradient(0, hautExt, 0, basExt);
    gExt.addColorStop(0, '#1d0b38'); gExt.addColorStop(.25, '#170a30');
    gExt.addColorStop(.8, '#140826'); gExt.addColorStop(1, '#0d051e');
    ctx.fillStyle = gExt; ctx.fillRect(-W * .2, hautExt, W * 1.4, basExt - hautExt);
    // Reflets néon verticaux dans les prolongements haut et bas.
    for (const [fx, coul] of [[.06, '255,45,149'], [.16, '255,190,60'], [.84, '255,190,60'], [.94, '255,45,149']]) {
      const gr = ctx.createLinearGradient(W * fx - W * .03, 0, W * fx + W * .03, 0);
      gr.addColorStop(0, `rgba(${coul},0)`); gr.addColorStop(.5, `rgba(${coul},.20)`); gr.addColorStop(1, `rgba(${coul},0)`);
      ctx.fillStyle = gr; ctx.fillRect(W * fx - W * .03, hautExt, W * .06, basExt - hautExt);
    }
    const im = images['fond-club'];
    if (prete(im)) {
      const zoomF = 1.02, w = W * zoomF, h = H * zoomF;
      if (OY > 4) {
        // Façade marbre prolongée vers le haut (tranche supérieure du décor
        // étirée en douceur) : aucune couture, aucun bandeau vide en haut.
        // Miroir vertical de la tranche supérieure : jonction invisible
        // avec le haut du décor, façade qui continue jusqu'en haut.
        ctx.save();
        ctx.translate(0, H * .056); ctx.scale(1, -1);
        ctx.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight * .055,
          (W - w) / 2, H * .028, w, H * .028 - hautExt);
        ctx.restore();
        const gv = ctx.createLinearGradient(0, hautExt, 0, H * .028);
        gv.addColorStop(0, 'rgba(13,5,30,.65)'); gv.addColorStop(1, 'rgba(13,5,30,0)');
        ctx.fillStyle = gv; ctx.fillRect((W - w) / 2, hautExt, w, H * .028 - hautExt);
      }
      ctx.drawImage(im, (W - w) / 2, H * .028, w, h);
      if (basExt > H * 1.04) {
        // Tapis rouge prolongé en perspective jusqu'au bas de l'écran.
        const y0 = H * 1.02, gt = ctx.createLinearGradient(0, y0, 0, basExt);
        gt.addColorStop(0, '#8e0f2e'); gt.addColorStop(.5, '#6d0a24'); gt.addColorStop(1, '#42061a');
        ctx.fillStyle = gt;
        ctx.beginPath();
        ctx.moveTo(W * .085, y0); ctx.lineTo(W * .915, y0);
        ctx.lineTo(W * 1.06, basExt); ctx.lineTo(W * -.06, basExt);
        ctx.closePath(); ctx.fill();
        const gs = ctx.createLinearGradient(W * .3, 0, W * .7, 0);
        gs.addColorStop(0, 'rgba(255,120,150,0)'); gs.addColorStop(.5, 'rgba(255,150,170,.16)'); gs.addColorStop(1, 'rgba(255,120,150,0)');
        ctx.fillStyle = gs;
        ctx.beginPath();
        ctx.moveTo(W * .30, y0); ctx.lineTo(W * .70, y0);
        ctx.lineTo(W * .82, basExt); ctx.lineTo(W * .18, basExt);
        ctx.closePath(); ctx.fill();
      }
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#24103f'); g.addColorStop(.6, '#170a30'); g.addColorStop(1, '#12072a');
      ctx.fillStyle = g; ctx.fillRect(0, -OY, W, HFULL);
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
    const x0 = W * .278, x1 = W * .722, y0 = H * .350, y1 = H * .737; // v28 : calée sur la vraie porte du décor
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
        // v28 : aucun cadre jaune sur les vantaux, juste le verre teinté.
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
    // v28 : plus de cadre néon jaune ni de seuil lumineux — la porte du
    // décor reste entière, rien ne la coupe. L'ouverture seule se voit,
    // par la lumière intérieure et les vantaux qui coulissent.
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
  const GUICHET = { x0: .60, x1: .99, haut: .34, comptoir: .74, bas: .918, centre: .695 }; // v28 : bas = pieds sur le tapis
  function dessinerGuichetFond(t) {
    // Aucune cabine, aucun contour : juste un halo néon discret derrière
    // Marco et son ombre au sol, il est debout devant la porte.
    ctx.save();
    const halo = ctx.createRadialGradient(W * .695, H * .58, 0, W * .695, H * .58, W * .30);
    halo.addColorStop(0, 'rgba(255,45,149,.20)'); halo.addColorStop(1, 'rgba(255,45,149,0)');
    ctx.fillStyle = halo; ctx.fillRect(W * .42, H * .26, W * .58, H * .60);
    // Ombre de contact sous les chaussures : large, sombre, sur le tapis.
    ellipse(W * (.695 - videur.avance * .045), H * .926, W * .150, H * .014, 'rgba(255,45,149,.30)'); // reflet néon sur le tapis
    ellipse(W * (.70 - videur.avance * .045), H * .920, W * .155, H * .017, '#000000', .66);
    ellipse(W * (.695 - videur.avance * .045), H * .918, W * .105, H * .011, '#000000', .72);
    ellipse(W * (.695 - videur.avance * .045), H * .917, W * .060, H * .007, '#000000', .78);
    ctx.restore();
  }
  function dessinerAmpoules(t) {}
  function dessinerMarco(t) {
    const pose = poseMarco();
    if (pose !== videur.poseAffichee) { videur.posePrecedente = videur.poseAffichee; videur.poseAffichee = pose; videur.fondu = 1; } // v28 : changement de pose net, jamais fantôme
    videur.fondu = Math.min(1, videur.fondu + .22);
    const danse = videur.cible === 'danse';
    const respiration = Math.sin(t * 1.7) * H * .0022;
    const rebond = danse ? Math.abs(Math.sin((t + videur.phase) * 7.4)) * H * .030 : 0;
    const parle = videur.parle > 0 ? Math.abs(Math.sin(t * 15)) * H * .0035 : 0;
    videur.avance += (videur.cibleAvance - videur.avance) * .045; // approche fluide, pieds au sol
    const hauteur = H * .485 * (1 + videur.avance * .055);
    const bas = H * GUICHET.bas - rebond; // pieds au sol (rebond seulement en danse)
    const centreX = W * (GUICHET.centre - videur.avance * .045) + (danse ? Math.sin((t + videur.phase) * 7.4) * W * .014 : Math.sin(t * .5) * W * .003);
    const inclinaison = danse ? Math.sin((t + videur.phase) * 7.4) * .06 : Math.sin(t * .43) * .009;
    const dessiner = (nom, alpha) => {
      const im = images['marco-' + nom];
      if (!prete(im) || alpha <= 0) return;
      const w = hauteur * im.naturalWidth / im.naturalHeight;
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.translate(centreX, bas); ctx.rotate(inclinaison); // v28 : les pieds restent collés au sol, pas de flottement respiration/parole
      if (niveauDegrade === 0) { ctx.shadowColor = 'rgba(255,170,40,.55)'; ctx.shadowBlur = W * .03; }
      ctx.drawImage(im, -w / 2, -hauteur, w, hauteur);
      ctx.restore();
    };
    if (videur.fondu < 1) dessiner(videur.posePrecedente, 1); // ancienne pose opaque dessous : Marco jamais fantôme/translucide
    dessiner(videur.poseAffichee, videur.fondu);
  }
  function dessinerComptoir(t, dt) {
    // Boutons verdict flottants, compacts, en bas à droite : lisibles,
    // sans cabine ni cadre autour de Marco.
    boutonT += dt;
    const cy = H * .815; // v28 : au-dessus des pieds de Marco, jamais sur ses chaussures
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

  /* Visiteur « 3D matérialisé » (v23) : pseudo-3D canvas haute qualité.
     Volumes par facettes multi-tons (face éclairée dorée à gauche, face
     ombrée + liseré néon magenta à droite), membres cylindriques en deux
     segments (cuisse/mollet, bras/avant-bras), tête sphérique dégradée,
     tenues de soirée variées, cheveux volumineux, ombre portée douce +
     contact au sol + reflet néon. Animations v22 conservées et enrichies
     (marche avec genoux/bras opposés, attente, supplique, joie, pleurs,
     danse, entrée, éjection ressort squash). Détails réduits selon
     niveauDegrade : 1 = moins de paillettes/mèches, 2 = sans reflets ni
     liserés, 3 = aplats facettés sans dégradés. Aucun pré-rendu nécessaire :
     teintes mises en cache, ~6 acteurs max, dégradés limités au torse/tête. */

  /* Visiteur illustré 3D (modèle Mehdi) : atlas 8 personnages urbains
     premium (doudoune, hoodie, casquettes, cuir, sneakers), détourés,
     ombre/reflets néon au sol, animations par transformations
     (marche bob+inclinaison, attente respiration, supplique penchée,
     joie saut, pleurs larmes, danse rebond synchronisé, éjection
     ressort squash). Repli canvas si l'atlas n'est pas encore chargé. */

  /* Étiquette pseudo v29 : chaque visiteur de la file porte son numéro de
     position et son pseudo au-dessus de la tête (🌹 si prioritaire), le
     visiteur au contrôle porte son pseudo en doré. Pilule toujours dans le
     cadre (clampée), police réduite pour tenir, rangs impairs décalés en
     hauteur pour ne pas se chevaucher, jamais sur l'enseigne PARADIS Club. */
  let etiquettesPosees = []; // v32 : rects posés cette image, anti-chevauchement
  function dessinerEtiquette(p, pr, ySol, h, alpha) {
    const rang = (p.rangFile === null || p.rangFile === undefined) ? null : p.rangFile;
    if (rang === null && p.racine.position.z < .7) return;
    const pseudo = '@' + p.nom.slice(0, 16);
    const texte = (p.badgeStatut ? p.badgeStatut + ' ' : '') + (rang === null ? pseudo : (p.prioritaireFile ? '🌹 ' : '') + pseudo);
    let taille = Math.max(11, h * (rang === null ? .044 : .052));
    ctx.font = `800 ${taille}px system-ui, sans-serif`;
    const badge = rang === null ? 0 : taille * 1.55;
    let tw = ctx.measureText(texte).width + h * .07 + badge;
    const maxW = W * .30;
    if (tw > maxW) { taille *= maxW / tw; ctx.font = `800 ${taille}px system-ui, sans-serif`;
      tw = ctx.measureText(texte).width + h * .07 + taille * (rang === null ? 0 : 1.55); }
    const th = Math.max(h * .085, taille * 1.55);
    // Escalier absolu par rang : 5 lignes distinctes au-dessus des têtes,
    // aucune étiquette recouverte par la suivante ni par un visiteur.
    // Clampée dans la zone réellement visible, zoom caméra compris :
    // une étiquette n'est jamais coupée par le bord, même en gros plan.
    const echelleCam = 1.01 + plan * .17;
    const xVis = W * (.50 + plan * .055) - W * .5 / echelleCam;
    const lx = borne(pr.x - tw / 2, xVis + W * .008, xVis + W / echelleCam - tw - W * .008);
    let ly = rang !== null ? H * (.540 - rang * .034)
      : Math.max(H * .345, ySol - h * 1.10 - th);
    // v32 : résolution de collision — si l'étiquette recouvre une déjà
    // posée cette image (file en cascade, pseudos longs), on la remonte
    // par pas d'une hauteur d'étiquette jusqu'à zéro recouvrement.
    for (let essai = 0; essai < 6; essai++) {
      const choc = etiquettesPosees.find(e => lx < e.x + e.w && lx + tw > e.x && ly < e.y + e.h && ly + th > e.y);
      if (!choc) break;
      ly = choc.y - th - H * .004;
    }
    etiquettesPosees.push({ x: lx, y: ly, w: tw, h: th, rang });
    ctx.save(); ctx.globalAlpha = alpha;
    if (p.prioritaireFile && rang !== null) {
      const g = ctx.createLinearGradient(lx, ly, lx + tw, ly);
      g.addColorStop(0, 'rgba(124,29,158,.95)'); g.addColorStop(1, 'rgba(255,45,149,.95)');
      ctx.fillStyle = g;
    } else ctx.fillStyle = 'rgba(10,6,32,.93)';
    arrondi(lx, ly, tw, th, th / 2); ctx.fill();
    ctx.strokeStyle = p.prioritaireFile && rang !== null ? '#ffd23f' : 'rgba(255,210,63,.9)';
    ctx.lineWidth = Math.max(1.4, W * .0035); ctx.stroke();
    let tx = lx + h * .035;
    if (rang !== null) {
      const r = th * .40, cx = lx + r + th * .10, cy = ly + th / 2;
      ctx.fillStyle = p.prioritaireFile ? '#ffd23f' : '#7c4dff';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
      ctx.fillStyle = p.prioritaireFile ? '#1a0b2e' : '#fff';
      ctx.font = `900 ${r * 1.25}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(rang + 1), cx, cy + r * .06);
      tx = cx + r + th * .14;
      ctx.font = `800 ${taille}px system-ui, sans-serif`;
    }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(texte, tx, ly + th / 2 + taille * .04);
    ctx.restore();
  }

  function dessinerVisiteurSprite(p, t) {
    const pos = p.racine.position, pr = proj(pos.x, pos.y, pos.z), prSol = proj(pos.x, 0, pos.z);
    const a = p.app, detail = niveauDegrade;
    const danse = p.cible === 'danse', marche = ['marche', 'panique', 'moonwalk'].includes(p.cible);
    const supplie = p.cible === 'supplie';
    const triste = p.humeur === 'triste' || p.cible === 'triste';
    const content = p.humeur === 'content' || p.cible === 'saut';
    const ph = (t + p.phase) * (danse ? 7.4 : 9);
    const saut = p.cible === 'saut' ? Math.abs(Math.sin((t + p.phase) * 6)) * .35 : 0;
    const applaudit = t < (p.applaudit || 0);
    const rebond = danse ? Math.abs(Math.sin(ph)) * .20
      : applaudit ? Math.abs(Math.sin((t + p.phase) * 10)) * .13
      : marche ? Math.abs(Math.sin(ph)) * .055
      : Math.sin(t * 1.8 + p.phase) * .012;
    const prof = borne(.90 + pos.z * .10, .78, 1.02);
    const h = pr.echelle * 2.62 * a.taille * (p.echellePerso || 1) * prof;
    const ySol = pr.y - (rebond + saut) * pr.echelle;
    const w = h * .356 * a.large;
    const alpha = borne(p.alpha, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    const altitude = Math.max(0, pos.y) + rebond + saut;
    const ombreK = 1 / (1 + altitude * .55);
    if (detail < 3) {
      const go = ctx.createRadialGradient(prSol.x + w * .10, prSol.y, 0, prSol.x + w * .10, prSol.y, w * .80);
      go.addColorStop(0, `rgba(0,0,0,${.68 * ombreK})`);
      go.addColorStop(.55, `rgba(0,0,0,${.32 * ombreK})`);
      go.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = go;
      ctx.beginPath(); ctx.ellipse(prSol.x + w * .10, prSol.y, w * .80 * (0.7 + .3 * ombreK), h * .045, 0, 0, 6.283); ctx.fill();
    } else ellipse(prSol.x + w * .08, prSol.y, w * .58, h * .032, '#000000', .42 * ombreK);
    ellipse(prSol.x, prSol.y, w * .44 * ombreK, h * .026, '#000000', .72 * ombreK); // contact chaussures/sol
    if (detail < 2 && altitude < .6) {
      ctx.globalCompositeOperation = 'lighter';
      ellipse(prSol.x - w * .18, prSol.y + h * .024, w * .32, h * .016, 'rgba(255,190,80,.22)');
      ellipse(prSol.x + w * .22, prSol.y + h * .028, w * .36, h * .018, 'rgba(255,45,149,.22)');
      ctx.globalCompositeOperation = 'source-over';
    }
    if (p.ressort > .02) {
      const rh = h * .17 * p.ressort, rx = prSol.x, ry = prSol.y;
      ctx.save(); ctx.lineCap = 'round';
      ellipse(rx, ry + h * .010, w * .44, h * .022, '#23264d');
      ellipse(rx, ry + h * .004, w * .44, h * .020, '#4a4f8a');
      for (const [dx, coul, ep] of [[w * .035, 'rgba(20,16,60,.8)', w * .055], [0, '#aeb8e8', w * .045], [-w * .018, '#ffffff', w * .016]]) {
        ctx.strokeStyle = coul; ctx.lineWidth = Math.max(1.5, ep);
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const k = i / 8;
          const x = rx + dx + (i % 2 ? 1 : -1) * w * .32 * (1 - k * .3), y = ry - k * rh;
          if (i === 0) ctx.moveTo(rx + dx, ry); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ellipse(rx, ry - rh, w * .36, h * .018, '#6a71b8');
      ctx.restore();
    }
    const baisse = danse ? (1 - Math.abs(Math.sin(ph))) * h * .018 : 0; // v28 : supplique/tristesse par inclinaison seule, pieds au sol
    ctx.save();
    ctx.translate(pr.x, ySol - (p.ressort > .02 && pos.y === 0 ? h * .115 * p.ressort : 0) + baisse);
    ctx.rotate((p.rot || 0)
      + (danse ? Math.sin(ph) * .085 : marche ? p.sens * .035 + Math.sin(ph) * .022 : Math.sin(t * .8 + p.phase) * .010)
      + (supplie ? .055 : 0) + (triste ? .03 : 0)
      + (p.cible === 'moonwalk' ? -.10 : 0));
    const squash = p.ecrasement || 1;
    const pasY = marche ? 1 + Math.sin(ph * 2) * .012 : danse ? 1 + Math.sin(ph * 2) * .02 : 1;
    ctx.scale((2 - squash) * (p.sens < 0 && marche ? -1 : 1), squash * pasY);
    const im = images.visiteurs, cw = im.naturalWidth / 8;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = detail >= 2 ? 'medium' : 'high';
    // v33 : atlas 3 poses (0 neutre, 1 bras levés, 2 pas de côté).
    // Danse/applaudissements/saut : alternance des poses 1 et 2 en fondu
    // sur le rythme, pieds au sol, pas de glissade.
    const lh = im.naturalHeight / 3, sx = (a.sprite || 0) * cw;
    const pose = (ligne, alphaPose) => {
      ctx.save(); ctx.globalAlpha = alpha * alphaPose;
      ctx.drawImage(im, sx, ligne * lh, cw, lh, -w / 2, -h, w, h);
      ctx.restore();
    };
    if (danse || applaudit || p.cible === 'saut') {
      const battement = ((t + p.phase) * 1.85) % 1;
      const fondu = Math.min(1, Math.max(0, (battement - .38) / .14));
      const pair = Math.floor((t + p.phase) * 1.85) % 2 === 0;
      pose(pair ? 1 : 2, 1 - fondu);
      if (fondu > 0) pose(pair ? 2 : 1, fondu);
    } else pose(0, 1);
    if (p.pleure || triste) {
      for (const c of [-1, 1]) for (let i = 0; i < 3; i++) {
        const k = ((t * 1.5 + i / 3 + (c > 0 ? .5 : 0)) % 1);
        const lx = c * (w * .13 + k * w * .10), ly = -h * .905 + k * h * .17, r = w * .038;
        ctx.save(); ctx.globalAlpha = alpha * (1 - k) * .95; ctx.fillStyle = '#7fdcff';
        ctx.beginPath(); ctx.moveTo(lx, ly - r * 1.7);
        ctx.bezierCurveTo(lx + r, ly - r * .4, lx + r * .85, ly + r * .7, lx, ly + r);
        ctx.bezierCurveTo(lx - r * .85, ly + r * .7, lx - r, ly - r * .4, lx, ly - r * 1.7);
        ctx.fill(); ctx.restore();
      }
    }
    if (content && detail < 3) {
      ctx.font = `${h * .07}px system-ui`; ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const k = ((t * .9 + i / 3 + p.phase) % 1);
        ctx.save(); ctx.globalAlpha = alpha * (1 - k);
        ctx.fillText(i % 2 ? '✨' : '💛', (i - 1) * w * .42, -h * (1.0 + k * .16));
        ctx.restore();
      }
    }
    ctx.restore();
    dessinerEtiquette(p, pr, ySol, h, alpha);
    ctx.restore();
  }

  function dessinerVisiteur(p, t) {
    if (prete(images.visiteurs)) return dessinerVisiteurSprite(p, t);
    const pos = p.racine.position, pr = proj(pos.x, pos.y, pos.z), prSol = proj(pos.x, 0, pos.z);
    const a = p.app, detail = niveauDegrade;
    const danse = p.cible === 'danse', marche = ['marche', 'panique', 'moonwalk'].includes(p.cible);
    const panique = p.cible === 'panique', supplie = p.cible === 'supplie';
    const triste = p.humeur === 'triste' || p.cible === 'triste';
    const content = p.humeur === 'content' || p.cible === 'saut';
    const surpris = p.humeur === 'surpris';
    const ph = (t + p.phase) * (danse ? 7.4 : 9);
    const bal = marche || danse ? Math.sin(ph) : 0;
    const saut = p.cible === 'saut' ? Math.abs(Math.sin((t + p.phase) * 6)) * .35 : 0;
    const applaudit = t < (p.applaudit || 0);
    const rebond = danse ? Math.abs(Math.sin(ph)) * .20
      : applaudit ? Math.abs(Math.sin((t + p.phase) * 10)) * .13
      : marche ? Math.abs(Math.sin(ph)) * .05
      : Math.sin(t * 1.8 + p.phase) * .012;
    // Échelle de profondeur renforcée : la file recule vraiment, le
    // visiteur principal (z≈0,9) garde sa taille v22.
    const prof = borne(.90 + pos.z * .10, .78, 1.02);
    const h = pr.echelle * 1.94 * a.taille * (p.echellePerso || 1) * prof;
    const ySol = pr.y - (rebond + saut) * pr.echelle;
    const w = h * .34 * a.large;               // largeur épaules de référence
    const robe = a.tenue === 1;
    const alpha = borne(p.alpha, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;

    /* --- Sol : ombre portée douce décalée, contact, reflet néon --- */
    const altitude = Math.max(0, pos.y) + rebond + saut;
    const ombreK = 1 / (1 + altitude * .55);
    ctx.save();
    if (detail < 3) {
      const go = ctx.createRadialGradient(prSol.x + w * .10, prSol.y, 0, prSol.x + w * .10, prSol.y, w * .78);
      go.addColorStop(0, `rgba(0,0,0,${.66 * ombreK})`);
      go.addColorStop(.55, `rgba(0,0,0,${.30 * ombreK})`);
      go.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = go;
      ctx.beginPath(); ctx.ellipse(prSol.x + w * .10, prSol.y, w * .78 * (0.7 + .3 * ombreK), h * .045, 0, 0, 6.283); ctx.fill();
    } else ellipse(prSol.x + w * .08, prSol.y, w * .55, h * .032, '#000000', .4 * ombreK);
    ellipse(prSol.x, prSol.y, w * .42 * ombreK, h * .026, '#000000', .72 * ombreK); // occlusion de contact renforcée v28
    if (detail < 2 && altitude < .6) { // reflet du tapis / néons sous les pieds
      ctx.globalCompositeOperation = 'lighter';
      ellipse(prSol.x - w * .16, prSol.y + h * .022, w * .30, h * .016, 'rgba(255,190,80,.20)');
      ellipse(prSol.x + w * .20, prSol.y + h * .026, w * .34, h * .018, 'rgba(255,45,149,.20)');
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();

    /* --- Ressort d'éjection métallique --- */
    if (p.ressort > .02) {
      const rh = h * .17 * p.ressort, rx = prSol.x, ry = prSol.y;
      ctx.save(); ctx.lineCap = 'round';
      ellipse(rx, ry + h * .010, w * .42, h * .022, '#23264d');
      ellipse(rx, ry + h * .004, w * .42, h * .020, '#4a4f8a');
      ellipse(rx - w * .12, ry, w * .16, h * .008, 'rgba(255,255,255,.35)');
      for (const [dx, coul, ep] of [[w * .035, 'rgba(20,16,60,.8)', w * .055], [0, '#aeb8e8', w * .045], [-w * .018, '#ffffff', w * .016]]) {
        ctx.strokeStyle = coul; ctx.lineWidth = Math.max(1.5, ep);
        ctx.beginPath();
        const spires = 4;
        for (let i = 0; i <= spires * 2; i++) {
          const k = i / (spires * 2);
          const x = rx + dx + (i % 2 ? 1 : -1) * w * .30 * (1 - k * .3), y = ry - k * rh;
          if (i === 0) ctx.moveTo(rx + dx, ry); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ellipse(rx, ry - rh, w * .34, h * .018, '#6a71b8'); // plateau sous les pieds
      ctx.restore();
    }

    /* --- Repère corps : balancement hanches/épaules, squash --- */
    const hancheX = danse ? Math.sin(ph) * w * .10 : marche ? Math.sin(ph) * w * .045 : Math.sin(t * .9 + p.phase) * w * .02;
    const baisse = supplie ? h * .022 : triste ? h * .012 : danse ? (1 - Math.abs(Math.sin(ph))) * h * .018 : 0;
    ctx.translate(pr.x, ySol - (p.ressort > .02 && pos.y === 0 ? h * .115 * p.ressort : 0) + baisse);
    ctx.rotate((p.rot || 0)
      + (danse ? Math.sin(ph) * .07 : marche ? p.sens * .04 + Math.sin(ph) * .018 : Math.sin(t * .8 + p.phase) * .012)
      + (p.cible === 'moonwalk' ? -.10 : 0));
    ctx.scale(2 - (p.ecrasement || 1), p.ecrasement || 1);

    const contour = 'rgba(8,4,28,.60)';
    const peauClair = teinte(a.peau, 1.18), peauOmbre = teinte(a.peau, .72);
    const hautClair = teinte(a.haut, 1.35), hautOmbre = teinte(a.haut, .55);
    const basClair = teinte(a.bas, 1.5), basOmbre = teinte(a.bas, .6);
    const chevClair = teinte(a.cheveux, 1.55), chevOmbre = teinte(a.cheveux, .55);

    /* Membre cylindrique : contour, base, face ombrée à droite, reflet
       doré à gauche, liseré néon magenta sur le bord droit. */
    function membre(x1, y1, x2, y2, ep, coul, claire, sombre) {
      ctx.save(); ctx.lineCap = 'round';
      const seg = (dx, coul2, ep2, al = 1) => {
        ctx.globalAlpha = alpha * al; ctx.strokeStyle = coul2; ctx.lineWidth = Math.max(1, ep2);
        ctx.beginPath(); ctx.moveTo(x1 + dx, y1); ctx.lineTo(x2 + dx, y2); ctx.stroke();
      };
      seg(0, contour, ep * 1.16);
      seg(0, coul, ep);
      seg(ep * .22, sombre, ep * .44, .8);
      seg(-ep * .26, claire, ep * .20, .75);
      if (detail < 2) seg(ep * .44, '#ff5fb0', ep * .10, .5);
      ctx.restore();
    }
    function main(x, y, r) {
      if (detail < 3) {
        const g = ctx.createRadialGradient(x - r * .4, y - r * .4, r * .15, x, y, r * 1.15);
        g.addColorStop(0, peauClair); g.addColorStop(.6, a.peau); g.addColorStop(1, peauOmbre);
        ctx.fillStyle = g;
      } else ctx.fillStyle = a.peau;
      ctx.beginPath(); ctx.ellipse(x, y, r * .88, r * 1.05, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1, r * .16); ctx.stroke();
      if (detail === 0) { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = Math.max(1, r * .10);
        for (const dx of [-.35, 0, .35]) { ctx.beginPath(); ctx.moveTo(x + dx * r, y + r * .25); ctx.lineTo(x + dx * r, y + r * .8); ctx.stroke(); } }
    }

    /* --- Jambes deux segments + chaussures cirées / talons --- */
    const hancheY = -h * .455;
    for (const c of [-1, 1]) {
      const hx = hancheX + c * w * .17;
      let kx, ky, ax, ay;
      if (panique) {
        const s = Math.sin(t * 15 + (c > 0 ? Math.PI : 0));
        kx = hx + c * w * .16 + s * w * .10; ky = -h * .30;
        ax = hx + c * w * .30 + s * w * .22; ay = -h * .13 - Math.abs(Math.cos(t * 15 + c)) * h * .05;
      } else if (marche) {
        const s = Math.sin(ph + (c > 0 ? 0 : Math.PI));
        const leve = Math.max(0, Math.cos(ph + (c > 0 ? 0 : Math.PI)));
        const dir = p.cible === 'moonwalk' ? -p.sens : p.sens;
        kx = hx + dir * s * w * .13 + c * w * .015; ky = -h * .245 - leve * h * .035;
        ax = hx + dir * s * w * .24; ay = -leve * h * .055;
      } else if (danse) {
        const s = Math.sin(ph + (c > 0 ? 0 : Math.PI));
        kx = hx + c * w * .10; ky = -h * .26;
        ax = hx + c * w * .20 + s * w * .06; ay = -Math.max(0, s) * h * .045;
      } else if (p.cible === 'saut') {
        kx = hx + c * w * .14; ky = -h * .30; ax = hx + c * w * .10; ay = -h * .16;
      } else if (supplie) {
        kx = hx - c * w * .03; ky = -h * .25; ax = hx + c * w * .05; ay = 0;
      } else {
        kx = hx + c * w * .02; ky = -h * .24; ax = hx + c * w * .075; ay = 0;
      }
      const coulJambe = robe ? a.peau : a.bas;
      const clairJambe = robe ? peauClair : basClair, sombreJambe = robe ? peauOmbre : basOmbre;
      membre(hx, hancheY, kx, ky, w * (robe ? .21 : .25), coulJambe, clairJambe, sombreJambe);
      membre(kx, ky, ax, ay - h * .035, w * (robe ? .16 : .195), coulJambe, clairJambe, sombreJambe);
      if (!robe && detail < 2) // pli du pantalon
        trait(kx - w * .015, ky, ax - w * .015, ay - h * .05, 'rgba(255,255,255,.28)', Math.max(1, w * .018));
      // Chaussure : forme pointée vers l'extérieur, reflet de vernis.
      ctx.save(); ctx.translate(ax, ay);
      const pointe = (marche ? p.sens : c) * w * .16;
      ctx.fillStyle = robe ? teinte(a.haut, .8) : '#14101e';
      ctx.beginPath();
      ctx.moveTo(-w * .10, -h * .038); ctx.quadraticCurveTo(w * .02, -h * .052, pointe, -h * .012);
      ctx.quadraticCurveTo(pointe + c * w * .03, 0, pointe * .55, 0);
      ctx.lineTo(-w * .10, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1, w * .02); ctx.stroke();
      ellipse(pointe * .35 - w * .02, -h * .030, w * .045, h * .008, 'rgba(255,255,255,.75)');
      if (robe) { ctx.fillStyle = teinte(a.haut, .55);
        ctx.beginPath(); ctx.moveTo(-w * .095, 0); ctx.lineTo(-w * .045, 0); ctx.lineTo(-w * .075, h * .030); ctx.closePath(); ctx.fill(); }
      else { ctx.fillStyle = '#ffd23f'; ctx.fillRect(-w * .10, -h * .010, Math.abs(pointe) + w * .10, h * .007); }
      ctx.restore();
    }

    if (!robe) { // bassin du pantalon : relie torse et jambes en volume
      ctx.fillStyle = a.bas;
      ctx.beginPath();
      ctx.moveTo(hancheX - w * .40, -h * .50);
      ctx.quadraticCurveTo(hancheX, -h * .535, hancheX + w * .40, -h * .50);
      ctx.quadraticCurveTo(hancheX + w * .38, -h * .405, hancheX + w * .10, -h * .425);
      ctx.quadraticCurveTo(hancheX, -h * .455, hancheX - w * .10, -h * .425);
      ctx.quadraticCurveTo(hancheX - w * .38, -h * .405, hancheX - w * .40, -h * .50);
      ctx.fill(); ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.2, w * .024); ctx.stroke();
      ellipse(hancheX - w * .16, -h * .475, w * .15, h * .028, 'rgba(255,255,255,.14)');
      ellipse(hancheX + w * .24, -h * .465, w * .13, h * .032, 'rgba(0,0,0,.30)');
    }
    /* --- Cheveux arrière (long, bob, queue) derrière le torse --- */
    const teteCY = -h * .915 + (triste ? h * .018 : 0) + (danse ? Math.sin(ph * 2) * h * .006 : 0);
    const teteW = w * .56, teteH = h * .165; // proportions adultes affinées (retour Mehdi)
    const pencheTete = triste ? .14 : supplie ? -.08 + Math.sin(t * 2.2 + p.phase) * .05
      : danse ? Math.sin(ph) * .10 : marche ? Math.sin(ph) * .03 : Math.sin(t * .7 + p.phase) * .025;
    function cheveuxArriere() {
      ctx.fillStyle = a.cheveux; ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.2, w * .025);
      if (a.coiffe === 2) { // long ondulé jusqu'à la taille
        for (const c of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(c * teteW * .30, teteCY - teteH * .42);
          ctx.bezierCurveTo(c * teteW * .78, teteCY - teteH * .1, c * teteW * .72, -h * .62, c * teteW * .60, -h * .50);
          ctx.bezierCurveTo(c * teteW * .38, -h * .56, c * teteW * .34, -h * .70, c * teteW * .26, teteCY + teteH * .2);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          if (detail < 2) trait(c * teteW * .58, teteCY, c * teteW * .52, -h * .55, chevClair, Math.max(1.2, w * .030));
          if (detail < 2 && c > 0) trait(teteW * .70, teteCY - teteH * .1, teteW * .60, -h * .54, 'rgba(255,95,176,.65)', Math.max(1.2, w * .026));
        }
      } else if (a.coiffe === 5) { // bob au carré
        ctx.beginPath();
        ctx.moveTo(-teteW * .62, teteCY + teteH * .62);
        ctx.bezierCurveTo(-teteW * .70, teteCY - teteH * .75, teteW * .70, teteCY - teteH * .75, teteW * .62, teteCY + teteH * .62);
        ctx.quadraticCurveTo(0, teteCY + teteH * .42, -teteW * .62, teteCY + teteH * .62);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (a.coiffe === 6) { // queue de cheval
        ctx.beginPath();
        ctx.moveTo(teteW * .18, teteCY - teteH * .48);
        ctx.bezierCurveTo(teteW * .85, teteCY - teteH * .35, teteW * .80, -h * .60, teteW * .55, -h * .52);
        ctx.bezierCurveTo(teteW * .42, -h * .66, teteW * .30, teteCY - teteH * .05, teteW * .05, teteCY - teteH * .30);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        if (detail < 2) trait(teteW * .62, teteCY - teteH * .2, teteW * .55, -h * .56, chevClair, Math.max(1.2, w * .028));
        ellipse(teteW * .24, teteCY - teteH * .44, w * .045, w * .045, '#ffd23f'); // élastique doré
      }
    }
    cheveuxArriere();

    /* --- Bras : positions coudes/mains selon la pose --- */
    function brasCibles(c) {
      const epX = hancheX * .55 + c * w * .435, epY = -h * .765 + (triste ? h * .018 : 0);
      let coude, mainP;
      if (danse) {
        const leve = Math.sin(ph + (c > 0 ? 0 : Math.PI));
        coude = [epX + c * w * .20, epY - h * .045 + leve * h * .03];
        mainP = [epX + c * w * .16, epY - h * .215 - leve * h * .045];
      } else if (supplie) {
        coude = [epX + c * w * .10, -h * .565];
        mainP = [c * w * .035, -h * .675 + Math.sin(t * 3 + p.phase) * h * .006];
      } else if (panique) {
        const f = Math.sin(t * 16 + c * 2.2);
        coude = [epX + c * w * .22, epY - h * .06];
        mainP = [epX + c * w * .30 + f * w * .08, epY - h * .20 + Math.cos(t * 16 + c) * h * .03];
      } else if (content) {
        coude = [epX + c * w * .19, epY - h * .05];
        mainP = [epX + c * w * .24, epY - h * .225];
      } else if (surpris) {
        coude = [epX + c * w * .16, -h * .60];
        mainP = [c * teteW * .52, teteCY + teteH * .18];
      } else if (triste) {
        coude = [epX + c * w * .07, -h * .60];
        mainP = [c * w * .06, -h * .475];
      } else if (marche) {
        const s = -bal * c, dir = p.cible === 'moonwalk' ? -p.sens : p.sens;
        coude = [epX + c * w * .09 + dir * s * w * .05, -h * .615];
        mainP = [epX + c * w * .07 + dir * s * w * .15, -h * .495 + Math.abs(s) * h * .012];
      } else {
        const resp = Math.sin(t * 1.8 + p.phase + c) * w * .018;
        coude = [epX + c * w * .10 + resp, -h * .615];
        mainP = [epX + c * w * .075 + resp, -h * .485];
      }
      return { epX, epY, coude, mainP };
    }
    function dessinerBras(c) {
      const { epX, epY, coude, mainP } = brasCibles(c);
      const mancheLongue = !robe && a.manches;
      // Épaulette / manche ballon : volume d'épaule.
      ellipse(epX, epY + h * .008, w * .14, h * .055, robe ? hautOmbre : hautOmbre);
      ellipse(epX - w * .035, epY - h * .014, w * .11, h * .040, a.haut);
      membre(epX, epY, coude[0], coude[1], w * .172,
        robe ? a.peau : a.haut, robe ? peauClair : hautClair, robe ? peauOmbre : hautOmbre);
      membre(coude[0], coude[1], mainP[0], mainP[1], w * .14,
        mancheLongue ? a.haut : a.peau, mancheLongue ? hautClair : peauClair, mancheLongue ? hautOmbre : peauOmbre);
      if (mancheLongue) { // manchette claire
        const mx = coude[0] + (mainP[0] - coude[0]) * .82, my = coude[1] + (mainP[1] - coude[1]) * .82;
        membre(mx, my, mainP[0], mainP[1], w * .15, '#f4ecd8', '#ffffff', '#c9bfa5');
      }
      if (a.tenue === 2 && detail < 2) // paillettes sur la manche
        for (let i = 0; i < 4; i++) {
          const k = .2 + i * .2;
          ellipse(epX + (coude[0] - epX) * k - w * .02, epY + (coude[1] - epY) * k, w * .018, w * .018, i % 2 ? '#ffe9a8' : '#ffffff', .9);
        }
      main(mainP[0], mainP[1], w * .085);
      if (supplie) main(mainP[0] - c * w * .03, mainP[1] - h * .012, w * .075); // paumes jointes
    }
    dessinerBras(-1); // bras lointain derrière le torse

    /* --- Cou cylindrique + ombre sous le menton --- */
    membre(hancheX * .4, -h * .845, hancheX * .4, -h * .755, w * .14, a.peau, peauClair, peauOmbre);
    ellipse(hancheX * .4, -h * .815, w * .105, h * .020, 'rgba(0,0,0,.35)');

    /* --- Torse / robe : silhouette cintrée, facettes, tenue de soirée --- */
    const epY2 = -h * .785, tailleY = robe ? -h * .585 : -h * .565, basTorseY = robe ? -h * .575 : -h * .435;
    const epDemi = w * .47, tailleDemi = w * .30, hancheDemi = w * .39;
    const cxT = hancheX * .55, inclinaisonEpaules = danse ? Math.sin(ph) * h * .012 : marche ? -bal * h * .008 : 0;
    function cheminTorse() {
      ctx.beginPath();
      ctx.moveTo(cxT - epDemi, epY2 + inclinaisonEpaules);
      ctx.bezierCurveTo(cxT - epDemi * 1.02, -h * .70, cxT - tailleDemi, -h * .64, cxT - tailleDemi, tailleY);
      ctx.bezierCurveTo(cxT - tailleDemi, -h * .50, cxT - hancheDemi, -h * .475, cxT - hancheDemi, basTorseY);
      ctx.quadraticCurveTo(cxT, basTorseY + h * .018, cxT + hancheDemi, basTorseY);
      ctx.bezierCurveTo(cxT + hancheDemi, -h * .475, cxT + tailleDemi, -h * .50, cxT + tailleDemi, tailleY);
      ctx.bezierCurveTo(cxT + tailleDemi, -h * .64, cxT + epDemi * 1.02, -h * .70, cxT + epDemi, epY2 - inclinaisonEpaules);
      ctx.quadraticCurveTo(cxT, epY2 - h * .045, cxT - epDemi, epY2 + inclinaisonEpaules);
      ctx.closePath();
    }
    // Jupe évasée à plis (avant le corsage pour l'occlusion de la taille).
    if (robe) {
      const hemY = -h * .255, hemDemi = w * .56;
      ctx.beginPath();
      ctx.moveTo(cxT - tailleDemi, tailleY);
      ctx.bezierCurveTo(cxT - hemDemi, -h * .42, cxT - hemDemi, -h * .32, cxT - hemDemi * .96, hemY);
      ctx.quadraticCurveTo(cxT, hemY + h * .035, cxT + hemDemi * .96, hemY);
      ctx.bezierCurveTo(cxT + hemDemi, -h * .32, cxT + hemDemi, -h * .42, cxT + tailleDemi, tailleY);
      ctx.quadraticCurveTo(cxT, tailleY + h * .02, cxT - tailleDemi, tailleY);
      ctx.closePath();
      if (detail < 3) {
        const g = ctx.createLinearGradient(cxT - hemDemi, 0, cxT + hemDemi, 0);
        g.addColorStop(0, hautClair); g.addColorStop(.38, a.haut);
        g.addColorStop(.72, hautOmbre); g.addColorStop(1, teinte(a.haut, .42));
        ctx.fillStyle = g;
      } else ctx.fillStyle = a.haut;
      ctx.fill(); ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.2, w * .025); ctx.stroke();
      ctx.save(); ctx.clip();
      const plis = detail >= 2 ? 4 : 7;
      for (let i = 0; i < plis; i++) {
        const k = i / (plis - 1), xHaut = cxT + (k - .5) * tailleDemi * 1.7, xBas = cxT + (k - .5) * hemDemi * 1.85;
        trait(xHaut, tailleY, xBas, hemY + h * .01, i % 2 ? 'rgba(0,0,0,.30)' : 'rgba(255,255,255,.20)', Math.max(1.2, w * .030));
      }
      ctx.restore();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(1.5, w * .028); // ourlet doré
      ctx.beginPath(); ctx.moveTo(cxT - hemDemi * .96, hemY);
      ctx.quadraticCurveTo(cxT, hemY + h * .035, cxT + hemDemi * .96, hemY); ctx.stroke();
      if (detail < 2) trait(cxT + hemDemi * .88, -h * .40, cxT + hemDemi * .94, hemY, 'rgba(255,95,176,.6)', Math.max(1.2, w * .024));
    }
    cheminTorse();
    if (detail < 3) {
      const g = ctx.createLinearGradient(cxT - epDemi, epY2, cxT + epDemi, basTorseY);
      g.addColorStop(0, hautClair); g.addColorStop(.35, a.haut);
      g.addColorStop(.75, hautOmbre); g.addColorStop(1, teinte(a.haut, .45));
      ctx.fillStyle = g;
    } else ctx.fillStyle = a.haut;
    ctx.fill();
    ctx.save(); cheminTorse(); ctx.clip();
    // Facettes : lumière dorée gauche, ombre droite, reflet central doux.
    ctx.fillStyle = 'rgba(255,214,140,.20)';
    ctx.beginPath(); ctx.moveTo(cxT - epDemi, epY2); ctx.lineTo(cxT - epDemi * .30, epY2);
    ctx.lineTo(cxT - tailleDemi * .45, basTorseY); ctx.lineTo(cxT - hancheDemi, basTorseY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.30)';
    ctx.beginPath(); ctx.moveTo(cxT + epDemi * .42, epY2); ctx.lineTo(cxT + epDemi, epY2);
    ctx.lineTo(cxT + hancheDemi, basTorseY); ctx.lineTo(cxT + tailleDemi * .40, basTorseY); ctx.closePath(); ctx.fill();
    ellipse(cxT - epDemi * .18, -h * .71, w * .16, h * .075, 'rgba(255,255,255,.13)');
    if (a.tenue === 0 || a.tenue === 4) { // costume / smoking : chemise, revers, cravate ou nœud
      ctx.fillStyle = '#f6f0e2';
      ctx.beginPath(); ctx.moveTo(cxT - w * .13, epY2 - h * .01); ctx.lineTo(cxT + w * .13, epY2 - h * .01);
      ctx.lineTo(cxT, -h * .60); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.14)';
      ctx.beginPath(); ctx.moveTo(cxT, epY2); ctx.lineTo(cxT + w * .13, epY2 - h * .01); ctx.lineTo(cxT, -h * .60); ctx.closePath(); ctx.fill();
      for (const c of [-1, 1]) { // revers satinés
        ctx.fillStyle = a.tenue === 4 ? teinte(a.haut, 1.5) : teinte(a.haut, .72);
        ctx.beginPath();
        ctx.moveTo(cxT + c * w * .13, epY2 - h * .012);
        ctx.lineTo(cxT + c * w * .30, epY2 + h * .035);
        ctx.lineTo(cxT + c * w * .045, -h * .585);
        ctx.lineTo(cxT, -h * .60); ctx.closePath(); ctx.fill();
        if (a.tenue === 4) trait(cxT + c * w * .30, epY2 + h * .035, cxT + c * w * .045, -h * .585, '#ffd23f', Math.max(1.2, w * .020));
      }
      if (a.accessoire === 3) { // nœud papillon
        ctx.fillStyle = '#14101e';
        for (const c of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cxT, epY2 + h * .012);
          ctx.lineTo(cxT + c * w * .11, epY2 - h * .008); ctx.lineTo(cxT + c * w * .11, epY2 + h * .034); ctx.closePath(); ctx.fill(); }
        ellipse(cxT, epY2 + h * .013, w * .030, h * .012, '#2b2340');
      } else { // cravate
        ctx.fillStyle = a.tenue === 4 ? '#ffd23f' : '#ff2d95';
        ctx.beginPath(); ctx.moveTo(cxT - w * .035, epY2); ctx.lineTo(cxT + w * .035, epY2);
        ctx.lineTo(cxT + w * .045, -h * .63); ctx.lineTo(cxT, -h * .595); ctx.lineTo(cxT - w * .045, -h * .63);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cxT - w * .032, epY2, w * .022, h * .13);
      }
      ellipse(cxT + w * .27, -h * .665, w * .045, h * .016, '#ffffff'); // pochette
      for (let i = 0; i < 2; i++) ellipse(cxT + w * .10, -h * (.555 - i * .055), w * .022, w * .022, '#ffd23f');
    } else if (a.tenue === 1) { // robe : décolleté, ceinture dorée, bretelles
      ctx.fillStyle = a.peau;
      ctx.beginPath(); ctx.moveTo(cxT - w * .20, epY2 - h * .015);
      ctx.quadraticCurveTo(cxT, epY2 + h * .085, cxT + w * .20, epY2 - h * .015);
      ctx.quadraticCurveTo(cxT, epY2 - h * .045, cxT - w * .20, epY2 - h * .015); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      ctx.beginPath(); ctx.moveTo(cxT, epY2 + h * .05); ctx.quadraticCurveTo(cxT + w * .12, epY2 + h * .02, cxT + w * .20, epY2 - h * .015);
      ctx.quadraticCurveTo(cxT + w * .08, epY2 + h * .07, cxT, epY2 + h * .05); ctx.fill();
      for (const c of [-1, 1]) trait(cxT + c * w * .24, epY2 - h * .02, cxT + c * w * .21, epY2 + h * .045, hautOmbre, Math.max(2, w * .045));
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(cxT - tailleDemi, tailleY - h * .016, tailleDemi * 2, h * .030);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(cxT - tailleDemi, tailleY - h * .016, tailleDemi * 2, h * .009);
      ellipse(cxT, tailleY - h * .001, w * .045, h * .018, '#fff3c4');
    } else if (a.tenue === 2) { // veste paillettes : col V, scintillements
      ctx.fillStyle = '#17122b';
      ctx.beginPath(); ctx.moveTo(cxT - w * .15, epY2 - h * .01); ctx.lineTo(cxT + w * .15, epY2 - h * .01);
      ctx.lineTo(cxT, -h * .63); ctx.closePath(); ctx.fill();
      const n = detail === 0 ? a.paillettes.length : detail === 1 ? 16 : 8;
      for (let i = 0; i < n; i++) {
        const [px, py] = a.paillettes[i];
        const x = cxT + (px - .5) * epDemi * 1.8, y = epY2 + py * (basTorseY - epY2);
        const tw = detail === 0 ? .55 + .45 * Math.sin(t * 5 + i * 2.4) : .8;
        ellipse(x, y, w * .020, w * .020, i % 3 ? '#ffe9a8' : '#ffffff', tw);
      }
    } else if (a.tenue === 3) { // chemise de soirée : col, boutons, poche
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(cxT - w * .018, epY2, w * .036, basTorseY - epY2);
      for (const c of [-1, 1]) {
        ctx.fillStyle = hautClair;
        ctx.beginPath(); ctx.moveTo(cxT, epY2 - h * .005); ctx.lineTo(cxT + c * w * .17, epY2 - h * .02);
        ctx.lineTo(cxT + c * w * .10, epY2 + h * .055); ctx.closePath(); ctx.fill();
      }
      for (let i = 0; i < 4; i++) ellipse(cxT, -h * (.72 - i * .065), w * .020, w * .020, '#2b2340');
      ctx.strokeStyle = 'rgba(0,0,0,.30)'; ctx.lineWidth = Math.max(1, w * .018);
      ctx.strokeRect(cxT + w * .14, -h * .705, w * .15, h * .055);
    } else { // top doré / haut bijou : encolure, chaîne, ceinture
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(2, w * .035);
      ctx.beginPath(); ctx.moveTo(cxT - w * .22, epY2 - h * .005);
      ctx.quadraticCurveTo(cxT, epY2 + h * .075, cxT + w * .22, epY2 - h * .005); ctx.stroke();
      ellipse(cxT, epY2 + h * .062, w * .038, h * .020, '#ff5fb0');
      ellipse(cxT - w * .012, epY2 + h * .055, w * .014, h * .008, '#ffffff');
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(cxT - tailleDemi, tailleY - h * .012, tailleDemi * 2, h * .026);
      ellipse(cxT, tailleY + h * .001, w * .05, h * .016, '#ffd23f');
    }
    ctx.restore();
    cheminTorse(); ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.2, w * .028); ctx.stroke();
    if (detail < 2) { // liserés néon sur les épaules
      ctx.strokeStyle = 'rgba(255,95,176,.75)'; ctx.lineWidth = Math.max(1.4, w * .030); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cxT + epDemi * .55, epY2 - h * .028);
      ctx.quadraticCurveTo(cxT + epDemi * 1.0, epY2 + h * .01, cxT + epDemi * .94, -h * .68); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,200,90,.55)';
      ctx.beginPath(); ctx.moveTo(cxT - epDemi * .55, epY2 - h * .028);
      ctx.quadraticCurveTo(cxT - epDemi * 1.0, epY2 + h * .01, cxT - epDemi * .94, -h * .68); ctx.stroke();
    }
    if (!robe) { // ceinture + boucle
      ctx.fillStyle = 'rgba(10,6,24,.85)'; ctx.fillRect(cxT - hancheDemi * .92, -h * .478, hancheDemi * 1.84, h * .030);
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(1.4, w * .026);
      ctx.strokeRect(cxT - w * .055, -h * .478, w * .11, h * .030);
    }

    /* --- Tête sphérique, visage, cheveux avant, accessoires --- */
    ctx.save();
    ctx.translate(hancheX * .4, teteCY); ctx.rotate(pencheTete);
    const fx = marche ? p.sens * w * .025 : danse ? Math.sin(ph) * w * .02 : 0;
    // Oreilles ombrées + boucle éventuelle.
    for (const c of [-1, 1]) {
      ellipse(c * teteW * .50, teteH * .06, w * .052, h * .030, peauOmbre);
      ellipse(c * teteW * .50, teteH * .05, w * .038, h * .022, a.peau);
    }
    if (a.accessoire === 2) {
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(1.8, w * .030);
      ctx.beginPath(); ctx.arc(teteW * .52, teteH * .20, w * .048, 0, 6.283); ctx.stroke();
      ellipse(teteW * .52, teteH * .20 + w * .048, w * .020, w * .020, '#ff5fb0');
    }
    // Crâne / visage : ellipse dégradée, mâchoire resserrée.
    ctx.beginPath();
    ctx.moveTo(-teteW * .50, -teteH * .18);
    ctx.bezierCurveTo(-teteW * .52, -teteH * .58, teteW * .52, -teteH * .58, teteW * .50, -teteH * .18);
    ctx.bezierCurveTo(teteW * .48, teteH * .22, teteW * .30, teteH * .50, 0, teteH * .52);
    ctx.bezierCurveTo(-teteW * .30, teteH * .50, -teteW * .48, teteH * .22, -teteW * .50, -teteH * .18);
    ctx.closePath();
    if (detail < 3) {
      const g = ctx.createRadialGradient(-teteW * .22, -teteH * .30, teteW * .12, 0, 0, teteW * .78);
      g.addColorStop(0, peauClair); g.addColorStop(.55, a.peau); g.addColorStop(1, peauOmbre);
      ctx.fillStyle = g;
    } else ctx.fillStyle = a.peau;
    ctx.fill(); ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.2, w * .024); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(255,95,176,.16)'; // reflet néon joue droite
    ctx.beginPath(); ctx.ellipse(teteW * .44, teteH * .05, teteW * .16, teteH * .42, -.25, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,90,.14)';
    ctx.beginPath(); ctx.ellipse(-teteW * .44, -teteH * .05, teteW * .13, teteH * .38, .25, 0, 6.283); ctx.fill();
    ellipse(0, teteH * .50, teteW * .30, teteH * .10, 'rgba(0,0,0,.18)'); // ombre menton
    ctx.restore();
    // Barbe volumineuse.
    if (a.barbe) {
      ctx.fillStyle = a.cheveux;
      ctx.beginPath();
      ctx.moveTo(-teteW * .46, -teteH * .02);
      ctx.bezierCurveTo(-teteW * .48, teteH * .34, -teteW * .24, teteH * .58, 0, teteH * .58);
      ctx.bezierCurveTo(teteW * .24, teteH * .58, teteW * .48, teteH * .34, teteW * .46, -teteH * .02);
      ctx.bezierCurveTo(teteW * .30, teteH * .20, -teteW * .30, teteH * .20, -teteW * .46, -teteH * .02);
      ctx.closePath(); ctx.fill();
      if (detail < 2) for (let i = -2; i <= 2; i++)
        trait(i * teteW * .13, teteH * .30, i * teteW * .15, teteH * .50, chevClair, Math.max(1, w * .016));
    }
    // Visage.
    const yeuxY = -teteH * .02, ecart = teteW * .205;
    ctx.lineCap = 'round';
    if (content && !panique) {
      ctx.strokeStyle = '#1c1210'; ctx.lineWidth = Math.max(2, w * .038);
      for (const c of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + c * ecart, yeuxY + w * .015, w * .062, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
    } else {
      for (const c of [-1, 1]) {
        const rOeil = surpris || panique ? 1.25 : 1;
        ellipse(fx + c * ecart, yeuxY, w * .052 * rOeil, h * .020 * rOeil, '#ffffff');
        ellipse(fx + c * ecart + fx * .3, yeuxY, w * .030 * rOeil, h * .016 * rOeil, '#3a2418');
        ellipse(fx + c * ecart + fx * .3, yeuxY, w * .016, h * .010, '#0d0906');
        if (detail < 2) ellipse(fx + c * ecart - w * .010, yeuxY - h * .007, w * .009, w * .009, '#ffffff');
        ctx.strokeStyle = 'rgba(20,12,10,.75)'; ctx.lineWidth = Math.max(1.2, w * .020);
        ctx.beginPath(); ctx.arc(fx + c * ecart, yeuxY - h * .002, w * .052, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      }
    }
    ctx.strokeStyle = chevOmbre; ctx.lineWidth = Math.max(1.8, w * .034);
    for (const c of [-1, 1]) {
      const leve = surpris ? -h * .012 : 0;
      ctx.beginPath();
      if (triste) { ctx.moveTo(fx + c * ecart - c * w * .065, yeuxY - h * .038 + leve);
        ctx.lineTo(fx + c * ecart + c * w * .065, yeuxY - h * .020 + leve); }
      else { ctx.moveTo(fx + c * ecart - w * .065, yeuxY - h * .034 + leve);
        ctx.quadraticCurveTo(fx + c * ecart, yeuxY - h * .046 + leve, fx + c * ecart + w * .065, yeuxY - h * .032 + leve); }
      ctx.stroke();
    }
    // Nez : arête éclairée + ombre.
    if (detail < 3) {
      trait(fx + w * .012, yeuxY + h * .018, fx - w * .006, teteH * .20, 'rgba(0,0,0,.22)', Math.max(1.2, w * .020));
      ellipse(fx, teteH * .215, w * .030, h * .008, 'rgba(0,0,0,.20)');
    }
    // Bouche / lèvres.
    const boucheY = teteH * .335;
    if (panique || surpris) {
      ellipse(fx, boucheY, w * .052, h * .026, '#5c1f28');
      ellipse(fx, boucheY + h * .012, w * .034, h * .012, '#c95f6e');
    } else if (triste) {
      ctx.strokeStyle = '#8a3b42'; ctx.lineWidth = Math.max(2, w * .034);
      ctx.beginPath(); ctx.arc(fx, boucheY + h * .045, w * .085, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
    } else {
      const sourire = content ? 1.25 : .85;
      ctx.fillStyle = '#b04a56';
      ctx.beginPath();
      ctx.moveTo(fx - w * .085 * sourire, boucheY - h * .006);
      ctx.quadraticCurveTo(fx, boucheY + h * .040 * sourire, fx + w * .085 * sourire, boucheY - h * .006);
      ctx.quadraticCurveTo(fx, boucheY + h * .012, fx - w * .085 * sourire, boucheY - h * .006);
      ctx.fill();
      if (content) { ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(fx - w * .062, boucheY - h * .002);
        ctx.quadraticCurveTo(fx, boucheY + h * .020, fx + w * .062, boucheY - h * .002);
        ctx.quadraticCurveTo(fx, boucheY + h * .008, fx - w * .062, boucheY - h * .002); ctx.fill(); }
    }
    ellipse(fx - teteW * .33, teteH * .20, w * .062, h * .014, 'rgba(255,120,150,.42)');
    ellipse(fx + teteW * .33, teteH * .20, w * .062, h * .014, 'rgba(255,120,150,.42)');

    /* Cheveux avant volumineux selon coiffe. */
    ctx.fillStyle = a.cheveux; ctx.strokeStyle = contour; ctx.lineWidth = Math.max(1.2, w * .022);
    const calotte = (bas) => {
      ctx.beginPath();
      ctx.moveTo(-teteW * .54, bas);
      ctx.bezierCurveTo(-teteW * .56, -teteH * .72, teteW * .56, -teteH * .72, teteW * .54, bas);
      ctx.bezierCurveTo(teteW * .30, bas - teteH * .16, -teteW * .30, bas - teteH * .16, -teteW * .54, bas);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    };
    if (a.coiffe === 0) { calotte(-teteH * .20); // court dégradé
      ctx.fillStyle = chevOmbre;
      for (const c of [-1, 1]) { ctx.beginPath(); ctx.ellipse(c * teteW * .50, -teteH * .12, teteW * .09, teteH * .20, 0, 0, 6.283); ctx.fill(); } }
    else if (a.coiffe === 1) { calotte(-teteH * .22); // chignon
      ellipse(0, -teteH * .68, teteW * .24, teteH * .24, a.cheveux);
      ctx.strokeStyle = contour; ctx.beginPath(); ctx.ellipse(0, -teteH * .68, teteW * .24, teteH * .24, 0, 0, 6.283); ctx.stroke();
      if (detail < 2) { ctx.strokeStyle = chevClair; ctx.lineWidth = Math.max(1.2, w * .022);
        ctx.beginPath(); ctx.arc(-teteW * .05, -teteH * .70, teteW * .15, Math.PI * .9, Math.PI * 1.7); ctx.stroke(); } }
    else if (a.coiffe === 2 || a.coiffe === 5 || a.coiffe === 6) { calotte(-teteH * .16); // frange / raie
      ctx.fillStyle = a.cheveux;
      for (const c of [-1, 1]) { ctx.beginPath();
        ctx.moveTo(c * teteW * .52, -teteH * .30);
        ctx.quadraticCurveTo(c * teteW * .58, teteH * .25, c * teteW * .44, teteH * .38);
        ctx.quadraticCurveTo(c * teteW * .36, teteH * .05, c * teteW * .38, -teteH * .28);
        ctx.closePath(); ctx.fill(); } }
    else if (a.coiffe === 3) { // boucles volumineuses
      const boucles = detail >= 2 ? 9 : 15;
      for (let i = 0; i < boucles; i++) {
        const ang = Math.PI * (0.95 + i / (boucles - 1) * 1.1);
        const bx = Math.cos(ang) * teteW * .46, by = -teteH * .28 + Math.sin(ang) * teteH * .34;
        const r = teteW * (.16 + ((i * 37) % 5) * .018);
        ellipse(bx, by, r, r * .92, i % 3 ? a.cheveux : chevOmbre);
        if (detail < 2) ellipse(bx - r * .32, by - r * .34, r * .30, r * .22, chevClair, .8);
      }
      ellipse(0, -teteH * .52, teteW * .34, teteH * .26, a.cheveux);
    }
    else if (a.coiffe === 4) { // crête
      ctx.beginPath();
      ctx.moveTo(-teteW * .16, -teteH * .34);
      for (let i = 0; i <= 5; i++) {
        const x = -teteW * .16 + i * teteW * .064;
        ctx.lineTo(x + teteW * .03, -teteH * (.78 + (i % 2) * .14));
        ctx.lineTo(x + teteW * .064, -teteH * .40);
      }
      ctx.quadraticCurveTo(0, -teteH * .26, -teteW * .16, -teteH * .34);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = chevOmbre; calotte(-teteH * .30);
    }
    else { calotte(-teteH * .34); } // rasé / très court
    if (detail < 2 && a.coiffe !== 3) { // mèches + liseré néon cheveux
      ctx.strokeStyle = chevClair; ctx.lineWidth = Math.max(1.2, w * .024); ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { ctx.beginPath();
        ctx.moveTo(i * teteW * .22 - teteW * .10, -teteH * .52);
        ctx.quadraticCurveTo(i * teteW * .24, -teteH * .62, i * teteW * .22 + teteW * .14, -teteH * .46); ctx.stroke(); }
    }
    // Accessoires tête.
    if (a.accessoire === 0) { // lunettes de soleil dorées
      for (const c of [-1, 1]) {
        const gx = fx + c * ecart;
        const g = ctx.createLinearGradient(gx - w * .09, yeuxY - h * .03, gx + w * .09, yeuxY + h * .03);
        g.addColorStop(0, '#3a2b5c'); g.addColorStop(.5, '#100c22'); g.addColorStop(1, '#5c1f4d');
        ctx.fillStyle = g; arrondi(gx - w * .095, yeuxY - h * .030, w * .19, h * .058, w * .05); ctx.fill();
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(1.4, w * .022); ctx.stroke();
        trait(gx - w * .06, yeuxY + h * .018, gx + w * .02, yeuxY - h * .024, 'rgba(255,255,255,.65)', Math.max(1.2, w * .020));
      }
      trait(fx - ecart + w * .095, yeuxY - h * .012, fx + ecart - w * .095, yeuxY - h * .012, '#ffd23f', Math.max(1.6, w * .026));
    } else if (a.accessoire === 1) { // fedora de soirée
      ctx.fillStyle = '#1d1830';
      ctx.beginPath(); ctx.ellipse(0, -teteH * .44, teteW * .72, teteH * .13, -.05, 0, 6.283); ctx.fill();
      ctx.strokeStyle = contour; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-teteW * .42, -teteH * .44);
      ctx.bezierCurveTo(-teteW * .40, -teteH * .92, teteW * .40, -teteH * .92, teteW * .42, -teteH * .44);
      ctx.quadraticCurveTo(0, -teteH * .34, -teteW * .42, -teteH * .44); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff2d95'; ctx.fillRect(-teteW * .42, -teteH * .56, teteW * .84, teteH * .11);
      ellipse(-teteW * .18, -teteH * .78, teteW * .16, teteH * .07, 'rgba(255,255,255,.22)');
    } else if (a.accessoire === 4) { // collier doré (dessiné au cou, visible ici en pendentif)
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(1.6, w * .026);
      ctx.beginPath(); ctx.moveTo(-teteW * .34, teteH * .52);
      ctx.quadraticCurveTo(0, teteH * 1.02, teteW * .34, teteH * .52); ctx.stroke();
      ellipse(0, teteH * .94, w * .034, h * .017, '#ff5fb0');
    }
    // Larmes en gouttes avec reflet.
    if (p.pleure || triste) {
      for (const c of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const k = ((t * 1.5 + i / 3 + (c > 0 ? .5 : 0)) % 1);
          const lx = fx + c * (ecart + w * .04 + k * w * .09), ly = yeuxY + h * .03 + k * h * .16;
          const r = w * .034;
          ctx.save(); ctx.globalAlpha = alpha * (1 - k) * .95; ctx.fillStyle = '#7fdcff';
          ctx.beginPath(); ctx.moveTo(lx, ly - r * 1.7);
          ctx.bezierCurveTo(lx + r, ly - r * .4, lx + r * .85, ly + r * .7, lx, ly + r);
          ctx.bezierCurveTo(lx - r * .85, ly + r * .7, lx - r, ly - r * .4, lx, ly - r * 1.7);
          ctx.fill();
          ellipse(lx - r * .3, ly + r * .25, r * .28, r * .4, 'rgba(255,255,255,.9)');
          ctx.restore();
        }
        ellipse(fx + c * ecart, yeuxY + h * .045, w * .026, h * .035, 'rgba(127,220,255,.45)');
      }
    }
    ctx.restore(); // tête

    dessinerBras(1); // bras proche devant le torse
    ctx.restore(); // corps

    dessinerEtiquette(p, pr, ySol, h * 1.35, alpha);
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
    W = canvas.width; HFULL = canvas.height; H = Math.min(HFULL, W * 16 / 9); OY = (HFULL - H) * .38;
  }
  addEventListener('resize', taille); taille();

  /* Cache statique (fond, tapis, cordons, cabine) : rendu une fois par
     taille, redessiné en une image par frame — long live plus léger. */
  let cacheStatique = null, cacheW = 0, cacheH = 0, cacheFondPrete = false;
  function rendreCache() {
    if (!cacheStatique) cacheStatique = document.createElement('canvas');
    cacheStatique.width = W; cacheStatique.height = H;
    const vrai = ctx; ctx = cacheStatique.getContext('2d');
    ctx.save(); ctx.translate(0, OY);
    dessinerFondStatique(); dessinerCordons(); dessinerGuichetFond(0);
    ctx.restore();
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
    if (fete > 0 && Math.random() < dt * [20, 12, 6, 0][niveauDegrade]) pluie(16, rnd(-.8, 1.6), 3.9, rnd(-.3, 1.4));
    plan += (planVise - plan) * (1 - Math.exp(-dt * 3.4)); // mouvements caméra doux
    taille();
    if (!W || !H) return;
    ctx.save(); ctx.translate(0, OY);
    if (secousse > 0) { secousse = Math.max(0, secousse - dt); ctx.translate((Math.random() - .5) * secousse * W * .02, (Math.random() - .5) * secousse * H * .012); }
    /* Caméra cinématique globale : plan large d'attente (léger travelling),
       zoom/pan vers visiteur + guichet au verdict, retour large ensuite. */
    const echelleCam = 1.01 + plan * .17; // v29 : zoom verdict franc sur Marco + visiteur, retour plan large après
    const foyerX = W * (.50 + plan * .055) + Math.sin(t * .13) * W * .007 * (1 - plan);
    const foyerY = H * (.545 + plan * .028) + Math.cos(t * .11) * H * .0035 * (1 - plan);
    ctx.translate(W / 2, H * .55);
    ctx.scale(echelleCam, echelleCam);
    ctx.translate(-foyerX, -foyerY);
    if (!cacheStatique || cacheW !== W || cacheH !== H || (!cacheFondPrete && prete(images['fond-club']))) rendreCache();
    ctx.drawImage(cacheStatique, 0, -OY, W, HFULL);
    dessinerFondDynamique(t);
    dessinerPorte(t);
    etiquettesPosees = []; // v32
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
    const v = ctx.createRadialGradient(W / 2, HFULL * .45, HFULL * .3, W / 2, HFULL * .5, HFULL * .85);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(5,2,15,.40)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, HFULL);
  }
  requestAnimationFrame(boucle);
  return api;
}
