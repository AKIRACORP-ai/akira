// Le vent, le claquement du tissu et les pinces : synthétisés, aucun fichier son. Et le micro, pour souffler sur le linge.
export class Son {
  actif = false; ecoute = false; souffle = 0;
  #ctx; #vent; #grave; #flux; #analyse; #spectre;

  #demarrer() {
    if (this.#ctx) return;
    const a = (this.#ctx = new AudioContext()), n = a.sampleRate * 4, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    let r = 0; for (let i = 0; i < n; i++) { r = (r + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = r * 3.2; }
    for (let i = 0; i < 2000; i++) d[i] = d[i] * (i / 2000) + d[n - 2000 + i] * (1 - i / 2000);
    this.bruit = b; this.sortie = a.createGain(); this.sortie.gain.value = 0; this.sortie.connect(a.destination);
    const s = a.createBufferSource(); s.buffer = b; s.loop = true;
    this.#grave = a.createBiquadFilter(); this.#grave.type = 'bandpass'; this.#grave.frequency.value = 320; this.#grave.Q.value = 0.7;
    this.#vent = a.createGain(); this.#vent.gain.value = 0; s.connect(this.#grave).connect(this.#vent).connect(this.sortie); s.start();
  }
  async basculer(on) {
    this.#demarrer(); this.actif = on; await this.#ctx.resume();
    this.sortie.gain.setTargetAtTime(on ? 0.9 : 0, this.#ctx.currentTime, 0.12);
  }
  /** À chaque image : force du vent en m/s, et agitation du tissu regardé. */
  suivre(force, agitation) {
    if (this.actif) {
      const t = this.#ctx.currentTime, f = Math.min(1, force / 8);
      this.#vent.gain.setTargetAtTime(0.05 + f * 0.6, t, 0.25); this.#grave.frequency.setTargetAtTime(190 + f * 620, t, 0.3);
      if (agitation > 2.2 && t - (this.dernier ?? 0) > 0.11 && Math.random() < 0.35) { this.dernier = t; this.#coup(240 + Math.random() * 260, 0.07, Math.min(0.5, agitation * 0.06)); }
    }
    if (this.#analyse) {
      // souffler sur un micro, c'est du grave très fort : on compare le bas du spectre au silence
      this.#analyse.getByteFrequencyData(this.#spectre);
      let s = 0; const n = 14; for (let i = 1; i <= n; i++) s += this.#spectre[i];
      const v = Math.max(0, Math.min(1, (s / n - 128) / 95));
      this.souffle += (v - this.souffle) * (v > this.souffle ? 0.4 : 0.08);
    }
  }
  #coup(freq, duree, volume) {
    const a = this.#ctx, t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = this.bruit; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.1;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + duree);
    s.connect(f).connect(g).connect(this.sortie); s.start(t, Math.random() * 3, duree + 0.05);
  }
  pince(remise) { if (this.actif) { this.#coup(remise ? 2300 : 1700, 0.045, 1.4); setTimeout(() => this.#coup(remise ? 3100 : 1200, 0.03, 0.9), remise ? 28 : 45); } }

  async ecouter(on) {
    if (!on) { this.#flux?.getTracks().forEach(t => t.stop()); this.#flux = this.#analyse = null; this.souffle = 0; this.ecoute = false; return; }
    this.#demarrer(); await this.#ctx.resume();
    this.#flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const a = this.#ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0.5;
    this.#ctx.createMediaStreamSource(this.#flux).connect(a); this.#spectre = new Uint8Array(a.frequencyBinCount); this.#analyse = a; this.ecoute = true;
  }
}
