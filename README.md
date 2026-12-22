# Faxineiro Acrobático — Remaster

Jogue online em **https://marxb50.github.io/jogo-varredor/** e escolha na hora entre duas edições:

- **✨ Remaster 2.5D** (`./remaster/`): Three.js WebGL2 com Gari 3D riggado no uniforme oficial (verde-limão neon, azul royal e faixas refletivas prateadas), pegada natural com as duas mãos e cerdas da vassoura voltadas para o chão, **varrida automática** ao correr, cenários de Parnamirim até a Barreira do Inferno, texturas PBR, iluminação HDRI, Bloom e 54 modelos 3D CC0 (incluindo 5 conjuntos de lixo 3D compostos).
- **🕹️ Versão 2D Clássica (Godot)** (`./classico-2d/`): A versão 2D original em Godot Engine preservada na íntegra, com controles de teclado e celular e botão rápido para voltar ao Remaster 2.5D.

## Estrutura do Projeto

- `index.html` — Portal rápido de escolha de versão (**2D Clássica** ou **Remaster 2.5D**).
- `remaster/` — Edição 2.5D completa (`src/`, `vendor/three/`, `assets/3d/`).
- `classico-2d/` — Exportação original Godot 2D (`index.js`, `index.pck`, `index.wasm`, controles mobile).
- `testar_gari_remaster.sh` — Inicializador local para Linux que abre o seletor de versões no navegador.

## Controles do Remaster 2.5D

- **Setas / A, D**: Correr (com **varrida automática** contínua!)
- **Espaço / Z / ↑**: Pulo variável + duplo pulo no ar
- **X / K**: Combo de varrida 3× (frente, subida e onda dourada)
- **C / L**: Giro-Dash tornado 360°
- **↓ + X (ar)**: Vassoura Pogo
- **↓ + C (ar)**: Mergulho com onda radial de limpeza
- **↓ na ladeira**: Deslize em alta velocidade
- **↑ + direção**: Corrida em paredes e tetos
- **V / E**: Super Limpeza (barra dourada 100%)
- **Celular**: D-Pad e botões touch dedicados (`A`, `X`, `C`, `V`)

## Testar localmente no Linux

```bash
chmod +x testar_gari_remaster.sh
./testar_gari_remaster.sh
```

---
*Faxineiro Acrobático — Remaster*
