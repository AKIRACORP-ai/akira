// Ce qui est imprimé sur les tissus : tout est dessiné ici, à la taille de l'écran, à partir de vrais contenus.

export const ENCRES = {
  rouge: '#c3122e', nuit: '#15131c', lin: '#f4f3f0', ecru: '#e4d9c3', noir: '#2a2a32', jaune: '#f5c21b', prairie: '#b9f089', petrole: '#0f3b4a', os: '#fbf7ee',
};

/** Lettres AKIRA construites au trait : elles s'étirent sans que leur graisse change. */
export function lettre(c, l, x, y, w, h, g) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.lineWidth = g; c.lineJoin = 'miter'; c.miterLimit = 20; c.lineCap = 'butt';
  const t = (...suites) => { c.beginPath(); for (const s of suites) s.forEach(([a, b], i) => (i ? c.lineTo : c.moveTo).call(c, x + a, y + b)); c.stroke(); };
  const d = g / 2;
  if (l === 'A') {
    const incline = Math.hypot(w / 2, h) / h;                     // épaisseur constante malgré la pente
    t([[d * incline, h + g], [w / 2, -g * 0.1], [w - d * incline, h + g]]);
    const jambe = (cote, y) => w / 2 + cote * (w / 2 - d * incline) * (y * h + g * 0.1) / (h + g * 1.1);
    t([[jambe(-1, 0.76), h * 0.76], [jambe(1, 0.66), h * 0.66]]); // la barre en biais de l'avatar, arrêtée au milieu des jambes
  }
  if (l === 'K') { t([[d, 0], [d, h]]); t([[w - d * 0.9, -g], [d, h * 0.6]]); t([[w * 0.36, h * 0.4], [w - d * 0.7, h + g * 0.6]]); }
  if (l === 'I') { if (w > g * 2.2) { t([[0, d * 0.82], [w, d * 0.82]]); t([[0, h - d * 0.82], [w, h - d * 0.82]]); } t([[w / 2, 0], [w / 2, h]]); }
  if (l === 'R') { t([[d, h], [d, d], [w - d * 1.9, d], [w - d, d * 1.9 + g * 0.1], [w - d, h * 0.58 - d * 1.4], [w - d * 1.9, h * 0.58 - d * 0.4], [d, h * 0.58 - d * 0.4]]); t([[w * 0.42, h * 0.5], [w - d * 0.7, h + g * 0.6]]); }
  c.restore();
}

const toile = (l, h) => Object.assign(document.createElement('canvas'), { width: Math.round(l), height: Math.round(h) });
const charger = src => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => non(new Error(src)); i.src = src; });
/** Teinte un masque en niveaux de gris : blanc = encre, noir = rien. */
function encrer(img, couleur) {
  const t = toile(img.naturalWidth, img.naturalHeight), c = t.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, t.width, t.height), [r, g, b] = [1, 3, 5].map(i => parseInt(couleur.slice(i, i + 2), 16));
  for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = d.data[i]; d.data[i] = r; d.data[i + 1] = g; d.data[i + 2] = b; }
  c.putImageData(d, 0, 0);
  return t;
}
const fond = (c, l, h, couleur) => { c.fillStyle = couleur; c.fillRect(0, 0, l, h); };

/** Chaque fonction reçoit (contexte, largeur, hauteur) en pixels et peut rendre un masque de découpe. */
export const IMPRIMES = {
  accueil(c, l, h) {
    fond(c, l, h, ENCRES.rouge); c.strokeStyle = ENCRES.os;
    const m = l * 0.075, e = l * 0.026, w = (l - 2 * m - 4 * e) / 4.55, y = h * 0.13, H = h * 0.74, g = w * (0.34 + 0.05 * Math.min(1, h / l));
    let x = m; for (const k of 'AKIRA') { const q = k === 'I' ? w * 0.55 : w; lettre(c, k, x, y, q, H, g); x += q + e; }
  },
  async pain(c, l, h) {
    fond(c, l, h, ENCRES.ecru);
    const f = encrer(await charger('media/feuillage.webp'), '#2b2523'), k = l / f.width, H = f.height * k;
    c.drawImage(f, 0, 0, l, H);
    c.save(); c.translate(0, h); c.scale(1, -1); c.drawImage(f, 0, 0, l, H); c.restore();
    const b = h * 0.2, y = (h - b) / 2; c.fillStyle = ENCRES.ecru; c.fillRect(0, y, l, b);
    c.fillStyle = '#2b2523'; c.fillRect(0, y, l, l * 0.008); c.fillRect(0, y + b - l * 0.008, l, l * 0.008);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${l * 0.088}px Boldonse`; c.fillText('Pain d’hier', l / 2, h / 2 + l * 0.004);
  },
  etal: vitrine('etal'), ciseaux: vitrine('ciseaux'), zinc: vitrine('zinc'),
  async tee(c, l, h) {
    fond(c, l, h, ENCRES.noir);
    // col et coutures d'épaule
    c.strokeStyle = '#2b2b30'; c.lineWidth = l * 0.006;
    c.beginPath(); c.ellipse(l * 0.5, h * 0.012, l * 0.125, h * 0.075, 0, 0, Math.PI); c.stroke();
    c.beginPath(); for (const s of [-1, 1]) { const x = u => l * (0.5 + s * u); c.moveTo(x(0.285), 0); c.quadraticCurveTo(x(0.262), h * 0.17, x(0.3), h * 0.335); c.moveTo(x(0.478), h * 0.03); c.lineTo(x(0.447), h * 0.3); } c.stroke();
    const f = encrer(await charger('media/eleven.webp'), '#f3f2ee'), w = l * 0.36, H = (w * f.height) / f.width; c.drawImage(f, l * 0.5 - w / 2, h * 0.17, w, H);
    const t = toile(l / 2, h / 2), m = t.getContext('2d'), L = t.width, K = t.height; m.fillStyle = '#000'; m.fillRect(0, 0, L, K); m.fillStyle = '#fff';
    m.beginPath(); m.moveTo(L * 0.375, 0); m.quadraticCurveTo(L * 0.39, K * 0.075, L * 0.5, K * 0.078); m.quadraticCurveTo(L * 0.61, K * 0.075, L * 0.625, 0);
    // étendu par les manches, comme sur une vraie corde : la silhouette en T se lit d'un coup d'œil
    m.lineTo(L * 0.985, 0); m.lineTo(L, K * 0.02); m.lineTo(L * 0.962, K * 0.315); m.quadraticCurveTo(L * 0.84, K * 0.29, L * 0.795, K * 0.36); m.lineTo(L * 0.8, K); m.lineTo(L * 0.2, K);
    m.lineTo(L * 0.205, K * 0.36); m.quadraticCurveTo(L * 0.16, K * 0.29, L * 0.038, K * 0.315); m.lineTo(0, K * 0.02); m.lineTo(L * 0.015, 0); m.closePath(); m.fill();
    return t;
  },
  async rust(c, l, h) {
    fond(c, l, h, ENCRES.jaune);
    const src = (await (await fetch('media/captures.rs.txt')).text()).split('\n'), col = l > h ? 6 : 4;
    const m = l * 0.035, lw = (l - 2 * m) / col, parCol = Math.ceil(src.length / col), py = (h - 2 * m) / parCol, corps = Math.min(py * 1.02, lw / 50);
    const code = (c, couleur) => { c.fillStyle = couleur; c.font = `700 ${corps}px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace`; c.textBaseline = 'top'; c.textAlign = 'left';
      src.forEach((s, i) => c.fillText(s.slice(0, 92), m + ((i / parCol) | 0) * lw, m + (i % parCol) * py, lw * 0.96)); };
    // le nombre de lignes, en négatif : dedans le code est jaune sur noir, dehors il est noir sur jaune
    code(c, '#5c4400');
    const g = toile(l, h), n = g.getContext('2d');
    c.font = n.font = '200px Boldonse'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    const b = c.measureText('702'), L = b.actualBoundingBoxRight + b.actualBoundingBoxLeft, H = b.actualBoundingBoxAscent + b.actualBoundingBoxDescent;
    const chiffres = (x, couleur) => { x.save(); x.font = '200px Boldonse'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = couleur;
      x.translate(l * 0.07, h * 0.12); x.scale((l * 0.86) / L, (h * 0.76) / H); x.fillText('702', b.actualBoundingBoxLeft, b.actualBoundingBoxAscent); x.restore(); };
    chiffres(c, '#17120a');
    chiffres(n, '#fff'); n.globalCompositeOperation = 'source-in'; n.fillStyle = ENCRES.jaune; n.fillRect(0, 0, l, h);
    const k = toile(l, h), q = k.getContext('2d'); code(q, '#000'); n.globalCompositeOperation = 'destination-in'; n.drawImage(k, 0, 0);
    c.globalAlpha = 0.85; c.drawImage(g, 0, 0); c.globalAlpha = 1;
  },
};
function vitrine(t) {
  return async (c, l, h) => { const i = await charger(`media/vitrine-${t}.webp`), k = l / i.naturalWidth; fond(c, l, h, '#f6efe4'); c.drawImage(i, 0, 0, l, i.naturalHeight * k); };
}

/** Dessine un imprimé et rend { image, masque }. `densite` : pixels par mètre. */
export async function imprimer(nom, l, h, densite) {
  await document.fonts.load('40px Boldonse', 'AKIRA702');
  const t = toile(Math.min(2048, l * densite), Math.min(2048, h * densite));
  const c = t.getContext('2d'); c.imageSmoothingQuality = 'high';
  const masque = await IMPRIMES[nom](c, t.width, t.height);
  return { image: t, masque };
}
