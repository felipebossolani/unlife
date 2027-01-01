# Unlife

[English](README.md) · [Español](README.es.md)

Escreva um nome. Ele vira células no Jogo da Vida de Conway. Vive, sangra no papel e morre. O que fica é o fóssil, e o número de gerações que ele viveu.

**[felipebossolani.github.io/unlife](https://felipebossolani.github.io/unlife/pt/)**

<img src="docs/conway-pt.gif" width="560" alt="CONWAY viveu 606 gerações.">

<img src="docs/felipe.jpg" width="420" alt="FELIPE viveu 504 gerações.">

## O número

Um nome morreu na primeira geração em que o tabuleiro só tem formas imóveis, osciladores e coisas indo embora em linha reta, sem nenhuma colisão por vir. O motor prova isso: separa o tabuleiro em peças, segue cada uma por um período inteiro, confere que duas delas nunca vão se tocar e percorre a vida outra vez até achar a primeira geração em que isso já era verdade. Se não consegue provar um fim, a página não dá número.

O mesmo nome vive sempre a mesma vida. A fonte, o espaçamento e as regras estão congelados na versão 1, e os links levam essa versão. Maiúsculas e acentos não mudam uma vida.

## O motor

[Hashlife](https://en.wikipedia.org/wiki/Hashlife), escrito em [Blood](https://blood-lang.org) e compilado para WebAssembly: 23 KB com gzip, nenhuma importação. A vida que você assiste anda uma geração por vez, e isso qualquer simulador faria. O Hashlife justifica o lugar depois, quando salta um bilhão de gerações para achar um planador a 250 milhões de células.

## Compilar

Blood 0.0.29, clang 16 ou mais novo com `wasm-ld`, e Node 22.

```sh
npm ci
npm run build:engine   # engine/ para site/unlife.wasm
npm run build          # site/ para dist/
npm run serve          # http://127.0.0.1:8080/unlife/
npm test
npm run test:browser
```

## Créditos

John Conway, pelo Jogo da Vida (1970). Bill Gosper, pelo Hashlife (1984). Os autores do Blood, pela linguagem. Frederic Cambus pela Spleen e Production Type pela Newsreader ([licenças](THIRD-PARTY-LICENSES.md)).

Criado por [Felipe Bossolani](https://x.com/felipebossolani). [MIT](LICENSE).
