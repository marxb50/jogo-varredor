# Faxineiro Acrobático — Remaster

Jogue online em **https://marxb50.github.io/jogo-varredor/** e escolha na hora entre **3 edições**:

- **🌟 Mundo 3D — Colina da Barreira 64** (`./mundo-3d/`): Fase aberta em **3D estilo Super Mario 64** com câmera livre 360° (mouse/`Q`/`E`), **Salto Triplo**, **Salto Longo**, **Wall Kick**, **Mergulho de Vassoura (Ground Pound)**, **varrida automática**, 8 Selos Vermelhos, 3 Estrelas Douradas, Morro da Barreira em espiral até o foguete e Ilha das Nuvens!
- **✨ Remaster 2.5D** (`./remaster/`): Three.js WebGL2 com Gari 3D riggado no uniforme oficial, pegada natural com as duas mãos e movimento amplo de varrida, 3 fases em Parnamirim até a Barreira do Inferno, texturas PBR, iluminação HDRI, Bloom e 54 modelos 3D CC0.
- **🕹️ Versão 2D Clássica (Godot)** (`./classico-2d/`): A versão 2D original em Godot Engine preservada na íntegra, com controles de teclado e celular.

## Estrutura do Projeto

- `index.html` — Portal rápido de escolha (**Mundo 3D**, **Remaster 2.5D** e **Versão 2D Clássica**).
- `mundo-3d/` — Nova fase aberta em 3D estilo Mario 64 (reaproveita os ativos de `remaster/`).
- `remaster/` — Edição 2.5D completa (`src/`, `vendor/three/`, `assets/3d/`).
- `classico-2d/` — Exportação original Godot 2D (`index.js`, `index.pck`, `index.wasm`).
- `testar_gari_remaster.sh` — Inicializador local para Linux que abre o seletor das 3 versões no navegador.

## Testar localmente no Linux

```bash
chmod +x testar_gari_remaster.sh
./testar_gari_remaster.sh
```

---
*Faxineiro Acrobático — Remaster*
