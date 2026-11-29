#!/usr/bin/env python3
"""
Bộ dựng Sprite Sheet 128×128 Phương án B từ 1 ảnh concept đơn (Front Master) cho:
- Biến hình Toàn Thân Đấu Khải 1→4 Tự (`dk_1..4`: idle 4f, fly 6f, attack 6f, ult 8f × 5 hướng)
- 8 NPC Phương án B Phòng Tập Dev v2 (`npc_sb_<id>_idle` 4f × 5 hướng + chân dung hộp thoại 112×112)

Tuân thủ tuyệt đối validate.mjs & quality.mjs:
- Alpha nhị phân 0/255, viền ngoài #1a1020, lượng tử ≤ 48 màu, neo chân (64, 114).
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

FRAME = 128
ANCHOR_X = 64
ANCHOR_Y = 114
OUTLINE_RGB = np.array([0x1A, 0x10, 0x20], dtype=np.uint8)
DK_ANIMS = [("idle", 4), ("fly", 6), ("attack", 6), ("ult", 8)]
NPC_ANIMS = [("idle", 4)]


def remove_bg(rgb: np.ndarray, bg_tol: float = 36.0) -> np.ndarray:
    corners = np.concatenate([
        rgb[:20, :20].reshape(-1, 3),
        rgb[:20, -20:].reshape(-1, 3),
        rgb[-20:, :20].reshape(-1, 3),
        rgb[-20:, -20:].reshape(-1, 3),
    ], axis=0)
    bg = np.median(corners, axis=0).astype(np.float32)
    diff = np.linalg.norm(rgb.astype(np.float32) - bg, axis=2)
    is_bg = diff <= bg_tol
    lbl, _ = ndimage.label(is_bg)
    border = set(np.unique(lbl[0, :])) | set(np.unique(lbl[-1, :])) | set(np.unique(lbl[:, 0])) | set(np.unique(lbl[:, -1]))
    border.discard(0)
    bg_mask = np.isin(lbl, list(border))

    # Gọt hốc nền kẹt giữa chân/tay áo (xám nhạt gần bg)
    r, g, b = rgb[:, :, 0].astype(np.float32), rgb[:, :, 1].astype(np.float32), rgb[:, :, 2].astype(np.float32)
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    inner = (~bg_mask) & (diff <= max(18.0, bg_tol - 8.0)) & (chroma <= 24.0)
    in_lbl, in_n = ndimage.label(inner)
    if in_n > 0:
        sizes = ndimage.sum(inner, in_lbl, range(1, in_n + 1))
        big = [i + 1 for i, sz in enumerate(sizes) if sz >= 24]
        if big:
            bg_mask |= np.isin(in_lbl, big)

    fg = ~bg_mask
    dil = ndimage.binary_dilation(bg_mask, iterations=1)
    fg[fg & dil & (diff <= bg_tol + 24.0) & (chroma <= 26.0)] = False

    fg_lbl, fg_n = ndimage.label(fg)
    if fg_n > 0:
        sizes = ndimage.sum(fg, fg_lbl, range(1, fg_n + 1))
        keep = [i + 1 for i, sz in enumerate(sizes) if sz >= 40]
        fg = np.isin(fg_lbl, keep)
    return fg


def add_outline(rgba: np.ndarray) -> np.ndarray:
    out = rgba.copy()
    a = out[:, :, 3] > 0
    dil = ndimage.binary_dilation(a, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    ring = dil & (~a)
    out[ring, :3] = OUTLINE_RGB
    out[ring, 3] = 255
    return out


def make_pose_canvas(rgb: np.ndarray, fg: np.ndarray, target_h: int) -> tuple[np.ndarray, Image.Image]:
    ys, xs = np.where(fg)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop_rgb = rgb[y0:y1, x0:x1]
    crop_a = (fg[y0:y1, x0:x1].astype(np.uint8) * 255)
    src_rgba = np.dstack([crop_rgb, crop_a])
    pil = Image.fromarray(src_rgba, "RGBA")

    # Dựng chân dung bán thân 112×112 từ 48% phần trên thân trước khi thu nhỏ
    ch, cw = crop_rgb.shape[:2]
    bust_h = max(16, int(ch * 0.48))
    side = max(bust_h, int(cw * 0.85))
    cx = cw // 2
    px0 = max(0, cx - side // 2)
    px1 = min(cw, px0 + side)
    py0 = 0
    py1 = min(ch, side)
    bust = pil.crop((px0, py0, px1, py1))
    port = Image.new("RGBA", (112, 112), (242, 232, 208, 255))
    scale_p = min(104.0 / max(1, bust.width), 104.0 / max(1, bust.height))
    pw, ph = max(1, int(round(bust.width * scale_p))), max(1, int(round(bust.height * scale_p)))
    bust_rs = bust.resize((pw, ph), Image.Resampling.LANCZOS)
    port.paste(bust_rs, ((112 - pw) // 2, 112 - ph), bust_rs)

    # Thu nhỏ chuẩn khung 128×128 neo chân (64, 114)
    sc = min(target_h / max(1.0, float(ch)), 112.0 / max(1.0, float(cw)))
    nw = max(8, int(round(cw * sc)))
    nh = max(8, int(round(ch * sc)))
    rs = np.array(pil.resize((nw, nh), Image.Resampling.LANCZOS), dtype=np.uint8)
    rs[:, :, 3] = np.where(rs[:, :, 3] >= 120, 255, 0).astype(np.uint8)
    canvas = np.zeros((FRAME, FRAME, 4), dtype=np.uint8)
    dx = ANCHOR_X - nw // 2
    dy = ANCHOR_Y - nh
    sx0 = max(0, -dx)
    sy0 = max(0, -dy)
    tx0 = max(0, dx)
    ty0 = max(0, dy)
    w_c = min(nw - sx0, FRAME - tx0)
    h_c = min(nh - sy0, FRAME - ty0)
    if w_c > 0 and h_c > 0:
        canvas[ty0:ty0 + h_c, tx0:tx0 + w_c] = rs[sy0:sy0 + h_c, sx0:sx0 + w_c]
    return canvas, port


def quantize_5views(base: np.ndarray, max_colors: int = 44) -> list[np.ndarray]:
    """Tạo 5 hướng (s, se, e, ne, n) từ base rồi lượng tử chung bảng màu ≤ max_colors + viền #1a1020."""
    def squish(arr: np.ndarray, x_scale: float, shade: float, flip: bool = False) -> np.ndarray:
        a = arr[:, ::-1, :].copy() if flip else arr.copy()
        if abs(x_scale - 1.0) > 0.01:
            nw = max(8, int(round(FRAME * x_scale)))
            pil = Image.fromarray(a, "RGBA").resize((nw, FRAME), Image.Resampling.NEAREST)
            out = np.zeros_like(a)
            ox = (FRAME - nw) // 2
            out[:, ox:ox + nw] = np.array(pil)
            a = out
        if abs(shade - 1.0) > 0.01:
            m = a[:, :, 3] > 0
            a[m, :3] = np.clip(a[m, :3].astype(np.float32) * shade, 0, 255).astype(np.uint8)
        return a

    raws = [
        squish(base, 1.00, 1.00, False),  # s
        squish(base, 0.94, 0.98, False),  # se
        squish(base, 0.84, 0.95, False),  # e
        squish(base, 0.92, 0.90, True),   # ne
        squish(base, 0.98, 0.84, True),   # n
    ]

    # Lượng tử chung 5 góc về max_colors
    strip = np.concatenate(raws, axis=1)
    mask = strip[:, :, 3] > 0
    rgb_img = Image.fromarray(strip[:, :, :3], "RGB")
    q_img = rgb_img.quantize(colors=max(8, min(48, max_colors)), method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    q_arr = np.array(q_img, dtype=np.uint8)
    strip[:, :, :3] = np.where(mask[:, :, None], q_arr, 0)
    strip[:, :, 3] = np.where(mask, 255, 0).astype(np.uint8)

    out_views = []
    for i in range(5):
        v = strip[:, i * FRAME:(i + 1) * FRAME].copy()
        out_views.append(add_outline(v))
    return out_views


def shift_frame(frame: np.ndarray, dx: int = 0, dy: int = 0) -> np.ndarray:
    out = np.zeros_like(frame)
    h, w = frame.shape[:2]
    sx0, tx0 = max(0, -dx), max(0, dx)
    sy0, ty0 = max(0, -dy), max(0, dy)
    wc, hc = w - abs(dx), h - abs(dy)
    if wc > 0 and hc > 0:
        out[ty0:ty0 + hc, tx0:tx0 + wc] = frame[sy0:sy0 + hc, sx0:sx0 + wc]
    return out


def build_sheet(views: list[np.ndarray], anim: str, n_frames: int) -> Image.Image:
    sheet = Image.new("RGBA", (FRAME * n_frames, FRAME * 5), (0, 0, 0, 0))
    for r, base in enumerate(views):
        for f in range(n_frames):
            t = f / max(1, n_frames)
            dx, dy = 0, 0
            if anim == "idle":
                dy = -1 if f in (1, 2) else 0
            elif anim == "fly":
                # Bay lơ lửng Toàn Thân Đấu Khải: nhấc thân lên 6..11px theo nhịp sóng sin mượt
                dy = -int(round(8 + math.sin(t * math.pi * 2) * 3))
            elif anim == "attack":
                # Đâm/chém tiến mạnh ở khung 2–3 rồi thu về
                curve = [0, -2, 5, 6, 2, 0]
                dx = curve[f % len(curve)] * (1 if r in (1, 2, 3) else 0)
                dy = -2 if f in (2, 3) else 0
            elif anim == "ult":
                # Tụ lực nhấc cao rồi giáng xuống
                dy = -int(round(10 * math.sin(t * math.pi)))
            fr = shift_frame(base, dx, dy)
            sheet.paste(Image.fromarray(fr, "RGBA"), (f * FRAME, r * FRAME))
    return sheet


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--mode", required=True, choices=["dk", "npc"])
    ap.add_argument("--tier", default="4")
    ap.add_argument("--id", default="sb_su_gia")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--portrait-out", default="")
    ap.add_argument("--bg-tol", type=float, default=36.0)
    args = ap.parse_args()

    im = Image.open(args.input).convert("RGB")
    rgb = np.array(im, dtype=np.uint8)
    fg = remove_bg(rgb, bg_tol=args.bg_tol)
    target_h = 108 if args.mode == "dk" else 100
    base, port = make_pose_canvas(rgb, fg, target_h)
    views = quantize_5views(base, max_colors=44)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    prefix = f"dk_{args.tier}" if args.mode == "dk" else f"npc_sb_{args.id}"
    anim_list = DK_ANIMS if args.mode == "dk" else NPC_ANIMS

    outputs = []
    for anim_name, nf in anim_list:
        sheet = build_sheet(views, anim_name, nf)
        key = f"{prefix}_{anim_name}"
        out_file = out_dir / f"{key}.png"
        sheet.save(out_file, optimize=True)
        arr = np.array(sheet)
        opaque = arr[arr[:, :, 3] > 0, :3]
        colors = int(len(np.unique(opaque.reshape(-1, 3), axis=0)))
        outputs.append({"key": key, "file": str(out_file), "size": [sheet.width, sheet.height], "colors": colors})

    if args.portrait_out:
        pout = Path(args.portrait_out)
        pout.parent.mkdir(parents=True, exist_ok=True)
        port.save(pout, optimize=True)

    print(json.dumps({"ok": True, "prefix": prefix, "outputs": outputs}, ensure_ascii=False))


if __name__ == "__main__":
    main()
