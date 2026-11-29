// Phòng Tập Dev (Dev Sandbox / Test Gym): môi trường kiểm thử độc lập chỉ chạy khi bật `DEV_SANDBOX=1`.
// Lớp con của MapRoom trên bản đồ `phong_tap_dev` (80×60 ô, 6 phân khu): giữ nguyên toàn bộ cơ chế chiến đấu,
// hồn kỹ, trạng thái, trang bị, NPC, đồng bộ thật; chỉ bổ sung 3 bù nhìn đo DPS, Puppet Bot Đồng đội/PvP,
// và kênh điều khiển `sandbox` (chỉ mở khi DEV_SANDBOX=1). Không ghi đè dữ liệu DB thật.
import { Client, ServerError } from "colyseus";
import { MapRoom } from "./MapRoom.ts";
import { PlayerState } from "./schema.ts";
import type { AuthData, DmgOpt, Hit, PData } from "./types.ts";
import { seatAccount, type SeatPass } from "./seat.ts";
import { store } from "../db.ts";
import { buildPreset, isPresetId } from "../testPreset.ts";
import { gearLook, gearStats } from "./items.ts";
import { newMsgBuckets, uid } from "./common.ts";
import { SandboxPathEngine } from "./sandboxPathLogic.ts";
import {
  BEASTS, BEAST_DEF, BONE_ITEM, BONE_MAX_ENHANCE, BONE_SLOTS, BOSSES, BUFF_IDS,
  CORE_ITEM, CORE_MAX_ENHANCE, EQUIP_ITEM, EQUIP_MAX_ENHANCE,
  LOADOUT_SIZE, MAX_CORE_STARS, MAX_LEVEL, MAX_RINGS, MAX_STARS, MAX_YEARS,
  PARTY_BUFF_R, PHONG_LOI, QUESTS, QUEST_STARTER, RING_ITEM, STATUS_IDS,
  TIEN_CO_MAX, TIERS, TILE, VOHON, beastIndex, boneAddSubs, boneEnhanceNeed,
  bossIndex, coreEnhanceNeed, coreSetIndex, coreSubRolls, coreUpgradeSubs,
  dir4, encodeLpc, equipTemplate, itemDef, loadoutOf, parseAuto, parseLooks,
  parseSell, questStart, resonanceBonus, ringLimit, rollCoreStats, rollEquip,
  skillChoices, tierOfYears, vohonIndex,
  type BuffId, type StatusId,
} from "../../../shared/data.ts";

export const SANDBOX_MAP_ID = "phong_tap_dev";

/** 6 điểm dịch chuyển nhanh tương ứng 6 phân khu trong `phong_tap_dev.json` (100×80 ô · Vạn Đạo Diễn Võ Trường v2). */
export const SANDBOX_ZONES = [
  { id: 0, name: "Khu 0 · Vạn Đạo Quảng Trường & NPC", x: 50 * TILE, y: 29 * TILE },
  { id: 1, name: "Khu 1 · Lôi Đài Chiến Đấu & DPS", x: 18 * TILE, y: 15 * TILE },
  { id: 2, name: "Khu 2 · Thí Luyện Phản Đòn & Puppet", x: 81 * TILE, y: 15 * TILE },
  { id: 3, name: "Khu 3 · Vật Lý, Bẫy & Đua Tốc Độ", x: 18 * TILE, y: 58 * TILE },
  { id: 4, name: "Khu 4 · Xưởng Cơ Giáp & Sân Khấu 8 Hướng", x: 50 * TILE, y: 59 * TILE },
  { id: 5, name: "Khu 5 · Vườn Địa Hình, Ánh Sáng & Huyết Đàn", x: 81 * TILE, y: 59 * TILE },
] as const;

type BeastAiMode = "normal" | "idle" | "noSkill" | "forceSkill";
interface SandboxFlags {
  god: boolean;
  infMp: boolean;
  noCd: boolean;
  fullEnergy: boolean;
  beastAi: BeastAiMode;
}
interface DummyMeta {
  kind: "zero" | "std" | "shield" | "parry" | "boss";
  label: string;
  x: number;
  y: number;
  def: number;
  shieldMax: number;
  /** Bộ đếm chu kỳ đánh cảnh báo Telegraph cho Parry Trainer & Boss 3 Pha. */
  atkTimer?: number;
  castT?: number;
  castDur?: number;
  castName?: string;
  castR?: number;
  castDmg?: number;
}
interface DpsBreakdownEntry {
  id: string;
  name: string;
  total: number;
  hits: number;
  crits: number;
}
interface DpsState {
  hits: { t: number; dmg: number; crit: boolean }[];
  total: number;
  peak: number;
  count: number;
  crits: number;
  breakdown: Map<string, DpsBreakdownEntry>;
}
interface PuppetMeta {
  role: "ally" | "foe";
  x: number;
  y: number;
  idleT: number;
}

const DEFAULT_FLAGS = (): SandboxFlags => ({
  god: false,
  infMp: false,
  noCd: false,
  fullEnergy: false,
  beastAi: "normal",
});

const DUMMY_HP = 9_999_999;
const DUMMY_SHIELD = 500_000;

export class SandboxRoom extends MapRoom {
  maxClients = 8;
  private flags = new Map<string, SandboxFlags>();
  private dummies = new Map<string, DummyMeta>();
  private dps = new Map<string, DpsState>();
  private puppets = new Map<string, PuppetMeta>();
  private puppetSeq = 0;
  private trainingBossId: string | null = null;
  private pathEngine = new SandboxPathEngine(this);

  override get fogOn() { return false; }
  override get pathEnabled() { return false; }

  async onCreate() {
    if (process.env.DEV_SANDBOX !== "1") {
      throw new ServerError(403, "Phòng Tập Dev chỉ khả dụng khi server bật DEV_SANDBOX=1.");
    }
    this.perfOn = true;
    this.pathEngine.isNoCd = (sid) => !!this.flags.get(sid)?.noCd;
    await this.setup(SANDBOX_MAP_ID);
    this.interest.all = true;
    this.spawnDummies();
    this.onMessage("sandbox", (c, m: unknown) => {
      void this.handleSandbox(c, m).catch((e) => {
        console.error("[sandbox] lỗi lệnh:", e);
        c.send("sandbox", { k: "err", error: (e as Error).message });
      });
    });
  }

  static async onAuth(_token: string, options: { token?: unknown }) {
    if (process.env.DEV_SANDBOX !== "1") {
      throw new ServerError(403, "Phòng Tập Dev bị khóa ở môi trường này.");
    }
    return seatAccount(options?.token, null);
  }

  override seatAllowed(_pass: SeatPass) {
    return process.env.DEV_SANDBOX === "1";
  }

  override async checkJoin(accountId: number) {
    if (process.env.DEV_SANDBOX !== "1") throw new ServerError(403, "Phòng Tập Dev bị khóa.");
    const [ch, looks, loc] = await Promise.all([
      store.getCharacter(accountId),
      store.getLooks(accountId),
      store.getLocation(accountId),
    ]);
    if (!looks.chosen || !ch) throw new ServerError(403, "Tài khoản Dev chưa có nhân vật.");
    return { ch, looks, loc: { ...loc, mapId: SANDBOX_MAP_ID, x: null, y: null } };
  }

  override onJoin(client: Client, o: unknown, auth: AuthData) {
    super.onJoin(client, o, auth);
    const d = this.pdata.get(client.sessionId);
    if (d) d.msgLimit = false;
    this.flags.set(client.sessionId, DEFAULT_FLAGS());
    this.dps.set(client.sessionId, { hits: [], total: 0, peak: 0, count: 0, crits: 0, breakdown: new Map() });
    this.pathEngine.ensure(client.sessionId);
    this.sendSandboxInit(client);
  }

  override async onLeave(client: Client) {
    this.flags.delete(client.sessionId);
    this.dps.delete(client.sessionId);
    this.pathEngine.delete(client.sessionId);
    await super.onLeave(client);
  }

  /** Phòng tập RAM tạm thời: không ghi ngược tiến độ/túi/vị trí vào DB thật. */
  override write() { return Promise.resolve(true); }
  override persistTeam() {}
  override forgetBuyback() {}

  /** Cho phép đánh Puppet PvP bằng đúng luật damageFoe của Đại Đấu Hồn Trường. */
  override foesOf(id: string): string[] {
    if (this.puppets.has(id)) return [];
    const out: string[] = [];
    for (const [pid, meta] of this.puppets) if (meta.role === "foe") out.push(pid);
    return out;
  }

  /** Cho phép chia hồi máu / khiên / buff phụ trợ sang Puppet Đồng đội trong phạm vi. */
  override partyBuffNear(id: string): string[] {
    const out = super.partyBuffNear(id);
    const p = this.state.players.get(id);
    if (!p || this.puppets.has(id)) return out;
    for (const [pid, meta] of this.puppets) {
      if (meta.role !== "ally") continue;
      const q = this.state.players.get(pid);
      if (q && !q.dead && Math.hypot(q.x - p.x, q.y - p.y) < PARTY_BUFF_R && !out.includes(pid)) out.push(pid);
    }
    return out;
  }

  /** Bù nhìn DPS không bao giờ chết và gửi ngay số liệu sát thương trực tiếp cho client đo DPS. */
  override damageBeast(bid: string, dmg: number, by: string, col: string, hit?: Hit, o: DmgOpt = {}) {
    const dm = this.dummies.get(bid);
    const b = this.state.beasts.get(bid);
    const mod = this.pathEngine.modifyOutgoingDamage(by, dmg);
    const dealt = super.damageBeast(bid, mod.dmg, by, mod.col ?? col, hit, o);
    if (dealt > 0) {
      if (dm && b) {
        if (dm.kind !== "boss" && b.hp < DUMMY_HP * 0.4) b.hp = DUMMY_HP;
        if (dm.shieldMax > 0) {
          b.shield = Math.max(0, b.shield - dealt);
          if (b.shield <= 0 && dm.kind !== "boss") b.shield = dm.shieldMax;
        }
      }
      const tr = this.dps.get(by);
      const pst = this.pathEngine.get(by);
      if (tr) {
        const now = Date.now();
        const isCrit = !!(o.crit && o.crit > 0);
        tr.hits.push({ t: now, dmg: dealt, crit: isCrit });
        const cut = now - 5000;
        while (tr.hits.length && tr.hits[0].t < cut) tr.hits.shift();
        tr.total += dealt;
        tr.count++;
        if (isCrit) tr.crits++;
        if (dealt > tr.peak) tr.peak = dealt;
        const tag = this.pathEngine.getLastSkillTag(by);
        const cur = tr.breakdown.get(tag.id) ?? { id: tag.id, name: tag.name, total: 0, hits: 0, crits: 0 };
        cur.total += dealt;
        cur.hits++;
        if (isCrit) cur.crits++;
        tr.breakdown.set(tag.id, cur);
        const breakdown = [...tr.breakdown.values()].sort((a, x) => x.total - a.total);
        const winDmg = tr.hits.reduce((a, x) => a + x.dmg, 0);
        const span = Math.max(0.5, (now - (tr.hits[0]?.t ?? now)) / 1000);
        const cli = this.clients.getById(by);
        cli?.send("sandbox", {
          k: "dps",
          bid,
          dummy: dm?.label ?? null,
          dmg: dealt,
          total: tr.total,
          dps5: Math.round(winDmg / Math.min(5, span)),
          peak: tr.peak,
          hits: tr.count,
          crits: tr.crits,
          reactions: pst?.reactionCount ?? 0,
          perfectParries: pst?.perfectParryCount ?? 0,
          breakdown,
        });
        if (b) {
          const phase = dm?.kind === "boss"
            ? (b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3)
            : undefined;
          cli?.send("sandbox", {
            k: "targetBar",
            name: dm?.label ?? "Hồn Thú Thí Luyện",
            subtitle: dm?.kind === "boss" ? "Boss Thí Luyện 3 Pha" : dm?.kind === "parry" ? "Tập Hoàn Mỹ Phản Chấn 0.4s" : `Thủ ${Math.round(dm?.def ?? 0)}`,
            hp: b.hp,
            maxHp: b.maxHp,
            shield: b.shield,
            shieldMax: dm?.shieldMax ?? 0,
            marks: this.pathEngine.getMarks(bid),
            phase,
            castName: dm?.castT && dm.castT > 0 ? dm.castName : undefined,
            castPct: dm?.castT && dm.castDur ? Math.round(((dm.castDur - dm.castT) / dm.castDur) * 100) : undefined,
          });
        }
      }
    }
    return dealt;
  }

  /** Chặn sát thương đánh vào người chơi để chạy Thể Tu Parry, Cơ Giáp Hull/Eject & giảm thương Đấu Khải. */
  override hurtPlayer(id: string, dmg: number, o: { dot?: boolean; chain?: boolean; pvp?: { dealt: number }; crit?: boolean } = {}): boolean {
    const res = this.pathEngine.interceptIncomingDamage(id, dmg);
    if (res.dmg <= 0) return false;
    return super.hurtPlayer(id, res.dmg, o);
  }

  /** Phím R thật trong Phòng Tập Dev kích hoạt Siêu Trạng Thái của Con Đường đang thử nghiệm. */
  override chanThan(c: Client) {
    const st = this.pathEngine.get(c.sessionId);
    if (st && st.path !== "hon_su") {
      this.pathEngine.triggerUltimate(c, st);
      return;
    }
    super.chanThan(c);
    if (st && st.path === "hon_su") {
      st.ultMax = 12;
      st.ultT = 12;
      this.pathEngine.sendState(c.sessionId);
    }
  }

  override killBeast(bid: string, by: string) {
    const dm = this.dummies.get(bid);
    if (dm) {
      if (dm.kind === "boss") {
        this.dummies.delete(bid);
        this.trainingBossId = null;
        this.log(by, "[Lôi Đài] ★ ĐÃ HẠ GỤC CỰ THÚ MA ĐẠO (BOSS 3 PHA)! Hoàn thành bài thí luyện!", "#ffe08a");
        this.broadcast("sandbox", { k: "targetBar", clear: true });
        super.killBeast(bid, by);
        return;
      }
      const b = this.state.beasts.get(bid);
      if (b) b.hp = b.maxHp = DUMMY_HP;
      return;
    }
    this.pathEngine.onKillBeast(by);
    super.killBeast(bid, by);
  }

  override tick(dt: number) {
    // Áp cờ sandbox trước tick để God/InfMp/NoCd/FullEnergy có hiệu lực tức thì
    let globalAi: BeastAiMode = "normal";
    for (const [sid, fl] of this.flags) {
      const p = this.state.players.get(sid), d = this.pdata.get(sid);
      if (!p || !d) continue;
      if (fl.beastAi !== "normal") globalAi = fl.beastAi;
      if (fl.god) {
        if (p.dead) { p.dead = false; d.deadT = 0; }
        d.hpF = p.maxHp; p.hp = p.maxHp;
      }
      if (fl.infMp) { d.mpF = p.maxMp; p.mp = p.maxMp; }
      if (fl.noCd) {
        d.skCd.clear(); d.avaCd.clear(); p.avaCd = 0; p.ctCd = 0; d.danCd = 0;
        d.atkCd = Math.min(d.atkCd, 0.12);
        for (let i = 0; i < p.cds.length; i++) p.cds[i] = 0;
        for (let i = 0; i < p.bcds.length; i++) p.bcds[i] = 0;
      }
      if (fl.fullEnergy) {
        for (const r of d.team) if (r && !d.down.has(r)) d.energy.set(r, TIEN_CO_MAX);
        d.lei = PHONG_LOI.max; p.lei = PHONG_LOI.max;
      }
    }

    // Chế độ AI cho hồn thú do dev sinh thêm (không áp cho bù nhìn vì bù nhìn luôn đứng yên)
    for (const [bid, bd] of this.bdata) {
      const dm = this.dummies.get(bid);
      const b = this.state.beasts.get(bid);
      if (!b) continue;
      if (dm) {
        b.x = dm.x; b.y = dm.y; bd.hx = dm.x; bd.hy = dm.y; bd.tx = dm.x; bd.ty = dm.y;
        bd.kx = 0; bd.ky = 0; bd.wt = 1e9; bd.target = null; bd.cd = 99;
        continue;
      }
      if (globalAi === "idle") {
        bd.target = null; b.aggro = false; bd.wt = 99; bd.cd = 99; bd.skT = 99;
      } else if (globalAi === "noSkill") {
        bd.skT = 99;
      } else if (globalAi === "forceSkill" && bd.skills.length && !bd.cast) {
        bd.skT = 0;
        for (const s of bd.skills) s.cd = Math.min(s.cd, 0.2);
      }
    }

    super.tick(dt);
    this.pathEngine.tick(dt);
    this.tickSmartTrainers(dt);

    // Giữ Puppet luôn ổn định tại Khu 2 và tự hồi đầy nếu gục hoặc nghỉ > 3 giây
    for (const [pid, meta] of this.puppets) {
      const p = this.state.players.get(pid), d = this.pdata.get(pid);
      if (!p || !d) continue;
      p.x = meta.x; p.y = meta.y;
      if (p.dead) {
        p.dead = false; d.deadT = 0; d.down.clear();
        d.hpF = p.maxHp; p.hp = p.maxHp;
      } else if (d.lastHit > 3 && p.hp < p.maxHp) {
        d.hpF = p.maxHp; p.hp = p.maxHp;
      }
    }
  }

  /** 4 Thực thể Thí luyện Thông minh: D1 (0 Thủ), D2 (Thủ chuẩn), D3 (Khiên cao) ở Khu 1 + D4 (Huyễn Ảnh Sát Thủ Parry) ở Khu 2. */
  private spawnDummies() {
    for (const bid of [...this.dummies.keys()]) {
      this.state.beasts.delete(bid);
      this.bdata.delete(bid);
      this.dummies.delete(bid);
    }
    this.trainingBossId = null;
    const specs: (DummyMeta & { species: string; years: number })[] = [
      { kind: "zero", label: "D1 · Mộc Nhân 0 Thủ", species: "nhu_cot_tho_hoang", years: 100, x: 13 * TILE, y: 12 * TILE, def: 0, shieldMax: 0 },
      { kind: "std", label: "D2 · Mộc Nhân Thủ Chuẩn", species: "phong_lang", years: 1000, x: 18 * TILE, y: 11 * TILE, def: BEAST_DEF.ref, shieldMax: 0 },
      { kind: "shield", label: "D3 · Thiết Nhân Khiên Cao", species: "thai_than_cu_vien", years: 10000, x: 23 * TILE, y: 12 * TILE, def: BEAST_DEF.ref * 1.5, shieldMax: DUMMY_SHIELD },
      { kind: "parry", label: "D4 · Huyễn Ảnh Sát Thủ (Parry)", species: "u_minh_ho", years: 50000, x: 81 * TILE, y: 12 * TILE, def: BEAST_DEF.ref, shieldMax: 0, atkTimer: 2.0 },
    ];
    for (const s of specs) {
      const sp = Math.max(0, beastIndex(s.species));
      const bid = this.addBeast(0, s.years, sp, s.x, s.y, 0);
      const b = this.state.beasts.get(bid)!, bd = this.bdata.get(bid)!;
      b.hp = b.maxHp = DUMMY_HP;
      b.shield = s.shieldMax;
      bd.def = s.def;
      bd.rooted = true;
      bd.wt = 1e9;
      bd.skills = [];
      this.dummies.set(bid, {
        kind: s.kind, label: s.label, x: s.x, y: s.y, def: s.def, shieldMax: s.shieldMax,
        atkTimer: s.atkTimer ?? 0, castT: 0, castDur: 0.85,
      });
    }
  }

  /** Sinh Boss Thí Luyện 3 Pha (Cự Thú Ma Đạo) tại trung tâm Khu 1. */
  private spawnTrainingBoss(by: string) {
    this.clearTrainingBoss();
    const x = 18 * TILE, y = 15 * TILE;
    const sp = Math.max(0, beastIndex("thai_than_cu_vien"));
    const bid = this.addBeast(0, 100000, sp, x, y, 0);
    const b = this.state.beasts.get(bid)!, bd = this.bdata.get(bid)!;
    b.hp = b.maxHp = 1_500_000;
    b.shield = 250_000;
    bd.def = BEAST_DEF.ref * 1.25;
    bd.rooted = true;
    bd.wt = 1e9;
    bd.skills = [];
    this.trainingBossId = bid;
    this.dummies.set(bid, {
      kind: "boss",
      label: "Cự Thú Ma Đạo · Boss 3 Pha",
      x, y,
      def: bd.def,
      shieldMax: 250_000,
      atkTimer: 2.6,
      castT: 0,
      castDur: 1.0,
    });
    this.broadcast("sandbox", {
      k: "targetBar",
      name: "Cự Thú Ma Đạo · Boss 3 Pha",
      subtitle: "Boss Thí Luyện 3 Pha · Khu 1",
      hp: b.hp, maxHp: b.maxHp, shield: b.shield, shieldMax: 250_000, phase: 1, marks: [],
    });
    this.log(by, "[Lôi Đài] Đã triệu hồi Cự Thú Ma Đạo (Boss Thí Luyện 3 Pha · 1.5M HP) tại Khu 1!", "#ff7a6b");
  }

  private clearTrainingBoss() {
    if (!this.trainingBossId) return;
    this.state.beasts.delete(this.trainingBossId);
    this.bdata.delete(this.trainingBossId);
    this.dummies.delete(this.trainingBossId);
    this.trainingBossId = null;
    this.broadcast("sandbox", { k: "targetBar", clear: true });
  }

  /** Vòng lặp đòn cảnh báo đỏ (Telegraph 0.85s–1.0s) cho Huyễn Ảnh Sát Thủ & Boss 3 Pha. */
  private tickSmartTrainers(dt: number) {
    for (const [bid, dm] of this.dummies) {
      if (dm.kind !== "parry" && dm.kind !== "boss") continue;
      const b = this.state.beasts.get(bid);
      if (!b || b.hp <= 0) continue;

      // Tìm người chơi thật gần nhất trong tầm giao chiến
      const nearPlayers: string[] = [];
      const engageR = dm.kind === "boss" ? 185 : 150;
      this.state.players.forEach((pl, sid) => {
        if (this.puppets.has(sid) || pl.dead) return;
        if (Math.hypot(pl.x - dm.x, pl.y - dm.y) <= engageR) nearPlayers.push(sid);
      });
      if (!nearPlayers.length) {
        dm.castT = 0;
        continue;
      }

      if (dm.castT && dm.castT > 0) {
        dm.castT = Math.max(0, dm.castT - dt);
        const dur = dm.castDur ?? 0.85;
        const pct = Math.round(((dur - dm.castT) / dur) * 100);
        const phase = dm.kind === "boss"
          ? (b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3)
          : undefined;
        for (const sid of nearPlayers) {
          this.clients.getById(sid)?.send("sandbox", {
            k: "targetBar",
            name: dm.label,
            subtitle: dm.kind === "boss" ? `Pha ${phase}/3 · Hãy né hoặc Parry!` : "Đòn Tập Phản Chấn (Bấm C đúng nhịp!)",
            hp: b.hp, maxHp: b.maxHp, shield: b.shield, shieldMax: dm.shieldMax,
            marks: this.pathEngine.getMarks(bid),
            phase,
            castName: dm.castName,
            castPct: pct,
            castDanger: true,
          });
        }
        if (dm.castT <= 0) {
          const r = dm.castR ?? 115;
          const dmg = dm.castDmg ?? 2400;
          this.broadcast("fx", { k: "wave", x: dm.x, y: dm.y, r, col: "#ff3b5c" });
          for (const sid of nearPlayers) {
            const pl = this.state.players.get(sid);
            if (pl && Math.hypot(pl.x - dm.x, pl.y - dm.y) <= r) {
              this.hurtPlayer(sid, dmg, {});
            }
          }
          dm.atkTimer = dm.kind === "boss" ? 4.2 : 3.6;
        }
      } else {
        dm.atkTimer = (dm.atkTimer ?? 2.5) - dt;
        if (dm.atkTimer <= 0) {
          if (dm.kind === "boss") {
            const phase = b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3;
            dm.castDur = phase === 3 ? 0.9 : 1.05;
            dm.castR = phase === 1 ? 130 : phase === 2 ? 155 : 175;
            dm.castDmg = phase === 1 ? 2600 : phase === 2 ? 3600 : 4800;
            dm.castName = phase === 1 ? "Địa Chấn Vòng Tròn" : phase === 2 ? "Ma Long Hơi Thở" : "Hủy Diệt Xung Kích";
          } else {
            dm.castDur = 0.85;
            dm.castR = 125;
            dm.castDmg = 2400;
            dm.castName = "Ảnh Trảm (Parry 0.4s!)";
          }
          dm.castT = dm.castDur;
          this.broadcast("sandbox", {
            k: "pathFx", kind: "telegraph",
            x: dm.x, y: dm.y, r: dm.castR, dur: dm.castDur, col: "#ff3b5c", label: dm.castName,
          });
        }
      }
    }
  }

  private sendSandboxInit(c: Client) {
    const fl = this.flags.get(c.sessionId) ?? DEFAULT_FLAGS();
    c.send("sandbox", {
      k: "init",
      zones: SANDBOX_ZONES,
      flags: fl,
      dummies: [...this.dummies.entries()].map(([bid, m]) => ({ bid, ...m })),
      puppets: [...this.puppets.entries()].map(([pid, m]) => ({ pid, role: m.role, x: m.x, y: m.y })),
      pathState: this.pathEngine.snapshot(c.sessionId),
    });
  }

  private async handleSandbox(c: Client, raw: unknown) {
    const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const op = typeof o.op === "string" ? o.op : "";
    const id = c.sessionId;
    const p = this.state.players.get(id), d = this.pdata.get(id);
    if (!p || !d) return;
    const int = (v: unknown, lo: number, hi: number, def: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def;

    if (op.startsWith("path")) {
      const switchVh = async (code: string) => {
        const vi = vohonIndex(code);
        if (vi < 0) return;
        let v = d.owned.find((x) => x.vohon === code);
        if (!v) {
          const added = await store.addVohon(d.accountId, p.name, code, d.ch.level);
          if (added) { d.owned.push(added); v = added; }
        }
        if (!v) return;
        this.syncCh(id);
        if (!d.team.includes(v.rowId)) d.team[0] = v.rowId;
        d.ch = v;
        d.ringYears = [...v.rings];
        this.showVohon(p, v);
        this.resCheck(id, false);
        this.recalc(id, true);
        this.sendVohons(c);
        this.sendSquad(id, true);
      };
      await this.pathEngine.handleCommand(c, op, o, switchVh);
      return;
    }

    if (op === "ping") {
      c.send("sandbox", { k: "pong", t: o.t });
      return;
    }

    if (op === "init") {
      this.sendSandboxInit(c);
      return;
    }

    if (op === "perf") {
      const a = this.perfAll, n = Math.max(1, a.n);
      const mem = process.memoryUsage();
      c.send("sandbox", {
        k: "perf",
        tick: +(a.tick / n).toFixed(2),
        patch: +(a.patch / n).toFixed(2),
        max: +a.max.toFixed(2),
        beasts: this.state.beasts.size,
        players: this.state.players.size,
        drops: this.state.drops.size,
        heapMb: +(mem.heapUsed / 1048576).toFixed(1),
        rssMb: +(mem.rss / 1048576).toFixed(1),
      });
      if (o.reset) Object.assign(a, { n: 0, tick: 0, patch: 0, max: 0, auto: 0 });
      return;
    }

    if (op === "dpsReset") {
      this.dps.set(id, { hits: [], total: 0, peak: 0, count: 0, crits: 0, breakdown: new Map() });
      c.send("sandbox", { k: "dps", dmg: 0, total: 0, dps5: 0, peak: 0, hits: 0, crits: 0, breakdown: [] });
      return;
    }

    if (op === "trainer") {
      if (o.kind === "boss") this.spawnTrainingBoss(id);
      else if (o.kind === "clearBoss") this.clearTrainingBoss();
      return;
    }

    if (op === "npcAction") {
      const act = typeof o.action === "string" ? o.action : "";
      if (act === "mecha_hong") {
        await this.pathEngine.handleCommand(c, "pathSelect", { path: "co_giap" }, async () => {});
        await this.pathEngine.handleCommand(c, "pathConfig", { mechaTier: 3 }, async () => {});
        await this.pathEngine.handleCommand(c, "pathFill", {}, async () => {});
      } else if (act === "toggle_gender") {
        const cur = this.pathEngine.ensure(id);
        this.pathEngine.setGender(id, cur.gender === "female" ? "male" : "female");
      } else if (act === "starter_pack") {
        await this.handleSandbox(c, { op: "give", code: BONE_ITEM });
        await this.handleSandbox(c, { op: "give", code: EQUIP_ITEM });
        await this.handleSandbox(c, { op: "give", code: CORE_ITEM });
        this.log(id, "[Bách Bảo] Đã cấp Hồn Cốt +15, Vũ Khí Thần Khí & Hồn Hạch 5★!", "#ffe08a");
      } else if (act === "god_sandbox") {
        const fl = this.flags.get(id) ?? DEFAULT_FLAGS();
        fl.noCd = true; fl.infMp = true; fl.fullEnergy = true;
        this.flags.set(id, fl);
        c.send("sandbox", { k: "flags", flags: fl });
        await this.pathEngine.handleCommand(c, "pathFill", {}, async () => {});
      } else if (act === "trial_parry") {
        await this.pathEngine.handleCommand(c, "pathSelect", { path: "the_tu" }, async () => {});
        await this.handleSandbox(c, { op: "warp", zone: 2 });
        this.log(id, "[Bài Thí Luyện 2] Đứng gần Huyễn Ảnh Sát Thủ, canh vòng đỏ rồi bấm [C] Kim Cang Phản Chấn trong 0.4s!", "#ffd147");
      } else if (act === "trial_mecha") {
        await this.pathEngine.handleCommand(c, "pathSelect", { path: "co_giap" }, async () => {});
        await this.pathEngine.handleCommand(c, "pathConfig", { mechaTier: 3 }, async () => {});
        await this.pathEngine.handleCommand(c, "pathFill", {}, async () => {});
        await this.handleSandbox(c, { op: "warp", zone: 4 });
        await this.pathEngine.handleCommand(c, "pathUlt", {}, async () => {});
      }
      return;
    }

    if (op === "warp") {
      let x = p.x, y = p.y;
      if (typeof o.zone === "number" && SANDBOX_ZONES[o.zone]) {
        x = SANDBOX_ZONES[o.zone].x; y = SANDBOX_ZONES[o.zone].y;
      } else if (typeof o.x === "number" && typeof o.y === "number") {
        x = o.x; y = o.y;
      }
      if (this.map.standable(x, y)) {
        p.x = x; p.y = y;
        d.input = { x: 0, y: 0 };
        p.seq = (p.seq + 1) >>> 0;
        p.seqT = 0;
      }
      return;
    }

    if (op === "flags") {
      const fl = this.flags.get(id) ?? DEFAULT_FLAGS();
      if (typeof o.god === "boolean") fl.god = o.god;
      if (typeof o.infMp === "boolean") fl.infMp = o.infMp;
      if (typeof o.noCd === "boolean") fl.noCd = o.noCd;
      if (typeof o.fullEnergy === "boolean") fl.fullEnergy = o.fullEnergy;
      if (o.beastAi === "normal" || o.beastAi === "idle" || o.beastAi === "noSkill" || o.beastAi === "forceSkill") fl.beastAi = o.beastAi;
      this.flags.set(id, fl);
      c.send("sandbox", { k: "flags", flags: fl });
      return;
    }

    if (op === "reset") {
      // Dọn quái sinh thêm (giữ 3 bù nhìn), đồ rơi, vùng đất, đạn, puppet
      for (const bid of [...this.state.beasts.keys()]) {
        if (this.dummies.has(bid)) {
          const b = this.state.beasts.get(bid)!, bd = this.bdata.get(bid)!, dm = this.dummies.get(bid)!;
          b.hp = b.maxHp = DUMMY_HP; b.shield = dm.shieldMax;
          bd.st.clear(); bd.buffs.clear(); this.syncStatus(b, bd); this.syncBeastBuff(b, bd);
        } else {
          this.state.beasts.delete(bid); this.bdata.delete(bid);
        }
      }
      this.state.drops.clear(); this.coreDrops.clear(); this.equipDrops.clear();
      this.projs.length = 0; this.grounds.setTtl(0);
      this.clearPuppets();
      // Hồi phục hoàn toàn nhân vật & đội hình
      d.down.clear(); d.benchHp.clear(); d.st.clear(); d.buffs.clear();
      this.clearPStatus(p, d); this.syncBuffs(p, d);
      d.skCd.clear(); d.avaCd.clear(); p.avaCd = 0; p.ctCd = 0; d.danCd = 0;
      for (let i = 0; i < p.cds.length; i++) p.cds[i] = 0;
      for (let i = 0; i < p.bcds.length; i++) p.bcds[i] = 0;
      p.dead = false; d.deadT = 0;
      d.hpF = p.maxHp; d.mpF = p.maxMp; p.hp = p.maxHp; p.mp = p.maxMp;
      d.shield = 0; p.shield = 0;
      this.dps.set(id, { hits: [], total: 0, peak: 0, count: 0, crits: 0, breakdown: new Map() });
      if (!o.keepPos) {
        p.x = SANDBOX_ZONES[0].x; p.y = SANDBOX_ZONES[0].y;
        d.input = { x: 0, y: 0 }; p.seq = (p.seq + 1) >>> 0; p.seqT = 0;
      }
      this.sendSquad(id, true);
      this.sendVohons(c);
      this.sendSandboxInit(c);
      this.log(id, "Phòng Tập Dev: đã Reset toàn bộ trạng thái.", "#86e0b0");
      return;
    }

    if (op === "preset") {
      const preset = isPresetId(o.preset) ? o.preset : "max";
      await store.seedTestAccount(p.name, null, buildPreset(preset));
      const [owned, team, bagRes] = await Promise.all([
        store.listVohons(d.accountId),
        store.getTeam(d.accountId),
        store.loadBag(d.accountId, []),
      ]);
      const ch = owned.find((v) => v.rowId === team[0]) ?? owned[0];
      if (ch) {
        d.owned = owned;
        d.team = team;
        d.ch = ch;
        d.ringYears = [...ch.rings];
        d.bag = bagRes.bag.items.filter((i) => i.equipSlot === undefined);
        d.gear = bagRes.bag.items.filter((i) => i.equipSlot !== undefined);
        d.gearSt = gearStats(d.gear);
        d.honTe = bagRes.bag.honTe;
        d.bagSlots = Math.max(d.bagSlots, bagRes.bag.slots ?? d.bagSlots);
        d.down.clear(); d.benchHp.clear();
        gearLook(p, d.gear);
        this.showVohon(p, ch);
        this.resCheck(id, false);
        this.recalc(id, true);
        this.sendVohons(c);
        this.sendBag(id, true);
        this.sendGear(id, true);
        this.sendSquad(id, true);
        this.log(id, `Đã chuyển nhanh Preset "${preset}" (tức thì, không cần vào lại).`, "#9fd8ff");
      }
      return;
    }

    if (op === "vohon") {
      const code = typeof o.vohon === "string" ? o.vohon : d.ch.vohon;
      const vi = vohonIndex(code);
      if (vi < 0) return;
      let v = d.owned.find((x) => x.vohon === code);
      if (!v) {
        const added = await store.addVohon(d.accountId, p.name, code, d.ch.level);
        if (added) { d.owned.push(added); v = added; }
      }
      if (!v) return;
      this.syncCh(id);
      if (typeof o.rings === "number") {
        const n = int(o.rings, 0, MAX_RINGS, v.rings.length);
        v.rings = Array.from({ length: n }, (_, k) => ringLimit(k + 1));
        const best = skillChoices(v.vohon, n).slice(-LOADOUT_SIZE);
        v.skills = n ? loadoutOf(v.vohon, [...best, ...Array(LOADOUT_SIZE - best.length).fill(-1)]) : [];
      }
      if (typeof o.level === "number") {
        v.level = int(o.level, 1, MAX_LEVEL, v.level);
        while (v.rings.length < Math.min(MAX_RINGS, Math.ceil(v.level / 10) - 1)) v.rings.push(ringLimit(v.rings.length + 1));
      }
      if (typeof o.stars === "number") v.stars = int(o.stars, 1, MAX_STARS, v.stars);
      if (!d.team.includes(v.rowId)) d.team[0] = v.rowId;
      d.ch = v;
      d.ringYears = [...v.rings];
      this.showVohon(p, v);
      this.resCheck(id, false);
      this.recalc(id, true);
      this.sendVohons(c);
      this.sendSquad(id, true);
      this.log(id, `Đang dùng ${VOHON[vi].name} · Cấp ${v.level} · ${v.rings.length} vòng · ${v.stars}★.`, VOHON[vi].col);
      return;
    }

    if (op === "chanthan") {
      if (p.ava) { this.endAva(id, "Đóng Võ Hồn Chân Thân (Sandbox)."); return; }
      d.avaCd.clear(); p.avaCd = 0; p.ctCd = 0;
      this.chanThan(c);
      return;
    }

    if (op === "spawn") {
      const kind = typeof o.kind === "string" ? o.kind : "beast";
      const count = int(o.count, 1, 15, 1);
      const years = int(o.years, TIERS[0].years, MAX_YEARS, kind === "beast" ? 1000 : kind === "elite" ? 10000 : 100000);
      const hpMult = typeof o.hpMult === "number" && Number.isFinite(o.hpMult) ? Math.max(0.1, Math.min(100, o.hpMult)) : 1;
      const base = typeof o.atZone === "number" && SANDBOX_ZONES[o.atZone]
        ? { x: SANDBOX_ZONES[o.atZone].x, y: SANDBOX_ZONES[o.atZone].y }
        : { x: p.x + int(o.dx, -160, 160, 48), y: p.y + int(o.dy, -160, 160, 0) };
      const rank = kind === "world" ? 3 : kind === "king" ? 2 : kind === "elite" ? 1 : 0;
      let sp = 0;
      if (rank === 0) {
        const idx = typeof o.id === "string" ? beastIndex(o.id) : -1;
        sp = idx >= 0 ? idx : 0;
      } else {
        const idx = typeof o.id === "string" ? bossIndex(o.id) : -1;
        sp = idx >= 0 ? idx : Math.max(0, BOSSES.findIndex((b) => b.rank === rank));
      }
      const ids: string[] = [];
      for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2;
        const rad = count === 1 ? 0 : 28;
        const sx = Math.max(40, Math.min(this.map.MW * TILE - 40, base.x + Math.cos(ang) * rad));
        const sy = Math.max(40, Math.min(this.map.MH * TILE - 40, base.y + Math.sin(ang) * rad));
        const bid = this.addBeast(0, years, sp, sx, sy, rank, Date.now(), 600);
        const b = this.state.beasts.get(bid);
        if (b && hpMult !== 1) b.hp = b.maxHp = Math.max(1, Math.round(b.maxHp * hpMult));
        ids.push(bid);
      }
      c.send("sandbox", { k: "spawned", ids });
      return;
    }

    if (op === "clear") {
      const keepDummies = o.keepDummies !== false;
      for (const bid of [...this.state.beasts.keys()]) {
        if (keepDummies && this.dummies.has(bid)) continue;
        this.state.beasts.delete(bid); this.bdata.delete(bid); this.dummies.delete(bid);
      }
      if (o.drops) { this.state.drops.clear(); this.coreDrops.clear(); this.equipDrops.clear(); }
      return;
    }

    if (op === "healBeasts") {
      this.state.beasts.forEach((b, bid) => {
        const bd = this.bdata.get(bid);
        b.hp = b.maxHp;
        if (bd) { bd.st.clear(); bd.buffs.clear(); this.syncStatus(b, bd); this.syncBeastBuff(b, bd); }
      });
      return;
    }

    if (op === "rageBeasts") {
      // Kích hoạt chiêu báo trước ngay trên hồn thú gần nhất (không phải bù nhìn) hoặc cho vào pha 2
      let targetBid = "", bestD = Infinity;
      this.state.beasts.forEach((b, bid) => {
        if (this.dummies.has(bid)) return;
        const dd = Math.hypot(b.x - p.x, b.y - p.y);
        if (dd < bestD) { bestD = dd; targetBid = bid; }
      });
      if (targetBid) {
        const b = this.state.beasts.get(targetBid)!, bd = this.bdata.get(targetBid)!;
        if (bd.skills.length) {
          if (bd.cast) this.cancelCast(targetBid, b, bd);
          bd.target = id; b.aggro = true;
          this.beginCast(targetBid, b, bd, bd.skills[0], id, p);
          this.log(id, `Ép hồn thú tung chiêu báo trước: ${bd.skills[0].def.name}.`, "#ff9a5c");
        }
      }
      return;
    }

    if (op === "rings") {
      // Rải 5 hồn hoàn 5 bậc (Trắng, Vàng, Tím, Đen, Đỏ) thành hàng ngang ngay trước mặt
      const years = [50, 500, 5000, 50000, MAX_YEARS];
      years.forEach((y, i) => {
        const dx = p.x + (i - 2) * 24, dy = p.y + 24;
        const dr = this.newDrop(dx, dy, id);
        dr.years = y; dr.tier = tierOfYears(y);
        this.state.drops.set(uid("d"), dr);
      });
      this.log(id, "Đã rải đủ 5 bậc hồn hoàn (10 → 100.000 năm) trước mặt.", "#ffe14d");
      return;
    }

    if (op === "status") {
      const target = o.target === "beast" ? "beast" : "self";
      const s = typeof o.s === "string" ? o.s : "";
      const n = int(o.n, 1, 9, 1);
      const secs = typeof o.secs === "number" && Number.isFinite(o.secs) ? Math.max(1, Math.min(60, o.secs)) : 8;
      if (s === "clear") {
        if (target === "self") this.clearPStatus(p, d);
        else this.state.beasts.forEach((b, bid) => { const bd = this.bdata.get(bid); if (bd) { bd.st.clear(); this.syncStatus(b, bd); } });
        return;
      }
      if (!(STATUS_IDS as readonly string[]).includes(s)) return;
      if (target === "self") {
        this.applyPStatus(id, { s: s as StatusId, n, secs }, 20);
      } else {
        const bid = this.nearestBeast(p, 260);
        if (bid) this.applyStatus(bid, { s: s as StatusId, n, secs }, id);
      }
      return;
    }

    if (op === "buff") {
      const b = typeof o.b === "string" ? o.b : "";
      if (b === "clear") { d.buffs.clear(); this.syncBuffs(p, d); return; }
      if (!(BUFF_IDS as readonly string[]).includes(b)) return;
      const secs = typeof o.secs === "number" && Number.isFinite(o.secs) ? Math.max(1, Math.min(60, o.secs)) : 12;
      const v = typeof o.v === "number" && Number.isFinite(o.v) ? o.v : 0.35;
      d.buffs.set(b as BuffId, { t: secs, v });
      this.syncBuffs(p, d);
      return;
    }

    if (op === "puppet") {
      const mode = o.mode === "ally" || o.mode === "foe" ? o.mode : "clear";
      if (mode === "clear") { this.clearPuppets(); this.sendSandboxInit(c); return; }
      const vh = typeof o.vohon === "string" && vohonIndex(o.vohon) >= 0 ? o.vohon : "lam_ngan_thao";
      this.spawnPuppet(mode, vh, p.x + (mode === "ally" ? -32 : 32), p.y);
      this.sendSandboxInit(c);
      return;
    }

    if (op === "give") {
      const code = typeof o.code === "string" ? o.code : "";
      const qty = int(o.qty, 1, 999, 1);
      if (code === "hon_te") {
        d.honTe = Math.min(1e12, d.honTe + int(o.qty, 1, 1e9, 100000));
        this.sendBag(id, true);
        return;
      }
      if (code === RING_ITEM) {
        this.addRing(d, int(o.years, TIERS[0].years, MAX_YEARS, 10000));
      } else if (code === BONE_ITEM) {
        const years = int(o.years, TIERS[0].years, MAX_YEARS, MAX_YEARS);
        const beast = typeof o.beast === "string" && beastIndex(o.beast) >= 0 ? o.beast : BEASTS[0].id;
        const slot = typeof o.slot === "string" && BONE_SLOTS.some((s) => s.id === o.slot) ? o.slot : BONE_SLOTS[0].id;
        const enh = int(o.enhance, 0, BONE_MAX_ENHANCE, BONE_MAX_ENHANCE);
        const it = this.addBone(d, years, beast, slot);
        if (it && enh) {
          it.enhance = enh;
          it.stats = { ...(it.stats as object), xp: boneEnhanceNeed(enh), subs: boneAddSubs(slot, years, enh, [], Math.random).subs };
        }
      } else if (code === CORE_ITEM) {
        const stars = int(o.stars, 1, MAX_CORE_STARS, MAX_CORE_STARS);
        const si = coreSetIndex(o.set);
        const enh = int(o.enhance, 0, CORE_MAX_ENHANCE, CORE_MAX_ENHANCE);
        const base = rollCoreStats(stars, [], Math.random, si >= 0 ? si : 0);
        const data = enh ? coreUpgradeSubs(base, stars, coreSubRolls(0, enh), Math.random).data : base;
        const it = this.addCore(d, stars, data);
        if (it && enh) { it.enhance = enh; it.stats = { ...(it.stats as object), subs: data.subs, xp: coreEnhanceNeed(enh) }; }
      } else if (code === EQUIP_ITEM) {
        const tpl = equipTemplate(typeof o.tpl === "string" ? o.tpl : "vu_khi_than_khi");
        if (tpl) {
          const it = this.addEquip(d, rollEquip(tpl, 5, () => 1));
          if (it) it.enhance = int(o.enhance, 0, EQUIP_MAX_ENHANCE, EQUIP_MAX_ENHANCE);
        }
      } else if (itemDef(code)) {
        this.addItem(d, code, qty);
      }
      this.sendBag(id, true);
      return;
    }

    if (op === "looks") {
      const parsed = parseLooks(o.looks);
      if (parsed) {
        p.sex = parsed.sex; p.hair = parsed.hair; p.hairCol = parsed.hairCol;
        p.outfitCol = parsed.outfitCol; p.skin = parsed.skin;
        p.lpc = parsed.lpc ? encodeLpc(parsed.lpc) : "";
      }
      return;
    }
  }

  private clearPuppets() {
    for (const pid of [...this.puppets.keys()]) {
      this.state.players.delete(pid);
      this.pdata.delete(pid);
      this.puppets.delete(pid);
    }
    this.state.online = this.state.players.size;
  }

  /** Tạo hình nộm hồn sư thật (PlayerState + PData) để test Đồng đội (buff/heal) hoặc PvP (damageFoe). */
  private spawnPuppet(role: "ally" | "foe", vohon: string, x: number, y: number) {
    const pid = `puppet_${++this.puppetSeq}`;
    const px = Math.max(48, Math.min(this.map.MW * TILE - 48, x));
    const py = Math.max(48, Math.min(this.map.MH * TILE - 48, y));
    const vi = Math.max(0, vohonIndex(vohon));
    const p = new PlayerState();
    p.name = role === "ally" ? `Đồng đội #${this.puppetSeq}` : `Đối thủ PvP #${this.puppetSeq}`;
    p.vh = vi; p.level = 60;
    p.x = px; p.y = py; p.dir = dir4(0, 1);
    p.hp = p.maxHp = 8000; p.mp = p.maxMp = 1000;
    p.sex = role === "ally" ? 1 : 0; p.hair = 1; p.hairCol = role === "ally" ? 2 : 0; p.outfitCol = role === "ally" ? 4 : 3;
    const fakeCh = { rowId: -this.puppetSeq, accountId: -this.puppetSeq, name: p.name, vohon, level: 60, xp: 0, stars: 3, rings: [400, 700, 1700, 5000, 12000], kills: 0, skills: [0, 1, 2, 3], herbs: {} };
    const pd: PData = {
      accountId: -this.puppetSeq, leaseOwner: "", leaseAt: Number.MAX_SAFE_INTEGER,
      owned: [fakeCh], team: [fakeCh.rowId, 0, 0, 0], ch: fakeCh, ringYears: [...fakeCh.rings],
      input: { x: 0, y: 0 }, dir: { x: 0, y: 1 }, walk: false,
      target: "", atk: 120, speed: 70, atkCd: 0, inv: 0, lastHit: 99, deadT: 0, absorbing: null,
      testRoll: null, testShard: null, testBone: null, testCore: null, testHerb: null,
      looksN: 0, looksBusy: false, shardBusy: false, mpF: 1000, hpF: 8000, fight: 99,
      benchHp: new Map(), down: new Map(), dirty: new Set(), squadKey: "", squadT: 0,
      saving: Promise.resolve(), saveSig: "", saveIn: 999999, teamQueued: false, tradeQueued: false,
      latest: new Map(), portalKey: "", travelCast: null, travelling: false, travelled: false,
      gmReset: false, gmMarked: false, chListAt: 0, chListQueued: false, bossAskAt: 0,
      msgLimit: false, msgTok: newMsgBuckets(), msgOver: 0, msgOverAt: 0, msgGone: false,
      statsRow: undefined, askAt: new Map(), askQueued: new Set(),
      wps: new Set(), wpKey: "", fog: null, fogAdd: [], fogDirty: false,
      energy: new Map(), shield: 0, shieldT: 0, buffs: new Map(), lei: 0, leiQueued: false, lastSkill: null,
      bag: [], gear: [], gearSt: gearStats([]), honTe: 0, bagSlots: 40, bagDirty: false, bagSent: null, bagBuyback: "",
      sellCfg: parseSell(null), sold: [], sellCheck: false, sellSent: "", soldN: 0, soldCoins: 0, autoSold0: [0, 0],
      danCd: 0, starterNote: true, st: new Map(), dotT: 0, hanT: 0, charm: null,
      claims: { day: this.today(), n: 0 }, wclaims: { day: this.today(), n: 0 }, shardBuy: { day: this.today(), n: 0, pend: 0 },
      claimBusy: 0, lockIds: new Set(), enhBusy: false, tongBusy: false, salvAt: 0,
      testSyn: null, testEnh: null, testEnhSlow: 0, testEquip: null, testClaimHold: false, testTravelLost: false, testChest: null,
      passive: { buff: {}, resist: {} }, vit: null, vitAt: 0, coreFx: {}, crit: 0.1, critMult: 1.5,
      combo: 0, comboT: 99, haste: 0, shockMpCd: 0, partyKey: "",
      quest: questStart(QUEST_STARTER), chains: QUESTS.filter((c) => c.id !== QUEST_STARTER).map((c) => questStart(c.id)),
      daily: [], dailyDay: this.today(), tongTasks: [], tongDay: this.today(), tongBoardAt: 0, tongPend: [],
      res: { prog: [], lv: [], bonus: resonanceBonus([]) }, resKey: "", ava: null, avaCd: new Map(), fus: null, skCd: new Map(),
      arenaBusy: false, arenaTopAt: 0, arenaLiveAt: 0, arenaWatchAt: 0, resonanceTopAt: 0, rankTopAt: 0, rankSig: "", rankAt: 0,
      welfareDay: this.today(), dex: new Map(), dexLoaded: true, achvReady: -1, titleTimer: null, bicanhDay: this.today(), arenaGone: false,
      auto: null, autoCfg: parseAuto(null), autoDay: this.today(), autoUsed: 0, autoBonus: 0, autoDirty: false,
      autoTok: 10, autoTokAt: Date.now(), autoSetPend: null, autoRealRate: false, autoPace: [0, 0], autoHintC: null, offMsg: null, offAsk: false,
      tong: null, tongAt: null,
    };
    this.pdata.set(pid, pd);
    this.state.players.set(pid, p);
    this.puppets.set(pid, { role, x: px, y: py, idleT: 0 });
    this.state.online = this.state.players.size;
  }
}
