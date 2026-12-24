# 描いてわかる電磁誘導（induction_graph_sketch）

磁束 Φ-t グラフと起電力 V-t グラフを同じ時刻軸でつなぎ、「起電力は Φ-t グラフの傾きにマイナスをつけたもの（V = −N dΦ/dt）」を、手を動かして身につける高校物理の Web アプリです。

公開ページ：https://shin-phys.github.io/induction_graph_sketch/

## できること（現在）

- **動かして見る**
  - 場面A 磁石とコイル：手で動かす／一定の速さ／落下／ばねで振動。一定の速さと落下ではコイルを5個まで並べられる（直列につないだ合計／コイルごと）
  - 場面B 平行レールと導体棒：手で動かす／一定の速さ／初速で放す／一定の力で引く
  - 運動のグラフ（X-t、x-t・v-t）・Φ-t・V-t を1本の時刻カーソルでつなぐ
  - 接線と傾きの値、Φ-t の傾きを V-t に重ねる表示、足あと、コマ送り
  - 再生の操作バーは画面の下に貼りつく（スマホでもスクロールせずに押せる）。スマホでは条件のつまみを折りたためる
  - 正の向き n の反転、V を大きさだけで表示する切り替え
  - 誘導電流の向きと、それが作る磁場の向きを図に表示

準備中：場面C〜E、「描いて確かめる」「予想チャレンジ」「ステップ学習」。

## URL で開く

- `?mode=explore&scene=A`（または `B`）：「動かして見る」を場面を指定して開く
- `&big=1`：文字を大きくする（投影用）

## キー操作（パソコン）

Space 再生／停止、← → コマ送り、R はじめから、1・2 場面、T 接線、F 足あと、D 傾きを重ねる。

## 開発

```bash
npm ci
npm run dev     # 開発用サーバー
npm test        # 物理計算の自動テスト
npm run build   # dist/ に出力
```

main に push すると GitHub Actions で GitHub Pages に公開されます（Settings → Pages の Source を「GitHub Actions」にしておく）。

実装メモは [docs/spec/README.md](docs/spec/README.md) にあります。

## ライセンス

MIT License（Copyright (c) 2026 Shin-phys）
