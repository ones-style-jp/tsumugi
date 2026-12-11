-- 2026-12-11 読むだけ(何も書きかえません)
-- LIFE の ADL評価・科学的介護 の控えのうち、「あり / なし」が文字で保存されているもの(利用者ごとの編集画面で入れた分)を、店舗ごと・評価日ごとに数える。
--   褥瘡_なしが文字 … 直す前の版では、CSV に「あり」で出ていたおそれがある件数
--   口腔が文字       … 直す前の版では、LIFE提出の画面で「未入力」になっていた件数(提出はできていない)
-- 名前は出しません(店舗の鍵・評価日・件数だけ)。
select s.key                                   as 店舗の鍵,
       r->>'evalDate'                          as 評価日,
       count(*)                                as 評価の件数,
       count(*) filter (where jsonb_typeof(r->'science'->'bedsore') = 'string' and r->'science'->>'bedsore' = '0') as 褥瘡_なしが文字,
       count(*) filter (where jsonb_typeof(r->'science'->'bedsore') = 'string' and r->'science'->>'bedsore' = '1') as 褥瘡_ありが文字,
       count(*) filter (where jsonb_typeof(r->'science'->'denture') = 'string' and r->'science'->>'denture' in ('0', '1')) as 口腔が文字
  from public.app_state s,
       jsonb_array_elements(case when jsonb_typeof(s.data->'adlRecords') = 'array' then s.data->'adlRecords' else '[]'::jsonb end) r
 where s.key like 'store\_%'
   and (jsonb_typeof(r->'science'->'bedsore') = 'string' and r->'science'->>'bedsore' in ('0', '1')
        or jsonb_typeof(r->'science'->'denture') = 'string' and r->'science'->>'denture' in ('0', '1'))
 group by 1, 2
 order by 1, 2;
