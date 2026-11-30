-- 2026-11-30 店舗データの大きさの調べ 手順 7(読むだけ・何も変えない)
--   ・すべて SELECT だけです。データは 1 文字も変わりません。version を上げる必要もありません。
--   ・出てくるのは「店舗キー」「項目の名前(プログラム上の名前)」「大きさ(KB)」「件数」「年月」だけで、
--     利用者・ケアマネの名前、名刺の写真の中身、記録の中身は出ません。
--   ・目的: 手順 4(11/30)で、扇橋店の各種設定 661 KB のうち 624 KB が「ケアマネ担当者の名簿」と分かりました。
--           名刺の写真が店舗データの中に入っているためです。ほかの店舗も同じかどうかと、まだ内訳の分かっていない残りを見ます。
--           設計書: docs/計画/2026-11-30_店舗データを軽くする設計_本部確認用.md
--   ・Supabase の SQL Editor に、手順ごとに貼って実行してください。結果は表の Export(CSV)か画面の写真でください。

-- ────────────────────────────────────────────────────────────
-- 手順 7-A: 全店舗の大きさ(1 店舗 1 行)
--   total_kb=店舗データ全体 / cm_kb=ケアマネ担当者の名簿 / card_n・card_kb=その中の名刺の写真の枚数と大きさ
--   msr_kb=月ごとの提供記録の控え / diary_kb=日誌 / transport_kb=送迎表 / faxdata_kb=休み連絡の控え / version=いまの版
-- ────────────────────────────────────────────────────────────
select s.key as store,
       round(length(s.data::text) / 1024.0, 1) as total_kb,
       round(length(coalesce(s.data->'systemSettings'->'careManagers', '[]'::jsonb)::text) / 1024.0, 1) as cm_kb,
       (select count(*)
          from jsonb_array_elements(case when jsonb_typeof(s.data->'systemSettings'->'careManagers') = 'array' then s.data->'systemSettings'->'careManagers' else '[]'::jsonb end) c,
               jsonb_array_elements(case when jsonb_typeof(c->'businessCard') = 'array' then c->'businessCard' else '[]'::jsonb end) b) as card_n,
       (select round(coalesce(sum(length(b::text)), 0) / 1024.0, 1)
          from jsonb_array_elements(case when jsonb_typeof(s.data->'systemSettings'->'careManagers') = 'array' then s.data->'systemSettings'->'careManagers' else '[]'::jsonb end) c,
               jsonb_array_elements(case when jsonb_typeof(c->'businessCard') = 'array' then c->'businessCard' else '[]'::jsonb end) b) as card_kb,
       (select round(coalesce(sum(length(coalesce(p->'personalFile'->'monthlyServiceRecords', '[]'::jsonb)::text)), 0) / 1024.0, 1)
          from jsonb_array_elements(case when jsonb_typeof(s.data->'patients') = 'array' then s.data->'patients' else '[]'::jsonb end) p) as msr_kb,
       round(length(coalesce(s.data->'diaryLogs', '{}'::jsonb)::text) / 1024.0, 1) as diary_kb,
       round(length(coalesce(s.data->'transportPlans', '{}'::jsonb)::text) / 1024.0, 1) as transport_kb,
       round(length(coalesce(s.data->'faxDataStore', '{}'::jsonb)::text) / 1024.0, 1) as faxdata_kb,
       s.version
  from public.app_state s
 where s.key like 'store\_%'
 order by total_kb desc;

-- ────────────────────────────────────────────────────────────
-- 手順 7-B: 扇橋店の店舗データの「いちばん上の項目」ごとの大きさ(30〜50 行)
--   手順 1(11/27)と同じ見方です。各種設定・利用者・日誌・送迎表のほかに何が大きいかを見ます。
--   kb=大きさ / n=件数(一覧や名前つきの集まりのとき) / note=形
-- ────────────────────────────────────────────────────────────
select e.key as item,
       round(length(e.value::text) / 1024.0, 1) as kb,
       case jsonb_typeof(e.value)
         when 'array'  then jsonb_array_length(e.value)::bigint
         when 'object' then (select count(*) from jsonb_object_keys(e.value))
       end as n,
       jsonb_typeof(e.value) as note
  from public.app_state s, jsonb_each(s.data) e
 where s.key = 'store_ogibashi'
 order by kb desc;

-- ────────────────────────────────────────────────────────────
-- 手順 7-C: 扇橋店の「月ごとの提供記録の控え」を月ごとに(10 行ほど)
--   month=年月 / n=その月の控えを持つ人数 / kb=大きさ / auto_n=自動で作られた数
--   毎月どのくらい増えているかを見ます。
-- ────────────────────────────────────────────────────────────
select m->>'month' as month,
       count(*) as n,
       round(sum(length(m::text)) / 1024.0, 1) as kb,
       sum(case when m->>'autoCreated' = 'true' then 1 else 0 end) as auto_n
  from public.app_state s,
       jsonb_array_elements(case when jsonb_typeof(s.data->'patients') = 'array' then s.data->'patients' else '[]'::jsonb end) p,
       jsonb_array_elements(case when jsonb_typeof(p->'personalFile'->'monthlyServiceRecords') = 'array' then p->'personalFile'->'monthlyServiceRecords' else '[]'::jsonb end) m
 where s.key = 'store_ogibashi'
 group by 1
 order by 1;

-- ────────────────────────────────────────────────────────────
-- 手順 7-D: 扇橋店の名刺の写真 1 枚ずつの大きさ(数行)
--   no=大きい順の番号 / kb=大きさ / type=種類(image/jpeg など) / in_storage=すでに写真置き場にあるか / head=先頭の 22 文字(形を見るだけ)
--   ファイルの名前・担当者の名前・写真の中身は出しません。
-- ────────────────────────────────────────────────────────────
select row_number() over (order by length(b::text) desc) as no,
       round(length(b::text) / 1024.0, 1) as kb,
       coalesce(b->>'type', '') as type,
       (b ? 'storagePath') as in_storage,
       left(coalesce(b->>'data', ''), 22) as head
  from public.app_state s,
       jsonb_array_elements(case when jsonb_typeof(s.data->'systemSettings'->'careManagers') = 'array' then s.data->'systemSettings'->'careManagers' else '[]'::jsonb end) c,
       jsonb_array_elements(case when jsonb_typeof(c->'businessCard') = 'array' then c->'businessCard' else '[]'::jsonb end) b
 where s.key = 'store_ogibashi'
 order by kb desc;
