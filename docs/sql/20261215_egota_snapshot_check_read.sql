-- 【12/15 結果: 控え 15406 は無し。ただし 20261104 の書き戻しは 11/4 夜に実行・確かめ済みだったので 何もしなくてよい】2026-12-15 読むだけ: 江古田店の担当職員を戻す SQL(20261104_egota_staff_restore.sql)の元になる 11/4 16:05 の控え(id 15406)が まだ残っているか
--   控えは長くて 30 日で消えるので、残っていなければ 20261104 の書き戻しは流さない(流すと全員に「11/4 から」が付き、11/4 より前の日誌・送迎表から職員が消える)。
--   名前は出ません(数と表の名前だけ)。
select (select count(*) from public.app_state_snapshots where id = 15406) as 控え15406が残っている数,
       (select to_char(min(taken_at) at time zone 'Asia/Tokyo', 'YYYY-MM-DD HH24:MI') from public.app_state_snapshots) as いちばん古い控え,
       (select string_agg(table_name, ' / ' order by table_name) from information_schema.tables
         where table_schema = 'public' and (table_name like '%rescue%' or table_name like 'snap\_keep%')) as 退避の表;
