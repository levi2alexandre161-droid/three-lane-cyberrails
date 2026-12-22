# Plano para a área do criador

A senha informada no chat deve ser substituída antes de uso. Ela não deve ser incluída nos arquivos do site, nas regras do Firestore ou no histórico do Git.

Uma implementação protegida exige um serviço de servidor com HTTPS, armazenamento seguro da senha e uma sessão curta. O serviço deve verificar o token do Firebase Auth, incluindo UID, e-mail e e-mail verificado, antes de conferir a senha. Também deve limitar tentativas, registrar operações administrativas sem registrar a senha e autorizar cada operação novamente no servidor. O navegador recebe apenas uma sessão temporária. As regras do Firestore devem aplicar as permissões apropriadas e nunca tratar uma senha no JavaScript como segredo.

As ferramentas que alteram saldo, tokens ou ranking devem executar no servidor e verificar a identidade do criador em cada operação. O modo de jogo e a opção de não publicar o recorde precisam ser definidos antes de salvar a corrida. O cliente pode ser manipulado, portanto um recorde obtido com poderes ligados não pode ser provado como uma corrida normal somente com regras do Firestore. A política de ranking deve ser definida com essa limitação em mente.

## Configuração e custos

Cloud Functions para Firebase requer uma conta de faturamento e o plano Blaze para implantação. O Blaze possui franquias gratuitas para serviços elegíveis, mas pode gerar cobranças após o uso gratuito. Preços e franquias variam conforme o serviço e a região. É necessário consultar os preços atuais e configurar alertas de orçamento antes de habilitar o faturamento. Alertas não são um limite automático de gastos.

Outra opção é um serviço HTTPS externo com armazenamento de segredos e verificação do token do Firebase. O custo e a disponibilidade dependem do provedor e do plano escolhido. Nenhum serviço foi contratado, configurado ou publicado nesta alteração.
