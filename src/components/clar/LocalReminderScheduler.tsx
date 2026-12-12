import { useEffect } from "react";
import { getActivePeriod, loadStoreSnapshot } from "@/lib/clar-storage";
import { inDespiaRuntime, isLocalReminderEnabledFor, scheduleLocalReminders } from "@/lib/local-reminders";

/** Plant Medikamenten-Erinnerungen bei App-Start, Seitenwechsel und Rückkehr in den Vordergrund. */
export function LocalReminderScheduler({ email, trigger }: { email: string | null; trigger?: string }) {
  useEffect(() => {
    if (!inDespiaRuntime() || !isLocalReminderEnabledFor(email)) return;
    const run = () => {
      const settings = loadStoreSnapshot().settings;
      const meds = getActivePeriod(settings)?.medications ?? [];
      void scheduleLocalReminders(meds);
    };
    const t = setTimeout(run, 1500); // nach dem Laden, damit Remote-Daten da sind
    const onVis = () => { if (document.visibilityState === "visible") run(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", onVis); };
  }, [email, trigger]);
  return null;
}
