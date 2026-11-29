// Màn Chọn 3 Ô Nhân Vật & Điện Khởi Đạo (Game Design v2 — Giới tính Nam/Nữ + 6 Con Đường Tu Luyện).
import "./charSelectV2.css";
import { post } from "./net.ts";
import { MAPS } from "../../shared/data.ts";
import {
  CULTIVATION_PATHS, MAX_CHAR_SLOTS, REPATH_MAX_LEVEL, pathDefOf,
  type CultivationPathId, type GenderId, type PlayerCharSummary,
} from "../../shared/v2.ts";

interface CharsResp {
  chars: PlayerCharSummary[];
  activeCharId: number | null;
  maxSlots: number;
}

export interface CharSelectDeps {
  card: HTMLElement;
  token: string;
  onEnterGame: (chosen: PlayerCharSummary | null) => void;
  onBack: () => void;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const spritePreviewUrl = (path: CultivationPathId, gender: GenderId) =>
  `sprites/chars_v2/${path}/char_${path}_${gender === "female" ? "f" : "m"}_idle.png`;

export async function openCharSelectV2(deps: CharSelectDeps) {
  const { card, token, onEnterGame, onBack } = deps;
  card.classList.add("wide");
  card.innerHTML = `<div class="v2c-wrap"><h2>Đang tải danh sách nhân vật (3 ô)…</h2></div>`;

  let state: CharsResp;
  try {
    state = await post<CharsResp>("/api/chars", { token });
  } catch (e) {
    card.innerHTML = `<div class="v2c-wrap"><h2>Không tải được nhân vật</h2><div class="v2c-err">${esc((e as Error).message)}</div>
      <div class="btns"><button class="btn" id="v2c-back">Quay lại</button></div></div>`;
    card.querySelector<HTMLButtonElement>("#v2c-back")!.onclick = onBack;
    return;
  }

  let errMsg = "";

  const renderList = () => {
    const bySlot = new Map<number, PlayerCharSummary>();
    for (const c of state.chars) bySlot.set(c.slot, c);

    const slotsHtml = [1, 2, 3].map((slot) => {
      const ch = bySlot.get(slot);
      if (!ch) {
        return `<div class="v2c-slot empty">
          <div style="font-size:12px;opacity:.75">Ô nhân vật #${slot} · Trống</div>
          <button type="button" class="btn primary" data-create-slot="${slot}">+ Khởi Tạo Nhân Vật</button>
        </div>`;
      }
      const def = pathDefOf(ch.path);
      const isAct = ch.id === state.activeCharId;
      const gLabel = ch.gender === "female" ? "♀ Nữ" : "♂ Nam";
      const mapName = MAPS[ch.mapId]?.name ?? ch.mapId;
      const canRepath = !ch.repathUsed && ch.level <= REPATH_MAX_LEVEL;
      return `<div class="v2c-slot ${isAct ? "active" : ""}">
        <div>
          <div class="v2c-slot-top">
            <span>Ô #${slot} ${isAct ? "· Đang chọn" : ""}</span>
            <span>${gLabel}</span>
          </div>
          <div class="v2c-slot-hero">
            <div class="v2c-sprite sm" style="background-image:url('${spritePreviewUrl(ch.path, ch.gender)}')" aria-hidden="true"></div>
            <div>
              <div class="v2c-char-name">${esc(ch.name)}</div>
              <span class="v2c-badge" style="background:${def.color};color:#101622">${def.shortName}</span>
              <div class="v2c-meta">Cấp ${ch.level} · ${esc(mapName)}<br><small>${def.era}</small></div>
            </div>
          </div>
        </div>
        <div class="v2c-actions">
          <button type="button" class="btn primary" data-play="${ch.id}">${isAct ? "Vào game" : "Chọn & Vào"}</button>
          ${canRepath ? `<button type="button" class="btn" data-repath="${ch.id}" title="1 lần miễn phí khi cấp ≤ ${REPATH_MAX_LEVEL}">Đổi đạo</button>` : ""}
          <button type="button" class="btn" data-del="${ch.id}">Xóa</button>
        </div>
      </div>`;
    }).join("");

    card.innerHTML = `<div class="v2c-wrap">
      <div class="v2c-head">
        <div>
          <h2>Điện Nhân Vật (${state.chars.length}/${MAX_CHAR_SLOTS} ô)</h2>
          <small>Mỗi tài khoản tạo tối đa ${MAX_CHAR_SLOTS} nhân vật với Giới tính & Con đường tu luyện độc lập.</small>
        </div>
        <button type="button" class="btn" id="v2c-back">Về màn chào</button>
      </div>
      <div class="v2c-slots">${slotsHtml}</div>
      <div class="v2c-err">${esc(errMsg)}</div>
    </div>`;

    card.querySelector<HTMLButtonElement>("#v2c-back")!.onclick = onBack;
    card.querySelectorAll<HTMLButtonElement>("[data-create-slot]").forEach((b) => {
      b.onclick = () => renderCreator(Number(b.dataset.createSlot));
    });
    card.querySelectorAll<HTMLButtonElement>("[data-play]").forEach((b) => {
      b.onclick = async () => {
        const cid = Number(b.dataset.play);
        b.disabled = true;
        errMsg = "";
        try {
          const r = await post<{ char: PlayerCharSummary; activeCharId: number }>("/api/chars/select", { token, charId: cid });
          state.activeCharId = r.activeCharId;
          onEnterGame(r.char);
        } catch (e) {
          errMsg = (e as Error).message;
          renderList();
        }
      };
    });
    card.querySelectorAll<HTMLButtonElement>("[data-repath]").forEach((b) => {
      b.onclick = () => {
        const ch = state.chars.find((x) => x.id === Number(b.dataset.repath));
        if (ch) renderRepath(ch);
      };
    });
    card.querySelectorAll<HTMLButtonElement>("[data-del]").forEach((b) => {
      b.onclick = async () => {
        const cid = Number(b.dataset.del);
        const ch = state.chars.find((x) => x.id === cid);
        if (!ch || !window.confirm(`Xác nhận xóa nhân vật "${ch.name}" (Ô #${ch.slot})?`)) return;
        errMsg = "";
        try {
          state = await post<CharsResp>("/api/chars/delete", { token, charId: cid });
          renderList();
        } catch (e) {
          errMsg = (e as Error).message;
          renderList();
        }
      };
    });
  };

  const renderCreator = (slot: number) => {
    let gender: GenderId = "male";
    let pathId: CultivationPathId = "hon_su";
    let charName = "";
    let evilAck = false;
    errMsg = "";

    const paint = () => {
      const def = pathDefOf(pathId);
      const r = def.radar;
      const radar = (lbl: string, v: number) =>
        `<div><span>${lbl} (${v})</span><div class="v2c-radar-bar"><i style="width:${v}%;background:${def.color}"></i></div></div>`;

      card.innerHTML = `<div class="v2c-wrap">
        <div class="v2c-head">
          <div>
            <h2>Điện Khởi Đạo · Tạo Nhân Vật (Ô #${slot})</h2>
            <small>Chọn Giới tính Nam/Nữ (Art HD Pixel Art Đấu La mới) & 1 trong 6 Con Đường Tu Luyện.</small>
          </div>
          <button type="button" class="btn" id="v2c-cancel">Quay lại</button>
        </div>

        <div class="v2c-form-row">
          <input id="v2c-name" type="text" maxlength="20" placeholder="Đặt tên nhân vật (3–20 ký tự)..." value="${esc(charName)}" style="flex:1;min-width:200px">
        </div>

        <div class="v2c-gender-row">
          <button type="button" class="v2c-choice ${gender === "male" ? "on" : ""}" data-g="male">♂ Nam · Dáng cao thanh tú (Phương án B)</button>
          <button type="button" class="v2c-choice ${gender === "female" ? "on" : ""}" data-g="female">♀ Nữ · Dáng cao thanh tú (Phương án B)</button>
        </div>

        <div class="v2c-paths">
          ${CULTIVATION_PATHS.map((p) => `
            <button type="button" class="v2c-path-card ${p.id === pathId ? "on" : ""}" data-p="${p.id}" style="border-left:4px solid ${p.color}">
              <strong>${p.name}</strong>
              <small>${p.era}</small>
            </button>
          `).join("")}
        </div>

        <div class="v2c-detail" style="border-left:4px solid ${def.color}">
          <div class="v2c-showcase">
            <div class="v2c-sprite lg" style="background-image:url('${spritePreviewUrl(pathId, gender)}')" aria-hidden="true"></div>
            <div class="v2c-showcase-info">
              <div><b style="color:${def.color}">${def.name}</b> · Tài nguyên: <b>${def.resourceName}</b></div>
              <div style="font-size:12px;opacity:.92">${def.summary}</div>
              <div style="font-size:11.5px;color:#ffd87a">Siêu trạng thái (R): <b>${def.ultName}</b> — ${def.ultDesc}</div>
              <div class="v2c-radar">
                ${radar("Bùng nổ", r.burst)}
                ${radar("Sinh tồn", r.survive)}
                ${radar("Cơ động", r.mobility)}
                ${radar("Tu luyện", r.speed)}
                ${radar("Độ khó", r.difficulty)}
              </div>
            </div>
          </div>
          ${pathId === "ta_hon" ? `<label class="v2c-warn"><input type="checkbox" id="v2c-evil" ${evilAck ? "checked" : ""}> Tôi hiểu con đường Tà Hồn Sư có nguy cơ Tâm Ma Bạo Tẩu và có thể bị Hộ Đạo Sứ nhận Lệnh Truy Nã (Chính–Tà Opt-in, thua không mất trang bị).</label>` : ""}
        </div>

        <div class="v2c-err">${esc(errMsg)}</div>
        <div class="btns">
          <button type="button" class="btn primary" id="v2c-submit" ${pathId === "ta_hon" && !evilAck ? "disabled" : ""}>Khởi Tạo · ${def.shortName}</button>
        </div>
      </div>`;

      const nameInp = card.querySelector<HTMLInputElement>("#v2c-name")!;
      nameInp.oninput = () => { charName = nameInp.value; };
      card.querySelector<HTMLButtonElement>("#v2c-cancel")!.onclick = () => { errMsg = ""; renderList(); };
      card.querySelectorAll<HTMLButtonElement>("[data-g]").forEach((b) => {
        b.onclick = () => { gender = b.dataset.g as GenderId; paint(); };
      });
      card.querySelectorAll<HTMLButtonElement>("[data-p]").forEach((b) => {
        b.onclick = () => { pathId = b.dataset.p as CultivationPathId; evilAck = false; errMsg = ""; paint(); };
      });
      const evilCb = card.querySelector<HTMLInputElement>("#v2c-evil");
      if (evilCb) evilCb.onchange = () => { evilAck = evilCb.checked; paint(); };

      card.querySelector<HTMLButtonElement>("#v2c-submit")!.onclick = async () => {
        const btn = card.querySelector<HTMLButtonElement>("#v2c-submit")!;
        btn.disabled = true;
        errMsg = "";
        try {
          state = await post<CharsResp & { char: PlayerCharSummary }>("/api/chars/create", {
            token, slot, name: charName.trim(), gender, path: pathId,
          });
          renderList();
        } catch (e) {
          errMsg = (e as Error).message;
          paint();
        }
      };
    };

    paint();
  };

  const renderRepath = (ch: PlayerCharSummary) => {
    let pick: CultivationPathId = CULTIVATION_PATHS.find((p) => p.id !== ch.path)?.id ?? "hon_dao";
    errMsg = "";
    const paint = () => {
      card.innerHTML = `<div class="v2c-wrap">
        <div class="v2c-head">
          <div>
            <h2>Trùng Tu Chuyển Đạo · ${esc(ch.name)}</h2>
            <small>Miễn phí duy nhất 1 lần khi cấp ≤ ${REPATH_MAX_LEVEL} (hiện tại: ${pathDefOf(ch.path).name}).</small>
          </div>
          <button type="button" class="btn" id="v2c-cancel">Hủy</button>
        </div>
        <div class="v2c-paths">
          ${CULTIVATION_PATHS.filter((p) => p.id !== ch.path).map((p) => `
            <button type="button" class="v2c-path-card ${p.id === pick ? "on" : ""}" data-rp="${p.id}" style="border-left:4px solid ${p.color}">
              <strong>${p.name}</strong>
              <small>${p.era}</small>
            </button>
          `).join("")}
        </div>
        <div class="v2c-err">${esc(errMsg)}</div>
        <div class="btns"><button type="button" class="btn primary" id="v2c-rp-ok">Xác nhận đổi sang ${pathDefOf(pick).shortName}</button></div>
      </div>`;
      card.querySelector<HTMLButtonElement>("#v2c-cancel")!.onclick = () => { errMsg = ""; renderList(); };
      card.querySelectorAll<HTMLButtonElement>("[data-rp]").forEach((b) => {
        b.onclick = () => { pick = b.dataset.rp as CultivationPathId; paint(); };
      });
      card.querySelector<HTMLButtonElement>("#v2c-rp-ok")!.onclick = async () => {
        try {
          await post("/api/chars/repath", { token, charId: ch.id, path: pick });
          state = await post<CharsResp>("/api/chars", { token });
          renderList();
        } catch (e) {
          errMsg = (e as Error).message;
          paint();
        }
      };
    };
    paint();
  };

  renderList();
}
