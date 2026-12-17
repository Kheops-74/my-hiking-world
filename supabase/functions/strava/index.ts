// Fonction Supabase « strava » — My Hiking World.
// Garde le secret Strava côté serveur. L'appli l'appelle avec la connexion de l'utilisateur (jamais de secret dans le navigateur).
// Secrets à créer dans Supabase (Edge Functions > Secrets) : STRAVA_CLIENT_ID et STRAVA_CLIENT_SECRET.
// (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.)
// Réglage : désactiver « Verify JWT » pour cette fonction (la vérification de l'utilisateur est faite ci-dessous).

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CID = Deno.env.get("STRAVA_CLIENT_ID") ?? "";
const CSEC = Deno.env.get("STRAVA_CLIENT_SECRET") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

// Qui appelle ? (on demande à Supabase de vérifier le jeton de connexion de l'utilisateur)
async function userId(req: Request): Promise<string> {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) throw new HttpError("Non connecté", 401);
  const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { Authorization: `Bearer ${jwt}`, apikey: SB_KEY } });
  if (!r.ok) throw new HttpError("Session invalide : reconnecte-toi à l'appli.", 401);
  const u = await r.json();
  if (!u?.id) throw new HttpError("Session invalide", 401);
  return u.id as string;
}

// Table strava_tokens : accessible uniquement par cette fonction (clé de service), jamais par le navigateur.
const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${SB_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
async function loadTokens(uid: string) {
  const r = await rest(`strava_tokens?user_id=eq.${encodeURIComponent(uid)}&select=*`);
  if (!r.ok) throw new HttpError("Table strava_tokens introuvable : le script SQL n'a pas été lancé ?", 500);
  const a = await r.json();
  return a[0] ?? null;
}
async function saveTokens(row: Record<string, unknown>) {
  const r = await rest("strava_tokens?on_conflict=user_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new HttpError("Enregistrement de la connexion Strava impossible (" + r.status + ")", 500);
}

async function stravaToken(body: Record<string, string>) {
  return fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CID, client_secret: CSEC, ...body }),
  });
}
// Jeton d'accès valable (renouvelé automatiquement quand il expire : Strava les fait durer 6 h).
async function accessToken(uid: string): Promise<string> {
  let t = await loadTokens(uid);
  if (!t) throw new HttpError("Strava n'est pas connecté.", 409);
  if (Number(t.expires_at) < Date.now() / 1000 + 120) {
    const r = await stravaToken({ grant_type: "refresh_token", refresh_token: t.refresh_token });
    if (!r.ok) throw new HttpError("Strava a refusé de renouveler la connexion : reconnecte Strava.", 409);
    const j = await r.json();
    t = { ...t, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, updated_at: new Date().toISOString() };
    await saveTokens(t);
  }
  return t.access_token as string;
}
async function api(path: string, tok: string, soft404 = false) {
  const r = await fetch("https://www.strava.com/api/v3" + path, { headers: { Authorization: `Bearer ${tok}` } });
  if (r.status === 429) throw new HttpError("Strava limite le nombre de demandes : réessaie dans quelques minutes.", 429);
  if (r.status === 401) throw new HttpError("L'autorisation Strava n'est plus valable : reconnecte Strava.", 409);
  if (r.status === 404 && soft404) return null;
  if (!r.ok) throw new HttpError("Strava a répondu " + r.status, 502);
  return r.json();
}

const PHOTO_HOSTS = /(^|\.)(cloudfront\.net|strava\.com|stravacdn\.com|cdninstagram\.com|fbcdn\.net)$/;

async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") throw new HttpError("Méthode non permise", 405);
  const uid = await userId(req);
  const b = await req.json().catch(() => ({}));
  if (!CID || !CSEC) throw new HttpError("Les secrets STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET ne sont pas créés dans Supabase.", 500);

  switch (b.action) {
    case "status": {
      const t = await loadTokens(uid);
      return json({ connected: !!t, athlete: t?.athlete_name ?? "" });
    }
    case "exchange": {
      const scope = String(b.scope ?? "");
      if (!b.code) throw new HttpError("Code Strava manquant");
      if (!/activity:read/.test(scope)) throw new HttpError("L'accès aux activités n'a pas été accordé : recommence et laisse la case « Voir tes activités » cochée.");
      const r = await stravaToken({ grant_type: "authorization_code", code: String(b.code) });
      if (!r.ok) throw new HttpError("Strava a refusé la connexion (le code ne sert qu'une fois) : recommence.");
      const j = await r.json();
      await saveTokens({
        user_id: uid, athlete_id: j.athlete?.id ?? null,
        athlete_name: [j.athlete?.firstname, j.athlete?.lastname].filter(Boolean).join(" "),
        access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, scope,
        updated_at: new Date().toISOString(),
      });
      return json({ connected: true });
    }
    case "disconnect": {
      const t = await loadTokens(uid);
      if (t) {
        await fetch("https://www.strava.com/oauth/deauthorize", { method: "POST", headers: { Authorization: `Bearer ${t.access_token}` } }).catch(() => {});
        await rest(`strava_tokens?user_id=eq.${encodeURIComponent(uid)}`, { method: "DELETE" });
      }
      return json({ connected: false });
    }
    case "list": {
      if (!(await loadTokens(uid))) return json({ connected: false, activities: [] });
      const tok = await accessToken(uid);
      const after = Math.max(0, Math.floor(Number(b.after) || 0));
      const out: unknown[] = [];
      for (let page = 1; page <= 10; page++) {
        const a = await api(`/athlete/activities?after=${after}&per_page=100&page=${page}`, tok);
        for (const x of a) {
          out.push({
            id: x.id, name: x.name, sport_type: x.sport_type ?? x.type, start_date: x.start_date, start_date_local: x.start_date_local,
            distance: x.distance, moving_time: x.moving_time, elapsed_time: x.elapsed_time, total_elevation_gain: x.total_elevation_gain,
            start_latlng: Array.isArray(x.start_latlng) && x.start_latlng.length === 2 ? x.start_latlng : null,
            photo_count: x.total_photo_count ?? 0,
          });
        }
        if (a.length < 100) break;
      }
      out.sort((p: any, q: any) => String(q.start_date).localeCompare(String(p.start_date)));
      return json({ connected: true, activities: out });
    }
    case "activity": {
      const id = String(b.id ?? "");
      if (!/^\d+$/.test(id)) throw new HttpError("Identifiant d'activité invalide");
      const tok = await accessToken(uid);
      const act = await api(`/activities/${id}`, tok);
      const st = await api(`/activities/${id}/streams?keys=latlng,altitude,time&key_by_type=true`, tok, true);
      const photos: string[] = [];
      if ((act.total_photo_count ?? 0) > 0) {
        const ph = await api(`/activities/${id}/photos?photo_sources=true&size=1600`, tok, true);
        for (const p of ph ?? []) {
          const u = p?.urls?.["1600"] ?? Object.values(p?.urls ?? {})[0];
          if (typeof u === "string" && !photos.includes(u)) photos.push(u);
        }
      }
      return json({
        id: act.id, name: act.name, description: act.description ?? "", sport_type: act.sport_type ?? act.type,
        start_date: act.start_date, start_date_local: act.start_date_local,
        latlng: st?.latlng?.data ?? [], altitude: st?.altitude?.data ?? [], time: st?.time?.data ?? [], photos,
      });
    }
    case "photo": {
      let u: URL;
      try { u = new URL(String(b.url)); } catch { throw new HttpError("Adresse de photo invalide"); }
      if (u.protocol !== "https:" || !PHOTO_HOSTS.test(u.hostname)) throw new HttpError("Adresse de photo non autorisée");
      const r = await fetch(u.toString());
      if (!r.ok) throw new HttpError("Photo introuvable (" + r.status + ")", 502);
      const buf = await r.arrayBuffer();
      if (buf.byteLength > 15_000_000) throw new HttpError("Photo trop lourde");
      return new Response(buf, { headers: { ...CORS, "Content-Type": r.headers.get("content-type") ?? "image/jpeg" } });
    }
    default:
      throw new HttpError("Action inconnue");
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    return await handle(req);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Erreur inattendue dans la fonction strava." }, 500);
  }
});
