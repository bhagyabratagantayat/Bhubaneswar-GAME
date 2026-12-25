import { createCity3DLayer } from '/js/city3d.js';

// MapLibre GL JS + Three.js 3D board renderer for CHOR DHARA.
export function createMap2D(containerId, graph, onSpotClick) {
  const spotMap = new Map(graph.spots.map((s) => [s.id, s]));

  const map = new maplibregl.Map({
    container: containerId,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: [85.833, 20.274],
    zoom: 13.0,
    pitch: 50,
    bearing: -15,
    attributionControl: true,
    antialias: true,
  });

  let ready = false;
  let pendingState = null;
  let currentLegalTargets = new Set();
  let isTopDown = false;
  let lowQuality = false;

  const city3d = createCity3DLayer(graph);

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
      // Police clients NEVER receive chorSpotId and NEVER render Chor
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

  function applyNightDuskTheme() {
    const style = map.getStyle();
    if (!style?.layers) return;

    for (const layer of style.layers) {
      try {
        if (layer.type === 'background') {
          map.setPaintProperty(layer.id, 'background-color', '#0e1526');
        } else if (layer.id.includes('water') && layer.type === 'fill') {
          map.setPaintProperty(layer.id, 'fill-color', '#0b2847');
        } else if (
          (layer.id.includes('park') || layer.id.includes('grass') || layer.id.includes('wood')) &&
          layer.type === 'fill'
        ) {
          map.setPaintProperty(layer.id, 'fill-color', '#112d28');
        } else if (layer.id.includes('building') && layer.type === 'fill') {
          map.setPaintProperty(layer.id, 'fill-color', '#162038');
        } else if (layer.type === 'line' && layer['source-layer'] === 'transportation') {
          const isMajor =
            layer.id.includes('motorway') ||
            layer.id.includes('trunk') ||
            layer.id.includes('primary');
          map.setPaintProperty(layer.id, 'line-color', isMajor ? '#3b4b6b' : '#222d44');
        }
      } catch {
        // Skip layers whose paint properties differ
      }
    }

    // Extruded OSM buildings (varied default heights when height is missing)
    const vectorSource = Object.keys(style.sources || {}).find(
      (k) => style.sources[k].type === 'vector'
    );
    if (vectorSource && !map.getLayer('osm-buildings-3d')) {
      map.addLayer({
        id: 'osm-buildings-3d',
        source: vectorSource,
        'source-layer': 'building',
        type: 'fill-extrusion',
        minzoom: 12,
        paint: {
          'fill-extrusion-color': '#1b2640',
          'fill-extrusion-height': [
            'coalesce',
            ['get', 'render_height'],
            ['+', 8, ['*', ['%', ['coalesce', ['id'], 7], 5], 6]],
          ],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.72,
        },
      });
    }
  }

  map.on('load', () => {
    applyNightDuskTheme();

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
      paint: { 'line-color': '#ffb830', 'line-width': 3.5 },
    });

    map.addLayer({
      id: 'edges-bus',
      type: 'line',
      source: 'game-edges',
      filter: ['==', ['get', 'transport'], 'bus'],
      paint: { 'line-color': '#22d3ee', 'line-width': 4.5 },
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
        'circle-radius': ['case', ['==', ['get', 'isLegal'], 1], 12, 7],
        'circle-color': ['case', ['==', ['get', 'isLegal'], 1], '#00d2a0', '#1e293b'],
        'circle-stroke-width': 2.5,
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
        'text-size': 11,
        'text-offset': [0, 1.4],
        'text-anchor': 'top',
      },
      paint: {
        'text-color': '#f8fafc',
        'text-halo-color': '#0b1020',
        'text-halo-width': 2,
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
        'circle-radius': 13,
        'circle-color': ['case', ['==', ['get', 'role'], 'chor'], '#ff4757', '#3794ff'],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': ['case', ['==', ['get', 'moved'], 1], 0.55, 0.9],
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

    // Add Three.js custom 3D layer on top
    map.addLayer(city3d.layer);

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
    city3d.setState(view);
  }

  function toggleTopDown() {
    isTopDown = !isTopDown;
    map.easeTo({
      pitch: isTopDown ? 0 : 50,
      bearing: isTopDown ? 0 : -15,
      duration: 450,
    });
    return isTopDown;
  }

  function followPiece(view) {
    if (!view) return;
    let targetSpotId = view.chorSpotId;
    if (!targetSpotId) {
      const myPiece = (view.policePieces || []).find((p) => p.ownerPlayerId === view.myPlayerId);
      targetSpotId = myPiece?.spotId;
    }
    const spot = spotMap.get(targetSpotId);
    if (spot) {
      map.easeTo({ center: [spot.lng, spot.lat], zoom: 14.2, duration: 500 });
    }
  }

  function toggleLowQuality() {
    lowQuality = !lowQuality;
    city3d.setLowQuality(lowQuality);
    if (map.getLayer('osm-buildings-3d')) {
      map.setLayoutProperty('osm-buildings-3d', 'visibility', lowQuality ? 'none' : 'visible');
    }
    return lowQuality;
  }

  return {
    map,
    update,
    toggleTopDown,
    followPiece,
    toggleLowQuality,
    getFps: city3d.getFps,
  };
}
