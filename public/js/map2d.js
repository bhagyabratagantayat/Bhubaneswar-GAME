// 2D MapLibre GL JS board renderer for CHOR DHARA.
export function createMap2D(containerId, graph, onSpotClick) {
  const spotMap = new Map(graph.spots.map((s) => [s.id, s]));

  const map = new maplibregl.Map({
    container: containerId,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: [85.833, 20.274],
    zoom: 12.6,
    pitch: 0,
    attributionControl: true,
  });

  let ready = false;
  let pendingState = null;
  let currentLegalTargets = new Set();

  const edgeFeatures = graph.edges.map((e, idx) => {
    const a = spotMap.get(e.from);
    const b = spotMap.get(e.to);
    return {
      type: 'Feature',
      id: idx,
      properties: { transport: e.transport },
      geometry: {
        type: 'LineString',
        coordinates: [
          [a.lng, a.lat],
          [b.lng, b.lat],
        ],
      },
    };
  });

  function buildSpotFeatures() {
    return graph.spots.map((s) => ({
      type: 'Feature',
      properties: {
        id: s.id,
        name: s.name,
        isLegal: currentLegalTargets.has(s.id) ? 1 : 0,
      },
      geometry: {
        type: 'Point',
        coordinates: [s.lng, s.lat],
      },
    }));
  }

  function buildPieceFeatures(view) {
    const features = [];
    if (view) {
      for (const p of view.policePieces || []) {
        const s = spotMap.get(p.spotId);
        if (!s) continue;
        features.push({
          type: 'Feature',
          properties: {
            id: p.id,
            label: p.id.replace('police_', 'P'),
            role: 'police',
            moved: p.movedThisTurn ? 1 : 0,
          },
          geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
        });
      }
      if (view.chorSpotId) {
        const s = spotMap.get(view.chorSpotId);
        if (s) {
          features.push({
            type: 'Feature',
            properties: {
              id: 'chor',
              label: 'CHOR',
              role: 'chor',
              moved: 0,
            },
            geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
          });
        }
      }
    }
    return features;
  }

  map.on('load', () => {
    map.addSource('game-edges', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: edgeFeatures },
    });

    map.addLayer({
      id: 'edges-walk',
      type: 'line',
      source: 'game-edges',
      filter: ['==', ['get', 'transport'], 'walk'],
      paint: { 'line-color': '#94a3b8', 'line-width': 2.5, 'line-dasharray': [2, 2] },
    });

    map.addLayer({
      id: 'edges-auto',
      type: 'line',
      source: 'game-edges',
      filter: ['==', ['get', 'transport'], 'auto'],
      paint: { 'line-color': '#ffb830', 'line-width': 3 },
    });

    map.addLayer({
      id: 'edges-bus',
      type: 'line',
      source: 'game-edges',
      filter: ['==', ['get', 'transport'], 'bus'],
      paint: { 'line-color': '#22d3ee', 'line-width': 4 },
    });

    map.addSource('game-spots', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: buildSpotFeatures() },
    });

    map.addLayer({
      id: 'spots-circle',
      type: 'circle',
      source: 'game-spots',
      paint: {
        'circle-radius': ['case', ['==', ['get', 'isLegal'], 1], 11, 7],
        'circle-color': ['case', ['==', ['get', 'isLegal'], 1], '#00d2a0', '#1e293b'],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff',
      },
    });

    map.addLayer({
      id: 'spots-label',
      type: 'symbol',
      source: 'game-spots',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 10,
        'text-offset': [0, 1.3],
        'text-anchor': 'top',
      },
      paint: {
        'text-color': '#f8fafc',
        'text-halo-color': '#0b1020',
        'text-halo-width': 1.5,
      },
    });

    map.addSource('game-pieces', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });

    map.addLayer({
      id: 'pieces-circle',
      type: 'circle',
      source: 'game-pieces',
      paint: {
        'circle-radius': 14,
        'circle-color': ['case', ['==', ['get', 'role'], 'chor'], '#ff4757', '#3794ff'],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': ['case', ['==', ['get', 'moved'], 1], 0.55, 1],
      },
    });

    map.addLayer({
      id: 'pieces-label',
      type: 'symbol',
      source: 'game-pieces',
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 10,
        'text-font': ['Noto Sans Bold'],
      },
      paint: {
        'text-color': '#ffffff',
      },
    });

    map.on('click', 'spots-circle', (ev) => {
      const f = ev.features?.[0];
      if (f?.properties?.id) {
        onSpotClick(f.properties.id);
      }
    });

    map.on('mouseenter', 'spots-circle', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'spots-circle', () => {
      map.getCanvas().style.cursor = '';
    });

    ready = true;
    if (pendingState) {
      update(pendingState.view, pendingState.legalTargets);
      pendingState = null;
    }
  });

  function update(view, legalTargets = new Set()) {
    currentLegalTargets = legalTargets;
    if (!ready) {
      pendingState = { view, legalTargets };
      return;
    }
    map.getSource('game-spots')?.setData({
      type: 'FeatureCollection',
      features: buildSpotFeatures(),
    });
    map.getSource('game-pieces')?.setData({
      type: 'FeatureCollection',
      features: buildPieceFeatures(view),
    });
  }

  return { map, update };
}
