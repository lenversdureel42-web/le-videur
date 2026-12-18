// Décor 3D, personnages et animations (three.js, sans fichiers 3D externes).
import * as T from './three.module.min.js';
export const VERSION_SCENE = 8;

const rnd = (a, b) => a + Math.random() * (b - a);
const G = {}; // géométries partagées
const boite = (w, h, d) => G[`b${w},${h},${d}`] ||= new T.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 10) => G[`c${r1},${r2},${h},${s}`] ||= new T.CylinderGeometry(r1, r2, h, s);
const boule = (r, s = 14) => G[`s${r},${s}`] ||= new T.SphereGeometry(r, s, Math.max(8, s - 4));
const capsule = (r, l) => G[`k${r},${l}`] ||= new T.CapsuleGeometry(r, l, 3, 10);
const M = {};
const mat = (c, o) => o ? new T.MeshLambertMaterial({ color: c, ...o }) : (M[c] ||= new T.MeshLambertMaterial({ color: c }));
const uni = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
function mesh(geo, m, x = 0, y = 0, z = 0, parent) {
  const o = new T.Mesh(geo, m); o.position.set(x, y, z); if (parent) parent.add(o); return o;
}
function groupe(x = 0, y = 0, z = 0, parent) { const g = new T.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }

/* Qualité d'image adaptative : on vise la netteté (DPR jusqu'à 2) sans
   dépasser un budget de pixels, puis on monte/descend selon les fps avec
   hystérésis (seuils distincts, 2 fenêtres rapides, repos après changement)
   pour éviter les oscillations sur tablette. */
export function ratioMaxPour(largeur, hauteur, dpr = 1) {
  const pixels = Math.max(1, (largeur || 0) * (hauteur || 0));
  const plafondPixels = Math.sqrt(2800000 / pixels);
  return Math.round(Math.max(.85, Math.min(dpr || 1, 2, plafondPixels)) * 100) / 100;
}
export function qualiteSuivante(ratio, fps, ratioMax, etat = {}) {
  const rapides = etat.rapides || 0, repos = etat.repos || 0;
  const borne = v => Math.round(Math.max(.85, Math.min(ratioMax, v)) * 100) / 100;
  if (repos > 0) return { ratio: borne(ratio), rapides: 0, repos: repos - 1 };
  if (fps < 45 && ratio > .85) return { ratio: borne(ratio - .2), rapides: 0, repos: 1 };
  if (fps >= 56 && ratio < ratioMax) {
    return rapides + 1 >= 2
      ? { ratio: borne(ratio + .15), rapides: 0, repos: 1 }
      : { ratio: borne(ratio), rapides: rapides + 1, repos: 0 };
  }
  return { ratio: borne(ratio), rapides: 0, repos: 0 };
}

function toile(w, h, dessin) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; dessin(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const halo = toile(64, 64, x => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
function lueur(couleur, sx, sy, x, y, z, parent, opacite = .7) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: halo, color: couleur, transparent: true, opacity: opacite, blending: T.AdditiveBlending, depthWrite: false }));
  s.scale.set(sx, sy, 1); s.position.set(x, y, z); parent.add(s); return s;
}

/* ---------- Personnage articulé ---------- */
const PEAUX = [0xf1c7a3, 0xd9a577, 0xb57b4f, 0x8a5634, 0x5f3a24, 0xf6d5bc];
const HAUTS = [0xff3d8b, 0x25c9e8, 0xffd23f, 0x7c4dff, 0x3ddc84, 0xff7043, 0xf4f4f4, 0xe53935, 0x2962ff];
const BAS = [0x1d1f2e, 0x2b3a67, 0x4a4a55, 0x6d4c41, 0x101014, 0xb0bec5];
const CHEVEUX = [0x17110d, 0x4a2c17, 0xc98b3a, 0xe8d08a, 0x8d2f1f, 0x2d2d2d, 0xff5fb0, 0x35d0c0];
export function graine(texte) {
  let h = 2166136261; for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

function creerPerso(o) {
  const racine = new T.Group(), corps = groupe(0, 0, 0, racine);
  const l = o.large || 1;
  const peau = mat(o.peau), haut = mat(o.haut), bas = mat(o.bas), chaussure = mat(o.chaussure || 0x0c0c10);
  const ombre = mesh(G.ombre ||= new T.CircleGeometry(.42, 20), M.ombre ||= uni(0x000000, { transparent: true, opacity: .42, depthWrite: false }), 0, .012, 0, racine);
  ombre.rotation.x = -Math.PI / 2; ombre.scale.setScalar(l);
  const bassin = groupe(0, .82, 0, corps);
  mesh(boite(.36, .18, .22), bas, 0, 0, 0, bassin).scale.x = l;
  const jambe = c => {
    const h = groupe(c * .11 * l, -.02, 0, bassin); mesh(capsule(.085, .26), bas, 0, -.2, 0, h);
    const g = groupe(0, -.4, 0, h); mesh(capsule(.073, .27), o.short ? peau : bas, 0, -.18, 0, g);
    mesh(boite(.15, .09, .27), chaussure, 0, -.365, .05, g);
    return { h, g };
  };
  const torse = groupe(0, .06, 0, bassin);
  const buste = mesh(capsule(.2, .22), haut, 0, .26, 0, torse); buste.scale.set(1.08 * l, 1, .72 * l);
  const bras = c => {
    const e = groupe(c * (.25 * l + .02), .43, 0, torse); mesh(boule(.09 * l, 10), haut, 0, 0, 0, e);
    mesh(capsule(.068 * l, .2), haut, 0, -.15, 0, e);
    const k = groupe(0, -.3, 0, e); mesh(capsule(.058 * l, .19), o.manches ? haut : peau, 0, -.13, 0, k);
    const main = mesh(boule(.072 * l, 8), peau, 0, -.29, 0, k);
    return { e, k, main };
  };
  const jg = jambe(-1), jd = jambe(1), bg = bras(-1), bd = bras(1);
  mesh(cyl(.075, .085, .1), peau, 0, .53, 0, torse);
  const tete = groupe(0, .58, 0, torse);
  mesh(boule(.19), peau, 0, .15, 0, tete).scale.set(1, 1.08, .97);
  const blanc = M.blanc ||= uni(0xffffff), noir = M.noir ||= uni(0x0b0b10);
  const yeux = [-1, 1].map(c => {
    const y = groupe(c * .068, .175, .172, tete);
    mesh(boule(.034, 8), blanc, 0, 0, 0, y).scale.z = .4; mesh(boule(.017, 8), noir, 0, 0, .014, y);
    return y;
  });
  const sourcils = [-1, 1].map(c => mesh(boite(.082, .022, .02), mat(o.cheveux === undefined ? 0x1a120c : o.cheveux), c * .07, .232, .18, tete));
  const bouche = mesh(boite(.09, .02, .02), M.bouche ||= uni(0x6b1f24), 0, .072, .183, tete);
  mesh(boule(.028, 8), peau, 0, .128, .188, tete);
  [-1, 1].forEach(c => mesh(boule(.04, 8), peau, c * .19, .15, 0, tete));
  const chev = o.cheveux === undefined ? null : mat(o.cheveux);
  if (chev) {
    if (o.coiffe === 0) mesh(G.calotte ||= new T.SphereGeometry(.203, 14, 8, 0, Math.PI * 2, 0, 1.35), chev, 0, .175, -.012, tete).rotation.x = -.22;
    else if (o.coiffe === 1) { mesh(G.calotte ||= new T.SphereGeometry(.203, 14, 8, 0, Math.PI * 2, 0, 1.35), chev, 0, .175, -.012, tete).rotation.x = -.25; mesh(capsule(.13, .18), chev, 0, .06, -.11, tete).scale.set(1.35, 1, .6); }
    else if (o.coiffe === 2) mesh(boule(.26), chev, 0, .28, -.07, tete);
    else if (o.coiffe === 3) for (let i = -2; i <= 2; i++) mesh(G.pic ||= new T.ConeGeometry(.045, .16, 6), chev, 0, .36 - Math.abs(i) * .02, i * .065, tete);
    else { mesh(cyl(.19, .2, .11, 14), mat(o.haut), 0, .31, 0, tete); mesh(boite(.22, .025, .14), mat(o.haut), 0, .27, .19, tete); }
  }
  const p = { racine, corps, bassin, torse, tete, jg, jd, bg, bd, yeux, sourcils, bouche, phase: rnd(0, 9), pose: {}, cible: 'repos', humeur: 'neutre', parle: 0, clin: rnd(1, 4) };
  return p;
}

export function apparence(pseudo) {
  const r = graine(pseudo), pick = a => a[Math.floor(r() * a.length)];
  return { peau: pick(PEAUX), haut: pick(HAUTS), bas: pick(BAS), cheveux: pick(CHEVEUX), coiffe: Math.floor(r() * 5), manches: r() < .5, short: r() < .2, large: .9 + Math.floor(r() * 3) * .1, /* 3 carrures : formes 3D réutilisées */ taille: .92 + r() * .13, chaussure: r() < .3 ? 0xf2f2f2 : 0x0c0c10 };
}

/* ---------- Poses : angles cibles ---------- */
// [épaule x, épaule z, coude x, coude z] pour bras gauche puis droit ; torse [x,y] ; tête [x,y,z] ; hanches ; genoux ; hauteur
const BASE = { bg: [0, -.12, -.15, 0], bd: [0, .12, -.15, 0], torse: [0, 0], tete: [0, 0, 0], hg: [0, 0], hd: [0, 0], kg: 0, kd: 0, y: 0, bal: 0, roulis: 0 };
const POSE_REPOS = Object.freeze({});
const POSE_CROIS = Object.freeze({ bg: [-.55, -.02, -.95, 1.25], bd: [-.62, .02, -.85, -1.25], tete: [-.04, 0, 0] });
const POSES = {
  repos: () => POSE_REPOS,
  marche: t => { const s = Math.sin(t * 8.5); return { hg: [-s * .55, 0], hd: [s * .55, 0], kg: Math.max(0, s) * .7, kd: Math.max(0, -s) * .7, bg: [s * .5, -.12, -.3, 0], bd: [-s * .5, .12, -.3, 0], y: Math.abs(Math.cos(t * 8.5)) * .045, torse: [.06, s * .08] }; },
  crois: () => POSE_CROIS,
  reflechit: t => ({ bg: [-.45, .05, -.9, 1.2], bd: [-.75, .02, -1.95, -.35], tete: [.04, -.12, .17 + Math.sin(t * 2) * .03], torse: [0, -.08] }),
  stop: () => POSES_STATIQUES.stop,
  non: t => ({ bg: [-.55, -.02, -.95, 1.25], bd: [-.62, .02, -.85, -1.25], tete: [0, Math.sin(t * 9) * .42, 0] }),
  ouvre: () => POSES_STATIQUES.ouvre,
  preuve: t => ({ bd: [-1.15, .12, -.55, 0], bg: [0, -.55, -1.5, .9], torse: [.06, 0], tete: [0, 0, -.12 + Math.sin(t * 3) * .02] }),
  pouce: () => POSES_STATIQUES.pouce,
  facepalm: () => POSES_STATIQUES.facepalm,
  rire: t => ({ bg: [-.3, -.35, -1.2, .7], bd: [-.3, .35, -1.2, -.7], torse: [-.14 + Math.sin(t * 16) * .05, 0], tete: [-.3, 0, 0] }),
  salut: t => ({ bd: [-.1, 2.5, -.4, Math.sin(t * 10) * .5], tete: [0, 0, .1] }),
  // Danse franche et lisible même de dos en partage d'écran : bras levés
  // haut (avant-bras dépliés, visibles par-dessus les épaules), grands
  // rebonds, balancement latéral du corps entier et roulis du torse.
  danse: t => { const s = Math.sin(t * 7.4), c = Math.cos(t * 7.4); return { bg: [-.2 + s * .35, -2.55 - c * .25, -.35, 0], bd: [-.2 - s * .35, 2.55 - c * .25, -.35, 0], torse: [.05, s * .45], tete: [0, -s * .3, s * .2], hg: [-Math.max(0, s) * .65, 0], hd: [-Math.max(0, -s) * .65, 0], kg: Math.max(0, s) * 1.1, kd: Math.max(0, -s) * 1.1, y: Math.abs(c) * .24, bal: s * .16, roulis: s * .22 }; },
  saut: t => ({ bg: [0, -2.7, -.2, 0], bd: [0, 2.7, -.2, 0], y: Math.abs(Math.sin(t * 6)) * .38, kg: .4, kd: .4, hg: [-.2, 0], hd: [-.2, 0] }),
  moonwalk: t => { const s = Math.sin(t * 7); return { hg: [s * .4, 0], hd: [-s * .4, 0], kg: Math.max(0, -s) * .8, kd: Math.max(0, s) * .8, torse: [.22, 0], bg: [.4 * s, -.5, -.9, 0], bd: [-.4 * s, .5, -.9, 0], tete: [.15, 0, 0] }; },
  triste: t => ({ tete: [.5, Math.sin(t * 2) * .12, 0], torse: [.3, 0], bg: [.1, -.05, 0, 0], bd: [.1, .05, 0, 0] }),
  panique: t => ({ bg: [Math.sin(t * 22) * 1.2, -2.2, -.6, 0], bd: [Math.cos(t * 22) * 1.2, 2.2, -.6, 0], hg: [Math.sin(t * 19) * .8, 0], hd: [-Math.sin(t * 19) * .8, 0], kg: .7, kd: .7 }),
  doigt: t => ({ bd: [-1.35, .2, -1.65, Math.sin(t * 14) * .45], bg: [-.3, -.35, -1.2, .7], tete: [0, Math.sin(t * 14) * .18, -.06] }),
  montre: () => POSES_STATIQUES.montre,
  muscles: t => ({ bg: [0, -1.55, -2.1 - Math.sin(t * 9) * .2, 0], bd: [0, 1.55, -2.1 - Math.sin(t * 9) * .2, 0], tete: [-.12, Math.sin(t * 3) * .3, 0], torse: [-.08, 0] }),
  baille: t => ({ bg: [-.2, -2.6, -.5, 0], bd: [-1.9, -.1, -2.1, 0], tete: [-.35, 0, .08], torse: [-.12, 0] }),
  yeux: () => POSES_STATIQUES.yeux,
  talkie: t => ({ bd: [-.75, .1, -2.25, -.2], tete: [.05, -.2, .18], bg: [0, -.2, -.3, 0], torse: [0, Math.sin(t * 2) * .05] }),
  calin: () => POSES_STATIQUES.calin,
  donne: () => POSES_STATIQUES.donne,
  micro: t => ({ bd: [-.95, -.15, -2.05, 0], bg: [-.3, -1.5 + Math.sin(t * 6) * .4, -.6, 0], tete: [-.2, 0, Math.sin(t * 6) * .2], torse: [0, Math.sin(t * 3) * .25], y: Math.abs(Math.sin(t * 6)) * .06 }),
  ivre: t => ({ torse: [Math.sin(t * 2.3) * .25, 0], tete: [.2, 0, Math.sin(t * 3.1) * .4], bg: [0, -.6 - Math.sin(t * 2) * .4, -.3, 0], bd: [0, .6 - Math.sin(t * 2) * .4, -.3, 0], hg: [0, -.15], hd: [0, .15] }),
  supplie: t => ({ bg: [-.95, .25, -1.3, .55], bd: [-.95, -.25, -1.3, -.55], tete: [-.15, 0, Math.sin(t * 3) * .1], torse: [.1, 0] }),
};
const POSES_STATIQUES = {
  stop: Object.freeze({ bd: [-1.55, .1, -.05, 0], bg: [0, -.45, -1.4, .5], torse: [.08, 0], hg: [0, -.08], hd: [0, .08] }),
  ouvre: Object.freeze({ bd: [-.25, 1.35, -.35, 0], bg: [-.3, -.1, -1.3, 1.1], torse: [.28, .15], tete: [.12, .25, 0] }),
  pouce: Object.freeze({ bd: [-1.25, .15, -1.1, 0], tete: [.08, 0, .05] }),
  facepalm: Object.freeze({ bd: [-1.0, -.28, -2.0, 0], tete: [.3, 0, 0], torse: [.12, 0] }),
  montre: Object.freeze({ bg: [-1.0, .25, -1.7, .5], tete: [.35, -.3, 0] }),
  yeux: Object.freeze({ bd: [-1.35, -.45, -2.1, 0], bg: [-1.35, .45, -2.1, 0], tete: [.15, .2, 0] }),
  calin: Object.freeze({ bg: [-1.35, -.55, -.7, .35], bd: [-1.35, .55, -.7, -.35], torse: [.16, 0], tete: [.1, 0, .2] }),
  donne: Object.freeze({ bd: [-1.25, .05, -.35, 0], tete: [.15, 0, 0], torse: [.15, 0] }),
};
const HUMEURS = { neutre: [0, 0, 1, 1], content: [.02, -.12, 1.5, 1], fache: [-.02, .38, 1.1, 1], surpris: [.04, -.05, .7, 3], doute: [0, 0, .8, 1], triste: [.01, -.3, .9, 1] };

/* Danse synchronisée : Marco et l'invité partagent la même phase, donc
   rebonds et bras tombent exactement ensemble. Une seule danse à la fois ;
   à la fin (ou si une nouvelle danse remplace l'ancienne), chacun retrouve
   sa pose, son humeur et sa phase d'avant — sauf si le déroulement du jeu
   a déjà changé sa pose entre-temps (verdict, gag…), qu'on ne pirate pas. */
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

function animerPerso(p, t, dt) {
  const k = 1 - Math.exp(-dt * 11), pose = (POSES[p.cible] || POSES.repos)(t + p.phase), a = p.pose;
  for (const n in BASE) {
    const v = pose[n] !== undefined ? pose[n] : BASE[n];
    if (Array.isArray(v)) { a[n] ||= [...v]; for (let i = 0; i < v.length; i++) a[n][i] += (v[i] - a[n][i]) * k; }
    else { a[n] ??= v; a[n] += (v - a[n]) * k; }
  }
  const resp = Math.sin((t + p.phase) * 2.1);
  p.corps.position.y = a.y; p.corps.position.x = a.bal || 0;
  p.bg.e.rotation.set(a.bg[0], 0, a.bg[1] - resp * .012); p.bg.k.rotation.set(a.bg[2], 0, a.bg[3]);
  p.bd.e.rotation.set(a.bd[0], 0, a.bd[1] + resp * .012); p.bd.k.rotation.set(a.bd[2], 0, a.bd[3]);
  p.torse.rotation.set(a.torse[0], a.torse[1], a.roulis || 0); p.torse.scale.y = 1 + resp * .012;
  p.tete.rotation.set(a.tete[0], a.tete[1] + Math.sin(t * .7 + p.phase) * .06, a.tete[2]);
  p.jg.h.rotation.set(a.hg[0], 0, a.hg[1]); p.jd.h.rotation.set(a.hd[0], 0, a.hd[1]);
  p.jg.g.rotation.x = a.kg; p.jd.g.rotation.x = a.kd;
  // visage
  const h = HUMEURS[p.humeur] || HUMEURS.neutre;
  for (let i = 0; i < 2; i++) {
    const s = p.sourcils[i];
    s.position.y += (.232 + h[0] + (p.humeur === 'doute' && i ? .035 : 0) - s.position.y) * k;
    s.rotation.z += ((i ? 1 : -1) * h[1] - s.rotation.z) * k;
  }
  p.clin -= dt; if (p.clin < -.12) p.clin = rnd(1.5, 5);
  p.yeux[0].scale.y = p.yeux[1].scale.y = p.clin < 0 ? .1 : 1;
  p.bouche.scale.x += (h[2] - p.bouche.scale.x) * k;
  p.bouche.scale.y += ((p.parle > 0 ? 1.2 + Math.abs(Math.sin(t * 17)) * 3 : h[3]) - p.bouche.scale.y) * Math.min(1, k * 2);
  p.parle -= dt;
}

/* ---------- Fusion du décor immobile (moins d'appels graphiques) ---------- */
function fusionner(groupeSource) {
  groupeSource.updateMatrixWorld(true);
  const parMat = new Map();
  groupeSource.traverse(o => { if (o.isMesh) (parMat.get(o.material) || parMat.set(o.material, []).get(o.material)).push(o); });
  const out = new T.Group();
  for (const [m, liste] of parMat) {
    const pos = [], nor = [], uv = [];
    for (const o of liste) {
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array); uv.push(g.attributes.uv.array); g.dispose();
    }
    const colle = a => { const r = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(colle(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(colle(nor), 3)); g.setAttribute('uv', new T.BufferAttribute(colle(uv), 2));
    out.add(new T.Mesh(g, m));
  }
  return out;
}

/* ---------- Scène ---------- */
export function creerScene(canvas) {
  const rendu = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let contextePerdu = false, rechargement = false, bandeauContexte = null;
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); // permet la restauration par le navigateur
    contextePerdu = true;
    if (!bandeauContexte && canvas.parentElement) {
      bandeauContexte = document.createElement('div');
      bandeauContexte.setAttribute('role', 'alert');
      bandeauContexte.style.cssText = 'position:absolute;left:3cqw;right:3cqw;top:34cqh;z-index:9;background:#2a0a3df2;border:2px solid #ff2d95;border-radius:3cqh;padding:1.2cqh 3cqw;text-align:center;font-weight:800;font-size:min(4.2cqw,2.2cqh);color:#fff';
      bandeauContexte.textContent = '⚠️ Image 3D perdue (contexte WebGL). Marco continue en coulisses ; si l’image ne revient pas, recharge la page.';
      const b = document.createElement('button');
      b.textContent = 'Recharger la page';
      b.style.cssText = 'display:block;margin:1cqh auto 0;padding:10px 18px;border:0;border-radius:12px;background:linear-gradient(90deg,#ff2d95,#7c4dff);color:#fff;font-weight:800;font-size:15px';
      b.onclick = () => location.reload();
      bandeauContexte.append(b);
      canvas.parentElement.append(bandeauContexte);
    }
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextePerdu = false;
    if (bandeauContexte) bandeauContexte.firstChild.textContent = 'Image 3D retrouvée : rechargement propre de la page…';
    if (!rechargement) { rechargement = true; setTimeout(() => location.reload(), 600); }
  });
  let ratioMax = ratioMaxPour(canvas.clientWidth, canvas.clientHeight, devicePixelRatio || 1);
  let ratio = Math.min(1.35, ratioMax); // départ prudent, montée si les fps tiennent
  rendu.setPixelRatio(ratio);
  const scene = new T.Scene(); scene.background = new T.Color(0x0a0620); scene.fog = new T.Fog(0x0a0620, 13, 30);
  const camera = new T.PerspectiveCamera(42, 9 / 16, .1, 60);

  scene.add(new T.HemisphereLight(0x9d8cff, 0x2a1030, 1.5));
  const cle = new T.DirectionalLight(0xfff0e0, 1.5); cle.position.set(2, 5, 6); scene.add(cle);
  const rose = new T.PointLight(0xff2d95, 14, 9); rose.position.set(-2.2, 3.2, .4); scene.add(rose);
  const cyan = new T.PointLight(0x1fe0ff, 14, 9); cyan.position.set(2.5, 2.6, .6); scene.add(cyan);
  const interieur = new T.PointLight(0xb026ff, 10, 6); interieur.position.set(0, 2, -1.8); scene.add(interieur);

  const decor = new T.Group();
  const brique = toile(512, 512, (x, w, h) => {
    x.fillStyle = '#1b1030'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { x.fillStyle = `hsl(${265 + Math.random() * 30},40%,${17 + Math.random() * 7}%)`; x.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); }
  });
  brique.wrapS = brique.wrapT = T.RepeatWrapping; brique.repeat.set(2, 2);
  const mur = mat(0xffffff, { map: brique });
  // façade autour de la porte (ouverture de 2 × 3)
  mesh(boite(3.2, 10, .3), mur, -2.6, 5, -1.6, decor); mesh(boite(3.2, 10, .3), mur, 2.6, 5, -1.6, decor);
  mesh(boite(2, 7, .3), mur, 0, 6.5, -1.6, decor);
  const or = mat(0xd9a93a, { emissive: 0x4a3200 });
  mesh(boite(.12, 3.1, .42), or, -1.06, 1.55, -1.55, decor); mesh(boite(.12, 3.1, .42), or, 1.06, 1.55, -1.55, decor); mesh(boite(2.24, .12, .42), or, 0, 3.06, -1.55, decor);
  mesh(boite(2.7, .1, .7), mat(0x3a1150), 0, 3.3, -1.25, decor);
  // fenêtres et immeubles
  const vitre = uni(0x3b2a6e), allumee = uni(0xffc766);
  for (const sx of [-2.55, 2.55]) for (const sy of [4.5, 5.6]) { mesh(boite(.7, .75, .04), or, sx, sy, -1.44, decor); mesh(boite(.6, .65, .04), Math.random() < .5 ? allumee : vitre, sx, sy, -1.42, decor); }
  const nuit = mat(0x140c2e);
  for (let i = 0; i < 8; i++) {
    const x = (i < 4 ? -1 : 1) * rnd(3.4, 5.6), h = rnd(3, 8), z = rnd(-6, -3.4);
    mesh(boite(rnd(1.2, 2), h, 1), nuit, x, h / 2, z, decor);
    for (let k = 0; k < 6; k++) mesh(boite(.14, .2, .02), allumee, x + rnd(-.45, .45), rnd(.8, h - .3), z + .51, decor);
  }
  // sol, tapis, trottoir
  mesh(boite(24, .2, 16), mat(0x171326), 0, -.1, 2, decor);
  mesh(boite(1.7, .02, 6.5), mat(0x9c0f3b), 0, .0, 1.4, decor);
  for (const s of [-.86, .86]) mesh(boite(.05, .025, 6.5), or, s, .002, 1.4, decor);
  for (let i = -8; i <= 8; i++) if (Math.abs(i) > 1) mesh(boite(.02, .005, 16), mat(0x2a2342), i * .9, .003, 2, decor);
  // poteaux et cordons
  const velours = mat(0xc1123f, { emissive: 0x30000a });
  for (const [x, zs] of [[-.95, [-.5, .7]], [.95, [.9, 2.3, 3.7]]]) {
    zs.forEach((z, i) => {
      mesh(cyl(.17, .19, .05), or, x, .03, z, decor); mesh(cyl(.035, .035, .95), or, x, .52, z, decor); mesh(boule(.07, 10), or, x, 1.03, z, decor);
      if (i) {
        const a = zs[i - 1], pts = [new T.Vector3(x, .96, a), new T.Vector3(x, .7, (a + z) / 2), new T.Vector3(x, .96, z)];
        mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(...pts), 10, .032, 6), velours, 0, 0, 0, decor);
      }
    });
  }
  // lampadaires, plantes, enceintes
  for (const x of [-2.35, 2.35]) { mesh(cyl(.05, .07, 3.4), mat(0x2b2940), x, 1.7, -.7, decor); mesh(boule(.14), uni(0xffe2a8), x, 3.5, -.7, decor); }
  for (const x of [-1.5, 1.5]) { mesh(cyl(.2, .15, .4), or, x, .2, -1.15, decor); for (let i = 0; i < 4; i++) mesh(boule(.2 - i * .03, 8), mat(0x1f7a4c), x + rnd(-.05, .05), .55 + i * .22, -1.15, decor); }
  const decorFusionne = fusionner(decor);
  decorFusionne.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); // décor fixe (E26)
  scene.add(decorFusionne);
  lueur(0xffd98a, 1.8, 1.8, -2.35, 3.5, -.6, scene); lueur(0xffd98a, 1.8, 1.8, 2.35, 3.5, -.6, scene);
  // intérieur de la boîte : piste colorée et danseurs en silhouette
  mesh(new T.PlaneGeometry(2.4, 3.4), uni(0x2a0645), 0, 1.6, -3.1, scene);
  const feux = [0xff2d95, 0x1fe0ff, 0xffd23f, 0x8a4bff].map((c, i) => lueur(c, 1.5, 1.5, -0.7 + i * .47, 1.2 + (i % 2), -2.9, scene, .8));
  const ombres = [-.6, 0, .6].map((x, i) => { const g = groupe(x, 0, -2.6 - (i % 2) * .2, scene), m = uni(0x0c0316); mesh(capsule(.17, .6), m, 0, .9, 0, g); mesh(boule(.15, 10), m, 0, 1.58, 0, g); return g; });
  const portes = [-1, 1].map(c => {
    const pivot = groupe(c, 0, -1.55, scene);
    mesh(boite(.99, 3, .09), mat(0x3b0d52), -c * .5, 1.5, 0, pivot);
    mesh(boite(.62, 1.1, .02), mat(0x57157a), -c * .5, 2.05, .055, pivot); mesh(boite(.62, 1, .02), mat(0x57157a), -c * .5, .78, .055, pivot);
    mesh(cyl(.025, .025, .5), or, -c * .9, 1.4, .09, pivot);
    return pivot;
  });
  const lumiereSol = mesh(new T.PlaneGeometry(2, 2.2), uni(0xb026ff, { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, map: halo }), 0, .03, -.7, scene); lumiereSol.rotation.x = -Math.PI / 2;
  const haloEnseigne = lueur(0xff2d95, 4, 1.8, 0, 3.85, -1.3, scene, .35); // halo façade (le nom est en HTML)
  // tubes néon
  const tube = (x, y, c) => { const m = mesh(cyl(.03, .03, 2.6, 6), uni(c), x, y, -1.4, scene); m.matrixAutoUpdate = false; m.updateMatrix(); lueur(c, .55, 3, x, y, -1.35, scene, .55); };
  tube(-1.35, 1.6, 0x1fe0ff); tube(1.35, 1.6, 0xff2d95);
  // étoiles et lune
  const et = new Float32Array(600); for (let i = 0; i < 600; i += 3) { et[i] = rnd(-16, 16); et[i + 1] = rnd(5, 15); et[i + 2] = -12; }
  const geoEt = new T.BufferGeometry(); geoEt.setAttribute('position', new T.BufferAttribute(et, 3));
  scene.add(new T.Points(geoEt, new T.PointsMaterial({ color: 0xcfd6ff, size: .07, fog: false })));
  // faisceaux
  const faisceaux = [[-2.9, 0x1fe0ff], [2.9, 0xff2d95]].map(([x, c]) => {
    const g = new T.ConeGeometry(.9, 9, 14, 1, true); g.translate(0, -4.5, 0);
    const m = mesh(g, uni(c, { transparent: true, opacity: .07, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), x, 7, -2.2, scene);
    return m;
  });
  // confettis
  const NC = 260, confettis = new T.InstancedMesh(new T.PlaneGeometry(.07, .1), uni(0xffffff, { side: T.DoubleSide }), NC);
  const vit = [], teintes = [0xff2d95, 0x1fe0ff, 0xffd23f, 0x8a4bff, 0x3ddc84].map(c => new T.Color(c));
  const rien = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < NC; i++) { confettis.setMatrixAt(i, rien); confettis.setColorAt(i, teintes[i % 5]); vit.push({ p: new T.Vector3(), v: new T.Vector3(), vie: 0, r: rnd(0, 6) }); }
  confettis.frustumCulled = false; scene.add(confettis);
  let suivant = 0;
  function pluie(n, x = 0, y = 2.8, z = 0) {
    for (let i = 0; i < n; i++) { const c = vit[suivant = (suivant + 1) % NC]; c.p.set(x + rnd(-.3, .3), y, z + rnd(-.3, .3)); c.v.set(rnd(-1.8, 1.8), rnd(.5, 3.8), rnd(-1.2, 1.5)); c.vie = rnd(1.8, 3.2); }
  }
  const mtx = new T.Object3D();

  /* ---------- Acteurs ---------- */
  const videur = creerPerso({ peau: 0x8a5634, haut: 0x121218, bas: 0x16161d, large: 1.5, manches: true });
  videur.racine.scale.setScalar(1.22); videur.racine.position.set(.62, 0, -.45); videur.racine.rotation.y = -.35;
  videur.tete.scale.setScalar(1.28);
  let lunettes, dents, joues;
  {
    const t = videur.tete, noirL = uni(0x050507);
    lunettes = groupe(0, 0, 0, t);
    for (const c of [-1, 1]) mesh(boite(.11, .058, .02), noirL, c * .07, .178, .205, lunettes);
    mesh(boite(.05, .014, .02), noirL, 0, .19, .207, lunettes);
    videur.sourcils.forEach(s => { s.scale.set(1.3, 2, 1.4); s.position.z = .2; });
    dents = mesh(boite(.075, .012, .01), uni(0xffffff), 0, .078, .196, t); dents.visible = false;
    joues = [-1, 1].map(c => { const j = mesh(boule(.032, 8), uni(0xff5a6e, { transparent: true, opacity: .75 }), c * .12, .11, .16, t); j.scale.set(1.3, .8, .3); j.visible = false; return j; });
    const barbe = mat(0x1c110b);
    mesh(G.barbe ||= new T.SphereGeometry(.178, 14, 8, 0, Math.PI, 1.9, 1.2), barbe, 0, .15, .02, t);
    mesh(boite(.13, .025, .025), barbe, 0, .098, .19, t);
    mesh(boule(.026, 8), mat(0x222228), .198, .15, .02, t); mesh(cyl(.006, .006, .2, 5), mat(0xdddddd), .19, .03, -.01, t);
    const v = videur.torse;
    mesh(boite(.1, .28, .02), uni(0xf2f2f2), 0, .34, .222, v);
    mesh(boite(.045, .25, .022), uni(0xc1123f), 0, .31, .226, v);
    const badge = mesh(new T.PlaneGeometry(.18, .07), uni(0xffffff, { map: toile(256, 96, x => { x.fillStyle = '#ffd23f'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#111'; x.font = '900 60px system-ui'; x.textAlign = 'center'; x.fillText('MARCO', 128, 70); }) }), -.17, .4, .212, v); badge.rotation.y = -.3;
    mesh(G.chaine ||= new T.TorusGeometry(.1, .012, 6, 18), or, 0, .52, .06, v).rotation.x = 1.25;
  }
  videur.cible = 'crois'; scene.add(videur.racine);

  const PLACE = [-.42, -.05];
  const FILE = [[-1.0, .6], [-1.15, 0], [-1.05, -.6], [-.45, 1.0], [-.4, 1.6]]; // dans le champ portrait, le long du cordon
  const acteurs = new Set(), taches = new Set();
  let generationScene = 0; // annulation Passer/Vider

  function etiquette(nom) {
    const graphemes = typeof Intl !== 'undefined' && Intl.Segmenter
      ? [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(nom)].map(x => x.segment)
      : Array.from(nom);
    const court = graphemes.length > 14 ? graphemes.slice(0, 13).join('') + '…' : nom;
    const t = toile(512, 128, x => {
      x.font = '800 64px system-ui, sans-serif'; const w = Math.min(496, x.measureText(court).width + 56);
      x.fillStyle = 'rgba(12,6,30,.88)'; x.beginPath(); if (x.roundRect) x.roundRect((512 - w) / 2, 14, w, 100, 50); else x.rect((512 - w) / 2, 14, w, 100); x.fill();
      x.strokeStyle = 'rgba(31,224,255,.8)'; x.lineWidth = 6; x.stroke();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      if ('direction' in x) x.direction = 'auto';
      x.fillText(court, 256, 66, 464);
    });
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
    s.scale.set(.9, .225, 1); s.position.y = 1.86; s.renderOrder = 5; return s;
  }
  function arrivant(nom, depuis = [-2.9, 2.2]) {
    const a = apparence(nom), p = creerPerso(a);
    p.racine.scale.setScalar(a.taille); p.etiq = etiquette(nom); p.racine.add(p.etiq);
    p.racine.position.set(depuis[0], 0, depuis[1]); p.racine.rotation.y = 2; scene.add(p.racine); acteurs.add(p);
    return p;
  }
  function retirer(p) {
    if (!acteurs.delete(p)) return;
    scene.remove(p.racine); p.etiq.material.map.dispose(); p.etiq.material.dispose();
  }
  // tâche animée : f(progression 0..1, temps) pendant d secondes
  const anime = (d, f) => new Promise(fin => taches.add({ t: 0, d: Number.isFinite(d) && d > 0 ? d : 0, f, fin }));
  const attendre = d => anime(d, () => {});
  const lisse = x => x * x * (3 - 2 * x);
  const tourner = (o, angle, k) => { let d = angle - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * k; };
  async function aller(p, x, z, vitesse = 1.6, pose = 'marche', face = null) {
    const x0 = p.racine.position.x, z0 = p.racine.position.z, dist = Math.hypot(x - x0, z - z0);
    const jeton = p.jeton = (p.jeton || 0) + 1;
    if (dist > .04) {
      p.cible = pose;
      const cap = Math.atan2(x - x0, z - z0) + (pose === 'moonwalk' ? Math.PI : 0);
      await anime(dist / vitesse, k => { if (p.jeton !== jeton) return; p.racine.position.x = x0 + (x - x0) * k; p.racine.position.z = z0 + (z - z0) * k; tourner(p.racine, cap, .2); });
    }
    if (p.jeton !== jeton) return;
    p.cible = 'repos';
    if (face !== null) await anime(.18, () => tourner(p.racine, face, .3));
  }

  const faceVideur = 1.05, porteOuverte = { v: 0 };
  let secousse = 0, fete = 0;
  const gestionDanse = creerGestionDanse();
  const api = {
    arrivant, retirer, aller, attendre, anime, pluie,
    placer(p, i, vitesse) { const [x, z] = FILE[Math.min(i, FILE.length - 1)]; return aller(p, x, z, vitesse, 'marche', 2.5); },
    async presenter(p, vitesse = 1) { videur.cible = 'crois'; videur.humeur = 'neutre'; await aller(p, ...PLACE, 1.5 * vitesse, 'marche', faceVideur * .55); },
    reflechir(p) { videur.cible = 'reflechit'; videur.humeur = 'doute'; if (p) p.cible = 'repos'; },
    parler(duree) { videur.parle = duree; },
    async accepter(p, style, vip) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cible = 'pouce'; videur.humeur = 'content'; p.humeur = 'content';
      await attendre(.45); if (perdu()) return;
      videur.cible = 'ouvre'; porteOuverte.v = 1; pluie(vip ? 140 : 40, -.2, 2.6, .2);
      const geste = ['danse', 'saut', 'danse', 'moonwalk'][style % 4];
      if (geste !== 'moonwalk') { p.cible = geste; await anime(.9, () => tourner(p.racine, 0, .15)); if (perdu()) return; }
      await aller(p, -.15, -.6, geste === 'moonwalk' ? 1 : 1.7, geste === 'moonwalk' ? 'moonwalk' : 'marche');
      if (perdu()) return;
      await aller(p, 0, -2.2, 2, geste === 'moonwalk' ? 'moonwalk' : 'danse');
      if (perdu()) return;
      retirer(p); porteOuverte.v = 0; videur.cible = 'crois'; videur.humeur = 'neutre';
    },
    async refuser(p, style) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cible = 'stop'; videur.humeur = 'fache'; p.humeur = 'surpris'; secousse = .35;
      await attendre(.5); if (perdu()) return;
      videur.cible = 'doigt'; await attendre(.6); if (perdu()) return; videur.cible = 'stop';
      const x = p.racine.position.x, z = p.racine.position.z;
      switch (style % 4) {
        case 0: // vol plané
          p.humeur = 'surpris'; p.cible = 'panique'; secousse = .45; lueur2(x, 1.2, z + .2);
          await anime(1.1, k => { p.racine.position.set(x - k * 3.6, Math.sin(k * Math.PI) * 1.9, z + k * 1.2); p.racine.rotation.z = k * 9; }); if (perdu()) return;
          break;
        case 1: // trappe
          videur.cible = 'rire'; videur.humeur = 'content'; trappe.position.set(x, .015, z); trappe.visible = true; p.cible = 'panique';
          await attendre(.35);
          await anime(.6, k => { p.racine.position.y = -k * k * 2.6; p.racine.scale.setScalar(Math.max(.05, 1 - k * .7)); });
          trappe.visible = false; if (perdu()) return; break;
        case 2: // demi-tour dépité
          videur.cible = 'non'; p.humeur = 'triste'; p.cible = 'triste';
          await attendre(1.1); if (perdu()) return; videur.cible = 'crois';
          await aller(p, -2.9, z + 1.4, 1.2, 'marche'); break;
        default: // supplie puis repart en courant
          p.humeur = 'triste'; p.cible = 'supplie'; videur.cible = 'non';
          await attendre(1.3); if (perdu()) return; videur.cible = 'facepalm';
          await aller(p, -3.1, z + .4, 3.6, 'panique');
      }
      retirer(p); videur.cible = 'crois'; videur.humeur = 'neutre';
    },
    async demanderPreuve(p) {
      videur.cible = 'preuve'; videur.humeur = 'doute'; p.humeur = 'surpris';
      await attendre(1.6);
      videur.cible = 'crois'; videur.humeur = 'neutre'; // pas de pose résiduelle
    },
    emote(pose, humeur, d) { const g = generationScene; videur.cible = pose; videur.humeur = humeur; return attendre(d).then(() => { if (g === generationScene && videur.cible === pose) { videur.cible = 'crois'; videur.humeur = 'neutre'; } }); },
    feteGenerale(d = 5) { fete = d; },
    // Marco danse avec les invités donnés, en rythme, puis tout le monde
    // retrouve sa pose. Notes et confettis légers, sans bloquer la file.
    danserAvec(persos = [], duree = 5) {
      const n = gestionDanse.lancer([videur, ...(persos || [])], duree);
      if (n) { envol('🎶', 7, 0, 1.9, .4, 1.2); pluie(24, 0, 3, .4); }
      return n;
    },
    get fps() { return fps; }, get ratio() { return ratio; }, get contextePerdu() { return contextePerdu; }, videur,
    portes(ouvert) { porteOuverte.v = ouvert ? 1 : 0; },
    infos: () => ({ appels: rendu.info.render.calls, triangles: rendu.info.render.triangles }),
  };
  const trappe = mesh(new T.CircleGeometry(.45, 24), uni(0x000000), 0, .015, 0, scene); trappe.rotation.x = -Math.PI / 2; trappe.visible = false;
  const flash = lueur(0xffffff, 1.6, 1.6, 0, 0, 0, scene, 0);
  function lueur2(x, y, z) { flash.position.set(x, y, z); flash.material.opacity = 1; }

  /* ---------- Émojis volants, accessoires, gags ---------- */
  const emojis = {};
  const textureEmoji = e => emojis[e] ||= toile(128, 128, x => { x.font = '96px system-ui, "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, 70); });
  function emoji(e, x, y, z, taille = .4) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: textureEmoji(e), transparent: true, depthTest: false }));
    s.scale.set(taille, taille, 1); s.position.set(x, y, z); s.renderOrder = 8; scene.add(s); return s;
  }
  const jeter = s => { scene.remove(s); s.material.dispose(); };
  function envol(e, n, x, y, z, etale = .5, duree = 1.5, taille = .32) {
    for (let i = 0; i < n; i++) {
      const s = emoji(e, x, y, z, taille), dx = rnd(-etale, etale), dy = rnd(.4, 1.3), retard = i / n * .35;
      anime(duree, k => { const q = Math.max(0, (k - retard) / (1 - retard)); s.visible = q > 0; s.position.set(x + dx * q, y + dy * q, z); s.material.opacity = Math.min(1, (1 - q) * 3); }).then(() => jeter(s));
    }
  }
  function reaction(e, d = 1.6) {
    const s = emoji(e, 1.3, 2.3, -.1, .1);
    anime(d, k => { const t2 = k * d; s.scale.setScalar(Math.min(1, t2 * 5) * (.55 + Math.sin(t2 * 12) * .03)); s.material.opacity = Math.min(1, (1 - k) * 6); }).then(() => jeter(s));
  }
  function animal(genre) {
    const g = new T.Group(), poney = genre === 'poney', m = mat(poney ? 0xff8fc7 : 0xb98050), f = mat(poney ? 0x8a4bff : 0x5a3820);
    mesh(capsule(.17, .32), m, 0, .42, 0, g).rotation.x = Math.PI / 2;
    mesh(boule(.17), m, 0, .66, .34, g); mesh(boite(.13, .1, .16), m, 0, .62, .5, g); mesh(boule(.04, 8), M.noir, 0, .65, .59, g);
    for (const c of [-1, 1]) { mesh(boule(.028, 8), M.noir, c * .075, .71, .48, g); mesh(G.oreille ||= new T.ConeGeometry(.055, .16, 6), f, c * .11, .83, .32, g); for (const z of [-.2, .2]) mesh(cyl(.045, .04, .3, 8), m, c * .11, .15, z, g); }
    mesh(capsule(.035, .18), f, 0, .6, -.36, g).rotation.x = -.8;
    if (poney) { mesh(boite(.06, .28, .1), f, 0, .72, .21, g); mesh(G.corne ||= new T.ConeGeometry(.035, .2, 8), mat(0xffd23f), 0, .9, .38, g); g.scale.setScalar(1.15); }
    scene.add(g); return g;
  }
  function tenue(p, genre) {
    if (genre === 'pantalon') {
      const peau = p.tete.children[0].material;
      for (const j of [p.jg, p.jd]) { j.h.children[0].material = peau; j.g.children[0].material = peau; }
      p.bassin.children[0].material = mat(0xff4d7d);
      for (const x of [-.1, .1]) mesh(boule(.022, 6), M.blanc, x, 0, .12, p.bassin);
    } else if (genre === 'pyjama') {
      const bleu = mat(0x8fc3ff), clair = mat(0xffffff);
      for (const j of [p.jg, p.jd]) { j.h.children[0].material = bleu; j.g.children[0].material = bleu; }
      p.bassin.children[0].material = bleu; p.torse.children[0].material = bleu;
      const bonnet = mesh(G.bonnet ||= new T.ConeGeometry(.2, .36, 10), bleu, .03, .46, -.02, p.tete); bonnet.rotation.z = -.35; mesh(boule(.055, 8), clair, .1, .63, -.02, p.tete);
    }
  }
  // Scène jouée par Marco (et le visiteur) avant le verdict
  async function gag(p, nom) {
    const g = generationScene, perdu = () => g !== generationScene;
    const v = p.racine.position, x = v.x, z = v.z;
    switch (nom) {
      case 'chante': videur.cible = 'micro'; p.cible = 'micro'; videur.humeur = 'content'; envol('🎵', 6, .6, 2.2, .2); envol('🎶', 5, x, 1.8, z + .2); await attendre(1.7); if (perdu()) return; videur.cible = 'yeux'; videur.humeur = 'fache'; reaction('🙉'); await attendre(.7); if (perdu()) return; break;
      case 'danse': videur.cible = 'danse'; p.cible = 'danse'; videur.humeur = 'content'; envol('🎶', 7, 0, 1.8, .4, 1.2); await attendre(1.7); if (perdu()) return; break;
      case 'pantalon': tenue(p, 'pantalon'); videur.cible = 'yeux'; videur.humeur = 'surpris'; p.cible = 'supplie'; reaction('🙈'); await attendre(1.5); if (perdu()) return; break;
      case 'pyjama': tenue(p, 'pyjama'); videur.cible = 'baille'; videur.humeur = 'doute'; envol('💤', 5, x, 1.9, z + .2); reaction('🥱'); await attendre(1.6); if (perdu()) return; break;
      case 'bagarre': videur.cible = 'muscles'; videur.humeur = 'fache'; secousse = .5; reaction('💪'); p.humeur = 'surpris'; await attendre(.7); if (perdu()) return; p.cible = 'panique'; envol('💥', 4, 0, 1.7, .5); await attendre(.9); if (perdu()) return; break;
      case 'arme': videur.cible = 'talkie'; videur.humeur = 'surpris'; reaction('🚨'); envol('🚨', 4, 0, 2.6, .2, 1.4); secousse = .5; p.cible = 'panique'; await attendre(1.6); if (perdu()) return; break;
      case 'insulte': videur.cible = 'muscles'; videur.humeur = 'fache'; reaction('🤬'); secousse = .45; await attendre(1.4); if (perdu()) return; break;
      case 'ivre': p.cible = 'ivre'; videur.cible = 'reflechit'; videur.humeur = 'doute'; envol('💫', 6, x, 1.8, z + .2, .4, 1.8); envol('🫧', 4, x + .2, 1.5, z + .2); reaction('🥴'); await attendre(1.8); if (perdu()) return; break;
      case 'argent': p.cible = 'donne'; envol('💸', 10, x + .2, 1.5, z + .3, 1, 1.7); videur.cible = 'reflechit'; videur.humeur = 'surpris'; reaction('🤑'); await attendre(1.1); if (perdu()) return; videur.cible = 'non'; videur.humeur = 'neutre'; await attendre(.8); if (perdu()) return; break;
      case 'animal': {
        const bete = animal(Math.random() < .35 ? 'poney' : 'chien'); bete.position.set(-2.6, 0, z + .5); bete.rotation.y = Math.PI / 2;
        await anime(.7, k => { bete.position.x = -2.6 + k * (x + 2.6 + .5); if (perdu()) return; bete.position.y = Math.abs(Math.sin(k * 16)) * .14; });
        bete.rotation.y = .2; videur.cible = 'calin'; videur.humeur = 'content'; reaction('🥰'); envol('❤️', 6, x + .5, 1.1, z + .6); await anime(1.1, k => bete.position.y = Math.abs(Math.sin(k * 12)) * .1); if (perdu()) return;
        anime(1, k => { bete.position.x = x + .5 - k * 4; bete.rotation.y = -Math.PI / 2; }).then(() => scene.remove(bete)); break; }
      case 'dj': videur.cible = 'talkie'; videur.humeur = 'doute'; envol('📻', 2, .5, 2.3, .2, .2); await attendre(.9); if (perdu()) return; envol('🎧', 4, -.2, 2.2, -.4); reaction('🤔'); await attendre(.9); if (perdu()) return; break;
      case 'titre': videur.cible = 'ouvre'; videur.humeur = 'content'; reaction('🤩'); await attendre(.8); if (perdu()) return; videur.cible = 'rire'; reaction('😂'); envol('👑', 3, x, 1.9, z + .2); await attendre(1.1); if (perdu()) return; break;
      case 'compliment': videur.cible = 'muscles'; videur.humeur = 'content'; reaction('😊'); envol('✨', 8, .6, 2, .2); joues.forEach(j => j.visible = true); await attendre(1.6); if (perdu()) return; joues.forEach(j => j.visible = false); break;
      case 'mineur': videur.cible = 'donne'; videur.humeur = 'content'; { const s = emoji('🍭', .15, 1.75, .3, .45); await attendre(1.2); if (perdu()) return; await anime(.4, k => s.position.set(.15 + (x - .15) * k, 1.75 - .35 * k, .3 + (z - .3) * k)); if (perdu()) return; jeter(s); } p.humeur = 'triste'; p.cible = 'triste'; await attendre(.5); if (perdu()) return; break;
      case 'triste': videur.cible = 'calin'; videur.humeur = 'triste'; p.humeur = 'triste'; p.cible = 'triste'; reaction('🥹'); envol('💧', 6, x, 1.7, z + .2, .3); await attendre(.8); if (perdu()) return; envol('❤️', 6, 0, 1.6, .5); await attendre(.9); if (perdu()) return; break;
      case 'anniv': videur.cible = 'danse'; videur.humeur = 'content'; p.cible = 'saut'; { const s = emoji('🎂', 0, 1.3, .9, .6); envol('🎈', 8, 0, 1.2, .5, 1.3, 2); pluie(90, -.1, 3, .4); await attendre(1.8); if (perdu()) return; jeter(s); } break;
      case 'mystere': videur.cible = 'reflechit'; videur.humeur = 'doute'; envol('❓', 6, .7, 2.4, .1); reaction('🤨'); await attendre(1.4); if (perdu()) return; break;
      default: return;
    }
    videur.cible = 'crois'; videur.humeur = 'neutre'; p.cible = 'repos'; // reset après gag (E16)
  }
  // Petits tics quand personne n'attend
  function tic(genre) {
    const d = { montre: ['montre', 'doute', '⌚'], muscles: ['muscles', 'content', '💪'], baille: ['baille', 'neutre', '🥱'], danse: ['danse', 'content', '🕺'], lunettes: ['salut', 'surpris', '😎'] }[genre];
    videur.cible = d[0]; videur.humeur = d[1]; reaction(d[2], 1.8);
    const g = generationScene;
    return attendre(1.9).then(() => { if (g === generationScene && videur.cible === d[0]) { videur.cible = 'crois'; videur.humeur = 'neutre'; } });
  }
  async function benne(p) {
    const gen = generationScene, perdu = () => gen !== generationScene;
    videur.cible = 'stop'; videur.humeur = 'fache'; p.humeur = 'surpris'; secousse = .4;
    const g = groupe(-.78, -1.4, 1.1, scene), vert = mat(0x2f8f5b), fonce = mat(0x1d5c3a);
    mesh(boite(.85, .65, .6), vert, 0, .33, 0, g); mesh(boite(.92, .07, .66), fonce, 0, .67, 0, g);
    const couv = groupe(0, .72, -.33, g); mesh(boite(.9, .05, .66), fonce, 0, 0, .33, couv); couv.rotation.x = -1.9;
    const eti = emoji('🗑️', -.78, .4, 1.45, .35);
    await anime(.4, k => g.position.y = -1.4 + 1.4 * k); if (perdu()) return;
    videur.cible = 'donne'; p.cible = 'panique';
    const x = p.racine.position.x, z = p.racine.position.z;
    await anime(.9, k => { p.racine.position.set(x + (-.78 - x) * k, Math.sin(k * Math.PI) * 1.8 + k * .25, z + (1.1 - z) * k); if (perdu()) return; p.racine.rotation.z = k * Math.PI * 2; });
    await anime(.3, k => { p.racine.position.y = .25 - k * .5; p.racine.scale.setScalar(Math.max(.05, 1 - k)); });
    await anime(.18, k => couv.rotation.x = -1.9 * (1 - k)); if (perdu()) return; secousse = .45; envol('🍌', 3, -.78, .8, 1.3); envol('💨', 3, -.78, .7, 1.3);
    videur.cible = 'rire'; videur.humeur = 'content'; reaction('😂');
    await attendre(.9); if (perdu()) return; await anime(.35, k => g.position.y = -1.6 * k); if (perdu()) return; scene.remove(g); jeter(eti);
  }
  let plan = 0, planVise = 0;
  Object.assign(api, {
    gag, tic,
    zoom(on) { planVise = on ? 1 : 0; },
    async jeter(p) { await benne(p); retirer(p); videur.cible = 'crois'; videur.humeur = 'neutre'; },
  });

  const descente = .09; // scène abaissée pour laisser la place aux bandeaux
  /* ---------- Effets : marquage du visiteur, cadeaux ---------- */
  const projecteur = (() => {
    const g = new T.ConeGeometry(.55, 3.4, 18, 1, true); g.translate(0, -1.7, 0);
    const m = new T.Mesh(g, uni(0xffffff, { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    m.position.y = 3.4; m.visible = false; scene.add(m); return m;
  })();
  const anneaux = [0, 1].map(() => { const a = new T.Mesh(new T.RingGeometry(.36, .46, 32), uni(0xffffff, { transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })); a.rotation.x = -Math.PI / 2; a.visible = false; scene.add(a); return a; });
  let jetonMarquage = 0, jetonDisco = 0;
  function marquer(p, genre) {
    if (!p) return;
    const jeton = ++jetonMarquage;
    const c = { oui: 0x3ddc84, non: 0xff3355, preuve: 0xffd23f }[genre], x = p.racine.position.x, z = p.racine.position.z;
    projecteur.visible = true; projecteur.position.x = x; projecteur.position.z = z; projecteur.material.color.set(c);
    anime(genre === 'preuve' ? 2 : 1.2, k => { if (jeton === jetonMarquage) projecteur.material.opacity = .3 * Math.min(1, k * 8, (1 - k) * 4); })
      .then(() => { if (jeton === jetonMarquage) projecteur.visible = false; });
    anneaux.forEach((a, i) => { a.visible = true; a.material.color.set(c); a.position.set(x, .03 + i * .003, z);
      anime(.9 + i * .35, k => { if (jeton !== jetonMarquage) return; const q = Math.max(0, k * 1.3 - i * .3); a.scale.setScalar(1 + q * 2.2); a.material.opacity = Math.max(0, .9 - q); })
        .then(() => { if (jeton === jetonMarquage) a.visible = false; }); });
    envol({ oui: '✨', non: '❌', preuve: '❓' }[genre], genre === 'preuve' ? 6 : 4, x, 1.75, z + .25, .45, genre === 'preuve' ? 1.8 : 1.1, .3);
  }
  const bouleDisco = new T.Mesh(new T.IcosahedronGeometry(.34, 1), new T.MeshPhongMaterial({ color: 0xdfe6ff, emissive: 0x39406a, shininess: 120, flatShading: true }));
  bouleDisco.visible = false; scene.add(bouleDisco);
  const feu = (x, y) => { lueur2(x, y, .3); for (let i = 0; i < 34; i++) { const c = vit[suivant = (suivant + 1) % NC]; const a = rnd(0, 6.28), f = rnd(.8, 2.6); c.p.set(x, y, .3); c.v.set(Math.cos(a) * f, Math.sin(a) * f + 1, rnd(-.5, .5)); c.vie = rnd(.9, 1.7); } };
  function effetCadeau(niveau) {
    if (niveau === 1) { envol('🌹', 5, -.2, 1.1, .7, 1, 1.6, .34); envol('💖', 6, .6, 1.6, .2, .8, 1.6, .28); return; }
    if (niveau === 2) { const g = generationScene; envol('🪙', 14, 0, 1, .8, 1.5, 2, .28); [[-1, 2.5], [1.1, 2.2], [0, 2.9]].forEach(([x, y], i) => attendre(i * .35).then(() => { if (g === generationScene) feu(x, y); })); return; }
    { const g = generationScene; [0, 1, 2, 3, 4, 5, 6, 7].forEach(i => attendre(i * .5).then(() => { if (g === generationScene) feu(rnd(-1.3, 1.3), rnd(1.6, 3)); })); }
    envol('👑', 6, 0, 1.2, .9, 1.5, 2.2, .4); secousse = .6;
    bouleDisco.visible = true;
    const jeton = ++jetonDisco;
    anime(5.5, (k, t2) => { if (jeton !== jetonDisco) return; bouleDisco.position.set(-.95, 2.2 + Math.max(0, 1 - k * 7) * 1.6 + Math.max(0, k * 7 - 6) * 1.6, -.6); bouleDisco.rotation.y = t2 * 3; })
      .then(() => { if (jeton === jetonDisco) bouleDisco.visible = false; });
  }
  Object.assign(api, { marquer, effetCadeau,
    // Passer/Vider : toutes les animations en cours sont résolues et
    // Marco/portes/effets reviennent au repos, sans pirater la suite.
    annuler() {
      generationScene++;
      gestionDanse.arreter();
      for (const x of [...taches]) { taches.delete(x); x.fin(); }
      for (const p of acteurs) p.jeton = (p.jeton || 0) + 1;
      videur.cible = 'crois'; videur.humeur = 'neutre'; videur.parle = 0;
      porteOuverte.v = 0; fete = 0; secousse = 0; planVise = 0;
      trappe.visible = false; bouleDisco.visible = false; jetonMarquage++; jetonDisco++;
      projecteur.visible = false; anneaux.forEach(a => a.visible = false);
    } });

  let dernierW = 0, dernierH = 0, dernierRatio = 0;
  function taille() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    ratioMax = ratioMaxPour(w, h, devicePixelRatio || 1);
    if (ratio > ratioMax) ratio = ratioMax;
    if (w !== dernierW || h !== dernierH || ratio !== dernierRatio) { // setSize seulement si changé (E26)
      dernierW = w; dernierH = h; dernierRatio = ratio;
      rendu.setPixelRatio(ratio);
      rendu.setSize(w, h, false); camera.aspect = w / h;
      camera.setViewOffset(w, h, 0, -descente * h, w, h);
      camera.updateProjectionMatrix();
    }
  }
  addEventListener('resize', taille); taille();

  let t = 0, avant = performance.now(), fps = 60, mesure = 0, images = 0, etatQualite = { rapides: 0, repos: 0 };
  document.addEventListener('visibilitychange', () => { // retour d'arrière-plan : mesure repart à zéro (E27)
    avant = performance.now(); mesure = 0; images = 0; etatQualite = { rapides: 0, repos: 0 };
  });
  function boucle(maintenant) {
    requestAnimationFrame(boucle);
    const brut = (maintenant - avant) / 1000, dt = Math.min(brut, .1); avant = maintenant; t += dt;
    if (brut <= .5) { images++; mesure += brut; } // frame d'arrière-plan ignorée, pas de chute de résolution
    if (mesure > 1.5) { // qualité adaptative avec hystérésis
      fps = images / mesure; images = 0; mesure = 0;
      const avantRatio = ratio;
      etatQualite = qualiteSuivante(ratio, fps, ratioMax, etatQualite);
      ratio = etatQualite.ratio;
      if (ratio !== avantRatio) taille();
    }
    for (const x of [...taches]) {
      x.t += dt; const k = x.d > 0 ? Math.min(1, x.t / x.d) : 1;
      try { x.f(lisse(k), t); } catch { taches.delete(x); x.fin(); continue; } // une tâche qui lève ne fige plus la scène
      if (k >= 1) { taches.delete(x); x.fin(); }
    }
    try { animerPerso(videur, t, dt); } catch {}
    for (const p of acteurs) { try { animerPerso(p, t, dt); } catch {} }
    const temps = t * 2.07; // environ 124 battements par minute
    const beat = Math.pow(1 - (temps % 1), 3);
    // au repos, Marco se balance, hoche la tête en rythme, tape du pied et surveille la rue
    const repos = videur.cible === 'crois' ? 1 : 0;
    videur.racine.position.x = .62 + Math.sin(t * .9) * .045 * repos;
    videur.racine.rotation.y = -.35 + Math.sin(t * .43) * .14 * repos;
    videur.tete.rotation.x += beat * .09 * repos;
    videur.tete.rotation.y += Math.sin(t * .55) * Math.abs(Math.sin(t * .21)) * .55 * repos;
    videur.jd.g.rotation.x += beat * .16 * repos;
    fete = Math.max(0, fete - dt);
    portes.forEach((p, i) => p.rotation.y += ((i ? 1 : -1) * porteOuverte.v * 1.7 - p.rotation.y) * Math.min(1, dt * 7));
    lumiereSol.material.opacity += (porteOuverte.v * .8 - lumiereSol.material.opacity) * dt * 6;
    interieur.intensity = 7 + beat * 9 + porteOuverte.v * 18;
    rose.intensity = 10 + beat * 7; cyan.intensity = 16 - beat * 6;
    haloEnseigne.material.opacity = .25 + beat * .2;
    feux.forEach((f, i) => { f.material.opacity = .35 + .55 * Math.abs(Math.sin(t * 3.1 + i * 1.7)); f.position.x = Math.sin(t * 1.3 + i * 2) * .75; });
    ombres.forEach((o, i) => { o.position.y = Math.abs(Math.sin(temps * Math.PI + i)) * .14; o.rotation.z = Math.sin(t * 3 + i) * .12; });
    faisceaux.forEach((f, i) => { f.rotation.z = (i ? -1 : 1) * (.25 + Math.sin(t * (fete ? 3.5 : .7) + i) * .35); f.material.opacity = fete ? .18 : .06 + beat * .03; });
    if (fete && Math.random() < dt * 14) pluie(14, rnd(-1.8, 1.8), 3.8, rnd(-.5, 1.5));
    flash.material.opacity = Math.max(0, flash.material.opacity - dt * 3.5);
    vit.forEach((c, i) => {
      if (c.vie <= 0) return;
      c.vie -= dt; c.v.y -= 4.2 * dt; c.v.multiplyScalar(1 - dt * .9); c.p.addScaledVector(c.v, dt); if (c.p.y < .03) { c.p.y = .03; c.v.set(0, 0, 0); }
      mtx.position.copy(c.p); mtx.rotation.set(t * 6 + c.r, t * 4 + c.r, c.r); mtx.scale.setScalar(c.vie > 0 ? 1 : 0); mtx.updateMatrix(); confettis.setMatrixAt(i, mtx.matrix); confettis.instanceMatrix.needsUpdate = true;
    });
    // caméra : cadrage vertical avec léger balancement
    const etroit = Math.max(1, (9 / 16) / camera.aspect);
    secousse = Math.max(0, secousse - dt);
    plan += (planVise - plan) * (1 - Math.exp(-dt * 6));
    camera.position.set(Math.sin(t * .23) * .22 * (1 - plan) + .2 * plan + (Math.random() - .5) * secousse * .14, 2.25 + Math.sin(t * .31) * .06 + (Math.random() - .5) * secousse * .14, (7.4 - 2.3 * plan) * etroit);
    camera.lookAt(.2 + .06 * plan, 1.82 + .14 * plan, -.2);
    // visage de Marco : lunettes qui glissent, sourire
    const surpris = videur.humeur === 'surpris';
    lunettes.position.y += ((surpris ? -.075 : 0) - lunettes.position.y) * Math.min(1, dt * 14);
    if (surpris) videur.yeux.forEach(y => y.scale.set(1.6, 1.6, 1)); else videur.yeux.forEach(y => y.scale.x = y.scale.z = 1);
    dents.visible = videur.humeur === 'content';
    if (!contextePerdu) { try { rendu.render(scene, camera); } catch {} }
  }
  requestAnimationFrame(boucle);
  return api;
}
