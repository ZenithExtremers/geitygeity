# ゲイティゲイティ

「〜ティ」の並び順を当てる推理ゲーム（ヒット＆ブロー型）。1人でも、1台を回して2人でも遊べます。

遊ぶ：https://zenithextremers.github.io/geitygeity/

判定テスト：https://zenithextremers.github.io/geitygeity/test.html

## セリフ音声

オープンソースの日本語音声合成 Open JTalk（pyopenjtalk）で作成し、音量と「？」の語尾の高さを調整しています。

- HTS Voice "Mei" — © 2009-2013 Nagoya Institute of Technology、[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)（MMDAgent Project）
- HTS Voice "NIT ATR503 M001" — © 2003-2012 Nagoya Institute of Technology（HTS Working Group）、[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

## 3D

[three.js](https://threejs.org/) r187（MIT License、`lib/three-LICENSE.txt`）

## BGM

- 試合中以外：「I Don't Know」作曲 スエノブ（[OpenTracks](https://opentracks.com/bgm/detail/1166)）。OpenTracksの音源利用ライセンスに従い、ゲームのBGMとして使っています。音源はそのまま取り出せないよう変換して `bgm.bin` に入れています。
- 「ヴェリティから逃げろ」モード：「悪魔の囁き」作曲 スエノブ（[OpenTracks](https://opentracks.com/bgm/detail/1509)）。同じく取り出せないよう変換して `chase.bin` に入れています。
- **このゲームの利用者・リポジトリの閲覧者が、bgm.bin・chase.bin などから音源をぬき出してゲームの外で使うこと、素材として再配布することは禁止します。**
- 試合中の曲・効果音：自作（その場で合成）
