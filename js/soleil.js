// Le ciel de Paris : position réelle du soleil et de la lune, puis couleurs de la lumière.
const RAD = Math.PI / 180, PARIS = { lat: 48.8566, lon: 2.3522 };

/** Hauteur et azimut du soleil en degrés (formules de la NOAA, précision d'environ 0,1°). */
export function soleil(date, { lat, lon } = PARIS) {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const om = 125.04 - 1934.136 * T, lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * RAD);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * RAD);
  const dec = Math.asin(Math.sin(eps * RAD) * Math.sin(lam * RAD));
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eq = (4 / RAD) * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const ha = ((((minutes + eq + 4 * lon) / 4 - 180 + 540) % 360) - 180) * RAD, la = lat * RAD;
  const hauteur = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const azimut = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / RAD + 180;
  return { hauteur: hauteur / RAD, azimut: (azimut + 360) % 360 };
}

/** Phase de la lune : 0 = nouvelle, 0,5 = pleine. */
export const lune = date => ((((date.getTime() / 86400000 + 2440587.5 - 2451550.1) / 29.530588853) % 1) + 1) % 1;

/** Date du jour à l'heure de Paris donnée (0 à 24), en tenant compte de l'heure d'été. */
export function aHeureDeParis(heure, jour = new Date()) {
  const d = new Date(jour), ici = heureDeParis(d);
  return new Date(d.getTime() + (heure - ici) * 3600000);
}
export function heureDeParis(d) {
  const [h, m, s] = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .format(d).split(':').map(Number);
  return h + m / 60 + s / 3600;
}

const lin = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mel = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const pente = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// hauteur du soleil -> [zénith, horizon, halo, nuage éclairé, nuage à l'ombre]
const CIELS = [
  [-14, '#0a1030', '#2b2a4a', '#3a2a3a', '#2a2c46', '#0d1230'],
  [-7, '#16215a', '#6d4a6e', '#8a4a55', '#574a70', '#1c2350'],
  [-1, '#2f4f9c', '#f0895c', '#ff8a4a', '#f59a7c', '#4a4f86'],
  [5, '#3a78d8', '#ffcf94', '#ffb066', '#ffe0bd', '#8d97cc'],
  [15, '#2472da', '#bfe3fa', '#ffe2b8', '#ffffff', '#98b8e0'],
  [60, '#1c6cd0', '#a9d8f6', '#fff2da', '#ffffff', '#8fb4dd'],
].map(([h, ...c]) => [h, c.map(lin)]);

/** Tout ce dont le rendu a besoin pour une date : directions, couleurs, intensités (en lumière linéaire). */
export function lumiere(date) {
  const s = soleil(date), H = s.hauteur;
  let k = 0;
  while (k < CIELS.length - 2 && H > CIELS[k + 1][0]) k++;
  const [h0, c0] = CIELS[k], [h1, c1] = CIELS[k + 1], t = Math.max(0, Math.min(1, (H - h0) / (h1 - h0)));
  const [zenith, horizon, halo, nuage, ombre] = c0.map((c, i) => mel(c, c1[i], t));
  // face au sud : l'est à gauche, l'ouest à droite
  const dir = (haut, az) => [-Math.sin(az * RAD) * Math.cos(haut * RAD), Math.sin(haut * RAD), Math.cos(az * RAD) * Math.cos(haut * RAD)];
  const jour = pente(-3, 7, H), nuit = 1 - pente(-9, -1, H), phase = lune(date);
  return {
    fete: nuit > 0.5 && date.getUTCMinutes() < 5, hauteur: H, azimut: s.azimut, jour, nuit, phase, zenith, horizon, halo, nuage, ombre,
    dirSoleil: dir(H, s.azimut), dirLune: dir(33, 158),
    soleil: mel(lin('#ff6a2a'), lin('#fff1dc'), pente(-1, 17, H)).map(c => c * 3.4 * jour),
    clairLune: lin('#a9c4ff').map(c => c * nuit * (0.35 + 0.65 * (1 - Math.abs(phase - 0.5) * 2)) * 0.9),
    lampe: lin('#ffb26b').map(c => c * nuit * 1.55),
    ambiantHaut: mel(mel(zenith, horizon, 0.45), [0.60, 0.65, 0.76], jour * 0.85).map((c, i) => c * (0.95 + 0.1 * jour) + nuit * [0.06, 0.07, 0.13][i]),
    ambiantBas: mel(horizon, [0.36, 0.33, 0.30], 0.75 * jour).map(c => c * (0.55 + 0.1 * jour)),
  };
}
