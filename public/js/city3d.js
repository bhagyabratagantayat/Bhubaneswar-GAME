import * as THREE from 'three';

function lngLatToMercator(lng, lat, altMeters = 0) {
  return maplibregl.MercatorCoordinate.fromLngLat([lng, lat], altMeters);
}

function buildCharacterMesh(colorHex, accentHex, ringHex) {
  const group = new THREE.Group();
  // Rotate +90deg around X so Three.js +Y maps to MapLibre +Z (up)
  group.rotation.x = Math.PI / 2;

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(18, 25, 24),
    new THREE.MeshBasicMaterial({ color: ringHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 1.5;
  group.add(baseRing);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(10, 13, 28, 8),
    new THREE.MeshLambertMaterial({ color: colorHex })
  );
  torso.position.y = 15;
  group.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(8.5, 10, 10),
    new THREE.MeshLambertMaterial({ color: 0xf1c27d })
  );
  head.position.y = 35;
  group.add(head);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(9.5, 9.5, 5, 8),
    new THREE.MeshLambertMaterial({ color: accentHex })
  );
  cap.position.y = 42;
  group.add(cap);

  return group;
}

function buildVehicleMesh(type) {
  const group = new THREE.Group();
  group.rotation.x = Math.PI / 2;
  if (type === 'auto') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(20, 14, 30),
      new THREE.MeshLambertMaterial({ color: 0xfbbf24 })
    );
    body.position.y = 9;
    group.add(body);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(18, 6, 24),
      new THREE.MeshLambertMaterial({ color: 0x10b981 })
    );
    roof.position.y = 19;
    group.add(roof);
  } else {
    // bus
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(22, 18, 52),
      new THREE.MeshLambertMaterial({ color: 0x06b6d4 })
    );
    body.position.y = 11;
    group.add(body);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(23, 4, 50),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    stripe.position.y = 13;
    group.add(stripe);
  }
  return group;
}

export function createCity3DLayer(graph) {
  const spotMap = new Map(graph.spots.map((s) => [s.id, s]));
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  let renderer = null;
  let mapRef = null;
  let lowQuality = false;

  // Lighting for night/dusk city
  const ambient = new THREE.AmbientLight(0x8fa8d6, 0.9);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xfff1d6, 1.1);
  dirLight.position.set(0.5, -0.5, 1.0);
  scene.add(dirLight);

  // Decorative props: instanced street lamps + instanced trees (4 draw calls total)
  const projMatrix = new THREE.Matrix4();
  let treesTrunkMesh = null;
  let treesCrownMesh = null;

  function buildStaticProps() {
    const refMerc = lngLatToMercator(graph.spots[0].lng, graph.spots[0].lat, 0);
    const mUnit = refMerc.meterInMercatorCoordinateUnits();
    const dummy = new THREE.Object3D();

    // Instanced street lamps near every spot (offset +18m east, +12m north)
    const lampCount = graph.spots.length;
    const poleGeo = new THREE.CylinderGeometry(1.1, 1.5, 26, 6);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const bulbGeo = new THREE.SphereGeometry(3.6, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

    const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const lampBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const s = graph.spots[i];
      const m = lngLatToMercator(s.lng + 0.00018, s.lat + 0.00012, 0);
      dummy.position.set(m.x, m.y, 13 * mUnit);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.scale.set(mUnit, mUnit, mUnit);
      dummy.updateMatrix();
      lampPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(m.x, m.y, 27 * mUnit);
      dummy.updateMatrix();
      lampBulbs.setMatrixAt(i, dummy.matrix);
    }
    scene.add(lampPoles);
    scene.add(lampBulbs);

    // Instanced low-poly trees (60 trees around spots)
    const treeCount = graph.spots.length * 2;
    const trunkGeo = new THREE.CylinderGeometry(1.5, 2.0, 11, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4033 });
    const crownGeo = new THREE.ConeGeometry(8, 22, 6);
    const crownMat = new THREE.MeshLambertMaterial({ color: 0x15803d });

    treesTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    treesCrownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);

    let idx = 0;
    for (let i = 0; i < graph.spots.length; i++) {
      const s = graph.spots[i];
      for (let k = 0; k < 2; k++) {
        const angle = i * 1.7 + k * 2.9;
        const m = lngLatToMercator(
          s.lng + Math.cos(angle) * 0.00045,
          s.lat + Math.sin(angle) * 0.00045,
          0
        );
        dummy.position.set(m.x, m.y, 5.5 * mUnit);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.scale.set(mUnit, mUnit, mUnit);
        dummy.updateMatrix();
        treesTrunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(m.x, m.y, 19 * mUnit);
        dummy.updateMatrix();
        treesCrownMesh.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    scene.add(treesTrunkMesh);
    scene.add(treesCrownMesh);
  }

  buildStaticProps();

  // Dynamic piece tracking & animation
  const pieceActors = new Map(); // key -> { mesh, autoMesh, busMesh, fromSpotId, toSpotId, startTime, duration, transport }

  function getOrCreateActor(key, role) {
    if (pieceActors.has(key)) return pieceActors.get(key);
    const mesh =
      role === 'chor'
        ? buildCharacterMesh(0xff4757, 0x991b1b, 0xff6b81)
        : buildCharacterMesh(0x3794ff, 0x1e3a8a, 0x60a5fa);
    const autoMesh = buildVehicleMesh('auto');
    const busMesh = buildVehicleMesh('bus');
    autoMesh.visible = false;
    busMesh.visible = false;

    scene.add(mesh);
    scene.add(autoMesh);
    scene.add(busMesh);

    const actor = {
      key,
      role,
      mesh,
      autoMesh,
      busMesh,
      fromSpotId: null,
      toSpotId: null,
      startTime: 0,
      duration: 900,
      transport: 'walk',
    };
    pieceActors.set(key, actor);
    return actor;
  }

  function removeActor(key) {
    const actor = pieceActors.get(key);
    if (!actor) return;
    scene.remove(actor.mesh);
    scene.remove(actor.autoMesh);
    scene.remove(actor.busMesh);
    pieceActors.delete(key);
  }

  function updateActorTarget(key, role, newSpotId, transport = 'walk') {
    const actor = getOrCreateActor(key, role);
    if (!actor.toSpotId) {
      actor.fromSpotId = newSpotId;
      actor.toSpotId = newSpotId;
      actor.startTime = 0;
      actor.transport = 'walk';
    } else if (actor.toSpotId !== newSpotId) {
      actor.fromSpotId = actor.toSpotId;
      actor.toSpotId = newSpotId;
      actor.startTime = performance.now();
      actor.transport = transport;
    }
  }

  function setState(view) {
    if (!view) return;
    const activeKeys = new Set();

    for (const p of view.policePieces || []) {
      activeKeys.add(p.id);
      updateActorTarget(p.id, 'police', p.spotId, 'walk');
    }

    // CRITICAL: Police clients NEVER receive chorSpotId and NEVER render Chor!
    if (view.chorSpotId) {
      activeKeys.add('chor');
      const lastMove = view.chorHistory?.[view.chorHistory.length - 1];
      updateActorTarget('chor', 'chor', view.chorSpotId, lastMove?.transport || 'walk');
    }

    for (const key of [...pieceActors.keys()]) {
      if (!activeKeys.has(key)) removeActor(key);
    }

    mapRef?.triggerRepaint();
  }

  function setLowQuality(low) {
    lowQuality = Boolean(low);
    if (treesTrunkMesh) treesTrunkMesh.visible = !lowQuality;
    if (treesCrownMesh) treesCrownMesh.visible = !lowQuality;
    mapRef?.triggerRepaint();
  }

  // FPS measurement
  let frameCount = 0;
  let lastFpsSample = performance.now();
  let currentFps = 60;

  const layer = {
    id: 'chor-dhara-3d',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      mapRef = map;
      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: !lowQuality,
      });
      renderer.autoClear = false;
    },

    render(gl, matrix) {
      const now = performance.now();
      frameCount++;
      if (now - lastFpsSample >= 1000) {
        currentFps = Math.round((frameCount * 1000) / (now - lastFpsSample));
        window.__CHOR_DHARA_FPS__ = currentFps;
        frameCount = 0;
        lastFpsSample = now;
      }

      let anyAnimating = false;
      for (const actor of pieceActors.values()) {
        const fromSpot = spotMap.get(actor.fromSpotId);
        const toSpot = spotMap.get(actor.toSpotId);
        if (!fromSpot || !toSpot) continue;

        let t = 1;
        if (actor.startTime > 0 && actor.fromSpotId !== actor.toSpotId) {
          t = Math.min(1, (now - actor.startTime) / actor.duration);
          if (t < 1) anyAnimating = true;
        }
        // Smooth ease
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const lng = fromSpot.lng + (toSpot.lng - fromSpot.lng) * ease;
        const lat = fromSpot.lat + (toSpot.lat - fromSpot.lat) * ease;
        const merc = lngLatToMercator(lng, lat, 0);
        const mUnit = merc.meterInMercatorCoordinateUnits();

        const showVehicle = t < 1 && (actor.transport === 'auto' || actor.transport === 'bus');
        actor.mesh.visible = !showVehicle;
        actor.autoMesh.visible = showVehicle && actor.transport === 'auto';
        actor.busMesh.visible = showVehicle && actor.transport === 'bus';

        const activeObj = actor.autoMesh.visible
          ? actor.autoMesh
          : actor.busMesh.visible
            ? actor.busMesh
            : actor.mesh;

        const bob = t < 1 && !showVehicle ? Math.abs(Math.sin(t * Math.PI * 6)) * 5 * mUnit : 0;
        const charScale = mUnit * 1.6;
        activeObj.position.set(merc.x, merc.y, bob);
        activeObj.scale.set(charScale, charScale, charScale);
      }

      camera.projectionMatrix = projMatrix.fromArray(matrix);
      renderer.resetState();
      renderer.render(scene, camera);

      if (anyAnimating) {
        mapRef?.triggerRepaint();
      }
    },
  };

  return {
    layer,
    setState,
    setLowQuality,
    getFps: () => currentFps,
  };
}
