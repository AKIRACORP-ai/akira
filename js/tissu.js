// Tissu : grille de points reliés par des fils (dynamique XPBD, petits pas).
// Aucune dépendance, aucun accès au DOM : testable sous Node.

// --- Le calcul lourd vit dans tissu.wasm (Rust, quatre fils à la fois). Sans lui, le même calcul existe plus bas en JavaScript.
let rust = null;
/** Installe le module Rust. Renvoie faux si le navigateur ne sait pas le lire : tout continue en JavaScript. */
export async function installerRust(source) {
  try {
    const memory = new WebAssembly.Memory({ initial: 96, maximum: 96 }), bandes = { env: { memory } };
    const { instance } = source instanceof Response || source instanceof Promise ? await WebAssembly.instantiateStreaming(source, bandes) : await WebAssembly.instantiate(source, bandes);
    const base = (instance.exports.__heap_base.value + 15) & ~15;
    rust = { ...instance.exports, memoire: memory.buffer, base, tas: base, atelier: 0 };
    libererRust(); return true;
  } catch { rust = null; return false; }
}
/** À appeler avant de recréer tous les tissus : leur mémoire est reprise d'un bloc. */
export function libererRust() { if (rust) { rust.tas = rust.base; rust.prise = reserver(4); rust.atelier = reserver(16 * 4100); } }
function reserver(n) { const o = rust.tas; rust.tas = (o + n * 4 + 15) & ~15; return rust.tas <= rust.memoire.byteLength ? new Float32Array(rust.memoire, o, n) : null; }

export class Tissu {
  /** La liste des fils ne sert qu'au calcul JavaScript et aux contrôles : elle n'est construite que si on la demande. */
  get fils() { return (this.#liste ??= this.#tendre()); }
  get nbFils() { const { nx, ny } = this; return (nx - 1) * ny + nx * (ny - 1) + 2 * (nx - 1) * (ny - 1) + (nx - 2) * ny + nx * (ny - 2); }
  #liste = null;

  /** Vrai si le calcul tourne en Rust. */
  static enRust() { return !!rust; }

  /**
   * @param {{nx:number, ny:number, l:number, h:number, x:number, y:number, pinces:number[], masse?:number, souplesse?:number, mou?:number, leger?:(u:number,v:number)=>boolean}} o
   *   nx, ny : points en largeur et en hauteur ; l, h : taille en mètres ; x, y : coin haut gauche ;
   *   pinces : positions des pinces le long du bord haut, de 0 à 1 ;
   *   mou : part de largeur laissée lâche entre les pinces (c'est elle qui fait les plis) ;
   *   leger : dit quels points sont hors de la découpe, donc ne pèsent presque rien.
   */
  constructor(o) {
    const { nx, ny } = o;
    Object.assign(this, { nx, ny, l: o.l, h: o.h, x: o.x, y: o.y });
    this.masse = o.masse ?? 0.19;            // kg par m²
    this.souplesse = o.souplesse ?? 1;
    const n = (this.n = nx * ny);
    // positions, vitesses, normales, vent et masses : dans la mémoire de Rust s'il est là, sinon à part
    const blocs = rust && n <= 4096 ? [n * 3, n * 3, n * 3, n * 3, n].map(reserver) : [null];
    this.rust = blocs.every(Boolean) ? rust : null;
    [this.p, this.v, this.nrm, this.air, this.w] = this.rust ? blocs : [n * 3, n * 3, n * 3, n * 3, n].map(k => new Float32Array(k));
    this.q = new Float32Array(n * 3);        // positions au pas précédent
    this.w0 = new Float32Array(n).fill(1);   // masse inverse de chaque point lâché ; w : la même, avec 0 pour les points tenus par une pince
    if (o.leger) for (let i = 0; i < n; i++) if (o.leger((i % nx) / (nx - 1), ((i / nx) | 0) / (ny - 1))) this.w0[i] = 6;
    this.mou = o.mou ?? 0;
    this.dx = o.l / (nx - 1);
    this.dy = o.h / (ny - 1);
    this.pinces = o.pinces.map(u => ({
      i: Math.round(u * (nx - 1)), u, tenue: true, retour: 0, x: this.#serre(o.x + Math.round(u * (nx - 1)) * this.dx), y: o.y, z: 0,
    }));
    this.prise = null;                       // { i, x, y, z } : point tenu par le doigt
    this.corde = { y: 0, v: 0 };             // rebond de la corde sous ce tissu
    this.poser();
  }

  /**
   * Fils : [a, b, longueur au repos, souplesse], rangés à plat pour aller vite.
   * L'ordre compte deux fois : de haut en bas, pour que la tenue des pinces descende en un seul passage,
   * et sans jamais deux fils voisins de liste qui partagent un point, pour que le processeur en traite plusieurs à la fois.
   */
  #tendre() {
    const { nx, ny, dx, dy } = this, s = this.souplesse, L = [];
    const diag = Math.hypot(dx, dy), id = (i, j) => j * nx + i;
    for (let j = 0; j < ny; j++) {
      for (let c = 0; c < 2; c++) for (let i = c; i + 1 < nx; i += 2) L.push([id(i, j), id(i + 1, j), dx, 0]);
      if (j + 1 < ny) {
        for (let i = 0; i < nx; i++) L.push([id(i, j), id(i, j + 1), dy, 0]);
        for (let i = 0; i + 1 < nx; i++) L.push([id(i, j), id(i + 1, j + 1), diag, 4e-6 * s]);
        for (let i = 0; i + 1 < nx; i++) L.push([id(i + 1, j), id(i, j + 1), diag, 4e-6 * s]);
      }
      for (let c = 0; c < 4; c += 2) for (let i = 0; i + 2 < nx; i++) if ((i & 2) === c) L.push([id(i, j), id(i + 2, j), dx * 2, 9e-4 * s]);
      if (j + 2 < ny) for (let i = 0; i < nx; i++) L.push([id(i, j), id(i, j + 2), dy * 2, 9e-4 * s]);
    }
    this.tete = L.findIndex(([a]) => a >= nx * 2);   // fils des deux premiers rangs
    const n = L.length, f = { a: new Uint16Array(n), b: new Uint16Array(n), l: new Float32Array(n), c: new Float32Array(n), a3: new Uint16Array(n), b3: new Uint16Array(n), l2: new Float32Array(n) };
    L.forEach(([a, b, l, c], k) => { f.a[k] = a; f.b[k] = b; f.l[k] = l; f.c[k] = c; f.a3[k] = a * 3; f.b3[k] = b * 3; f.l2[k] = l * l; });
    return f;
  }

  /** Abscisse une fois le mou réparti autour du milieu. */
  #serre(x) { const m = this.x + this.l / 2; return m + (x - m) * (1 - this.mou); }

  /**
   * Remet le tissu en place. repli = 0 : tendu ; 1 : plié en accordéon contre la corde, prêt à tomber.
   * Les plis gardent la longueur exacte des fils : un tissu comprimé au départ se froisse et reste coincé.
   */
  poser(repli = 0) {
    const { nx, ny, dx, dy, p, q, v } = this, angle = repli * 1.42;
    let y = this.y, z = 0;
    for (let j = 0; j < ny; j++) {
      if (j) { y -= dy * Math.cos(angle); z += dy * Math.sin(angle) * (((j + 1) >> 2) % 2 ? -1 : 1); }
      for (let i = 0; i < nx; i++) {
        const k = (j * nx + i) * 3, onde = Math.sin(i * 0.9 + j * 0.35) * 0.012 * (1 - repli);
        p[k] = this.#serre(this.x + i * dx);
        p[k + 1] = y;
        p[k + 2] = onde + z;
      }
    }
    q.set(p); v.fill(0);
    this.w.set(this.w0);
    for (const c of this.pinces) { c.tenue = true; c.retour = 0; this.w[c.i] = 0; }
  }

  normales() {
    const { nx, ny, p, nrm } = this;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const g = (j * nx + Math.max(i - 1, 0)) * 3, d = (j * nx + Math.min(i + 1, nx - 1)) * 3;
      const ht = (Math.max(j - 1, 0) * nx + i) * 3, b = (Math.min(j + 1, ny - 1) * nx + i) * 3;
      const ux = p[d] - p[g], uy = p[d + 1] - p[g + 1], uz = p[d + 2] - p[g + 2];
      const vx = p[ht] - p[b], vy = p[ht + 1] - p[b + 1], vz = p[ht + 2] - p[b + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const n = Math.hypot(x, y, z) || 1, k = (j * nx + i) * 3;
      nrm[k] = x / n; nrm[k + 1] = y / n; nrm[k + 2] = z / n;
    }
  }

  /**
   * Avance d'une image.
   * @param {number} dt durée en secondes
   * @param {number} pas nombre de petits pas
   * @param {(x:number,y:number,s:Float32Array)=>void} vent écrit la vitesse du vent (m/s) dans s
   * @param {(x:number)=>number} corde hauteur de la corde à l'abscisse x
   */
  avancer(dt, pas, vent, corde) {
    const { n, p, q, v, w, nrm, air: s, rust: R } = this, h = dt / pas, ih2 = 1 / (h * h);
    if (R) R.normales(p.byteOffset, nrm.byteOffset, this.nx, this.ny); else this.normales();
    this.#souffle(vent);
    // la corde plie sous le poids et rebondit quand on tire
    const tire = this.prise ? Math.min(0, this.prise.y - this.p[this.prise.i * 3 + 1]) : 0;
    this.corde.v += ((-this.corde.y * 190) + tire * 60 - this.corde.v * 7) * dt;
    this.corde.y = Math.max(-0.12, Math.min(0.06, this.corde.y + this.corde.v * dt));
    this.#pinces(dt, corde);
    if (R) {
      const d = this.prise; new Int32Array(R.memoire, R.prise.byteOffset, 1)[0] = d ? d.i : -1; if (d) { R.prise[1] = d.x; R.prise[2] = d.y; R.prise[3] = d.z; }
      R.avancer(p.byteOffset, v.byteOffset, s.byteOffset, nrm.byteOffset, w.byteOffset, R.atelier.byteOffset, R.prise.byteOffset, this.nx, this.ny, pas, dt, this.dx, this.dy, this.souplesse, this.masse);
      return;
    }

    const { a, b, a3, b3, l2, c } = this.fils, trainee = 1.15 / this.masse;       // 0,5 · densité de l'air · forme, ramené à la masse
    for (let e = 0; e < pas; e++) {
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (w[i] === 0) { q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2]; continue; }
        const rx = s[k] - v[k], ry = s[k + 1] - v[k + 1], rz = s[k + 2] - v[k + 2];
        const face = rx * nrm[k] + ry * nrm[k + 1] + rz * nrm[k + 2];
        const f = Math.max(-60, Math.min(60, face * (0.35 + Math.abs(face)) * trainee * 0.5));
        const frotte = 0.10 / this.masse;
        v[k] += h * (f * nrm[k] + rx * frotte * 0.35);
        v[k + 1] += h * (f * nrm[k + 1] + ry * frotte * 0.35 - 9.81);
        v[k + 2] += h * (f * nrm[k + 2] + rz * frotte * 0.35);
        q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2];
        p[k] += v[k] * h; p[k + 1] += v[k + 1] * h; p[k + 2] += v[k + 2] * h;
      }
      if (this.prise) this.#tirer(h);
      // toujours dans le même sens : alterner fait vibrer le tissu (mesuré le 23/12/2026)
      // les deux premiers rangs portent tout le poids : ils passent une seconde fois
      for (let m = 0, M = a.length, fin = M + this.tete, f = 0; f < fin; f++, m = f < M ? f : f - M) {
        const wa = w[a[m]], wb = w[b[m]], A = a3[m], B = b3[m], L = l2[m];
        const x = p[A] - p[B], y = p[A + 1] - p[B + 1], z = p[A + 2] - p[B + 2], d = x * x + y * y + z * z;
        // (d - l) / d sans racine carrée : (d² - l²) / (d² + l²), juste au second ordre près de l'équilibre
        const g = (d - L) / ((d + L) * (wa + wb + c[m] * ih2));
        const ga = g * wa, gb = g * wb;
        p[A] -= x * ga; p[A + 1] -= y * ga; p[A + 2] -= z * ga;
        p[B] += x * gb; p[B + 1] += y * gb; p[B + 2] += z * gb;
      }
      const amorti = 0.9992 / h;
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        v[k] = (p[k] - q[k]) * amorti; v[k + 1] = (p[k + 1] - q[k + 1]) * amorti; v[k + 2] = (p[k + 2] - q[k + 2]) * amorti;
      }
    }
  }

  /** Le vent change lentement dans l'espace : on le calcule un point sur quatre dans chaque sens, puis on relie. */
  #souffle(vent) {
    const { nx, ny, p, air: s } = this, P = 4, t = (this.brise ??= new Float32Array(3));
    for (let j = 0; ; j = Math.min(j + P, ny - 1)) {
      for (let i = 0; ; i = Math.min(i + P, nx - 1)) {
        const k = (j * nx + i) * 3; vent(p[k], p[k + 1], t); s[k] = t[0]; s[k + 1] = t[1]; s[k + 2] = t[2];
        if (i) { const a = i - 1 - ((i - 1) % P), g = (j * nx + a) * 3, e = i - a; for (let m = 1; m < e; m++) for (let c = 0, u = m / e; c < 3; c++) s[g + m * 3 + c] = s[g + c] * (1 - u) + s[k + c] * u; }
        if (i === nx - 1) break;
      }
      if (j) { const a = j - 1 - ((j - 1) % P), e = j - a, l = nx * 3; for (let m = 1; m < e; m++) for (let c = 0, u = m / e; c < l; c++) s[(a + m) * l + c] = s[a * l + c] * (1 - u) + s[j * l + c] * u; }
      if (j === ny - 1) break;
    }
  }

  /** Le doigt tire un point et ses voisins, sans jamais téléporter le tissu. */
  #tirer(h) {
    const { nx, ny, p, w, prise: c } = this, ci = c.i % nx, cj = (c.i / nx) | 0, r = 2;
    const pasMax = 9 * h;                    // 9 m/s au plus
    for (let j = Math.max(0, cj - r); j <= Math.min(ny - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) {
      const id = j * nx + i, k = id * 3;
      if (w[id] === 0) continue;
      const poids = 1 / (1 + (i - ci) ** 2 + (j - cj) ** 2);
      let x = c.x + (i - ci) * this.dx * 0.8 - p[k], y = c.y - (j - cj) * this.dy * 0.8 - p[k + 1], z = c.z - p[k + 2];
      const d = Math.hypot(x, y, z), m = Math.min(1, pasMax / (d || 1)) * poids * 0.6;
      p[k] += x * m; p[k + 1] += y * m; p[k + 2] += z * m;
    }
  }

  /** Suit la corde ; lâche une pince trop tirée ; la remet quand on a lâché prise. */
  #pinces(dt, corde) {
    const { nx, p, w, prise } = this;
    // une pince cède quand le doigt part plus loin que le tissu ne peut suivre : c'est la plus proche de la main qui lâche
    const g = prise ? prise.i * 3 : 0, ecart = prise ? Math.hypot(prise.x - p[g], prise.y - p[g + 1], prise.z - p[g + 2]) : 0;
    const tenues = this.pinces.filter(c => c.tenue), loin = c => Math.hypot(c.x - p[g], c.y - p[g + 1]);
    const cede = ecart > 0.1 && tenues.length > 1 ? tenues.reduce((a, b) => (loin(b) < loin(a) ? b : a)) : null;
    for (const c of this.pinces) {
      const k = c.i * 3;
      c.y = corde(c.x) + this.corde.y * (1 - Math.abs(c.u - 0.5));
      if (c.tenue) {
        c.tension = c === cede ? (c.tension ?? 0) + dt * (ecart - 0.06) * 4 : 0;   // elle cède si on insiste, sauf la dernière
        if (c.tension > 0.22) { c.tension = 0; c.tenue = false; c.retour = 0; w[c.i] = this.w0[c.i]; this.surPince?.(c, false); continue; }
        p[k] = c.x; p[k + 1] = c.y; p[k + 2] = c.z;
      } else if (!this.prise) {
        c.retour += dt;
        if (c.retour < 0.9) continue;
        w[c.i] = 0;                          // la pince va rechercher son coin
        const x = c.x - p[k], y = c.y - p[k + 1], z = c.z - p[k + 2], d = Math.hypot(x, y, z), m = Math.min(1, (2.6 * dt) / (d || 1));
        p[k] += x * m; p[k + 1] += y * m; p[k + 2] += z * m;
        if (d < 0.012) { c.tenue = true; this.surPince?.(c, true); }
      } else c.retour = 0;
    }
  }

  /** Point du tissu le plus proche d'un pixel ; proj(x,y,z) -> [px, py]. */
  viser(px, py, proj, rayon) {
    let mieux = -1, dm = rayon * rayon;
    for (let i = 0; i < this.n; i++) {
      const k = i * 3, [x, y] = proj(this.p[k], this.p[k + 1], this.p[k + 2]), d = (x - px) ** 2 + (y - py) ** 2;
      if (d < dm) { dm = d; mieux = i; }
    }
    return { i: mieux, d: Math.sqrt(dm) };
  }

  /** Coordonnées (u, v) du tissu sous un pixel, ou null si le pixel est à côté. */
  piquer(px, py, proj) {
    const { nx, ny, p } = this, e = (this.ecran ??= new Float32Array(this.n * 2));
    for (let i = 0; i < this.n; i++) { const [x, y] = proj(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); e[i * 2] = x; e[i * 2 + 1] = y; }
    let mieux = null, zm = -Infinity;
    const tri = (a, b, c, f) => {
      const ax = e[a * 2], ay = e[a * 2 + 1], bx = e[b * 2] - ax, by = e[b * 2 + 1] - ay, cx = e[c * 2] - ax, cy = e[c * 2 + 1] - ay, D = bx * cy - by * cx;
      if (Math.abs(D) < 1e-9) return;
      const s = ((px - ax) * cy - (py - ay) * cx) / D, t = (bx * (py - ay) - by * (px - ax)) / D;
      if (s < 0 || t < 0 || s + t > 1) return;
      const z = p[a * 3 + 2]; if (z > zm) { zm = z; mieux = f(s, t); }
    };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      tri(a, a + 1, a + nx, (s, t) => [(i + s) / (nx - 1), (j + t) / (ny - 1)]);
      tri(a + nx + 1, a + nx, a + 1, (s, t) => [(i + 1 - s) / (nx - 1), (j + 1 - t) / (ny - 1)]);
    }
    return mieux;
  }

  /** Bouscule les points autour de (x, y) : passage de la main ou de la souris. */
  souffler(x, y, rayon, ax, ay, az) {
    for (let i = 0; i < this.n; i++) {
      if (this.w[i] === 0) continue;
      const k = i * 3, d2 = ((this.p[k] - x) ** 2 + (this.p[k + 1] - y) ** 2) / (rayon * rayon);
      if (d2 > 4) continue;
      const g = Math.exp(-d2 * 1.6);
      this.v[k] += ax * g; this.v[k + 1] += ay * g; this.v[k + 2] += az * g;
    }
  }

  /** Allongement maximal des fils de trame et de chaîne (1 = longueur exacte). */
  etirement() {
    const { a, b, l, c } = this.fils, p = this.p;
    let m = 0;
    for (let k = 0; k < a.length; k++) if (c[k] === 0) {
      const A = a[k] * 3, B = b[k] * 3;
      m = Math.max(m, Math.hypot(p[A] - p[B], p[A + 1] - p[B + 1], p[A + 2] - p[B + 2]) / l[k]);
    }
    return m;
  }
}
