import { useState } from "react";
import type { Settings } from "@/lib/clar-storage";

function neuerToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** Erinnerungszeiten fürs eigene Konto als Kalender-Abo: einmal bestätigen, danach zieht der Kalender nach. */
export function EintragKalenderCard({
  settings,
  onSettingsChange,
}: {
  settings: Settings;
  onSettingsChange: (patch: Partial<Settings>) => void;
}) {
  const [geoeffnet, setGeoeffnet] = useState<"apple" | "google" | null>(null);
  const [adresse, setAdresse] = useState<string | null>(null);

  // Den Abo-Schlüssel erst anlegen, wenn jemand die Erinnerungen wirklich will.
  const feed = () => {
    const token = settings.kalenderToken ?? neuerToken();
    if (!settings.kalenderToken) onSettingsChange({ kalenderToken: token });
    return `${window.location.host}/api/calendar/eintrag/${token}.ics`;
  };

  const apple = () => {
    window.open(`webcal://${feed()}`, "_blank");
    setGeoeffnet("apple");
  };
  const google = () => {
    window.open(
      `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${feed()}`)}`,
      "_blank",
    );
    setGeoeffnet("google");
  };
  const kopieren = async () => {
    const url = `https://${feed()}`;
    setAdresse(url);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Adresse steht sichtbar da und lässt sich von Hand kopieren.
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Dein Kalender erinnert dich zu deinen Zeiten. Es kommen nur die Erinnerungen hinein, keine
        Einträge und keine Angaben zu Medikamenten.
      </p>
      <button
        type="button"
        onClick={apple}
        className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
      >
        📅 Im iPhone-Kalender erinnern
      </button>
      <button
        type="button"
        onClick={google}
        className="w-full rounded-2xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-primary"
      >
        Im Google Kalender erinnern
      </button>

      {geoeffnet === "apple" && (
        <ol
          role="status"
          className="list-decimal space-y-1 rounded-2xl border border-border bg-background p-3 pl-8 text-sm"
        >
          <li>Fragt Apple nach einer «unsicheren Verbindung»: «Fortfahren» tippen.</li>
          <li>«Abonnieren» tippen, dann «Hinzufügen».</li>
          <li>Fertig. Hier musst du nichts speichern.</li>
        </ol>
      )}
      {geoeffnet === "google" && (
        <p role="status" className="rounded-2xl border border-border bg-background p-3 text-sm">
          Bestätige in Google mit «Hinzufügen». Schalte danach in den Einstellungen dieses Kalenders
          die Benachrichtigungen ein, sonst zeigt Google die Zeiten nur an.
        </p>
      )}

      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer font-semibold">Gut zu wissen</summary>
        <p className="mt-2">
          Änderst du deine Zeiten, passt sich der Kalender mit etwas Verzögerung an. Eine leere Zeit
          heisst: keine Erinnerung.
        </p>
        <p className="mt-2">
          Hast du die Zeiten früher schon als Datei übernommen, lösche die alten Termine, sonst
          erinnert dich der Kalender doppelt.
        </p>
        <p className="mt-2">
          Öffnet sich nichts?{" "}
          <button type="button" onClick={kopieren} className="font-semibold text-primary underline">
            Adresse kopieren
          </button>{" "}
          und in der Kalender-App als Kalenderabo einfügen.
        </p>
        {adresse && <p className="mt-2 select-all break-all">{adresse}</p>}
      </details>
    </div>
  );
}
