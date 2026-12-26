// Zwischenseite für die iPhone-App: Die App-Hülle öffnet https-Links in einem
// eigenen Browserfenster, webcal:// dagegen nicht sicher. Hier tippt man auf einen
// echten webcal://-Link und Apple übernimmt. Gleicher Weg wie in clar·heim.
// ?art=eintrag|beobachtung|tagebuch, ?k=… = Schlüssel des Kalenderfeeds
function seite(adresse: string): string {
  return `<!doctype html>
<html lang="de-CH">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Kalender abonnieren – clar · log</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#F8F3EC;color:#1B2A4B;font:17px/1.5 -apple-system,system-ui,sans-serif}
main{max-width:440px;margin:0 auto;padding:32px 20px calc(32px + env(safe-area-inset-bottom))}
h1{font-size:26px;line-height:1.25;margin:0 0 20px}
h2{font-size:17px;margin:0 0 8px}
ol{margin:0;padding-left:24px}
li{margin:6px 0}
.karte{background:#fff;border:1px solid #E5DED1;border-radius:16px;padding:18px;margin-top:20px}
.knopf{display:block;width:100%;min-height:56px;padding:15px;border:0;border-radius:14px;background:#2A6FAF;color:#fff;font:600 18px/26px -apple-system,system-ui,sans-serif;text-align:center;text-decoration:none}
.zweit{background:#fff;color:#1B2A4B;border:1px solid #B9C0CE;font-size:16px;margin:12px 0}
</style>
</head>
<body>
<main>
<h1>Erinnerungen in deinen Kalender holen</h1>
<a class="knopf" href="webcal://${adresse}">Kalender abonnieren</a>
<section class="karte">
<h2>Danach fragt Apple nach</h2>
<ol><li>«Abonnieren» tippen</li><li>«Hinzufügen» tippen</li></ol>
<p style="margin:10px 0 0">Fertig. Speichern musst du nichts.</p>
</section>
<section class="karte">
<h2>Es passiert nichts?</h2>
<button class="knopf zweit" id="kopieren" type="button">Adresse kopieren</button>
<ol>
<li>Kalender-App öffnen</li>
<li>Unten «Kalender» tippen</li>
<li>«Kalender hinzufügen», dann «Kalenderabonnement hinzufügen»</li>
<li>Adresse einfügen, «Suchen», dann «Abonnieren» tippen</li>
</ol>
</section>
</main>
<script>
// Direkt versuchen, damit im besten Fall ein einziges Tippen genügt. Sonst bleibt der Knopf.
setTimeout(function(){location.href=document.querySelector("a.knopf").href},400);
document.getElementById("kopieren").addEventListener("click",async function(){
  var a="https://${adresse}",ok=false;
  try{await navigator.clipboard.writeText(a);ok=true}catch(e){
    var t=document.createElement("textarea");t.value=a;document.body.appendChild(t);t.select();
    try{ok=document.execCommand("copy")}catch(e2){}
    t.remove();
  }
  if(ok){this.textContent="Kopiert ✓"}else{window.prompt("Adresse markieren und kopieren:",a)}
});
</script>
</body>
</html>`;
}

export default function handler(req: any, res: any) {
  const art = String(req.query?.art ?? "");
  const k = String(req.query?.k ?? "");
  // Nur geprüfte Werte kommen in die Seite.
  if (!["eintrag", "beobachtung", "tagebuch"].includes(art) || !/^[A-Za-z0-9_-]{8,128}$/.test(k)) {
    res.status(400).send("Ungültiger Link");
    return;
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.status(200).send(seite(`clar.log.lautini.ch/api/calendar/${art}/${k}.ics`));
}
