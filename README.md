# mecha-td

右から攻めてくるロボットや戦闘機を、左側の自機ロボットで迎え撃つ横視点のタワーディフェンスです。ブラウザで動き、PCとiPhoneの両方で遊べます。

- 仕様書：Claude のドキュメント「メカ防衛ゲーム 仕様書」（最新版はそちら）
- 旧仕様（Codex 版 v0.2）：`docs/archive/spec-v0.2-codex.md`（参考用）

## 遊び方（M0 時点）

| 操作 | PC | スマホ |
| --- | --- | --- |
| 左右移動 | A / D（← / →）。画面の端から端まで移動可 | 左下のパッド |
| 照準 | マウス | 画面をタップ・ドラッグ |
| 射撃 | 自動 | 自動 |
| ジャンプ | W / Space | JUMP ボタン |
| ブースト | Shift | BOOST ボタン |
| 一時停止 | Esc | 右上のボタン |

iPhone は横向きで遊びます。画面の回転ロック中（縦向きのまま）でも、ゲーム画面が90度回って表示されるので、端末の上側を左にして横持ちしてください。

## 動かし方

ビルドは不要です。リポジトリのフォルダで簡易サーバーを立てて開きます。

```
python3 -m http.server 8000
# → http://localhost:8000/
```

URL の末尾に付けるオプション：

- `?debug=1` … FPS・入力状態・当たり判定を表示
- `?touch=1` … PC でもスマホ用の操作部を表示

## 自動テスト

Playwright（Python）で PC と iPhone 相当の画面の操作を確認します。サーバーを `8765` 番で立ててから実行します。

```
python3 -m http.server 8765 &
python3 tests/m0_test.py
python3 tests/rotate_test.py
```

## 構成

```
index.html / style.css
src/
  main.js          起動・画面の整数倍拡大・メインループ・一時停止
  config.js        調整用の数値
  input/input.js   キーボード・マウス・タッチを共通の入力にまとめる
  game/            自機・シーン
  gfx/             ドット絵（文字の格子で定義して画像化）
```
