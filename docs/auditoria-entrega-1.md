# Auditoria do Cyber Rails — primeira entrega

Referência: `auditoria-cyber-rails-completo.md`, seleção original de 86 ideias. Os números abaixo são os do relatório. A implementação parte do código atual, que já inclui a capa WL Dragão Imperial e as correções do ranqueado.

| Área | Itens da auditoria atendidos nesta entrega |
|---|---|
| Conta e loja | 31 combinações de aparência salvas, três espaços por conta; 33 alteração de apelido com validação e intervalo de 24 horas |
| Corridas | 45 ranking semanal; 46 ranking Solo por mapa; 47 histórico individual dos 20 maiores tempos |
| Visual | 9 inclinação lateral; 22 iluminação dinâmica no metrô; 25 variações de cadência entre as novas skins; 36 controle de efeitos cosméticos |
| Eventos | 74 anéis de energia nas esferas; 75 meteoros com aviso antecipado; 76 tempestade elétrica; 78 festival de lanternas; 83 aurora. Os eventos adicionados são visuais; o 79 continua sendo uma fenda visual |
| Controles e HUD | 61 tamanho do HUD Solo; 64 marcas de forma nos obstáculos; 65 intensidade das partículas; 70 tutorial interativo; 71 alertas sonoros opcionais |
| Compartilhamento e desempenho | 90 exportação de imagem do recorde; 97 e 101 ajuste gráfico automático; 109 limite de 30 FPS e efeitos reduzidos no modo bateria |
| Duelo | 42 revanche em nova sala; 68 tempo de resposta medido na confirmação dos envios ao Realtime Database |
| Extras de apoio | 12 ajuste da distância do gesto; 103 reenvio de corridas online admitidas antes de uma desconexão |

O ranking semanal começa na segunda-feira às 00:00 UTC. O ranking por mapa usa a seleção registrada no início das novas corridas Solo. As corridas antigas continuam no histórico sem atribuição presumida de mapa. A fila de reenvio só trata corridas que já tinham um ID emitido pelo servidor. A alteração de apelido não modifica e-mail, UID, papéis ou insígnias. As preferências de gráficos e controle ficam no dispositivo.

## Pontos para a segunda entrega

- Pista e movimento: 3, 4, 7, 10, 19, 20, 21, 23, 24, 35 e 81. O item 79 ainda requer passagem real. Confirmar as regras de colisão e o efeito no replay competitivo antes de modificar a simulação compartilhada.
- Progressão e economia: 34, 38, 40, 48, 51–57 e 60. Validar as regras da temporada e aplicar recompensas uma única vez no servidor.
- Social e duelos: 43, 44, 87, 91, 93, 94 e 96. Resolver regras de observação da sala e privacidade antes de expor dados de jogadores. A revanche ainda precisa de validação com dois dispositivos.
- Vitrine e HUD: 58, 62, 66 e 67. O lado do botão de pausa já pode ser escolhido. A movimentação livre dos controles ainda não foi implementada.
- Validação: 16, 29, 63, 77, 99 e 102. O relatório pede inspeção em dispositivo físico e teste de produção para parte desses itens. Os temas já removidos a pedido do proprietário, como Kurama (73), continuam fora da seleção.

Os outros itens da seção complementar permanecem sugestões separadas da seleção original. A entrega requer validar a versão candidata da API e publicar a interface pelo Lovable.
