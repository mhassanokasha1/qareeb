// قريب — /api/geo
// Cloudflare's own city-level point for the visitor (free, no third-party API).
// The directory uses it only to offer the three nearest areas before any
// location permission; the client falls back to asking when this returns nulls.
// Every other request is served as a plain static asset.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/geo') {
      let body = { lat: null, lng: null, city: '', country: '' };
      try {
        const cf = request.cf || {};
        const lat = parseFloat(cf.latitude);
        const lng = parseFloat(cf.longitude);
        body = {
          lat: isFinite(lat) ? lat : null,
          lng: isFinite(lng) ? lng : null,
          city: typeof cf.city === 'string' ? cf.city : '',
          country: typeof cf.country === 'string' ? cf.country : ''
        };
      } catch (e) {
        // never let this path break the page: nulls mean "no guess"
      }
      return new Response(JSON.stringify(body), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff'
        }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
