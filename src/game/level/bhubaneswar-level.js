// Compact, explorable 3D Bhubaneswar-inspired neighbourhood (96m x 96m).
// Shared by Three.js + Rapier client and Node.js + Colyseus authoritative server.

export const LEVEL_DATA = {
  version: '3.0.0',
  bounds: { minX: -48, maxX: 48, minZ: -48, maxZ: 48 },

  spawns: {
    chor: { x: 0, y: 0.9, z: -34 },
    police: [
      { x: -24, y: 0.9, z: 32 },
      { x: 0, y: 0.9, z: 34 },
      { x: 24, y: 0.9, z: 32 },
    ],
  },

  // Solid AABB boxes: { id, x, y, z, w, h, d, color, kind }
  // y is center height (so ground-resting box of height h has y = h / 2).
  solids: [
    // Perimeter boundary walls
    { id: 'wall_n', x: 0, y: 2.5, z: -48.5, w: 98, h: 5, d: 1, color: 0x172b4b, kind: 'boundary' },
    { id: 'wall_s', x: 0, y: 2.5, z: 48.5, w: 98, h: 5, d: 1, color: 0x172b4b, kind: 'boundary' },
    { id: 'wall_w', x: -48.5, y: 2.5, z: 0, w: 1, h: 5, d: 98, color: 0x172b4b, kind: 'boundary' },
    { id: 'wall_e', x: 48.5, y: 2.5, z: 0, w: 1, h: 5, d: 98, color: 0x172b4b, kind: 'boundary' },

    // North Bhubaneswar Temple Courtyard (Sikhara landmark + side mandapas)
    { id: 'temple_base', x: 0, y: 2.2, z: -26, w: 10, h: 4.4, d: 8, color: 0x9a5b32, kind: 'temple' },
    { id: 'temple_mid', x: 0, y: 6.0, z: -26, w: 6.5, h: 3.6, d: 6.5, color: 0xb86f3e, kind: 'temple' },
    { id: 'temple_top', x: 0, y: 9.2, z: -26, w: 3.4, h: 3.2, d: 3.4, color: 0xd98a4e, kind: 'temple' },

    // Northwest Urban Block (separated by alleys for multiple escape loops)
    { id: 'blk_nw_1', x: -28, y: 4.0, z: -26, w: 12, h: 8, d: 10, color: 0x1e3557, kind: 'building' },
    { id: 'blk_nw_2', x: -16, y: 3.0, z: -18, w: 7, h: 6, d: 8, color: 0x243e66, kind: 'building' },
    { id: 'blk_nw_3', x: -34, y: 3.5, z: -10, w: 8, h: 7, d: 10, color: 0x1a2e4d, kind: 'building' },

    // Northeast Urban Block (Market & shops)
    { id: 'blk_ne_1', x: 28, y: 4.2, z: -26, w: 12, h: 8.4, d: 10, color: 0x1e3557, kind: 'building' },
    { id: 'blk_ne_2', x: 16, y: 3.2, z: -18, w: 7, h: 6.4, d: 8, color: 0x26416b, kind: 'building' },
    { id: 'blk_ne_3', x: 34, y: 3.5, z: -10, w: 8, h: 7, d: 10, color: 0x1a2e4d, kind: 'building' },

    // Central Ekamra Park & Low Cover Obstacles (vaultable/crouchable cover + loops)
    { id: 'park_pavilion', x: 0, y: 1.6, z: 0, w: 5, h: 3.2, d: 5, color: 0x2b4a78, kind: 'obstacle' },
    { id: 'park_wall_w', x: -10, y: 0.75, z: 0, w: 2, h: 1.5, d: 7, color: 0x3b5984, kind: 'wall' },
    { id: 'park_wall_e', x: 10, y: 0.75, z: 0, w: 2, h: 1.5, d: 7, color: 0x3b5984, kind: 'wall' },
    { id: 'park_bench_n', x: 0, y: 0.55, z: -10, w: 6, h: 1.1, d: 1.6, color: 0x7c5338, kind: 'bench' },
    { id: 'park_bench_s', x: 0, y: 0.55, z: 10, w: 6, h: 1.1, d: 1.6, color: 0x7c5338, kind: 'bench' },

    // Southwest Residential & Courtyard
    { id: 'blk_sw_1', x: -28, y: 3.8, z: 18, w: 11, h: 7.6, d: 9, color: 0x1e3557, kind: 'building' },
    { id: 'blk_sw_2', x: -15, y: 2.8, z: 14, w: 6, h: 5.6, d: 7, color: 0x253f68, kind: 'building' },
    { id: 'alley_crate_w', x: -22, y: 0.65, z: 4, w: 2.4, h: 1.3, d: 2.4, color: 0xc27d38, kind: 'obstacle' },

    // Southeast Residential & Courtyard
    { id: 'blk_se_1', x: 28, y: 3.8, z: 18, w: 11, h: 7.6, d: 9, color: 0x1e3557, kind: 'building' },
    { id: 'blk_se_2', x: 15, y: 2.8, z: 14, w: 6, h: 5.6, d: 7, color: 0x253f68, kind: 'building' },
    { id: 'alley_crate_e', x: 22, y: 0.65, z: 4, w: 2.4, h: 1.3, d: 2.4, color: 0xc27d38, kind: 'obstacle' },

    // Elevated Platform & Low Jump Blocks near South Plaza
    { id: 'plat_s_w', x: -12, y: 0.6, z: 28, w: 5, h: 1.2, d: 5, color: 0x334e78, kind: 'obstacle' },
    { id: 'plat_s_e', x: 12, y: 0.6, z: 28, w: 5, h: 1.2, d: 5, color: 0x334e78, kind: 'obstacle' },
  ],

  // Visual roads & park zones (non-solid ground markings)
  roads: [
    { x: 0, z: 0, w: 8, d: 94, color: 0x141d30 }, // North-South Jan Path
    { x: 0, z: -20, w: 94, d: 7, color: 0x141d30 }, // North Market Street
    { x: 0, z: 22, w: 94, d: 7, color: 0x141d30 }, // South Station Road
  ],

  parks: [
    { x: 0, z: 0, w: 24, d: 24, color: 0x11362a }, // Central Ekamra Park
  ],

  // Decorative instanced trees (with small trunk collision optional or placed along park edges)
  trees: [
    { x: -11, z: -11 }, { x: 11, z: -11 }, { x: -11, z: 11 }, { x: 11, z: 11 },
    { x: -38, z: -34 }, { x: 38, z: -34 }, { x: -38, z: 34 }, { x: 38, z: 34 },
    { x: -20, z: -36 }, { x: 20, z: -36 }, { x: -40, z: 2 }, { x: 40, z: 2 },
  ],

  // Glowing street lamps along avenues
  lamps: [
    { x: -5, z: -32 }, { x: 5, z: -32 },
    { x: -5, z: -12 }, { x: 5, z: -12 },
    { x: -5, z: 12 }, { x: 5, z: 12 },
    { x: -5, z: 32 }, { x: 5, z: 32 },
    { x: -24, z: -16 }, { x: 24, z: -16 },
    { x: -24, z: 18 }, { x: 24, z: 18 },
  ],
};
