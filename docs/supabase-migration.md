# Cyber Rails — migration requirements

Target: Cyber Rails1 (almobnenbknzdioyhkpm).
Source Firebase project: cyber-rails.
Keep Firebase Authentication and Realtime Database. Do not deploy this branch before verification.

## Import staging
Private PostgreSQL schema cyberrails_import, table documents:
source_path (primary key), collection_path, document_id, payload (jsonb), source_update_time (text), imported_at.
Store original Firestore REST typed fields in payload, including integerValue strings, timestamps, references, bytes and nested values. Do not round numeric values or convert timestamps to JavaScript Date during extraction. Recursively enumerate actual collections and subcollections, including descendants of missing parent documents. Never infer completeness solely from security rules.

## Acceptance
- Preserve every Firebase UID and public friend code.
- Compare original and destination document counts, paths and canonical typed values.
- Preserve exact best_time_ms and all other record values; no rounding or resets.
- Preserve balances, inventory, badges, roles, suspensions, referrals, redemption receipts and social links.
- Do not overwrite a newer record with an older snapshot.
- Reconcile changes made during initial import before switching production.
- Keep source intact and retain a rollback path.
- No service account or database secrets in source control, browser code, logs or artifacts.
- No public access to staging; final tables need explicit authorization and tested transactional writes.
- Firebase token integration requires verified issuer and subject. Resolve authenticated role claims for existing and future users without assuming deployed Firebase Cloud Functions.
- Do not merge until build, security and migration reconciliation tests pass.

## Verificação de 26/12/2026

Branch `migration/supabase-hybrid`, com a remoção da tela de manutenção da main em `7a4d142`. A versão publicada informada é a v3. O código da v3 fornecido pelo proprietário foi comparado com a candidata. A confirmação independente por hash da implantação continua pendente.

| Auditoria | Resultado |
| --- | --- |
| [Comparação por caminho e conteúdo](https://github.com/levi2alexandre161-droid/three-lane-cyberrails/actions/runs/51892951224) | Firestore às 03:55:19 UTC e base de importação com 3.814 documentos. Todos presentes no destino com os mesmos campos originais. O destino tinha mais 20 partidas e uma linha de ranking. |
| [Tabelas e saldos](https://github.com/levi2alexandre161-droid/three-lane-cyberrails/actions/runs/51893515009) | 29 tabelas com RLS, sem concessões de INSERT, UPDATE ou DELETE para anon/authenticated. 147 perfis, 3.228 partidas, 88 linhas no ranking, 8 códigos, 75 recibos. |
| [Testes e contrato](https://github.com/levi2alexandre161-droid/three-lane-cyberrails/actions/runs/51893220224) | Compilação, TypeScript, testes, emuladores e banco descartável aprovados nessa execução. A função ativa respondeu 401 às consultas públicas de mapas, anúncios e eventos. |

A comparação usa duas leituras independentes, cada uma consistente internamente. Refazer perto da troca de versão. Não houve escrita nos bancos de produção. O script de importação inicial desta branch recusa uma base já preenchida.

### Pendências de dados

- As colunas SQL podem mudar sem atualizar `original_fields`. A igualdade dos documentos não basta. Das 20 partidas adicionais, 14 terminaram. As recompensas registradas explicam as variações de moedas, tokens e contagem de partidas dos perfis originais. O inventário conferido não perdeu itens da importação.
- Quatro recordes divergem do maior valor entre a base e as novas partidas concluídas elegíveis. Três estão abaixo do original. Os valores normalizados de perfil e ranking coincidem. No fonte da v3, `run.finish` atualiza perfil e ranking quando a nova marca é menor. Esse comportamento explica como uma partida válida pode reduzir uma marca, mas a causa individual de cada divergência ainda precisa de conferência. Não recalcular cegamente máximos históricos após uma moderação.
- Há 36 resgates cujos códigos já faltavam na origem e três códigos ativos com contadores abaixo do número de recibos. As contagens de usos coincidem com a origem. Preservar recibos, verificar eventuais reedições e manter bloqueado o reaproveitamento de identificadores com histórico. A API candidata considera também os recibos para aplicar o limite de um código.
- Manter `offline_stats` local e a linha histórica de `offline_ranking` preservada. O jogo não envia recordes locais ao Top Global.

### Superfície de migração

A API fica em `supabase/functions/cyberrails-api`. O navegador usa a URL explícita do Cyber Rails1 e o ID token do Firebase. O servidor valida assinatura, emissor, público, validade e UID. O acesso público fica limitado a mapas publicados, anúncios ativos, evento/aviso, ranking e insígnias públicas. O transporte consulta atualizações sociais e de avisos periodicamente quando a página está visível e online. As salas e os movimentos do X1 continuam no RTDB.

Para reversão explícita permanecem imports de Firestore em `src/lib/{firebase,api,data,insignias,promoters}.ts`, `src/game/Game.tsx`, `src/game/online/friends.ts`, `src/routes/_authenticated/admin.tsx` e `firebase/functions/index.js`. O modo híbrido bloqueia `db()` no cliente. Os outros usos estão nos testes, emuladores e ferramentas de origem. Ver [critérios de publicação](hybrid-release-gates.md).

### Compatibilidade com a função v3

A candidata mantém os campos `authenticated` e `suspended` da consulta de sessão, os envelopes legados de perfil e ranking e os aliases `codeId` e `id` no resgate. O cliente da branch continua recebendo o perfil direto, o Top 100 compartilhado por cinco minutos e a posição pessoal. No resgate, `coins` e `tokens` indicam o valor do prêmio conforme o jogo original. Os novos `balance` e `token_balance` indicam o saldo após a operação.

Uma partida aberta pela v3 pode ser concluída uma única vez e registrar os campos que faltavam. Uma partida já concluída sem recibo da nova API é rejeitada em um reenvio para evitar pagamento duplicado. Os dados históricos permanecem disponíveis para conciliação.

### Conciliação dos quatro recordes

A [consulta ao destino](https://github.com/levi2alexandre161-droid/three-lane-cyberrails/actions/runs/51895436911) confirmou a assinatura da v3 nos quatro casos. Três propostas recuperam marcas presentes no perfil e ranking importados, comprovadas por partidas concluídas no histórico. A quarta eleva uma marca inicial de zero ao maior tempo elegível das partidas novas. As quatro propostas são aumentos e nenhuma conta está suspensa.

A consulta em `scripts/record-reconciliation.sql` calcula os candidatos. `scripts/apply-record-reconciliation.sql` aplica o plano no banco isolado se a contagem previamente revisada e os casos ainda corresponderem às evidências. O teste de integração confirma que os valores coincidem em perfil, ranking e `original_fields`, que moedas, tokens, inventário e partidas permanecem iguais e que uma segunda execução gera zero alterações. Uma suspensão posterior impede a operação inteira.

A consulta em produção foi somente leitura. A v3 ainda pode baixar as marcas de novo. Durante a troca, após bloquear essa rota de escrita e preservar um backup, executar a conciliação dentro de uma única transação. Bloquear gravações concorrentes nas tabelas consultadas e atualizadas e recalcular o plano dentro da transação. Confirmar a contagem revisada de perfis e linhas de ranking atualizados e zero divergências restantes na consulta. Se qualquer contagem divergir, fazer rollback e revisar o estado atual. Invalidar apenas o cache `hybrid_global`. Preservar recibos, inventário, histórico de partidas e a cópia imutável de origem.

A [consulta da janela](https://github.com/levi2alexandre161-droid/three-lane-cyberrails/actions/runs/51954759219) confirmou oito casos com a assinatura da v3, sendo seis recuperações históricas e dois primeiros recordes. O plano anterior de quatro casos foi invalidado. O SQL recebe a contagem total e a contagem com prova histórica revisadas para a transação.

A [comparação do Firestore durante a janela](https://github.com/levi2alexandre161-droid/three-lane-cyberrails/actions/runs/51954756293) encontrou os mesmos 3.814 documentos da importação. Somente o Supabase tinha dados extras, incluindo 46 partidas, duas linhas de ranking e um recibo. Surgiu uma partida sem perfil correspondente. Preservar o ID e o histórico dessa partida e conferir o estado antes de qualquer recuperação. O relatório segue bloqueando a troca enquanto houver divergências sem tratamento.
