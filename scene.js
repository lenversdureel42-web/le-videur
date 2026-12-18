// Décor 3D, personnages et animations (three.js, sans fichiers 3D externes).
// Proposition 3 « Marco gros plan » : Marco star à gauche, club doré/magenta
// en profondeur à droite, porte vitrée entrouverte, file à droite.
// Cible iPhone plein écran 9:16 en long live (partage d'écran TikTok).
import * as T from './three.module.min.js';
export const VERSION_SCENE = 10; // aligné sur l'import scene.js?v=10 de jeu.js

const rnd = (a, b) => a + Math.random() * (b - a);
const G = {}; // géométries partagées
const boite = (w, h, d) => G[`b${w},${h},${d}`] ||= new T.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 10) => G[`c${r1},${r2},${h},${s}`] ||= new T.CylinderGeometry(r1, r2, h, s);
const boule = (r, s = 14) => G[`s${r},${s}`] ||= new T.SphereGeometry(r, s, Math.max(8, s - 4));
const capsule = (r, l) => G[`k${r},${l}`] ||= new T.CapsuleGeometry(r, l, 3, 10);
const M = {};
// Phong partout (reflets spéculaires bon marché sur iPhone) ; Standard réservé
// à quelques surfaces héros (or, verre, sol mouillé, costume de Marco).
const mat = (c, o) => o ? new T.MeshPhongMaterial({ color: c, shininess: 16, specular: 0x222233, ...o }) : (M[c] ||= new T.MeshPhongMaterial({ color: c, shininess: 16, specular: 0x222233 }));
const matStd = (c, roughness = .5, metalness = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness, metalness, ...o });
const uni = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
const tore = (r, t, arc = Math.PI * 2) => G[`t${r},${t},${arc}`] ||= new T.TorusGeometry(r, t, 10, 26, arc);
const cone = (r, h, seg = 10) => G[`n${r},${h},${seg}`] ||= new T.ConeGeometry(r, h, seg);
function mesh(geo, m, x = 0, y = 0, z = 0, parent) {
  const o = new T.Mesh(geo, m); o.position.set(x, y, z); if (parent) parent.add(o); return o;
}
function groupe(x = 0, y = 0, z = 0, parent) { const g = new T.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }

/* Qualité d'image adaptative : on vise la netteté maximale iPhone (DPR jusqu'à 3, budget 4,2 Mpx) sans
   dépasser un budget de pixels, puis on monte/descend selon les fps avec
   hystérésis (seuils distincts, 2 fenêtres rapides, repos après changement)
   pour éviter les oscillations sur tablette. */
export function ratioMaxPour(largeur, hauteur, dpr = 1) {
  const pixels = Math.max(1, (largeur || 0) * (hauteur || 0));
  const plafondPixels = Math.sqrt(4200000 / pixels);
  return Math.round(Math.max(.85, Math.min(dpr || 1, 3, plafondPixels)) * 100) / 100;
}
export function qualiteSuivante(ratio, fps, ratioMax, etat = {}) {
  const rapides = etat.rapides || 0, repos = etat.repos || 0;
  const borne = v => Math.round(Math.max(.85, Math.min(ratioMax, v)) * 100) / 100;
  if (repos > 0) return { ratio: borne(ratio), rapides: 0, repos: repos - 1 };
  if (fps < 45 && ratio > .85) return { ratio: borne(ratio - (fps < 28 ? .4 : .2)), rapides: 0, repos: 1 }; // chute franche = descente double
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
  const l = o.large || 1, det = !!o.detaille;
  const peau = det ? matStd(o.peau, .55, 0) : mat(o.peau);
  const haut = det ? matStd(o.haut, .62, .05) : mat(o.haut);
  const bas = det ? matStd(o.bas, .7, 0) : mat(o.bas);
  const chaussure = det ? matStd(o.chaussure || 0x0c0c10, .22, .25) : mat(o.chaussure || 0x0c0c10);
  const ombre = mesh(G.ombre ||= new T.CircleGeometry(.42, 20), M.ombre ||= uni(0x000000, { transparent: true, opacity: .42, depthWrite: false }), 0, .012, 0, racine);
  ombre.rotation.x = -Math.PI / 2; ombre.scale.setScalar(l);
  const bassin = groupe(0, .84, 0, corps);
  mesh(boite(.37, .19, .23), bas, 0, 0, 0, bassin).scale.x = l;
  mesh(boite(.38, .045, .24), det ? matStd(0x0a0a0e, .35, .1) : bas, 0, .085, 0, bassin).scale.x = l; // ceinture
  const jambe = c => {
    const h = groupe(c * .11 * l, -.02, 0, bassin); mesh(capsule(.088, .27), bas, 0, -.2, 0, h);
    const g = groupe(0, -.41, 0, h); mesh(capsule(.074, .28), o.short ? peau : bas, 0, -.18, 0, g);
    if (det) mesh(boite(.012, .5, .012), mat(0x2e2e3a), 0, -.2, .082, g); // pli du pantalon
    const ch = mesh(boite(.15, .085, .28), chaussure, 0, -.375, .055, g);
    mesh(boule(.075, 10), chaussure, 0, -.385, .185, g).scale.set(1, .55, 1); // bout arrondi brillant
    mesh(boite(.155, .025, .29), mat(0x050507), 0, -.425, .055, g); // semelle
    return { h, g };
  };
  const torse = groupe(0, .06, 0, bassin);
  const buste = mesh(capsule(.205, .24), haut, 0, .26, 0, torse); buste.scale.set(1.1 * l, 1, .74 * l);
  const poitrine = mesh(boule(.2, 14), haut, 0, .4, .015, torse); poitrine.scale.set(1.12 * l, .78, .72 * l);
  // main : paume + pouce + doigts (détaillés pour Marco, simplifiés invités)
  const mainDe = c => {
    const m = groupe(0, -.3, 0, c);
    mesh(boule(.072 * l, 10), peau, 0, -.035, 0, m).scale.set(.92, 1.12, .55);
    const pouce = mesh(capsule(.02 * l, .055), peau, (c === bgRef ? 1 : -1) * .062 * l, -.045, .025, m);
    pouce.rotation.z = (c === bgRef ? -1 : 1) * .75;
    const doigts = [];
    if (det) for (let i = 0; i < 4; i++) {
      const d = groupe((i - 1.5) * .032 * l, -.105, .01, m);
      mesh(capsule(.0145 * l, .045 - Math.abs(i - 1.5) * .008), peau, 0, -.032, 0, d);
      doigts.push(d);
    } else mesh(boite(.105 * l, .07, .045), peau, 0, -.125, .008, m);
    m.userData = { pouce, doigts };
    return m;
  };
  let bgRef = null;
  const bras = c => {
    const e = groupe(c * (.26 * l + .02), .44, 0, torse); mesh(boule(.098 * l, 12), haut, 0, 0, 0, e); // épaule
    mesh(capsule(.07 * l, .21), haut, 0, -.155, 0, e);
    const k = groupe(0, -.31, 0, e); mesh(capsule(.059 * l, .2), o.manches ? haut : peau, 0, -.135, 0, k);
    if (det) mesh(cyl(.062 * l, .066 * l, .05, 12), mat(0xf4f4f6), 0, -.265, 0, k); // manchette chemise
    if (c < 0) bgRef = k;
    const main = mainDe(k);
    return { e, k, main };
  };
  const jg = jambe(-1), jd = jambe(1), bg = bras(-1), bd = bras(1);
  mesh(cyl(.072, .088, .12), peau, 0, .54, 0, torse); // cou
  const tete = groupe(0, .58, 0, torse);
  const crane = mesh(boule(.19, det ? 22 : 16), peau, 0, .155, 0, tete); crane.scale.set(.96, 1.1, .98);
  mesh(boule(.15, 14), peau, 0, .045, .045, tete).scale.set(1.02, .82, .9); // mâchoire / bas du visage
  if (det) for (const c of [-1, 1]) mesh(boule(.055, 10), peau, c * .105, .1, .125, tete).scale.set(1, .85, .7); // joues
  const blanc = M.blanc ||= uni(0xffffff), noir = M.noir ||= uni(0x0b0b10);
  const irisMat = mat(o.iris || 0x4a2a16);
  const yeux = [-1, 1].map(c => {
    const y = groupe(c * .068, .178, .168, tete);
    mesh(boule(.036, 12), blanc, 0, 0, 0, y).scale.set(1.05, 1.12, .42);
    mesh(boule(.019, 10), irisMat, 0, .002, .013, y).scale.z = .5;
    mesh(boule(.0095, 8), noir, 0, .002, .02, y).scale.z = .5;
    if (det) mesh(boule(.005, 6), blanc, .008, .011, .024, y); // reflet
    return y;
  });
  const sourcils = [-1, 1].map(c => {
    const s = mesh(boite(.084, .02, .022), mat(o.cheveux === undefined ? 0x1a120c : o.cheveux), c * .07, .235, .176, tete);
    s.rotation.z = c * -.06; return s;
  });
  // nez : arête + pointe + narines discrètes
  mesh(boite(.026, .07, .03), peau, 0, .145, .185, tete).rotation.x = .18;
  mesh(boule(.03, 10), peau, 0, .112, .196, tete).scale.set(1.15, .8, .9);
  if (det) for (const c of [-1, 1]) mesh(boule(.007, 6), mat(0x5a3626), c * .016, .098, .2, tete);
  // bouche : groupe animable (sourire, dents, ouverture quand ça parle)
  const bouche = groupe(0, .062, .178, tete);
  mesh(boite(.082, .026, .014), M.bouche ||= uni(0x6b1f24), 0, 0, 0, bouche);
  const dents = mesh(boite(.068, .016, .008), blanc, 0, .006, .008, bouche); dents.visible = false;
  mesh(boite(.05, .01, .008), uni(0xb8565e), 0, -.017, .006, bouche); // lèvre inférieure
  for (const c of [-1, 1]) { // oreilles + pavillon interne
    mesh(boule(.042, 10), peau, c * .183, .15, 0, tete).scale.set(.45, 1, .72);
    if (det) mesh(boule(.024, 8), mat(0xc98a68), c * .196, .15, .008, tete).scale.set(.3, .8, .55);
  }
  const chev = o.cheveux === undefined ? null : mat(o.cheveux);
  if (chev) {
    if (o.coiffe === 0) mesh(G.calotte ||= new T.SphereGeometry(.203, 16, 10, 0, Math.PI * 2, 0, 1.35), chev, 0, .18, -.012, tete).rotation.x = -.22;
    else if (o.coiffe === 1) { mesh(G.calotte ||= new T.SphereGeometry(.203, 16, 10, 0, Math.PI * 2, 0, 1.35), chev, 0, .18, -.012, tete).rotation.x = -.25; mesh(capsule(.13, .18), chev, 0, .06, -.11, tete).scale.set(1.35, 1, .6); }
    else if (o.coiffe === 2) mesh(boule(.26, 16), chev, 0, .28, -.07, tete);
    else if (o.coiffe === 3) for (let i = -2; i <= 2; i++) mesh(G.pic ||= new T.ConeGeometry(.045, .16, 6), chev, 0, .36 - Math.abs(i) * .02, i * .065, tete);
    else { mesh(cyl(.19, .2, .11, 14), mat(o.haut), 0, .31, 0, tete); mesh(boite(.22, .025, .14), mat(o.haut), 0, .27, .19, tete); }
  }
  const p = { racine, corps, bassin, torse, tete, jg, jd, bg, bd, yeux, sourcils, bouche, dents, phase: rnd(0, 9), pose: {}, cible: 'repos', humeur: 'neutre', parle: 0, clin: rnd(1, 4) };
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
  stop: Object.freeze({ bd: [-1.5, .28, -.08, 0], bg: [-.25, -.5, -1.35, .55], torse: [.08, -.12], tete: [0, .18, 0], hg: [0, -.08], hd: [0, .08] }),
  ouvre: Object.freeze({ bd: [-.2, 1.45, -.3, 0], bg: [-.3, -.1, -1.3, 1.1], torse: [.24, .3], tete: [.1, .35, 0] }),
  pouce: Object.freeze({ bd: [-1.05, .42, -1.25, 0], bg: [-.3, -.45, -1.3, .6], torse: [.04, -.18], tete: [.05, .22, .06] }),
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
  // mains : paume face caméra pour « stop », poing + pouce levé pour « pouce »
  const mainD = p.bd.main, doigts = mainD.userData?.doigts || [];
  const cibleMainX = p.cible === 'stop' || p.cible === 'salut' ? -1.35 : p.cible === 'pouce' ? -.25 : 0;
  mainD.rotation.x += (cibleMainX - mainD.rotation.x) * k;
  const pli = p.cible === 'pouce' ? 1.9 : p.cible === 'stop' || p.cible === 'salut' ? -.12 : .35;
  for (const d of doigts) d.rotation.x += (pli - d.rotation.x) * k;
  if (mainD.userData?.pouce) mainD.userData.pouce.rotation.z += (((p.cible === 'pouce') ? .12 : .75) - mainD.userData.pouce.rotation.z) * k;
  // visage
  const h = HUMEURS[p.humeur] || HUMEURS.neutre;
  for (let i = 0; i < 2; i++) {
    const s = p.sourcils[i];
    s.position.y += (.235 + h[0] + (p.humeur === 'doute' && i ? .035 : 0) - s.position.y) * k;
    s.rotation.z += ((i ? 1 : -1) * h[1] - s.rotation.z) * k;
  }
  p.clin -= dt; if (p.clin < -.12) p.clin = rnd(1.5, 5);
  p.yeux[0].scale.y = p.yeux[1].scale.y = p.clin < 0 ? .1 : 1;
  p.bouche.scale.x += (h[2] - p.bouche.scale.x) * k;
  p.bouche.scale.y += ((p.parle > 0 ? 1.1 + Math.abs(Math.sin(t * 17)) * 2.4 : h[3]) - p.bouche.scale.y) * Math.min(1, k * 2);
  if (p.dents) p.dents.visible = p.humeur === 'content' || p.parle > 0;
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
  rendu.outputColorSpace = T.SRGBColorSpace;
  rendu.toneMapping = T.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.14; // néons riches sans brûler les dorés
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
  let ratio = Math.min(2.2, ratioMax); // iPhone : départ très net, montée vers 3 si ça tient, descente auto sinon
  rendu.setPixelRatio(ratio);
  const scene = new T.Scene(); scene.background = new T.Color(0x0d0722); scene.fog = new T.Fog(0x0d0722, 14, 32);
  const camera = new T.PerspectiveCamera(42, 9 / 16, .1, 60);

  // Éclairage borné : 1 hémisphérique + 1 directionnelle + 3 points, aucune
  // ombre temps réel (ombres blob sous les personnages).
  scene.add(new T.HemisphereLight(0x8a7cff, 0x2a1030, 1.25));
  const cle = new T.DirectionalLight(0xffe3c0, 1.9); cle.position.set(-2.5, 5, 7); scene.add(cle); // clé chaude sur Marco
  const rose = new T.PointLight(0xff2d95, 16, 10); rose.position.set(.8, 3.1, -.4); scene.add(rose); // magenta porte/enseigne
  const cyan = new T.PointLight(0x1fe0ff, 12, 9); cyan.position.set(-2.6, 2.8, .8); scene.add(cyan); // néons cyan à gauche
  const interieur = new T.PointLight(0xffb84d, 12, 7); interieur.position.set(.72, 2.1, -2.2); scene.add(interieur); // doré intérieur
  const PORTE_X = .72, MARCO_X = -.52, MARCO_Z = 1.05;
  let niveauDegrade = 0, compteurLent = 0, compteurRapide = 0; // paliers dégradés auto (fps bas prolongés)
  let batterieFaible = false;
  try { navigator.getBattery?.().then(b => { const maj = () => batterieFaible = !b.charging && b.level < .25; maj(); b.addEventListener?.('levelchange', maj); b.addEventListener?.('chargingchange', maj); }).catch(() => {}); } catch {}

  const decor = new T.Group();
  const marbre = toile(512, 512, (x, w, h) => {
    x.fillStyle = '#14102a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { // veines dorées / violettes du marbre noir
      x.strokeStyle = i % 3 ? 'rgba(120,90,200,.20)' : 'rgba(217,169,58,.28)'; x.lineWidth = 1 + Math.random() * 2;
      x.beginPath(); let px = Math.random() * w, py = 0; x.moveTo(px, py);
      while (py < h) { px += (Math.random() - .5) * 70; py += 40 + Math.random() * 60; x.lineTo(px, py); } x.stroke();
    }
    x.strokeStyle = 'rgba(217,169,58,.35)'; x.lineWidth = 3;
    for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); }
  });
  marbre.wrapS = marbre.wrapT = T.RepeatWrapping; marbre.repeat.set(2.4, 2.4);
  const mur = matStd(0xffffff, .38, .12, { map: marbre });
  const or = matStd(0xd9a93a, .3, .75, { emissive: 0x3a2800 });
  const orClair = matStd(0xf2c65c, .24, .8, { emissive: 0x4a3200 });
  const noirLaque = matStd(0x100e1c, .3, .3);
  // façade : ouverture de porte 1,7 × 3,0 centrée en PORTE_X (centre-droit)
  mesh(boite(4.3, 7.6, .35), mur, -2.28, 3.8, -1.85, decor);
  mesh(boite(3.1, 7.6, .35), mur, 3.12, 3.8, -1.85, decor);
  mesh(boite(1.7, 4.6, .35), mur, PORTE_X, 5.3, -1.85, decor);
  mesh(boite(9.4, .28, .5), noirLaque, .2, 6.05, -1.8, decor); // corniche
  mesh(boite(9.4, .07, .54), or, .2, 5.88, -1.8, decor);
  // encadrement doré de la porte + colonnes + auvent
  for (const c of [-1, 1]) {
    mesh(boite(.14, 3.15, .46), or, PORTE_X + c * .92, 1.57, -1.78, decor);
    mesh(cyl(.09, .11, 3.15, 12), noirLaque, PORTE_X + c * 1.12, 1.57, -1.62, decor);
    mesh(cyl(.13, .13, .09, 12), orClair, PORTE_X + c * 1.12, 3.12, -1.62, decor);
    mesh(cyl(.13, .15, .12, 12), or, PORTE_X + c * 1.12, .06, -1.62, decor);
  }
  mesh(boite(2.0, .15, .48), or, PORTE_X, 3.12, -1.78, decor);
  const auvent = mesh(boite(2.5, .09, .85), noirLaque, PORTE_X, 3.32, -1.42, decor); auvent.rotation.x = .1;
  mesh(boite(2.5, .045, .06), orClair, PORTE_X, 3.27, -1.02, decor);
  for (let i = 0; i < 7; i++) mesh(boule(.032, 8), uni(0xffd98a), PORTE_X - .96 + i * .32, 3.22, -1.0, decor); // ampoules auvent
  // néons cyan à gauche (derrière Marco), magenta sous l'enseigne
  const neonCyan = uni(0x1fe0ff, { transparent: true }), neonRose = uni(0xff2d95, { transparent: true }), neonOr = uni(0xffc766, { transparent: true });
  for (const [y, len] of [[2.95, 3.4], [3.35, 2.7]]) mesh(boite(len, .045, .04), neonCyan, -2.3, y, -1.65, decor);
  mesh(boite(.045, 2.2, .04), neonCyan, -3.95, 1.9, -1.65, decor);
  mesh(boite(2.5, .04, .04), neonRose, .86, 3.02, -1.64, decor);
  mesh(boite(.04, 1.7, .04), neonRose, 2.35, 2.0, -1.64, decor);
  // appliques chaudes de part et d'autre de la porte
  for (const x of [PORTE_X - 1.38, PORTE_X + 1.38]) {
    mesh(boite(.09, .52, .07), or, x, 2.2, -1.64, decor);
    mesh(capsule(.045, .3), uni(0xffe2a8), x, 2.2, -1.58, decor);
  }
  // fenêtres chaudes à gauche, skyline au-dessus / à droite
  const vitre = uni(0x2c2154), allumee = uni(0xffc766);
  for (const [x, y] of [[-3.1, 4.6], [-1.9, 4.6], [-3.1, 5.45], [-1.9, 5.45], [2.9, 4.7], [2.9, 5.5]]) {
    mesh(boite(.72, .68, .04), or, x, y, -1.66, decor);
    mesh(boite(.62, .58, .04), Math.random() < .65 ? allumee : vitre, x, y, -1.64, decor);
  }
  const nuit = mat(0x120b2a);
  for (let i = 0; i < 7; i++) {
    const x = -5.4 + i * 1.8 + rnd(-.3, .3), h = rnd(6.5, 10.5);
    mesh(boite(rnd(1.1, 1.7), h, 1), nuit, x, h / 2, -6.5, decor);
    for (let k = 0; k < 5; k++) mesh(boite(.13, .18, .02), allumee, x + rnd(-.4, .4), rnd(4.5, h - .4), -5.98, decor);
  }
  // sol mouillé : dalles sombres + reflets simulés (stries additives, pas de vrai reflet)
  const dalles = toile(512, 512, (x, w, h) => {
    x.fillStyle = '#12101f'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = `hsl(${255 + Math.random() * 25},32%,${9 + Math.random() * 5}%)`; x.fillRect(i * 128 + 3, j * 128 + 3, 122, 122); }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(190,200,255,${Math.random() * .16})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  dalles.wrapS = dalles.wrapT = T.RepeatWrapping; dalles.repeat.set(5, 4);
  mesh(boite(26, .2, 18), matStd(0xffffff, .24, .35, { map: dalles }), 0, -.1, 2.5, decor);
  const reflets = [];
  const strie = (c, x, z, w, l, op) => {
    const m = mesh(new T.PlaneGeometry(w, l), uni(c, { transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, map: halo }), x, .018, z, scene);
    m.rotation.x = -Math.PI / 2; m.matrixAutoUpdate = false; m.updateMatrix(); reflets.push(m); return m;
  };
  strie(0xffc766, .86, -.5, 1.0, 3.6, .34); // enseigne dorée dans le sol
  strie(0xff2d95, PORTE_X, -.15, 1.5, 3.2, .3); // porte magenta
  strie(0x1fe0ff, -1.9, .7, .8, 3.4, .26); // néons cyan
  strie(0xffd98a, 2.1, .4, .55, 2.6, .26); // lampadaire
  // tapis rouge de la porte vers l'invité, bordures dorées
  const tapis = groupe(.5, 0, .5, decor); tapis.rotation.y = .07;
  mesh(boite(1.18, .025, 5.4), mat(0x8f0f38, { emissive: 0x26000c }), 0, .012, 0, tapis);
  for (const s of [-.61, .61]) mesh(boite(.05, .03, 5.4), or, s, .014, 0, tapis);
  // poteaux dorés + cordons velours : le long de la file (à droite) et devant la façade gauche
  const velours = mat(0xb01038, { emissive: 0x2c000a });
  const cordon = pts => {
    pts.forEach(([x, z], i) => {
      mesh(cyl(.16, .18, .05, 12), or, x, .025, z, decor); mesh(cyl(.032, .032, .92, 10), orClair, x, .5, z, decor); mesh(boule(.065, 12), orClair, x, 1.0, z, decor);
      if (i) { const [ax, az] = pts[i - 1];
        mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(ax, .94, az), new T.Vector3((ax + x) / 2, .68, (az + z) / 2), new T.Vector3(x, .94, z)), 12, .03, 6), velours, 0, 0, 0, decor); }
    });
  };
  cordon([[1.06, 1.3], [1.1, .5], [1.14, -.3], [1.18, -1.1]]);
  cordon([[-.42, -.95], [-1.25, -1.05], [-2.1, -1.1]]);
  // plantes en pots dorés + palmier en arrière-plan droit
  const feuille = mat(0x1e7a4a), feuille2 = mat(0x2ea866);
  const plante = (x, z, e = 1) => {
    mesh(cyl(.21 * e, .15 * e, .42 * e, 12), or, x, .21 * e, z, decor);
    mesh(cyl(.23 * e, .23 * e, .05 * e, 12), noirLaque, x, .44 * e, z, decor);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, f = mesh(cone(.09 * e, .78 * e, 6), i % 2 ? feuille : feuille2, x + Math.cos(a) * .13 * e, .78 * e, z + Math.sin(a) * .13 * e, decor);
      f.rotation.set(Math.sin(a) * .55, 0, -Math.cos(a) * .55); f.scale.z = .38;
    }
    mesh(boule(.17 * e, 10), feuille, x, .62 * e, z, decor).scale.y = .8;
  };
  plante(-.48, -1.28, 1.05); plante(1.98, -1.3, 1.1); plante(1.78, 1.72, .85);
  { // palmier silhouette + néon cyan, coin haut droit
    let px = 2.62, py = 0;
    for (let i = 0; i < 5; i++) { const seg = mesh(cyl(.055, .075, .95, 8), mat(0x1c2a30), px, py + .47, -.7, decor); seg.rotation.z = -.09; px += .085; py += .92; }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, f = mesh(cone(.13, 1.5, 6), mat(0x14503e), px + Math.cos(a) * .55, py + .28 - Math.abs(Math.sin(a)) * .18, -.7 + Math.sin(a) * .3, decor);
      f.rotation.set(Math.sin(a) * .9, 0, Math.PI / 2.4 - Math.cos(a) * .75); f.scale.z = .22;
    }
  }
  // lampadaire chaud à droite (rue en profondeur)
  mesh(cyl(.045, .065, 3.3, 10), noirLaque, 2.35, 1.65, -.15, decor);
  mesh(boule(.13, 12), uni(0xffe2a8), 2.35, 3.42, -.15, decor);
  mesh(cyl(.16, .16, .05, 12), or, 2.35, 3.56, -.15, decor);
  const decorFusionne = fusionner(decor);
  decorFusionne.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); // décor fixe
  scene.add(decorFusionne);
  lueur(0xffd98a, 1.5, 1.5, PORTE_X - 1.38, 2.2, -1.5, scene, .55);
  lueur(0xffd98a, 1.5, 1.5, PORTE_X + 1.38, 2.2, -1.5, scene, .55);
  lueur(0xffd98a, 1.7, 1.7, 2.35, 3.42, -.05, scene, .6);
  lueur(0x1fe0ff, 3.6, .8, -2.3, 3.15, -1.55, scene, .3);
  // enseigne 3D dorée/magenta en haut à droite (le nom reste aussi en HTML)
  const plaque = groupe(.86, 3.68, -1.66, scene); plaque.rotation.y = -.05;
  mesh(boite(2.5, 1.28, .09), noirLaque, 0, 0, -.05, plaque);
  mesh(boite(2.56, .05, .05), orClair, 0, .66, 0, plaque); mesh(boite(2.56, .05, .05), orClair, 0, -.66, 0, plaque);
  mesh(boite(.05, 1.32, .05), orClair, -1.28, 0, 0, plaque); mesh(boite(.05, 1.32, .05), orClair, 1.28, 0, 0, plaque);
  const arc = mesh(tore(.62, .028, Math.PI), orClair, 0, .64, 0, plaque);
  const enseigneTex = toile(1024, 512, x => {
    x.clearRect(0, 0, 1024, 512); x.textAlign = 'center';
    x.fillStyle = '#f2c65c'; x.shadowColor = '#ffb84d'; x.shadowBlur = 26;
    x.beginPath(); // couronne
    x.moveTo(452, 118); x.lineTo(452, 58); x.lineTo(492, 96); x.lineTo(512, 44); x.lineTo(532, 96); x.lineTo(572, 58); x.lineTo(572, 118); x.closePath(); x.fill();
    const grad = x.createLinearGradient(0, 130, 0, 320); grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(.55, '#f2c65c'); grad.addColorStop(1, '#b97e1e');
    x.fillStyle = grad; x.font = '900 138px Georgia, "Times New Roman", serif';
    x.fillText('LE PARADIS', 512, 292);
    x.shadowColor = '#ff2d95'; x.shadowBlur = 34; x.fillStyle = '#ff5fb0';
    x.font = '900 122px Georgia, "Times New Roman", serif';
    x.fillText('— CLUB —', 512, 432);
  });
  const enseigneMesh = mesh(new T.PlaneGeometry(2.42, 1.21), uni(0xffffff, { map: enseigneTex, transparent: true }), 0, 0, .02, plaque);
  plaque.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  const haloEnseigne = lueur(0xffb84d, 3.6, 2.0, .86, 3.68, -1.45, scene, .34);
  lueur(0xff2d95, 2.6, 1.1, .86, 3.38, -1.42, scene, .26);
  // intérieur doré/magenta derrière la porte vitrée : lustre, piste, silhouettes
  const interieurTex = toile(512, 768, x => {
    const g = x.createLinearGradient(0, 0, 0, 768); g.addColorStop(0, '#3a0a4d'); g.addColorStop(.55, '#7a1058'); g.addColorStop(1, '#2a0645');
    x.fillStyle = g; x.fillRect(0, 0, 512, 768);
    const r = x.createRadialGradient(256, 210, 10, 256, 210, 260); r.addColorStop(0, 'rgba(255,217,138,.95)'); r.addColorStop(.4, 'rgba(255,150,80,.35)'); r.addColorStop(1, 'rgba(255,150,80,0)');
    x.fillStyle = r; x.fillRect(0, 0, 512, 768);
    x.fillStyle = '#ffe9a8';
    for (let i = 0; i < 90; i++) { x.globalAlpha = .35 + Math.random() * .65; x.beginPath(); x.arc(256 + (Math.random() - .5) * 300, 90 + Math.random() * 260, 2 + Math.random() * 4, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    for (let i = 0; i < 7; i++) { x.fillStyle = ['#ff2d95', '#1fe0ff', '#ffd23f'][i % 3]; x.globalAlpha = .5; x.beginPath(); x.arc(60 + i * 66, 620, 26, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  });
  mesh(new T.PlaneGeometry(2.1, 3.3), uni(0xffffff, { map: interieurTex }), PORTE_X, 1.62, -3.15, scene).matrixAutoUpdate = false;
  const feux = [0xff2d95, 0xffd23f, 0x1fe0ff, 0xff8a3d].map((c, i) => lueur(c, 1.15, 1.15, PORTE_X - .55 + i * .37, 1.5 + (i % 2) * .8, -2.95, scene, .75));
  const ombres = [-.48, 0, .48].map((dx, i) => { const g = groupe(PORTE_X + dx, 0, -2.62 - (i % 2) * .18, scene), m = uni(0x14031f); mesh(capsule(.16, .58), m, 0, .88, 0, g); mesh(boule(.145, 10), m, 0, 1.54, 0, g); return g; });
  // portes vitrées dorées, entrouvertes au repos
  const verre = matStd(0x9fd8e8, .12, .4, { transparent: true, opacity: .3, emissive: 0x35102e });
  const portes = [-1, 1].map(c => {
    const pivot = groupe(PORTE_X + c * .85, 0, -1.72, scene);
    const px = -c * .425;
    mesh(boite(.85, 3.0, .045), verre, px, 1.5, 0, pivot);
    mesh(boite(.88, .1, .08), or, px, 2.97, 0, pivot); mesh(boite(.88, .14, .08), or, px, .07, 0, pivot);
    mesh(boite(.07, 3.0, .08), or, px + c * .4, 1.5, 0, pivot); mesh(boite(.07, 3.0, .08), or, px - c * .4, 1.5, 0, pivot);
    mesh(boite(.85, .06, .07), or, px, 1.02, 0, pivot);
    mesh(cyl(.024, .024, .62, 10), orClair, px - c * .3, 1.42, .1, pivot); // poignée verticale
    mesh(boule(.04, 10), orClair, px - c * .3, 1.74, .1, pivot); mesh(boule(.04, 10), orClair, px - c * .3, 1.1, .1, pivot);
    return pivot;
  });
  const lumiereSol = mesh(new T.PlaneGeometry(1.9, 2.6), uni(0xff2d95, { transparent: true, opacity: .12, blending: T.AdditiveBlending, depthWrite: false, map: halo }), PORTE_X, .03, -.75, scene); lumiereSol.rotation.x = -Math.PI / 2;
  // étoiles
  const et = new Float32Array(360); for (let i = 0; i < 360; i += 3) { et[i] = rnd(-15, 15); et[i + 1] = rnd(5.5, 14); et[i + 2] = -12; }
  const geoEt = new T.BufferGeometry(); geoEt.setAttribute('position', new T.BufferAttribute(et, 3));
  const etoiles = new T.Points(geoEt, new T.PointsMaterial({ color: 0xcfd6ff, size: .07, fog: false }));
  scene.add(etoiles);
  // faisceaux doré / magenta (coupés en mode dégradé)
  const faisceaux = [[2.3, 0xffb84d], [-2.5, 0xff2d95]].map(([x, c]) => {
    const g = new T.ConeGeometry(.85, 9, 14, 1, true); g.translate(0, -4.5, 0);
    return mesh(g, uni(c, { transparent: true, opacity: .06, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), x, 7, -2.4, scene);
  });
  // confettis bornés, réutilisés en anneau
  const NC = 340, confettis = new T.InstancedMesh(new T.PlaneGeometry(.07, .1), uni(0xffffff, { side: T.DoubleSide }), NC);
  const vit = [], teintes = [0xff2d95, 0x1fe0ff, 0xffd23f, 0xf2c65c, 0x3ddc84].map(c => new T.Color(c));
  const rien = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < NC; i++) { confettis.setMatrixAt(i, rien); confettis.setColorAt(i, teintes[i % 5]); vit.push({ p: new T.Vector3(), v: new T.Vector3(), vie: 0, r: rnd(0, 6) }); }
  confettis.frustumCulled = false; scene.add(confettis);
  let suivant = 0;
  function pluie(n, x = .4, y = 2.8, z = 0) {
    n = Math.max(1, Math.round(n * [1, .6, .35, .18][niveauDegrade])); // borné + paliers dégradés
    for (let i = 0; i < n; i++) { const c = vit[suivant = (suivant + 1) % NC]; c.p.set(x + rnd(-.3, .3), y, z + rnd(-.3, .3)); c.v.set(rnd(-1.8, 1.8), rnd(.5, 3.8), rnd(-1.2, 1.5)); c.vie = rnd(1.8, 3.2); }
  }
  const mtx = new T.Object3D();

  /* ---------- Acteurs ---------- */
  const videur = creerPerso({ peau: 0x9a6540, iris: 0x3a2110, haut: 0x14141c, bas: 0x17171f, large: 1.42, manches: true, detaille: true });
  videur.racine.scale.setScalar(1.36); videur.racine.position.set(MARCO_X, 0, MARCO_Z); videur.racine.rotation.y = .34;
  videur.tete.scale.setScalar(1.24);
  let lunettes, dents, joues, machoire;
  {
    const t = videur.tete, v = videur.torse;
    const peauM = matStd(0x9a6540, .5, 0), craneRase = matStd(0x8a5638, .34, 0); // crâne rasé, léger reflet
    mesh(G.calotteRase ||= new T.SphereGeometry(.196, 22, 12, 0, Math.PI * 2, 0, 1.5), craneRase, 0, .162, -.008, t).rotation.x = -.3;
    // barbe pleine volumique : masse mâchoire + menton + favoris + moustache
    const barbe = matStd(0x1d130c, .82, 0);
    machoire = groupe(0, .1, .02, t);
    mesh(boule(.165, 18), barbe, 0, -.045, .045, machoire).scale.set(1.04, .92, .95);
    mesh(boule(.11, 14), barbe, 0, -.13, .09, machoire).scale.set(1.05, .85, .9); // pointe du menton
    for (const c of [-1, 1]) {
      mesh(boule(.085, 12), barbe, c * .125, -.01, .05, machoire).scale.set(.72, 1.25, .9); // joues barbues
      mesh(boite(.035, .16, .07), barbe, c * .168, .09, .015, t); // favoris
      const mo = mesh(capsule(.021, .055), barbe, c * .042, .1, .212, t); mo.rotation.z = c * 1.15; mo.rotation.y = c * -.25; // moustache
    }
    // sourire : bouche relevée par-dessus la barbe, dents visibles quand content/parle
    videur.bouche.position.set(0, .06, .232);
    dents = videur.dents;
    joues = [-1, 1].map(c => { const j = mesh(boule(.032, 8), uni(0xff5a6e, { transparent: true, opacity: .7 }), c * .125, .125, .155, t); j.scale.set(1.3, .8, .3); j.visible = false; return j; });
    videur.sourcils.forEach(s2 => { s2.scale.set(1.35, 1.9, 1.3); s2.position.y = .242; s2.position.z = .188; s2.material = barbe; });
    // lunettes noires rectangulaires : monture fine + verres teintés, pas un masque
    lunettes = groupe(0, 0, 0, t);
    const monture = matStd(0x0a0a0e, .3, .2), verreL = uni(0xbfd9e8, { transparent: true, opacity: .13, depthWrite: false });
    for (const c of [-1, 1]) {
      const cx = c * .072;
      mesh(boite(.118, .014, .014), monture, cx, .222, .2, lunettes);
      mesh(boite(.118, .014, .014), monture, cx, .138, .2, lunettes);
      mesh(boite(.014, .09, .014), monture, cx - .055, .18, .2, lunettes);
      mesh(boite(.014, .09, .014), monture, cx + .055, .18, .2, lunettes);
      mesh(new T.PlaneGeometry(.104, .076), verreL, cx, .18, .198, lunettes);
      const branche = mesh(boite(.012, .012, .19), monture, c * .158, .212, .105, lunettes); branche.rotation.y = -c * .18;
    }
    mesh(boite(.04, .013, .014), monture, 0, .21, .202, lunettes); // pont
    // oreillette (côté écran gauche) + fil spiralé jusqu'au talkie poitrine
    mesh(boule(.03, 10), monture, -.2, .152, .01, t).scale.set(.6, 1, .8);
    mesh(cyl(.008, .008, .07, 6), monture, -.205, .1, .005, t);
    const spirale = [];
    for (let i = 0; i <= 72; i++) {
      const k = i / 72, a = k * Math.PI * 14;
      spirale.push(new T.Vector3(-.205 + k * .42 + Math.cos(a) * .016, .075 - k * .34 + Math.sin(a) * .01, .03 + k * .13 + Math.sin(a) * .016));
    }
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(spirale), 110, .006, 5), monture, 0, 0, 0, t);
    // costume : chemise blanche, revers satin, nœud papillon noir (proposition 3)
    const chemise = matStd(0xf4f2ec, .55, 0), satin = matStd(0x1e1e2a, .28, .15);
    mesh(boite(.17, .42, .03), chemise, 0, .3, .224, v).rotation.x = -.06;
    for (const c of [-1, 1]) {
      const revers = mesh(boite(.11, .4, .025), satin, c * .13, .33, .23, v);
      revers.rotation.z = c * .3; revers.rotation.y = c * -.22;
      const noeud = mesh(cone(.052, .11, 4), satin, c * .062, .545, .238, v); // ailes du nœud papillon
      noeud.rotation.z = c * Math.PI / 2; noeud.scale.set(1, 1, .45);
      mesh(boite(.1, .035, .02), satin, c * .21, .06, .185, v).rotation.y = c * -.3; // poches basses
    }
    mesh(boule(.032, 10), satin, 0, .545, .245, v).scale.set(1, .85, .7); // nœud central
    for (let i = 0; i < 4; i++) mesh(boule(.011, 8), mat(0xd8d4c8), 0, .44 - i * .1, .248, v); // boutons chemise
    for (let i = 0; i < 2; i++) mesh(cyl(.02, .02, .014, 10), monture, -.105, .14 - i * .13, .242, v).rotation.x = Math.PI / 2; // boutons veste
    mesh(boite(.09, .02, .015), satin, .2, .42, .2, v).rotation.y = -.32; // poche poitrine
    mesh(boite(.055, .045, .01), uni(0xf2c65c), .2, .455, .205, v).rotation.set(0, -.32, .25); // pochette dorée
    mesh(boite(.09, .055, .02), or, 0, -.015, .145, videur.bassin); // boucle de ceinture dorée
    // badge doré SÉCURITÉ / MARCO (côté écran gauche)
    const badgeTex = toile(256, 300, x => {
      x.clearRect(0, 0, 256, 300);
      const g = x.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, '#ffe9a8'); g.addColorStop(.5, '#f2c65c'); g.addColorStop(1, '#b97e1e');
      x.fillStyle = g; x.strokeStyle = '#7a5410'; x.lineWidth = 7;
      x.beginPath(); x.moveTo(128, 12); x.lineTo(228, 52); x.lineTo(228, 150); x.quadraticCurveTo(228, 238, 128, 288); x.quadraticCurveTo(28, 238, 28, 150); x.lineTo(28, 52); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#3a2800'; x.textAlign = 'center'; x.font = '900 37px system-ui, sans-serif';
      x.fillText('SÉCURITÉ', 128, 88);
      x.font = '74px system-ui, sans-serif'; x.fillText('★', 128, 168);
      x.font = '900 42px system-ui, sans-serif'; x.fillText('MARCO', 128, 232);
    });
    const badge = mesh(new T.PlaneGeometry(.155, .182), uni(0xffffff, { map: badgeTex, transparent: true }), -.215, .36, .218, v);
    badge.rotation.y = -.34; badge.rotation.z = .05;
    // talkie-walkie sur la poitrine (côté écran droit) + antenne + molette
    const talkie = groupe(.228, .34, .2, v); talkie.rotation.y = .34; talkie.rotation.z = -.06;
    mesh(boite(.085, .15, .045), monture, 0, 0, 0, talkie);
    mesh(boite(.06, .07, .012), mat(0x2c2c38), 0, .012, .028, talkie);
    for (let i = 0; i < 3; i++) mesh(boite(.05, .008, .006), mat(0x55556a), 0, .035 - i * .022, .036, talkie);
    mesh(cyl(.007, .009, .17, 6), monture, -.028, .155, 0, talkie);
    mesh(cyl(.02, .02, .025, 10), monture, .028, .088, 0, talkie);
    mesh(boule(.011, 8), uni(0xff3355), .028, .062, .026, talkie);
    // montre au poignet gauche de Marco (écran droit)
    const montre = mesh(tore(.062, .016), monture, 0, -.245, 0, videur.bd.k); montre.rotation.x = Math.PI / 2;
    mesh(cyl(.038, .038, .018, 14), or, 0, -.245, .055, videur.bd.k).rotation.x = Math.PI / 2;
  }
  videur.cible = 'crois'; scene.add(videur.racine);

  const PLACE = [.48, .12]; // invité présenté au centre-droit, face à Marco
  const FILE = [[1.22, .78], [1.34, .08], [1.43, -.62], [1.5, -1.28], [1.55, -1.88]]; // file à droite, en profondeur derrière le cordon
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
    s.scale.set(.72, .18, 1); s.position.y = 1.86; s.renderOrder = 5; return s;
  }
  function arrivant(nom, depuis = [2.95, 2.3]) { // arrivée par la rue, à droite
    const a = apparence(nom), p = creerPerso(a);
    p.racine.scale.setScalar(a.taille); p.etiq = etiquette(nom); p.racine.add(p.etiq);
    // compatibilité jeu.js v19 : une arrivée « par la gauche » devient arrivée par la droite
    const dx = depuis[0] < -1.5 ? 2.75 : depuis[0];
    p.racine.position.set(dx, 0, depuis[1]); p.racine.rotation.y = -2; scene.add(p.racine); acteurs.add(p);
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
    // Coordonnées héritées de l'ancienne composition (jeu.js inchangé) :
    // porte au centre -> porte centre-droit, sortie/danse à gauche -> à droite.
    if (x <= -2.4) x = 3.05;
    else if (x >= -.65 && x <= .1 && z <= -.5) x = PORTE_X + x * .4;
    else if (pose === 'danse' && x < -.3 && z > 0) { const d = x < -.9 ? [1.02, .92] : [.42, .58]; x = d[0]; z = d[1]; if (face !== null) face = .45; }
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

  const faceVideur = -.82, porteOuverte = { v: 0 }; // l'invité regarde Marco, à sa gauche
  let secousse = 0, fete = 0;
  const gestionDanse = creerGestionDanse();
  const api = {
    arrivant, retirer, aller, attendre, anime, pluie,
    placer(p, i, vitesse) { const [x, z] = FILE[Math.min(i, FILE.length - 1)]; return aller(p, x, z, vitesse, 'marche', -.62); },
    async presenter(p, vitesse = 1) { videur.cible = 'crois'; videur.humeur = 'neutre'; await aller(p, ...PLACE, 1.5 * vitesse, 'marche', faceVideur * .78); },
    reflechir(p) { videur.cible = 'reflechit'; videur.humeur = 'doute'; if (p) p.cible = 'repos'; },
    parler(duree) { videur.parle = duree; },
    async accepter(p, style, vip) {
      const g = generationScene, perdu = () => g !== generationScene;
      videur.cible = 'pouce'; videur.humeur = 'content'; p.humeur = 'content';
      await attendre(.45); if (perdu()) return;
      videur.cible = 'ouvre'; porteOuverte.v = 1; pluie(vip ? 140 : 40, .55, 2.6, .2);
      const geste = ['danse', 'saut', 'danse', 'moonwalk'][style % 4];
      if (geste !== 'moonwalk') { p.cible = geste; await anime(.9, () => tourner(p.racine, 0, .15)); if (perdu()) return; }
      await aller(p, .6, -.65, geste === 'moonwalk' ? 1 : 1.7, geste === 'moonwalk' ? 'moonwalk' : 'marche');
      if (perdu()) return;
      await aller(p, PORTE_X, -2.35, 2, geste === 'moonwalk' ? 'moonwalk' : 'danse');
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
          await anime(1.1, k => { p.racine.position.set(x + k * 3.4, Math.sin(k * Math.PI) * 1.9, z + k * 1.2); p.racine.rotation.z = -k * 9; }); if (perdu()) return;
          break;
        case 1: // trappe
          videur.cible = 'rire'; videur.humeur = 'content'; trappe.position.set(x, .015, z); trappe.visible = true; p.cible = 'panique';
          await attendre(.35);
          await anime(.6, k => { p.racine.position.y = -k * k * 2.6; p.racine.scale.setScalar(Math.max(.05, 1 - k * .7)); });
          trappe.visible = false; if (perdu()) return; break;
        case 2: // demi-tour dépité
          videur.cible = 'non'; p.humeur = 'triste'; p.cible = 'triste';
          await attendre(1.1); if (perdu()) return; videur.cible = 'crois';
          await aller(p, 3.05, z + 1.4, 1.2, 'marche'); break;
        default: // supplie puis repart en courant
          p.humeur = 'triste'; p.cible = 'supplie'; videur.cible = 'non';
          await attendre(1.3); if (perdu()) return; videur.cible = 'facepalm';
          await aller(p, 3.15, z + .4, 3.6, 'panique');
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
      if (n) { envol('🎶', 7, .1, 2.1, .7, 1.2); pluie(24, .2, 3.1, .5); }
      return n;
    },
    get fps() { return fps; }, get ratio() { return ratio; }, get contextePerdu() { return contextePerdu; }, videur,
    portes(ouvert) { porteOuverte.v = ouvert ? 1 : 0; },
    infos: () => ({ appels: rendu.info.render.calls, triangles: rendu.info.render.triangles, degrade: niveauDegrade }),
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
    const s = emoji(e, -.02, 2.62, 1.15, .1);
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
      case 'chante': videur.cible = 'micro'; p.cible = 'micro'; videur.humeur = 'content'; envol('🎵', 6, -.45, 2.5, 1.25); envol('🎶', 5, x, 1.8, z + .2); await attendre(1.7); if (perdu()) return; videur.cible = 'yeux'; videur.humeur = 'fache'; reaction('🙉'); await attendre(.7); if (perdu()) return; break;
      case 'danse': videur.cible = 'danse'; p.cible = 'danse'; videur.humeur = 'content'; envol('🎶', 7, .05, 2.0, .7, 1.2); await attendre(1.7); if (perdu()) return; break;
      case 'pantalon': tenue(p, 'pantalon'); videur.cible = 'yeux'; videur.humeur = 'surpris'; p.cible = 'supplie'; reaction('🙈'); await attendre(1.5); if (perdu()) return; break;
      case 'pyjama': tenue(p, 'pyjama'); videur.cible = 'baille'; videur.humeur = 'doute'; envol('💤', 5, x, 1.9, z + .2); reaction('🥱'); await attendre(1.6); if (perdu()) return; break;
      case 'bagarre': videur.cible = 'muscles'; videur.humeur = 'fache'; secousse = .5; reaction('💪'); p.humeur = 'surpris'; await attendre(.7); if (perdu()) return; p.cible = 'panique'; envol('💥', 4, .05, 1.9, .7); await attendre(.9); if (perdu()) return; break;
      case 'arme': videur.cible = 'talkie'; videur.humeur = 'surpris'; reaction('🚨'); envol('🚨', 4, .1, 2.8, .5, 1.4); secousse = .5; p.cible = 'panique'; await attendre(1.6); if (perdu()) return; break;
      case 'insulte': videur.cible = 'muscles'; videur.humeur = 'fache'; reaction('🤬'); secousse = .45; await attendre(1.4); if (perdu()) return; break;
      case 'ivre': p.cible = 'ivre'; videur.cible = 'reflechit'; videur.humeur = 'doute'; envol('💫', 6, x, 1.8, z + .2, .4, 1.8); envol('🫧', 4, x + .2, 1.5, z + .2); reaction('🥴'); await attendre(1.8); if (perdu()) return; break;
      case 'argent': p.cible = 'donne'; envol('💸', 10, x - .1, 1.5, z + .3, 1, 1.7); videur.cible = 'reflechit'; videur.humeur = 'surpris'; reaction('🤑'); await attendre(1.1); if (perdu()) return; videur.cible = 'non'; videur.humeur = 'neutre'; await attendre(.8); if (perdu()) return; break;
      case 'animal': {
        const bete = animal(Math.random() < .35 ? 'poney' : 'chien'); bete.position.set(2.8, 0, z + .5); bete.rotation.y = -Math.PI / 2;
        await anime(.7, k => { bete.position.x = 2.8 - k * (2.8 - x - .55); if (perdu()) return; bete.position.y = Math.abs(Math.sin(k * 16)) * .14; });
        bete.rotation.y = -.3; videur.cible = 'calin'; videur.humeur = 'content'; reaction('🥰'); envol('❤️', 6, x + .55, 1.1, z + .6); await anime(1.1, k => bete.position.y = Math.abs(Math.sin(k * 12)) * .1); if (perdu()) return;
        anime(1, k => { bete.position.x = x + .55 + k * 3.4; bete.rotation.y = Math.PI / 2; }).then(() => scene.remove(bete)); break; }
      case 'dj': videur.cible = 'talkie'; videur.humeur = 'doute'; envol('📻', 2, -.35, 2.55, 1.2, .2); await attendre(.9); if (perdu()) return; envol('🎧', 4, PORTE_X, 2.3, -.6); reaction('🤔'); await attendre(.9); if (perdu()) return; break;
      case 'titre': videur.cible = 'ouvre'; videur.humeur = 'content'; reaction('🤩'); await attendre(.8); if (perdu()) return; videur.cible = 'rire'; reaction('😂'); envol('👑', 3, x, 1.9, z + .2); await attendre(1.1); if (perdu()) return; break;
      case 'compliment': videur.cible = 'muscles'; videur.humeur = 'content'; reaction('😊'); envol('✨', 8, -.45, 2.45, 1.25); joues.forEach(j => j.visible = true); await attendre(1.6); if (perdu()) return; joues.forEach(j => j.visible = false); break;
      case 'mineur': videur.cible = 'donne'; videur.humeur = 'content'; { const s = emoji('🍭', -.05, 1.95, 1.3, .45); await attendre(1.2); if (perdu()) return; await anime(.4, k => s.position.set(-.05 + (x + .05) * k, 1.95 - .5 * k, 1.3 + (z + .25 - 1.3) * k)); if (perdu()) return; jeter(s); } p.humeur = 'triste'; p.cible = 'triste'; await attendre(.5); if (perdu()) return; break;
      case 'triste': videur.cible = 'calin'; videur.humeur = 'triste'; p.humeur = 'triste'; p.cible = 'triste'; reaction('🥹'); envol('💧', 6, x, 1.7, z + .2, .3); await attendre(.8); if (perdu()) return; envol('❤️', 6, .05, 1.8, .7); await attendre(.9); if (perdu()) return; break;
      case 'anniv': videur.cible = 'danse'; videur.humeur = 'content'; p.cible = 'saut'; { const s = emoji('🎂', .35, 1.35, .95, .6); envol('🎈', 8, .3, 1.3, .7, 1.3, 2); pluie(90, .3, 3.1, .5); await attendre(1.8); if (perdu()) return; jeter(s); } break;
      case 'mystere': videur.cible = 'reflechit'; videur.humeur = 'doute'; envol('❓', 6, -.35, 2.65, 1.2); reaction('🤨'); await attendre(1.4); if (perdu()) return; break;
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
    const g = groupe(1.02, -1.4, 1.42, scene), vert = mat(0x2f8f5b), fonce = mat(0x1d5c3a);
    mesh(boite(.85, .65, .6), vert, 0, .33, 0, g); mesh(boite(.92, .07, .66), fonce, 0, .67, 0, g);
    const couv = groupe(0, .72, -.33, g); mesh(boite(.9, .05, .66), fonce, 0, 0, .33, couv); couv.rotation.x = -1.9;
    const eti = emoji('🗑️', 1.02, .45, 1.78, .35);
    await anime(.4, k => g.position.y = -1.4 + 1.4 * k); if (perdu()) return;
    videur.cible = 'donne'; p.cible = 'panique';
    const x = p.racine.position.x, z = p.racine.position.z;
    await anime(.9, k => { p.racine.position.set(x + (1.02 - x) * k, Math.sin(k * Math.PI) * 1.8 + k * .25, z + (1.42 - z) * k); if (perdu()) return; p.racine.rotation.z = -k * Math.PI * 2; });
    await anime(.3, k => { p.racine.position.y = .25 - k * .5; p.racine.scale.setScalar(Math.max(.05, 1 - k)); });
    await anime(.18, k => couv.rotation.x = -1.9 * (1 - k)); if (perdu()) return; secousse = .45; envol('🍌', 3, 1.02, .85, 1.65); envol('💨', 3, 1.02, .75, 1.65);
    videur.cible = 'rire'; videur.humeur = 'content'; reaction('😂');
    await attendre(.9); if (perdu()) return; await anime(.35, k => g.position.y = -1.6 * k); if (perdu()) return; scene.remove(g); jeter(eti);
  }
  let plan = 0, planVise = 0;
  Object.assign(api, {
    gag, tic,
    zoom(on) { planVise = on ? 1 : 0; },
    async jeter(p) { await benne(p); retirer(p); videur.cible = 'crois'; videur.humeur = 'neutre'; },
  });

  const descente = .055; // cadrage remonté : tête/buste de Marco au-dessus du HUD bas (cadeaux + compteurs + boutons)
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
  const feu = (x, y) => { lueur2(x, y, .55); for (let i = 0; i < 46; i++) { const c = vit[suivant = (suivant + 1) % NC]; const a = rnd(0, 6.28), f = rnd(.8, 2.6); c.p.set(x, y, .55); c.v.set(Math.cos(a) * f, Math.sin(a) * f + 1, rnd(-.5, .5)); c.vie = rnd(.9, 1.7); } };
  function effetCadeau(niveau) {
    if (niveau === 1) { envol('🌹', 5, .45, 1.1, .8, 1, 1.6, .34); envol('💖', 6, -.4, 2.0, 1.25, .8, 1.6, .28); return; }
    if (niveau === 2) { const g = generationScene; envol('🪙', 14, .4, 1, .9, 1.5, 2, .28); [[-.7, 2.9], [1.25, 2.5], [.35, 3.2]].forEach(([x, y], i) => attendre(i * .35).then(() => { if (g === generationScene) feu(x, y); })); return; }
    { const g = generationScene; [0, 1, 2, 3, 4, 5, 6, 7].forEach(i => attendre(i * .5).then(() => { if (g === generationScene) feu(rnd(-.9, 1.5), rnd(1.9, 3.3)); })); }
    envol('👑', 6, .4, 1.3, 1.0, 1.5, 2.2, .4); secousse = .6;
    bouleDisco.visible = true;
    const jeton = ++jetonDisco;
    anime(5.5, (k, t2) => { if (jeton !== jetonDisco) return; bouleDisco.position.set(PORTE_X, 2.75 + Math.max(0, 1 - k * 7) * 1.7 + Math.max(0, k * 7 - 6) * 1.7, -.55); bouleDisco.rotation.y = t2 * 3; })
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
      // dégradé effets (en plus du DPR) : 2 fenêtres lentes -> niveau 1,
      // 4 -> niveau 2 ; remontée seulement après 3 fenêtres rapides.
      if (fps < 40) { compteurLent++; compteurRapide = 0; }
      else if (fps >= 56) { compteurRapide++; compteurLent = 0; }
      else compteurLent = Math.max(0, compteurLent - 1);
      const vise = compteurLent >= 6 ? 3 : compteurLent >= 4 ? 2 : compteurLent >= 2 ? 1 : niveauDegrade;
      if (batterieFaible) { niveauDegrade = Math.max(niveauDegrade, 1); if (ratio > 1.6) { ratio = 1.6; taille(); } }
      if (vise > niveauDegrade) niveauDegrade = vise;
      else if (niveauDegrade > 0 && compteurRapide >= 3) { niveauDegrade--; compteurRapide = 0; }
      faisceaux.forEach(f => f.visible = niveauDegrade < 1);
      feux.forEach(f => f.visible = niveauDegrade < 2);
      etoiles.visible = niveauDegrade < 2;
      reflets.forEach(r => r.material.opacity = [1, .7, .45, .25][niveauDegrade] * (r.userData.op ??= r.material.opacity));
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
    videur.racine.position.x = MARCO_X + Math.sin(t * .9) * .04 * repos;
    videur.racine.rotation.y = .34 + Math.sin(t * .43) * .12 * repos; // trois-quarts vers l'invité
    videur.tete.rotation.x += beat * .08 * repos;
    videur.tete.rotation.y += Math.sin(t * .55) * Math.abs(Math.sin(t * .21)) * .42 * repos;
    videur.jd.g.rotation.x += beat * .16 * repos;
    fete = Math.max(0, fete - dt);
    portes.forEach((p, i) => p.rotation.y += ((i ? 1 : -1) * (.17 + porteOuverte.v * .83) * 1.62 - p.rotation.y) * Math.min(1, dt * 7)); // entrouvertes au repos
    lumiereSol.material.opacity += ((.14 + porteOuverte.v * .62) - lumiereSol.material.opacity) * dt * 6;
    interieur.intensity = 9 + beat * 7 + porteOuverte.v * 16;
    rose.intensity = 13 + beat * 6; cyan.intensity = 13 - beat * 5;
    haloEnseigne.material.opacity = (.3 + beat * .16) * (Math.sin(t * 23.7) > .985 ? .55 : 1); // micro-scintillement enseigne
    neonCyan.opacity = .86 + .14 * Math.sin(t * 2.3); neonRose.opacity = .86 + .14 * Math.sin(t * 2.3 + 2.1); neonOr.opacity = .9 + .1 * beat;
    feux.forEach((f, i) => { f.material.opacity = .35 + .55 * Math.abs(Math.sin(t * 3.1 + i * 1.7)); f.position.x = PORTE_X + Math.sin(t * 1.3 + i * 2) * .5; });
    if (niveauDegrade < 3) ombres.forEach((o, i) => { o.position.y = Math.abs(Math.sin(temps * Math.PI + i)) * .14; o.rotation.z = Math.sin(t * 3 + i) * .12; }); // silhouettes figées au palier 3
    faisceaux.forEach((f, i) => { f.rotation.z = (i ? -1 : 1) * (.25 + Math.sin(t * (fete ? 3.5 : .7) + i) * .35); f.material.opacity = fete ? .16 : .05 + beat * .03; });
    if (fete && Math.random() < dt * [16, 9, 5, 0][niveauDegrade]) pluie(16, rnd(-.8, 1.6), 3.9, rnd(-.3, 1.4));
    flash.material.opacity = Math.max(0, flash.material.opacity - dt * 3.5);
    let confettisActifs = false;
    vit.forEach((c, i) => {
      if (c.vie <= 0) return;
      confettisActifs = true;
      c.vie -= dt; c.v.y -= 4.2 * dt; c.v.multiplyScalar(1 - dt * .9); c.p.addScaledVector(c.v, dt); if (c.p.y < .03) { c.p.y = .03; c.v.set(0, 0, 0); }
      mtx.position.copy(c.p); mtx.rotation.set(t * 6 + c.r, t * 4 + c.r, c.r); mtx.scale.setScalar(c.vie > 0 ? 1 : 0); mtx.updateMatrix(); confettis.setMatrixAt(i, mtx.matrix);
    });
    if (confettisActifs) confettis.instanceMatrix.needsUpdate = true;
    // caméra proposition 3 : léger trois-quarts, Marco gros plan à gauche,
    // porte/file en profondeur à droite ; zoom = vrai gros plan Marco.
    const etroit = Math.max(1, (9 / 16) / camera.aspect);
    secousse = Math.max(0, secousse - dt);
    plan += (planVise - plan) * (1 - Math.exp(-dt * 6));
    camera.position.set(
      .3 + Math.sin(t * .23) * .14 * (1 - plan) - .55 * plan + (Math.random() - .5) * secousse * .14,
      2.28 + Math.sin(t * .31) * .05 + .3 * plan + (Math.random() - .5) * secousse * .14,
      (7.15 - 2.6 * plan) * etroit);
    camera.lookAt(.24 - .7 * plan, 1.08 + .85 * plan, -.4 + 1.35 * plan);
    // visage de Marco : lunettes qui glissent, sourire
    const surpris = videur.humeur === 'surpris';
    lunettes.position.y += ((surpris ? -.075 : 0) - lunettes.position.y) * Math.min(1, dt * 14);
    if (surpris) videur.yeux.forEach(y => y.scale.set(1.45, 1.45, 1)); else videur.yeux.forEach(y => y.scale.x = y.scale.z = 1);
    if (machoire) machoire.position.y = .1 - (videur.parle > 0 ? Math.abs(Math.sin(t * 17)) * .022 : 0);
    if (!contextePerdu) { try { rendu.render(scene, camera); } catch {} }
  }
  requestAnimationFrame(boucle);
  return api;
}
