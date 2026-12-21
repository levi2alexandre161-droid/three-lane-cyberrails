// Adicione cada atualização no início da lista. A primeira recebe o selo MAIS RECENTE.
export const changelog = [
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
