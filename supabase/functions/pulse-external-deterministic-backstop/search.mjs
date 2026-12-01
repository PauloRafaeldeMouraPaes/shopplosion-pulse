/* Reading of the weekly search trends of a marketplace category (item written by the source worker, see
   pulse-external-source-worker/mercadolivre.mjs). One signal per source, updated every week. Search terms show what
   shoppers look for when buying online; they carry no volume and say nothing about who buys. */
const GROWTH = "Buscas que mais cresceram nas últimas duas semanas: ";
const WANTED = "Buscas mais desejadas da última semana: ";

function listAfter(content, label) {
  const text = String(content || "");
  const i = text.indexOf(label);
  if (i < 0) return { words: [], sentence: "" };
  const end = text.indexOf(".", i + label.length);
  const sentence = text.slice(i, end < 0 ? text.length : end + 1);
  const words = sentence.slice(label.length).replace(/\.$/, "").split(";").map((w) => w.trim()).filter(Boolean);
  return { words, sentence };
}

const joinPt = (w) => (w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} e ${w[w.length - 1]}`);

export function searchTrendSignal(item, sourceId) {
  if (!item?.content) return null;
  const growth = listAfter(item.content, GROWTH);
  const wanted = listAfter(item.content, WANTED);
  if (!growth.words.length && !wanted.words.length) return null;
  const lead = growth.words.length ? growth : wanted;
  const kind = growth.words.length ? "em alta" : "mais desejadas";
  return {
    key: `busca-marketplace|${sourceId}`,
    signal_type: "change",
    title: `Busca no Mercado Livre: ${kind} ${joinPt(lead.words.slice(0, 3))}`.slice(0, 180),
    summary: [
      growth.words.length ? `Buscas que mais cresceram nas últimas duas semanas na categoria acompanhada: ${growth.words.slice(0, 10).join(", ")}.` : "",
      wanted.words.length ? `Mais desejadas da última semana: ${wanted.words.slice(0, 5).join(", ")}.` : "",
      "É busca no marketplace: mostra o que se procura para comprar online, sem volume e sem dizer quem compra.",
    ].filter(Boolean).join(" "),
    confidence: 0.5,
    quote: lead.sentence,
  };
}
