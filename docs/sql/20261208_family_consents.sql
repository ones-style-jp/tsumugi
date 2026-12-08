-- つむぎ: ご家族・ケアマネの「利用規約・プライバシーポリシーへの同意」をアカウントに控える欄を足す(2026-12-08)
-- 実行場所: Supabase ダッシュボード → SQL Editor → 貼り付けて Run(1 回だけ。2 回流しても同じ結果)
--
-- なぜ: 同意は端末(ブラウザ)ごとに覚えていたため、別のブラウザ・別の端末で開くと、もう一度聞いていた。
--       アカウントに「同意した版と時刻」を控えると、どの端末・どのブラウザでも 1 回で済む。
-- 何が変わるか: family_accounts に consents(同意した版と時刻)の欄が 1 つ増えるだけ。今あるデータは変わらない。
--               店舗のデータ(app_state)には触れない。
-- 流したあと: 新しく同意した方から控えが入る。前にその端末で同意済みの方は、次にその端末で開いたときに自動で控えが入る。

alter table public.family_accounts add column if not exists consents jsonb;
notify pgrst, 'reload schema';

-- 確かめ(読むだけ): 登録の数と、同意の控えが入っている数
-- select count(*) as 登録の数, count(consents) as 同意の控えがある数 from public.family_accounts where deleted_at is null;
