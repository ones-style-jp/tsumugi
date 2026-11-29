// store_items を作る SQL を、手元の検査用データベース(PGlite)で確かめる。本番には一切つながない
//   2026-11-30: docs/sql/20261130_store_items_create_draft.sql の見直し用(作る → 書く → ぶつかる → 消す → 履歴 → 権限 → 2 回目の実行が止まる)
//   役(anon / authenticated / service_role)と補助関数 tsumugi_* は、ここで見本を作っている(本番の Supabase そのものではない)
//   使い方: 作業用フォルダで npm i @electric-sql/pglite → node chk_1130storeitems_sql.mjs <SQL ファイル>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const sql = fs.readFileSync(process.argv[2], 'utf8');
const db = new PGlite(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 260) : '')); };
const q = async (s, p) => (await db.query(s, p)).rows;
const fails = async (s, p) => { try { await db.query(s, p); return ''; } catch (e) { return String(e.message || e); } };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create function public.tsumugi_jwt_store_id() returns text language sql stable as $$ select nullif(current_setting('app.store', true), '') $$;
  create function public.tsumugi_is_hq() returns boolean language sql stable as $$ select coalesce(current_setting('app.hq', true), '') = '1' $$;
  create function public.tsumugi_is_service() returns boolean language sql stable as $$ select coalesce(current_setting('app.svc', true), '') = '1' $$;
  create function public.tsumugi_can_access_store(p_store_id text) returns boolean language sql stable as $$
    select public.tsumugi_is_service() or public.tsumugi_is_hq() or (public.tsumugi_jwt_store_id() is not null and public.tsumugi_jwt_store_id() = p_store_id) $$;
  create function public.tsumugi_assert_store(p_store_id text) returns void language plpgsql stable as $$ begin
    if not public.tsumugi_can_access_store(p_store_id) then raise exception 'tsumugi: not allowed' using errcode = '42501'; end if; end; $$;
`);
await db.exec(sql);
ok('1 SQL がそのまま通る(表 2 つ・RLS 有効)', (await q(`select relname, relrowsecurity from pg_class where relname in ('store_items','store_items_history') order by 1`)).every(x => x.relrowsecurity) && (await q(`select count(*)::int n from pg_class where relname in ('store_items','store_items_history')`))[0].n === 2);
const pol = await q(`select policyname, cmd from pg_policies where tablename in ('store_items','store_items_history')`); ok('2 読む決まりは store_items の 1 つだけ', pol.length === 1 && pol[0].cmd === 'SELECT', pol);
const gr = await q(`select grantee, table_name, string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants where table_schema='public' and table_name in ('store_items','store_items_history') and grantee in ('anon','authenticated') group by 1,2`);
ok('3 端末の権限は store_items の SELECT だけ', gr.length === 1 && gr[0].grantee === 'authenticated' && gr[0].table_name === 'store_items' && gr[0].p === 'SELECT', gr);
const as = async (role, store, fn) => { await db.exec(`reset role; set app.store = '${store || ''}'; set app.hq = ''; set app.svc = '${role === 'service_role' ? '1' : ''}'; set role ${role};`); try { return await fn(); } finally { await db.exec('reset role;'); } };
const put = (store, rows) => q(`select public.put_store_items($1, $2::jsonb) as o`, [store, JSON.stringify(rows)]).then(x => x[0].o);
await as('authenticated', 'store_a', async () => {
  const o1 = await put('store_a', [{ kind: 'diary', id: '2026-12-01_AM', data: { memo: 'あ' }, base_rev: 0, saved_at: 1000, by: '受付' }, { kind: 'transport', id: '2026-12-01_AM', data: { cars: [1] }, base_rev: 0 }]);
  ok('4 新しい 2 件を書ける(版 1)', o1.length === 2 && o1.every(x => x.ok && x.rev === 1), o1);
  const ts = await q(`select item_id, kind, updated_at from public.store_items order by updated_at`); ok('5 受け取った時刻は 1 件ずつ進む', ts.length === 2 && new Date(ts[0].updated_at) <= new Date(ts[1].updated_at), ts.map(x => x.kind));
  const o2 = await put('store_a', [{ kind: 'diary', id: '2026-12-01_AM', data: { memo: 'べつ' }, base_rev: 0 }]);
  ok('6 すでにある 1 件を「新しく」は書けない → いまの内容が返る', o2[0].ok === false && o2[0].rev === 1 && o2[0].data.memo === 'あ', o2);
  const o3 = await put('store_a', [{ kind: 'diary', id: '2026-12-01_AM', data: { memo: 'い' }, base_rev: 1, saved_at: 2000, by: 'iPad' }]);
  ok('7 読んだ版と同じなら書ける(版 2)', o3[0].ok && o3[0].rev === 2, o3);
  const o4 = await put('store_a', [{ kind: 'diary', id: '2026-12-01_AM', data: { memo: '古い端末' }, base_rev: 1 }]);
  ok('8 古い版からの書き込みは書かずに返す(上書きしない)', o4[0].ok === false && o4[0].rev === 2 && o4[0].data.memo === 'い', o4);
  const cur = await q(`select data, rev, saved_at::int s, updated_by from public.store_items where kind='diary'`); ok('8b 中身は書けた方のまま', cur[0].data.memo === 'い' && cur[0].rev === 2 && cur[0].s === 2000 && cur[0].updated_by === 'iPad', cur);
  const o5 = await put('store_a', [{ kind: 'diary', id: '2026-12-01_AM', data: { memo: 'い' }, base_rev: 2, deleted: true }]);
  const d5 = await q(`select rev, deleted_at is not null as del from public.store_items where kind='diary'`); ok('9 消した印を付けられる(行は残る・版 3)', o5[0].ok && o5[0].rev === 3 && d5[0].del === true && d5[0].rev === 3, { o5, d5 });
  const o5b = await put('store_a', [{ kind: 'diary', id: '2026-12-01_AM', data: { memo: 'もどす' }, base_rev: 3 }]);
  const d5b = await q(`select deleted_at is not null as del from public.store_items where kind='diary'`); ok('9b 消した印を外して戻せる(版 4)', o5b[0].ok && o5b[0].rev === 4 && d5b[0].del === false);
  const o6 = await put('store_a', [{ kind: 'diary', id: 'nai', data: {}, base_rev: 5 }]); ok('10 無い行への書き換えは書かずに知らせる', o6[0].ok === false && o6[0].missing === true, o6);
  const o7 = await put('store_a', [{ kind: '', id: 'x', data: {} }, { kind: 'diary', id: 'x'.repeat(201), data: {} }, { kind: 'k'.repeat(21), id: 'x', data: {} }, { kind: 'diary', id: 'arr', data: [1, 2] }, { kind: 'diary', id: 'big', data: { t: 'x'.repeat(1000001) } }, { kind: 'faxdata', id: 'good', data: { a: 1 }, base_rev: 0 }]);
  ok('11 おかしな行は書かずに理由を返し、ほかの行は書く', o7.length === 6 && o7.slice(0, 3).every(x => x.ok === false && x.bad === 'name') && o7[3].bad === 'data' && o7[4].bad === 'too_big' && o7[5].ok === true, o7.map(x => [x.ok, x.bad || '']));
  ok('12 ほかの店舗へは書けない', /not allowed/.test(await fails(`select public.put_store_items('store_b', '[{"kind":"diary","id":"z","data":{}}]'::jsonb)`)));
  ok('13 501 行は受けない', /too many/.test(await fails(`select public.put_store_items('store_a', $1::jsonb)`, [JSON.stringify(Array.from({ length: 501 }, (_, i) => ({ kind: 'diary', id: 'm' + i, data: {} })))])));
  ok('14 直接は書けない(insert)', /permission denied/.test(await fails(`insert into public.store_items (store_id, kind, item_id) values ('store_a','diary','direct')`)));
  ok('14b 直接は書けない(update)', /permission denied/.test(await fails(`update public.store_items set data = '{}'::jsonb`)));
  ok('14c 直接は消せない(delete)', /permission denied/.test(await fails(`delete from public.store_items`)));
  ok('14d 空にできない(truncate)', /permission denied/.test(await fails(`truncate public.store_items`)));
  ok('15 履歴は端末から読めない', /permission denied/.test(await fails(`select * from public.store_items_history`)));
  ok('16 履歴を消す関数は端末から呼べない', /permission denied/.test(await fails(`select public.store_items_history_prune(90)`)));
});
await db.exec(`insert into public.store_items (store_id, kind, item_id, data) values ('store_b', 'diary', '2026-12-01_AM', '{"memo":"B店"}')`);
await as('authenticated', 'store_a', async () => { const rows = await q(`select distinct store_id from public.store_items`); ok('17 読めるのは自分の店舗の行だけ', rows.length === 1 && rows[0].store_id === 'store_a', rows); });
await as('authenticated', '', async () => { ok('17b 店舗の証が無い端末は 1 行も読めない', (await q(`select count(*)::int n from public.store_items`))[0].n === 0); });
await as('anon', 'store_a', async () => { ok('18 ログインしていない人は読めない', /permission denied/.test(await fails(`select * from public.store_items`))); ok('18b 書く関数も呼べない', /permission denied/.test(await fails(`select public.put_store_items('store_a', '[]'::jsonb)`))); });
const h = await q(`select item_id, kind, op, rev, data from public.store_items_history where store_id='store_a' order by hist_id`);
ok('19 書き換えの前の内容が履歴に残る(版 1→2→3→4 の前 = 3 行)', h.filter(x => x.kind === 'diary' && x.item_id === '2026-12-01_AM').length === 3 && h[0].op === 'U' && Number(h[0].rev) === 1 && h[0].data.memo === 'あ', h.map(x => [x.kind, x.op, x.rev]));
await db.exec(`insert into public.store_items_history (store_id, kind, item_id, op, hist_at) values ('store_a','diary','old100','U', now() - interval '100 days'), ('store_a','diary','old40','U', now() - interval '40 days'), ('store_a','diary','old20','U', now() - interval '20 days')`);
await as('service_role', '', async () => {
  const n1 = (await q(`select public.store_items_history_prune(90)::int n`))[0].n; ok('20 90 日より前の履歴だけ消える', n1 === 1, n1);
  const n2 = (await q(`select public.store_items_history_prune(1)::int n`))[0].n; ok('20b まちがって 1 日と言っても 30 日分は残る', n2 === 1, n2);
  const o = await put('store_b', [{ kind: 'diary', id: 'svc', data: {}, base_rev: 0 }]); ok('21 サーバーはどの店舗にも書ける(控え・移す処理のため)', o[0].ok === true);
});
ok('20c 20 日前の履歴は残っている', (await q(`select count(*)::int n from public.store_items_history where item_id='old20'`))[0].n === 1);
await db.exec(`delete from public.store_items where store_id='store_b' and item_id='svc'`); ok('22 行そのものを消したときも履歴に残る(op=D)', (await q(`select count(*)::int n from public.store_items_history where item_id='svc' and op='D'`))[0].n === 1);
const before = (await q(`select count(*)::int n from public.store_items`))[0].n; const e2 = await (async () => { try { await db.exec(sql); return ''; } catch (e) { await db.exec('rollback').catch(() => {}); return String(e.message || e); } })();
ok('23 2 回目の実行は止まる(何も変わらない)', /止めました/.test(e2) && (await q(`select count(*)::int n from public.store_items`))[0].n === before, e2.slice(0, 60));
const bad = R.filter(x => !x[1]); console.log(bad.length ? 'NG ' + bad.map(x => x[0]).join(' / ') : `ALL OK ${R.length}/${R.length}`); process.exit(bad.length ? 1 : 0);
