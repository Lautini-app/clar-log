// Medikamenten-Erinnerungen als lokale iOS-Mitteilung über Despia («Local Push»).
// Kein Server, kein OneSignal: die App plant die nächsten Erinnerungen selbst auf dem Gerät.
// Doku: https://despia.featurebase.app/help/articles/1163884-local-push-sdk
//   sendlocalpushmsg://push.send?s=${seconds}=msg!${message}&!#${title}&!#${url}
// Einschränkung: geplante Mitteilungen lassen sich nicht zurücknehmen. Darum planen wir nur
// HORIZON_DAYS voraus; eine geänderte Uhrzeit wirkt spätestens danach vollständig.
import type { Medication } from "@/lib/clar-storage";

const HORIZON_DAYS = 2;
const STORAGE_KEY = "clar-log-local-reminders-v1";
const APP_URL = "https://clar.log.lautini.ch/heute";

// Testphase: nur diese Konten. Nach Rainers «passt» auf null setzen (= alle).
export const LOCAL_REMINDER_TEST_EMAILS: string[] | null = [
  "demo1@lautini.ch",
  "demo2@lautini.ch",
  "demo3@lautini.ch",
];

export function isLocalReminderEnabledFor(email: string | null | undefined): boolean {
  if (LOCAL_REMINDER_TEST_EMAILS === null) return true;
  return !!email && LOCAL_REMINDER_TEST_EMAILS.includes(email.toLowerCase());
}

export function inDespiaRuntime(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent.toLowerCase().includes("despia");
}

function despiaCall(url: string) {
  const w = window as unknown as { despia?: (u: string) => void };
  if (typeof w.despia === "function") w.despia(url);
  else window.location.href = url;
}

// Zeichen, die das Despia-Format (=, !, &, #) stören würden, entfernen.
function clean(s: string) {
  return s.replace(/[=!&#]/g, " ").replace(/\s+/g, " ").trim();
}

function loadScheduled(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export type PlannedReminder = { key: string; at: Date; text: string };

/** Alle Erinnerungen der nächsten HORIZON_DAYS Tage (lokale Gerätezeit). */
export function planReminders(meds: Medication[], now = new Date()): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const med of meds) {
    if (!med.remindPush) continue;
    const name = clean(med.customName || med.name || "Medikament");
    for (const it of med.intakeTimes ?? []) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(it.time?.trim() ?? "");
      if (!m) continue;
      for (let d = 0; d <= HORIZON_DAYS; d++) {
        const at = new Date(now);
        at.setDate(at.getDate() + d);
        at.setHours(Number(m[1]), Number(m[2]), 0, 0);
        if (at.getTime() <= now.getTime() + 60_000) continue;
        if (at.getTime() > now.getTime() + HORIZON_DAYS * 86_400_000) continue;
        const day = `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`;
        out.push({
          key: `${med.id}|${it.time}|${day}`,
          at,
          text: `Zeit für ${name}${med.mg ? ` (${med.mg} mg)` : ""}`,
        });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Plant alle noch nicht geplanten Erinnerungen. Gibt die Anzahl neu geplanter zurück. */
export async function scheduleLocalReminders(meds: Medication[]): Promise<number> {
  if (!inDespiaRuntime()) return 0;
  const now = Date.now();
  const scheduled = loadScheduled();
  // Vergangenes aufräumen
  for (const [k, t] of Object.entries(scheduled)) if (t < now) delete scheduled[k];

  let count = 0;
  for (const r of planReminders(meds)) {
    if (scheduled[r.key]) continue;
    const seconds = Math.round((r.at.getTime() - now) / 1000);
    despiaCall(`sendlocalpushmsg://push.send?s=${seconds}=msg!${r.text}&!#clar·log&!#${APP_URL}`);
    scheduled[r.key] = r.at.getTime();
    count++;
    // Despia fängt Scheme-URLs einzeln ab: kurz Abstand lassen.
    await new Promise((res) => setTimeout(res, 400));
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scheduled));
  return count;
}

/** Sofortige Test-Mitteilung (nach `seconds` Sekunden), zum Prüfen bei geschlossener App. */
export function sendTestReminder(seconds = 60) {
  if (!inDespiaRuntime()) return false;
  despiaCall(`sendlocalpushmsg://push.send?s=${seconds}=msg!Test: Erinnerung aus clar·log&!#clar·log&!#${APP_URL}`);
  return true;
}
