// Mercado Livre search trends: official API with OAuth, token refresh with single-use refresh tokens, one item per
// week and a reading that states what search data is and is not.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ML_TRENDS_PREFIX, isMercadoLivreTrends, callbackUrl, authorizeUrl, exchangeCode, accessToken, weekStart, trendGroups, trendsItems,
} from "../supabase/functions/pulse-external-source-worker/mercadolivre.mjs";
import { searchTrendSignal } from "../supabase/functions/pulse-external-deterministic-backstop/search.mjs";

const now = Date.parse("2026-12-02T15:00:00Z"); // a Wednesday
const res = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

// Which sources are trends sources: json with the official endpoint, Brazil, optional category.
assert.equal(isMercadoLivreTrends("json", `${ML_TRENDS_PREFIX}MLB/MLB277419`), true);
assert.equal(isMercadoLivreTrends("json", `${ML_TRENDS_PREFIX}MLB`), true);
assert.equal(isMercadoLivreTrends("html", `${ML_TRENDS_PREFIX}MLB/MLB277419`), false);
assert.equal(isMercadoLivreTrends("json", `${ML_TRENDS_PREFIX}MLA/MLA1`), false, "only the Brazilian site");
assert.equal(isMercadoLivreTrends("json", "https://example.com/trends/MLB"), false);

// Connection links.
assert.equal(callbackUrl("https://x.supabase.co/"), "https://x.supabase.co/functions/v1/pulse-external-source-worker/ml/callback");
const auth = new URL(authorizeUrl({ clientId: "123", redirectUri: callbackUrl("https://x.supabase.co"), state: "s1" }));
assert.equal(auth.origin + auth.pathname, "https://auth.mercadolivre.com.br/authorization");
assert.equal(auth.searchParams.get("response_type"), "code");
assert.equal(auth.searchParams.get("state"), "s1");

// Code exchange.
{
  let body;
  const fetchFn = async (url, init) => { assert.equal(url, "https://api.mercadolibre.com/oauth/token"); body = new URLSearchParams(init.body); return res({ access_token: "a1", refresh_token: "r1", expires_in: 21600 }); };
  const row = await exchangeCode({ code: "c", clientId: "id", clientSecret: "sec", redirectUri: "https://cb", fetchFn, now });
  assert.equal(body.get("grant_type"), "authorization_code");
  assert.equal(body.get("redirect_uri"), "https://cb");
  assert.deepEqual(row, { access_token: "a1", refresh_token: "r1", expires_at: new Date(now + 21600000).toISOString() });
  await assert.rejects(exchangeCode({ code: "c", clientId: "id", clientSecret: "sec", redirectUri: "x", fetchFn: async () => res({ error: "invalid_grant" }, 400), now }), /mercadolivre_token_400_invalid_grant/);
}

// Access token: reused while valid, refreshed 30 minutes before expiry, the new refresh token replaces the old one.
{
  let saved = null, calls = 0;
  const store = (row) => ({ get: async () => row, save: async (r) => { saved = r; } });
  assert.equal(await accessToken({ store: store({ access_token: "a", refresh_token: "r", expires_at: new Date(now + 3600000).toISOString() }), clientId: "i", clientSecret: "s", fetchFn: async () => { calls++; }, now }), "a");
  assert.equal(calls, 0);
  const fetchFn = async (_u, init) => { calls++; assert.equal(new URLSearchParams(init.body).get("refresh_token"), "r-old"); return res({ access_token: "a-new", refresh_token: "r-new", expires_in: 21600 }); };
  assert.equal(await accessToken({ store: store({ access_token: "a", refresh_token: "r-old", expires_at: new Date(now + 600000).toISOString() }), clientId: "i", clientSecret: "s", fetchFn, now }), "a-new");
  assert.equal(saved.refresh_token, "r-new");
  await assert.rejects(accessToken({ store: store(null), clientId: "i", clientSecret: "s", now }), /mercadolivre_not_connected/);
  await assert.rejects(accessToken({ store: store({ access_token: "a", refresh_token: "r", expires_at: new Date(now).toISOString() }), clientId: "", clientSecret: "", now }), /secret_missing:ML_CLIENT_ID/);
}

// Trends: 50 keywords in three groups; one item per source and week.
assert.equal(weekStart(now), "2026-11-30");
const kw = Array.from({ length: 50 }, (_, i) => ({ keyword: `termo ${i + 1}`, url: `https://lista.mercadolivre.com.br/termo-${i + 1}` }));
assert.deepEqual(trendGroups(kw).growth.length, 10);
assert.deepEqual(trendGroups(kw).wanted[0], "termo 11");
assert.deepEqual(trendGroups(kw).popular[19], "termo 50");
{
  const url = `${ML_TRENDS_PREFIX}MLB/MLB277419`;
  const fetchFn = async (u, init) => { assert.equal(u, url); assert.equal(init.headers.authorization, "Bearer tok"); return res(kw); };
  const [item] = await trendsItems({ url, token: "tok", fetchFn, now });
  assert.equal(item.external_id, `${url}#2026-11-30`);
  assert.equal(item.title, "Tendências de busca no Mercado Livre, semana de 30/11/2026");
  assert.match(item.content, /^Buscas que mais cresceram nas últimas duas semanas: termo 1; termo 2;/);
  await assert.rejects(trendsItems({ url, token: "tok", fetchFn: async () => res({}, 403), now }), /mercadolivre_trends_403/);

  // Reading.
  const sig = searchTrendSignal({ ...item, id: "i1" }, "src1");
  assert.equal(sig.key, "busca-marketplace|src1", "one signal per source, updated every week");
  assert.equal(sig.title, "Busca no Mercado Livre: em alta termo 1, termo 2 e termo 3");
  assert.match(sig.summary, /sem volume e sem dizer quem compra/);
  assert.ok(item.content.includes(sig.quote), "the quote is verbatim from the item");
  assert.equal(searchTrendSignal({ content: "nada" }, "s"), null);
}

// Wiring: the workers read trends sources as search, never as quantified changes, and the table is service-role only.
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
for (const w of ["supabase/functions/pulse-external-signal-worker/index.ts", "supabase/functions/pulse-external-deterministic-backstop/index.ts"]) {
  assert.ok(src(w).includes("startsWith('https://api.mercadolibre.com/trends/')"), `${w} must exclude trends items from the extraction`);
}
assert.match(src("supabase/functions/pulse-external-deterministic-backstop/index.ts"), /searchTrendSignal\(/);
assert.match(src("supabase/functions/pulse-external-source-worker/index.ts"), /isMercadoLivreTrends\(s\.source_type,s\.url\)/);
assert.match(src("supabase/functions/pulse-external-source-worker/index.ts"), /row\.oauth_state!==state/, "the callback checks the single-use state");
const mig = src("supabase/migrations/014_integration_credentials.sql");
assert.match(mig, /ENABLE ROW LEVEL SECURITY/);
assert.match(mig, /REVOKE ALL ON TABLE public\.integration_credentials FROM PUBLIC, anon, authenticated/);
assert.doesNotMatch(mig, /CREATE POLICY|GRANT /, "no policy and no grant: service role only");

console.log("mercadolivre search: PASS");
