# Unlife

[English](README.md) · [Português](README.pt-BR.md)

Escribe un nombre. Se vuelve células en el Juego de la Vida de Conway. Vive, sangra en el papel y muere. Lo que queda es su fósil, y el número de generaciones que vivió.

**[felipebossolani.github.io/unlife](https://felipebossolani.github.io/unlife/es/)**

<img src="docs/conway-es.gif" width="560" alt="CONWAY vivió 606 generaciones.">

<img src="docs/felipe.jpg" width="420" alt="FELIPE vivió 504 generaciones.">

## El número

Un nombre murió en la primera generación en que el tablero solo tiene formas inmóviles, osciladores y cosas que se van en línea recta, sin ninguna colisión por venir. El motor lo demuestra: separa el tablero en piezas, sigue cada una durante un período entero, comprueba que nunca dos de ellas se tocarán y recorre la vida otra vez hasta hallar la primera generación en que eso ya era cierto. Si no puede demostrar un final, la página no da número.

El mismo nombre vive siempre la misma vida. La fuente, el espaciado y las reglas están congelados en la versión 1, y los enlaces llevan esa versión. Las mayúsculas y los acentos no cambian una vida.

## El motor

[Hashlife](https://en.wikipedia.org/wiki/Hashlife), escrito en [Blood](https://blood-lang.org) y compilado a WebAssembly: 23 KB con gzip, ninguna importación. La vida que miras avanza una generación a la vez, y eso lo haría cualquier simulador. Hashlife se gana su lugar después, cuando salta mil millones de generaciones para encontrar un planeador a 250 millones de células.

## Compilar

Blood 0.0.29, clang 16 o posterior con `wasm-ld`, y Node 22.

```sh
npm ci
npm run build:engine   # engine/ a site/unlife.wasm
npm run build          # site/ a dist/
npm run serve          # http://127.0.0.1:8080/unlife/
npm test
npm run test:browser
```

## Créditos

John Conway, por el Juego de la Vida (1970). Bill Gosper, por Hashlife (1984). Los autores de Blood, por el lenguaje. Frederic Cambus por Spleen y Production Type por Newsreader ([licencias](THIRD-PARTY-LICENSES.md)).

Creado por [Felipe Bossolani](https://x.com/felipebossolani). [MIT](LICENSE).
