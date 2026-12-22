# Área do criador

A aba é exibida somente quando o UID e e-mail da conta autenticada correspondem aos do criador. As opções ficam neste aparelho e valem para a próxima corrida solo. Sem serviço de servidor, as opções que afetam a simulação são controladas pelo jogo e podem ser manipuladas no cliente. A opção de não publicar o recorde preserva o recorde anterior, sem excluir registros existentes.

Os comandos de saldo usam o Firebase Auth e as permissões administrativas existentes do Firestore. A aplicação confere UID, e-mail e confirmação de e-mail. As regras atualizadas permitem alterações administrativas no perfil do criador somente à conta com UID e e-mail verificado correspondentes. Administradores continuam podendo gerenciar os demais perfis. Não existe uma segunda autenticação por senha.

Não armazene senhas no código do jogo. Para uma verificação adicional independente da conta, é necessário um serviço de servidor que proteja os segredos e valide as operações. O Cloud Functions para Firebase exige o plano Blaze para implantação e pode gerar custos.
