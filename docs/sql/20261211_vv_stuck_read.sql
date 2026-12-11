-- 2026-12-11 スマホの下のタブがずれた記録(vv-stuck)と、壊れた数字を返した記録(vv-bad)を読む(読むだけ・何も変えない)
--   ・SELECT だけです。データは 1 文字も変わりません。
--   ・出るのは 店舗の鍵・端末の符号(名前は出しません)・版・端末の時刻・数字 だけです。利用者の名前や記録の中身は出ません。
--   ・detail の見方: off = ずれの大きさ / vh = 見えている高さ / ih・ch = 画面の高さ / sy = ページの位置 / dh = ページの長さ / sa = ホーム画面のアプリなら 1
--                    (trial727 / 1211b からは pt = 見えている範囲の上端 / lf = 直前にさわった入力欄の種類 / ls = 入力欄を離れてからの秒 も入ります)
--   ・ev が vv-bad の行(trial730 / 1211b から): iPhone が壊れた数字(高さがマイナス など)を返したので、つむぎが何も動かさなかった記録です。vw = 見えている幅 / shh = 端末の画面の高さ
select replace(s.key, 'diag_', '')  as store,
       left(md5(d.key), 6)           as device_code,
       d.value->>'ver'               as ver,
       i.value->>'ev'                as ev,
       i.value->>'t'                 as time_on_device,
       i.value->>'d'                 as detail
from public.app_state s,
     jsonb_each(s.data) d,
     jsonb_array_elements(case when jsonb_typeof(d.value->'imp') = 'array' then d.value->'imp' else '[]'::jsonb end) with ordinality as i(value, n)
where s.key like 'diag\_%' escape '\'
  and d.key not like '\_\_%' escape '\'
  and jsonb_typeof(d.value) = 'object'
  and i.value->>'ev' in ('vv-stuck', 'vv-bad')
order by s.key, d.key, i.n;
