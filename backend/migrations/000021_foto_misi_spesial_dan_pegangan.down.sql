ALTER TABLE arutha_user
    DROP COLUMN IF EXISTS username_changed_at;

ALTER TABLE arutha_global_quest_submissions
    DROP COLUMN IF EXISTS proof_image_url;

ALTER TABLE arutha_global_quests
    DROP COLUMN IF EXISTS kewajiban_foto;
