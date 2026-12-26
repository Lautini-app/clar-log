// Kalenderdateien zum Herunterladen. Zeiten ohne Zeitzone: es gilt die Uhr des Geräts.
import { SLOT_LABELS, TIME_SLOTS, type Medication, type ObservationPeriod } from "@/lib/clar-storage";

type Serie = { uid: string; tag: string; zeit: string; titel: string; bis?: string };

const ZEIT = /^(\d{1,2}):(\d{2})$/;

function baueIcs(serien: Serie[]): string {
  const stempel = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const kompakt = (tag: string) => tag.replace(/-/g, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//clar//Konto//DE",
    ...serien.flatMap((s) => {
      const m = ZEIT.exec(s.zeit.trim());
      if (!m) return [];
      return [
        "BEGIN:VEVENT",
        `UID:${s.uid}@clar`,
        `DTSTAMP:${stempel}`,
        `DTSTART:${kompakt(s.tag)}T${m[1].padStart(2, "0")}${m[2]}00`,
        "DURATION:PT15M",
        `RRULE:FREQ=DAILY${s.bis ? `;UNTIL=${kompakt(s.bis)}T235900` : ""}`,
        `SUMMARY:${s.titel}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${s.titel}`,
        "TRIGGER:PT0S",
        "END:VALARM",
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function periodeAlsIcs(period: ObservationPeriod): string {
  return baueIcs(
    TIME_SLOTS.map((slot) => ({
      uid: `${period.id}-${slot}`,
      tag: period.startDate,
      zeit: period.timeSlots[slot] ?? "",
      titel: `clar ${SLOT_LABELS[slot]} erfassen`,
      bis: period.endDate,
    })),
  );
}

/** Einnahmezeiten eines Medikaments, die eine Uhrzeit haben. */
export function einnahmeZeiten(med: Medication): string[] {
  const zeiten = (med.intakeTimes ?? []).map((t) => t.time?.trim() ?? "").filter((z) => ZEIT.test(z));
  return [...new Set(zeiten)];
}

/** Tägliche Erinnerung an die Einnahme. Der Name des Medikaments steht bewusst nicht im Kalender. */
export function medikamentAlsIcs(med: Medication, heute: string): string {
  return baueIcs(
    einnahmeZeiten(med).map((zeit) => ({
      uid: `med-${med.id}-${zeit.replace(":", "")}`,
      tag: heute,
      zeit,
      titel: "clar·log: Zeit für die Einnahme",
    })),
  );
}

export function ladeIcsHerunter(ics: string, name: string) {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}
