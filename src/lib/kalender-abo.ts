import { inDespiaRuntime } from "@/lib/local-reminders";

export type KalenderArt = "eintrag" | "beobachtung" | "tagebuch";

/** Adresse fürs Apple-Kalender-Abo. In der iPhone-App über eine kleine https-Zwischenseite,
 *  weil die App-Hülle webcal:// nicht sicher durchlässt; sonst direkt webcal://. */
export function appleKalenderAdresse(art: KalenderArt, token: string): string {
  const inApp = window.self !== window.top || inDespiaRuntime();
  return inApp
    ? `${window.location.origin}/api/calendar/abonnieren?art=${art}&k=${encodeURIComponent(token)}`
    : `webcal://${window.location.host}/api/calendar/${art}/${token}.ics`;
}
