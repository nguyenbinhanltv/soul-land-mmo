-- Kiến trúc v2 (Giai đoạn C): Đa Nhân Vật (tối đa 3 ô / tài khoản), Giới tính Nam/Nữ, 6 Con Đường Tu Luyện.
-- Chạy lại an toàn (idempotent), bật RLS không tạo policy theo luật dự án.

CREATE TABLE IF NOT EXISTS player_chars (
  id          serial PRIMARY KEY,
  account_id  bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slot        smallint NOT NULL CHECK (slot >= 1 AND slot <= 3),
  name        text NOT NULL,
  name_key    text NOT NULL,
  gender      text NOT NULL DEFAULT 'male' CHECK (gender IN ('male', 'female')),
  path        text NOT NULL DEFAULT 'hon_su' CHECK (path IN ('hon_su', 'hon_dao', 'dau_khai', 'co_giap', 'ta_hon', 'the_tu')),
  level       smallint NOT NULL DEFAULT 1 CHECK (level >= 1 AND level <= 100),
  xp          bigint NOT NULL DEFAULT 0 CHECK (xp >= 0),
  appearance  jsonb NOT NULL DEFAULT '{}'::jsonb,
  path_data   jsonb NOT NULL DEFAULT '{}'::jsonb,
  repath_used boolean NOT NULL DEFAULT false,
  map_id      text NOT NULL DEFAULT 'thanh_hon_thon',
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS player_chars_acc_slot_alive
  ON player_chars (account_id, slot) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS player_chars_name_alive
  ON player_chars (name_key) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS player_chars_acc_idx
  ON player_chars (account_id) WHERE deleted_at IS NULL;

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS active_char_id integer NULL;

-- Tự động nâng cấp tài khoản v1 đã có võ hồn sang Ô nhân vật #1 (Hồn Sư Truyền Thống v2), không mất dữ liệu.
INSERT INTO player_chars (account_id, slot, name, name_key, gender, path, level, xp, map_id, path_data)
SELECT
  a.id,
  1,
  a.name,
  COALESCE(a.name_key, lower(a.name)),
  CASE WHEN COALESCE(a.sex, 0) = 1 THEN 'female' ELSE 'male' END,
  'hon_su',
  GREATEST(1, LEAST(100, COALESCE((SELECT MAX(v.level) FROM vohons v WHERE v.account_id = a.id), 1))),
  0,
  COALESCE(a.map_id, 'thanh_hon_thon'),
  jsonb_build_object(
    'mainVohon', COALESCE((SELECT v.vohon FROM vohons v WHERE v.id = a.active_vohon), 'lam_ngan_thao'),
    'twinUnlocked', COALESCE((SELECT MAX(v.level) FROM vohons v WHERE v.account_id = a.id), 1) >= 50,
    'spiritActive', false
  )
FROM accounts a
WHERE EXISTS (SELECT 1 FROM vohons v WHERE v.account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM player_chars pc WHERE pc.account_id = a.id AND pc.deleted_at IS NULL)
ON CONFLICT DO NOTHING;

UPDATE accounts a
SET active_char_id = (
  SELECT pc.id FROM player_chars pc
  WHERE pc.account_id = a.id AND pc.deleted_at IS NULL
  ORDER BY pc.slot ASC LIMIT 1
)
WHERE a.active_char_id IS NULL
  AND EXISTS (SELECT 1 FROM player_chars pc WHERE pc.account_id = a.id AND pc.deleted_at IS NULL);

ALTER TABLE player_chars ENABLE ROW LEVEL SECURITY;
