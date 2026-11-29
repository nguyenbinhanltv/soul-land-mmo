# Phòng Tập Dev v2.0 — Vạn Đạo Diễn Võ Trường (Dev Sandbox / Test Gym)

Môi trường kiểm thử độc lập, cách ly hoàn toàn với production, cho phép kiểm chứng trực quan toàn bộ **Bản đồ 100×80 & Prop Isometric v2**, **Hệ thống Chiến đấu 6 Con Đường (Combo 3 nhịp + 4 kỹ năng Q/E/C/V + 2 bị động + Tuyệt kỹ R + Phản ứng Trạng thái)**, **UI/UX Kit v2 "Thủy Mặc Thần Kim"**, **8 NPC Tương tác + 4 Thực thể Thí luyện Thông minh**, và **Telemetry Lab**.

## 1. Cách khởi chạy (vào thẳng trong ~1 giây)

```bash
npm run dev:sandbox
```

Lệnh này chạy song song:
- **Server** với `DEV_SANDBOX=1 GAME_TEST=1 PERF_LOG=1` ở chế độ **RAM sạch** (tự động xóa `DATABASE_URL` và `REDIS_URL`, tuyệt đối không chạm dữ liệu thật).
- **Client Vite** tại `http://localhost:5173/choi/?sandbox=1` — tự đăng nhập tài khoản RAM `"Dev Sandbox"` (mức `max`), vào thẳng phòng `sandbox` (`phong_tap_dev`).

Có thể chọn preset lúc mở trang bằng query `?sandbox=1&preset=moi` hoặc `?sandbox=1&preset=giua-game`.

## 2. Cơ chế cách ly an toàn (Fail-Closed)

- Khi **không** đặt `DEV_SANDBOX=1` (mặc định trên production):
  - `POST /api/dev/sandbox-login` trả `404`.
  - Phòng Colyseus `"sandbox"` không được đăng ký (`joinOrCreate("sandbox")` bị từ chối).
  - `loadMap("phong_tap_dev")` từ chối nạp.
  - Đã được kiểm định tự động trong `npm run test:gate --prefix server`.
- Trên client, toàn bộ mã `client/src/sandbox/*` được nạp động (`import("./sandbox/index.ts")`) chỉ khi có `?sandbox=1`. 6 prop đặc thù (`prop_sb_*`) chỉ ánh xạ khi `mapId === "phong_tap_dev"`, không làm đổi `tiles.json` hay atlas của 11 bản đồ sản phẩm.

## 3. Bố cục 6 phân khu (`phong_tap_dev`, 100×80 ô) & Phím tắt

| Phím tắt | Khu vực / Tính năng | Chức năng kiểm thử chính |
|---|---|---|
| `F1` | **Khu 0 · Vạn Đạo Quảng Trường & NPC** | Điểm spawn `(50, 29)`, Cổng Tam Quan Vạn Đạo, 4 Trụ Trận Pháp, 4 Cây Ngân Hạnh Kim Quang, 8 NPC tương tác (`[F]` mở hộp thoại Giấy Dó Ngà + Ấn Chu Sa). |
| `F2` | **Khu 1 · Lôi Đài Chiến Đấu & DPS** | 3 Mộc Nhân/Thiết Nhân DPS (`D1: 0 Thủ`, `D2: Thủ chuẩn`, `D3: Khiên 500k`) + vòng chia khoảng cách `64/128/192px` + triệu hồi **Cự Thú Ma Đạo (Boss 3 Pha · 1.5M HP)**. |
| `F3` | **Khu 2 · Thí Luyện Phản Đòn & Puppet** | **D4 · Huyễn Ảnh Sát Thủ (Parry Trainer)** phát đòn cảnh báo đỏ `0.85s` mỗi `3.6s` để luyện **Hoàn Mỹ Phản Chấn `0.4s`**, cùng Puppet Đồng đội & Đối thủ PvP. |
| `F4` | **Khu 3 · Vật lý, Bẫy & Đua Tốc Độ** | Khe hẹp 1/2/3 ô, góc chữ L & cột `1×1`, tường chặn lướt, bụi mềm, sông + cầu gỗ kiểm thử dự đoán mạng & Server Ghost. |
| `F5` | **Khu 4 · Xưởng Cơ Giáp & Sân Khấu 8 Hướng** | Bệ Bảo Dưỡng Cơ Giáp (`160×96`), Lò Đoán Tạo Đấu Khải (`112×96`), bệ trình diễn 12 Hero Phương án B `128×128` + 4 Cơ Giáp Khổng Lồ `160×160`. |
| `F6` | **Khu 5 · Vườn Địa Hình, Ánh Sáng & Huyết Đàn** | 8 dải địa hình biome, Huyết Đàn Thánh Linh, Huyết Ảnh Thánh Sứ, bảng màu vùng `REGIONS.phong_tap_dev` ngày/đêm & thanh trượt giờ `00:00–24:00`. |
| `Space` | **Chuỗi Liên Kích 3 Nhịp** | Đánh combo 3 bước riêng cho từng Đạo (và bộ Cơ Giáp riêng khi đang lái Cơ Giáp), tự đặt lại sau `2.4s`. |
| `Q / E / C / V` | **4 Kỹ Năng Chủ Động** | Bộ 4 chiêu data-driven từ `shared/pathSkills.ts` (tự chuyển sang 4 chiêu Cơ Giáp khi nhập khoang), hỗ trợ Lướt kèm Tàn ảnh, Hút gom, Phản Chấn `0.4s`, và 4 Phản ứng Trạng thái. |
| `R` | **Tuyệt Kỹ & Siêu Trạng Thái** | Pháp Tướng & Lĩnh Vực, Định Trang Hồn Đạo Pháo, Toàn Thân Đấu Khải bay, Triệu Hồi / Eject Cơ Giáp, Tâm Ma Bạo Tẩu, Long Thần Biến. |
| `F` | **Tương tác NPC gần nhất** | Mở hộp thoại Giấy Dó Ngà + Ấn Chu Sa của 8 NPC (đổi Đạo/Giới tính, rèn 1–4 Tự Đấu Khải, đổi bậc Cơ Giáp, triệu hồi Boss 3 Pha, cấp vật phẩm, nhận bài thí luyện). |
| `F9` | **Docked Inspector & Rail** | Ẩn/hiện Bảng Điều Khiển 6 tab; khi thu gọn sẽ neo thành thanh icon mỏng bên mép phải. |
| `F10` | **Reset State** | Dọn quái sinh thêm, đồ rơi, puppet, trạng thái, hồi đầy HP/MP/CD và đưa về Khu 0. |

## 4. UI/UX Kit v2 "Thủy Mặc Thần Kim" & Telemetry Lab

- **Zero-Overlap HUD (`body.sb-mode`)**: tự ẩn thanh kỹ năng cũ và khung hướng dẫn tân thủ; gom toàn bộ Combo 3 nhịp, Thanh Tài nguyên (có mốc Quá Áp 70–90% / Tâm Ma ≥80%), 4 nút `Q/E/C/V` có bộ đếm hồi chiêu trực tiếp, 2 bị động và nút `R` vào Cụm Hành Động phía dưới giữa.
- **Boss / Target Bar (Top-Center)**: hiển thị HP, Khiên, Pha Boss (`1/3..3/3`), Dấu ấn Trạng thái (`Cộng Hưởng`, `Cảm Điện`, `Huyết Ấn`, `Phá Giáp`) và Thanh Gồng Đòn Cảnh Báo Đỏ.
- **Telemetry Lab (Tab `DPS & Lab`)**: vẽ biểu đồ Sparkline DPS, bảng phân rã `%` sát thương theo từng chiêu/phản ứng và nút **Xuất JSON** phục vụ cân bằng số liệu.
- **Âm thanh chiến đấu 3 lớp (`client/src/sandbox/combatAudio.ts`)**: tổng hợp Web Audio 3 lớp (Transient + Body + Tail) với biến thiên cao độ theo nhịp combo, không tăng dung lượng asset nhị phân.

## 5. Tái tạo bản đồ & prop Phòng Tập Dev

```bash
node tools/core/build-sandbox-map.mjs
```

Sinh tự động `shared/assets/phong_tap_dev.json` (`100×80`) và minimap `shared/assets/mini/phong_tap_dev.png` (`200×160`).
