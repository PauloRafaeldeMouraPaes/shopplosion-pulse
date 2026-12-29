# Pulse: plano de produto e de negócio (29/12/2026)

Base: avaliação dos três agentes de `.claude/agents/` (comprador, negócio, QA de front-end) sobre o site publicado em 29/12/2026. Revisar este plano a cada rodada de avaliação.

## Onde estamos

- Comprador-alvo (gerente de shopper insights): hoje não pagaria; como complemento, no máximo R$ 1.500 a R$ 3.000 por mês. Gosta do quadro de perguntas de shopper, da procedência explícita e do bloco online x físico. Desiste por: dado de categoria velho (Páscoa 2024), Investigação que empilha fichas em vez de responder, jargão interno e placeholders na tela, e nenhum caminho comercial.
- QA de front-end: 6 de 10 para mostrar a cliente. Bloqueantes: "[A DEFINIR]" na ficha de evidência e rolagem lateral no celular no Universo.
- Negócio: o Pulse é uma camada de curadoria e leitura de evidência pública por pergunta de shopper, com procedência. Valor está em economizar desk research e reduzir risco de afirmar sem base, em categorias e regiões sem painel contratado. Maior risco: conflito com o empregador do dono.

## Produto final (o que um comprador precisa ver numa demonstração de 5 minutos)

1. Hoje: cada pergunta de shopper com o achado, a força e a idade da evidência, sem jargão.
2. Investigação: uma pergunta em português vira uma resposta de 3 linhas com citações, e diz na primeira linha quando não há evidência.
3. Séries com gráfico (preço, varejo, online x físico), com unidade e fonte.
4. Leitura de categoria exportável (PDF) no padrão de um business review.
5. Área logada com preço por marca, mostrada com exemplo anonimizado para quem não entrou, e botão "Pedir demonstração".
6. Uma segunda categoria completa, provando "qualquer categoria".

## Roteiro, em ordem de impacto

Leva 1, acabamento que derruba demonstração (dias):
- Ficha de evidência sem "[A DEFINIR]".
- Universo sem rolagem lateral no celular; teste de overflow cobrindo a rota.
- Modo público honesto: sem "Sessão não encontrada", "Workspace ativo" ou "Sair" para quem não entrou.
- Idade da evidência visível no Hoje, com alerta acima de 12 meses.
- Links e textos dentro do padrão (plural correto, nada em inglês).

Leva 2, conteúdo que o comprador procura (semanas):
- Investigação pública com síntese automática e honestidade sobre lacunas.
- Gráficos nas séries.
- Página do piloto sem bastidor de engenharia; tela de login sem jargão.
- Revisão das classificações do mapa de shopper contra o campo de limitação de cada evidência, com teste.
- Busca de evidência de chocolate de 2026.

Leva 3, venda (até março):
- Exemplo anonimizado da área logada e botão "Pedir demonstração".
- Nota de procedência e LGPD de 1 página; matriz de termos das 22 fontes.
- Leitura de categoria exportável.
- Segunda categoria no `pilots.json`.

## Plano de negócio enxuto

- Cliente: indústria média ou grande de alimentos, bebidas ou HPC, time de insights de 1 a 5 pessoas, sem painel para todas as categorias. Decisor: head de Consumer e Shopper Insights.
- Oferta de entrada: leitura de categoria em 4 a 6 semanas, R$ 8 mil a R$ 15 mil (inferência do agente de negócio). Recorrência: R$ 2,5 mil a R$ 6 mil por mês por categoria.
- Veículo: a consultoria própria do dono.
- Antes de vender: parecer jurídico sobre o contrato de trabalho do dono e exclusão por escrito das contas do empregador.
- Marcos: até 31/01 leva 1 e alerta de jobs; até 28/02 leva 2, segunda categoria e 8 conversas de descoberta; até 29/03 dois pilotos, ao menos um pago.

## Regra de trabalho

Toda melhoria: teste no navegador, capturas de antes e depois (desktop e celular) mostradas ao dono, e o conteúdo que mudou. Ver `AGENTS.md`, "Product first".
