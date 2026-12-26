import { useEffect, useState, type ReactNode } from "react";
import { istGesperrt, zugangPruefungNoetig } from "@/lib/zugang";
import { supabase } from "@/integrations/supabase/client";

/** Zeigt nach der Gratisphase statt der App einen Hinweis, wenn das Konto kein Abo hat. */
export function ZugangGate({ userId, children }: { userId: string; children: ReactNode }) {
  const [status, setStatus] = useState<"pruefen" | "offen" | "zu">(() =>
    zugangPruefungNoetig() ? "pruefen" : "offen",
  );

  useEffect(() => {
    let active = true;
    void istGesperrt("clarlog").then((zu) => {
      if (active) setStatus(zu ? "zu" : "offen");
    });
    return () => {
      active = false;
    };
  }, [userId]);

  if (status === "pruefen") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">clar·log lädt…</p>
      </div>
    );
  }
  if (status === "offen") return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold text-foreground">Die Gratisphase ist vorbei</h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Deine Einträge sind noch da. Mit einem Abo geht es genau dort weiter.
        </p>
        <a
          href="https://home.lautini.ch"
          className="mt-6 flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 text-base font-medium text-primary-foreground"
        >
          Zu den Abos
        </a>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 min-h-12 w-full rounded-xl px-5 text-base font-medium text-foreground"
        >
          Ich habe schon ein Abo: neu laden
        </button>
        <p className="mt-4 text-sm text-muted-foreground">
          Fragen? <a className="underline" href="mailto:info@lautini.ch">info@lautini.ch</a>
        </p>
        <button
          type="button"
          onClick={() => void supabase.auth.signOut().then(() => window.location.assign("/"))}
          className="mt-2 min-h-11 text-sm text-muted-foreground underline"
        >
          Abmelden
        </button>
      </div>
    </div>
  );
}
