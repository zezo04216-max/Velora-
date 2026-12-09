import { listApproved, ORIGIN } from './_lib/seo.js';
export const onRequestGet = async () => {
  const [v, p] = await Promise.all([listApproved('venues'), listApproved('photographers')]);
  const urls = ['/', '/venues', '/photographers', '/services', '/invitations', '/packages']
    .concat(v.map((id) => `/venues/${encodeURIComponent(id)}`), p.map((id) => `/photographers/${encodeURIComponent(id)}`));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
