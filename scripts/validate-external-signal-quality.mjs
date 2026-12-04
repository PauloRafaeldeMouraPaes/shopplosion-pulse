import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import * as quality from "../supabase/functions/pulse-external-signal-worker/quality.mjs";
const { isGenericSummary, shouldRecordSignalEvent, signalEventDirection, normalizeTopicTerms, topicMentions } = quality;
// The workers read the topic terms from industries.signal_topic_terms. These are the terms the pilot industry gets in
// migration 013; the assertions below that predate the column keep running against them.
const CHOCOLATE_TERMS = ["chocolate", "cacau", "pascoa", "bombom", "bombon", "confeit", "achocolatad"];
const deterministicCandidate = (item, terms = CHOCOLATE_TERMS) => quality.deterministicCandidate(item, terms);
const deterministicCandidates = (item, terms = CHOCOLATE_TERMS) => quality.deterministicCandidates(item, terms);
const isGoodEvidenceQuote = (quote, content, terms = CHOCOLATE_TERMS) => quality.isGoodEvidenceQuote(quote, content, terms);
const isRelevantSignal = (args) => quality.isRelevantSignal({ topicTerms: CHOCOLATE_TERMS, ...args });

const abicab = {
  id: "abicab-item",
  content: "Cabeçalho. A produção de chocolates avançou de 806 mil toneladas em 2024 para 814 mil toneladas em 2025. Já o volume de ovos de Páscoa passou de 45 milhões no ano passado para 46 milhões neste ano. Outro destaque foi a geração de empregos temporários, que cresceu no período: de 9.946 vagas na Páscoa anterior para 14.558 em 2026. A diversidade de produtos também se ampliou. Neste ano, estão sendo lançados 134 lançamentos (contra 94 em 2025).",
};
const production = deterministicCandidate(abicab);
assert.ok(production, "quantified production change should be detected");
assert.match(production.title, /806 mil toneladas em 2024 para 814 mil toneladas em 2025/);
assert.equal(production.evidence[0].quote, "A produção de chocolates avançou de 806 mil toneladas em 2024 para 814 mil toneladas em 2025.");
assert.match(production.summary, /não comprova mudança de compra/);
assert.ok(isGoodEvidenceQuote(production.evidence[0].quote, abicab.content));

const abicabSignals = deterministicCandidates(abicab);
assert.ok(abicabSignals.length >= 3, "one source page should yield multiple distinct quantified facts");
assert.ok(abicabSignals.some((s) => /ovos de Páscoa/.test(s.title)), "Easter volume change should be extracted");
assert.ok(abicabSignals.some((s) => /empregos temporários/.test(s.title)), "temporary jobs change should be extracted");
assert.ok(abicabSignals.some((s) => /134 lançamentos/.test(s.title)), "product launch change should be extracted");


const agency = {
  id: "agency-item",
  content: "Em 2024, foram produzidas 805 mil toneladas de chocolates no país. O número subiu para 814 mil toneladas no ano passado.",
};
const agencySignal = deterministicCandidate(agency);
assert.ok(agencySignal, "change with a pronoun should retain its prior context");
assert.match(agencySignal.evidence[0].quote, /805 mil toneladas de chocolates no país\. O número subiu para 814 mil toneladas/);


const launches = deterministicCandidate({ id: "launches", content: "Neste ano, estão sendo lançados 134 lançamentos (contra 94 em 2025)." });
assert.ok(launches, "launch count change should be detected");
assert.match(launches.title, /134 lançamentos/);

assert.equal(deterministicCandidate({ id: "nav", content: "Menu. Últimas notícias. Feed RSS. Início." }), null);

assert.equal(deterministicCandidate({ id: "static-export", content: "No primeiro trimestre de 2026, o total exportado de chocolates atingiu 7,7 mil toneladas, o que correspondeu a US$ 47 milhões." }), null, "a standalone total is context, not a detected change");
assert.equal(deterministicCandidate({ id: "static-import", content: "A importação somou US$ 57 milhões, correspondendo a 4,7 mil toneladas." }), null, "a standalone import total is not a change");
assert.equal(deterministicCandidate({ id: "static-market-gap", content: "Quando comparado com outros mercados, o consumo per capita é de 9 kg a 10 kg por ano." }), null, "a static cross-market benchmark is context, not an emerging change");

assert.equal(deterministicCandidate({ id: "employment-context", content: "A Páscoa funciona sempre como porta de entrada dos trabalhadores para o setor, com taxa de empregabilidade de 30%, informou o presidente da entidade." }), null, "a numeric fact plus unrelated 'de ... para' wording is not a change");
assert.equal(deterministicCandidate({ id: "program-duration", content: "O programa existe há mais de 20 anos com a finalidade de abrir mercado para pequenos fabricantes." }), null, "program duration is not a change");

const retailPrice = deterministicCandidate({ id: "procon-retail", content: "Entre os ovos de Páscoa, a variação de preço de um mesmo produto entre os estabelecimentos chegou a 31,91%." });
assert.ok(retailPrice, "retail price dispersion should be detected as a quantified change");
assert.match(retailPrice.evidence[0].quote, /variação de preço.*31,91%/);
assert.equal(deterministicCandidate({ id: "retail-incomplete", content: "A maior variação percentual de preço, contudo, foi encontrada no valor de uma barra de chocolate de 80 gramas." }), null, "product weight alone must not be mistaken for a quantified price change");
assert.equal(isGoodEvidenceQuote("O levantamento indicou que 22% dos brasileiros pretendem produzir ou vender chocolates na data. Entre jovens de 18 a 29 anos, esse percentual sobe para 29%, e nas classes DE chega a 33%.", "O levantamento indicou que 22% dos brasileiros pretendem produzir ou vender chocolates na data. Entre jovens de 18 a 29 anos, esse percentual sobe para 29%, e nas classes DE chega a 33%."), false, "cross-sectional segment shares without a temporal comparison are not emerging changes");

const shopperSurvey = deterministicCandidate({ id: "shopper-survey", content: "Pesquisa aponta que 90% dos consumidores comprarão chocolate na Páscoa. Índice é 4 pontos percentuais maior do que o declarado em 2025." });
assert.ok(shopperSurvey, "a year-over-year shopper-intent shift in percentage points should be detected");
assert.match(shopperSurvey.evidence[0].quote, /90% dos consumidores.*4 pontos percentuais maior/);


assert.equal(isGoodEvidenceQuote("Pular para o conteúdo principal Menu Últimas Notícias 2026", "Pular para o conteúdo principal Menu Últimas Notícias 2026"), false);
assert.equal(isGenericSummary("A captured external source reports a quantified change that may be relevant to the industry."), true);
assert.equal(isGenericSummary(production.summary), false);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const signalWorker = readFileSync(resolve(root, "supabase/functions/pulse-external-signal-worker/index.ts"), "utf8");
const backstopWorker = readFileSync(resolve(root, "supabase/functions/pulse-external-deterministic-backstop/index.ts"), "utf8");
assert.doesNotMatch(signalWorker, /\.upsert\(payload,\{onConflict:'industry_id,signal_key'\}\)/, "partial unique index must not be targeted by an invalid PostgREST upsert");
assert.match(signalWorker, /isGoodEvidenceQuote/);
assert.match(signalWorker, /shouldRecordSignalEvent\(/, "the main worker must use the shared event deduplication rule");
assert.match(backstopWorker, /shouldRecordSignalEvent\(/, "the deterministic backstop must use the same event deduplication rule");
assert.doesNotMatch(signalWorker, /from\(['"]intelligence_signal_events['"]\)\.insert/, "the main worker must rely on the database trigger as the sole event writer");
assert.doesNotMatch(backstopWorker, /from\(['"]intelligence_signal_events['"]\)\.insert/, "the deterministic backstop must not duplicate trigger-generated events");
import { readdirSync, statSync } from "node:fs";
for (const fn of readdirSync(resolve(root, "supabase/functions"))) {
  const entry = resolve(root, "supabase/functions", fn, "index.ts");
  let text = "";
  try { if (statSync(entry).isFile()) text = readFileSync(entry, "utf8"); } catch { continue; }
  assert.doesNotMatch(text, /from\(['"]intelligence_signal_events['"]\)\.(insert|upsert)/, `${fn} must not write intelligence_signal_events directly; the trigger is the sole event writer`);
}
const intelligenceWorker = readFileSync(resolve(root, "supabase/functions/pulse-intelligence-worker/index.ts"), "utf8");
assert.match(intelligenceWorker, /status:existing\?\.status==='resolved'\|\|existing\?\.status==='dismissed'\?existing\.status:'active'/, "the private intelligence worker must preserve resolved and dismissed signals");
// Both external writers update the same signal (same signal_key); a different fingerprint recipe makes them
// overwrite each other's fingerprint and the trigger records a "stable" event on every swap (seen 2026-11-17).
const fingerprintRecipe = (source) => (source.match(/fingerprint=await sha\(`\$\{signalKey\}\|\$\{([^}]*)\}\|\$\{JSON\.stringify\(evidence\)\}`\)/) || [])[1];
assert.equal(fingerprintRecipe(signalWorker), "norm(summary)", "signal worker fingerprint recipe changed: keep both external writers identical");
assert.match(String(fingerprintRecipe(backstopWorker)), /^norm\(/, "the backstop must normalise the summary exactly like the signal worker (accents, case, spaces), or the two writers swap fingerprints");
assert.match(intelligenceWorker, /select\('id,confidence,fingerprint,status'\)/, "the private intelligence worker must read the prior status");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.65, priorStatus: "dismissed", status: "active" }), false, "a status change that is not a resolution is not an event by itself (same rule as the trigger)");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.69996, priorStatus: "active", status: "active" }), true, "confidence is compared on the stored numeric(5,4) precision, as the trigger sees it");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.6999, priorStatus: "active", status: "active" }), false, "0.0499 on the stored precision stays below the threshold");
assert.match(signalWorker, /status:existing\?\.status==='resolved'\|\|existing\?\.status==='dismissed'\?existing\.status:'active'/, "the main worker must preserve resolved and dismissed signals");
assert.match(backstopWorker, /status:existing\?\.status==='resolved'\|\|existing\?\.status==='dismissed'\?existing\.status:'active'/, "the backstop must preserve resolved and dismissed signals");
assert.equal(signalEventDirection({ priorConfidence: 0.65, confidence: 0.65, candidateDirection: "new" }), "new", "evidence-only changes must not be mislabeled as confidence increases");
assert.equal(signalEventDirection({ priorConfidence: 0.65, confidence: 0.70, candidateDirection: "stable" }), "up", "a meaningful confidence increase should be up");
assert.equal(signalEventDirection({ priorConfidence: 0.70, confidence: 0.65, candidateDirection: "stable" }), "down", "a meaningful confidence decrease should be down");
assert.equal(signalEventDirection({ priorConfidence: 0.65, confidence: 0.66, candidateDirection: "stable" }), "stable", "small confidence movement should preserve candidate direction");

assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.65 }), false, "same fingerprint and confidence must not create another event");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.66 }), false, "small confidence movement below 0.05 must not create another event");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.70 }), true, "confidence movement at the 0.05 threshold must create an event");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "old", fingerprint: "new", confidence: 0.65 }), true, "changed evidence fingerprint must create an event");
assert.equal(shouldRecordSignalEvent({ priorConfidence: null, existingFingerprint: undefined, fingerprint: "new", confidence: 0.65 }), true, "a first observation must create an event");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "old", fingerprint: "new", confidence: 0.65, priorStatus: "resolved", status: "resolved" }), false, "resolved signals must not emit repeated events");
assert.equal(shouldRecordSignalEvent({ priorConfidence: 0.65, existingFingerprint: "same", fingerprint: "same", confidence: 0.65, priorStatus: "active", status: "resolved" }), true, "resolution transition must emit one event");
assert.doesNotMatch(signalWorker, /changeScore>=\.1\|\|direction!==['"]stable['"]/, "a high model score or non-stable direction alone must not duplicate events on every worker run");
assert.doesNotMatch(backstopWorker, /changeScore>=\.1\|\|direction!==['"]stable['"]/, "a high model score or non-stable direction alone must not duplicate events on every backstop run");

assert.match(signalWorker, /const duplicateIndex=candidates\.findIndex/, "deterministic evidence must supplement, not be suppressed by, another valid LLM quote");
assert.doesNotMatch(signalWorker, /const duplicate=candidates\.some/, "the obsolete exact-quote-only deduplication path must not return");
assert.doesNotMatch(signalWorker, /validatedItemIds/, "one valid quote must not suppress distinct deterministic evidence from the same source item");
assert.match(signalWorker, /duplicateIndex.*existing\.includes\(quoteNorm\).*quoteNorm\.includes\(existing\)/, "overlapping evidence quotes should collapse to the longest supported quote");
assert.match(backstopWorker, /isGoodEvidenceQuote/);
assert.match(backstopWorker, /deterministicCandidate/);
assert.match(backstopWorker, /normalize\("NFD"\).*replace\(\/\[\\u0300-\\u036f\]\/g/);
assert.match(backstopWorker, /norm\(String\(candidate\.key\|\|candidate\.title\)\)/, "both workers must normalize signal identity consistently");
assert.match(signalWorker, /identity=String\(s\.key\|\|s\.title\)/, "the signal worker keys a signal on its identity, not on its display title");
// A dismissed or resolved signal keeps its state when the same evidence is seen again (AGENTS.md: preserve dismissed states).
for (const [name, source] of [["signal worker", signalWorker], ["backstop", backstopWorker]]) {
  assert.match(source, /status:existing\?\.status==='resolved'\|\|existing\?\.status==='dismissed'\?existing\.status:'active'/, `${name} must not reactivate a dismissed signal`);
}
const primaryQuality = readFileSync(resolve(root, "supabase/functions/pulse-external-signal-worker/quality.mjs"), "utf8");
const backstopQuality = readFileSync(resolve(root, "supabase/functions/pulse-external-deterministic-backstop/quality.mjs"), "utf8");
assert.equal(backstopQuality, primaryQuality, "signal worker and deterministic backstop must share identical evidence quality rules");
const sourceWorker = readFileSync(resolve(root, "supabase/functions/pulse-external-source-worker/index.ts"), "utf8");
assert.match(sourceWorker, /const decodeEntities=/, "HTML capture must decode numeric and named entities");
assert.match(sourceWorker, /const htmlPublishedAt=/, "HTML capture must preserve publication dates when available");
assert.match(sourceWorker, /article:published_time/, "HTML capture must parse standard publication metadata");
assert.match(sourceWorker, /import \{ htmlArticleContent \} from "\.\/extract\.mjs"/, "HTML capture should prioritize article/main content over navigation (scripts/test-html-article-content.mjs)");
assert.match(sourceWorker, /published_at=htmlPublishedAt\(body\)/, "HTML source records must carry parsed publication timestamps");
assert.match(sourceWorker, /replace\(\/&#\(\\d\+\);\/g[\s\S]*replace\(\/&#\(\\d\+\);\/g/, "HTML capture must decode numeric entities even when double-encoded");
assert.match(sourceWorker, /publicada|publicado/, "HTML capture should recover a date from localized publication text when metadata is absent");
const localizedDateIndex = sourceWorker.indexOf("const localized=bodyText.match(");
const metadataDateIndex = sourceWorker.indexOf("const meta=metaValue(html,");
assert.ok(localizedDateIndex >= 0 && metadataDateIndex > localizedDateIndex, "visible publication dates should win over conflicting metadata timestamps");
assert.match(sourceWorker, /const namedDate=bodyText\.match/ , "HTML capture should parse dates written with Portuguese month names");
assert.match(sourceWorker, /\(\?:de\\s\+\)\?\(janeiro/, "Portuguese dates with the preposition de should be parsed");
assert.match(sourceWorker, /janeiro.*fevereiro.*março.*julho/, "Portuguese month-name date parsing must cover the calendar");
assert.match(sourceWorker, /descoberta.*items=items\.filter/, "discovery feeds must filter out articles unrelated to the pilot category");
assert.match(sourceWorker, /descoberta[\s\S]{0,60}topicTermsFor\(s\.industry_id\)[\s\S]{0,60}onTopic\(/, "discovery feeds should retain only articles on the topic of the industry");

console.log("External signal evidence quality: PASS");

// Relevance gate (2026-11-17): off-topic or zero-confidence candidates never become signals. Cases taken from
// production: a prison food-diversion news item (confidence 0) and two on-topic quotes whose topic word sits in
// the source article, not in the quote itself.
assert.equal(isRelevantSignal({ confidence: 0, text: "Desvio de alimentos em unidade prisional. Diretora presa por desvio de 70kg de alimentos.", sourceTitle: "Polícia Penal prende diretora", sourceContent: "agentes da Secretaria de Estado de Polícia Penal" }), false, "zero confidence and off-topic must be dropped");
assert.equal(isRelevantSignal({ confidence: 0.65, text: "Aporte de 100 milhões de euros em bioeconomia", sourceTitle: "Bioeconomia recebe aporte", sourceContent: "fundo europeu para bioeconomia" }), false, "off-topic must be dropped even with confidence");
assert.equal(isRelevantSignal({ confidence: 0.2, text: "O consumo de chocolate caiu 19%", sourceTitle: "Chocolate", sourceContent: "chocolate" }), false, "confidence below 0.3 must be dropped");
assert.equal(isRelevantSignal({ confidence: 0.65, text: "Neste ano, estão sendo lançados 134 lançamentos (contra 94 em 2025).", sourceTitle: "Indústria projeta Páscoa", sourceContent: "A produção de chocolates avançou. Ovos de Páscoa." }), true, "topic in the source article keeps a quote that does not repeat it");
assert.equal(isRelevantSignal({ confidence: 0.65, text: "A produção de chocolates avançou de 806 mil toneladas em 2024 para 814 mil toneladas em 2025.", sourceTitle: "", sourceContent: "" }), true, "topic in the signal text is enough");
assert.match(signalWorker, /isRelevantSignal\(/, "the signal worker must apply the relevance gate before writing");
assert.match(backstopWorker, /isRelevantSignal\(/, "the backstop must apply the relevance gate before writing");
console.log("Signal relevance gate: PASS");

// ---- Topic per industry: nothing in the workers names a category ----
assert.deepEqual(normalizeTopicTerms(["Páscoa", " CACAU ", "ab", "cacau", null]), ["pascoa", "cacau"], "terms are compared without accents or case; too short or empty terms are ignored");
assert.equal(topicMentions("A Páscoa e a PASCOA: confeitaria e achocolatados.", CHOCOLATE_TERMS), 4, "a term matches anywhere in a word");
// The same article, read for two industries.
const coffeeTerms = ["cafe", "capsula"];
const coffeeItem = { id: "coffee", content: "O consumo de café em cápsula cresceu 12% em 2025, contra 8% em 2024." };
assert.ok(quality.deterministicCandidate(coffeeItem, coffeeTerms), "a quantified change on the topic of the industry is a candidate");
assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: "O consumo de café em cápsula cresceu 12% em 2025.", sourceTitle: "", sourceContent: "", topicTerms: coffeeTerms }), true, "on topic for the coffee industry");
assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: "O consumo de café em cápsula cresceu 12% em 2025.", sourceTitle: "", sourceContent: "", topicTerms: CHOCOLATE_TERMS }), false, "the same signal is off topic for the chocolate industry");
assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: "A produção de chocolates avançou de 806 mil toneladas para 814 mil toneladas.", sourceTitle: "", sourceContent: "", topicTerms: coffeeTerms }), false, "a chocolate signal is off topic for the coffee industry");
assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: "Lançamentos passaram de 94 para 134.", quote: "Lançamentos passaram de 94 para 134.", sourceTitle: "Setor projeta crescimento", sourceContent: "A cápsula de café ganhou espaço. Lançamentos passaram de 94 para 134. O setor segue otimista.", topicTerms: coffeeTerms }), true, "the topic in the sentence next to the quote is enough");
assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: "Lançamentos passaram de 94 para 134.", quote: "Lançamentos passaram de 94 para 134.", sourceTitle: "Setor projeta crescimento", sourceContent: "O café torrado avançou. A cápsula de café ganhou espaço. O varejo abriu lojas. Lançamentos passaram de 94 para 134.", topicTerms: coffeeTerms }), false, "the topic far from the quote, in another part of the article, is not enough");
// 2026-11-24, soft drink demo: a trends article mentions the category twice, but the quote is about frozen fries.
{
  const article = "Refrigerantes sem açúcar são os destaques da categoria não-alcoólica, com 32,9% das vendas. O refrigerante regular perde espaço. Na Copa, a cerveja cresce 8% em volume. O consumo no lar segue em alta. De 2020 até 2024, 33 milhões de unidades foram vendidas no Brasil, sendo o pico em 2024. Não à toa, um dos destaques são as batatas congeladas para Air Fryer, que cresce 19 vezes mais do que os demais produtos.";
  const fries = "De 2020 até 2024, 33 milhões de unidades foram vendidas no Brasil, sendo o pico em 2024. Não à toa, um dos destaques são as batatas congeladas para Air Fryer, que cresce 19 vezes mais do que os demais produtos.";
  const softTerms = ["refrigerante", "guarana", "soft drink"];
  assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: fries, quote: fries, sourceTitle: "Tendências da Copa em 2026", sourceContent: article, topicTerms: softTerms }), false, "a quote about another product in a multi-topic article is off topic");
  const zero = "Refrigerantes sem açúcar são os destaques da categoria não-alcoólica, com 32,9% das vendas.";
  assert.equal(quality.isRelevantSignal({ confidence: 0.65, text: zero, quote: zero, sourceTitle: "Tendências da Copa em 2026", sourceContent: article, topicTerms: softTerms }), true, "the on-topic quote of the same article is kept");
}
// Titles: a heading repeated by the page layout and the source title glued before the data are not part of the title.
{
  const head = "Bebida não alcoólica cresce 32% fora de casa, com energético e proteico em alta";
  const content = `${head} ${head} ${head} Divulgada nesta segunda pela Worldpanel, a edição 2026 registra alta de 32% em CRP no conjunto de bebidas não alcoólicas, contra 21% do mercado geral. O refrigerante segue líder.`;
  const c = quality.deterministicCandidates({ id: "promo", title: head + " - Promoview - Insights", content }, ["nao alcoolic", "refrigerante"]);
  assert.ok(c.length, "the quantified change is still extracted");
  assert.ok(!c[0].title.includes(head), `the repeated heading is not in the title: ${c[0].title}`);
  assert.ok(c[0].title.startsWith("Divulgada nesta segunda"), c[0].title);
  assert.ok(content.includes(c[0].evidence[0].quote), "the quote stays verbatim in the source");
  const long = "O consumo de refrigerante sem açúcar cresceu 13 vezes mais do que o das versões regulares entre 2024 e 2026, contribuindo com 83% para o crescimento dos não alcoólicos no período analisado pela consultoria.";
  const t = quality.deterministicCandidates({ id: "long", title: "x", content: long }, ["refrigerante"])[0].title;
  // 2026-12-03: player text before the story is not part of the quote or the title.
  {
    const story = "Consumo de bebidas não alcoólicas fora de casa cresceu 32% em CRP no último ano, superando o mercado geral.";
    const page = `1.0x Veja o resumo da notícia ${story} O refrigerante segue líder.`;
    const c = quality.deterministicCandidates({ id: "player", title: "x", content: page }, ["nao alcoolic", "refrigerante"])[0];
    assert.equal(c.title, story, c.title);
    assert.ok(page.includes(c.evidence[0].quote));
  }
  // Identity stays the pre-2026-11-25 title, so signals already stored (and dismissed) keep their key.
  const two = "Em 2024, foram produzidas 805 mil toneladas de chocolates no país. O número subiu para 814 mil toneladas no ano passado.";
  const kept = quality.deterministicCandidates({ id: "two", title: "x", content: two }, ["chocolate"])[0];
  assert.equal(kept.key, two, "a quote up to 180 characters keeps the whole quote as identity");
  assert.equal(kept.title, "Em 2024, foram produzidas 805 mil toneladas de chocolates no país.");
  assert.equal(quality.deterministicCandidates({ id: "long", title: "x", content: long }, ["refrigerante"])[0].key, long.slice(0, 177) + "...");
  const cut = t.replace(/\.\.\.$/, "");
  assert.ok(t.length <= 180 && t.endsWith("...") && long.startsWith(cut) && long[cut.length] === " ", `a long title is cut at a word boundary: ${t}`);
}
// An industry that declared no topic receives nothing.
for (const none of [undefined, null, [], ["", "a"]]) {
  assert.equal(quality.isRelevantSignal({ confidence: 0.9, text: "A produção de chocolates avançou de 806 para 814 mil toneladas.", sourceTitle: "Chocolate", sourceContent: "chocolate chocolate", topicTerms: none }), false, "no topic terms: the gate is closed");
}
// A topic word alone, with a number, is still a usable quote; without topic terms it needs a market word or unit.
assert.equal(quality.isGoodEvidenceQuote("O bombom recheado passou a representar 31% das unidades da linha.", "O bombom recheado passou a representar 31% das unidades da linha.", CHOCOLATE_TERMS), true);
assert.equal(quality.isGoodEvidenceQuote("O bombom recheado passou a representar 31% das unidades da linha.", "O bombom recheado passou a representar 31% das unidades da linha.", []), false);

for (const [name, source] of [["quality.mjs", primaryQuality], ["signal worker", signalWorker], ["backstop", backstopWorker], ["source worker", readFileSync(resolve(root, "supabase/functions/pulse-external-source-worker/index.ts"), "utf8")]]) {
  assert.doesNotMatch(source, /chocolate|cacau|p\[a[áa]\]scoa|bombo|achocolat/i, `${name} must not name a category: the topic comes from industries.signal_topic_terms`);
  if (name !== "quality.mjs") assert.match(source, /signal_topic_terms/, `${name} must read the topic terms of the industry`);
}
const migration013 = readFileSync(resolve(root, "supabase/migrations/013_industry_signal_topic_terms.sql"), "utf8");
assert.ok(migration013.includes("ARRAY[" + CHOCOLATE_TERMS.map((t) => `'${t}'`).join(",") + "]"), "the pilot industry gets exactly the terms these tests use");
assert.deepEqual(normalizeTopicTerms(CHOCOLATE_TERMS), CHOCOLATE_TERMS, "stored terms are already lower case without accents");
console.log("Topic per industry: PASS");
