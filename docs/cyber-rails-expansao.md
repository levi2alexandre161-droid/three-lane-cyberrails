# Expansão do Cyber Rails

## Entrega

| # | Recurso | Onde aparece |
| --- | --- | --- |
| 1 | Trilhos cruzados com conexões diagonais, setas e aviso de trilho livre | Solo e Explorar |
| 2 | Trem translúcido identificado como holograma, sem colisão | Solo e Explorar |
| 3 | Três pranchas com silhuetas, cores, raridades e iluminação próprias. A oficina usa o mesmo modelo 3D da corrida | Loja → Oficina → Pranchas |
| 4 | Estações abertas com coberturas, iluminação, plataformas e rotas alternativas | Solo e Explorar |
| 5 | Plataformas elevatórias com entrada por rampa, subida e descida graduais. A malha e a superfície de colisão usam a mesma altura | Solo e Explorar |
| 6 | Passagem lateral opcional com iluminação discreta, acesso por rampa e saída livre | Solo e Explorar |
| 7 | Expressões e poses de salto, aterrissagem e desvio próximo no mesmo rig das skins | Durante a corrida |
| 8 | Moradores instanciados nas calçadas e em janelas, com reações à aproximação | Cenários urbanos |
| 9 | Ponte ferroviária com ilha, água e ondas. As ondas decorativas são omitidas na qualidade Baixa | Solo e Explorar |
| 10 | Três escolhas de entrada e três poses de vitória, com prévia 3D. A vitória aparece no recorde Solo, no duelo vencido e na vitória ranqueada | Loja → Oficina |
| 11 | Repetição cinematográfica local de até seis segundos, com câmera lateral, opção de pular e acesso repetido pelo resultado | Derrota Solo e treino |
| 12 | Treino curto de salto, troca de trilho e deslize, com dicas, contagem de contatos e trechos limpos | Lobby → Modo treino → Precisão |
| 13 | Sons Arcade, Cristal e Motor para moedas e aterrissagem, com seleção e prévia independentes | Loja → Oficina → Sons |
| 14 | Visita aos seis novos trechos com o cenário selecionado, usando botões, teclado ou toque. A visita não gera partida nem pontuação | Lobby → Explorar |
| 15 | Capturas JPEG iniciadas pelo jogador, com até 18 imagens locais por conta do navegador e ações de baixar e excluir | Botão da câmera durante a corrida Solo ou replay. Galeria no lobby |

## Compatibilidade e armazenamento

- Os novos trechos entram no Solo da versão 5. O YesCoin online negocia a versão do percurso com o servidor, que reaplica os comandos no simulador compartilhado antes de registrar o resultado. As versões 1 a 4 continuam aceitas.
- O X1 e o ranqueado continuam usando suas versões competitivas. Os novos itens de Oficina são cosméticos gratuitos. A mecânica da prancha e os valores de moedas, pontos e patentes continuam com as regras existentes.
- A Oficina salva preferências por conta no navegador. A galeria usa IndexedDB local. As capturas não são enviadas ao servidor. O replay é temporário e tem limite de seis segundos e 97 amostras.

## Arquivos alterados

- **Pistas e compatibilidade** — `supabase/functions/_shared/runner/course.ts`, `supabase/functions/_shared/runner/sim.ts`, `src/lib/api.ts`.
- **Ambiente 3D** — `src/game/scene/ExpansionScenery.tsx`, `World.tsx`, `DistrictScenery.tsx`, `SceneryInstances.tsx`, `Entities.tsx`, dentro de `src/game/scene/`.
- **Corrida, exploração e replay** — `src/game/Game.tsx`, `src/game/scene/GameCanvas.tsx`, `src/game/scene/run-replay.ts`.
- **Personagem, prancha e som** — `src/game/scene/Character.tsx`, `src/game/scene/SoloGear.tsx`, `src/game/scene/textures.ts`, `src/game/audio.ts`, `src/game/runner-style.ts`.
- **Loja e resultado ranqueado** — `src/routes/loja.tsx`, `src/routes/ranqueado.tsx`, `src/components/SkinPreview.tsx`, `src/components/StyleWorkshop.tsx`.
- **Capturas e galeria** — `src/game/moments.ts`, `src/components/MomentsGallery.tsx`.
- **Regressões** — `src/test/expansion.test.ts`.

## Verificação

- TypeScript e build de produção aprovados.
- Vitest com 244 testes aprovados. A cobertura inclui rotas seguras em três velocidades, plataforma elevatória, treino de precisão, persistência das preferências e limite do replay.
- Dois testes de integração aprovados com a Edge Function e PostgreSQL local. A suíte inclui a admissão do YesCoin pela versão atual e o cálculo do resultado pelo replay.
- Teste no Chromium em viewport móvel com WebGL. Foram percorridas a Oficina, a exploração, a captura, a abertura e a exclusão da foto na galeria e a repetição da derrota.

## Pendências de publicação e validação

- Atualizar a função `cyberrails-api` no Supabase para liberar o percurso da versão 5 no YesCoin online. A validação desta entrega foi local.
- Aferir estabilidade de quadros e aparência em celulares reais, incluindo sessões longas. Os 15 testes que dependem do emulador Firebase ficaram fora da suíte executada.
