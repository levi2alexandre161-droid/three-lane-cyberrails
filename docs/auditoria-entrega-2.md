# Auditoria do Cyber Rails — segunda entrega

| Área | Itens atendidos nesta entrega |
| --- | --- |
| Progressão | 34 skin Sentinela da Pista; 38 classificação mensal separada da patente permanente; 40 resgate da temporada anterior; 51 distância e 52 precisão a partir dos replays verificados; 53 dias de jogo acumulados, sem perder o progresso por faltar; 54 passe gratuito; 55 níveis; 56 baú de conteúdo fixo e informado; 57 meta pessoal; 60 recompensa por explorar três mapas registrados |
| Competição | 48 torneio No Coin semanal, em prova de tempo individual com classificação, três tentativas, pista comum e validação do replay no servidor |
| Social | 43 e 44 treino contra o próprio melhor fantasma registrado ou o de um amigo; 87 transmissão de duelo com atraso mínimo de 10 segundos e autorização dos dois jogadores; 91 perfil com visibilidade configurável; 93 votação entre o mapa da sala e a Estação Central; 94 desafios pendentes entre amigos; 96 sugestões com caixa de revisão do proprietário |
| Pista | 3 e 4 troca de trilho com aceleração e inércia no Solo; 7 recuperação após um desvio rente; 10 impulso lateral por sequência; 19 alturas físicas variadas em trens isolados; 21 barreiras sinalizadas que se assentam antes da zona de colisão; 35 entradas por estilo; 77 patrulha visual de robôs; 81 acabamento sazonal dos trens de Natal |
| HUD e coleção | 58 coleção de insígnias adquiridas; 62 posição do HUD e lado de pausa e tela cheia ajustáveis; 66 tremor de câmera opcional; 67 foto local para o cronômetro |

## Regras adotadas

- O ranqueado mensal segue o mês UTC. O passe gratuito usa corridas Solo online de pelo menos 20 s, e seus resgates têm crédito único. A primeira recompensa de temporada exige 200 pontos no mês anterior. As tentativas do torneio reiniciam na segunda-feira às 00:00 UTC.
- O torneio funciona como prova contra o relógio. Ganha quem sobrevive por mais tempo sem tocar em moeda ou obstáculo letal. A tentativa dura até 90 segundos. Os resultados usam um placar separado e valem zero moedas e zero pontos de patente.
- O fantasma usa partidas com comandos registrados pelo servidor após a atualização. Para colegas, exige amizade aceita e permissão de compartilhamento. O treino de fantasma não envia resultado ao servidor.
- O espectador recebe uma pista esquemática e o placar atrasado. A configuração inicial de compartilhamento de perfil e fantasma é privada. O ranking existente segue com seus dados públicos anteriores.
- O voto pela Estação Central precisa da concordância dos dois jogadores. A sala mantém o mapa original em caso de divergência. A caixa de sugestões só pode ser lida pelo proprietário.

## Limites e publicação

- Itens 20, 23 e 79: portais atravessáveis, ponte e Fenda Astral foram adicionados como extensões visuais. A ponte anima os segmentos exteriores, e os portais não trocam de mapa nem alteram a colisão. O torneio tem tabela semanal e não tem chave eliminatória.
- Itens 24, 29, 63, 99 e 102 ainda exigem conferência adicional. As formações existentes de moedas foram preservadas, os atalhos WASD visuais continuam no ranqueado e a proteção de pontuação Solo segue o contrato anteriormente implantado. O desempenho em um celular real ainda precisa de medição.
- Os novos recursos de conta precisam da função `cyberrails-api` atualizada. Votação e espectador também precisam das regras de `firebase/database.rules.json` implantadas no Realtime Database. A interface continua sendo publicada no Lovable. Faça essas etapas após os testes da versão candidata.
