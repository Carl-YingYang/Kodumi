// Kodumi backend - Edge Function: health
// Public smoke-test endpoint used to verify a deployment is alive.
// Deploy:  supabase functions deploy health

Deno.serve(async (_req: Request) => {
  return new Response(
    JSON.stringify({
      status: 'ok',
      service: 'kodumi-backend',
      time: new Date().toISOString(),
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    },
  );
});
