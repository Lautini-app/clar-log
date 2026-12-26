// Stillgelegt am 26.12.2026: nahm die Benutzer-ID aus dem Aufruf. Die App nutzt die DB-Funktion accept_family_invite_token.
Deno.serve(() => new Response(JSON.stringify({ error: "gone", message: "Funktion stillgelegt" }), { status: 410, headers: { "Content-Type": "application/json" } }));
