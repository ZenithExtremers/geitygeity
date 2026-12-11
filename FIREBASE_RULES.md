# オンラインの中継（Firebase）のルール

ゲイティゲイティは、端末どうしが直接つながらないとき（学校・お店のWi-Fiなど）、ちんちん侍と同じ Firebase（chinchin-samurai）の Realtime Database の `geity/<部屋番号>/m` を使って手紙を受け渡す。

Firebase コンソール → Realtime Database → ルール に、いまの `"rooms": {...}` の**となり**へ次の `"geity"` を足して公開する（`rooms` はそのまま残す）。

```json
"geity": {
  "$code": {
    ".validate": "$code.matches(/^[0-9]{4}$/)",
    ".read": "auth != null",
    ".write": "auth != null && !newData.exists()",
    "m": {
      ".indexOn": ["to"],
      "$id": {
        ".write": "auth != null && (!data.exists() || !newData.exists())",
        ".validate": "newData.hasChildren(['f', 'to', 'd', 't']) && newData.child('f').isString() && newData.child('f').val().length <= 40 && newData.child('to').isString() && newData.child('to').val().length <= 40 && newData.child('d').isString() && newData.child('d').val().length <= 60000"
      }
    }
  }
}
```

- 匿名ログイン（ちんちん侍で有効にしてあるもの）を使う
- 読んだ手紙は受け取った側が消す。部屋を作った人が部屋を作るとき・やめるときに部屋ごと消す
