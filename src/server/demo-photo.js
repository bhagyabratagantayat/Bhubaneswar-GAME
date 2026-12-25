function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a clearly labeled DEMO spot card SVG (< 4 KB).
 * Used until the owner supplies real Bhubaneswar spot photos.
 */
export function renderDemoSpotSvg(spot, round) {
  const safeName = escapeXml(spot.name);
  const safeCat = escapeXml((spot.category || 'landmark').toUpperCase());
  const safeOsm = escapeXml(`OSM ${spot.osmType}/${spot.osmId}`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#bg)"/>
  <rect x="20" y="20" width="600" height="380" rx="16" fill="none" stroke="#334155" stroke-width="3"/>
  <rect x="40" y="40" width="130" height="34" rx="8" fill="#ffb830"/>
  <text x="105" y="62" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#111827" text-anchor="middle">DEMO PHOTO</text>
  <text x="580" y="62" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#94a3b8" text-anchor="end">ROUND ${round}</text>
  <circle cx="320" cy="180" r="56" fill="#1e293b" stroke="#00d2a0" stroke-width="4"/>
  <path d="M320 144 C300 144 286 160 286 178 C286 204 320 226 320 226 C320 226 354 204 354 178 C354 160 340 144 320 144 Z" fill="#00d2a0"/>
  <circle cx="320" cy="178" r="11" fill="#0f172a"/>
  <text x="320" y="285" font-family="system-ui, sans-serif" font-size="28" font-weight="800" fill="#f8fafc" text-anchor="middle">${safeName}</text>
  <text x="320" y="320" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#38bdf8" text-anchor="middle">${safeCat} • BHUBANESWAR</text>
  <text x="320" y="355" font-family="monospace" font-size="12" fill="#64748b" text-anchor="middle">${safeOsm} • ${spot.lat}, ${spot.lng}</text>
</svg>`;
}
