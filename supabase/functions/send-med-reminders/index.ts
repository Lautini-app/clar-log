// Schickt Medikamenten-Erinnerungen als Push (Despia → OneSignal).
// Läuft alle 5 Min. via pg_cron (Migration 20261210120000_med_reminder_cron.sql).
// Secrets: ONESIGNAL_APP_ID, ONESIGNAL_REST_API_KEY, CRON_SECRET.
// Testmodus: PUSH_ALLOWED_USER_IDS (kommagetrennt). Gesetzt = NUR diese Konten bekommen Push.
// Für den Echtbetrieb PUSH_ALLOWED_USER_IDS auf "*" setzen (leer/fehlend = niemand, sicherer Default).
// Deploy: supabase functions deploy send-med-reminders --no-verify-jwt
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const WINDOW_MIN = 5; // muss zum Cron-Intervall passen
const TZ = "Europe/Zurich";

type IntakeTime = { slot?: string; time?: string };
type Med = { id: string; name?: string; customName?: string; mg?: number; remindPush?: boolean; intakeTimes?: IntakeTime[] };

function zurichNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const hour = Number(get("hour")) % 24;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: hour * 60 + Number(get("minute")) };
}

function toMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// Deterministische UUID für OneSignal-Idempotenz (kein Doppelversand bei Retry).
async function idemKey(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
  const x = [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

function sendPush(appId: string, apiKey: string, userId: string, text: string, idempotencyKey: string) {
  return fetch("https://api.onesignal.com/notifications?c=push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${apiKey}` },
    body: JSON.stringify({
      app_id: appId,
      target_channel: "push",
      include_aliases: { external_id: [userId] },
      headings: { de: "clar.log", en: "clar.log" },
      contents: { de: text, en: text },
      url: "https://clar.log.lautini.ch/",
      idempotency_key: idempotencyKey,
    }),
  });
}

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) {
    return new Response("forbidden", { status: 403 });
  }
  const appId = Deno.env.get("ONESIGNAL_APP_ID");
  const apiKey = Deno.env.get("ONESIGNAL_REST_API_KEY");
  if (!appId || !apiKey) return new Response("OneSignal-Secrets fehlen", { status: 500 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    db: { schema: "clar_log" },
  });
  const { data: rows, error } = await db.from("tracker_settings").select("user_id, data");
  if (error) return new Response(error.message, { status: 500 });

  const allowRaw = (Deno.env.get("PUSH_ALLOWED_USER_IDS") ?? "").trim();
  const allowAll = allowRaw === "*";
  const allow = new Set(allowRaw.split(",").map((x) => x.trim()).filter(Boolean));
  if (!allowAll && allow.size === 0) return Response.json({ sent: 0, hinweis: "PUSH_ALLOWED_USER_IDS leer" });

  // Test: {"force_user_id": "<uuid>"} schickt sofort eine Test-Push an dieses (erlaubte) Konto.
  const body = await req.json().catch(() => ({}));
  const forceId: string | undefined = body?.force_user_id;
  if (forceId) {
    if (!allowAll && !allow.has(forceId)) return new Response("nicht erlaubt", { status: 403 });
    const r = await sendPush(appId, apiKey, forceId, "Test: Push aus clar.log funktioniert.", crypto.randomUUID());
    return Response.json({ test: true, status: r.status, antwort: await r.json().catch(() => null) });
  }

  const now = zurichNow();
  let sent = 0;
  const fehler: string[] = [];

  for (const row of rows ?? []) {
    if (!allowAll && !allow.has(row.user_id)) continue;
    const meds: Med[] = row.data?.medications ?? [];
    for (const med of meds) {
      if (!med.remindPush) continue;
      for (const it of med.intakeTimes ?? []) {
        const t = it.time ? toMinutes(it.time) : null;
        if (t === null) continue;
        const diff = now.minutes - t;
        if (diff < 0 || diff >= WINDOW_MIN) continue;

        const name = med.customName || med.name || "Medikament";
        const text = `Zeit für ${name}${med.mg ? ` (${med.mg} mg)` : ""}`;
        const r = await sendPush(appId, apiKey, row.user_id, text,
          await idemKey(`${row.user_id}|${med.id}|${now.date}|${it.time}`));
        if (r.ok) sent++;
        else fehler.push(`${row.user_id.slice(0, 8)}: HTTP ${r.status}`);
      }
    }
  }
  return Response.json({ sent, fehler });
});
