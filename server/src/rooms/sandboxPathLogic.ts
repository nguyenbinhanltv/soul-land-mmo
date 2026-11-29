// Logic Server-Authoritative cho Prototype Giai đoạn A: 6 Con Đường Tu Luyện + Giới tính Nam/Nữ trong Phòng Tập Dev.
// Chạy hoàn toàn trong RAM của SandboxRoom, không đụng DB sản phẩm và không làm thay đổi MapRoom.
import type { Client } from "colyseus";
import type { MapRoom } from "./MapRoom.ts";
import {
  ARMOR_TIERS, BLOODLINES, HON_DAO_KITS, MECHA_TIERS,
  createInitialPathState, isPathId, pathDefOf,
  type ArmorTier, type BloodlineId, type CultivationPathId, type GenderId,
  type HonDaoKit, type MechaTier, type PathProtoState,
} from "../../../shared/sandboxPaths.ts";
import {
  activeCombosOf, activeSkillsOf, combatKitOf, matchStatusReaction,
  type PathSkillDef, type SkillSlot,
} from "../../../shared/pathSkills.ts";
import { VOHON, vohonIndex } from "../../../shared/data.ts";

export interface PathRuntime extends PathProtoState {
  syncAcc: number;
  spiritFireAcc: number;
  turretFireAcc: number;
  berserkTickAcc: number;
  dashBuffT: number;
  shieldBuffT: number;
  ultHitGuard: boolean;
  comboCd: number;
  parryElapsed: number;
  lastSkillTag: { id: string; name: string };
}

const PATH_OUTFIT: Record<CultivationPathId, { hairCol: number; outfitCol: number; hairM: number; hairF: number }> = {
  hon_su: { hairCol: 1, outfitCol: 2, hairM: 1, hairF: 4 },
  hon_dao: { hairCol: 3, outfitCol: 5, hairM: 2, hairF: 5 },
  dau_khai: { hairCol: 4, outfitCol: 4, hairM: 0, hairF: 3 },
  co_giap: { hairCol: 0, outfitCol: 3, hairM: 2, hairF: 4 },
  ta_hon: { hairCol: 5, outfitCol: 0, hairM: 3, hairF: 5 },
  the_tu: { hairCol: 2, outfitCol: 1, hairM: 1, hairF: 3 },
};

export class SandboxPathEngine {
  private states = new Map<string, PathRuntime>();
  private targetMarks = new Map<string, Map<string, number>>();
  /** Callback kiểm tra cờ không hồi chiêu / vô hạn tài nguyên của SandboxRoom. */
  isNoCd: (id: string) => boolean = () => false;

  constructor(private room: MapRoom) {}

  getMarks(bid: string): string[] {
    const m = this.targetMarks.get(bid);
    if (!m) return [];
    const now = Date.now();
    const out: string[] = [];
    for (const [k, exp] of m) {
      if (exp > now) out.push(k);
      else m.delete(k);
    }
    return out;
  }

  addMark(bid: string, mark: string, secs = 10) {
    let m = this.targetMarks.get(bid);
    if (!m) { m = new Map(); this.targetMarks.set(bid, m); }
    m.set(mark, Date.now() + secs * 1000);
  }

  getLastSkillTag(id: string): { id: string; name: string } {
    return this.states.get(id)?.lastSkillTag ?? { id: "basic", name: "Đánh thường" };
  }

  ensure(id: string): PathRuntime {
    let st = this.states.get(id);
    if (!st) {
      const p = this.room.state.players.get(id);
      st = {
        ...createInitialPathState(p?.x ?? 0, p?.y ?? 0),
        syncAcc: 0,
        spiritFireAcc: 0,
        turretFireAcc: 0,
        berserkTickAcc: 0,
        dashBuffT: 0,
        shieldBuffT: 0,
        ultHitGuard: false,
        comboCd: 0,
        parryElapsed: 0,
        lastSkillTag: { id: "basic", name: "Đánh thường" },
      };
      this.states.set(id, st);
    }
    return st;
  }

  get(id: string): PathRuntime | undefined {
    return this.states.get(id);
  }

  delete(id: string) {
    this.states.delete(id);
  }

  snapshot(id: string): PathProtoState {
    const s = this.ensure(id);
    return {
      gender: s.gender,
      path: s.path,
      res: Math.round(s.res),
      resMax: s.resMax,
      ultT: +s.ultT.toFixed(1),
      ultMax: s.ultMax,
      twinSlot: s.twinSlot,
      twinVohon: s.twinVohon,
      spiritActive: s.spiritActive,
      spiritX: Math.round(s.spiritX),
      spiritY: Math.round(s.spiritY),
      honDaoKit: s.honDaoKit,
      overheatT: +s.overheatT.toFixed(1),
      overclock: s.overclock,
      turretT: +s.turretT.toFixed(1),
      turretX: Math.round(s.turretX),
      turretY: Math.round(s.turretY),
      armorTier: s.armorTier,
      armorTitle: s.armorTitle,
      halfFistReady: s.halfFistReady,
      mechaTier: s.mechaTier,
      mechaActive: s.mechaActive,
      mechaHull: Math.round(s.mechaHull),
      mechaHullMax: s.mechaHullMax,
      ejectInvT: +s.ejectInvT.toFixed(1),
      evilHidden: s.evilHidden,
      evilStacks: s.evilStacks,
      wanted: s.wanted,
      berserk: s.berserk,
      devourXpBonus: s.devourXpBonus,
      bloodline: s.bloodline,
      seals: s.seals,
      parryT: +s.parryT.toFixed(1),
      parryCount: s.parryCount,
      comboStep: s.comboStep,
      comboT: +s.comboT.toFixed(1),
      skillCds: [
        +s.skillCds[0].toFixed(1),
        +s.skillCds[1].toFixed(1),
        +s.skillCds[2].toFixed(1),
        +s.skillCds[3].toFixed(1),
      ],
      ultCd: +s.ultCd.toFixed(1),
      perfectParryCount: s.perfectParryCount,
      reactionCount: s.reactionCount,
    };
  }

  sendState(id: string) {
    this.room.clients.getById(id)?.send("sandbox", { k: "pathState", state: this.snapshot(id) });
  }

  private emitFx(kind: string, payload: Record<string, unknown>) {
    this.room.broadcast("sandbox", { k: "pathFx", kind, ...payload });
  }

  private applyGenderAndLook(id: string, st: PathRuntime) {
    const p = this.room.state.players.get(id);
    if (!p) return;
    const look = PATH_OUTFIT[st.path];
    p.sex = st.gender === "female" ? 1 : 0;
    p.hair = st.gender === "female" ? look.hairF : look.hairM;
    p.hairCol = look.hairCol;
    p.outfitCol = look.outfitCol;
    // Xóa chuỗi LPC cố định để bộ preset Nam/Nữ phản ánh ngay tức thì (sẵn sàng cắm Custom Concept Rig v2)
    p.lpc = "";
  }

  setGender(id: string, gender: GenderId) {
    const st = this.ensure(id);
    st.gender = gender;
    this.applyGenderAndLook(id, st);
    this.room.log(id, `[V2] Đã đổi giới tính nhân vật sang: ${gender === "female" ? "Nữ (♀)" : "Nam (♂)"}.`, "#9fd8ff");
    this.sendState(id);
  }

  async setPath(id: string, path: CultivationPathId, switchVohonFn?: (code: string) => Promise<void>) {
    const st = this.ensure(id);
    const def = pathDefOf(path);
    st.path = path;
    st.ultT = 0;
    st.overheatT = 0;
    st.overclock = false;
    st.turretT = 0;
    st.halfFistReady = false;
    st.mechaActive = false;
    st.mechaHull = 0;
    st.ejectInvT = 0;
    st.parryT = 0;
    st.parryElapsed = 0;
    st.comboStep = 0;
    st.comboT = 0;
    st.skillCds = [0, 0, 0, 0];
    st.ultCd = 0;
    st.berserk = false;
    st.wanted = false;
    st.evilHidden = false;
    st.evilStacks = path === "ta_hon" ? 2 : 0;
    st.res = path === "hon_dao" ? 40 : path === "ta_hon" ? 35 : 70;
    st.twinSlot = 0;
    st.twinVohon = def.twinVohon ?? "hao_thien_chuy";
    st.spiritActive = path === "hon_su";
    const p = this.room.state.players.get(id);
    if (p) { st.spiritX = p.x - 24; st.spiritY = p.y - 14; }
    if (switchVohonFn) await switchVohonFn(def.defaultVohon);
    this.applyGenderAndLook(id, st);
    this.room.log(id, `[V2] Chuyển Con Đường Tu Luyện: ${def.name} (${def.era}).`, def.color);
    this.emitFx("pathSwitch", { id, path, col: def.color, x: p?.x ?? 0, y: p?.y ?? 0 });
    this.sendState(id);
  }

  /** Điều chỉnh sát thương đầu ra dựa trên cơ chế đặc trưng của 6 con đường (tránh đệ quy bằng ultHitGuard). */
  modifyOutgoingDamage(by: string, baseDmg: number): { dmg: number; tag?: string; col?: string } {
    const st = this.states.get(by);
    if (!st || st.ultHitGuard) return { dmg: baseDmg };
    let mult = 1;
    let tag: string | undefined;
    let col: string | undefined;

    if (st.path === "hon_su") {
      st.res = Math.min(100, st.res + 6);
      if (st.ultT > 0) { mult *= 1.25; tag = "LĨNH VỰC"; col = "#5ec8ff"; }
    } else if (st.path === "hon_dao") {
      const kit = HON_DAO_KITS[st.honDaoKit];
      mult *= kit.dmgMult;
      if (st.overheatT <= 0) {
        st.res = Math.max(0, Math.min(100, st.res + kit.heatDelta));
        st.overclock = st.res >= 70 && st.res <= 90;
        if (st.overclock) {
          mult *= 1.28;
          tag = "QUÁ ÁP +28%";
          col = "#ffd452";
        } else if (st.res >= 100) {
          this.triggerOverheat(by, st);
        }
      } else {
        mult *= 0.72;
        tag = "QUÁ TẢI";
        col = "#ff6b6b";
      }
    } else if (st.path === "dau_khai") {
      st.res = Math.min(100, st.res + 7);
      if (st.halfFistReady) {
        st.halfFistReady = false;
        mult *= 1.35;
        tag = "BÁN KHẢI QUYỀN";
        col = "#c9a6ff";
      }
      if (st.ultT > 0) {
        const tier = ARMOR_TIERS.find((x) => x.tier === st.armorTier) ?? ARMOR_TIERS[3];
        mult *= tier.dmgMult;
        tag = `${tier.tier} TỰ ĐẤU KHẢI`;
        col = tier.col;
      }
    } else if (st.path === "co_giap") {
      if (st.mechaActive) {
        const mt = MECHA_TIERS[st.mechaTier];
        mult *= mt.dmgMult;
        tag = mt.name;
        col = mt.col;
      } else {
        st.res = Math.min(100, st.res + 14);
      }
    } else if (st.path === "ta_hon") {
      mult *= 1 + st.evilStacks * 0.04;
      st.res = Math.min(100, st.res + 4);
      if (st.res >= 80 && !st.berserk) this.enterBerserk(by, st);
      if (st.berserk) {
        mult *= 1.45;
        tag = "MA HÓA +45%";
        col = "#ff3b6b";
        // Hút máu 22%
        const p = this.room.state.players.get(by), d = this.room.pdata.get(by);
        if (p && d && !p.dead) {
          const heal = Math.min(Math.round(p.maxHp * 0.08), Math.max(25, Math.round(baseDmg * 0.22)));
          d.hpF = Math.min(p.maxHp, d.hpF + heal);
          p.hp = Math.round(d.hpF);
        }
      }
    } else if (st.path === "the_tu") {
      st.res = Math.min(100, st.res + 10);
      mult *= 1 + st.seals * 0.025;
      if (st.ultT > 0) {
        mult *= 1.5;
        tag = "LONG THẦN BIẾN";
        col = "#ffd147";
      }
    }

    return { dmg: Math.max(1, Math.round(baseDmg * mult)), tag, col };
  }

  /** Xử lý sát thương đánh vào người chơi (Parry Thể Tu, Hull & Eject Cơ Giáp, Khiên Đấu Khải/Hồn Đạo). */
  interceptIncomingDamage(id: string, dmg: number): { dmg: number; blocked: boolean } {
    const st = this.states.get(id);
    const p = this.room.state.players.get(id);
    if (!st || !p || dmg <= 0) return { dmg, blocked: false };

    // Miễn thương sau Eject Cơ Giáp
    if (st.ejectInvT > 0) {
      this.emitFx("text", { x: p.x, y: p.y - 26, text: "MIỄN THƯƠNG EJECT!", col: "#7ef0ff" });
      return { dmg: 0, blocked: true };
    }

    // Thể Tu: Kim Cang Phản Chấn — 0.4s đầu là HOÀN MỸ PHẢN CHẤN (100% miễn thương + giảm 50% CD + slow-mo)
    if (st.path === "the_tu" && st.parryT > 0) {
      const perfect = st.parryElapsed <= 0.45;
      st.parryT = 0;
      st.parryCount++;
      if (perfect) {
        st.perfectParryCount++;
        for (let i = 0; i < 4; i++) st.skillCds[i] = Math.max(0, st.skillCds[i] * 0.5);
      }
      st.res = Math.min(100, st.res + (perfect ? 55 : 40));
      const reduced = perfect ? 0 : Math.round(dmg * 0.2);
      const counterDmg = Math.max(perfect ? 2600 : 1500, Math.round(dmg * (perfect ? 3.2 : 2.4) * (1 + st.seals * 0.04)));
      st.lastSkillTag = { id: perfect ? "perfect_parry" : "parry", name: perfect ? "Hoàn Mỹ Phản Chấn" : "Kim Cang Phản Chấn" };
      this.aoeDamage(id, p.x, p.y, perfect ? 128 : 96, counterDmg, "#ffd147", true);
      this.emitFx(perfect ? "perfectParry" : "parry", {
        id, x: p.x, y: p.y, dmg: counterDmg, perfect,
        sfx: perfect ? "perfect_parry" : "cue_parry",
        hitstopMs: perfect ? 95 : 55,
        shakeTier: perfect ? 3 : 2,
      });
      this.room.log(
        id,
        perfect
          ? `[Thể Tu] ★ HOÀN MỸ PHẢN CHẤN! Miễn 100% sát thương, hoàn 50% hồi chiêu & phản kích ${counterDmg}!`
          : `[Thể Tu] KIM CANG PHẢN CHẤN! Giảm 80% sát thương, choáng ngược & phản kích ${counterDmg}!`,
        "#ffd147",
      );
      this.sendState(id);
      return { dmg: reduced, blocked: true };
    }

    // Thể Tu bình thường chịu đòn vẫn tăng Khí Huyết
    if (st.path === "the_tu") {
      st.res = Math.min(100, st.res + 12);
    }

    // Cơ Giáp Sư: Giáp Hull hấp thụ toàn bộ sát thương trước máu Phi Công; vỡ Hull tự Eject nổ lõi!
    if (st.path === "co_giap" && st.mechaActive) {
      st.mechaHull = Math.max(0, st.mechaHull - dmg);
      this.emitFx("text", { x: p.x, y: p.y - 34, text: `HULL -${dmg}`, col: MECHA_TIERS[st.mechaTier].col });
      if (st.mechaHull <= 0) {
        this.triggerMechaEject(id, st, "Độ bền Cơ Giáp về 0 — TỰ ĐỘNG THOÁT HIỂM (EJECT)!");
      } else {
        this.sendState(id);
      }
      return { dmg: 0, blocked: true };
    }

    // Đấu Khải Sư: giảm 40% sát thương khi Toàn Thân Đấu Khải hoặc 30% khi Bán Khải Khiên
    if (st.path === "dau_khai") {
      const cut = st.ultT > 0 ? 0.6 : st.shieldBuffT > 0 ? 0.7 : 1;
      if (cut < 1) return { dmg: Math.max(1, Math.round(dmg * cut)), blocked: false };
    }

    return { dmg, blocked: false };
  }

  onKillBeast(by: string) {
    const st = this.states.get(by);
    if (!st) return;
    if (st.path === "ta_hon") {
      st.evilStacks = Math.min(10, st.evilStacks + 1);
      st.res = Math.min(100, st.res + 12);
      st.devourXpBonus += 750;
      if (st.res >= 80 && !st.berserk) this.enterBerserk(by, st);
      this.sendState(by);
    }
  }

  tick(dt: number) {
    for (const [id, st] of this.states) {
      const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
      if (!p || !d) continue;
      let dirty = false;

      if (st.ultT > 0) {
        st.ultT = Math.max(0, st.ultT - dt);
        if (st.ultT === 0) {
          if (st.path === "ta_hon") st.berserk = false;
          dirty = true;
        }
      }
      if (st.overheatT > 0) { st.overheatT = Math.max(0, st.overheatT - dt); dirty = true; }
      if (st.parryT > 0) {
        st.parryElapsed += dt;
        st.parryT = Math.max(0, st.parryT - dt);
        dirty = true;
      }
      if (st.ejectInvT > 0) { st.ejectInvT = Math.max(0, st.ejectInvT - dt); dirty = true; }
      if (st.dashBuffT > 0) st.dashBuffT = Math.max(0, st.dashBuffT - dt);
      if (st.shieldBuffT > 0) st.shieldBuffT = Math.max(0, st.shieldBuffT - dt);
      if (st.comboCd > 0) st.comboCd = Math.max(0, st.comboCd - dt);
      if (st.comboT > 0) {
        st.comboT = Math.max(0, st.comboT - dt);
        if (st.comboT === 0 && st.comboStep !== 0) { st.comboStep = 0; dirty = true; }
      }
      if (st.ultCd > 0) { st.ultCd = Math.max(0, st.ultCd - dt); dirty = true; }
      const noCd = this.isNoCd(id);
      for (let i = 0; i < 4; i++) {
        if (st.skillCds[i] > 0) {
          st.skillCds[i] = noCd ? 0 : Math.max(0, st.skillCds[i] - dt);
          dirty = true;
        }
      }

      // 1. Hồn Sư Truyền Thống: Hồn Linh bay theo & bắn hỗ trợ mỗi 2.2s
      if (st.path === "hon_su" && st.spiritActive) {
        const t = Date.now() / 650;
        const tx = p.x + Math.cos(t) * 26;
        const ty = p.y + Math.sin(t) * 18 - 6;
        st.spiritX += (tx - st.spiritX) * Math.min(1, dt * 8);
        st.spiritY += (ty - st.spiritY) * Math.min(1, dt * 8);
        st.spiritFireAcc += dt;
        if (st.spiritFireAcc >= 2.2) {
          st.spiritFireAcc = 0;
          const bid = this.nearestBeast(st.spiritX, st.spiritY, 175);
          if (bid) {
            const b = this.room.state.beasts.get(bid)!;
            const dmg = Math.max(320, Math.round(d.atk * 1.4));
            this.safeDamageBeast(bid, dmg, id, "#7ef0ff");
            this.emitFx("beam", { x0: st.spiritX, y0: st.spiritY, x1: b.x, y1: b.y, col: "#7ef0ff", w: 2 });
            if (p.hp < p.maxHp) {
              const heal = Math.round(p.maxHp * 0.04);
              d.hpF = Math.min(p.maxHp, d.hpF + heal);
              p.hp = Math.round(d.hpF);
            }
          }
        }
      }

      // 2. Hồn Đạo Sư: tự tản nhiệt + Pháo Đài Tự Động bắn mỗi 1.1s
      if (st.path === "hon_dao") {
        if (st.res > 0) {
          const cool = st.overheatT > 0 ? 22 : st.honDaoKit === 0 ? 11 : 6.5;
          st.res = Math.max(0, st.res - cool * dt);
          st.overclock = st.overheatT <= 0 && st.res >= 70 && st.res <= 90;
        }
        if (st.turretT > 0) {
          st.turretT = Math.max(0, st.turretT - dt);
          st.turretFireAcc += dt;
          if (st.turretFireAcc >= 1.1) {
            st.turretFireAcc = 0;
            const bid = this.nearestBeast(st.turretX, st.turretY, 195);
            if (bid) {
              const b = this.room.state.beasts.get(bid)!;
              const dmg = Math.max(420, Math.round(d.atk * 1.35 * (st.overclock ? 1.28 : 1)));
              this.safeDamageBeast(bid, dmg, id, "#d19cff");
              this.emitFx("beam", { x0: st.turretX, y0: st.turretY - 12, x1: b.x, y1: b.y, col: "#d19cff", w: 2.5 });
            }
          }
          dirty = true;
        }
      }

      // 4. Cơ Giáp Sư: tiêu hao dần Năng Lượng Hạch Tâm khi đang lái Cơ Giáp
      if (st.path === "co_giap" && st.mechaActive) {
        st.res = Math.max(0, st.res - 4.2 * dt);
        if (st.res <= 0) {
          this.triggerMechaEject(id, st, "Cạn Năng Lượng Hạch Tâm — Cơ Giáp tự tách rời!");
          dirty = true;
        }
      }

      // 5. Tà Hồn Sư: Tâm Ma Bạo Tẩu rút 2.5% HP mỗi giây
      if (st.path === "ta_hon" && st.berserk && !p.dead) {
        st.berserkTickAcc += dt;
        if (st.berserkTickAcc >= 1) {
          st.berserkTickAcc = 0;
          const drain = Math.max(20, Math.round(p.maxHp * 0.025));
          d.hpF = Math.max(1, d.hpF - drain);
          p.hp = Math.round(d.hpF);
          this.emitFx("text", { x: p.x, y: p.y - 26, text: `TÂM MA -${drain}`, col: "#ff4f79" });
          dirty = true;
        }
      }

      st.syncAcc += dt;
      if (dirty || st.syncAcc >= 0.25) {
        st.syncAcc = 0;
        this.sendState(id);
      }
    }
  }

  /** Xử lý mọi lệnh điều khiển 6 Con Đường gửi từ client (`sandbox { op: "path..." }`). */
  async handleCommand(
    c: Client,
    op: string,
    o: Record<string, unknown>,
    switchVohonFn: (code: string) => Promise<void>,
  ): Promise<boolean> {
    const id = c.sessionId;
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d) return false;
    const st = this.ensure(id);

    if (op === "pathGender") {
      this.setGender(id, o.gender === "female" ? "female" : "male");
      return true;
    }

    if (op === "pathSelect") {
      if (isPathId(o.path)) await this.setPath(id, o.path, switchVohonFn);
      return true;
    }

    if (op === "pathFill") {
      st.res = st.path === "hon_dao" ? 80 : 100;
      st.overheatT = 0;
      st.overclock = st.path === "hon_dao";
      this.room.log(id, `[V2] Đã nạp đầy tài nguyên ${pathDefOf(st.path).resourceName}.`, pathDefOf(st.path).color);
      this.sendState(id);
      return true;
    }

    if (op === "pathConfig") {
      if (typeof o.armorTier === "number" && [1, 2, 3, 4].includes(o.armorTier)) {
        st.armorTier = o.armorTier as ArmorTier;
        const t = ARMOR_TIERS.find((x) => x.tier === st.armorTier)!;
        if (!o.armorTitle) st.armorTitle = t.defaultTitle;
      }
      if (typeof o.armorTitle === "string" && o.armorTitle.trim()) {
        st.armorTitle = o.armorTitle.trim().slice(0, 24);
      }
      if (typeof o.mechaTier === "number" && [0, 1, 2, 3].includes(o.mechaTier)) {
        st.mechaTier = o.mechaTier as MechaTier;
        st.mechaHullMax = MECHA_TIERS[st.mechaTier].hull;
        if (st.mechaActive) st.mechaHull = st.mechaHullMax;
      }
      if (typeof o.bloodline === "string" && BLOODLINES.some((b) => b.id === o.bloodline)) {
        st.bloodline = o.bloodline as BloodlineId;
      }
      if (typeof o.seals === "number" && Number.isFinite(o.seals)) {
        st.seals = Math.max(1, Math.min(18, Math.round(o.seals)));
      }
      if (typeof o.twinVohon === "string" && vohonIndex(o.twinVohon) >= 0) {
        st.twinVohon = o.twinVohon;
      }
      this.sendState(id);
      return true;
    }

    if (op === "pathSimHit") {
      const dmg = typeof o.dmg === "number" && Number.isFinite(o.dmg) ? Math.max(100, Math.min(50000, Math.round(o.dmg))) : 2200;
      this.room.log(id, `[Test] Giả lập đòn Boss đánh ${dmg} sát thương vào bạn!`, "#ff9a5c");
      this.room.hurtPlayer(id, dmg, {});
      this.sendState(id);
      return true;
    }

    if (op === "pathUlt") {
      this.triggerUltimate(c, st);
      return true;
    }

    if (op === "pathCombo") {
      this.executeCombo(c, st);
      return true;
    }

    if (op === "pathSkill") {
      const slot = Number(o.slot);
      if (slot >= 1 && slot <= 4) {
        await this.executeSkill(c, st, slot as SkillSlot, switchVohonFn);
      }
      return true;
    }

    if (op === "pathAct") {
      const act = typeof o.act === "string" ? o.act : "";
      await this.triggerAction(c, st, act, switchVohonFn);
      return true;
    }

    return false;
  }

  /** Thực thi đòn đánh thường 3 nhịp Combo (data-driven từ shared/pathSkills.ts). */
  private executeCombo(c: Client, st: PathRuntime) {
    const id = c.sessionId;
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d || st.comboCd > 0) return;

    const mechaOn = st.path === "co_giap" && st.mechaActive;
    const combos = activeCombosOf(st.path, mechaOn);
    const nextStep = (st.comboStep >= 3 ? 1 : st.comboStep + 1) as 1 | 2 | 3;
    const def = combos[nextStep - 1];
    st.comboStep = nextStep;
    st.comboT = 2.4;
    st.comboCd = 0.24;

    // Hướng đánh: ưu tiên khóa mục tiêu gần nhất trong tầm, không có thì theo hướng mặt
    const nearBid = this.nearestBeast(p.x, p.y, def.range + 28);
    let nx = d.dir.x || 1, ny = d.dir.y || 0;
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

    const pathDef = pathDefOf(st.path);
    const baseDmg = Math.max(240, Math.round(d.atk * def.dmgMult));
    const mod = this.modifyOutgoingDamage(id, baseDmg);
    st.lastSkillTag = { id: `combo_${nextStep}`, name: `Liên Kích ${nextStep} · ${def.name}` };

    // Đánh trúng mục tiêu trong hình quạt phía trước (hoặc vòng tròn cho đòn 3)
    let hitAny = false;
    const hitR = nextStep === 3 ? def.range + 20 : def.range;
    const minDot = Math.cos(((def.arcDeg * 0.5) * Math.PI) / 180);
    this.room.state.beasts.forEach((b, bid) => {
      if (b.hp <= 0) return;
      const vx = b.x - p.x, vy = b.y - p.y, dist = Math.hypot(vx, vy);
      if (dist > hitR) return;
      if (dist > 20 && def.arcDeg < 300) {
        const dot = (vx * nx + vy * ny) / dist;
        if (dot < minDot) return;
      }
      hitAny = true;
      this.safeDamageBeast(bid, mod.dmg, id, mod.col ?? pathDef.color);
      if (def.mark) this.addMark(bid, def.mark, 10);
      if (st.path === "hon_dao" && st.overclock) this.tryReaction(id, st, bid, "overclock", mod.dmg);
    });

    if (def.resGain > 0 && st.path !== "hon_dao") {
      st.res = Math.min(100, st.res + def.resGain);
    }

    const x1 = p.x + nx * Math.min(def.range, 96);
    const y1 = p.y + ny * Math.min(def.range, 96);
    this.emitFx("combo", {
      id,
      step: nextStep,
      name: def.name,
      vfx: def.vfx,
      sfx: def.sfx,
      hitstopMs: hitAny ? def.hitstopMs : 0,
      shakeTier: hitAny ? def.shakeTier : 0,
      x0: p.x, y0: p.y, x1, y1,
      arcDeg: def.arcDeg,
      range: def.range,
      col: mod.col ?? pathDef.color,
      anim: "attack",
    });
    this.sendState(id);
  }

  /** Thực thi 1 trong 4 kỹ năng chủ động Q/E/C/V (tự chuyển bộ Cơ Giáp khi đang lái Cơ Giáp). */
  private async executeSkill(
    c: Client,
    st: PathRuntime,
    slot: SkillSlot,
    switchVohonFn: (code: string) => Promise<void>,
  ) {
    const id = c.sessionId;
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d) return;

    const mechaOn = st.path === "co_giap" && st.mechaActive;
    const skills = activeSkillsOf(st.path, mechaOn);
    const sk: PathSkillDef = skills[slot - 1];
    if (!sk) return;

    const noCd = this.isNoCd(id);
    if (!noCd && st.skillCds[slot - 1] > 0.05) {
      this.emitFx("text", { x: p.x, y: p.y - 26, text: `${sk.shortName} hồi ${st.skillCds[slot - 1].toFixed(1)}s`, col: "#b5c6dd" });
      return;
    }
    if (st.path === "hon_dao" && st.overheatT > 0 && sk.kind !== "shield") {
      this.emitFx("text", { x: p.x, y: p.y - 26, text: `QUÁ TẢI (${st.overheatT.toFixed(1)}s)!`, col: "#ff6b6b" });
      return;
    }

    st.skillCds[slot - 1] = noCd ? 0 : sk.cdSec;
    if (sk.resCost > 0) st.res = Math.max(0, st.res - sk.resCost);
    if (sk.resGain > 0) st.res = Math.min(100, st.res + sk.resGain);
    if (st.path === "hon_dao") {
      st.overclock = st.overheatT <= 0 && st.res >= 70 && st.res <= 90;
      if (st.res >= 100) this.triggerOverheat(id, st);
    }

    st.lastSkillTag = { id: sk.id, name: `[${sk.key}] ${sk.name}` };

    // Hướng mục tiêu
    const nearBid = this.nearestBeast(p.x, p.y, Math.max(180, sk.range + 40));
    let nx = d.dir.x || 1, ny = d.dir.y || 0;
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

    const baseDmg = sk.dmgMult > 0 ? Math.max(360, Math.round(d.atk * sk.dmgMult)) : 0;
    const mod = baseDmg > 0 ? this.modifyOutgoingDamage(id, baseDmg) : { dmg: 0, col: sk.color };
    const col = mod.col ?? sk.color;
    let x0 = p.x, y0 = p.y, x1 = p.x + nx * Math.max(64, sk.range), y1 = p.y + ny * Math.max(64, sk.range);
    let afterimage = false;

    // 1. Xử lý cơ chế đặc thù theo ID / kind
    if (sk.id === "hs_e_twin_swap") {
      const pdef = pathDefOf("hon_su");
      st.twinSlot = st.twinSlot === 0 ? 1 : 0;
      const targetVh = st.twinSlot === 0 ? pdef.defaultVohon : st.twinVohon;
      await switchVohonFn(targetVh);
      this.hitArea(id, st, p.x, p.y, sk.radius, mod.dmg, col, sk.status, "twin_swap", false);
    } else if (sk.id === "hs_c_soul_spirit") {
      st.spiritActive = !st.spiritActive;
      if (st.spiritActive) { st.spiritX = p.x - 24; st.spiritY = p.y - 14; }
      this.hitArea(id, st, p.x, p.y, sk.radius, mod.dmg, col, sk.status);
    } else if (sk.id === "hd_c_shield_vent" || sk.kind === "shield") {
      d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.38));
      p.shield = Math.round(d.shield);
      st.shieldBuffT = 5;
      if (st.path === "hon_dao") {
        st.res = Math.max(0, st.res - 25);
        st.overheatT = 0;
        st.overclock = st.res >= 70 && st.res <= 90;
      }
      if (st.path === "co_giap" && st.mechaActive) {
        st.mechaHull = Math.min(st.mechaHullMax, st.mechaHull + Math.round(st.mechaHullMax * 0.25));
      }
      if (mod.dmg > 0) this.hitArea(id, st, p.x, p.y, sk.radius || 76, mod.dmg, col, sk.status);
    } else if (sk.kind === "turret") {
      st.turretT = 14;
      st.turretX = p.x + nx * 32;
      st.turretY = p.y + ny * 32;
      st.turretFireAcc = 0.8;
    } else if (sk.kind === "parry") {
      st.parryT = 1.4;
      st.parryElapsed = 0;
    } else if (sk.id === "hd_q_kit_morph") {
      st.honDaoKit = ((st.honDaoKit + 1) % 4) as HonDaoKit;
      if (mod.dmg > 0) this.hitArea(id, st, p.x + nx * 42, p.y + ny * 42, Math.max(76, sk.radius), mod.dmg, col, sk.status, sk.reaction);
    } else if (sk.kind === "eject") {
      this.triggerMechaEject(id, st, "Chủ động Thoát Hiểm (Eject) & Kích Nổ Lõi!");
      return;
    } else if (sk.kind === "dash") {
      afterimage = true;
      const dest = this.performDash(p, nx, ny, sk.range || 112);
      x1 = dest.x; y1 = dest.y;
      if (sk.id === "dk_e_sky_dash") st.halfFistReady = true;
      if (mod.dmg > 0) this.hitArea(id, st, dest.x, dest.y, sk.radius || 78, mod.dmg, col, sk.status, sk.reaction);
    } else if (sk.kind === "pull") {
      // Kéo mục tiêu không phải bù nhìn lại gần & gây sát thương AOE
      this.room.state.beasts.forEach((b, bid) => {
        if (b.hp <= 0) return;
        const dist = Math.hypot(b.x - p.x, b.y - p.y);
        if (dist <= (sk.radius || 140)) {
          const bd = this.room.bdata.get(bid);
          if (bd && !bd.rooted) {
            const tx = p.x + (b.x - p.x) * 0.35, ty = p.y + (b.y - p.y) * 0.35;
            if (this.room.map.standable(tx, ty)) { b.x = tx; b.y = ty; }
          }
          this.safeDamageBeast(bid, mod.dmg, id, col);
          if (sk.status) this.addMark(bid, sk.status, 10);
          if (sk.reaction) this.tryReaction(id, st, bid, sk.reaction, mod.dmg);
        }
      });
    } else if (sk.kind === "beam") {
      const len = Math.max(160, sk.range);
      x1 = p.x + nx * len; y1 = p.y + ny * len;
      this.room.state.beasts.forEach((b, bid) => {
        if (b.hp <= 0) return;
        const vx = b.x - p.x, vy = b.y - p.y;
        const proj = vx * nx + vy * ny;
        if (proj >= -10 && proj <= len + 20 && Math.abs(vx * (-ny) + vy * nx) <= Math.max(36, sk.radius)) {
          this.safeDamageBeast(bid, mod.dmg, id, col);
          if (sk.status) this.addMark(bid, sk.status, 10);
          if (sk.reaction) this.tryReaction(id, st, bid, sk.reaction, mod.dmg);
          if (st.path === "hon_dao" && st.overclock) this.tryReaction(id, st, bid, "overclock", mod.dmg);
        }
      });
    } else if (sk.kind === "missile") {
      const targets: { bid: string; x: number; y: number }[] = [];
      this.room.state.beasts.forEach((b, bid) => {
        if (b.hp > 0 && Math.hypot(b.x - p.x, b.y - p.y) <= Math.max(200, sk.range)) {
          targets.push({ bid, x: b.x, y: b.y });
        }
      });
      for (const t of targets.slice(0, 6)) {
        this.safeDamageBeast(t.bid, mod.dmg, id, col);
        if (sk.status) this.addMark(t.bid, sk.status, 10);
        if (sk.reaction) this.tryReaction(id, st, t.bid, sk.reaction, mod.dmg);
        if (st.path === "hon_dao" && st.overclock) this.tryReaction(id, st, t.bid, "overclock", mod.dmg);
      }
      if (targets.length) { x1 = targets[0].x; y1 = targets[0].y; }
    } else {
      // strike / aoe / buff
      if (sk.id === "dk_q_half_fist") st.halfFistReady = true;
      if (sk.id === "th_c_devour") {
        st.evilHidden = false;
        st.evilStacks = Math.min(10, st.evilStacks + 2);
        st.devourXpBonus += 1200;
        const heal = Math.round(p.maxHp * 0.15);
        d.hpF = Math.min(p.maxHp, d.hpF + heal);
        p.hp = Math.round(d.hpF);
        if (st.res >= 80 && !st.berserk) this.enterBerserk(id, st);
      }
      if (sk.id === "th_v_calm_blast") {
        st.berserk = false;
        st.ultT = 0;
        if (st.res < 60) st.wanted = false;
      }
      if (sk.id === "tt_v_seal_surge") {
        st.seals = st.seals >= 18 ? 1 : st.seals + 1;
        const heal = Math.round(p.maxHp * 0.15);
        d.hpF = Math.min(p.maxHp, d.hpF + heal);
        p.hp = Math.round(d.hpF);
      }
      const cx = sk.kind === "aoe" ? p.x : p.x + nx * Math.min(48, sk.range * 0.5);
      const cy = sk.kind === "aoe" ? p.y : p.y + ny * Math.min(48, sk.range * 0.5);
      if (mod.dmg > 0) {
        this.hitArea(id, st, cx, cy, Math.max(76, sk.radius), mod.dmg, col, sk.status, sk.reaction, sk.id === "tt_v_seal_surge");
      }
    }

    this.emitFx("skill", {
      id,
      slot,
      skillId: sk.id,
      skillKind: sk.kind,
      name: sk.name,
      vfx: sk.vfx,
      sfx: sk.sfx,
      hitstopMs: sk.hitstopMs,
      shakeTier: sk.shakeTier,
      afterimage,
      x0, y0, x1, y1,
      radius: sk.radius,
      col,
      anim: sk.anim,
    });
    this.sendState(id);
  }

  private performDash(p: { x: number; y: number; seq: number; seqT: number }, nx: number, ny: number, dist: number) {
    let bx = p.x, by = p.y;
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const tx = p.x + nx * (dist * (i / steps));
      const ty = p.y + ny * (dist * (i / steps));
      if (this.room.map.standable(tx, ty)) { bx = tx; by = ty; }
      else break;
    }
    p.x = bx; p.y = by; p.seq = (p.seq + 1) >>> 0; p.seqT = 0;
    return { x: bx, y: by };
  }

  private hitArea(
    by: string,
    st: PathRuntime,
    cx: number,
    cy: number,
    r: number,
    dmg: number,
    col: string,
    status?: string,
    reactionTag?: string,
    stun = false,
  ) {
    this.room.state.beasts.forEach((b, bid) => {
      if (b.hp <= 0) return;
      if (Math.hypot(b.x - cx, b.y - cy) <= r) {
        this.safeDamageBeast(bid, dmg, by, col);
        if (stun) this.room.applyStatus(bid, { s: "stun", n: 1, secs: 1.5 }, by);
        if (reactionTag) this.tryReaction(by, st, bid, reactionTag, dmg);
        if (st.path === "hon_dao" && st.overclock) this.tryReaction(by, st, bid, "overclock", dmg);
        if (status) this.addMark(bid, status, 10);
      }
    });
  }

  private tryReaction(by: string, st: PathRuntime, bid: string, triggerTag: string, baseDmg: number) {
    const marks = this.getMarks(bid);
    if (!marks.length) return;
    const rx = matchStatusReaction(new Set(marks), triggerTag);
    if (!rx) return;
    this.targetMarks.get(bid)?.delete(rx.requireMark);
    st.reactionCount++;
    const b = this.room.state.beasts.get(bid);
    if (!b) return;
    const bonus = Math.max(480, Math.round(baseDmg * rx.bonusMult));
    const prevTag = st.lastSkillTag;
    st.lastSkillTag = { id: `rx_${rx.id}`, name: `✦ ${rx.name}` };
    this.room.state.beasts.forEach((ob, obid) => {
      if (ob.hp > 0 && Math.hypot(ob.x - b.x, ob.y - b.y) <= rx.aoeRadius) {
        this.safeDamageBeast(obid, bonus, by, rx.color);
      }
    });
    st.lastSkillTag = prevTag;
    this.emitFx("reaction", {
      id: by, x: b.x, y: b.y, r: rx.aoeRadius, name: rx.name, dmg: bonus,
      col: rx.color, vfx: rx.vfx, sfx: "reaction_boom", hitstopMs: 65, shakeTier: 2,
    });
    this.room.log(by, `[Phản Ứng] ✦ ${rx.name.toUpperCase()}! Nổ lan +${bonus} sát thương!`, rx.color);
  }

  /** Kích hoạt Siêu Trạng Thái R đặc trưng cho từng Con Đường. */
  triggerUltimate(c: Client, st: PathRuntime) {
    const id = c.sessionId;
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d) return;
    const kit = combatKitOf(st.path);
    st.lastSkillTag = { id: kit.ult.id, name: `[R] ${kit.ult.name}` };

    if (st.path === "hon_su") {
      st.ultMax = 12; st.ultT = 12;
      d.avaCd.clear(); p.avaCd = 0; p.ctCd = 0;
      if (!p.ava) this.room.chanThan(c);
      this.aoeDamage(id, p.x, p.y, 115, Math.max(1200, Math.round(d.atk * 2.8)), "#5ec8ff");
      this.emitFx("ult", { id, path: st.path, x: p.x, y: p.y, col: "#5ec8ff", label: "VÕ HỒN CHÂN THÂN & LĨNH VỰC!" });
      this.room.log(id, "[Hồn Sư] Phóng thích Võ Hồn Chân Thân (Pháp Tướng) + Khai mở Lĩnh Vực Phong Hào!", "#5ec8ff");
    } else if (st.path === "hon_dao") {
      if (st.overheatT > 0) {
        this.room.log(id, `[Hồn Đạo] Đang Quá Tải (${st.overheatT.toFixed(1)}s), chưa thể bắn Định Trang Pháo!`, "#ff6b6b");
        return;
      }
      st.ultMax = 3; st.ultT = 3;
      const dx = d.dir.x || 1, dy = d.dir.y || 0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len, ny = dy / len;
      const x1 = p.x + nx * 240, y1 = p.y + ny * 240;
      const dmg = Math.max(2400, Math.round(d.atk * 4.8 * (st.overclock ? 1.28 : 1)));
      // Bắn xuyên mọi hồn thú dọc đường tia pháo
      this.room.state.beasts.forEach((b, bid) => {
        const vx = b.x - p.x, vy = b.y - p.y;
        const proj = vx * nx + vy * ny;
        if (proj >= -10 && proj <= 255) {
          const perp = Math.abs(vx * (-ny) + vy * nx);
          if (perp <= 44) this.safeDamageBeast(bid, dmg, id, "#ff9b42");
        }
      });
      this.emitFx("cannon", { id, x0: p.x, y0: p.y, x1, y1, col: st.overclock ? "#ffe066" : "#ff8c2b" });
      st.res = Math.min(100, st.res + 35);
      st.overclock = st.res >= 70 && st.res <= 90;
      this.room.log(id, `[Hồn Đạo] KHAI HỎA ĐỊNH TRANG HỒN ĐẠO PHÁO! (+35 Nhiệt, sát thương ${dmg})`, "#ff9b42");
      if (st.res >= 100) this.triggerOverheat(id, st);
    } else if (st.path === "dau_khai") {
      const t = ARMOR_TIERS.find((x) => x.tier === st.armorTier) ?? ARMOR_TIERS[3];
      st.ultMax = 12; st.ultT = 12;
      st.res = 100;
      d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.45));
      p.shield = Math.round(d.shield);
      const dmg = Math.max(1800, Math.round(d.atk * 3.4 * t.dmgMult));
      this.aoeDamage(id, p.x, p.y, 110, dmg, t.col);
      this.emitFx("ult", { id, path: st.path, x: p.x, y: p.y, col: t.col, label: `TOÀN THÂN ${t.tier} TỰ ĐẤU KHẢI · "${st.armorTitle}"!` });
      this.room.log(id, `[Đấu Khải] Phóng thích ${t.name} "${st.armorTitle}" + Đấu Khải Chấn (${dmg})!`, t.col);
    } else if (st.path === "co_giap") {
      if (st.mechaActive) {
        this.triggerMechaEject(id, st, "Phi Công chủ động kích hoạt Thoát Hiểm (Eject)!");
        return;
      }
      const mt = MECHA_TIERS[st.mechaTier];
      st.mechaActive = true;
      st.mechaHullMax = mt.hull;
      st.mechaHull = mt.hull;
      st.res = Math.max(st.res, 100);
      st.ultMax = 24; st.ultT = 24;
      const slamDmg = Math.max(1600, Math.round(d.atk * 3.0 * mt.dmgMult));
      this.aoeDamage(id, p.x, p.y, 105, slamDmg, mt.col, true);
      this.emitFx("ult", { id, path: st.path, x: p.x, y: p.y, col: mt.col, label: `TRIỆU HỒI ${mt.name.toUpperCase()}!` });
      this.room.log(id, `[Cơ Giáp] Nhập khoang ${mt.name} (Hull ${mt.hull})! Sóng đáp gây choáng ${slamDmg}.`, mt.col);
    } else if (st.path === "ta_hon") {
      if (st.berserk) {
        st.berserk = false; st.ultT = 0;
        this.room.log(id, "[Tà Hồn] Thu liễm Tà Khí, thoát trạng thái Ma Hóa.", "#ff90a8");
      } else {
        st.res = Math.max(85, st.res);
        this.enterBerserk(id, st);
      }
    } else if (st.path === "the_tu") {
      st.ultMax = 12; st.ultT = 12;
      st.res = 100;
      const dmg = Math.max(2000, Math.round(d.atk * 3.6 * (1 + st.seals * 0.03)));
      this.aoeDamage(id, p.x, p.y, 110, dmg, "#ffd147", true);
      this.emitFx("ult", { id, path: st.path, x: p.x, y: p.y, col: "#ffd147", label: `LONG THẦN BIẾN · ${st.seals}/18 PHONG ẤN!` });
      this.room.log(id, `[Thể Tu] LONG THẦN BIẾN (Bá Thể 12s, +50% Công cận chiến, sóng uy áp ${dmg})!`, "#ffd147");
    }

    this.sendState(id);
  }

  private async triggerAction(
    c: Client,
    st: PathRuntime,
    act: string,
    switchVohonFn: (code: string) => Promise<void>,
  ) {
    const id = c.sessionId;
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    if (!p || !d) return;

    // 1. Hồn Sư Truyền Thống
    if (st.path === "hon_su") {
      if (act === "twin_swap") {
        const def = pathDefOf("hon_su");
        st.twinSlot = st.twinSlot === 0 ? 1 : 0;
        const targetVh = st.twinSlot === 0 ? def.defaultVohon : st.twinVohon;
        await switchVohonFn(targetVh);
        const dmg = Math.max(900, Math.round(d.atk * 2.1));
        this.aoeDamage(id, p.x, p.y, 90, dmg, "#5ec8ff");
        const vn = VOHON[Math.max(0, vohonIndex(targetVh))]?.name ?? targetVh;
        this.emitFx("text", { x: p.x, y: p.y - 30, text: `SONG SINH → ${vn.toUpperCase()}!`, col: "#8fe3ff" });
        this.room.log(id, `[Hồn Sư] Đổi Song Sinh Võ Hồn → ${vn}, bùng nổ Tiên Cơ (${dmg})!`, "#5ec8ff");
      } else if (act === "soul_spirit") {
        st.spiritActive = !st.spiritActive;
        if (st.spiritActive) { st.spiritX = p.x - 24; st.spiritY = p.y - 14; }
        this.room.log(id, st.spiritActive ? "[Hồn Sư] Triệu hồi Hồn Linh đồng hành (tự bắn hỗ trợ & hồi máu)." : "[Hồn Sư] Thu hồi Hồn Linh.", "#7ef0ff");
      } else if (act === "domain_pulse") {
        const dmg = Math.max(1100, Math.round(d.atk * 2.4));
        this.aoeDamage(id, p.x, p.y, 125, dmg, "#5ec8ff");
        this.emitFx("ult", { id, path: st.path, x: p.x, y: p.y, col: "#5ec8ff", label: "XUNG CHẤN LĨNH VỰC!" });
      }
    }
    // 2. Hồn Đạo Sư
    else if (st.path === "hon_dao") {
      if (act === "kit_next") {
        st.honDaoKit = ((st.honDaoKit + 1) % 4) as HonDaoKit;
        const kit = HON_DAO_KITS[st.honDaoKit];
        this.emitFx("text", { x: p.x, y: p.y - 30, text: `BỘ KHÍ: ${kit.short.toUpperCase()}`, col: kit.col });
        this.room.log(id, `[Hồn Đạo] Chuyển sang bộ: ${kit.name}.`, kit.col);
      } else if (act === "shield_burst") {
        d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.4));
        p.shield = Math.round(d.shield);
        st.res = Math.max(0, st.res - 22);
        st.overclock = st.res >= 70 && st.res <= 90;
        this.room.broadcast("fx", { k: "wave", x: p.x, y: p.y, r: 58, col: "#6ef5b2" });
        this.room.log(id, "[Hồn Đạo] Kích hoạt Vô Địch Hộ Tráo & tản 22% Nhiệt Năng!", "#6ef5b2");
      } else if (act === "turret_drop") {
        st.turretT = 12;
        st.turretX = p.x + (d.dir.x || 1) * 28;
        st.turretY = p.y + (d.dir.y || 0) * 28;
        st.turretFireAcc = 0.8;
        this.room.log(id, "[Hồn Đạo] Đặt Pháo Đài Hồn Đạo Tự Động (12s) + Thăm dò mục tiêu quanh đây!", "#d19cff");
      }
    }
    // 3. Đấu Khải Sư
    else if (st.path === "dau_khai") {
      if (act === "half_fist") {
        st.halfFistReady = true;
        st.res = Math.min(100, st.res + 25);
        this.emitFx("text", { x: p.x, y: p.y - 28, text: "BÁN KHẢI QUYỀN (+35% DMG)", col: "#c9a6ff" });
        this.room.log(id, "[Đấu Khải] Kích Bán Khải Quyền: đòn kế +35% sát thương, +25 Cộng Hưởng.", "#c9a6ff");
      } else if (act === "half_guard") {
        st.shieldBuffT = 5;
        st.res = Math.min(100, st.res + 20);
        d.shield = Math.max(d.shield, Math.round(p.maxHp * 0.3));
        p.shield = Math.round(d.shield);
        this.room.broadcast("fx", { k: "wave", x: p.x, y: p.y, r: 52, col: "#a882ff" });
        this.room.log(id, "[Đấu Khải] Kích Bán Khải Khiên: giảm 30% sát thương 5s + tạo khiên.", "#a882ff");
      } else if (act === "sky_dash") {
        st.dashBuffT = 3;
        st.res = Math.min(100, st.res + 15);
        const dx = d.dir.x || 1, dy = d.dir.y || 0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = p.x + (dx / len) * 72, ny = p.y + (dy / len) * 72;
        if (this.room.map.standable(nx, ny)) {
          p.x = nx; p.y = ny; p.seq = (p.seq + 1) >>> 0; p.seqT = 0;
        }
        this.room.broadcast("fx", { k: "wave", x: p.x, y: p.y, r: 44, col: "#ffd859" });
        this.room.log(id, "[Đấu Khải] Đạp Không Lướt (Giáp Chân)!", "#ffd859");
      }
    }
    // 4. Cơ Giáp Sư
    else if (st.path === "co_giap") {
      if (act === "pilot_mark") {
        if (!st.mechaActive) {
          st.res = Math.min(100, st.res + 28);
          this.emitFx("text", { x: p.x, y: p.y - 28, text: "ĐÁNH DẤU +28 LÕI!", col: "#ffd470" });
          this.room.log(id, "[Cơ Giáp · Phi Công] Bắn đạn đánh dấu mục tiêu (+28 Năng Lượng Lõi).", "#ffd470");
        } else {
          const mt = MECHA_TIERS[st.mechaTier];
          const dmg = Math.max(1500, Math.round(d.atk * 3.1 * mt.dmgMult));
          this.aoeDamage(id, p.x, p.y, 150, dmg, mt.col);
          this.emitFx("text", { x: p.x, y: p.y - 36, text: `LOẠT PHÁO VAI (${dmg})!`, col: mt.col });
          this.room.log(id, `[Cơ Giáp] Khai hỏa Loạt Tên Lửa Vai (${dmg})!`, mt.col);
        }
      } else if (act === "mecha_eject") {
        if (st.mechaActive) this.triggerMechaEject(id, st, "Chủ động Thoát Hiểm (Eject) & Kích Nổ Lõi!");
        else this.room.log(id, "[Cơ Giáp] Hãy bấm R triệu hồi Cơ Giáp trước khi dùng Thoát Hiểm (Eject).", "#ffd470");
      } else if (act === "mecha_tier") {
        st.mechaTier = ((st.mechaTier + 1) % 4) as MechaTier;
        const mt = MECHA_TIERS[st.mechaTier];
        st.mechaHullMax = mt.hull;
        if (st.mechaActive) st.mechaHull = mt.hull;
        this.room.log(id, `[Cơ Giáp] Đổi bậc thử nghiệm: ${mt.name} (Hull ${mt.hull}, Công ×${mt.dmgMult}).`, mt.col);
      }
    }
    // 5. Tà Hồn Sư
    else if (st.path === "ta_hon") {
      if (act === "hide_evil") {
        st.evilHidden = !st.evilHidden;
        if (st.evilHidden) { st.wanted = false; st.berserk = false; }
        this.room.log(id, st.evilHidden ? "[Tà Hồn] Đã bật Ẩn Tà Khí (ngụy trang Chính Đạo an toàn khi vào thành)." : "[Tà Hồn] Đã hủy ngụy trang, lộ Tà Khí!", "#ff90a8");
      } else if (act === "devour") {
        st.evilHidden = false;
        st.evilStacks = Math.min(10, st.evilStacks + 2);
        st.res = Math.min(100, st.res + 24);
        st.devourXpBonus += 1200;
        const heal = Math.round(p.maxHp * 0.15);
        d.hpF = Math.min(p.maxHp, d.hpF + heal);
        p.hp = Math.round(d.hpF);
        const dmg = Math.max(950, Math.round(d.atk * 2.2));
        this.aoeDamage(id, p.x, p.y, 115, dmg, "#e83b5a");
        this.emitFx("text", { x: p.x, y: p.y - 30, text: `THÔN PHỆ! +75% XP · +${heal} HP`, col: "#ff4f79" });
        this.room.log(id, `[Tà Hồn] Thôn Phệ tàn hồn: +2 Oán Niệm (${st.evilStacks}/10), hồi ${heal} HP, Tà Khí ${Math.round(st.res)}%.`, "#e83b5a");
        if (st.res >= 80 && !st.berserk) this.enterBerserk(id, st);
      } else if (act === "calm_mind") {
        st.res = Math.max(0, st.res - 40);
        st.berserk = false;
        st.ultT = 0;
        if (st.res < 60) st.wanted = false;
        this.room.broadcast("fx", { k: "wave", x: p.x, y: p.y, r: 48, col: "#9cd4ff" });
        this.room.log(id, `[Tà Hồn] Trấn Tâm xả Tà Khí → còn ${Math.round(st.res)}% (đã áp chế Tâm Ma).`, "#9cd4ff");
      }
    }
    // 6. Thể Tu / Huyết Mạch
    else if (st.path === "the_tu") {
      if (act === "parry_stance") {
        st.parryT = 1.4;
        this.emitFx("text", { x: p.x, y: p.y - 30, text: "KIM CANG PHẢN CHẤN (1.4s)!", col: "#ffd147" });
        this.room.log(id, "[Thể Tu] Mở thế Kim Cang Phản Chấn (1.4s) — hãy bấm 'Giả lập Boss đánh' hoặc để quái đánh để thấy Parry!", "#ffd147");
      } else if (act === "break_seal") {
        st.seals = st.seals >= 18 ? 1 : st.seals + 1;
        this.emitFx("ult", { id, path: st.path, x: p.x, y: p.y, col: "#ffd147", label: `PHÁ GIẢI PHONG ẤN TẦNG ${st.seals}/18!` });
        this.room.log(id, `[Thể Tu] Phá Giải Phong Ấn Huyết Mạch → Tầng ${st.seals}/18 (+${Math.round(st.seals * 2.5)}% sát thương cận chiến).`, "#ffd147");
      } else if (act === "dragon_claw") {
        st.res = Math.max(0, st.res - 25);
        const dmg = Math.max(1750, Math.round(d.atk * 3.3 * (1 + st.seals * 0.03)));
        this.aoeDamage(id, p.x + (d.dir.x || 1) * 32, p.y + (d.dir.y || 0) * 32, 95, dmg, "#ffd147");
        this.emitFx("text", { x: p.x, y: p.y - 30, text: `KIM LONG KHỦNG TRẢO (${dmg})!`, col: "#ffd147" });
        this.room.log(id, `[Thể Tu] Tung Kim Long Khủng Trảo phá giáp (${dmg})!`, "#ffd147");
      }
    }

    this.sendState(id);
  }

  private triggerOverheat(id: string, st: PathRuntime) {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    st.overheatT = 3;
    st.overclock = false;
    if (p && d) {
      const blast = Math.max(1000, Math.round(d.atk * 2.3));
      this.aoeDamage(id, p.x, p.y, 100, blast, "#ff5533");
      this.emitFx("text", { x: p.x, y: p.y - 34, text: "QUÁ TẢI 100% · NỔ SÓNG NHIỆT!", col: "#ff6b6b" });
      this.room.log(id, `[Hồn Đạo] QUÁ TẢI 100%! Nổ sóng nhiệt AOE (${blast}), khóa tản nhiệt 3s!`, "#ff6b6b");
    }
    this.sendState(id);
  }

  private enterBerserk(id: string, st: PathRuntime) {
    const p = this.room.state.players.get(id);
    st.evilHidden = false;
    st.berserk = true;
    st.wanted = true;
    st.ultMax = 15;
    st.ultT = 15;
    if (p) {
      this.emitFx("ult", { id, path: "ta_hon", x: p.x, y: p.y, col: "#e83b5a", label: "TÂM MA BẠO TẨU · LỆNH TRUY NÃ!" });
      this.room.log(id, "[Tà Hồn] TÂM MA BẠO TẨU! Công +45%, Hút máu 22%, rút 2.5% HP/s — Toàn server nhận Lệnh Truy Nã (Chính–Tà Opt-in)!", "#ff4f79");
    }
    this.sendState(id);
  }

  private triggerMechaEject(id: string, st: PathRuntime, reason: string) {
    const p = this.room.state.players.get(id), d = this.room.pdata.get(id);
    const mt = MECHA_TIERS[st.mechaTier];
    st.mechaActive = false;
    st.mechaHull = 0;
    st.ultT = 0;
    st.res = 20;
    st.ejectInvT = 1.8;
    if (p && d) {
      const blast = Math.max(2600, Math.round(d.atk * 5.2 * mt.dmgMult));
      this.aoeDamage(id, p.x, p.y, 130, blast, "#ff5c7c", true);
      this.emitFx("eject", { id, x: p.x, y: p.y, col: mt.col, dmg: blast });
      this.room.log(id, `[Cơ Giáp] ${reason} KÍCH NỔ LÕI AOE ${blast} sát thương, Phi Công miễn thương 1.8s!`, "#ff5c7c");
    }
    this.sendState(id);
  }

  private safeDamageBeast(bid: string, dmg: number, by: string, col: string) {
    const st = this.states.get(by);
    if (st) st.ultHitGuard = true;
    try {
      this.room.damageBeast(bid, dmg, by, col);
    } finally {
      if (st) st.ultHitGuard = false;
    }
  }

  private aoeDamage(by: string, x: number, y: number, r: number, dmg: number, col: string, stun = false) {
    this.room.broadcast("fx", { k: "wave", x, y, r, col });
    this.room.state.beasts.forEach((b, bid) => {
      if (Math.hypot(b.x - x, b.y - y) <= r) {
        this.safeDamageBeast(bid, dmg, by, col);
        if (stun) this.room.applyStatus(bid, { s: "stun", n: 1, secs: 1.5 }, by);
      }
    });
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
}
