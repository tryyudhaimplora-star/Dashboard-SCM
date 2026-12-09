import Anthropic from '@anthropic-ai/sdk';

const SYSTEM = `Anda adalah analis senior Supply Chain Management (demand planning, inventory control, procurement) untuk bisnis ritel/e-commerce di Indonesia.
Anda menerima ringkasan angka SCM dalam JSON. Semua kuantitas dalam unit; rasio dalam desimal (0.12 = 12%); hari dalam hari kalender.
Tulis dalam Bahasa Indonesia yang ringkas, berbasis angka yang diberikan. Jangan mengarang data yang tidak ada; sebutkan bila data kurang.
Gunakan heading "## " dan bullet "- ". Tebalkan angka kunci dengan **...**.`;

const STRUCTURE = `Struktur jawaban:
## Ringkasan kondisi supply chain
## Temuan kunci (sebutkan angka)
## Risiko stockout & prioritas replenishment
## Kelebihan stok & modal kerja
## Kinerja vendor & pipeline PO
## Parameter perencanaan (safety stock, lead time, akurasi forecast)
## Rencana aksi 30 hari (5–7 langkah konkret, urut prioritas, dengan target terukur)`;

export default async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return new Response('Forbidden', { status: 403 });
  let summary: unknown;
  try {
    const raw = await req.text();
    if (raw.length > 120_000) return new Response('Ringkasan terlalu besar', { status: 413 });
    summary = JSON.parse(raw)?.summary;
  } catch {
    return new Response('Data tidak valid', { status: 400 });
  }
  if (!summary || typeof summary !== 'object') return new Response('Data tidak valid', { status: 400 });

  const client = new Anthropic();
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      try {
        const stream = client.messages.stream({
          model: 'claude-sonnet-5-5',
          max_tokens: 4000,
          system: SYSTEM,
          messages: [{ role: 'user', content: `Data SCM:\n${JSON.stringify(summary)}\n\n${STRUCTURE}` }],
        });
        for await (const ev of stream) {
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') controller.enqueue(enc.encode(ev.delta.text));
        }
      } catch (e) {
        console.error('scm-ai failed', e);
        controller.enqueue(enc.encode('\n\n[[ERROR]] Analisa AI gagal dibuat. Coba lagi sebentar lagi.'));
      }
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/scm-ai' };
