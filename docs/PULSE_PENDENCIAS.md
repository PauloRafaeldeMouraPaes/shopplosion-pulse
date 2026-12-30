# Pulse: estado e pendências (atualizado em 30/12/2026)

Cópia no repositório do documento do projeto claude.ai `claude/pulse-pendencias-2026-12.md`, para sessões do Claude Code que não leem os documentos do projeto. Os relatórios do ciclo semanal continuam no projeto claude.ai (`claude/pulse-ciclo-semanal-AAAA-MM-DD.md`).

## Resolvido em 29/12: workers do Supabase parados de 18/12 a 29/12

- De 18/12 (entre 18:00 e 21:00 UTC) a 29/12, todos os workers agendados (index, source, signal, backstop, intelligence, ask-ai-worker, rag-eval-worker) responderam 403 `internal_auth_failed`. Causa medida: o PostgREST recusava com PGRST303 (validação das datas do JWT) o token gerado a partir da chave secreta `default`; as chaves públicas funcionavam e os papéis do banco estavam intactos. Ação indicada: atualização de infraestrutura do projeto (Project Settings, Infrastructure, Project upgrades), conforme a base de conhecimento da Supabase para "JWT issued at future".
- Voltou a funcionar em 29/12: primeira coleta de fontes às 09:49 UTC, 13 coletas e sinais atualizados no mesmo dia, nenhuma resposta 403 nas 6 horas verificadas.
- Lacuna de coleta: não há sinais nem coletas de 18/12 18:00 a 29/12 09:49 UTC. Esse intervalo não pode ser preenchido retroativamente pelas fontes RSS.
- Observação 0001 do task-observer (aberta): o ciclo semanal não confere se os jobs agendados de produção estão tendo sucesso. Proposta para a próxima revisão: incluir essa checagem e colocar na fila de exceções qualquer job sem sucesso em 24 horas.

## Corrigido em 20 a 22/12

- PR #207: ICVA de novembro (e-commerce +11,2%, físico -1,4%, nominal); Ask AI v48 (PR #208).
- PR #209: skill task-observer fixada no repositório (`.claude/skills/task-observer`).
- PR #210: o inspector de evidência reaproveita um único painel (antes criava um novo a cada abertura).
- PR #212: fila `data/pulse-update.json` esvaziada (pedia o id removido `canal`).
- PR #213: manifesto com o redeploy dos quatro workers de sinais (source v12, signal v24, backstop v21, intelligence v14).

## Do lado do Paulo

1. Segredos das fontes online, que ele decidiu fazer no fim do ano:
   - Chave do YouTube Data API v3 (Google Cloud).
   - Conta do Bluesky e senha de app.
   - Aplicativo no DevCenter do Mercado Livre, permissão somente leitura, URI de redirect `https://ppfuygnpgywfpiqxsfys.supabase.co/functions/v1/pulse-external-source-worker/ml/callback`.
   - Cinco segredos nas Edge Functions: `YOUTUBE_API_KEY`, `BLUESKY_HANDLE`, `BLUESKY_APP_PASSWORD`, `ML_CLIENT_ID`, `ML_CLIENT_SECRET`.
   - Abrir `https://ppfuygnpgywfpiqxsfys.supabase.co/functions/v1/pulse-external-source-worker/ml/start` e autorizar.
2. Decisões em aberto:
   - Fechar o rascunho #80 mantendo a branch.
   - Exposição de dados com marca (30/12): a página pública do piloto já não mostra marca nem código de barras (preço por faixa de peso). Mas o repositório é público e o site publica o repositório inteiro, então as capturas brutas do kit (descrição com marca, EAN, loja) e o índice de preços por marca da área logada (`pilot-chocolate-prices.json`) continuam acessíveis a qualquer pessoa; o login esconde só a tela. Opções sem custo: (a) repositório privado e site hospedado na Netlify, que já está ligada ao repositório; (b) mover capturas brutas e índice por marca para armazenamento privado no Supabase, servido só com sessão (mudança de banco, exige homologação no staging). Decisão do Paulo, de preferência depois do parecer jurídico.
   - Teste q01 do ranking público: manter o item de janeiro como esperado, ou priorizar o período citado na pergunta (mudança de lógica em `ask.html` e no Ask AI, com deploy guardado).

Nenhum valor de segredo passa pelo chat.

## Do lado do Claude, depois dos segredos

- Ligar as três fontes da demonstração (YouTube, Bluesky, tendências do Mercado Livre MLB277419) e rodar a primeira coleta.
- Conferir a renovação do token do Mercado Livre e um possível "não autorizado para tendências públicas".
- Quadro "Conversa online" e busca no Mercado Livre dentro do bloco Canal online x físico, na camada da categoria.

## Decisões vigentes

- Sem inscrição na API do Google Trends (30/11); o Trends segue por exportação, só com o Chrome pessoal conectado.
- Fora do plano por custo ou termos de uso: Instagram, Facebook, TikTok, X, Reddit e Reclame Aqui.
- Sem piloto de preço como prioridade; o foco é comportamento do shopper, inclusive online.
