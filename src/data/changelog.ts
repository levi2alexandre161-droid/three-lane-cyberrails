// Adicione cada atualização no início da lista. A primeira recebe o selo MAIS RECENTE.
export const changelog = [
  {
    title: "Especial de Natal e Cyber Command",
    date: "22/12/2026",
    added: [
      "Cinco skins natalinas, três capas, insígnias equipáveis e loja com prévias 3D.",
      "No mapa Natal, ganhe um token a cada 20 segundos sobrevividos. As compras do evento vão até 27/12, no horário de Brasília.",
      "O pódio do Top Global exibe prata à esquerda, ouro no centro e bronze à direita.",
    ],
    fixed: [
      "Moedas no teto acompanham trens em movimento, inclusive quando param junto a barreiras.",
      "O Escudo Dourado deixa você atravessar obstáculos e mantém os objetos na pista.",
    ],
    changed: [
      "Os conjuntos de moedas da corrida solo passam a ter quatro moedas, e os trens ficaram mais longos.",
      "Modo Turbo, Escudo Dourado, Tempestade de Neve e Febre de Estrelas compõem o sorteio da corrida solo.",
    ],
  },
  {
    title: "Natal nos trilhos e Ranking Offline",
    date: "21/12/2026",
    added: [
      "Modo Offline (PWA instalável) — abra o jogo com internet uma vez e aguarde o download. Depois, jogue solo sem conexão. O melhor tempo offline da sua conta vai para o Ranking Offline quando a conexão voltar. O Top Oficial fica separado e as moedas offline continuam no aparelho.",
      "Trens com neve e luzes, rampas douradas, presentes e arcos de bastão de doce no mapa Natal.",
      "Créditos e suporte oficial nas laterais do menu — siga @fmt.levi00 no TikTok ou envie sugestões e denúncias por e-mail.",
      "Ative a Tela Cheia pelo ícone na lateral direita. Ao tocar em Jogar, o jogo também tenta ativá-la automaticamente.",
      "Eventos Dinâmicos trazem patrulhas de drones, um expresso lateral e efeitos de clima neon durante a corrida.",
      "Siga as setas neon nos trens parados para subir a rampa, correr pelo teto e saltar para outro trem.",
      "Nove formações misturam trens, barreiras e moedas. Cuidado com os arcos de moedas sobre as barreiras!",
      "Ao aterrissar de um pulo, o impacto espalha energia neon e o deslize deixa um rastro de faíscas.",
      "Envie pedidos de amizade e veja sua lista de Amigos.",
      "Convide um amigo para o Duelo Online (1v1) no mesmo mapa.",
    ],
    fixed: [
      "A conta volta a carregar automaticamente ao retornar do login.",
      "As ondas clássicas voltaram a aparecer junto das nove novas formações.",
      "Otimizamos o uso da GPU para reduzir quedas de FPS no celular.",
      "O intervalo entre os conjuntos cresce com a velocidade e inclui o espaço das rampas.",
    ],
    changed: [
      "Os atalhos ficam nas laterais e os botões de partida ficam embaixo, com o personagem em destaque.",
      "Cada nível de qualidade gráfica agora limita a resolução para equilibrar nitidez e desempenho.",
      "O cronômetro muda de cor durante a corrida solo e o painel de pausa mostra seu tempo.",
    ],
  },
  {
    title: "Largada e painel de corrida",
    date: "21/12/2026",
    added: [
      "Na corrida solo, a câmera acompanha o salto de largada antes de o tempo começar.",
      "O cronômetro ganha brilho violeta em 1 minuto e dourado em 3 minutos.",
      "Cada direção tem um som próprio na troca de pista.",
    ],
    fixed: [
      "O som de troca de pista só toca quando você muda de trilho.",
      "O toque na moeda também dispara o som grave de fim de corrida.",
    ],
    changed: [
      "O cronômetro passou para o centro da tela. O botão de pausa fica no canto superior direito.",
      "O painel de pausa mostra o tempo da corrida e reúne as opções de continuar, reiniciar ou voltar ao menu.",
    ],
  },
  {
    title: "Trens, trilhos e recordes",
    date: "20/12/2026",
    added: [
      "O chão pisca em vermelho no trilho de cada trem que vem na sua direção.",
      "Compartilhe o tempo da corrida ou seu recorde pessoal no ranking.",
    ],
    fixed: [
      "Os trens em movimento param ao encostar nas barreiras.",
      "As moedas voltaram a aparecer em sequências de três por trilho.",
    ],
    changed: [
      "Saíram os trens que seguiam na mesma direção do corredor.",
      "Depois de três sequências de moedas lado a lado, há mais espaço para o próximo salto.",
    ],
  },
];
