# Evento Kurama — especificação inicial

Branch de desenvolvimento isolada. Nenhuma integração ativa nesta etapa.

- Fera inteiramente 3D, nove caudas articuladas, movimentos de cabeça, mandíbula e patas, rugido e aura de chakra.
- Animar formação gradual e lançamento de três Bijūdama gigantes.
- Primeiros dois ataques erram deliberadamente: pares esquerda/direita, direita/esquerda, cima/direita, direita/cima, cima/esquerda ou esquerda/cima. Nunca dois ataques para cima. Não atingir o jogador.
- Terceiro ataque: concentração especial de chakra, lançamento central e impacto no meio dos três trilhos, abrindo cratera que abrange os três.
- Transição para submundo por 1 a 3 minutos e retorno à superfície, sem reiniciar partida ou cronômetro No Coin.
- Preservar mecânicas e gerações existentes. Não alterar Firebase de produção nem main.
- Proposta técnica: separar modelo 3D, animações, controlador de fases, projéteis e cenário subterrâneo. Efeitos gráficos escaláveis sem alterar colisões.

Status: planejamento e estrutura inicial; modelo, animações, integração e testes ainda pendentes.

## Revisão da sequência cinematográfica

Terceira Bijūdama: tremor progressivo da câmera, impacto central, poeira, tela preta por alguns segundos; pausar simulação e cronômetro durante a transição. A cratera não abre instantaneamente: começa durante a escuridão e termina visivelmente após a imagem voltar. Em seguida, queda cinematográfica e retomada da corrida no submundo por 1–3 minutos de jogo ativo. Descarregar recursos exclusivos da superfície e da Kurama, preservar estado lógico, personagem, recordes e progresso. Reconstruir a superfície antes do retorno, descarregar recursos exclusivos do submundo, sem reiniciar partida. Duração exata da tela preta e seleção do tempo subterrâneo ainda a definir. Não contar pausas cinematográficas como tempo competitivo.
