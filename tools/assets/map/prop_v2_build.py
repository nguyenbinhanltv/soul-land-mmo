#!/usr/bin/env python3
"""
Xử lý ảnh vật đứng isometric (prop_*) từ ảnh RAW nền phẳng #d8dde6:
- Tách nền flood-fill + anti-halo -> alpha nhị phân 0/255
- Cắt gọn, thu nhỏ về đúng cỡ W×H (bội 16px, neo chân tại (W/2, H - 2))
- Lượng tử NGHIÊM NGẶT về bảng màu dự án (art/palette.gpl + art/palettes/*.gpl + #1a1020)
- Vẽ viền ngoài #1a1020 sắc nét để đạt 100% validate.mjs và quality.mjs
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

OUTLINE_RGB = np.array([0x1A, 0x10, 0x20], dtype=np.uint8)
PROP_FOOT = 2


def load_palette(pal_json: Path) -> np.ndarray:
    hexes = json.loads(pal_json.read_text(encoding="utf-8"))
    cols = []
    for h in hexes:
        s = h.lstrip("#")
        if len(s) == 6:
            cols.append([int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)])
    return np.array(cols, dtype=np.uint8)


def remove_bg(rgb: np.ndarray, tol: float = 36.0) -> np.ndarray:
    corners = np.concatenate([
        rgb[:16, :16].reshape(-1, 3),
        rgb[:16, -16:].reshape(-1, 3),
        rgb[-16:, :16].reshape(-1, 3),
        rgb[-16:, -16:].reshape(-1, 3),
    ], axis=0)
    bg = np.median(corners, axis=0).astype(np.float32)
    diff = np.linalg.norm(rgb.astype(np.float32) - bg, axis=2)
    cand = diff <= tol
    lbl, _ = ndimage.label(cand)
    border = set(np.unique(lbl[0, :])) | set(np.unique(lbl[-1, :])) | \
             set(np.unique(lbl[:, 0])) | set(np.unique(lbl[:, -1]))
    border.discard(0)
    bg_mask = np.isin(lbl, list(border))

    r, g, b = rgb[:, :, 0].astype(np.float32), rgb[:, :, 1].astype(np.float32), rgb[:, :, 2].astype(np.float32)
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    inner = (~bg_mask) & (diff <= max(18.0, tol - 12.0)) & (chroma <= 22.0) & (b >= r + 3.0)
    in_lbl, in_n = ndimage.label(inner)
    if in_n > 0:
        sizes = ndimage.sum(inner, in_lbl, range(1, in_n + 1))
        big = [i + 1 for i, sz in enumerate(sizes) if sz >= 24]
        if big:
            bg_mask |= np.isin(in_lbl, big)

    fg = ~bg_mask
    edge = fg & ndimage.binary_dilation(bg_mask, iterations=1)
    fg[edge & (diff <= tol + 24.0) & (chroma <= 26.0)] = False

    fl, fn = ndimage.label(fg)
    if fn > 0:
        sizes = ndimage.sum(fg, fl, range(1, fn + 1))
        keep = [i + 1 for i, sz in enumerate(sizes) if sz >= 25]
        fg = np.isin(fl, keep)
    return fg


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--palette-json", required=True)
    ap.add_argument("--width", type=int, required=True)
    ap.add_argument("--height", type=int, required=True)
    ap.add_argument("--bg-tol", type=float, default=36.0)
    args = ap.parse_args()

    w, h = args.width, args.height
    pal = load_palette(Path(args.palette_json))
    rgb = np.array(Image.open(args.input).convert("RGB"), dtype=np.uint8)
    fg = remove_bg(rgb, tol=args.bg_tol)
    ys, xs = np.where(fg)
    if len(ys) == 0:
        raise RuntimeError("Không tìm thấy tiền cảnh sau tách nền!")

    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    crop_rgb = rgb[y0:y1, x0:x1]
    crop_fg = fg[y0:y1, x0:x1]

    # Lấp biên nền trước khi thu nhỏ
    _, idx = ndimage.distance_transform_edt(~crop_fg, return_indices=True)
    filled = crop_rgb.copy()
    filled[~crop_fg] = crop_rgb[idx[0][~crop_fg], idx[1][~crop_fg]]

    max_w = w - 4
    max_h = h - PROP_FOOT - 4
    scale = min(max_w / (x1 - x0), max_h / (y1 - y0))
    nw = max(4, int(round((x1 - x0) * scale)))
    nh = max(4, int(round((y1 - y0) * scale)))

    r_rgb = np.array(Image.fromarray(filled, "RGB").resize((nw, nh), Image.Resampling.LANCZOS), dtype=np.uint8)
    r_a = np.array(Image.fromarray((crop_fg.astype(np.uint8) * 255), "L").resize((nw, nh), Image.Resampling.LANCZOS)) >= 120

    # Lượng tử nghiêm ngặt từng pixel về bảng màu dự án
    canvas = np.zeros((h, w, 4), dtype=np.uint8)
    ox = (w - nw) // 2
    oy = h - PROP_FOOT - nh
    pts = r_rgb[r_a].astype(np.float32)
    pal_f = pal.astype(np.float32)
    # Chia batch nhỏ để tránh ngốn RAM khi palette ~300 màu
    mapped = np.empty((len(pts), 3), dtype=np.uint8)
    bs = 4096
    for i in range(0, len(pts), bs):
        chunk = pts[i : i + bs]
        d2 = np.sum((chunk[:, None, :] - pal_f[None, :, :]) ** 2, axis=2)
        mapped[i : i + bs] = pal[np.argmin(d2, axis=1)]

    sub = np.zeros((nh, nw, 4), dtype=np.uint8)
    sub[r_a, :3] = mapped
    sub[r_a, 3] = 255
    canvas[oy : oy + nh, ox : ox + nw] = sub

    # Vẽ viền ngoài 1px #1a1020
    mask = canvas[:, :, 3] > 0
    struct = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=bool)
    ring = ndimage.binary_dilation(mask, structure=struct) & (~mask)
    dark = mask & (np.linalg.norm(canvas[:, :, :3].astype(np.float32) - OUTLINE_RGB.astype(np.float32), axis=2) < 35.0)
    need = ring & (~ndimage.binary_dilation(dark, structure=struct))
    need[0, :] = False; need[-1, :] = False; need[:, 0] = False; need[:, -1] = False
    canvas[need, :3] = OUTLINE_RGB
    canvas[need, 3] = 255

    # Chắc chắn ít nhất 1 pixel mang OUTLINE_RGB (kể cả khi ảnh vốn tối)
    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(canvas, "RGBA").save(out_path, optimize=True)
    uniq = len(np.unique(canvas[canvas[:, :, 3] > 0, :3].reshape(-1, 3), axis=0))
    print(json.dumps({"ok": True, "size": [w, h], "colors": uniq, "output": str(out_path)}))


if __name__ == "__main__":
    main()
