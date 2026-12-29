// ★ 2026-12-29 1229b(本部「扇橋店だけ、安定版に その AI の作りを入れてほしい」「うまくいったら 後半に全店舗で」):
//   モニタリングの AI の新しい作り(MonitoringViewNew・src/lib/monNew/)を 先に使う店舗。
//   ・本番: 下の一覧の店舗だけ(テスト店舗は 確かめ用)。ほかの店舗は 今までの部品のまま
//   ・見本(検査用のビルド): demoNew(VITE_MON_NEW=1)のときだけ 新しい部品
//   ・全店に広げるとき: 一覧をやめて いつも true にし、古い部品(MonitoringView)と 古い lib を消す
export const MON_NEW_STORES = ['store_test', 'store_ogibashi'];
export const monNewOn = (storeId, demo, demoNew) => (demo ? !!demoNew : MON_NEW_STORES.includes(String(storeId == null ? '' : storeId)));
