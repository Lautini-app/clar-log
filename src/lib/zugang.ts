// Zugang nach der Gratisphase (endet am 31. Januar 2027).
// Die Entscheidung fällt in der Datenbank (public.clar_gesperrt), hier wird nur gefragt.
// Grundsatz: Im Zweifel offen. Fehler, Zeitüberschreitung oder fehlende Funktion sperren niemanden.
import { supabase } from "@/integrations/supabase/client";
import { isEmbeddedShell } from "@/lib/embedded-shell";

const GRATIS_BIS = Date.parse("2027-02-01T00:00:00+01:00");
const TIMEOUT_MS = 4000;

/** Vor dem 1. Februar und in der clar-Hülle (home, iPhone-App) braucht es keine Abfrage:
 *  die Hülle prüft den Zugang selbst, bevor sie eine App öffnet. */
export function zugangPruefungNoetig(): boolean {
  return Date.now() >= GRATIS_BIS && !isEmbeddedShell();
}

export async function istGesperrt(app: "clarlog" | "clartag"): Promise<boolean> {
  if (!zugangPruefungNoetig()) return false;
  try {
    const abfrage = (supabase as any)
      .schema("public")
      .rpc("clar_gesperrt", { p_app: app })
      .then(({ data, error }: { data: unknown; error: unknown }) => !error && data === true);
    const zeit = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), TIMEOUT_MS));
    return await Promise.race([abfrage, zeit]);
  } catch {
    return false;
  }
}
