# Reequilíbrio do Solo

O percurso v7 vale para as corridas normais NoCoin e YesCoin. A velocidade base sobe de 15 a 34 m/s a 0,17 m/s por segundo, antes do multiplicador de cada mapa. O avanço, a previsão de chegada dos obstáculos e as moedas do foguete usam a mesma curva de velocidade. Os modos de treino preservam o ritmo que já usavam.

As placas de perigo, rampa, salto e portão continuam na pista. O gerador v7 omite a indicação automática de “Livre” e sinaliza o fim dos tetos acessíveis por rampa. Os desvios de carga alternam a faixa desimpedida e usam trens mais altos que um pulo a partir do chão. A aproximação tem avisos vermelhos e a sequência reserva espaço para mudar de trilho. Os trechos de descanso continuam espaçados entre sequências de maior intensidade.

As partidas de IA, 1v1 e ranqueado continuam com os percursos competitivos homologados. No 1v1, os dois jogadores negociam o mesmo percurso. O ranqueado mantém a versão registrada no estado da disputa e a usa para validar os replays. As versões Solo anteriores continuam disponíveis para reproduzir as corridas já admitidas.

## Resultados medidos

A simulação de trilho fixo usou 36 sementes por velocidade e modo, com tentativas de salto ou deslize, por até 180 segundos. O cenário isolado tinha eventos temporários desativados.

| Velocidade do mapa | NoCoin, maior duração | YesCoin, maior duração | Corridas que atingiram 180 s |
| --- | ---: | ---: | ---: |
| 0,7× | 35,12 s | 42,32 s | 0 de 72 |
| 1× | 26,45 s | 32,92 s | 0 de 72 |
| 1,6× | 19,27 s | 24,95 s | 0 de 72 |

Nos 216 testes de trilho fixo, o Solo v7 nunca apresentou uma placa “Livre”. Os contatos fatais com moedas do NoCoin congelaram o relógio no instante esperado. A validação de travessia também conferiu duas trocas de trilho e a saída de um teto para o trecho seguinte.

Na comparação de cadência, foram simuladas 48 corridas de 180 segundos por versão, com colisões impedidas para observar trechos tardios. A medição conta intervalos de pelo menos 0,5 segundo sem trem, barreira ou moeda cruzando o plano do jogador.

| Percurso | Mediana | Percentil 95 | Maior intervalo |
| --- | ---: | ---: | ---: |
| v6 | 1,53 s | 3,17 s | 5,38 s |
| v7 | 1,23 s | 2,07 s | 4,88 s |

TypeScript, build e 260 testes automatizados passaram. A validação no Chromium mobile emulado cobriu o aviso de bloqueio, o desvio por toque, o cronômetro NoCoin e os rótulos de versão no placar. A integração da Edge Function cobriu admissões v5 a v7, histórico, recordes e replays competitivos.

## Registro e publicação

O Supabase guarda a versão no registro da corrida. Os recordes globais NoCoin e YesCoin exibem a versão quando registrada, assim como o histórico pessoal NoCoin. Um tempo menor ou empatado conserva o recorde e a versão associados a ele. Partidas históricas sem versão mantêm seus tempos e recebem a indicação “Versão não registrada”. A melhor marca offline guarda a versão no próprio aparelho.

A admissão e o histórico foram validados com PostgreSQL isolado. Para registrar a versão online e liberar o YesCoin v7, a publicação precisa incluir a Edge Function `cyberrails-api` atualizada. O ambiente de testes retornou HTTP 403 no download dos emuladores Firebase. A equivalência do 1v1 foi conferida na simulação e na negociação de versão, sem abrir uma sala no Firebase de produção.
