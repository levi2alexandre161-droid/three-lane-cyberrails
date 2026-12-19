# Novo personagem exclusivo: ECLIPSE (só por código ou passe VIP)

## Sobre a imagem enviada
A imagem mostra o Satoru Gojo, personagem protegido de Jujutsu Kaisen. Ele não será reproduzido, nem com outro nome ou com pequenas trocas. No lugar entra um personagem original e exclusivo do Neon Rails, que aproveita só o clima que você pediu: escuro, com detalhes roxos, e com cara de personagem raro.

## Como será o ECLIPSE
- Feiticeiro encapuzado: capuz e manto curto roxo-escuro, aberto atrás para balançar na corrida.
- Máscara dourada lisa cobrindo o rosto, com dois cortes luminosos azuis no lugar dos olhos.
- Runas roxas brilhando no peito, nas costas e nas mangas.
- Luvas com brilho azul e um anel de energia flutuando atrás da cabeça.
- Calça preta e botas escuras com sola roxa luminosa.
- Modelo 3D completo (frente, costas e laterais), na mesma altura e proporção dos outros personagens.

Nome e detalhes podem mudar: se preferir outro estilo ou um desenho seu, basta recusar o plano e dizer qual.

## Como ele é obtido
- Não é vendido por moedas. Na loja ele aparece como "Exclusivo", sem botão Comprar, com o aviso "Disponível por código ou passe VIP" e um atalho para a tela de códigos.
- Por código: você cria no Painel Admin um código que dá o ECLIPSE (isso já existe hoje); o jogador resgata e o personagem fica na conta para sempre. Você também pode dar o personagem direto a um jogador pelo painel.
- Pelo passe VIP: fica para depois, quando criarmos o passe. Nesta etapa não entra nenhum botão de VIP, para não haver botão sem função.
- Depois de obtido, aparece o botão Equipar, igual aos outros.

## O que você vai ver
1. ECLIPSE na loja como sétimo personagem, marcado como Exclusivo, com o preview 3D girando.
2. Equipado, ele é o personagem da partida, com as mesmas animações de corrida, pulo, deslize e derrota.
3. Texto da loja passa de "Seis personagens" para "Sete personagens".

Nada muda nas regras do jogo, nos mapas nem nos outros seis personagens.

## Passos
1. Marcar na lista de personagens quais podem ser comprados com moedas e cadastrar o ECLIPSE como não comprável.
2. Fazer a compra recusar personagens exclusivos também no servidor, para ninguém burlar a loja.
3. Adicionar a definição dele (cores, descrição curta) e montar as peças 3D sobre o mesmo esqueleto animado que todos usam.
4. Ajustar a loja: etiqueta Exclusivo, aviso e atalho para códigos no lugar do botão Comprar; texto para sete personagens.
5. Testar, no tamanho de PC e de celular, com uma conta de teste temporária:
   - loja mostrando ECLIPSE como Exclusivo, sem botão Comprar;
   - tentativa de compra direta recusada, mesmo com moedas sobrando;
   - criar um código que dá o ECLIPSE, resgatar, e ver o botão Equipar;
   - equipar, recarregar a página e confirmar que ficou salvo;
   - uma partida com ele: correr, trocar de pista, pular, deslizar e perder.
   A conta e o código de teste são apagados no fim.

## Fica para depois
- Passe VIP (gamepass) que libera o ECLIPSE: exige definir se será pago com dinheiro real ou com moedas, e o preço.

## Detalhes técnicos
- Migração: `alter table public.skins add column purchasable boolean not null default true`; linha nova (`eclipse`, `ECLIPSE`, price 0, sort 7, purchasable false); `buy_skin` passa a lançar "Este personagem não está à venda" quando `purchasable` é falso. `redeem_code`, `admin_grant_skin` e `equip_skin` não mudam.
- Regenerar os tipos do banco depois da migração.
- `src/game/skins.ts`: novo estilo `"mage"` em `SkinStyle` e a entrada `eclipse`.
- `src/game/scene/Character.tsx`: bloco `skin.style === "mage"` com capuz, máscara, manto ligado ao `cape` já animado, anel (torus) e runas emissivas. Só geometrias primitivas e materiais compartilhados, sem texturas novas, para manter leve no Android.
- `src/routes/loja.tsx`: ramo para `purchasable === false` no painel e na lista; troca do subtítulo.
- Ao construir: registrar o passe VIP em `roadmap.md` como tarefa em aberto.
