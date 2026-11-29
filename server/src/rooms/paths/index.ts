// Bộ điều phối 6 Con Đường Tu Luyện v2 & Chính–Tà Opt-in trên MapRoom (server-authoritative).
// Chống spam bằng hồi chiêu thật ở server, chỉ đồng bộ 4 byte công khai (path, pathForm, pathTier, pvpFlag);
// mọi tài nguyên chi tiết (res, heat, hull, evil, parry, cd) đi tin riêng `path` cho chính chủ.
import type { Client } from "colyseus";
import type { MapRoom } from "../MapRoom.ts";
import { store } from "../../db.ts";
import { MAPS, PARTY_BUFF_R, formatHonTe } from "../../../../shared/data.ts";
import {
  MECHA_FRAMES, decidePathAutoAction, partySynergyBonus, pathUpgradeReq,
  type MechaFrameId, type PathDataV2,
} from "../../../../shared/v2.ts";
import {
  ARMOR_TIERS, CULTIVATION_PATHS, HON_DAO_KITS, MECHA_TIERS, pathDefOf,
  type ArmorTier, type CultivationPathId, type GenderId, type HonDaoKit, type MechaTier,
} from "../../../../shared/sandboxPaths.ts";
import {
  activeCombosOf, activeSkillsOf, combatKitOf, matchStatusReaction,
  type PathSkillDef, type SkillSlot,
} from "../../../../shared/pathSkills.ts";

export const PATH_FORM = {
  NORMAL: 0,
  DOMAIN: 1,
  DAU_KHAI: 2,
  MECHA: 3,
  BERSERK: 4,
  DRAGON: 5,
  HIDDEN_EVIL: 6,
} as const;

export const PVP_FLAG = {
  PVE: 0,
  GUARDIAN: 1, // Hộ Đạo Sứ (Opt-in tự nguyện tại vùng an toàn)
  WANTED: 2,   // Tà Hồn Sư đang bị phát Lệnh Truy Nã
} as const;

export const PATH_RULES = {
  pvpToggleCdSec: 60,
  parryWindowSec: 0.85,
  parryCdSec: 8,
  ejectCdSec: 25,
  ejectInvSec: 1.5,
  devourCdSec: 5,
  ultCdSec: 30,
  honLinhUnlockLv: 30,
  twinUnlockLv: 50,
} as const;

export interface PathSession {
  charId: number | null;
  gender: GenderId;
  path: CultivationPathId;
  res: number;
  ultT: number;
  ultCd: number;
  actCd: [number, number, number];
  pvpToggleCd: number;
  // Hồn Sư v2
  twinUnlocked: boolean;
  spiritActive: boolean;
  spiritFireAcc: number;
  // Hồn Đạo
  honDaoRank: number;
  honDaoKit: HonDaoKit;
  overheatT: number;
  overclock: boolean;
  // Đấu Khải
  armorTier: ArmorTier;
  armorTitle: string;
  halfFist: boolean;
  shieldT: number;
  // Cơ Giáp
  mechaTier: MechaTier;
  mechaFrame: MechaFrameId;
  mechaActive: boolean;
  mechaHull: number;
  mechaHullMax: number;
  ejectCd: number;
  ejectInvT: number;
  // Tà Hồn
  evilHidden: boolean;
  evilStacks: number;
  berserk: boolean;
  wanted: boolean;
  berserkTickAcc: number;
  // Thể Tu
  seals: number;
  parryT: number;
  parryElapsed: number;
  // Combat v2 (Combo 3 nhịp, 4 kỹ năng Q/E/C/V, Phản ứng Trạng thái)
  comboStep: 0 | 1 | 2 | 3;
  comboT: number;
  comboCd: number;
  skillCds: [number, number, number, number];
  perfectParryCount: number;
  reactionCount: number;
  // Guard chống đệ quy AOE
  hitGuard: boolean;
  syncAcc: number;
}

export function pathIndexOf(id: CultivationPathId): number {
  const idx = CULTIVATION_PATHS.findIndex((p) => p.id === id);
  return idx >= 0 ? idx : 0;
}

/** Luật Chính–Tà Opt-in thuần túy (dễ unit test): người chơi PvE (0) KHÔNG BAO GIỜ bị tấn công ngoài rừng. */
export function matchOptInPvp(aFlag: number, bFlag: number, sameParty: boolean, eitherSafe: boolean): boolean {
  if (sameParty || eitherSafe) return false;
  return (aFlag === PVP_FLAG.GUARDIAN && bFlag === PVP_FLAG.WANTED)
    || (aFlag === PVP_FLAG.WANTED && bFlag === PVP_FLAG.GUARDIAN);
}

export class PathManager {
  private sessions = new Map<string, PathSession>();
  private targetMarks = new Map<string, Map<string, number>>();

  constructor(private room: MapRoom) {}

  private addMark(bid: string, mark: string, secs = 10) {
    let m = this.targetMarks.get(bid);
    if (!m) { m = new Map(); this.targetMarks.set(bid, m); }
    m.set(mark, Date.now() + secs * 1000);
  }

  private getMarks(bid: string): string[] {
    const m = this.targetMarks.get(bid);
    if (!m) return [];
    const now = Date.now();
    const out: string[] = [];
    for (const [k, exp] of m) {
      if (exp > now) out.push(k);
      else m.delete(k);
    }
    if (m.size === 0) this.targetMarks.delete(bid);
    return out;
  }

  private emitPathFx(kind: string, payload: Record<string, unknown>) {
    this.room.broadcast("path", { k: "fx", kind, ...payload });
  }

  get(id: string): PathSession | undefined {
    return this.sessions.get(id);
  }

  /** Nạp thông tin nhân vật v2 (player_chars) cho phiên vừa vào phòng. */
  initPlayer(client: Client, accountId: number) {
    const id = client.sessionId;
    const p = this.room.state.players.get(id);
    const base: PathSession = {
      charId: null,
      gender: p?.sex === 1 ? "female" : "male",
      path: "hon_su",
      res: 50,
      ultT: 0,
      ultCd: 0,
      actCd: [0, 0, 0],
      pvpToggleCd: 0,
      twinUnlocked: (p?.level ?? 1) >= PATH_RULES.twinUnlockLv,
      spiritActive: false,
      spiritFireAcc: 0,
      honDaoRank: 1,
      honDaoKit: 0,
      overheatT: 0,
      overclock: false,
      armorTier: 1,
      armorTitle: "Long",
      halfFist: false,
      shieldT: 0,
      mechaTier: 0,
      mechaFrame: "assault",
      mechaActive: false,
      mechaHull: 0,
      mechaHullMax: MECHA_TIERS[0].hull,
      ejectCd: 0,
      ejectInvT: 0,
      evilHidden: true,
      evilStacks: 0,
      berserk: false,
      wanted: false,
      berserkTickAcc: 0,
      seals: 1,
      parryT: 0,
      parryElapsed: 0,
      comboStep: 0,
      comboT: 0,
      comboCd: 0,
      skillCds: [0, 0, 0, 0],
      perfectParryCount: 0,
      reactionCount: 0,
      hitGuard: false,
      syncAcc: 0,
    };
    this.sessions.set(id, base);
    this.syncPublic(id, base);

    void store.listPlayerChars(accountId).then(({ chars, activeCharId }) => {
      const cur = this.sessions.get(id);
      if (!cur) return;
      const ch = chars.find((c) => c.id === activeCharId) ?? chars[0];
      if (ch) {
        cur.charId = ch.id;
        cur.gender = ch.gender;
        cur.path = ch.path;
        cur.twinUnlocked = !!ch.pathData.twinUnlocked || ch.level >= PATH_RULES.twinUnlockLv;
        cur.spiritActive = !!ch.pathData.spiritActive && ch.level >= PATH_RULES.honLinhUnlockLv;
        cur.honDaoRank = ch.pathData.honDaoRank ?? 1;
        cur.honDaoKit = (ch.pathData.honDaoKit ?? 0) as HonDaoKit;
        cur.armorTier = (ch.pathData.armorTier ?? 1) as ArmorTier;
        cur.armorTitle = ch.pathData.armorTitle ?? "Long";
        cur.mechaTier = (ch.pathData.mechaTier ?? 0) as MechaTier;
        cur.mechaFrame = ch.pathData.mechaFrame ?? "assault";
        cur.mechaHullMax = MECHA_TIERS[cur.mechaTier].hull;
        cur.evilHidden = ch.path === "ta_hon" ? (ch.pathData.evilHidden ?? true) : false;
        cur.seals = ch.pathData.seals ?? 1;
        this.syncPublic(id, cur);
      }
      this.sendPrivate(id);
    }).catch((e) => console.error("[path] lỗi nạp player_chars:", e));
  }

  removePlayer(id: string) {
    this.sessions.delete(id);
  }

  /** Đồng bộ 4 byte công khai lên PlayerState (`schema.ts`). */
  syncPublic(id: string, s: PathSession) {
    const p = this.room.state.players.get(id);
    if (!p) return;
    p.path = pathIndexOf(s.path);
    if (s.path === "hon_su") {
      p.pathForm = s.ultT > 0 ? PATH_FORM.DOMAIN : PATH_FORM.NORMAL;
      p.pathTier = s.twinUnlocked ? 2 : 1;
    } else if (s.path === "hon_dao") {
      p.pathForm = s.ultT > 0 ? PATH_FORM.DOMAIN : PATH_FORM.NORMAL;
      p.pathTier = s.honDaoKit;
    } else if (s.path === "dau_khai") {
      p.pathForm = s.ultT > 0 ? PATH_FORM.DAU_KHAI : PATH_FORM.NORMAL;
      p.pathTier = s.armorTier;
    } else if (s.path === "co_giap") {
      p.pathForm = s.mechaActive ? PATH_FORM.MECHA : PATH_FORM.NORMAL;
      p.pathTier = s.mechaTier;
    } else if (s.path === "ta_hon") {
      p.pathForm = s.berserk ? PATH_FORM.BERSERK : s.evilHidden ? PATH_FORM.HIDDEN_EVIL : PATH_FORM.NORMAL;
      p.pathTier = s.evilStacks;
      p.pvpFlag = s.wanted ? PVP_FLAG.WANTED : PVP_FLAG.PVE;
    } else if (s.path === "the_tu") {
      p.pathForm = s.ultT > 0 ? PATH_FORM.DRAGON : PATH_FORM.NORMAL;
      p.pathTier = s.seals;
    }
  }

  sendPrivate(id: string) {
    const s = this.sessions.get(id);
    const p = this.room.state.players.get(id);
    if (!s || !p) return;
    this.room.clients.getById(id)?.send("path", {
      k: "state",
      path: s.path,
      gender: s.gender,
      res: Math.round(s.res),
      ultT: +s.ultT.toFixed(1),
      ultCd: +s.ultCd.toFixed(1),
      actCd: s.actCd.map((x) => +x.toFixed(1)),
      pvpFlag: p.pvpFlag,
      pvpToggleCd: +s.pvpToggleCd.toFixed(1),
      twinUnlocked: s.twinUnlocked,
      spiritActive: s.spiritActive,
      honDaoRank: s.honDaoRank,
      honDaoKit: s.honDaoKit,
      overclock: s.overclock,
      overheatT: +s.overheatT.toFixed(1),
      armorTier: s.armorTier,
      armorTitle: s.armorTitle,
      mechaTier: s.mechaTier,
      mechaFrame: s.mechaFrame,
      mechaActive: s.mechaActive,
      mechaHull: Math.round(s.mechaHull),
      mechaHullMax: s.mechaHullMax,
      evilHidden: s.evilHidden,
      evilStacks: s.evilStacks,
      wanted: s.wanted,
      berserk: s.berserk,
      seals: s.seals,
      parryT: +s.parryT.toFixed(1),
      comboStep: s.comboStep,
      comboT: +s.comboT.toFixed(1),
      skillCds: [
        +s.skillCds[0].toFixed(1),
        +s.skillCds[1].toFixed(1),
        +s.skillCds[2].toFixed(1),
        +s.skillCds[3].toFixed(1),
      ],
      perfectParryCount: s.perfectParryCount,
      reactionCount: s.reactionCount,
      synergyPct: Math.round(this.partySynergyOf(id) * 100),
    });
  }

  /** Vạn Đạo Cộng Hưởng: đếm số con đường khác nhau của tổ đội trong phạm vi gần → +10%/15%/20% sát thương. */
  partySynergyOf(id: string): number {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d || !d.partyKey) return 0;
    const distinct = new Set<number>([p.path]);
    const maxR = PARTY_BUFF_R * 2.5;
    this.room.state.players.forEach((q, qid) => {
      if (qid === id || q.dead) return;
      const qd = this.room.pdata.get(qid);
      if (qd?.partyKey === d.partyKey && Math.hypot(q.x - p.x, q.y - p.y) <= maxR) distinct.add(q.path);
    });
    return partySynergyBonus(distinct.size);
  }

  private packPathData(s: PathSession): PathDataV2 {
    return {
      twinUnlocked: s.twinUnlocked,
      spiritActive: s.spiritActive,
      honDaoRank: s.honDaoRank,
      honDaoKit: s.honDaoKit,
      armorTier: s.armorTier,
      armorTitle: s.armorTitle,
      mechaTier: s.mechaTier,
      mechaFrame: s.mechaFrame,
      evilHidden: s.evilHidden,
      seals: s.seals,
    };
  }

  private persistPathData(id: string, s: PathSession) {
    const d = this.room.pdata.get(id);
    if (!d || !s.charId) return;
    const snap = this.packPathData(s);
    const charId = s.charId;
    this.room.chain(d, () => store.savePlayerCharPathData(d.accountId, charId, snap));
  }

  /** Đối thủ PvP ngoài rừng hợp lệ theo đúng luật Chính–Tà Opt-in an toàn. */
  optInFoesOf(id: string): string[] {
    if (MAPS[this.room.state.mapId]?.kind === "town") return [];
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d || p.dead || p.pvpFlag === PVP_FLAG.PVE) return [];
    const pSafe = this.room.map.inSafe(p.x, p.y);
    if (pSafe) return [];
    const out: string[] = [];
    this.room.state.players.forEach((q, qid) => {
      if (qid === id || q.dead || q.pvpFlag === PVP_FLAG.PVE) return;
      const qd = this.room.pdata.get(qid);
      const sameParty = !!(d.partyKey && qd?.partyKey && d.partyKey === qd.partyKey);
      const qSafe = this.room.map.inSafe(q.x, q.y);
      if (matchOptInPvp(p.pvpFlag, q.pvpFlag, sameParty, qSafe)) out.push(qid);
    });
    return out;
  }

  handleMessage(c: Client, raw: unknown) {
    const id = c.sessionId;
    const s = this.sessions.get(id), p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!s || !p || !d) return;
    const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const op = typeof o.op === "string" ? o.op : "";

    if (op === "get") {
      this.sendPrivate(id);
      return;
    }

    if (op === "pvp") {
      const wantOn = !!o.on;
      if (s.path === "ta_hon") {
        this.room.log(id, "Tà Hồn Sư không thể bật cờ Hộ Đạo Sứ (cờ Truy Nã tự kích khi lộ Sát Khí cao).", "#ff90a8");
        return;
      }
      const inSafe = MAPS[this.room.state.mapId]?.kind === "town" || this.room.map.inSafe(p.x, p.y);
      if (!inSafe) {
        this.room.log(id, "Chỉ được bật/tắt cờ Hộ Đạo Sứ khi đứng trong Thành hoặc Vùng An Toàn.", "#ffd470");
        return;
      }
      if (s.pvpToggleCd > 0) {
        this.room.log(id, `Cần chờ ${Math.ceil(s.pvpToggleCd)} giây trước khi đổi trạng thái Hộ Đạo Sứ.`, "#ffd470");
        return;
      }
      p.pvpFlag = wantOn ? PVP_FLAG.GUARDIAN : PVP_FLAG.PVE;
      s.pvpToggleCd = PATH_RULES.pvpToggleCdSec;
      this.room.log(
        id,
        wantOn
          ? "Đã nhận Lệnh Hộ Đạo Sứ: bạn có thể giao chiến săn Tà Hồn Sư đang bị Truy Nã (thua không mất trang bị)."
          : "Đã tắt cờ Hộ Đạo Sứ: trở về trạng thái PvE hòa bình.",
        wantOn ? "#8fd0ff" : "#86e0b0",
      );
      this.sendPrivate(id);
      return;
    }

    if (p.dead || d.absorbing || d.travelling) return;

    if (op === "combo") {
      this.runCombo(id, s);
      this.syncPublic(id, s);
      this.sendPrivate(id);
      return;
    }

    if (op === "skill") {
      const slot = Number(o.slot);
      if (slot >= 1 && slot <= 4) {
        this.runSkill(id, s, slot as SkillSlot);
        if (d.fight < 8) {
          this.room.questEvent(id, { k: "switch" });
          this.room.questEvent(id, { k: "tienco" });
        }
        this.syncPublic(id, s);
        this.sendPrivate(id);
      }
      return;
    }

    if (op === "act") {
      const slot = o.slot === 1 || o.slot === 2 || o.slot === 3 ? o.slot : 0;
      if (!slot) return;
      if (s.actCd[slot - 1] > 0) {
        this.room.log(id, `Kỹ năng Con Đường đang hồi (${s.actCd[slot - 1].toFixed(1)}s).`, "#ffd470");
        return;
      }
      this.runAction(id, s, slot);
      // Tương thích Nhiệm vụ Tân thủ Bài 3 cho cả 6 Con Đường
      if (d.fight < 8) {
        this.room.questEvent(id, { k: "switch" });
        this.room.questEvent(id, { k: "tienco" });
      }
      this.syncPublic(id, s);
      this.sendPrivate(id);
      return;
    }

    if (op === "ult") {
      if (s.ultCd > 0) {
        this.room.log(id, `Siêu Trạng Thái đang hồi (${Math.ceil(s.ultCd)}s).`, "#ffd470");
        return;
      }
      this.runUltimate(c, s);
      this.syncPublic(id, s);
      this.sendPrivate(id);
      return;
    }

    if (op === "setArmorTitle" && s.path === "dau_khai") {
      const title = typeof o.title === "string" ? o.title.trim().replace(/[^\p{L}\p{N} ]/gu, "").slice(0, 24) : "";
      if (title.length < 1) { this.room.log(id, "Tên Đấu Khải cần 1–24 ký tự hợp lệ.", "#ffd470"); return; }
      s.armorTitle = title;
      this.persistPathData(id, s);
      this.room.log(id, `[Đấu Khải] Đã đặt tên Đấu Khải thành "${title}".`, "#ffd859");
      this.sendPrivate(id);
      return;
    }

    if (op === "setMechaFrame" && s.path === "co_giap") {
      const f = o.frame;
      if (typeof f !== "string" || !(MECHA_FRAMES as readonly string[]).includes(f)) return;
      s.mechaFrame = f as MechaFrameId;
      this.persistPathData(id, s);
      this.room.log(id, `[Cơ Giáp] Đã đổi khung Cơ Giáp sang chế độ: ${f}.`, "#ff5c7c");
      this.sendPrivate(id);
      return;
    }

    if (op === "upgrade") {
      this.handleUpgrade(id, s);
    }
  }

  /** Lệnh GM đổi Con Đường tức thì trong phòng để kiểm thử (không dùng cho người chơi thường). */
  gmSetPath(id: string, pathId: CultivationPathId): boolean {
    const s = this.sessions.get(id);
    if (!s) return false;
    s.path = pathId;
    s.ultT = 0; s.ultCd = 0; s.actCd = [0, 0, 0];
    s.comboStep = 0; s.comboT = 0; s.skillCds = [0, 0, 0, 0]; s.parryElapsed = 0;
    s.mechaActive = false; s.berserk = false; s.wanted = false;
    s.evilHidden = pathId === "ta_hon";
    this.syncPublic(id, s);
    this.sendPrivate(id);
    return true;
  }

  private handleUpgrade(id: string, s: PathSession) {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d) return;
    let nextStage = 0;
    let label = "";
    if (s.path === "dau_khai") { nextStage = s.armorTier + 1; label = `${nextStage} Tự Đấu Khải`; }
    else if (s.path === "co_giap") { nextStage = s.mechaTier + 1; label = MECHA_TIERS[nextStage]?.name ?? ""; }
    else if (s.path === "hon_dao") { nextStage = s.honDaoRank + 1; label = `Hồn Đạo Sư Cấp ${nextStage}`; }
    else if (s.path === "the_tu") { nextStage = s.seals + 1; label = `Phong Ấn Huyết Mạch Tầng ${nextStage}/18`; }
    else {
      this.room.log(id, "Con đường này đột phá qua Hồn Hoàn / Hồn Linh / Thôn Phệ trực tiếp trong trận.", "#9cd4ff");
      return;
    }
    const req = pathUpgradeReq(s.path, nextStage);
    if (!req) { this.room.log(id, "Con đường đã đạt bậc tối đa!", "#86e0b0"); return; }
    if (p.level < req.minLevel) {
      this.room.log(id, `Cần đạt cấp ${req.minLevel} để đột phá ${label}.`, "#ffd470");
      return;
    }
    if (d.honTe < req.honTe) {
      this.room.log(id, `Cần ${formatHonTe(req.honTe)} Hồn Tệ để đột phá ${label}.`, "#ffd470");
      return;
    }
    d.honTe -= req.honTe;
    d.bagDirty = true;
    if (s.path === "dau_khai") s.armorTier = nextStage as ArmorTier;
    else if (s.path === "co_giap") { s.mechaTier = nextStage as MechaTier; s.mechaHullMax = MECHA_TIERS[s.mechaTier].hull; }
    else if (s.path === "hon_dao") s.honDaoRank = nextStage;
    else if (s.path === "the_tu") s.seals = nextStage;
    this.syncPublic(id, s);
    this.persistPathData(id, s);
    this.room.sendBag(id, true);
    this.room.save(id);
    this.room.broadcast("fx", { k: "wave", x: p.x, y: p.y, r: 85, col: pathDefOf(s.path).color });
    this.room.log(id, `Đột phá thành công: ${label}! (-${formatHonTe(req.honTe)} Hồn Tệ)`, "#86e0b0");
    this.sendPrivate(id);
  }

  modifyOutgoingDamage(by: string, baseDmg: number): number {
    const s = this.sessions.get(by);
    if (!s || s.hitGuard) return baseDmg;
    let mult = 1;
    if (s.path === "hon_su") {
      s.res = Math.min(100, s.res + 5);
      if (s.ultT > 0) mult *= 1.22;
    } else if (s.path === "hon_dao") {
      const kit = HON_DAO_KITS[s.honDaoKit];
      mult *= kit.dmgMult;
      if (s.overheatT <= 0) {
        s.res = Math.max(0, Math.min(100, s.res + kit.heatDelta));
        s.overclock = s.res >= 70 && s.res <= 90;
        if (s.overclock) mult *= 1.25;
        else if (s.res >= 100) { s.overheatT = 3; s.overclock = false; }
      } else mult *= 0.75;
    } else if (s.path === "dau_khai") {
      s.res = Math.min(100, s.res + 6);
      if (s.halfFist) { s.halfFist = false; mult *= 1.3; }
      if (s.ultT > 0) mult *= (ARMOR_TIERS.find((x) => x.tier === s.armorTier)?.dmgMult ?? 1.22);
    } else if (s.path === "co_giap") {
      if (s.mechaActive) mult *= MECHA_TIERS[s.mechaTier].dmgMult;
      else s.res = Math.min(100, s.res + 12);
    } else if (s.path === "ta_hon") {
      mult *= 1 + s.evilStacks * 0.03;
      if (s.berserk) mult *= 1.4;
    } else if (s.path === "the_tu") {
      s.res = Math.min(100, s.res + 8);
      mult *= 1 + s.seals * 0.02;
      if (s.ultT > 0) mult *= 1.45;
    }
    // Vạn Đạo Cộng Hưởng: tổ đội đa con đường cộng +10%/15%/20% sát thương
    const syn = this.partySynergyOf(by);
    if (syn > 0) mult *= 1 + syn;
    return Math.max(1, Math.round(baseDmg * mult));
  }

  interceptIncomingDamage(id: string, dmg: number): number {
    const s = this.sessions.get(id);
    const p = this.room.state.players.get(id);
    if (!s || !p || dmg <= 0) return dmg;
    if (s.ejectInvT > 0) return 0;
    if (s.path === "the_tu" && s.parryT > 0) {
      const perfect = s.parryElapsed <= 0.45;
      s.parryT = 0;
      if (perfect) {
        s.perfectParryCount++;
        for (let i = 0; i < 4; i++) s.skillCds[i] = Math.max(0, s.skillCds[i] * 0.5);
      }
      s.res = Math.min(100, s.res + (perfect ? 50 : 35));
      const counter = Math.max(perfect ? 180 : 100, Math.round(dmg * (perfect ? 2.4 : 1.8)));
      this.aoe(id, p.x, p.y, perfect ? 115 : 90, counter, "#ffd147", true);
      this.emitPathFx(perfect ? "perfectParry" : "parry", {
        id, x: p.x, y: p.y, dmg: counter, perfect,
        sfx: perfect ? "perfect_parry" : "cue_parry",
        hitstopMs: perfect ? 95 : 55,
        shakeTier: perfect ? 3 : 2,
      });
      this.room.log(
        id,
        perfect
          ? `[Thể Tu] ★ Hoàn Mỹ Phản Chấn! Miễn 100% thương, hoàn 50% hồi chiêu & phản kích ${counter}.`
          : `[Thể Tu] Kim Cang Phản Chấn thành công! Giảm 80% thương & phản kích ${counter}.`,
        "#ffd147",
      );
      this.sendPrivate(id);
      return perfect ? 0 : Math.round(dmg * 0.2);
    }
    if (s.path === "co_giap" && s.mechaActive) {
      s.mechaHull = Math.max(0, s.mechaHull - dmg);
      if (s.mechaHull <= 0) this.triggerEject(id, s);
      this.sendPrivate(id);
      return 0;
    }
    if (s.path === "dau_khai" && (s.ultT > 0 || s.shieldT > 0)) {
      return Math.max(1, Math.round(dmg * (s.ultT > 0 ? 0.65 : 0.75)));
    }
    return dmg;
  }

  onKillBeast(by: string) {
    const s = this.sessions.get(by);
    if (!s || s.path !== "ta_hon") return;
    s.evilStacks = Math.min(10, s.evilStacks + 1);
    s.res = Math.min(100, s.res + 10);
    if (s.res >= 80 && !s.berserk) {
      s.berserk = true; s.wanted = true; s.evilHidden = false; s.ultT = 15;
      this.syncPublic(by, s);
      this.room.log(by, "[Tà Hồn] Tà Khí chạm ngưỡng Tâm Ma Bạo Tẩu — Lệnh Truy Nã đã kích hoạt!", "#ff4f79");
    }
    this.sendPrivate(by);
  }

  tick(dt: number) {
    for (const [id, s] of this.sessions) {
      const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
      if (!p || !d) continue;
      let pubDirty = false;
      if (s.ultT > 0) {
        s.ultT = Math.max(0, s.ultT - dt);
        if (s.ultT === 0) {
          if (s.path === "ta_hon") s.berserk = false;
          pubDirty = true;
        }
      }
      if (s.ultCd > 0) s.ultCd = Math.max(0, s.ultCd - dt);
      for (let i = 0; i < 3; i++) if (s.actCd[i] > 0) s.actCd[i] = Math.max(0, s.actCd[i] - dt);
      let cdActive = false;
      for (let i = 0; i < 4; i++) {
        if (s.skillCds[i] > 0) { s.skillCds[i] = Math.max(0, s.skillCds[i] - dt); cdActive = true; }
      }
      if (s.comboCd > 0) s.comboCd = Math.max(0, s.comboCd - dt);
      if (s.comboT > 0) {
        s.comboT = Math.max(0, s.comboT - dt);
        if (s.comboT === 0) s.comboStep = 0;
        cdActive = true;
      }
      if (s.pvpToggleCd > 0) s.pvpToggleCd = Math.max(0, s.pvpToggleCd - dt);
      if (s.overheatT > 0) s.overheatT = Math.max(0, s.overheatT - dt);
      if (s.parryT > 0) { s.parryElapsed += dt; s.parryT = Math.max(0, s.parryT - dt); }
      if (s.ejectCd > 0) s.ejectCd = Math.max(0, s.ejectCd - dt);
      if (s.ejectInvT > 0) s.ejectInvT = Math.max(0, s.ejectInvT - dt);
      if (s.shieldT > 0) s.shieldT = Math.max(0, s.shieldT - dt);

      // Hồn Sư v2: Hồn Linh đồng hành hỗ trợ khi ở ngoài vùng an toàn và đang giao chiến
      if (s.path === "hon_su" && s.spiritActive && d.fight < 6 && !p.dead) {
        s.spiritFireAcc += dt;
        if (s.spiritFireAcc >= 3.0) {
          s.spiritFireAcc = 0;
          const heal = Math.round(p.maxHp * 0.03);
          if (p.hp < p.maxHp) { d.hpF = Math.min(p.maxHp, d.hpF + heal); p.hp = Math.round(d.hpF); }
        }
      }
      // Hồn Đạo: tự tản nhiệt
      if (s.path === "hon_dao" && s.res > 0) {
        s.res = Math.max(0, s.res - (s.overheatT > 0 ? 20 : 8) * dt);
        s.overclock = s.overheatT <= 0 && s.res >= 70 && s.res <= 90;
      }
      // Cơ Giáp: tiêu hao lõi khi lái
      if (s.path === "co_giap" && s.mechaActive) {
        s.res = Math.max(0, s.res - 4 * dt);
        if (s.res <= 0) { this.triggerEject(id, s); pubDirty = true; }
      }
      // Tà Hồn: rút máu Tâm Ma
      if (s.path === "ta_hon" && s.berserk && !p.dead) {
        s.berserkTickAcc += dt;
        if (s.berserkTickAcc >= 1) {
          s.berserkTickAcc = 0;
          const drain = Math.max(10, Math.round(p.maxHp * 0.025));
          d.hpF = Math.max(1, d.hpF - drain);
          p.hp = Math.round(d.hpF);
        }
      }

      // Chính sách Tự Săn an toàn (PathAutoPolicy) khi người chơi bật Auto 1
      if (p.auto && !p.dead && !d.absorbing && !d.travelling) {
        const dec = decidePathAutoAction({
          path: s.path,
          level: p.level,
          res: s.res,
          hpPct: p.maxHp > 0 ? p.hp / p.maxHp : 1,
          inCombat: d.fight < 4,
          spiritActive: s.spiritActive,
          mechaActive: s.mechaActive,
          overheat: s.overheatT > 0,
          actCd: s.actCd,
          ultCd: s.ultCd,
        });
        if (dec?.kind === "act") {
          this.runAction(id, s, dec.slot);
          pubDirty = true;
        } else if (dec?.kind === "ult") {
          const client = this.room.clients.getById(id);
          if (client) { this.runUltimate(client, s); pubDirty = true; }
        }
      }

      if (pubDirty) this.syncPublic(id, s);
      s.syncAcc += dt;
      if (pubDirty || (s.syncAcc >= 0.5 && cdActive) || s.syncAcc >= 1.5) {
        s.syncAcc = 0;
        if (cdActive || s.ultT > 0 || s.mechaActive || s.berserk || s.overheatT > 0) this.sendPrivate(id);
      }
    }
  }

  /** Chuỗi Liên Kích 3 nhịp data-driven từ shared/pathSkills.ts (tôn trọng vùng an toàn & chống spam CD). */
  private runCombo(id: string, s: PathSession) {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d || s.comboCd > 0) return;
    const inSafe = MAPS[this.room.state.mapId]?.kind === "town" || this.room.map.inSafe(p.x, p.y);
    const mechaOn = s.path === "co_giap" && s.mechaActive;
    const combos = activeCombosOf(s.path, mechaOn);
    const nextStep = (s.comboStep >= 3 ? 1 : s.comboStep + 1) as 1 | 2 | 3;
    const def = combos[nextStep - 1];
    s.comboStep = nextStep;
    s.comboT = 2.4;
    s.comboCd = 0.28;

    let nx = d.dir.x || 1, ny = d.dir.y || 0;
    const nearBid = inSafe ? "" : this.nearestBeast(p.x, p.y, def.range + 24);
    if (nearBid) {
      const nb = this.room.state.beasts.get(nearBid);
      if (nb) {
        const vx = nb.x - p.x, vy = nb.y - p.y, L = Math.hypot(vx, vy) || 1;
        nx = vx / L; ny = vy / L;
      }
    } else {
      const L = Math.hypot(nx, ny) || 1;
      nx /= L; ny /= L;
    }

    const col = pathDefOf(s.path).color;
    let hitAny = false;
    if (!inSafe) {
      const dmg = this.modifyOutgoingDamage(id, Math.max(40, Math.round(d.atk * def.dmgMult)));
      const hitR = nextStep === 3 ? def.range + 16 : def.range;
      const minDot = Math.cos(((def.arcDeg * 0.5) * Math.PI) / 180);
      s.hitGuard = true;
      try {
        this.room.state.beasts.forEach((b, bid) => {
          if (b.hp <= 0) return;
          const vx = b.x - p.x, vy = b.y - p.y, dist = Math.hypot(vx, vy);
          if (dist > hitR) return;
          if (dist > 20 && def.arcDeg < 300 && (vx * nx + vy * ny) / dist < minDot) return;
          hitAny = true;
          this.room.damageBeast(bid, dmg, id, col);
          if (def.mark) this.addMark(bid, def.mark, 10);
          if (s.path === "hon_dao" && s.overclock) this.tryReaction(id, s, bid, "overclock", dmg);
        });
      } finally {
        s.hitGuard = false;
      }
      if (hitAny && def.resGain > 0 && s.path !== "hon_dao") s.res = Math.min(100, s.res + def.resGain);
    }

    this.emitPathFx("combo", {
      id, step: nextStep, name: def.name, vfx: def.vfx, sfx: def.sfx,
      hitstopMs: hitAny ? def.hitstopMs : 0,
      shakeTier: hitAny ? def.shakeTier : 0,
      x0: p.x, y0: p.y, x1: p.x + nx * Math.min(def.range, 92), y1: p.y + ny * Math.min(def.range, 92),
      arcDeg: def.arcDeg, range: def.range, col, anim: "attack",
    });
  }

  /** 4 Kỹ năng chủ động Q/E/C/V data-driven (tự đổi sang bộ Cơ Giáp khi lái Cơ Giáp, giữ nguyên anti-cheat). */
  private runSkill(id: string, s: PathSession, slot: SkillSlot) {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d) return;
    if (s.skillCds[slot - 1] > 0.05) {
      this.room.log(id, `Kỹ năng đang hồi (${s.skillCds[slot - 1].toFixed(1)}s).`, "#ffd470");
      return;
    }
    const mechaOn = s.path === "co_giap" && s.mechaActive;
    const sk: PathSkillDef = activeSkillsOf(s.path, mechaOn)[slot - 1];
    if (!sk) return;

    const inSafe = MAPS[this.room.state.mapId]?.kind === "town" || this.room.map.inSafe(p.x, p.y);
    // Anti-cheat Tà Hồn & kiểm tra cấp mở khóa Hồn Sư
    if (sk.id === "hs_e_twin_swap" && !s.twinUnlocked && p.level < PATH_RULES.twinUnlockLv) {
      this.room.log(id, `Song Sinh Võ Hồn mở khóa tại cấp ${PATH_RULES.twinUnlockLv}.`, "#ffd470");
      return;
    }
    if (sk.id === "hs_c_soul_spirit" && p.level < PATH_RULES.honLinhUnlockLv) {
      this.room.log(id, `Khế Ước Hồn Linh mở khóa tại cấp ${PATH_RULES.honLinhUnlockLv}.`, "#ffd470");
      return;
    }
    if (sk.id === "th_c_devour" && inSafe) {
      this.room.log(id, "[Tà Hồn] Không thể Thôn Phệ Tàn Hồn trong Thành / Vùng An Toàn.", "#ffd470");
      return;
    }
    if (s.path === "hon_dao" && s.overheatT > 0 && sk.kind !== "shield") {
      this.room.log(id, `[Hồn Đạo] Đang Quá Tải (${s.overheatT.toFixed(1)}s)! Dùng [C] Hộ Tráo để xả nhiệt.`, "#ff6b6b");
      return;
    }
    if (sk.kind === "eject" && (!s.mechaActive || s.ejectCd > 0)) return;

    s.skillCds[slot - 1] = sk.cdSec;
    if (sk.resCost > 0) s.res = Math.max(0, s.res - sk.resCost);
    if (sk.resGain > 0 && !inSafe) s.res = Math.min(100, s.res + sk.resGain);
    if (s.path === "hon_dao") {
      s.overclock = s.overheatT <= 0 && s.res >= 70 && s.res <= 90;
      if (s.res >= 100) { s.overheatT = 3; s.overclock = false; }
    }

    let nx = d.dir.x || 1, ny = d.dir.y || 0;
    const nearBid = inSafe ? "" : this.nearestBeast(p.x, p.y, Math.max(170, sk.range + 30));
    if (nearBid) {
      const nb = this.room.state.beasts.get(nearBid);
      if (nb) {
        const vx = nb.x - p.x, vy = nb.y - p.y, L = Math.hypot(vx, vy) || 1;
        nx = vx / L; ny = vy / L;
      }
    } else {
      const L = Math.hypot(nx, ny) || 1;
      nx /= L; ny /= L;
    }

    const dmg = sk.dmgMult > 0 ? this.modifyOutgoingDamage(id, Math.max(55, Math.round(d.atk * sk.dmgMult))) : 0;
    const x0 = p.x, y0 = p.y;
    let x1 = p.x + nx * Math.max(64, sk.range), y1 = p.y + ny * Math.max(64, sk.range);
    let afterimage = false;

    if (sk.id === "hs_c_soul_spirit") {
      s.spiritActive = !s.spiritActive;
      this.room.log(id, s.spiritActive ? "[Hồn Sư] Triệu hồi Hồn Linh đồng hành." : "[Hồn Sư] Thu hồi Hồn Linh.", "#7ef0ff");
    } else if (sk.id === "hd_q_kit_morph") {
      s.honDaoKit = ((s.honDaoKit + 1) % 4) as HonDaoKit;
    } else if (sk.kind === "shield") {
      d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.28));
      p.shield = Math.round(d.shield);
      s.shieldT = 4;
      if (s.path === "hon_dao") { s.res = Math.max(0, s.res - 25); s.overheatT = 0; s.overclock = s.res >= 70 && s.res <= 90; }
      if (s.path === "co_giap" && s.mechaActive) s.mechaHull = Math.min(s.mechaHullMax, s.mechaHull + Math.round(s.mechaHullMax * 0.25));
    } else if (sk.kind === "parry") {
      s.parryT = PATH_RULES.parryWindowSec;
      s.parryElapsed = 0;
    } else if (sk.kind === "eject") {
      this.triggerEject(id, s);
      return;
    } else if (sk.kind === "dash") {
      afterimage = true;
      let bx = p.x, by = p.y;
      const dist = sk.range || 110;
      for (let i = 1; i <= 8; i++) {
        const tx = p.x + nx * (dist * (i / 8)), ty = p.y + ny * (dist * (i / 8));
        if (this.room.map.standable(tx, ty)) { bx = tx; by = ty; }
        else break;
      }
      p.x = bx; p.y = by; p.seq = (p.seq + 1) >>> 0; p.seqT = 0;
      x1 = bx; y1 = by;
      if (sk.id === "dk_e_sky_dash") s.halfFist = true;
      if (sk.id === "th_e_shadow_step" && inSafe) {
        if (!(s.berserk || s.res >= 80 || (s.wanted && d.fight < 10))) {
          s.evilHidden = !s.evilHidden;
          if (s.evilHidden) { s.berserk = false; s.wanted = false; }
        }
      }
    }

    if (sk.id === "dk_q_half_fist") s.halfFist = true;
    if (sk.id === "th_c_devour") {
      s.evilHidden = false; s.evilStacks = Math.min(10, s.evilStacks + 1);
      const heal = Math.round(p.maxHp * 0.12);
      d.hpF = Math.min(p.maxHp, d.hpF + heal); p.hp = Math.round(d.hpF);
      if (s.res >= 80 && !s.berserk) { s.berserk = true; s.wanted = true; s.ultT = 15; }
    }
    if (sk.id === "th_v_calm_blast") {
      s.berserk = false; s.ultT = 0;
      if (s.res < 60) s.wanted = false;
    }

    if (!inSafe && dmg > 0) {
      const cx = sk.kind === "aoe" || sk.kind === "pull" || sk.kind === "shield" ? p.x : x1;
      const cy = sk.kind === "aoe" || sk.kind === "pull" || sk.kind === "shield" ? p.y : y1;
      const hitR = Math.max(78, sk.radius);
      s.hitGuard = true;
      try {
        this.room.state.beasts.forEach((b, bid) => {
          if (b.hp <= 0 || Math.hypot(b.x - cx, b.y - cy) > hitR) return;
          if (sk.kind === "pull") {
            const bd = this.room.bdata.get(bid);
            if (bd && !bd.rooted) {
              const tx = p.x + (b.x - p.x) * 0.4, ty = p.y + (b.y - p.y) * 0.4;
              if (this.room.map.standable(tx, ty)) { b.x = tx; b.y = ty; }
            }
          }
          this.room.damageBeast(bid, dmg, id, sk.color);
          if (sk.status === "stun") this.room.applyStatus(bid, { s: "stun", n: 1, secs: 1.2 }, id);
          if (sk.reaction) this.tryReaction(id, s, bid, sk.reaction, dmg);
          if (s.path === "hon_dao" && s.overclock) this.tryReaction(id, s, bid, "overclock", dmg);
          if (sk.status && sk.status !== "stun") this.addMark(bid, sk.status, 10);
        });
      } finally {
        s.hitGuard = false;
      }
    }

    this.emitPathFx("skill", {
      id, slot, skillId: sk.id, skillKind: sk.kind, name: sk.name,
      vfx: sk.vfx, sfx: sk.sfx, hitstopMs: sk.hitstopMs, shakeTier: sk.shakeTier,
      afterimage, x0, y0, x1, y1, radius: sk.radius, col: sk.color, anim: sk.anim,
    });
  }

  private tryReaction(by: string, s: PathSession, bid: string, triggerTag: string, baseDmg: number) {
    const marks = this.getMarks(bid);
    if (!marks.length) return;
    const rx = matchStatusReaction(new Set(marks), triggerTag);
    if (!rx) return;
    this.targetMarks.get(bid)?.delete(rx.requireMark);
    s.reactionCount++;
    const b = this.room.state.beasts.get(bid);
    if (!b) return;
    const bonus = Math.max(90, Math.round(baseDmg * rx.bonusMult));
    this.room.state.beasts.forEach((ob, obid) => {
      if (ob.hp > 0 && Math.hypot(ob.x - b.x, ob.y - b.y) <= rx.aoeRadius) {
        this.room.damageBeast(obid, bonus, by, rx.color);
      }
    });
    this.emitPathFx("reaction", {
      id: by, x: b.x, y: b.y, r: rx.aoeRadius, name: rx.name, dmg: bonus,
      col: rx.color, vfx: rx.vfx, sfx: "reaction_boom", hitstopMs: 65, shakeTier: 2,
    });
    this.room.log(by, `[Phản Ứng] ★ ${rx.name.toUpperCase()}! Nổ lan +${bonus} sát thương!`, rx.color);
  }

  private nearestBeast(x: number, y: number, maxR: number): string {
    let best = "", bestD = maxR;
    this.room.state.beasts.forEach((b, bid) => {
      if (b.hp <= 0) return;
      const dd = Math.hypot(b.x - x, b.y - y);
      if (dd < bestD) { bestD = dd; best = bid; }
    });
    return best;
  }

  private runAction(id: string, s: PathSession, slot: 1 | 2 | 3) {
    const p = this.room.state.players.get(id)!, d = this.room.pdata.get(id)!;
    if (s.path === "hon_su") {
      if (slot === 1) {
        if (!s.twinUnlocked && p.level < PATH_RULES.twinUnlockLv) {
          this.room.log(id, `Song Sinh Võ Hồn mở khóa tại cấp ${PATH_RULES.twinUnlockLv}.`, "#ffd470");
          return;
        }
        s.actCd[0] = 4;
        this.room.broadcast("fx", { k: "wave", x: p.x, y: p.y, r: 72, col: "#5ec8ff" });
        this.room.log(id, "[Hồn Sư] Hoán đổi Song Sinh Võ Hồn & bùng nổ Tiên Cơ!", "#5ec8ff");
      } else if (slot === 2) {
        if (p.level < PATH_RULES.honLinhUnlockLv) {
          this.room.log(id, `Khế Ước Hồn Linh mở khóa tại cấp ${PATH_RULES.honLinhUnlockLv}.`, "#ffd470");
          return;
        }
        s.actCd[1] = 3;
        s.spiritActive = !s.spiritActive;
        this.room.log(id, s.spiritActive ? "[Hồn Sư] Triệu hồi Hồn Linh đồng hành." : "[Hồn Sư] Thu hồi Hồn Linh.", "#7ef0ff");
      } else {
        s.actCd[2] = 10;
        this.aoe(id, p.x, p.y, 100, Math.max(80, Math.round(d.atk * 1.8)), "#5ec8ff");
      }
    } else if (s.path === "hon_dao") {
      if (slot === 1) { s.actCd[0] = 1.5; s.honDaoKit = ((s.honDaoKit + 1) % 4) as HonDaoKit; }
      else if (slot === 2) { s.actCd[1] = 12; s.res = Math.max(0, s.res - 22); d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.3)); p.shield = Math.round(d.shield); }
      else { s.actCd[2] = 14; this.aoe(id, p.x, p.y, 110, Math.max(90, Math.round(d.atk * 1.9)), "#d19cff"); }
    } else if (s.path === "dau_khai") {
      if (slot === 1) { s.actCd[0] = 6; s.halfFist = true; s.res = Math.min(100, s.res + 20); }
      else if (slot === 2) { s.actCd[1] = 10; s.shieldT = 4; d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.25)); p.shield = Math.round(d.shield); }
      else { s.actCd[2] = 8; s.res = Math.min(100, s.res + 15); }
    } else if (s.path === "co_giap") {
      if (slot === 1) { s.actCd[0] = 6; if (!s.mechaActive) s.res = Math.min(100, s.res + 25); else this.aoe(id, p.x, p.y, 130, Math.max(120, Math.round(d.atk * 2.4)), MECHA_TIERS[s.mechaTier].col); }
      else if (slot === 2 && s.mechaActive && s.ejectCd <= 0) { s.actCd[1] = PATH_RULES.ejectCdSec; this.triggerEject(id, s); }
      else { s.actCd[2] = 2; }
    } else if (s.path === "ta_hon") {
      if (slot === 1) {
        if (!s.evilHidden && (s.berserk || s.res >= 80 || (s.wanted && d.fight < 10))) {
          this.room.log(id, "[Tà Hồn] Đang giao chiến hoặc Tà Khí quá cao — không thể Ẩn Tà Khí để thoát Truy Nã!", "#ff7090");
          return;
        }
        s.actCd[0] = 5; s.evilHidden = !s.evilHidden;
        if (s.evilHidden) { s.berserk = false; s.wanted = false; }
      } else if (slot === 2) {
        const inSafe = MAPS[this.room.state.mapId]?.kind === "town" || this.room.map.inSafe(p.x, p.y);
        if (inSafe) {
          this.room.log(id, "[Tà Hồn] Không thể Thôn Phệ Tàn Hồn trong Thành / Vùng An Toàn.", "#ffd470");
          return;
        }
        s.actCd[1] = PATH_RULES.devourCdSec; s.evilHidden = false; s.evilStacks = Math.min(10, s.evilStacks + 1); s.res = Math.min(100, s.res + 20);
      } else { s.actCd[2] = 10; s.res = Math.max(0, s.res - 35); s.berserk = false; if (s.res < 60) s.wanted = false; }
    } else if (s.path === "the_tu") {
      if (slot === 1) { s.actCd[0] = PATH_RULES.parryCdSec; s.parryT = PATH_RULES.parryWindowSec; }
      else if (slot === 2) { s.actCd[1] = 8; s.res = Math.min(100, s.res + 25); }
      else { s.actCd[2] = 8; s.res = Math.max(0, s.res - 25); this.aoe(id, p.x, p.y, 90, Math.max(120, Math.round(d.atk * 2.5)), "#ffd147"); }
    }
  }

  private runUltimate(c: Client, s: PathSession) {
    const id = c.sessionId, p = this.room.state.players.get(id)!, d = this.room.pdata.get(id)!;
    const kit = combatKitOf(s.path);
    s.ultCd = PATH_RULES.ultCdSec;
    if (s.path === "co_giap") {
      const mt = MECHA_TIERS[s.mechaTier];
      s.mechaActive = true; s.mechaHullMax = mt.hull; s.mechaHull = mt.hull; s.res = 100; s.ultT = 20;
      this.aoe(id, p.x, p.y, 100, Math.max(120, Math.round(d.atk * 2.5)), mt.col, true);
      this.emitPathFx("ult", { id, x: p.x, y: p.y, col: mt.col, label: `TRIỆU HỒI ${mt.name.toUpperCase()}!`, sfx: kit.ult.sfx, hitstopMs: kit.ult.hitstopMs, shakeTier: kit.ult.shakeTier });
    } else if (s.path === "ta_hon") {
      s.berserk = true; s.wanted = true; s.evilHidden = false; s.ultT = 15; s.res = Math.max(85, s.res);
      this.emitPathFx("ult", { id, x: p.x, y: p.y, col: "#e83b5a", label: "TÂM MA BẠO TẨU · LỆNH TRUY NÃ!", sfx: kit.ult.sfx, hitstopMs: kit.ult.hitstopMs, shakeTier: kit.ult.shakeTier });
    } else {
      s.ultT = 12;
      this.aoe(id, p.x, p.y, 105, Math.max(100, Math.round(d.atk * 2.2)), pathDefOf(s.path).color);
      this.emitPathFx("ult", { id, x: p.x, y: p.y, col: kit.ult.color, label: kit.ult.name.toUpperCase(), sfx: kit.ult.sfx, hitstopMs: kit.ult.hitstopMs, shakeTier: kit.ult.shakeTier });
    }
  }

  private triggerEject(id: string, s: PathSession) {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    s.mechaActive = false; s.mechaHull = 0; s.ultT = 0; s.ejectCd = PATH_RULES.ejectCdSec; s.ejectInvT = PATH_RULES.ejectInvSec;
    if (p && d) {
      const dmg = Math.max(160, Math.round(d.atk * 3.5));
      this.aoe(id, p.x, p.y, 120, dmg, "#ff5c7c", true);
      this.emitPathFx("eject", { id, x: p.x, y: p.y, col: "#ff5c7c", dmg, sfx: "ult_eject", hitstopMs: 95, shakeTier: 3 });
    }
    this.syncPublic(id, s);
  }

  private aoe(by: string, x: number, y: number, r: number, dmg: number, col: string, stun = false) {
    const s = this.sessions.get(by);
    const p = this.room.state.players.get(by);
    if (p && (MAPS[this.room.state.mapId]?.kind === "town" || this.room.map.inSafe(p.x, p.y))) return;
    this.room.broadcast("fx", { k: "wave", x, y, r, col });
    if (s) s.hitGuard = true;
    try {
      this.room.state.beasts.forEach((b, bid) => {
        if (Math.hypot(b.x - x, b.y - y) <= r) {
          this.room.damageBeast(bid, dmg, by, col);
          if (stun) this.room.applyStatus(bid, { s: "stun", n: 1, secs: 1.2 }, by);
        }
      });
    } finally {
      if (s) s.hitGuard = false;
    }
  }
}
