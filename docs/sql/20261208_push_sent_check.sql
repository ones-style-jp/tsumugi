-- つむぎ: 予定の通知を「送ると決めた時刻」を見る(読むだけ・2026-12-08)
-- 実行場所: Supabase ダッシュボード → SQL Editor
--
-- なぜ: 12/7 の 14:15 の予定で、「30分前」の通知が 13:45 に来ず、14:15 に開始の通知と一緒に届いた(電波のある iPhone・Apple Watch)。
--       送る側が 13:45 に送り出していたか(= 届ける側・端末で遅れた)、送る側が遅れたのかを見分ける。
-- 注意: 控えは 3 日で消える。12/7 の分は 12/10 の昼までに見る。
-- 出るもの: 鍵(店舗の番号|種類|予定の番号|日付。種類 b = ◯分前・s = 開始の時刻)と、送ると決めた時刻。名前や予定の中身は出ない。

select t.k as 鍵,
       to_char(to_timestamp((t.v)::double precision / 1000) at time zone 'Asia/Tokyo', 'MM/DD HH24:MI:SS') as 送ると決めた時刻
from public.app_secrets s, jsonb_each_text(s.value::jsonb) as t(k, v)
where s.key = 'push_sent'
  and t.k like '%|2026-12-07'
  and (t.k like '%|b|%' or t.k like '%|s|%')
order by 2;

-- 2026-12-08 から: いつ・何台に・何ミリ秒で送ったかの控え(push_log・新しい 300 件)
-- select x->>'k' as 鍵, x->>'kind' as 種類,
--        to_char(to_timestamp((x->>'t')::double precision / 1000) at time zone 'Asia/Tokyo', 'MM/DD HH24:MI:SS') as 送ると決めた時刻,
--        x->>'ok' as 送れた台数, x->>'ng' as 送れなかった台数, x->>'ms' as かかったミリ秒
-- from public.app_secrets s, jsonb_array_elements((s.value::jsonb)->'list') as x
-- where s.key = 'push_log' order by 3 desc limit 60;
