import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { inDespiaRuntime, isLocalReminderEnabledFor } from "@/lib/local-reminders";

/** true, wenn Erinnerungen hier geplant werden können (iOS-App + freigegebenes Konto). */
export function useLocalReminderAvailable(): { available: boolean; inApp: boolean } {
  const [enabled, setEnabled] = useState(false);
  const inApp = inDespiaRuntime();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEnabled(isLocalReminderEnabledFor(data.session?.user?.email)));
  }, []);
  return { available: enabled, inApp };
}
