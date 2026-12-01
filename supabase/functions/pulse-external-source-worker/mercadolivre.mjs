/* Mercado Livre search trends through the official API (https://api.mercadolibre.com/trends/MLB/<category>).
   The endpoint needs an OAuth access token. The owner connects once: he creates an app in the Mercado Livre
   developer portal with the callback below, saves ML_CLIENT_ID and ML_CLIENT_SECRET as Supabase secrets and opens
   the start link. Tokens live in public.integration_credentials (service role only); the access token lasts
   about 6 hours and is refreshed by the worker; each refresh returns a new refresh token, which replaces the old.
   A trends source is a json source whose url starts with the trends endpoint (source_type accepts only rss,
   json and html). */
export const ML_TRENDS_PREFIX = "https://api.mercadolibre.com/trends/";
export const ML_PROVIDER = "mercadolivre";
const TOKEN_URL = "https://api.mercadolibre.com/oauth/token";
const AUTH_URL = "https://auth.mercadolivre.com.br/authorization";

export function isMercadoLivreTrends(sourceType, url) {
  return sourceType === "json" && /^https:\/\/api\.mercadolibre\.com\/trends\/MLB(\/MLB\d+)?$/.test(String(url || "").trim());
}

export const callbackUrl = (supabaseUrl) => `${String(supabaseUrl).replace(/\/$/, "")}/functions/v1/pulse-external-source-worker/ml/callback`;

export function authorizeUrl({ clientId, redirectUri, state }) {
  return `${AUTH_URL}?${new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, state })}`;
}

async function tokenRequest(fetchFn, body) {
  const r = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`mercadolivre_token_${r.status}${j.error ? `_${j.error}` : ""}`);
  return j;
}

const toRow = (j, now) => ({
  access_token: j.access_token,
  refresh_token: j.refresh_token || null,
  expires_at: new Date(now + Number(j.expires_in || 21600) * 1000).toISOString(),
});

export async function exchangeCode({ code, clientId, clientSecret, redirectUri, fetchFn = fetch, now = Date.now() }) {
  return toRow(await tokenRequest(fetchFn, { grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }), now);
}

// Returns a valid access token, refreshing it 30 minutes before it expires. store: { get(), save(row) }.
export async function accessToken({ store, clientId, clientSecret, fetchFn = fetch, now = Date.now() }) {
  const row = await store.get();
  if (!row?.access_token) throw new Error("mercadolivre_not_connected");
  if (row.expires_at && new Date(row.expires_at).getTime() - now > 30 * 60000) return row.access_token;
  if (!row.refresh_token) throw new Error("mercadolivre_refresh_token_missing");
  if (!clientId || !clientSecret) throw new Error("secret_missing:ML_CLIENT_ID/ML_CLIENT_SECRET");
  const fresh = toRow(await tokenRequest(fetchFn, { grant_type: "refresh_token", client_id: clientId, client_secret: clientSecret, refresh_token: row.refresh_token }), now);
  if (!fresh.refresh_token) fresh.refresh_token = row.refresh_token;
  await store.save(fresh);
  return fresh.access_token;
}

// Monday of the week, used to keep one item per source and week.
export function weekStart(now = Date.now()) {
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// The API answers 50 keywords: the first 10 grew most in the last two weeks, the next 20 are the most wanted and
// the last 20 the most popular of the last week.
export function trendGroups(list) {
  const words = (Array.isArray(list) ? list : []).map((x) => String(x?.keyword || "").trim()).filter(Boolean);
  return { growth: words.slice(0, 10), wanted: words.slice(10, 30), popular: words.slice(30, 50) };
}

export async function trendsItems({ url, token, fetchFn = fetch, now = Date.now() }) {
  const r = await fetchFn(url, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } });
  if (!r.ok) throw new Error(`mercadolivre_trends_${r.status}`);
  const g = trendGroups(await r.json());
  if (!g.growth.length && !g.wanted.length) return [];
  const week = weekStart(now);
  const content = [
    g.growth.length ? `Buscas que mais cresceram nas últimas duas semanas: ${g.growth.join("; ")}.` : "",
    g.wanted.length ? `Buscas mais desejadas da última semana: ${g.wanted.join("; ")}.` : "",
    g.popular.length ? `Buscas mais populares da última semana: ${g.popular.join("; ")}.` : "",
  ].filter(Boolean).join(" ");
  return [{
    external_id: `${url}#${week}`,
    title: `Tendências de busca no Mercado Livre, semana de ${week.split("-").reverse().join("/")}`,
    url: "https://tendencias.mercadolivre.com.br/",
    published_at: new Date(now).toISOString(),
    content,
  }];
}
