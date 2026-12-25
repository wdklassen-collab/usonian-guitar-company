// Bundle this checkout so previews and production serve their own version.
import html from '../../radiusdishcreator/index.html?raw';

export async function GET() {
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
    },
  });
}
