/**
 * POST /api/register — trial-class sign-up from /start/ (js/start.js).
 *
 * Cloudflare Pages Function. Validates the visitor's details, checks that the
 * chosen class really exists in /data/schedule.json on that weekday, then
 * appends one row to the "Sign-ups" tab of the KMA Trial Sign-ups sheet via the
 * Sheets API, signed in as the kma-sheet-sync service account (the same one the
 * nightly sheet sync uses; the sheet is shared with it as editor).
 *
 * Pages secret (Cloudflare → bjjphilippines-com → Settings → Variables and
 * Secrets, or `wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_JSON`):
 *   GOOGLE_SERVICE_ACCOUNT_JSON  the service account's JSON key
 */

const TZ = "Asia/Manila";
const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const LOC_SUFFIX = /\s*[-–—]?\s*wack\s*wack\s*$/i;
const MAX_DAYS_AHEAD = 31;
const SIGNUP_SHEET_ID = "1xmC6xFMVFSiM_GUfaFIdd_jyHCnNcCy6ZHwRamSZgB0"; // "KMA Trial Sign-ups"
const SIGNUP_RANGE = "Sign-ups!A1";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function manilaTodayUTC() {
  const p = {};
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date())
    .forEach((x) => (p[x.type] = x.value));
  return Date.UTC(+p.year, +p.month - 1, +p.day);
}

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

// --- Google service-account auth (RS256 JWT → OAuth access token) ----------
let cachedToken = null; // { token, exp } — reused while this isolate lives

const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlStr = (s) => b64url(new TextEncoder().encode(s));

async function googleToken(saJson) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;
  const sa = JSON.parse(saJson);
  const der = Uint8Array.from(
    atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")),
    (c) => c.charCodeAt(0)
  );
  const key = await crypto.subtle.importKey(
    "pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
  );
  const unsigned =
    b64urlStr(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." +
    b64urlStr(JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: unsigned + "." + b64url(sig),
    }),
  });
  const out = await res.json();
  if (!out.access_token) throw new Error("token: " + (out.error_description || out.error || res.status));
  cachedToken = { token: out.access_token, exp: now + (out.expires_in || 3600) };
  return cachedToken.token;
}

async function appendRow(env, values) {
  const token = await googleToken(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${SIGNUP_SHEET_ID}/values/` +
    `${encodeURIComponent(SIGNUP_RANGE)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ values: [values] }),
  });
  if (!res.ok) throw new Error(`sheets append ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

function manilaNowString() {
  const p = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date()).forEach((x) => (p[x.type] = x.value));
  return `${p.year}-${p.month}-${p.day} ${String(+p.hour % 24).padStart(2, "0")}:${p.minute}`;
}

export async function onRequestPost({ request, env }) {
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid request." }, 400);
  }

  // Honeypot filled in → a bot. Pretend it worked, store nothing.
  if (clean(b.website, 200)) return json({ ok: true });

  const name = clean(b.name, 100);
  const phone = clean(b.phone, 30);
  const email = clean(b.email, 150).toLowerCase();
  if (name.length < 2) return json({ ok: false, error: "Please enter your name." }, 400);
  if ((phone.match(/\d/g) || []).length < 7) return json({ ok: false, error: "Please enter a valid mobile number." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "Please enter a valid email address." }, 400);

  // The class must exist in the current schedule, on that weekday, soon.
  const date = clean(b.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ ok: false, error: "Please choose a class." }, 400);
  const dateUTC = Date.parse(date + "T00:00:00Z");
  const today = manilaTodayUTC();
  if (!(dateUTC >= today && dateUTC <= today + MAX_DAYS_AHEAD * 864e5)) {
    return json({ ok: false, error: "That class date is no longer available." }, 400);
  }

  let schedule;
  try {
    const res = await env.ASSETS.fetch(new URL("/data/schedule.json", request.url));
    schedule = await res.json();
  } catch {
    return json({ ok: false, error: "Could not check the schedule." }, 502);
  }
  const cls = (schedule.classes || []).find(
    (c) => c.day === b.day && c.start === b.start && c.title === b.title
  );
  if (!cls || DOW[cls.day] !== new Date(dateUTC).getUTCDay()) {
    return json({ ok: false, error: "That class is no longer on the schedule. Please pick another." }, 400);
  }

  const coaches = (schedule.meta && schedule.meta.coaches) || {};
  // Columns: Submitted (Manila) | Class date | Day | Time | Class | Location |
  //          Coach | Name | Phone | Email | Status | Notes
  const row = [
    manilaNowString(),
    date,
    cls.day,
    `${cls.start}–${cls.end}`,
    cls.title.replace(LOC_SUFFIX, "").replace(/\s+/g, " ").trim(),
    LOC_SUFFIX.test(cls.title) ? "Wack Wack" : "Makati",
    (cls.coaches || []).map((s) => (coaches[s] ? coaches[s].name : s)).join(" & "),
    name,
    phone,
    email,
    "New",
    "",
  ];

  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    return json({ ok: false, error: "Online booking is not set up yet." }, 503);
  }
  try {
    await appendRow(env, row);
  } catch (err) {
    console.error("signup append failed", err && err.message);
    return json({ ok: false, error: "We couldn't save your booking." }, 502);
  }
  return json({ ok: true });
}

export const onRequest = () => json({ ok: false, error: "Method not allowed." }, 405);
