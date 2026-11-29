// Bộ tổng hợp âm thanh chiến đấu 3 lớp (Web Audio API, 100% thủ tục, 0 KB asset tải thêm) cho Sandbox Dev v2.0.
// Mỗi cue âm thanh gồm: Lớp 1 Transient (mũi đánh), Lớp 2 Body (thân âm cộng hưởng), Lớp 3 Tail (dư âm/tiếng gió/kim loại).
// Có biến thiên cao độ ±8% theo nhịp Combo để đánh liên tiếp nghe tự nhiên và giàu lực đánh.

class CombatAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;
  volume = 0.24;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      try {
        this.ctx = new Ctx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuf && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  private osc(
    ctx: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    gainVal: number,
    delay = 0,
  ) {
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(25, f0), t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainVal * this.volume, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  private noise(ctx: AudioContext, freq: number, q: number, dur: number, gainVal: number, delay = 0) {
    if (!this.noiseBuf) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(freq, t0);
    filt.Q.setValueAtTime(q, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal * this.volume, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  play(cue: string, comboStep = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const jitter = 0.94 + Math.random() * 0.12;
    const stepBoost = comboStep === 3 ? 1.15 : comboStep === 2 ? 1.07 : 1.0;
    const p = jitter * stepBoost;

    switch (cue) {
      case "swing_light":
        this.noise(ctx, 1800 * p, 2.2, 0.11, 0.45);
        this.osc(ctx, "triangle", 460 * p, 210 * p, 0.09, 0.35);
        break;
      case "swing_med":
        this.noise(ctx, 1250 * p, 1.8, 0.15, 0.55);
        this.osc(ctx, "sawtooth", 340 * p, 140 * p, 0.13, 0.35);
        break;
      case "hit_heavy":
        this.osc(ctx, "sine", 165 * p, 42, 0.22, 0.85);
        this.osc(ctx, "square", 240 * p, 68, 0.12, 0.32);
        this.noise(ctx, 520, 1.1, 0.18, 0.65);
        break;
      case "hit_energy":
        this.osc(ctx, "sine", 780 * p, 290 * p, 0.16, 0.45);
        this.osc(ctx, "triangle", 1320 * p, 620 * p, 0.12, 0.3, 0.015);
        this.noise(ctx, 2600, 3.0, 0.14, 0.35);
        break;
      case "hit_crit":
        this.osc(ctx, "triangle", 980 * p, 1480 * p, 0.1, 0.45);
        this.osc(ctx, "sine", 210, 48, 0.24, 0.8);
        this.noise(ctx, 3200, 2.5, 0.18, 0.5);
        break;
      case "dash_jet":
      case "dash_wing":
      case "dash_shadow":
        this.noise(ctx, cue === "dash_jet" ? 900 : 2100, 1.4, 0.22, 0.55);
        this.osc(ctx, "sine", cue === "dash_shadow" ? 520 : 320, 120, 0.19, 0.4);
        break;
      case "cue_parry":
        // Chuông đồng Kim Cang ngân vang
        this.osc(ctx, "triangle", 880, 860, 0.28, 0.45);
        this.osc(ctx, "sine", 1760, 1710, 0.32, 0.35);
        break;
      case "perfect_parry":
        // Tiếng "KENG!" Hoàn Mỹ Phản Chấn vang dội
        this.osc(ctx, "triangle", 1320, 1290, 0.45, 0.65);
        this.osc(ctx, "sine", 2640, 2580, 0.5, 0.45);
        this.osc(ctx, "sine", 180, 45, 0.28, 0.85);
        this.noise(ctx, 4200, 3.5, 0.25, 0.55);
        break;
      case "ult_cannon":
      case "ult_eject":
        this.osc(ctx, "sawtooth", 260, 48, 0.46, 0.6);
        this.osc(ctx, "sine", 140, 36, 0.52, 0.9);
        this.noise(ctx, 720, 0.9, 0.45, 0.75);
        break;
      case "ult_stomp":
      case "ult_dragon":
        this.osc(ctx, "sine", 190, 38, 0.44, 0.95);
        this.osc(ctx, "triangle", 420, 180, 0.36, 0.45, 0.04);
        this.noise(ctx, 460, 1.0, 0.36, 0.7);
        break;
      case "cast_evil":
        this.osc(ctx, "sawtooth", 190 * p, 95 * p, 0.28, 0.45);
        this.osc(ctx, "sine", 420 * p, 160 * p, 0.24, 0.35, 0.03);
        this.noise(ctx, 840, 2.0, 0.25, 0.45);
        break;
      case "telegraph_warn":
        this.osc(ctx, "sine", 620, 930, 0.14, 0.45);
        this.osc(ctx, "sine", 930, 1240, 0.14, 0.45, 0.16);
        break;
      case "reaction_boom":
        this.osc(ctx, "triangle", 640, 1180, 0.14, 0.5);
        this.osc(ctx, "sine", 160, 44, 0.3, 0.85, 0.03);
        this.noise(ctx, 1800, 1.5, 0.24, 0.6);
        break;
      default:
        this.osc(ctx, "triangle", 420 * p, 220 * p, 0.12, 0.35);
    }
  }
}

export const combatAudio = new CombatAudio();
