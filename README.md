# Unlife

[Português](README.pt-BR.md) · [Español](README.es.md)

Write a name. It becomes cells in Conway's Game of Life. It lives, bleeds into the paper and dies. What remains is its fossil, and the number of generations it lived.

**[felipebossolani.github.io/unlife](https://felipebossolani.github.io/unlife/)**

<img src="docs/conway-en.gif" width="560" alt="CONWAY lived 606 generations.">

<img src="docs/felipe.jpg" width="420" alt="FELIPE lived 504 generations.">

## The number

A name has died at the first generation from which the board is only still lifes, oscillators and things leaving in straight lines, with no collision still to come. The engine proves it: it takes the board apart, follows each piece through its whole period, checks that no two can ever touch, and then walks the life again to find the first generation where that was already true. If it cannot prove an end, the page gives no number.

The same name always lives the same life. The font, the spacing and the rules are frozen as version 1, and links carry that version. Case and accents do not change a life.

## The engine

[Hashlife](https://en.wikipedia.org/wiki/Hashlife), written in [Blood](https://blood-lang.org) and compiled to WebAssembly: 23 KB gzipped, no imports. The life you watch runs one generation at a time, which any simulator could do. Hashlife earns its place afterwards, when it jumps a billion generations to find a glider 250 million cells away.

## Build

Blood 0.0.29, clang 16 or later with `wasm-ld`, and Node 22.

```sh
npm ci
npm run build:engine   # engine/ to site/unlife.wasm
npm run build          # site/ to dist/
npm run serve          # http://127.0.0.1:8080/unlife/
npm test
npm run test:browser
```

## Credits

John Conway, for the Game of Life (1970). Bill Gosper, for Hashlife (1984). The Blood authors, for the language. Frederic Cambus for Spleen and Production Type for Newsreader ([licenses](THIRD-PARTY-LICENSES.md)).

Created by [Felipe Bossolani](https://x.com/felipebossolani). [MIT](LICENSE).
