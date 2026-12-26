# Critérios de publicação do Cyber Rails

**Publicação pendente.** Executar as verificações na branch `migration/supabase-hybrid`. Não substituir a função ativa nem reenviar a importação inicial. Não reativar a tela de manutenção.

## Verificar o destino e comparar a função

1. Guardar uma cópia privada do código publicado de `cyberrails-api` e seus módulos no projeto `almobnenbknzdioyhkpm`. Comparar com o commit `72f7e6f` e com a candidata. Integrar as diferenças do trabalho feito diretamente no Supabase e revisar cada mudança de contrato, autorização e pagamento. Não enviar chaves em mensagens ou arquivos do repositório.
2. A ação `supabase-target-check.yml` inspeciona PostgreSQL em uma transação somente leitura. Para a comparação automática de versão e hashes, a ação usa o segredo do Actions `SUPABASE_ACCESS_TOKEN` com acesso de leitura às funções. Se indisponível, revisar a exportação privada. Um hash diferente exige revisão do código. A ação não publica funções.
3. Conferir RLS, grants, restrições e contagens em `cyberrails_game`. Manter `cyberrails_import` privado. Revisar [as divergências identificadas](supabase-migration.md). Os relatórios são agregados e não contêm dados de jogadores.

## Validar uma versão candidata

- Rodar `npx tsc --noEmit`, `npm run build`, `npm run test`, `node --test scripts/reconcile.test.mjs` e o fluxo `verificacao.yml`. Ele inclui emuladores Firestore/RTDB, Deno com PostgreSQL descartável e uma verificação HTTP somente de leitura da função ativa. Os testes com banco descartável injetam identidades de teste. Exigir também testes com tokens Firebase válidos em ambiente isolado.
- Validar com duas contas a entrada, troca de conta, suspensão, solicitação de amizade, convite e conclusão de X1, reenvio após falha, recordes, recompensas, loja, equipamentos, códigos, promotores, criador e admin. Confirmar que o jogo offline conserva apenas estatísticas locais. Verificar acesso sem login a mapas publicados, avisos e eventos. Confirmar que uma conta comum não lê dados privados de terceiros nem concede prêmios.
- A função usa `SUPABASE_DB_URL` somente no servidor. A opção `verify_jwt=false` do gateway exige manter a validação do Firebase em `_shared/firebase-auth.ts`. Não publicar a API com o verificador de testes.
- No cliente as três flags `VITE_ENABLE_HYBRID_ACCOUNT`, `VITE_ENABLE_HYBRID_RUNS` e `VITE_ENABLE_HYBRID_INVENTORY` já estão em `true` nos arquivos de desenvolvimento e produção. Conferir substituições do provedor de build. Configurações mistas são recusadas. `VITE_ENABLE_CLOUD_FUNCTIONS` controla a visibilidade de recursos preexistentes de criador.
- Confirmar se o gatilho Firebase `settleCyberDuel` está implantado e o custo do serviço antes de alterar a infraestrutura. Quando usado, preparar `CYBERRAILS_BACKEND=supabase` na configuração das Functions ao publicar e executar e vincular o segredo `CYBERRAILS_DUEL_DATABASE_URL` somente ao gatilho. Usar o pooler do projeto com TLS e função SQL de privilégio mínimo, sem parâmetros de URL. Verificar acesso às partidas, perfis e suspensões. Validar no RTDB que os dois participantes recebem o resultado e uma repetição não paga novamente. A configuração antiga continua usando Firestore.

## Conciliação e troca

1. Preservar cópias privadas recuperáveis dos bancos e das funções. Executar `firestore-staging-verify.yml` para comparar Firestore, a importação imutável e os campos de origem das tabelas. Repetir a conferência das colunas com `scripts/check-balances.sql`. O estado `REVIEW_REQUIRED` indica diferenças a revisar, inclusive progresso exclusivo do Supabase.
2. Para cada diferença nova, comparar a identidade (UID, ID de partida, código e UID do resgate), o conteúdo original e os dois estados atuais. Conservar dados exclusivos do destino. Não somar snapshots de saldo. Aplicar apenas eventos faltantes com proveniência confirmada, uma única vez, em transação com bloqueio e verificação dos valores anteriores. Interromper se houver concorrência ou conflito sem explicação. Nunca inferir exclusão pela ausência em uma fonte.
3. Após validar em ambiente isolado, coordenar a transição de escritores incluindo versões antigas do PWA, corridas em andamento e gatilhos. Antes da troca definitiva, impedir novas gravações pelo caminho legado e repetir a conferência final. Exigir explicação documentada para cada diferença. Não liberar o cliente antes da API compatível. Monitorar erros de autenticação, permissão e liquidação.
4. Para reverter depois de novas gravações, conservar o histórico e reconciliar o delta no sentido inverso antes de apontar o cliente para o backend anterior. As três flags precisam mudar juntas, com o gatilho correspondente. Não usar fallback automático em falhas de rede.
