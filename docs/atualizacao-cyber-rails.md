# Atualização Cyber Rails

## Jogo e arte

- A Kurama e a sua sequência exclusiva saíram do jogo. O metrô é um cenário independente, com trilhos, plataformas, sinalização e teto a 16 unidades de altura.
- Convergência de Energia, Respiração da Água e Fenda Astral são eventos visuais. O dono pode disparar um deles pelo painel. Partículas ficam nas bordas externas da pista e seguem a configuração de gráficos.
- Os oito emblemas e as doze texturas de capa foram recriados a partir das duas referências, recortados e exportados individualmente em WebP. A geometria da capa acompanha corrida, salto e rolamento.
- As cinco trilhas pagas e três gratuitas usam o equipamento existente. Estrelas, capas, trilhas e skins ocupam espaços separados. As estrelas Prisma, Solar e Vazio têm seis, cinco e quatro pontas, respectivamente.
- A loja mantém as capas anteriores à atualização de cosméticos. Aurora passa a aparecer como Nebulosa Violeta, Brasa como Dragão Rubro e Abismo como Chama Violeta. O servidor reconhece as concessões e códigos antigos, e a troca preserva os IDs originais guardados no inventário.

## Ranqueado

A fila online pareia dois jogadores por faixa de pontos e gera uma pista e uma largada comuns. A disputa usa a mecânica No Coin do X1. O servidor reexecuta a trilha de comandos com passo fixo e admite apenas corridas que chegaram à colisão ou aos 90 segundos. O prazo para entregar os resultados é de dois minutos após a largada. O placar global No Coin usa o fluxo anterior.

O banco registra a pontuação e os totais de vitória, derrota e empate no perfil. Fila, partidas e comprovantes usam o prefixo `competitive:` no armazenamento já protegido por RLS. As transações serializam o fechamento da partida e devolvem o mesmo comprovante quando a entrega é repetida. Se só um jogador entregar uma corrida válida até o prazo, ele vence. Reencontros rápidos do mesmo par são bloqueados por 15 minutos. A IA competitiva aceita até oito inscrições diárias, somando Médio e Difícil, com a virada em UTC. O ranqueado informa a patente, o progresso e a variação de pontos. O modo Fácil sempre vale zero.

O replay valida a corrida e seus limites. Como os comandos são enviados por um navegador, ele pode verificar que o caminho é jogável, sem distinguir um jogador humano de uma automação que produza comandos válidos.

## Publicação

A branch candidata deve passar por revisão e integração antes de publicar. O fluxo de publicação `complete_update` usa o pacote ativo v8 como base verificada, monta a nova função com os módulos compartilhados e consegue restaurar a versão anterior se a verificação das rotas falhar. A atualização não exige mudanças de esquema nem alteração das regras do Firebase. Depois da publicação da API, publique a interface pelo Lovable.
