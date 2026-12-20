# Amigos e duelos — ativação no Firebase do dono

O app usa o Firebase existente e sua URL RTDB. Nenhuma coleção antiga ou regra do arquivo `firestore.rules` foi modificada.

1. No console do projeto `cyber-rails`, abra Realtime Database. Crie a instância indicada pela URL, se ela ainda não existir. Em Regras, publique `firebase/database.rules.json`. Não use modo de teste nem acesso público. Se já houver regras RTDB, incorpore apenas `duels` sem substituir as outras áreas.
2. Em Firestore Database → Regras, insira o conteúdo de `firebase/social.rules.fragment` dentro do bloco `/databases/{database}/documents`, antes do fechamento. Preserve TODOS os matches e funções existentes. O fragmento reutiliza `signedIn` e `isSelf` do arquivo atual.
3. Google e E-mail/Senha continuam iguais. Os novos recursos exigem e-mail confirmado, assim como as regras atuais.
4. Abra duas contas confirmadas em navegadores separados. Confira código único, pedido, aceite/recusa, convite, disputa de última vaga, pronto, contagem, salto/slide do fantasma, placar e resultado. Confira também que uma conta não escreve o estado da outra e que visitantes não acessam esses dados.

## Dados novos

- `socialProfiles/{uid}`: código, nome, skin e recorde público; dados copiados do perfil e validados contra ele. Nenhum e-mail público.
- `friendCodes/{code}`: reserva imutável de código único. Só leitura individual, sem listagem.
- `friendRequests/{pairId}`: pedido com dois participantes. Só o destinatário aceita/recusa.
- `duelInvites/{id}`: convite entre amigos aceitos.
- RTDB `duels/{code}`: mapa, seed, participantes, início e estados. Apenas o criador inicia após os dois prontos; cada jogador só escreve seu próprio estado. Vaga de convidado é reservada por transação.

O código fica no perfil social separado: adicionar um campo ao perfil antigo violaria a lista de campos das regras existentes. A pista usa a mesma seed e mapa; fantasmas não participam de colisões. O placar mede sobrevivência em milissegundos, igual ao recorde atual. Sair da aba encerra a corrida online; desconexão interrompe o duelo sem conceder prêmio.

## Limites e prêmio

Este é um duelo **casual, com simulação nos aparelhos**, não um servidor anti-cheat. As regras restringem acesso e formato, mas não comprovam cada movimento/obstáculo. Não conceda moedas com base apenas no estado RTDB.

O bônus escolhido é **1000 moedas**. Ele fica desativado até existir um serviço confiável no Firebase do dono: validação de corrida, finalização única por duelo, transação idempotente de prêmio, sem aceitar pontuação ou vencedor declarados pelo navegador. A recompensa normal existente permanece intacta. Não há credencial administrativa Firebase disponível nesta integração; nenhuma chave privada deve ser colocada no navegador.

As salas são de uso único; reiniciar exige nova sala. Salas antigas não são recicladas pelo cliente para impedir que apague partidas de terceiros. Antes de uso em grande escala, configure limpeza confiável de salas/convites expirados e quotas no Firebase. O código de 4 dígitos é compartilhável, não uma senha: um usuário confirmado com o código pode ler o lobby; uma terceira conta não pode entrar nem escrever.

## Serviço de bônus preparado (ainda NÃO publicado)

`firebase/functions` contém a função acionada por pedidos de finalização no RTDB. Ela lê as duas corridas **já salvas** no Firestore, verifica proprietário, início no horário do duelo, duração limitada ao tempo real, recompensa normal, fim de ambos e correspondência do placar; deriva o vencedor dos registros e concede 1000 moedas numa transação administrativa. Recibos e consumo de cada corrida impedem pagamento duplicado, inclusive em tentativas repetidas. Não altera as permissões das coleções antigas nem confia num vencedor enviado pelo app.

As novas coleções `duelReceipts` e `duelConsumedRuns` permanecem sem acesso do cliente (negação padrão). O resultado público da sala é escrito pelo serviço, nunca pelo jogador.

Para publicar por uma pessoa com acesso ao Firebase, instale dependências em `firebase/functions`, faça login no Firebase CLI do proprietário e, a partir de `firebase`, execute `firebase deploy --only functions:cyber-duels --project cyber-rails`. A função usa `us-central1`: confira a região da instância RTDB antes de publicar e ajuste a região se necessário. A implantação de Cloud Functions requer o plano Firebase com faturamento habilitado; veja https://firebase.google.com/docs/functions/get-started. Não ative faturamento sem aprovação do dono. As regras não são publicadas por esse comando; publique os fragmentos indicados separadamente.

A função protege pagamentos e vincula cada prêmio a duas corridas verificadas pelas regras existentes. Isso não transforma a simulação casual em anti-cheat de nível competitivo. Não houve publicação remota nem teste com duas contas reais neste ambiente.
