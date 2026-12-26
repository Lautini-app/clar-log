// Kalenderfeed für das eigene Konto: /api/calendar/eintrag/{token}.ics
// Der Token liegt in tracker_settings.data.kalenderToken und öffnet nur diesen Feed.
// Der Feed enthält ausschliesslich die Erinnerungszeiten: keine Namen, Medikamente oder Einträge.
import { createClient } from "@supabase/supabase-js";

type PeriodData = {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timeSlots?: Partial<Record<"morning" | "midday" | "evening", string>>;
};

const TITEL = {
  morning: "clar·log: Eintrag am Morgen",
  midday: "clar·log: Eintrag am Mittag",
  evening: "clar·log: Eintrag am Abend",
} as const;

const ENTRY_URL = "https://clar.log.lautini.ch/heute";

function addDays(key: string, days: number): string {
  const d = new Date(key + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Ohne (gültige) Periode bleibt der Kalender leer, das Abo bleibt aber bestehen. */
export function baueFeed(period: PeriodData | null, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//clar·log//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:clar·log Erinnerungen",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];

  const slots = (Object.keys(TITEL) as Array<keyof typeof TITEL>).flatMap((slot) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(period?.timeSlots?.[slot]?.trim() ?? "");
    return m ? [{ slot, zeit: `${m[1].padStart(2, "0")}${m[2]}00` }] : [];
  });

  if (period?.startDate && period.endDate) {
    // Vergangene Tage weglassen (ein Tag Reserve für die Zeitzone), höchstens ein Jahr.
    const gestern = addDays(now.toISOString().slice(0, 10), -1);
    let day = period.startDate > gestern ? period.startDate : gestern;
    for (let i = 0; day <= period.endDate && i < 366; i++, day = addDays(day, 1)) {
      const datum = day.replace(/-/g, "");
      for (const { slot, zeit } of slots) {
        lines.push(
          "BEGIN:VEVENT",
          `UID:${period.id}-${datum}-${slot}-konto@clar.log.lautini.ch`,
          `DTSTAMP:${stamp}`,
          `DTSTART:${datum}T${zeit}`, // ohne Z = Uhrzeit des Geräts
          "DURATION:PT15M",
          "TRANSP:TRANSPARENT",
          `SUMMARY:${TITEL[slot]}`,
          `DESCRIPTION:Kurz eintragen: ${ENTRY_URL}`,
          `URL:${ENTRY_URL}`,
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:${TITEL[slot]}`,
          "TRIGGER:PT0S",
          "END:VALARM",
          "END:VEVENT",
        );
      }
    }
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export default async function handler(req: any, res: any) {
  const token = String(req.query?.token ?? "").replace(/\.ics$/i, "").trim();
  if (!/^[0-9a-f]{32}$/.test(token)) {
    res.status(400).send("Invalid token");
    return;
  }

  const url = process.env.EXT_SUPABASE_URL;
  const serviceKey = process.env.EXT_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    res.status(500).send("Calendar not configured");
    return;
  }

  const db = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "clar_log" },
  });

  // Beim ersten Tippen speichert die App den Token im selben Moment, in dem der
  // Kalender lädt. Darum kurz nachfassen, bevor wir «nicht gefunden» melden.
  let settings: { periods?: PeriodData[]; activePeriodId?: string | null } | null = null;
  for (let versuch = 0; versuch < 4 && !settings; versuch++) {
    if (versuch > 0) await new Promise((r) => setTimeout(r, 1000));
    const { data, error } = await db
      .from("tracker_settings")
      .select("data")
      .eq("data->>kalenderToken", token)
      .limit(1);
    if (error) {
      console.error("[kalender-eintrag]", error.message);
      res.status(500).send("Calendar error");
      return;
    }
    settings = data?.[0]?.data ?? null;
  }
  if (!settings) {
    res.status(404).send("Kalender nicht gefunden");
    return;
  }

  const period = settings.periods?.find((p) => p?.id === settings?.activePeriodId) ?? null;
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'inline; filename="clar-log-erinnerungen.ics"');
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).send(baueFeed(period));
}
