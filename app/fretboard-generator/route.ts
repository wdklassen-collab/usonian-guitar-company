// Bundle the exact checkout so test deployments never fetch production HTML.
import sourceHTML from '../../public/fretboard-generator/index.html?raw';

export async function GET() {
  if (!sourceHTML.trim()) {
    return new Response('Fretboard Generator is temporarily unavailable.', { status: 502 });
  }
  return new Response(sourceHTML, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
    },
  });
}
