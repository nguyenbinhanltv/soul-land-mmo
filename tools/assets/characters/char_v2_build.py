#!/usr/bin/env python3
"""
Bộ dựng Sprite Sheet Nhân Vật Chính Mới v2 (Phương án B — Dáng cao thanh tú 128×128).
Chạy bằng Python của Agent Sprite Forge (`tools/external/agent-sprite-forge/.venv`).

Đầu vào: ảnh concept 5 góc xoay nền phẳng #d8dde6 (Front, Front 3/4 R, Side R, Back 3/4, Back).
Đầu ra: 7 sprite sheet `char_<path>_<m|f>_<anim>.png` (5 hàng hướng × N khung, khung 128×128,
neo chân (64, 114), alpha nhị phân 0/255, viền chuẩn #1a1020, bảng màu lượng tử ≤ 52 màu).
"""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

FRAME = 128
ANCHOR_X = 64
ANCHOR_Y = 114
TARGET_HEIGHT = 102  # chiều cao thân chuẩn trong khung 128×128 (đầu ~y=12, chân y=114)
OUTLINE_RGB = np.array([0x1A, 0x10, 0x20], dtype=np.uint8)
DIRS5 = ["s", "se", "e", "ne", "n"]
ANIMS = [
    ("idle", 4),
    ("walk", 6),
    ("run", 6),
    ("attack", 6),
    ("cast", 6),
    ("hurt", 3),
    ("ult", 8),
]
MECHA_ANIMS = [
    ("idle", 4),
    ("walk", 6),
    ("attack", 6),
    ("ult", 8),
    ("eject", 5),
]


def remove_background(rgb: np.ndarray, bg_tol: float = 34.0) -> np.ndarray:
    """Tách nền phẳng #d8dde6 bằng flood-fill từ 4 biên + dọn hốc nền kẹt giữa tay/dải lụa/chân."""
    h, w, _ = rgb.shape
    corners = np.concatenate([
        rgb[:16, :16].reshape(-1, 3),
        rgb[:16, -16:].reshape(-1, 3),
        rgb[-16:, :16].reshape(-1, 3),
        rgb[-16:, -16:].reshape(-1, 3),
    ], axis=0)
    bg = np.median(corners, axis=0).astype(np.float32)

    diff = np.linalg.norm(rgb.astype(np.float32) - bg, axis=2)
    is_bg_cand = diff <= bg_tol

    # Flood-fill 4-lân cận từ 4 mép ảnh
    labeled, _ = ndimage.label(is_bg_cand)
    border_labels = set(np.unique(labeled[0, :])) | set(np.unique(labeled[-1, :])) | \
                    set(np.unique(labeled[:, 0])) | set(np.unique(labeled[:, -1]))
    border_labels.discard(0)
    bg_mask = np.isin(labeled, list(border_labels))

    # Dọn các khoảng trống nền kẹt bên trong giữa tay áo, dải lụa và hai chân:
    # Nền #d8dde6 có sắc xám-lam dịu (B >= R + 4, độ bão hòa thấp, gần bg) khác với áo kem ấm (R > B) và áo lam sáng.
    r = rgb[:, :, 0].astype(np.float32)
    g = rgb[:, :, 1].astype(np.float32)
    b = rgb[:, :, 2].astype(np.float32)
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    inner_bg = (~bg_mask) & (diff <= max(18.0, bg_tol - 10.0)) & (chroma <= 24.0) & (b >= r + 3.0)
    # Chỉ xóa hốc kín đủ lớn (>= 16 pixel) để không ăn vào mắt/ngọc
    in_lbl, in_n = ndimage.label(inner_bg)
    if in_n > 0:
        sizes = ndimage.sum(inner_bg, in_lbl, range(1, in_n + 1))
        big = [i + 1 for i, sz in enumerate(sizes) if sz >= 16]
        if big:
            bg_mask |= np.isin(in_lbl, big)

    fg = ~bg_mask
    # Gọt 1 vòng viền mờ màu nền (anti-halo JPEG/PNG)
    dilated_bg = ndimage.binary_dilation(bg_mask, iterations=1)
    edge = fg & dilated_bg
    halo = edge & (diff <= bg_tol + 24.0) & (chroma <= 26.0)
    fg[halo] = False

    # Giữ các mảng đủ lớn, bỏ bụi ảnh nhỏ < 30 px
    fg_lbl, fg_n = ndimage.label(fg)
    if fg_n > 0:
        sizes = ndimage.sum(fg, fg_lbl, range(1, fg_n + 1))
        keep = [i + 1 for i, sz in enumerate(sizes) if sz >= 30]
        fg = np.isin(fg_lbl, keep)
    return fg


def split_five_views(fg: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Tách đúng 5 góc xoay từ trái sang phải (s, se, e, nw/ne, n) theo khoảng chiếu X."""
    h, w = fg.shape
    col_sum = fg.sum(axis=0)
    occupied = col_sum > max(2, int(h * 0.008))

    # Gom các đoạn ngang liên tiếp thành ứng viên
    spans: list[tuple[int, int]] = []
    in_seg = False
    start = 0
    for x in range(w):
        if occupied[x] and not in_seg:
            start = x
            in_seg = True
        elif not occupied[x] and in_seg:
            spans.append((start, x - 1))
            in_seg = False
    if in_seg:
        spans.append((start, w - 1))

    # Gộp các dải quá sát nhau (ví dụ tà lụa tách nhẹ khỏi thân) cho tới khi còn 5 khối
    while len(spans) > 5:
        best_i = 0
        best_gap = 10**9
        for i in range(len(spans) - 1):
            gap = spans[i + 1][0] - spans[i][1]
            if gap < best_gap:
                best_gap = gap
                best_i = i
        spans[best_i] = (spans[best_i][0], spans[best_i + 1][1])
        spans.pop(best_i + 1)

    if len(spans) != 5:
        # Dự phòng chia 5 dải đều theo chiều rộng nếu ảnh dính nhau
        step = w / 5.0
        spans = [(int(round(i * step)), int(round((i + 1) * step)) - 1) for i in range(5)]

    boxes: list[tuple[int, int, int, int]] = []
    for x0, x1 in spans:
        sub = fg[:, x0 : x1 + 1]
        ys = np.where(sub.any(axis=1))[0]
        xs = np.where(sub.any(axis=0))[0]
        if len(ys) == 0 or len(xs) == 0:
            raise RuntimeError(f"Góc xoay tại x={x0}..{x1} bị rỗng sau khi tách nền!")
        boxes.append((x0 + int(xs[0]), int(ys[0]), x0 + int(xs[-1]) + 1, int(ys[-1]) + 1))
    return boxes


def inpaint_border(rgb: np.ndarray, fg: np.ndarray) -> np.ndarray:
    """Lấp màu nền bằng màu biên tiền cảnh gần nhất trước khi thu nhỏ để tránh lem xám."""
    out = rgb.copy()
    _, idx = ndimage.distance_transform_edt(~fg, return_indices=True)
    out[~fg] = rgb[idx[0][~fg], idx[1][~fg]]
    return out


def downscale_view(
    rgb: np.ndarray,
    fg: np.ndarray,
    box: tuple[int, int, int, int],
    scale: float,
    flip_h: bool = False,
) -> tuple[np.ndarray, np.ndarray]:
    """Thu nhỏ 1 góc xoay về canvas 128×128, neo chân tại (ANCHOR_X, ANCHOR_Y), trả (rgb, mask)."""
    x0, y0, x1, y1 = box
    crop_rgb = rgb[y0:y1, x0:x1]
    crop_fg = fg[y0:y1, x0:x1]
    if flip_h:
        crop_rgb = crop_rgb[:, ::-1].copy()
        crop_fg = crop_fg[:, ::-1].copy()

    filled = inpaint_border(crop_rgb, crop_fg)
    ch, cw = crop_fg.shape
    nw = max(4, int(round(cw * scale)))
    nh = max(4, int(round(ch * scale)))

    # Đảm bảo không tràn khung 128 (chừa biên cho hoạt ảnh và viền 1px)
    max_w = FRAME - 22
    max_h = TARGET_HEIGHT + 4
    if nw > max_w or nh > max_h:
        k = min(max_w / nw, max_h / nh)
        nw = max(4, int(round(nw * k)))
        nh = max(4, int(round(nh * k)))

    img_rgb = Image.fromarray(filled, mode="RGB").resize((nw, nh), Image.Resampling.LANCZOS)
    img_a = Image.fromarray((crop_fg.astype(np.uint8) * 255), mode="L").resize((nw, nh), Image.Resampling.LANCZOS)

    a_arr = np.array(img_a) >= 120
    rgb_arr = np.array(img_rgb, dtype=np.uint8)

    # Đặt vào khung 128×128 sao cho hàng chân thấp nhất chạm đúng ANCHOR_Y và tâm ngang nằm ở ANCHOR_X
    ys = np.where(a_arr.any(axis=1))[0]
    xs = np.where(a_arr.any(axis=0))[0]
    if len(ys) == 0:
        raise RuntimeError("Khung sau thu nhỏ bị trống!")
    bot_y = int(ys[-1])
    # Tính tâm X theo phần chân + thân dưới (65%..100%) để dáng cân khi xoay 5 hướng
    foot_band = a_arr[max(0, int(bot_y * 0.65)) : bot_y + 1, :]
    fx = np.where(foot_band.any(axis=0))[0]
    cx = float(fx.mean()) if len(fx) else float(xs.mean())

    ox = int(round(ANCHOR_X - cx))
    oy = ANCHOR_Y - bot_y

    canvas_rgb = np.zeros((FRAME, FRAME, 3), dtype=np.uint8)
    canvas_a = np.zeros((FRAME, FRAME), dtype=bool)

    sx0 = max(0, -ox)
    sy0 = max(0, -oy)
    dx0 = max(0, ox)
    dy0 = max(0, oy)
    copy_w = min(nw - sx0, FRAME - dx0)
    copy_h = min(nh - sy0, FRAME - dy0)
    if copy_w > 0 and copy_h > 0:
        canvas_rgb[dy0 : dy0 + copy_h, dx0 : dx0 + copy_w] = rgb_arr[sy0 : sy0 + copy_h, sx0 : sx0 + copy_w]
        canvas_a[dy0 : dy0 + copy_h, dx0 : dx0 + copy_w] = a_arr[sy0 : sy0 + copy_h, sx0 : sx0 + copy_w]

    return canvas_rgb, canvas_a


def quantize_views(views: list[tuple[np.ndarray, np.ndarray]], max_colors: int = 44) -> list[np.ndarray]:
    """Lượng tử bảng màu chung cho cả 5 hướng + vẽ viền ngoài #1a1020 sắc nét (trả mảng RGBA uint8)."""
    # Gom mọi pixel tiền cảnh để sinh bảng màu tối ưu nhất (dành chỗ cho OUTLINE_RGB và 3 màu nhấn hiệu ứng)
    fg_pixels = np.concatenate([rgb[a] for rgb, a in views], axis=0)
    # Đưa mảng pixel thành ảnh giả 2D để Pillow quantize MEDIANCUT cực nhanh và chính xác
    n_px = len(fg_pixels)
    side = int(math.ceil(math.sqrt(n_px)))
    pad = side * side - n_px
    if pad > 0:
        fg_pixels = np.vstack([fg_pixels, np.repeat(fg_pixels[:1], pad, axis=0)])
    sample_img = Image.fromarray(fg_pixels.reshape(side, side, 3), mode="RGB")
    pal_img = sample_img.quantize(colors=max_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal_rgb = np.array(pal_img.getpalette()[: max_colors * 3], dtype=np.uint8).reshape(-1, 3)

    # Nếu pixel quá tối (vốn là nét viền gốc của AI), ép thẳng về OUTLINE_RGB (#1a1020) cho đồng nhất tuyệt đối
    dark_dist = np.linalg.norm(pal_rgb.astype(np.float32) - OUTLINE_RGB.astype(np.float32), axis=1)
    pal_rgb[dark_dist < 28.0] = OUTLINE_RGB

    out_rgba: list[np.ndarray] = []
    for rgb, mask in views:
        rgba = np.zeros((FRAME, FRAME, 4), dtype=np.uint8)
        if mask.any():
            pts = rgb[mask].astype(np.float32)
            # Ánh xạ mỗi pixel tiền cảnh tới màu gần nhất trong bảng lượng tử
            dists = np.sum((pts[:, None, :] - pal_rgb[None, :, :].astype(np.float32)) ** 2, axis=2)
            nearest = pal_rgb[np.argmin(dists, axis=1)]
            rgba[mask, :3] = nearest
            rgba[mask, 3] = 255

        # Vẽ viền ngoài 1px bằng #1a1020 (4-lân cận) để đường biên luôn sắc, khớp chuẩn game
        rgba = ensure_outline(rgba)
        out_rgba.append(rgba)
    return out_rgba


def ensure_outline(rgba: np.ndarray) -> np.ndarray:
    """Đảm bảo viền ngoài sắc nét màu #1a1020 (chỉ tô pixel giáp nền chưa có viền tối, giữ alpha 0/255)."""
    out = rgba.copy()
    mask = out[:, :, 3] > 0
    if not mask.any():
        return out
    # Tìm các pixel nền kề 4-hướng với tiền cảnh (nhưng không tràn mép khung)
    struct = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=bool)
    dil = ndimage.binary_dilation(mask, structure=struct)
    ring = dil & (~mask)
    # Kiểm tra các pixel biên trong: nếu đã đủ tối thì không cần phình thêm ở phía đó
    dark = mask & (np.linalg.norm(out[:, :, :3].astype(np.float32) - OUTLINE_RGB.astype(np.float32), axis=2) < 35.0)
    dark_dil = ndimage.binary_dilation(dark, structure=struct)
    need_ring = ring & (~dark_dil)
    # Giữ an toàn mép trên/trái/phải 1px
    need_ring[0, :] = False
    need_ring[-1, :] = False
    need_ring[:, 0] = False
    need_ring[:, -1] = False
    out[need_ring, :3] = OUTLINE_RGB
    out[need_ring, 3] = 255

    # Mọi pixel alpha khác 0 đều khóa cứng 255
    out[:, :, 3] = np.where(out[:, :, 3] > 0, 255, 0).astype(np.uint8)
    return out


def shift_layer(img: np.ndarray, dx: int, dy: int) -> np.ndarray:
    """Dịch chuyển nguyên pixel sắc nét (không nội suy làm mờ)."""
    out = np.zeros_like(img)
    h, w, _ = img.shape
    sx0 = max(0, -dx)
    sy0 = max(0, -dy)
    dx0 = max(0, dx)
    dy0 = max(0, dy)
    cw = w - abs(dx)
    ch = h - abs(dy)
    if cw > 0 and ch > 0:
        out[dy0 : dy0 + ch, dx0 : dx0 + cw] = img[sy0 : sy0 + ch, sx0 : sx0 + cw]
    return out


def composite(dst: np.ndarray, src: np.ndarray) -> np.ndarray:
    out = dst.copy()
    m = src[:, :, 3] > 0
    out[m] = src[m]
    return out


def split_bands(base: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, int, int]:
    """Chia thân nhân vật thành 3 dải giải phẫu có vùng chồng mép (overlap) để khi nhún/thở không bao giờ hở khe ngang."""
    ys = np.where(base[:, :, 3].any(axis=1))[0]
    y_top, y_bot = int(ys[0]), int(ys[-1])
    h = max(1, y_bot - y_top)
    y_neck = y_top + int(round(h * 0.24))
    y_hip = y_top + int(round(h * 0.54))

    head = np.zeros_like(base)
    torso = np.zeros_like(base)
    legs = np.zeros_like(base)
    # Chồng mép +3px ở cổ và +5px ở hông/eo để thân trên nhún -3px vẫn liền khối hoàn hảo
    head[: min(FRAME, y_neck + 3)] = base[: min(FRAME, y_neck + 3)]
    torso[max(0, y_neck - 2) : min(FRAME, y_hip + 5)] = base[max(0, y_neck - 2) : min(FRAME, y_hip + 5)]
    legs[max(0, y_hip - 3) :] = base[max(0, y_hip - 3) :]
    return head, torso, legs, y_top, y_bot


def shear_legs(legs: np.ndarray, phase: float, amp_x: float, stride_y: int) -> np.ndarray:
    """Tạo bước sải chân/tà áo sắc nét (tách nửa trái/phải quanh tâm để bước chân xen kẽ)."""
    out = np.zeros_like(legs)
    h, w, _ = legs.shape
    ys = np.where(legs[:, :, 3].any(axis=1))[0]
    if len(ys) == 0:
        return out
    y0, y1 = int(ys[0]), int(ys[-1])
    span = max(1, y1 - y0)

    # Tách hai nửa trái/phải quanh tâm X của chân
    xs = np.where(legs[:, :, 3].any(axis=0))[0]
    mid_x = int(round(xs.mean())) if len(xs) else ANCHOR_X

    s = math.sin(phase)
    left_dx = int(round(s * amp_x))
    right_dx = int(round(-s * amp_x))
    left_dy = -stride_y if s > 0.3 else 0
    right_dy = -stride_y if s < -0.3 else 0

    for y in range(y0, y1 + 1):
        t = (y - y0) / span  # 0 ở hông -> 1 ở bàn chân (hông giữ dính, bàn chân bước mạnh nhất)
        ldx = int(round(left_dx * t))
        rdx = int(round(right_dx * t))
        ldy = int(round(left_dy * t))
        rdy = int(round(right_dy * t))

        # Nửa trái
        ny = y + ldy
        if 0 <= ny < h:
            row = legs[y, :mid_x]
            m = row[:, 3] > 0
            xs_l = np.where(m)[0]
            nx = xs_l + ldx
            ok = (nx >= 0) & (nx < w)
            out[ny, nx[ok]] = row[xs_l[ok]]

        # Nửa phải
        ny = y + rdy
        if 0 <= ny < h:
            row = legs[y, mid_x:]
            m = row[:, 3] > 0
            xs_r = np.where(m)[0] + mid_x
            nx = xs_r + rdx
            ok = (nx >= 0) & (nx < w)
            out[ny, nx[ok]] = legs[y, xs_r[ok]]
    return out


def add_soul_sparks(
    frame: np.ndarray,
    idx: int,
    total: int,
    accent_rgb: np.ndarray,
    bright_rgb: np.ndarray,
    radius_x: int = 24,
    radius_y: int = 12,
    center_y: int = 72,
    count: int = 5,
) -> np.ndarray:
    """Thêm hạt linh khí pixel sắc nét quanh thân khi thi triển kỹ năng (cast/ult), dùng màu trong bảng."""
    out = frame.copy()
    for k in range(count):
        ang = (idx / max(1, total)) * 2.0 * math.pi + (k * 2.0 * math.pi / count)
        px = int(round(ANCHOR_X + math.cos(ang) * radius_x))
        py = int(round(center_y + math.sin(ang) * radius_y - (k % 3) * 10))
        if 3 <= px < FRAME - 3 and 3 <= py < FRAME - 3:
            # Chữ thập pixel nhỏ + lõi sáng
            out[py - 1 : py + 2, px, :3] = accent_rgb
            out[py - 1 : py + 2, px, 3] = 255
            out[py, px - 1 : px + 2, :3] = accent_rgb
            out[py, px - 1 : px + 2, 3] = 255
            out[py, px, :3] = bright_rgb
            out[py, px, 3] = 255
    return out


def pick_accent_colors(views: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray]:
    """Lấy 2 màu nhấn sẵn có trong bảng màu của nhân vật (1 màu bão hòa nổi, 1 màu sáng nhất) để không phình tổng số màu."""
    pts = np.concatenate([v[v[:, :, 3] > 0, :3] for v in views], axis=0)
    uniq = np.unique(pts, axis=0)
    r = uniq[:, 0].astype(np.float32)
    g = uniq[:, 1].astype(np.float32)
    b = uniq[:, 2].astype(np.float32)
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    accent = uniq[int(np.argmax(sat + lum * 0.25))]
    bright = uniq[int(np.argmax(lum))]
    return accent.astype(np.uint8), bright.astype(np.uint8)


def dir_forward_x(dir_idx: int) -> int:
    """Chiều tiến tới trên màn hình theo 5 hàng (s=0, se=+1, e=+1, ne=+1, n=0)."""
    return [0, 1, 1, 1, 0][dir_idx]


def synthesize_anim(
    views: list[np.ndarray],
    anim_name: str,
    n_frames: int,
    accent: np.ndarray,
    bright: np.ndarray,
) -> Image.Image:
    """Dựng 1 sprite sheet (FRAME*n_frames × FRAME*5) cho 1 động tác đủ 5 hướng."""
    sheet = np.zeros((FRAME * 5, FRAME * n_frames, 4), dtype=np.uint8)

    for r, base in enumerate(views):
        head, torso, legs, _yt, _yb = split_bands(base)
        fwd = dir_forward_x(r)

        for c in range(n_frames):
            t = c / max(1, n_frames)
            phase = t * 2.0 * math.pi

            if anim_name == "idle":
                # Nhịp thở dịu & tà áo khẽ lay
                bob = -1 if c in (1, 2) else 0
                sway = 1 if c == 1 else (-1 if c == 3 else 0)
                f = composite(shift_layer(legs, 0, 0), shift_layer(torso, 0, bob))
                f = composite(f, shift_layer(head, 0, bob))
                if sway:
                    # Khẽ lay phần vạt dưới 1px
                    ys = np.where(f[:, :, 3].any(axis=1))[0]
                    if len(ys):
                        hem_y = int(ys[-1]) - 8
                        f[hem_y : int(ys[-1]) - 1] = shift_layer(f, sway, 0)[hem_y : int(ys[-1]) - 1]

            elif anim_name == "walk":
                bob = [0, -2, -1, 0, -2, -1][c]
                lean = fwd * (1 if c in (1, 2, 4, 5) else 0)
                leg_f = shear_legs(legs, phase, amp_x=2.4 if fwd else 1.4, stride_y=2)
                f = composite(leg_f, shift_layer(torso, lean, bob))
                f = composite(f, shift_layer(head, lean, bob))

            elif anim_name == "run":
                bob = [0, -3, -2, 0, -3, -2][c]
                lean = fwd * [2, 3, 3, 2, 3, 3][c]
                leg_f = shear_legs(legs, phase, amp_x=4.2 if fwd else 2.2, stride_y=3)
                f = composite(leg_f, shift_layer(torso, lean, bob))
                f = composite(f, shift_layer(head, lean + fwd, bob))

            elif anim_name == "attack":
                # Lấy đà -> lao chưởng/kiếm bùng nổ -> giữ thế -> thu về
                lunge_seq = [-3, -2, 5, 6, 3, 0]
                bob_seq = [0, 1, -1, 0, 0, 0]
                lx = fwd * lunge_seq[c]
                ly = bob_seq[c] + (2 if fwd == 0 and c in (2, 3) else 0)
                leg_dx = int(round(lx * 0.45))
                f = composite(shift_layer(legs, leg_dx, 0), shift_layer(torso, lx, ly))
                f = composite(f, shift_layer(head, lx, ly))
                if c in (2, 3):
                    # Vòng cung kiếm khí / chưởng lực hình trăng khuyết sắc nét (pixel crescent)
                    cx_arc = ANCHOR_X + (fwd * 18 if fwd else 0)
                    cy_arc = 62 + (6 if r == 0 else (-8 if r == 4 else 0))
                    rad = 16 if c == 2 else 19
                    for deg in range(-58, 62, 4):
                        ang = math.radians(deg + (0 if fwd else (90 if r == 0 else -90)))
                        px = int(round(cx_arc + math.cos(ang) * rad))
                        py = int(round(cy_arc + math.sin(ang) * (rad * 0.72)))
                        if 3 <= px < FRAME - 3 and 3 <= py < FRAME - 3:
                            is_core = abs(deg) < 28
                            f[py, px, :3] = bright if is_core else accent
                            f[py, px, 3] = 255
                            px2 = px + (1 if fwd else 0)
                            py2 = py + (0 if fwd else 1)
                            if 3 <= px2 < FRAME - 3 and 3 <= py2 < FRAME - 3:
                                f[py2, px2, :3] = accent
                                f[py2, px2, 3] = 255

            elif anim_name == "cast":
                # Tụ lực -> phiêu phù niệm quyết -> hạ xuống
                lift = [1, -2, -4, -5, -3, -1][c]
                f = composite(shift_layer(legs, 0, lift), shift_layer(torso, 0, lift))
                f = composite(f, shift_layer(head, 0, lift - (1 if c in (2, 3) else 0)))
                if c in (1, 2, 3, 4):
                    f = add_soul_sparks(f, c, n_frames, accent, bright, radius_x=22, radius_y=10, center_y=68 + lift, count=4)

            elif anim_name == "hurt":
                recoil = [-3, -2, 0][c]
                rx = (-fwd if fwd else 1) * recoil
                ry = [-1, 1, 0][c]
                f = composite(shift_layer(legs, rx // 2, 0), shift_layer(torso, rx, ry))
                f = composite(f, shift_layer(head, rx + (-fwd if c == 0 else 0), ry))
                if c == 0:
                    # Khung 0 chớp viền va chạm sạch ở mép trên (không chấm lỗ chỗ)
                    m = f[:, :, 3] > 0
                    inner_edge = m & (~ndimage.binary_erosion(m, iterations=1))
                    top_half = np.arange(FRAME)[:, None] < 58
                    f[inner_edge & top_half, :3] = bright

            elif anim_name == "ult":
                # Tụ khí -> bay cao bộc phát Võ Hồn/Đạo Vực -> đáp đất uy dũng
                lift = [2, -2, -5, -8, -9, -7, -3, 0][c]
                f = composite(shift_layer(legs, 0, lift), shift_layer(torso, 0, lift))
                f = composite(f, shift_layer(head, 0, lift - (1 if 2 <= c <= 5 else 0)))
                if 1 <= c <= 6:
                    f = add_soul_sparks(f, c, n_frames, accent, bright, radius_x=int(FRAME * 0.22), radius_y=int(FRAME * 0.11), center_y=int(FRAME * 0.5) + lift, count=7)
            elif anim_name == "eject":
                # Cơ Giáp mở khoang lái đẩy phi công bật lên + lóe tia phản lực
                shake = [-2, 2, -1, 0, 0][c]
                drop = [0, 1, 2, 1, 0][c]
                f = composite(shift_layer(legs, 0, drop), shift_layer(torso, shake, drop))
                f = composite(f, shift_layer(head, shake, drop - (3 if c in (1, 2) else 0)))
                if c in (1, 2, 3):
                    f = add_soul_sparks(f, c, n_frames, accent, bright, radius_x=int(FRAME * 0.20), radius_y=int(FRAME * 0.14), center_y=int(FRAME * 0.32), count=6)
            else:
                f = base.copy()

            # Đảm bảo khung sạch, alpha nhị phân 0/255 và có viền #1a1020
            f = ensure_outline(f)
            sheet[r * FRAME : (r + 1) * FRAME, c * FRAME : (c + 1) * FRAME] = f

    return Image.fromarray(sheet, mode="RGBA")


def build_contact_sheet(out_dir: Path, tag: str, views: list[np.ndarray], sheets: dict[str, Image.Image]) -> Path:
    """Xuất bảng xem trước nhanh (5 hướng gốc + khung tiêu biểu các động tác) vào thư mục nguồn."""
    cols = 8
    rows = 3
    canvas = Image.new("RGBA", (cols * FRAME, rows * FRAME), (30, 26, 40, 255))
    for i, v in enumerate(views):
        canvas.paste(Image.fromarray(v, mode="RGBA"), (i * FRAME, 0), Image.fromarray(v, mode="RGBA"))
    ult_img = sheets["ult"]
    for i, fc in enumerate([1, 3, 5]):
        tile = ult_img.crop((fc * FRAME, 0, (fc + 1) * FRAME, FRAME))
        canvas.paste(tile, ((5 + i) * FRAME, 0), tile)
    walk_img = sheets["walk"]
    for c in range(6):
        tile = walk_img.crop((c * FRAME, 1 * FRAME, (c + 1) * FRAME, 2 * FRAME))
        canvas.paste(tile, (c * FRAME, FRAME), tile)
    alt2 = sheets.get("hurt") or sheets.get("eject")
    if alt2 is not None:
        for c in range(2):
            tile = alt2.crop((c * FRAME, 1 * FRAME, (c + 1) * FRAME, 2 * FRAME))
            canvas.paste(tile, ((6 + c) * FRAME, FRAME), tile)
    atk_img = sheets["attack"]
    for c in range(6):
        tile = atk_img.crop((c * FRAME, 2 * FRAME, (c + 1) * FRAME, 3 * FRAME))
        canvas.paste(tile, (c * FRAME, 2 * FRAME), tile)
    alt3 = sheets.get("cast") or sheets.get("eject")
    if alt3 is not None:
        for i, c in enumerate([1, 2]):
            tile = alt3.crop((c * FRAME, 0, (c + 1) * FRAME, FRAME))
            canvas.paste(tile, ((6 + i) * FRAME, 2 * FRAME), tile)

    out_file = out_dir / f"preview_{tag}.png"
    canvas.save(out_file)
    return out_file


def main() -> None:
    global FRAME, ANCHOR_X, ANCHOR_Y, TARGET_HEIGHT
    ap = argparse.ArgumentParser(description="Build CustomRigV2 128x128 (or Mecha 160x160) sprite sheets from 5-view Option B master.")
    ap.add_argument("--input", required=True, help="Ảnh master 5 góc xoay (PNG/JPG)")
    ap.add_argument("--mode", default="char", choices=["char", "mecha"], help="char (128x128) hoặc mecha (160x160)")
    ap.add_argument("--path", default="hon_su", help="Mã con đường (hon_su, hon_dao, dau_khai, co_giap, ta_hon, the_tu)")
    ap.add_argument("--sex", default="m", choices=["m", "f"], help="Giới tính m hoặc f (chế độ char)")
    ap.add_argument("--tier", default="hoang", choices=["hoang", "tu", "hac", "hong"], help="Bậc Cơ Giáp (chế độ mecha)")
    ap.add_argument("--out-dir", required=True, help="Thư mục xuất PNG")
    ap.add_argument("--preview-dir", default="", help="Thư mục lưu ảnh preview kiểm mắt (tùy chọn)")
    ap.add_argument("--flip-ne", action="store_true", default=True, help="Lật ngang góc #4 (NW -> NE)")
    ap.add_argument("--no-flip-ne", dest="flip_ne", action="store_false")
    ap.add_argument("--bg-tol", type=float, default=34.0, help="Ngưỡng tách nền RGB")
    ap.add_argument("--max-colors", type=int, default=44, help="Số màu lượng tử tối đa (<= 56)")
    args = ap.parse_args()

    if args.mode == "mecha":
        FRAME = 160
        ANCHOR_X = 80
        ANCHOR_Y = 144
        TARGET_HEIGHT = 132
        anim_list = MECHA_ANIMS
        prefix = f"mecha_{args.tier}"
    else:
        anim_list = ANIMS
        prefix = f"char_{args.path}_{args.sex}"

    src_path = Path(args.input)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    im = Image.open(src_path).convert("RGB")
    rgb = np.array(im, dtype=np.uint8)
    fg = remove_background(rgb, bg_tol=args.bg_tol)
    boxes = split_five_views(fg)

    # Dùng chung một hệ số scale cho cả 5 hướng để chiều cao đầu-chân đồng nhất 100%
    heights = [b[3] - b[1] for b in boxes]
    ref_h = float(np.median(heights))
    scale = TARGET_HEIGHT / max(1.0, ref_h)

    raw_views: list[tuple[np.ndarray, np.ndarray]] = []
    for idx, box in enumerate(boxes):
        flip_h = args.flip_ne and (idx == 3)
        raw_views.append(downscale_view(rgb, fg, box, scale=scale, flip_h=flip_h))

    views = quantize_views(raw_views, max_colors=args.max_colors)
    accent, bright = pick_accent_colors(views)

    sheets: dict[str, Image.Image] = {}
    outputs = []
    for anim_name, n_frames in anim_list:
        sheet = synthesize_anim(views, anim_name, n_frames, accent, bright)
        key = f"{prefix}_{anim_name}"
        out_file = out_dir / f"{key}.png"
        sheet.save(out_file, optimize=True)
        sheets[anim_name] = sheet
        arr = np.array(sheet)
        opaque = arr[arr[:, :, 3] > 0, :3]
        uniq_c = len(np.unique(opaque.reshape(-1, 3), axis=0))
        outputs.append({"key": key, "file": str(out_file), "size": [sheet.width, sheet.height], "colors": uniq_c})

    preview_path = ""
    if args.preview_dir:
        pdir = Path(args.preview_dir)
        pdir.mkdir(parents=True, exist_ok=True)
        preview_path = str(build_contact_sheet(pdir, prefix, views, sheets))

    print(json.dumps({
        "ok": True,
        "mode": args.mode,
        "prefix": prefix,
        "boxes": boxes,
        "scale": round(scale, 4),
        "outputs": outputs,
        "preview": preview_path,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
