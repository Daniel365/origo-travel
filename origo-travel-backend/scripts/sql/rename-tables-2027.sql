-- 2027-01 表命名规范化原地改名脚本（需求 2，不兼容旧名）
-- 执行前提：后端进程已停止（防止 TypeORM 并发访问旧表名）。
-- PostgreSQL 的 ALTER TABLE RENAME 保留全部数据、主外键、索引与约束，零数据丢失。
BEGIN;

ALTER TABLE IF EXISTS public.user_benefit_selection RENAME TO app_user_benefit_selection;
ALTER TABLE IF EXISTS public.trip RENAME TO trip_itinerary;
ALTER TABLE IF EXISTS public.destination RENAME TO destination_country;
ALTER TABLE IF EXISTS public.attraction RENAME TO destination_attraction;
ALTER TABLE IF EXISTS public.recommended_route RENAME TO destination_route;
ALTER TABLE IF EXISTS public.prompt_template RENAME TO ai_prompt_template;
ALTER TABLE IF EXISTS public.notification RENAME TO notification_message;
ALTER TABLE IF EXISTS public.message_template RENAME TO notification_template;
ALTER TABLE IF EXISTS public.system_config RENAME TO common_system_config;
ALTER TABLE IF EXISTS public.site_config RENAME TO common_site_config;
ALTER TABLE IF EXISTS public.site_config_translation RENAME TO common_site_config_translation;
ALTER TABLE IF EXISTS public.email_captcha RENAME TO common_email_captcha;

COMMIT;
