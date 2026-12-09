-- 2026-12-01 管理者の交代の申請が、クラウドに「申請中」で残っているかを見る(読むだけ・何も変えない・version +1 は不要)
--   status = pending なら、管理局の「お知らせ管理」と「店舗一覧」のあいだに黄色い枠「管理者の交代の申請」が出る。
--   行が出ない / status が pending でない店舗は、申請が残っていない(取り下げ・処理済み・保存されなかった)。
select s.key as store,
       s.data->'systemSettings'->'adminAuth'->'handover'->>'status' as status,
       to_char(to_timestamp((s.data->'systemSettings'->'adminAuth'->'handover'->>'requestedAt')::bigint / 1000.0) at time zone 'Asia/Tokyo', 'MM/DD HH24:MI') as requested_at,
       s.data->'systemSettings'->'adminAuth'->'handover'->>'mail' as mail,
       s.version
  from public.app_state s
 where s.key like 'store\_%'
   and jsonb_typeof(s.data->'systemSettings'->'adminAuth'->'handover') = 'object'
 order by 1;
