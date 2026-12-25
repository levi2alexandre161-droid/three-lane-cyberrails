# Roadmap

- [x] Deploy da função cyberrails-api com verify_jwt=false: implantada e respondendo; chamada sem token válido devolve o 401 próprio da função, provando que a validação do Supabase está desligada e o login do Firebase decide quem entra.
- [x] Função atender dados aqui: decisão do dono foi deixar como está — o app continua chamando a função de outro projeto e este banco segue sem o esquema cyberrails_game e sem o segredo SUPABASE_DB_URL.
- [x] Variáveis VITE_ENABLE_HYBRID_ACCOUNT, VITE_ENABLE_HYBRID_RUNS e VITE_ENABLE_HYBRID_INVENTORY ativadas na prévia e na produção.

- [x] Título equipado único: corrida, remoção e nomes no Top Global verificados com dados de teste; seleção única coberta por testes. X1 com duas contas reais ainda depende de conferência do dono.

- [x] Atualização visual: menu, loja com raridades/Natal, pódio e fim de partida; layout mobile, reinício, novo recorde e redução de animações verificados. Lógica preservada.

- [x] Eventos dinâmicos visuais: drones, expresso lateral e clima temático; intervalos, pausa e cenário verificados. Fluidez a 60 FPS depende de conferência em celular real.

- [ ] Domínio próprio para o jogo. Aguarda o dono passar para um plano pago e comprar o domínio em Project Settings → Domains.

- [ ] Passe VIP (gamepass) que libera o ECLIPSE. Aguarda o dono definir: pago com dinheiro real ou com moedas, e o preço.
- [ ] Atualização de Natal: personagem Papai Noel, trilha de Natal e jogador PRIME 2012 na loja.
- [ ] Papai Noel e PRIME 2012 só por código.
- [ ] Personagem DONA19 na loja.
- [ ] Ranking TOP 10 com tags automáticas (lista, perfil e acima do personagem).
- [ ] Trilha preta e branca de futebol na loja.

- [x] Renovação visual mobile: cenário vivo, menus nítidos e partículas reutilizadas; regras e arquivos de segurança preservados.

- [ ] Amigos Firestore e duelos RTDB: interface, códigos, pedidos, convites, lobby e fantasma.
- [ ] Publicar apenas regras das novas coleções e regras RTDB no Firebase do dono; aguarda acesso ao projeto Firebase.
- [ ] Prêmio extra de 1000 moedas por vitória: aguarda serviço Firebase confiável para validar resultados e conceder prêmio sem mudar regras existentes.
- [ ] Verificar duas contas Firebase em duelo real após publicação das novas regras.
