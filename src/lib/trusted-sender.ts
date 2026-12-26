/** Sitzungen nur von eigenen lautini.ch-Seiten oder der App-Hülle (Origin leer) annehmen. */
export function isTrustedSender(origin: string): boolean {
  if (!origin || origin === window.location.origin) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    return protocol === "https:" && (hostname === "lautini.ch" || hostname.endsWith(".lautini.ch"));
  } catch {
    return false;
  }
}
