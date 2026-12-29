# Cyber Rails · Pistas e tamanho da interface

A atualização usa a branch `codex/cyber-rails-animacoes`.

## Recursos

| Item | Entrega |
| --- | --- |
| 1. Geração inteligente | Sete famílias de trechos determinísticos, espelhamento e seleção sem repetir as duas famílias anteriores. A validação verifica uma faixa livre, espaço para reagir e atravessar dois trilhos, antecedência do trem lateral e as medidas das rotas de salto e rampa. |
| 2. Sinais ferroviários | Placas nos trilhos com estados verde, amarelo e vermelho e rótulos como “Livre”, “Trem”, “Rampa”, “Agache” e “Salte”. A sinalização usa materiais visíveis também com gráficos baixos. |
| 3. Trens entrando nos trilhos | A entrada lateral é gradual. A faixa é sinalizada antes da aproximação e o trem se alinha antes de alcançar o jogador. A colisão acompanha a posição exibida. |
| 4. Bifurcações | Há três escolhas nos trechos que oferecem bifurcação. A rota alta usa rampa e teto, a inferior passa por baixo de um portão e a lateral segue pelo chão. As três escolhas ficam nos trilhos existentes. |
| 5. Rampas conectadas | A rampa leva do chão à plataforma baixa e continua até o teto do trem. A simulação usa as alturas reais dos dois apoios. |
| 6. Formações de moedas | Ondas, curvas, diagonais, arcos e fileiras em diferentes alturas, incluindo moedas em um teto opcional. A faixa indicada como livre também fica livre de moedas comuns. |
| 7. Portões móveis | Portões de subida e descida têm movimento previsível e sinalização. A colisão usa a mesma altura do painel desenhado. |
| 8. Plataformas baixas | As plataformas de 0,6 m existentes foram reaproveitadas e entraram nos novos trechos, com rampas de acesso e transições entre superfícies da mesma altura. |
| 9. Desvios por pouco | Uma indicação breve aparece ao passar perto de um obstáculo dentro da margem de precisão. O efeito é visual. |
| 10. Túneis | A arquitetura do metrô foi reaproveitada. Túneis industriais e futuristas usam paredes, iluminação e acabamentos próprios e ficam ancorados no mundo. |
| 11. Sequências de saltos | Os trechos de plataformas permitem dois ou três apoios consecutivos, com intervalos definidos pela velocidade prevista e pelo tempo no ar. |
| 12. Ritmo variável | O gerador alterna famílias e intervalos, com faixa livre e recuperação adicional depois de um trecho intenso. |
| 13. Dificuldade progressiva | Formações moderadas e intensas entram à medida que a corrida avança. A validação usa a velocidade prevista no trecho, incluindo aceleração e variação do mapa. |
| 14. Tamanho da interface | Pequeno, Médio e Grande, com Médio como padrão, prévia instantânea e preferência local. Menus, textos, botões e HUD se ajustam. Os ajustes individuais de posição, proporção, foto e transparência do cronômetro e WASD são mantidos. |

## Compatibilidade e validação

- Solo NoCoin e YesCoin continuam com suas regras de tempo, moedas e recompensa. Corridas YesCoin são reproduzidas no servidor na versão de pista registrada na abertura.
- A fila normal do ranqueado separa clientes pela versão da pista. Jogadores emparelhados usam a mesma semente, e o replay e a IA usam a versão da partida. Convites ranqueados diretos e o torneio semanal continuam na pista anterior para manter a compatibilidade com clientes e tentativas existentes. Fantasmas antigos continuam disponíveis.
- No 1v1, os dois clientes precisam anunciar suporte para jogar na pista nova. Salas mistas usam a pista anterior. A corrida 1v1 na pista nova usa 60 passos de simulação por segundo independentemente da renderização.
- Os testes cobrem 19.200 trechos gerados, passagem pelas faixas livres, troca de dois trilhos entre trechos, rampas, saltos, portões, aproximação lateral, indicação de precisão, IA e replays. As velocidades ensaiadas vão de 9,8 a 48 unidades do jogo por segundo.
- A validação no Chromium usou retrato e paisagem, quatro áreas de tela, os três tamanhos, recarga da página, alterações na pausa e renderização 3D das novas formações. A verificação em aparelho físico, incluindo desempenho e responsividade ao toque em sessões longas, permanece pendente.
- A prévia pode usar a atualização de código. A ativação online da pista nova requer a versão candidata de `cyberrails-api` no Supabase e, para o 1v1, as regras atualizadas do Realtime Database. A entrega foi feita sem alterações nos dados de produção.

## Arquivos

- **Simulação compartilhada** — `supabase/functions/_shared/runner/course.ts`, `sim.ts`, `competitive.ts` e `yescoin.ts`, todos no mesmo diretório.
- **Renderização** — `src/game/scene/Entities.tsx`, `GameCanvas.tsx`, `World.tsx`, `TrackSignals.tsx` e `TrackTunnels.tsx`, todos em `src/game/scene/`.
- **Interface** — `src/game/Game.tsx`, `src/game/Settings.tsx`, `src/game/SoloHud.tsx`, `src/game/interface-size.ts`, `src/routes/__root.tsx`, `src/routes/ranqueado.tsx` e `src/styles.css`.
- **1v1** — `src/game/online/rooms.ts`, `src/game/online/rules.ts`, `src/game/online/types.ts` e `firebase/database.rules.json`.
- **Integração do servidor** — `src/lib/api.ts`, `scripts/edge-package.mjs`, `supabase/functions/cyberrails-api/index.ts`, `ranked.ts` e `player-community.ts`, com os três últimos em `supabase/functions/cyberrails-api/`.
- **Testes** — `src/test/rail-course.test.ts`, `src/test/interface-size.test.ts`, `src/test/ranked-admission.test.tsx`, `src/test/firebase-online-rules.test.ts` e `supabase/tests/hybrid.test.ts`.
