-- 访客 1 次免费行程生成：允许行程与生成日志在访客期 user_id 为空（归属 guest_id），转正后回填 user_id
BEGIN;
ALTER TABLE trip_itinerary ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE trip_itinerary ADD COLUMN IF NOT EXISTS guest_id uuid;
ALTER TABLE ai_generation_log ALTER COLUMN user_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "IDX_trip_itinerary_guest_id" ON trip_itinerary (guest_id);
CREATE INDEX IF NOT EXISTS "IDX_ai_generation_log_trip_id" ON ai_generation_log (trip_id);
COMMIT;
