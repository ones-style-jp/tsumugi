-- ============================================================================
-- 店舗データを軽くする 第2段・第3段の準備: 1 件ずつ置く入れ物(store_items)を作る
--   (2026-11-30 案 → 同日 本部が承認 → 同日夜に見直し済み。SQL Editor でこのまま実行できます)
--   見直しで直したところ(11/30 夜):
--     ・端末の権限を「読むだけ」にはっきり絞った(表を空にする権限なども外す)
--     ・受け取った時刻を、書いたその瞬間の時刻にした(同じときに 2 台が書いても、あとから取りに来た端末が取りこぼさないように。端末側も少し前から重ねて取ります)
--     ・名前が長すぎる・1 件が大きすぎる(1 MB をこえる)行は、書かずに「書けなかった」と返すようにした(黙って飛ばさない)
--     ・履歴を古い順に消す関数(store_items_history_prune・既定 90 日・サーバーだけが呼べる)を足した
--     ・手元の検査用のデータベース(PGlite)で、作る → 書く → ぶつかる → 消す → 履歴 → 2 回目の実行が止まる、まで確かめた
-- ============================================================================
-- 目的: いまは店舗のデータ全体(扇橋店で 2.5 MB 前後)を 1 行に入れ、保存のたびに全体を読んで全体を書いています。
--       月ごとの提供記録の控え・日誌・送迎表・休み連絡の控えを「1 件 = 1 行」で置く入れ物を用意し、
--       変わった 1 件だけを送れるようにします。
--       設計書: docs/計画/2026-11-30_店舗データを軽くする設計_本部確認用.md
--
-- 名前について: 11/30 の調べ(手順 6)で、store_records という空の表が別の形ですでにあると分かりました。
--       それには触らず、新しい名前 store_items で作ります(11/27 の案 20261127_store_records_create_draft.sql はこの案に置き換えました)。
--
-- やること:
--   ① 入れ物 store_items と、その履歴 store_items_history を作る(どちらも新しい表。既存の表には触らない)
--   ② 自分の店舗の行だけ読める決まり(RLS)を付ける。書き込みは下の関数からだけ(直接は書けない)
--   ③ 書き込みの関数 put_store_items を作る(読んだときの版と同じときだけ書く=いまの店舗データと同じ守り方を 1 件ごとに)
--   ④ 行が書き換わる・消されるたびに、前の内容を履歴に写す仕掛け(トリガー)を付ける
--
-- この SQL で変わらないもの: app_state(店舗データ本体)・ticket_records(提供記録)・store_records・ほかのすべての表と関数。
--   → app_state を書かないので、version を上げる必要はありません。
--   → 実行しただけでは、アプリの動きは何も変わりません(空の入れ物ができるだけ)。
--
-- 戻すとき(入れ物ごと無くす。中身が入ってからは実行しないこと):
--   drop function if exists public.put_store_items(text, jsonb);
--   drop table if exists public.store_items;            -- 履歴へ写す仕掛け(トリガー)も一緒に消えます
--   drop table if exists public.store_items_history;
--   drop function if exists public.store_items_keep_history();
--   drop function if exists public.store_items_history_prune(integer);
--
-- 実行の前に: 控え(R-90)を取る。補助関数 tsumugi_assert_store / tsumugi_can_access_store があること(データ保護 段階3a で作成済み)。
-- ============================================================================

begin;

-- 0) すでに store_items があれば止める(2 回実行してしまったときのため。何も変えずに止まります)
do $$ begin
  if to_regclass('public.store_items') is not null then
    raise exception '止めました: store_items がすでにあります(この SQL はすでに実行済みです)。何も変えていません。';
  end if;
end $$;

-- 1) 入れ物
create table public.store_items (
  store_id   text        not null,              -- 店舗キー(store_ogibashi など)
  kind       text        not null,              -- 種類: msr(月ごとの提供記録の控え) / diary(日誌) / transport(送迎表) / faxdata(休み連絡の控え)
  item_id    text        not null,              -- 1 件の名前: 日誌・送迎表は「2026-11-27_AM」、月ごとの控えは「利用者番号_2026-10」
  data       jsonb       not null default '{}'::jsonb,
  rev        bigint      not null default 1,    -- 版(書くたびに 1 上がる。読んだ版と同じときだけ書ける)
  saved_at   bigint      not null default 0,    -- 端末で保存した時刻(ミリ秒・端末の _savedAt)
  updated_at timestamptz not null default now(),-- サーバーが受け取った時刻(「前回より後に変わった分だけ」を取るための目印)
  deleted_at timestamptz,                       -- 消した印(行は残す=ほかの端末にも「消えた」が伝わる)
  updated_by text,                              -- 書いた端末の名前(調べるため)
  primary key (store_id, kind, item_id),
  constraint store_items_kind_len check (char_length(kind) between 1 and 20),
  constraint store_items_id_len   check (char_length(item_id) between 1 and 200)
);
create index store_items_since_idx on public.store_items (store_id, updated_at, kind, item_id);

-- 2) 履歴(書き換え・削除の前の内容。戻すときに使う)
create table public.store_items_history (
  hist_id    bigint generated always as identity primary key,
  store_id   text        not null,
  kind       text        not null,
  item_id    text        not null,
  data       jsonb,
  rev        bigint,
  saved_at   bigint,
  updated_at timestamptz,
  deleted_at timestamptz,
  updated_by text,
  op         text        not null,              -- U=書き換えの前 / D=行の削除の前
  hist_at    timestamptz not null default now()
);
create index store_items_history_item_idx on public.store_items_history (store_id, kind, item_id, hist_at);
create index store_items_history_at_idx on public.store_items_history (hist_at);

create function public.store_items_keep_history() returns trigger
  language plpgsql security definer set search_path to 'public' as $fn$
begin
  insert into public.store_items_history (store_id, kind, item_id, data, rev, saved_at, updated_at, deleted_at, updated_by, op)
  values (old.store_id, old.kind, old.item_id, old.data, old.rev, old.saved_at, old.updated_at, old.deleted_at, old.updated_by, left(tg_op, 1));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $fn$;
create trigger store_items_history_trg before update or delete on public.store_items
  for each row execute function public.store_items_keep_history();

-- 3) 読める範囲の決まり(RLS): 自分の店舗の行だけ読める・本部は全店。書き込みの決まりは作らない(=直接は書けない)
alter table public.store_items enable row level security;
alter table public.store_items_history enable row level security;
create policy store_items_select_own on public.store_items for select to authenticated
  using (public.tsumugi_can_access_store(store_id));
-- 履歴は端末からは読めない(決まりを作らない=サーバーと本部の SQL Editor だけ)
-- 権限: 端末(authenticated)は store_items を読むだけ。書く・消す・空にする(truncate)などはすべて外す。ログインしていない人(anon)は何もできない
revoke all on public.store_items, public.store_items_history from anon, authenticated;
grant select on public.store_items to authenticated;

-- 4) 書き込みの関数: 1 件ごとに「読んだ版(base_rev)と同じときだけ書く」。違っていたら書かずに、いまの内容を返す(端末が合わせ直して送り直す)
--    p_rows = [{ "kind": "diary", "id": "2026-11-27_AM", "data": {…}, "base_rev": 3, "saved_at": 1764200000000, "deleted": false, "by": "受付iPad" }, …]
--    返り値 = [{ "kind", "id", "ok": true, "rev": 4 } または { "kind", "id", "ok": false, "rev": 5, "data": {…いまの内容…}, "deleted": false }]
--    ・新しい 1 件は base_rev = 0 で送る(すでに誰かが作っていたら ok=false で返る)
--    ・名前が空・長すぎる、中身が 1 MB をこえる行は書かずに { "ok": false, "bad": "…" } を返す(ほかの行は書く)
--    ・updated_at は「書いたその瞬間」の時刻(clock_timestamp)。端末は「前回の時刻の 2 分前から」重ねて取り、版(rev)で同じものを見分ける
create function public.put_store_items(p_store_id text, p_rows jsonb)
  returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  r      jsonb;
  v_kind text;
  v_id   text;
  v_base bigint;
  v_cur  public.store_items%rowtype;
  v_out  jsonb := '[]'::jsonb;
  v_del  boolean;
begin
  perform public.tsumugi_assert_store(p_store_id); -- 証の店舗と一致しなければ例外(ほかの店舗へは書けない)
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then return v_out; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'too many rows (max 500)'; end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_kind := r->>'kind'; v_id := r->>'id';
    if v_kind is null or v_kind = '' or v_id is null or v_id = '' or char_length(v_kind) > 20 or char_length(v_id) > 200 then
      v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', false, 'bad', 'name'); continue;
    end if;
    if jsonb_typeof(coalesce(r->'data', '{}'::jsonb)) <> 'object' then
      v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', false, 'bad', 'data'); continue;
    end if;
    if octet_length(coalesce(r->'data', '{}'::jsonb)::text) > 1000000 then
      v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', false, 'bad', 'too_big'); continue;
    end if;
    v_base := coalesce(nullif(r->>'base_rev', '')::bigint, 0);
    v_del  := coalesce((r->>'deleted')::boolean, false);

    select * into v_cur from public.store_items
     where store_id = p_store_id and kind = v_kind and item_id = v_id
       for update;

    if not found then
      if v_base <> 0 then
        -- 端末は「ある」と思っているのに行が無い(ふつうは起きない) → 書かずに知らせる
        v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', false, 'rev', 0, 'missing', true);
        continue;
      end if;
      begin
        insert into public.store_items (store_id, kind, item_id, data, rev, saved_at, updated_at, deleted_at, updated_by)
        values (p_store_id, v_kind, v_id, coalesce(r->'data', '{}'::jsonb), 1, coalesce(nullif(r->>'saved_at', '')::bigint, 0), clock_timestamp(),
                case when v_del then clock_timestamp() end, left(r->>'by', 80));
        v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', true, 'rev', 1);
      exception when unique_violation then
        -- 同じときに別の端末が先に作った → いまの内容を返す
        select * into v_cur from public.store_items where store_id = p_store_id and kind = v_kind and item_id = v_id;
        v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', false, 'rev', v_cur.rev, 'data', v_cur.data, 'deleted', v_cur.deleted_at is not null);
      end;
      continue;
    end if;

    if v_cur.rev <> v_base then
      -- 読んだあとに別の端末が書いた → 書かずに、いまの内容を返す(上書きしない)
      v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', false, 'rev', v_cur.rev, 'data', v_cur.data, 'deleted', v_cur.deleted_at is not null);
      continue;
    end if;

    update public.store_items
       set data = coalesce(r->'data', '{}'::jsonb),
           rev = v_cur.rev + 1,
           saved_at = coalesce(nullif(r->>'saved_at', '')::bigint, v_cur.saved_at),
           updated_at = clock_timestamp(),
           deleted_at = case when v_del then coalesce(v_cur.deleted_at, clock_timestamp()) end,
           updated_by = left(r->>'by', 80)
     where store_id = p_store_id and kind = v_kind and item_id = v_id;
    v_out := v_out || jsonb_build_object('kind', v_kind, 'id', v_id, 'ok', true, 'rev', v_cur.rev + 1);
  end loop;
  return v_out;
end $fn$;
revoke all on function public.put_store_items(text, jsonb) from public, anon;
grant execute on function public.put_store_items(text, jsonb) to authenticated, service_role;

-- 5) 履歴を古い順に消す関数(既定 90 日より前。まちがって短くしても 30 日分は必ず残す)。呼べるのはサーバー(service_role)だけ・毎晩の控えのあとに呼ぶ予定
--    この SQL を実行しただけでは、だれも呼びません(何も消えません)
create function public.store_items_history_prune(p_days integer default 90)
  returns bigint language plpgsql security definer set search_path to 'public' as $fn$
declare v_n bigint;
begin
  delete from public.store_items_history where hist_at < now() - make_interval(days => greatest(coalesce(p_days, 90), 30));
  get diagnostics v_n = row_count;
  return v_n;
end $fn$;
revoke all on function public.store_items_history_prune(integer) from public, anon, authenticated;
grant execute on function public.store_items_history_prune(integer) to service_role;

commit;

-- 確認(実行後・読むだけ):
--   select relname, relrowsecurity from pg_class where relname in ('store_items', 'store_items_history');   -- どちらも t
--   select policyname, cmd from pg_policies where tablename = 'store_items';                                    -- store_items_select_own / SELECT の 1 行だけ
--   select count(*) from public.store_items;                                                                    -- 0
--   select grantee, string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants
--    where table_schema = 'public' and table_name in ('store_items', 'store_items_history') and grantee in ('anon', 'authenticated') group by grantee;
--                                                                                                                -- authenticated / SELECT の 1 行だけ(anon の行は出ない)
-- ※ ほかの端末の変更をすぐ受け取る仕組み(Realtime)への登録と、毎晩の AWS 控えへの追加は、切り替えの前に別の SQL・配信で行います(設計書の手順)。
