import accessStyles from '../tool-access.css?raw';
// Bundle this checkout so previews and production serve their own version.
import html from '../../public/fretboard-generator/index.html?raw';

export async function GET() {
  return new Response(html.replace("</head>", `<style>${accessStyles}</style></head>`), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
    },
  });
}
