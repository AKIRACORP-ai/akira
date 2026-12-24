// Chef d'orchestre : accroche les tissus, suit le défilement, le doigt, le vent et l'heure.
import { Tissu, installerRust, libererRust } from './tissu.js';
import { Rendu } from './rendu.js';
import { imprimer, ENCRES } from './imprimes.js';
import { lumiere, aHeureDeParis, heureDeParis } from './soleil.js';
import { Son } from './son.js';

const $ = s => document.querySelector(s), racine = document.documentElement;
const params = new URLSearchParams(location.search);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lineaire = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const borne = (x, a, b) => Math.max(a, Math.min(b, x));

// p : téléphone tenu droit, l : écran large. Tailles en mètres. x : décalage en mètres dans l'étape.
// sous les manches, le t-shirt n'existe pas : le calcul doit le savoir
const horsTee = (u, v) => v > 0.36 && (u < 0.19 || u > 0.81);
const CORDE = [
  { etape: 0, nom: 'accueil', p: [1.3, 1.2], l: [2.45, 1.98], pinces: [0, 0.5, 1], mou: 0.035, fond: ENCRES.rouge, envers: '#8e0c20' },
  { etape: 1, nom: 'portail', video: 'media/portail.mp4', ratio: 9 / 16, p: [0.9, 1.56], fixe: true, l: [1.24, 2.16], pinces: [0, 1], fond: '#16131f', envers: '#2a2438', marge: 0.03, lueur: 0.55, opaque: 0.5 },
  { etape: 2, nom: 'trajet', video: 'media/trajet.mp4', ratio: 16 / 9, p: [1.3, 0.86], fixe: true, l: [2.55, 1.6], pinces: [0, 0.33, 0.67, 1], fond: ENCRES.lin, envers: '#dcdad2', marge: 0.045, lueur: 0.42, opaque: 0.4 },
  { etape: 3, nom: 'pain', p: [1.14, 1.46], l: [1.75, 2.0], pinces: [0, 0.5, 1], fond: ENCRES.ecru, envers: '#cfc3ab' },
  { etape: 4, nom: 'etal', x: [-0.45, -0.8], p: [0.41, 1.36], l: [0.7, 2.18], pinces: [0, 1], fond: '#f6efe4', envers: '#e6dccb', opaque: 0.3 },
  { etape: 4, nom: 'ciseaux', x: [0, 0], p: [0.41, 1.5], l: [0.7, 2.3], pinces: [0, 1], fond: '#f6efe4', envers: '#e6dccb', opaque: 0.3 },
  { etape: 4, nom: 'zinc', x: [0.45, 0.8], p: [0.41, 1.28], l: [0.7, 2.08], pinces: [0, 1], fond: '#f6efe4', envers: '#e6dccb', opaque: 0.3 },
  { etape: 5, nom: 'tee', p: [1.44, 1.24], fixe: true, l: [2.4, 2.02], pinces: [0.07, 0.33, 0.67, 0.93], mou: 0.06, leger: horsTee, fond: ENCRES.noir, envers: '#34343d', opaque: 0.45, lueur: 0.3 },
  { etape: 6, nom: 'rust', p: [1.2, 1.5], l: [2.45, 1.98], pinces: [0, 0.5, 1], fond: ENCRES.jaune, envers: '#c99a0c' },
  { etape: 7, nom: null, fil: true, p: [1.2, 1.5], l: [2.3, 1.95], pinces: [0, 0.5, 1], fond: '#f4f3f0', envers: '#ff4a3d' },
  { etape: 8, nom: null, dessin: true, p: [1.2, 1.42], l: [2.45, 1.98], pinces: [0, 0.5, 1], fond: '#fbfaf6', envers: '#e9e6dd' },
];
const BOIS = lineaire('#d9b98a'), CLAIR = lineaire('#f4f3f0'), SOMBRE = lineaire('#1b1a26');

let rendu;
try {
  if (window.sans3d) throw new Error('pas de carte graphique utilisable');
  rendu = new Rendu($('#toile'));
  await Promise.all([rendu.pret(), installerRust(window.tissuRust ?? fetch(new URL('tissu.wasm', import.meta.url)))]);
  // réseau très lent : la page simple a déjà pris la place. On ne la retire pas sous les yeux de quelqu'un qui lit.
  if (racine.classList.contains('scene') || scrollY < 40) { racine.classList.add('scene'); demarrer(); }
}
catch (e) { console.warn('Scène 3D indisponible, page simple affichée :', e.message); racine.classList.remove('scene'); }

function demarrer() {
  const toile = $('#toile'), rail = $('.rail'), piste = $('.piste'), etapes = [...document.querySelectorAll('.etape')], N = etapes.length;
  const son = new Son();

  // ---------------------------------------------------------------- cadre
  let L, H, large, visL, haut, corde0, etoffes = [], cotes = [], places = [];
  // en Rust, un tissu coûte huit fois moins : on s'offre une trame deux fois plus serrée et plus de petits pas
  const fin = Tissu.enRust(); let pas = fin ? 12 : 8; if (!fin) $('#langage').textContent = 'JavaScript';
  const pasEtape = () => (piste.offsetHeight - innerHeight) / (N - 1) || 1;
  const tactile = matchMedia('(pointer: coarse)').matches;

  function cadrer() {
    const l = toile.clientWidth, h = toile.clientHeight, neuf = l !== L || Math.abs(h - H) > 2;
    if (!neuf) return;
    const avant = large; L = l; H = h; large = l >= h;
    haut = large ? 3.0 : 3.2; corde0 = (large ? 0.40 : 0.38) + (large ? 0 : 0);
    visL = (haut * L) / H;
    rendu.cadrer(L, H, Math.min(devicePixelRatio || 1, 2), haut, corde0);
    places = etapes.map(e => { const r = e.querySelector('.etiquette').getBoundingClientRect(); return r.top - $('.cadre').getBoundingClientRect().top; });
    cotes = etapes.map(e => (!large ? 0 : e.classList.contains('gauche') ? 0.185 : e.classList.contains('droite') ? -0.185 : 0));
    etoffes.forEach(e => e.image && !e.video && avant !== large && rendu.gl.deleteTexture(e.image));
    accrocher(avant === large);
  }

  const centre = (etape, x = 0) => etape * visL + cotes[etape] * visL + x;
  // définie ici et non dans accrocher : là-bas, elle retiendrait en mémoire tous les anciens tissus à chaque rotation de l'écran
  const clac = (c, tenue) => { son.pince(tenue); if (!tenue) navigator.vibrate?.(12); };
  function accrocher(garder) {
    const anciens = etoffes; libererRust();
    etoffes = CORDE.map((o, k) => {
      let [l, h] = large ? o.l : o.p;
      // la place réelle : entre la corde et le haut de l'étiquette sur téléphone, à côté d'elle sur grand écran
      const largeurMax = visL * (large ? 0.52 : 0.9), dispo = large ? haut * 0.70 : Math.max(0.95, (places[o.etape] / H) * haut - corde0 - 0.05);
      let f = o.x ? (large ? Math.min(1, largeurMax / 2.35) : visL / 1.44) : large ? Math.min(1, largeurMax / l) : largeurMax / l;
      const dx = o.x ? o.x[large ? 1 : 0] * f : 0;
      if (o.fixe) f = Math.min(f, dispo / h);                    // imprimé à proportions fixes : on réduit l'ensemble
      l *= f; h = o.fixe ? h * f : large ? Math.min(dispo, h * Math.max(f, 0.86)) : borne(h * f, 0.75, dispo);
      const maille = (large ? 0.078 : 0.054) * (fin ? 0.68 : 1), nx = Math.max(9, Math.round(l / maille) + 1), ny = Math.max(12, Math.round(h / maille) + 1);
      const sim = new Tissu({ nx, ny, l, h, x: centre(o.etape, dx) - l / 2, y: 0, pinces: o.pinces, mou: o.mou ?? (o.video ? 0.03 : 0.05), leger: o.leger, masse: o.leger ? 0.26 : 0.2 });
      sim.surPince = clac;
      const m = (o.marge ?? 0) * Math.min(l, h) * 1.4;
      let zone = [0, 0, 1, 1];
      if (o.video) { // la vidéo garde ses proportions, le reste du drap est une marge
        let w = l - 2 * m, v = w / o.ratio; if (v > h - 2 * m) { v = h - 2 * m; w = v * o.ratio; }
        zone = [(l - w) / 2 / l, (h - v) / 2 / h, w / l, v / h];
      }
      const a = garder ? anciens[k] : null;
      return { o, k, sim, gpu: rendu.preparer(sim, fin ? 2 : 3), zone, fond: lineaire(o.fond), envers: lineaire(o.envers), fil: o.fil, opaque: o.opaque ?? 0, lueur: o.lueur ?? 0, video: anciens[k]?.video, film: anciens[k]?.film, brut: anciens[k]?.brut, image: a?.image ?? (o.video ? anciens[k]?.image : null), masque: a?.masque ?? null, demande: !!a?.image || !!anciens[k]?.video, pret: 0, calme: 0 };
    });
    for (const e of anciens) { rendu.gl.deleteTexture(e.gpu.tex); if (!garder && e.masque) rendu.gl.deleteTexture(e.masque); }
    for (const e of etoffes) if (e.image) e.pret = 1;
  }
  /** Laisse retomber le tissu avant de le montrer, pour ne jamais le voir se mettre en place. */
  function stabiliser(e, tours) { for (let i = 0; i < tours && e.calme < 26; i++, e.calme++) e.sim.avancer(1 / 45, 6, (x, y, s) => vent(x, y, s, temps - (26 - e.calme) / 45), hauteurCorde); }

  const hauteurCorde = x => -0.016 * Math.cos((((x / visL) % 1) + 1) * 6.2832) + 0.016 * Math.sin(x * 0.7) * 0.3;

  // ---------------------------------------------------------------- vent
  const h1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const b1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };
  let temps = 0, force = calme ? 0.6 : 1.25, rafale = 0, xSouffle = 0, leve = 1;
  function vent(x, y, s, t = temps) {
    const g = (rafale + 0.45 + 0.9 * b1(t * 0.42 + x * 0.16) * b1(t * 0.17 + 9)) * leve;
    const onde = Math.sin(x * 2.1 - t * 1.7 + Math.sin(y * 1.9 + t * 0.6)) * 0.6 + Math.sin(x * 5.2 + y * 3.1 - t * 3.1) * 0.28;
    s[0] = force * g * (0.55 + 0.35 * Math.sin(t * 0.31 + y));
    s[1] = force * g * 0.12 * onde;
    s[2] = force * g * (onde * 1.15 + 0.35 * Math.sin(t * 0.53));
    if (son.souffle > 0.02) { const d = Math.exp(-((x - xSouffle) ** 2 + (y + 0.75) ** 2) / 0.55); s[2] -= son.souffle * 13 * d; s[1] += son.souffle * 2.5 * d; }
  }

  // ---------------------------------------------------------------- heure et lumière
  let heureChoisie = params.has('heure') ? borne(+params.get('heure') || 0, 0, 24) : null, L0, derniereLumiere = -1, teinteBarre = '';
  const champH = $('#heure'), champV = $('#vent');
  const lire = h => `${Math.floor(h) % 24} h ${String(Math.floor((h % 1) * 60 + 1e-6)).padStart(2, '0')}`;
  function majLumiere(maintenant) {
    if (maintenant - derniereLumiere < 900 && derniereLumiere >= 0) return;
    derniereLumiere = maintenant;
    const d = heureChoisie === null ? new Date() : aHeureDeParis(Math.min(heureChoisie, 23.99)), h = heureChoisie ?? heureDeParis(d);
    L0 = lumiere(d);
    if (heureChoisie === null) champH.value = h;
    const t = lire(h); if ($('#heure-lue').textContent !== t) $('#heure-lue').textContent = t;
    const ciel = 'rgb(' + L0.zenith.map(c => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))).join(',') + ')';
    if (ciel !== teinteBarre) { teinteBarre = ciel; $('meta[name="theme-color"]').content = ciel; racine.style.backgroundColor = ciel; }
  }
  champH.addEventListener('input', () => { heureChoisie = +champH.value; derniereLumiere = -1; });
  $('#maintenant').addEventListener('click', () => { heureChoisie = null; derniereLumiere = -1; });
  const motsVent = [[0.15, 'calme plat'], [1.2, 'petit air'], [2.6, 'brise'], [4.4, 'bon vent'], [6, 'grand vent'], [9, 'tempête']];
  const majVent = () => { $('#vent-lu').textContent = motsVent.find(([m]) => force <= m)[1]; };
  if (params.has('vent')) force = borne(+params.get('vent') || 0, 0, 7);
  champV.value = force; majVent();
  champV.addEventListener('input', () => { force = +champV.value; majVent(); });

  // ---------------------------------------------------------------- défilement
  let p = 0, cible = 0, loupe = 0, veutLoupe = false;
  const lireDefilement = () => { cible = borne(scrollY / pasEtape(), 0, N - 1); };
  const aller = (k, doux = !calme) => scrollTo({ top: k * pasEtape(), behavior: doux ? 'smooth' : 'instant' });
  const indice = id => etapes.findIndex(e => e.id === id);
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="#"]'); if (!a) return;
    const k = indice(a.getAttribute('href').slice(1)); if (k < 0) return;
    e.preventDefault(); $('#sommaire').hidePopover?.(); aller(k, !calme && Math.abs(k - cible) < 3); history.replaceState(null, '', '#' + etapes[k].id);
    etapes[k].tabIndex = -1; etapes[k].focus({ preventScroll: true });
  });
  // le clavier amène l'étape qui contient l'élément visé
  $('.cadre').addEventListener('focusin', e => { const k = etapes.indexOf(e.target.closest('.etape')); if (k >= 0 && e.target !== etapes[k] && Math.abs(k - cible) > 0.4) aller(k, false); });
  addEventListener('keydown', e => {
    if (e.target.matches?.('input') || e.altKey || e.ctrlKey || e.metaKey) return;
    const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); aller(borne(Math.round(cible) + s, 0, N - 1)); }
  });
  addEventListener('scroll', () => { lireDefilement(); if (veutLoupe && Math.abs(cible - 6) > 0.25) basculerLoupe(false); }, { passive: true });
  const bLoupe = $('#loupe');
  function basculerLoupe(v) { veutLoupe = v; bLoupe.setAttribute('aria-pressed', v); bLoupe.textContent = v ? 'Prendre du recul' : 'Lire le tissu de près'; }
  bLoupe.addEventListener('click', () => basculerLoupe(!veutLoupe));

  // ---------------------------------------------------------------- le drap blanc : on y dessine, puis on garde ou on envoie l'image
  const bPartage = $('#partager'), bEfface = $('#effacer');
  const feuille = {
    toile: document.createElement('canvas'), sale: false, vide: true,
    preparer(ratio) { if (this.ratio && Math.abs(this.ratio - ratio) < 0.01) return; this.ratio = ratio; const t = this.toile; t.width = ratio > 1 ? 1536 : 1024; t.height = Math.round(t.width / ratio); this.effacer(); },
    effacer() { const c = this.toile.getContext('2d'); c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, this.toile.width, this.toile.height); this.sale = true; this.vide = true; bPartage.hidden = bEfface.hidden = true; this.inviter(); },
    /** Au crayon sur le drap vide ; le premier coup de feutre l'efface, donc il n'est jamais dans l'image gardée. */
    async inviter() {
      await document.fonts.load('600 40px "Hanken Grotesk"').catch(() => {}); if (!this.vide) return;
      const t = this.toile, c = t.getContext('2d'), l = t.width, y = t.height * 0.46;
      c.fillStyle = c.strokeStyle = '#8d877b'; c.textAlign = 'center'; c.font = `600 ${l * 0.085}px "Hanken Grotesk", sans-serif`; c.fillText('Dessine ici', l / 2, y);
      c.lineWidth = l * 0.007; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i <= 60; i++) { const u = i / 60; c.lineTo(l * (0.31 + 0.38 * u), y + l * (0.052 + 0.016 * Math.sin(u * 21) * (1 - u * 0.4))); }
      c.stroke(); this.sale = true;
    },
    trait(a, b, e) {
      const t = this.toile, c = t.getContext('2d'); if (this.vide) { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, t.width, t.height); }
      c.strokeStyle = c.fillStyle = ENCRES.rouge; c.lineCap = c.lineJoin = 'round'; c.lineWidth = (0.026 / e.sim.l) * t.width;
      c.beginPath(); c.moveTo(a[0] * t.width, a[1] * t.height); c.lineTo(b[0] * t.width + 0.01, b[1] * t.height); c.stroke();
      this.sale = true; if (this.vide) { this.vide = false; bPartage.hidden = bEfface.hidden = false; }
    },
  };
  bEfface.addEventListener('click', () => feuille.effacer());
  bPartage.addEventListener('click', () => feuille.toile.toBlob(async b => {
    const f = new File([b], 'mon-idee-pour-akira.png', { type: 'image/png' });
    try { if (tactile && navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png'));
  let libre = true;   // vrai : le navigateur gère le défilement vertical ; faux : sur le drap blanc, le doigt dessine

  // ---------------------------------------------------------------- la main
  let saisie = null, souris = null;
  const local = e => { const r = toile.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const proches = () => etoffes.filter(e => e.visible);
  addEventListener('pointerdown', () => { for (const e of etoffes) if (e.video) e.video.refus = false; }, true);
  toile.addEventListener('pointerdown', e => {
    if (e.button) return;
    const [x, y] = local(e); let m = null;
    const drap = etoffes.find(t => t.o.dessin && t.visible), uv = drap?.sim.piquer(x, y, rendu.projeter);
    if (uv) { saisie = { id: e.pointerId, drap, uv }; feuille.trait(uv, uv, drap); toile.setPointerCapture(e.pointerId); return; }
    for (const t of proches()) { const v = t.sim.viser(x, y, rendu.projeter, large ? 60 : 46); if (v.i >= 0 && (!m || v.d < m.d)) m = { ...v, t }; }
    if (m) { const k = m.i * 3; saisie = { id: e.pointerId, t: m.t, z: m.t.sim.p[k + 2] }; const [X, Y] = rendu.deprojeter(x, y, saisie.z); m.t.sim.prise = { i: m.i, x: X, y: Y, z: saisie.z }; racine.classList.add('attrape'); }
    else saisie = { id: e.pointerId, glisse: true, x, y0: y, y: scrollY };
    toile.setPointerCapture(e.pointerId);
  });
  toile.addEventListener('pointermove', e => {
    const [x, y] = local(e);
    if (saisie?.id === e.pointerId) {
      if (saisie.drap) { const uv = saisie.drap.sim.piquer(x, y, rendu.projeter); if (uv) { feuille.trait(saisie.uv ?? uv, uv, saisie.drap); const [X, Y] = rendu.deprojeter(x, y, 0); saisie.drap.sim.souffler(X, Y, 0.1, 0, 0, -0.12); } saisie.uv = uv; return; }
      if (saisie.glisse) { scrollTo({ top: saisie.y + ((saisie.x - x) / L) * pasEtape() * 1.25 + (libre ? 0 : saisie.y0 - y), behavior: 'instant' }); return; }
      const c = saisie.t.sim.prise; saisie.z = Math.min(0.42, saisie.z + 0.012); const [X, Y] = rendu.deprojeter(x, y, saisie.z);
      if (c) { c.x = X; c.y = Y; c.z = saisie.z; }
    } else if (e.pointerType === 'mouse') { // la souris qui passe fait un courant d'air
      if (souris) { const [X, Y] = rendu.deprojeter(x, y, 0), a = (x - souris[0]) / 90, b = (souris[1] - y) / 90, f = Math.min(1, Math.hypot(a, b));
        if (f > 0.02) for (const t of proches()) t.sim.souffler(X, Y, 0.16, a * 0.7, b * 0.7, -f * 0.75); }
      souris = [x, y];
    }
  });
  const lacher = e => { if (saisie?.id !== e.pointerId) return; if (saisie.t) saisie.t.sim.prise = null; saisie = null; racine.classList.remove('attrape'); };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) toile.addEventListener(n, lacher);
  toile.addEventListener('pointerleave', () => { souris = null; });

  // ---------------------------------------------------------------- son et micro
  $('#son').addEventListener('click', async e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); await son.basculer(on); });
  const bMicro = $('#micro'), bSouffle = $('#souffler'), notes = [$('#note-micro'), $('#note-souffle')];
  async function basculerMicro() {
    const on = !son.ecoute; let mot;
    try { await son.ecouter(on); mot = on ? 'Vas-y, souffle sur l’écran. Rien n’est enregistré ni envoyé.' : 'Micro coupé.'; }
    catch { mot = 'Le micro n’est pas accessible. Autorise-le dans les réglages du navigateur, ou pousse le vent dans « Ciel et vent ».'; }
    for (const b of [bMicro, bSouffle]) b.setAttribute('aria-pressed', son.ecoute);
    bMicro.textContent = son.ecoute ? 'Couper le micro' : 'Souffler dans le micro'; bSouffle.textContent = son.ecoute ? 'Couper le micro' : 'Souffler dessus';
    for (const n of notes) { n.hidden = false; n.textContent = mot; }
  }
  bMicro.addEventListener('click', async () => { await basculerMicro(); if (son.ecoute) setTimeout(() => $('#ciel').hidePopover?.(), 1600); });
  bSouffle.addEventListener('click', basculerMicro);

  // ---------------------------------------------------------------- imprimés, chargés quand on s'en approche
  function charger(e) {
    if (e.demande) return; e.demande = true;
    if (e.o.fil) { e.pret = 1; return; }
    if (e.o.dessin) { feuille.preparer(e.sim.l / e.sim.h); e.image = rendu.texture(feuille.toile); e.pret = 1; return; }
    if (e.o.video) {
      const i = new Image(); i.onload = () => { if (!e.image) e.image = rendu.texture(i); e.pret = 1; }; i.src = e.o.video.replace('.mp4', '.webp'); return;
    }
    const densite = (H / haut) * Math.min(devicePixelRatio || 1, 2.5) * (e.o.nom === 'rust' ? 2.2 : 1.15);
    imprimer(e.o.nom, e.sim.l, e.sim.h, densite).then(({ image, masque }) => { e.image = rendu.texture(image); e.masque = masque ? rendu.texture(masque) : null; e.pret = 1; })
      .catch(x => { console.warn('imprimé', e.o.nom, x); e.pret = 1; });
  }
  const reseau = navigator.connection, econome = !!reseau?.saveData || /2g|3g/.test(reseau?.effectiveType ?? '');   // forfait serré : l'affiche suffit
  /** Le film lui-même n'est téléchargé que si le visiteur part vers lui : l'affiche suffit avant. */
  function chargerFilm(e) {
    const v = e.video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: e.o.video });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  }
  function animerVideo(e) {
    const v = e.video;
    // en économie d'énergie, l'iPhone refuse la lecture automatique : l'affiche reste, et on retente au prochain toucher
    if (e.visible && v.paused && !document.hidden && !v.refus) v.play().catch(() => { v.refus = true; }); else if (!e.visible && !v.paused) v.pause();
    if (e.visible && !v.paused && v.readyState >= 2 && v.currentTime !== e.tVideo) { e.tVideo = v.currentTime; e.film = rendu.textureVideo(v, e.film);
      if (!e.brut && rendu.noire(e.film, v.videoWidth, v.videoHeight)) return;                             // l'affiche reste tant qu'aucune vraie image n'est passée
      e.image = e.film; e.brut = true; e.pret = 1; }
  }

  // ---------------------------------------------------------------- mesures affichées, toutes réelles
  let cadence = 60, mesureA = 0;
  function mesurer(t) {
    if (t - mesureA < 700) return; mesureA = t;
    const f = etoffes.find(e => e.o.fil).sim.nbFils, nf = n => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
    $('#nb-fils').textContent = nf(f); $('#nb-pas').textContent = nf(Math.round((cadence * pas) / 10) * 10);
    const ko = performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).reduce((s, r) => s + (r.encodedBodySize || 0), 0) / 1024;
    $('#mesures').textContent = `En direct : ${Math.round(cadence)} images par seconde, ${nf(Math.round(ko))} Ko chargés jusqu’ici, vidéos comprises.`;
  }

  // ---------------------------------------------------------------- netteté : on part net, on monte si l'appareil suit, on allège ce qui coûte s'il peine
  const NIVEAUX = [0.72, 0.86, 1, ...(devicePixelRatio >= 2.5 ? [1.25] : [])]; let niveau = 2, aise = 0, plafond = NIVEAUX.length - 1;
  function ajuster(brut) {
    if (images < 50) return;
    lentes = brut > 0.0235 ? lentes + 1 : Math.max(0, lentes - 2); aise = brut < 0.0185 ? aise + 1 : Math.max(0, aise - 6);
    if (lentes > 40) {
      lentes = aise = 0;
      if (cout > 6 && pas > 6) pas = pas > 8 ? 8 : 6;
      else if (cout < 14 && niveau > 0) { plafond = --niveau; rendu.echelle = NIVEAUX[niveau]; }        // ce palier était trop haut : on n'y remonte plus
    } else if (aise > 150 && niveau < plafond) { aise = 0; rendu.echelle = NIVEAUX[++niveau]; }
  }

  // ---------------------------------------------------------------- boucle
  let avant = performance.now(), reste = 0, lentes = 0, images = 0, cout = 0;
  const pinces = [], fige = params.has('fige');
  function boucle(t) {
    if (rendu.gl.isContextLost()) return;
    requestAnimationFrame(boucle);
    const brut = Math.min(0.1, (t - avant) / 1000); avant = t; if (brut <= 0) return;
    cadence += (1 / brut - cadence) * 0.05; images++;
    ajuster(brut);
    cadrer(); majLumiere(t);
    p += (cible - p) * (calme ? 1 : 1 - Math.exp(-brut * 11)); if (Math.abs(cible - p) < 0.0004) p = cible;
    rail.style.transform = `translate3d(${-p * 100}%,0,0)`;

    loupe += ((veutLoupe ? 1 : 0) - loupe) * (calme ? 1 : 1 - Math.exp(-brut * 5)); if (loupe < 0.001) loupe = 0;
    if (loupe) { const z = 1 + loupe * (large ? 3.4 : 2.6), h = haut / z, cx = cotes[6] * visL, balade = Math.sin(t / 5200) * 0.3 * loupe;
      rendu.cadrer(L, H, Math.min(devicePixelRatio || 1, 2), h, 0); const pan = large ? 0.16 * (visL / z) : 0; rendu.cy = (corde0 - haut / 2) * (1 - loupe) + (-0.62 + balade * 0.7) * loupe - (large ? 0 : 0.12 * loupe / z); rendu.camera(p * visL + (cx - pan + balade) * loupe); }
    else { rendu.cadrer(L, H, Math.min(devicePixelRatio || 1, 2), haut, corde0); rendu.camera(p * visL); }

    const dt = fige ? 0 : brut; temps += dt; xSouffle = rendu.cx;
    rafale += (0 - rafale) * dt * 1.2; leve = Math.min(1, leve + dt * 0.3);
    son.suivre(force * (0.6 + 0.8 * b1(temps * 0.42)) + son.souffle * 8, agitation());
    reste = Math.min(reste + dt, 1 / 30);
    const demi = visL / 2 + (large ? 0.25 : 0.14), faire = []; pinces.length = 0;
    for (const e of etoffes) {
      const d = Math.abs(e.sim.x + e.sim.l / 2 - rendu.cx) - e.sim.l / 2; e.visible = d < demi; e.loin = d > visL * 0.3;   // un tissu qui dépasse à peine du bord mérite moins de calcul
      if (d < demi + visL * 1.3 || (images > 240 && !e.o.video)) charger(e);
      if (e.o.video && !e.video && !econome && p > 0.03 && d < demi + visL * 0.4) chargerFilm(e);
      if (e.video) animerVideo(e);
      if (e.o.dessin && e.image && feuille.sale) { feuille.sale = false; rendu.rafraichir(e.image, feuille.toile); }
      if (!e.visible) { if (d < demi + visL * 1.3) stabiliser(e, 1); continue; }
      if (e.calme < 26 && !e.tombe) stabiliser(e, 26);
      faire.push(e);
    }
    const debut = performance.now();
    while (reste >= 1 / 61) { for (const e of faire) e.sim.avancer(1 / 60, e.loin ? Math.max(6, pas - 4) : pas, vent, hauteurCorde); reste = Math.max(0, reste - 1 / 60); }
    cout += (performance.now() - debut - cout) * 0.05;
    for (const e of faire) for (const c of e.sim.pinces) { const k = c.i * 3, sous = (c.i + e.sim.nx) * 3, q = e.sim.p;
      if (c.tenue) pinces.push({ x: c.x, y: c.y + 0.012, z: 0, angle: borne((q[sous] - q[k]) * 3.2, -0.5, 0.5), teinte: BOIS });
      else pinces.push({ x: q[k], y: q[k + 1] + 0.012, z: q[k + 2], angle: borne((q[sous] - q[k]) * 9, -1.4, 1.4), teinte: BOIS }); }
    for (const e of faire) if (e.fil) e.fond = L0.nuit > 0.4 ? CLAIR : SOMBRE;
    rendu.image(temps, L0, faire.filter(e => e.pret), hauteurCorde, pinces);
    if (p > 6.4 && p < 7.6) mesurer(t);
    const l2 = p < N - 1.35; if (l2 !== libre) { libre = l2; toile.style.touchAction = libre ? 'pan-y' : 'none'; toile.style.cursor = libre ? '' : 'crosshair'; }
    if (images === 3) { racine.classList.add('prete'); }
  }
  /** Vitesse moyenne du tissu le plus proche du centre, pour doser les claquements. */
  function agitation() { const e = etoffes.find(x => x.visible); if (!e) return 0; let s = 0; const v = e.sim.v; for (let i = 0; i < v.length; i += 33) s += Math.abs(v[i]); return s / (v.length / 33); }

  toile.addEventListener('webglcontextlost', e => { e.preventDefault(); racine.classList.remove('scene'); });
  toile.addEventListener('webglcontextrestored', () => { // une seule relance automatique, pour ne jamais tourner en rond
    try { if (Date.now() - (+sessionStorage.relance || 0) < 60000) return; sessionStorage.relance = Date.now(); location.reload(); } catch { /* stockage interdit : la page simple reste */ }
  });
  document.addEventListener('visibilitychange', () => { avant = performance.now(); });

  // ouverture : le premier drap tombe de la corde et se déroule
  cadrer(); lireDefilement();
  const h = indice(location.hash.slice(1)); if (h > 0) { aller(h, false); lireDefilement(); }
  if (params.has('etape')) { aller(+params.get('etape'), false); lireDefilement(); }
  p = cible;
  if (!calme && p < 0.5 && !fige) { etoffes[0].sim.poser(1); etoffes[0].tombe = true; leve = 0; }
  if (tactile) racine.style.scrollSnapType = 'y proximity';
  const reperes = document.createElement('div'); reperes.className = 'reperes'; reperes.ariaHidden = 'true';
  reperes.innerHTML = etapes.map((_, k) => `<i style="top:${k * 100}svh"></i>`).join(''); piste.append(reperes);
  requestAnimationFrame(t => { avant = t - 16; boucle(t); });
  if (params.has('essai')) window.scene = { rendu, get etoffes() { return etoffes; }, get p() { return p; }, get cadence() { return cadence; }, son, get force() { return force; }, get pas() { return pas; }, get cout() { return cout; } };
}
