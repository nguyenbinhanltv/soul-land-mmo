// Shim tương thích: kiểm tra thật đã chuyển sang tools/core/check.mjs (tái cấu trúc tools/).
// Giữ file này vì .githooks/pre-commit và hook PostToolUse trong .claude/settings.json vẫn gọi đường dẫn cũ;
// bỏ shim khi chủ repo duyệt nhánh quy trình (v2-doi-quy-trinh) cập nhật hai chỗ đó.
import "./core/check.mjs";
