import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { formatBps } from '../engine/ip.ts';
import { ActiveTransit, DeviceNode, DeviceType, EngineSnapshot, Link, TraceEvent } from '../engine/model.ts';
import { BUILD_PADS } from '../engine/presets.ts';
import {
  createDeviceBadgeSprite,
  createExpandHandleSprite,
  createLinkStatusSprite,
  createSignTexture,
  createZoneLabelDecal,
} from './textures.ts';

export type ToolMode =
  | 'select'
  | 'wire'
  | 'place-pc'
  | 'place-server'
  | 'place-hub'
  | 'place-switch'
  | 'place-router'
  | 'place-ap'
  | 'place-firewall'
  | 'place-dns'
  | 'place-dhcp';

export type CameraPreset =
  | 'overview'
  | 'quad'
  | 'library'
  | 'core'
  | 'englab'
  | 'dorms'
  | 'datacenter';

export interface SelectionState {
  kind: 'device' | 'link' | 'packet';
  id: string;
  eventId?: string;
}

export interface CampusSceneCallbacks {
  onSelectDevice: (deviceId: string) => void;
  onSelectLink: (linkId: string) => void;
  onSelectPacket: (transit: ActiveTransit) => void;
  onWireComplete: (deviceAId: string, deviceBId: string) => void;
  onPlaceDevice: (type: DeviceType, position: { x: number; y: number; z: number }) => void;
  onMoveDevice?: (deviceId: string, position: { x: number; y: number; z: number }) => void;
  onExpandCampus?: (size: { width: number; depth: number }) => void;
  onClearSelection: () => void;
}

const EXPAND_STEP = 10;
const MAX_HALF_X = 54;
const MAX_HALF_Z = 38;
const GRID_SNAP = 0.8;
const DEFAULT_WIFI_RADIUS = 8.5;

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [0.0, 42.0, 53.0], target: [0.0, 0.2, 0.5] },
  quad: { pos: [-15.0, 14.5, 22.0], target: [-15.0, 0.4, 6.0] },
  library: { pos: [-14.6, 14.5, 10.5], target: [-14.6, 0.4, -6.0] },
  core: { pos: [0.2, 13.5, 15.5], target: [0.0, 0.5, 0.0] },
  englab: { pos: [14.4, 15.5, 17.5], target: [14.4, 0.5, -1.5] },
  dorms: { pos: [-2.2, 14.5, 8.5], target: [-2.2, 0.4, -9.2] },
  datacenter: { pos: [16.5, 14.5, 23.5], target: [16.5, 0.4, 8.0] },
};

const DEVICE_COLORS: Record<DeviceType, string> = {
  pc: '#0d9488',
  server: '#4f46e5',
  hub: '#d97706',
  switch: '#0f766e',
  router: '#2563eb',
  ap: '#0891b2',
  firewall: '#dc2626',
  dns: '#7c3aed',
  dhcp: '#0284c7',
};

const PACKET_COLORS: Record<ActiveTransit['colorTag'], number> = {
  arp: 0xeab308,
  icmp: 0x10b981,
  https: 0x6366f1,
  stream: 0xf97316,
  dns: 0x8b5cf6,
  dhcp: 0x0ea5e9,
};

interface CachedCurve {
  curve: THREE.CatmullRomCurve3;
  link: Link;
  fromWorldA: THREE.Vector3;
  fromWorldB: THREE.Vector3;
}

interface DropPulse {
  mesh: THREE.Mesh;
  ageSec: number;
  maxAgeSec: number;
}

function disposeGroupContents(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m?.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });
  }
}

function formatRouterSubnets(dev: DeviceNode): string {
  const prefixes: string[] = [];
  for (const iface of dev.interfaces) {
    const parts = iface.ip.split('.');
    if (parts.length >= 2) {
      const short = `${parts[0]}.${parts[1]}`;
      if (!prefixes.includes(short)) prefixes.push(short);
    }
  }
  return prefixes.length > 0 ? `L3 · ${prefixes.slice(0, 3).join(' / ')}` : 'L3 Router';
}

function getDeviceBadgeInfo(
  dev: DeviceNode,
  hasUpLink: boolean,
  simpleMode: boolean,
): { subtitle: string; dotHex: string } {
  const accent = DEVICE_COLORS[dev.type] ?? '#475569';
  if (simpleMode) {
    if (!hasUpLink) {
      return { subtitle: 'Unplugged', dotHex: '#dc2626' };
    }
    if ((dev.type === 'pc' || dev.type === 'server') && !dev.interfaces[0]?.ip) {
      return { subtitle: 'Needs IP', dotHex: '#f59e0b' };
    }
    switch (dev.type) {
      case 'router':
        return { subtitle: 'Router', dotHex: '#10b981' };
      case 'switch':
        return { subtitle: 'Switch', dotHex: '#10b981' };
      case 'hub':
        return { subtitle: 'Hub', dotHex: '#f59e0b' };
      case 'ap':
        return { subtitle: 'Wi-Fi', dotHex: '#0891b2' };
      case 'firewall':
        return { subtitle: 'Shield', dotHex: '#dc2626' };
      case 'dns':
        return { subtitle: 'Names', dotHex: '#7c3aed' };
      case 'dhcp':
        return { subtitle: 'IPs', dotHex: '#0284c7' };
      default:
        return { subtitle: 'Ready', dotHex: '#10b981' };
    }
  }

  switch (dev.type) {
    case 'router':
      return { subtitle: formatRouterSubnets(dev), dotHex: accent };
    case 'switch':
      return { subtitle: 'L2 Switch', dotHex: accent };
    case 'hub':
      return { subtitle: 'L1 Hub (floods)', dotHex: accent };
    case 'ap':
      return { subtitle: `Wi-Fi · ${(dev.wifiRadius ?? DEFAULT_WIFI_RADIUS).toFixed(1)}m`, dotHex: accent };
    case 'firewall':
      return { subtitle: 'FW · ACL', dotHex: accent };
    case 'dns':
      return { subtitle: 'DNS · :53', dotHex: accent };
    case 'dhcp':
      return { subtitle: 'DHCP · DORA', dotHex: accent };
    default:
      return {
        subtitle: dev.interfaces[0]
          ? `${dev.interfaces[0].ip}/${dev.interfaces[0].prefixLength}`
          : 'No IP',
        dotHex: accent,
      };
  }
}

function getBadgeHeight(type: DeviceType): number {
  switch (type) {
    case 'server':
      return 2.65;
    case 'dns':
      return 2.52;
    case 'ap':
      return 2.48;
    case 'router':
      return 2.08;
    case 'dhcp':
      return 2.05;
    case 'firewall':
      return 1.92;
    default:
      return 1.55;
  }
}

function makeDeviceMesh(type: DeviceType): THREE.Group {
  const g = new THREE.Group();

  const shadowPad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.25, 0.14, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 }),
  );
  shadowPad.position.y = 0.07;
  shadowPad.receiveShadow = true;
  g.add(shadowPad);

  if (type === 'pc') {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.16, 0.72),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
    );
    desk.position.y = 0.22;
    desk.castShadow = true;
    desk.receiveShadow = true;
    g.add(desk);

    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4 }),
    );
    stand.position.set(0, 0.42, -0.14);
    g.add(stand);

    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.62, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 }),
    );
    monitor.position.set(0, 0.72, -0.18);
    monitor.castShadow = true;
    g.add(monitor);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.48),
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        emissive: 0x0d9488,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      }),
    );
    screen.position.set(0, 0.72, -0.135);
    g.add(screen);

    const kb = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.05, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 }),
    );
    kb.position.set(0, 0.32, 0.16);
    g.add(kb);
  } else if (type === 'server') {
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.8, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.4, metalness: 0.25 }),
    );
    rack.position.y = 1.04;
    rack.castShadow = true;
    rack.receiveShadow = true;
    g.add(rack);

    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.28, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.3 }),
      );
      blade.position.set(0, 0.46 + i * 0.38, 0.48);
      g.add(blade);

      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.06, 0.04),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.9,
        }),
      );
      led.position.set(0.32, 0.46 + i * 0.38, 0.52);
      g.add(led);
    }

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.12, 1.02),
      new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.35 }),
    );
    cap.position.y = 1.98;
    g.add(cap);
  } else if (type === 'hub') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.48, 0.92),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.15 }),
    );
    body.position.y = 0.38;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.87, 0.1, 0.94),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.4 }),
    );
    stripe.position.y = 0.58;
    g.add(stripe);

    for (let i = 0; i < 4; i++) {
      const jack = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.16, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
      );
      jack.position.set(-0.62 + i * 0.41, 0.36, 0.46);
      g.add(jack);
    }
  } else if (type === 'switch') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.5, 0.96),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.25 }),
    );
    body.position.y = 0.39;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.08, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.3 }),
    );
    topPlate.position.y = 0.66;
    g.add(topPlate);

    for (let i = 0; i < 6; i++) {
      const jack = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.16, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
      );
      jack.position.set(-0.78 + i * 0.31, 0.37, 0.48);
      g.add(jack);

      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.05, 0.04),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.8,
        }),
      );
      led.position.set(-0.78 + i * 0.31, 0.5, 0.49);
      g.add(led);
    }
  } else if (type === 'ap') {
    // Sleek white & cyan wireless dome mast
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.62, 0.24, 20),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.4 }),
    );
    plinth.position.y = 0.26;
    plinth.castShadow = true;
    g.add(plinth);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, 1.32, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.18 }),
    );
    mast.position.y = 0.94;
    mast.castShadow = true;
    g.add(mast);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.3 }),
    );
    collar.position.y = 1.48;
    g.add(collar);

    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.62, 0.16, 28),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.1 }),
    );
    dish.position.y = 1.6;
    dish.castShadow = true;
    g.add(dish);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.48,
        roughness: 0.2,
      }),
    );
    dome.position.y = 1.66;
    g.add(dome);

    const pulseHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.05, 10, 32),
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75,
      }),
    );
    pulseHalo.rotation.x = Math.PI / 2;
    pulseHalo.position.y = 1.7;
    g.add(pulseHalo);

    for (const [ax, az] of [
      [-0.45, -0.35],
      [0.45, -0.35],
    ]) {
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.04, 0.56, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }),
      );
      ant.position.set(ax, 1.88, az);
      g.add(ant);
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x0891b2,
          emissiveIntensity: 0.9,
        }),
      );
      tip.position.set(ax, 2.18, az);
      g.add(tip);
    }
  } else if (type === 'firewall') {
    // Crimson-and-slate shield-gate appliance
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.24, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.25 }),
    );
    base.position.y = 0.26;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.3 });
    for (const px of [-0.64, 0.64]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.04, 0.78), pillarMat);
      pillar.position.set(px, 0.86, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      g.add(pillar);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.8),
        new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xb91c1c,
          emissiveIntensity: 0.4,
        }),
      );
      stripe.position.set(px, 1.15, 0);
      g.add(stripe);
    }

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.28, 0.84),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.2 }),
    );
    lintel.position.y = 1.44;
    lintel.castShadow = true;
    g.add(lintel);

    // Glowing translucent inspection barrier pane between the gate pillars
    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.92, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.55,
      }),
    );
    barrier.position.set(0, 0.84, 0);
    g.add(barrier);

    // Raised diamond shield emblem facing forward
    const shield = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef2f2,
        emissive: 0xef4444,
        emissiveIntensity: 0.3,
        roughness: 0.25,
      }),
    );
    shield.scale.set(0.85, 1.15, 0.32);
    shield.position.set(0, 0.92, 0.42);
    g.add(shield);

    const statusBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.07, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xfca5a5,
        emissive: 0xef4444,
        emissiveIntensity: 0.95,
      }),
    );
    statusBar.position.set(0, 1.45, 0.44);
    g.add(statusBar);
  } else if (type === 'dns') {
    // Violet-indigo resolver rack/tower
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.64, 0.78, 1.56, 6),
      new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.36, metalness: 0.25 }),
    );
    tower.position.y = 0.92;
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.68 - i * 0.035, 0.055, 8, 6),
        new THREE.MeshStandardMaterial({
          color: i === 2 ? 0x67e8f9 : 0xa78bfa,
          emissive: i === 2 ? 0x06b6d4 : 0x7c3aed,
          emissiveIntensity: 0.7,
        }),
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.56 + i * 0.4;
      g.add(band);
    }

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.68, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.3 }),
    );
    cap.position.y = 1.78;
    g.add(cap);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 18, 18),
      new THREE.MeshStandardMaterial({
        color: 0xc4b5fd,
        emissive: 0x8b5cf6,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      }),
    );
    orb.position.y = 2.08;
    g.add(orb);
  } else if (type === 'dhcp') {
    // Sky-blue lease cabinet
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 1.38, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.2 }),
    );
    cabinet.position.y = 0.83;
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    g.add(cabinet);

    const face = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 1.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.4 }),
    );
    face.position.set(0, 0.84, 0.45);
    g.add(face);

    for (let i = 0; i < 4; i++) {
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.14, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.3 }),
      );
      slot.position.set(0, 0.48 + i * 0.24, 0.49);
      g.add(slot);

      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.06, 0.04),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.95,
        }),
      );
      led.position.set(0.24, 0.48 + i * 0.24, 0.51);
      g.add(led);
    }

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, 0.16, 1.02),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.32 }),
    );
    cap.position.y = 1.6;
    g.add(cap);
  } else {
    // Router: unmistakable cobalt octagonal beacon tower
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.88, 8),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.25 }),
    );
    base.position.y = 0.58;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.09, 10, 24),
      new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.55,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.06;
    g.add(ring);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3 }),
    );
    cap.position.y = 1.18;
    g.add(cap);

    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x93c5fd, emissiveIntensity: 0.6 }),
    );
    dot.position.y = 1.38;
    g.add(dot);
  }

  return g;
}

function makeWifiCoverageRing(radius: number): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 64),
    new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.04;
  disc.raycast = () => {};
  g.add(disc);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.2, radius - 0.14), radius, 64),
    new THREE.MeshBasicMaterial({
      color: 0x0891b2,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.raycast = () => {};
  g.add(ring);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.5 - 0.04, radius * 0.5 + 0.04, 48),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.045;
  innerRing.raycast = () => {};
  g.add(innerRing);

  return g;
}

export class CampusScene {
  private container: HTMLElement;
  private callbacks: CampusSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private deviceGroup = new THREE.Group();
  private cableGroup = new THREE.Group();
  private trafficGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private padGroup = new THREE.Group();
  private pulseGroup = new THREE.Group();
  private zoneLabelsAdv = new THREE.Group();
  private zoneLabelsSimple = new THREE.Group();
  private boardBaseGroup = new THREE.Group();
  private expandHandleGroup = new THREE.Group();
  private expandHitMeshes: THREE.Object3D[] = [];
  private boardBounds = { minX: -25, maxX: 25, minZ: -15, maxZ: 15 };

  private groundHitPlane: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private deviceMeshes = new Map<string, THREE.Group>();
  private cableCurves = new Map<string, CachedCurve>();
  private cableHitMeshes: THREE.Mesh[] = [];
  private packetMeshes: THREE.Mesh[] = [];
  private pulseRings: DropPulse[] = [];
  private wirePreviewLine: THREE.Line | null = null;
  private ghostMesh: THREE.Group | null = null;
  private ghostType: DeviceType | null = null;

  private lastTopologySig = '';
  private lastSelectionSig = '';
  private lastSeenDropSeq = 0;
  private animPhase = 0;

  private toolMode: ToolMode = 'select';
  private simpleMode = false;
  private hideIpLabels = false;
  private hideZoneSubnets = false;
  private wireStartDeviceId: string | null = null;
  private selection: SelectionState | null = null;

  private cameraLerpTarget: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private resizeObserver: ResizeObserver;
  private pointerDownPos = { x: 0, y: 0 };
  private dragCandidateId: string | null = null;
  private draggingDeviceId: string | null = null;
  private dragLastPos: { x: number; z: number } | null = null;
  private disposed = false;

  // Shared geometries for packet tokens
  private geoArp = new THREE.OctahedronGeometry(0.24, 0);
  private geoIcmp = new THREE.SphereGeometry(0.22, 16, 16);
  private geoHttps = new THREE.BoxGeometry(0.32, 0.28, 0.32);
  private geoStream = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private geoDns = new THREE.OctahedronGeometry(0.26, 0);
  private geoDhcp = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 12);
  private geoPulse = new THREE.RingGeometry(0.2, 0.34, 24);

  constructor(container: HTMLElement, callbacks: CampusSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e8eff7');
    this.scene.fog = new THREE.Fog('#e8eff7', 70, 160);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 240);
    this.camera.position.set(...CAMERA_PRESETS.overview.pos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 85;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.target.set(...CAMERA_PRESETS.overview.target);
    this.controls.addEventListener('start', () => {
      this.cameraLerpTarget = null;
    });

    this.setupLighting();
    this.buildCampusDiorama();
    this.buildPlacementPads();

    this.scene.add(this.boardBaseGroup);
    this.scene.add(this.expandHandleGroup);
    this.scene.add(this.zoneLabelsAdv);
    this.scene.add(this.zoneLabelsSimple);
    this.zoneLabelsSimple.visible = false;

    this.scene.add(this.padGroup);
    this.scene.add(this.deviceGroup);
    this.scene.add(this.cableGroup);
    this.scene.add(this.trafficGroup);
    this.scene.add(this.pulseGroup);
    this.scene.add(this.overlayGroup);

    this.groundHitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(62, 40),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.groundHitPlane.rotation.x = -Math.PI / 2;
    this.groundHitPlane.position.y = 0.02;
    this.scene.add(this.groundHitPlane);
    this.rebuildBoardAndHandles();

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0xd8d2c5, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e8, 1.35);
    sun.position.set(26, 40, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 115;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xc7dcf5, 0.45);
    rim.position.set(-24, 18, -22);
    this.scene.add(rim);
  }

  private getPlaceBounds() {
    return {
      minX: this.boardBounds.minX + 2.4,
      maxX: this.boardBounds.maxX - 2.4,
      minZ: this.boardBounds.minZ + 2.4,
      maxZ: this.boardBounds.maxZ - 2.4,
    };
  }

  private rebuildBoardAndHandles(): void {
    disposeGroupContents(this.boardBaseGroup);
    disposeGroupContents(this.expandHandleGroup);
    this.expandHitMeshes = [];

    const { minX, maxX, minZ, maxZ } = this.boardBounds;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    const lowerFoot = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.8, 0.34, depth + 0.8),
      new THREE.MeshStandardMaterial({ color: 0xb8c5d6, roughness: 0.85 }),
    );
    lowerFoot.position.set(cx, -1.24, cz);
    lowerFoot.receiveShadow = true;
    this.boardBaseGroup.add(lowerFoot);

    const baseRim = new THREE.Mesh(
      new THREE.BoxGeometry(width, 1.05, depth),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 }),
    );
    baseRim.position.set(cx, -0.68, cz);
    baseRim.receiveShadow = true;
    this.boardBaseGroup.add(baseRim);

    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(width - 1.0, 0.32, depth - 1.0),
      new THREE.MeshStandardMaterial({ color: 0xdce8d1, roughness: 0.95 }),
    );
    lawn.position.set(cx, -0.16, cz);
    lawn.receiveShadow = true;
    this.boardBaseGroup.add(lawn);

    // Dynamic rectangular lawn grid covering full expandable field
    const pts: number[] = [];
    const step = 2;
    const gx0 = Math.ceil((minX + 1) / step) * step;
    const gx1 = Math.floor((maxX - 1) / step) * step;
    const gz0 = Math.ceil((minZ + 1) / step) * step;
    const gz1 = Math.floor((maxZ - 1) / step) * step;
    for (let x = gx0; x <= gx1; x += step) pts.push(x, 0.015, minZ + 0.7, x, 0.015, maxZ - 0.7);
    for (let z = gz0; z <= gz1; z += step) pts.push(minX + 0.7, 0.015, z, maxX - 0.7, 0.015, z);
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const grid = new THREE.LineSegments(
      gridGeo,
      new THREE.LineBasicMaterial({ color: 0xc2d1ba, transparent: true, opacity: 0.72 }),
    );
    this.boardBaseGroup.add(grid);

    // Resize ground hit plane for drag & place on expanded campus
    this.groundHitPlane.geometry.dispose();
    this.groundHitPlane.geometry = new THREE.PlaneGeometry(width + 6, depth + 6);
    this.groundHitPlane.position.set(cx, 0.02, cz);
    this.controls.maxDistance = Math.max(85, Math.hypot(width, depth) * 1.35);

    // 4 Edge + 4 Corner clickable "+ Expand" handles outside the rim
    const handles: { dx: -1 | 0 | 1; dz: -1 | 0 | 1; x: number; z: number; label: string }[] = [
      { dx: 0, dz: -1, x: cx, z: minZ - 1.9, label: '+ N' },
      { dx: 0, dz: 1, x: cx, z: maxZ + 1.9, label: '+ S' },
      { dx: 1, dz: 0, x: maxX + 2.0, z: cz, label: '+ E' },
      { dx: -1, dz: 0, x: minX - 2.0, z: cz, label: '+ W' },
      { dx: 1, dz: -1, x: maxX + 1.8, z: minZ - 1.8, label: '+' },
      { dx: -1, dz: -1, x: minX - 1.8, z: minZ - 1.8, label: '+' },
      { dx: 1, dz: 1, x: maxX + 1.8, z: maxZ + 1.8, label: '+' },
      { dx: -1, dz: 1, x: minX - 1.8, z: maxZ + 1.8, label: '+' },
    ];
    for (const h of handles) {
      const canGrowX = h.dx === 0 || (h.dx < 0 ? minX > -MAX_HALF_X : maxX < MAX_HALF_X);
      const canGrowZ = h.dz === 0 || (h.dz < 0 ? minZ > -MAX_HALF_Z : maxZ < MAX_HALF_Z);
      if (!canGrowX && !canGrowZ) continue;
      const sp = createExpandHandleSprite(h.label);
      sp.position.set(h.x, 0.35, h.z);
      sp.userData = { kind: 'expand', dx: h.dx, dz: h.dz };
      this.expandHandleGroup.add(sp);
      this.expandHitMeshes.push(sp);
    }
  }

  private expandBoard(dx: -1 | 0 | 1, dz: -1 | 0 | 1): void {
    const b = this.boardBounds;
    const next = {
      minX: dx < 0 ? Math.max(-MAX_HALF_X, b.minX - EXPAND_STEP) : b.minX,
      maxX: dx > 0 ? Math.min(MAX_HALF_X, b.maxX + EXPAND_STEP) : b.maxX,
      minZ: dz < 0 ? Math.max(-MAX_HALF_Z, b.minZ - EXPAND_STEP) : b.minZ,
      maxZ: dz > 0 ? Math.min(MAX_HALF_Z, b.maxZ + EXPAND_STEP) : b.maxZ,
    };
    if (next.minX === b.minX && next.maxX === b.maxX && next.minZ === b.minZ && next.maxZ === b.maxZ) return;
    this.boardBounds = next;
    this.rebuildBoardAndHandles();
    this.callbacks.onExpandCampus?.({
      width: Math.round(next.maxX - next.minX),
      depth: Math.round(next.maxZ - next.minZ),
    });
  }

  private addZoneFloorLabel(name: string, subnet: string, x: number, z: number): void {
    // Flat horizontal ground-painted decal — NEVER slices into floor or buildings from any angle!
    const adv = createZoneLabelDecal(name, subnet, 6.2, 1.3);
    adv.position.set(x, 0.085, z);
    this.zoneLabelsAdv.add(adv);

    const simple = createZoneLabelDecal(name, undefined, 5.8, 1.15);
    simple.position.set(x, 0.085, z);
    this.zoneLabelsSimple.add(simple);
  }

  private buildCampusDiorama(): void {
    // Base slab, rim, lawn, grid, and + Expand handles are built dynamically by rebuildBoardAndHandles().

    // Helper for flat warm limestone walkways & zone aprons
    const addWalk = (x: number, z: number, w: number, d: number, color = 0xefe9dd, h = 0.06) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
      );
      m.position.set(x, h * 0.5 - 0.015, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };

    // Grand Main Limestone Promenade & Cross Avenues
    addWalk(0, 0, 46.4, 2.6); // East-West spine straight to the ISP Gate
    addWalk(-14.0, 0, 2.4, 18.8); // West Avenue (Library <-> Quad)
    addWalk(14.0, 0.4, 2.4, 19.6); // East Avenue (Eng Lab <-> Data Yard)
    addWalk(0, -0.4, 2.2, 22.8); // Central Spine (Dorms/Lecture <-> Core <-> Wi-Fi Courtyard)

    // Subtle scenic perimeter connectors
    addWalk(-8.0, -8.8, 12.0, 1.5);
    addWalk(7.4, -8.8, 12.4, 1.5);
    addWalk(-8.2, 8.2, 12.4, 1.5);
    addWalk(7.8, 8.2, 13.6, 1.5);

    // Zone Ground Pads
    // 1. Festival Quad (SW)
    addWalk(-15.0, 6.0, 11.2, 7.2, 0xf6e6d5, 0.07);
    // 2. Library (NW)
    addWalk(-14.6, -6.0, 10.8, 6.8, 0xe7ecf2, 0.07);
    // 3. Dormitory Plaza (N-NW)
    addWalk(-2.8, -9.2, 9.8, 5.4, 0xede9fe, 0.07);
    // 4. Wi-Fi Courtyard (South-Center)
    addWalk(-1.0, 8.2, 9.8, 5.4, 0xe0f2fe, 0.07);
    // 5. Eng Lab & Server Annex (East)
    addWalk(14.4, -1.6, 10.8, 10.4, 0xe5ebf2, 0.07);
    // 6. Data Center Yard (East-South)
    addWalk(16.6, 8.0, 9.8, 6.4, 0xe2e8f0, 0.07);

    // 7. Core Router Plaza (Center)
    const corePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.55, 0.13, 40),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.68 }),
    );
    corePlinth.position.set(0, 0.035, 0);
    corePlinth.receiveShadow = true;
    this.scene.add(corePlinth);

    const coreRing = new THREE.Mesh(
      new THREE.RingGeometry(2.58, 2.82, 48),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide }),
    );
    coreRing.rotation.x = -Math.PI / 2;
    coreRing.position.set(0, 0.11, 0);
    this.scene.add(coreRing);

    const coreInner = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 1.84, 40),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd, side: THREE.DoubleSide }),
    );
    coreInner.rotation.x = -Math.PI / 2;
    coreInner.position.set(0, 0.11, 0);
    this.scene.add(coreInner);

    // Decorative miniature architectural landmarks framing the outer perimeter
    this.addFestivalTent(-21.2, 8.8);
    this.addFestivalKiosk(-21.4, 5.1);
    this.addLibraryBuilding(-22.0, -10.0);
    this.addDormitoryHall(-5.6, -12.6);
    this.addLectureAmphitheater(5.4, -12.4);
    this.addEngLabBuilding(20.6, -7.8);
    this.addWifiGazebo(-1.0, 12.2);
    this.addDataCenterAnnex(21.8, 11.2);
    this.addIspGateArch(22.6, 0);

    // Subtle reflection basin flanking the north promenade
    this.addReflectionPool(0.0, -12.7);

    // Low manicured hedges framing landmark plazas
    const hedges: [number, number, number, number][] = [
      [-18.0, -12.6, 3.6, 0.7],
      [-11.2, -12.6, 2.8, 0.7],
      [11.4, -12.6, 3.4, 0.7],
      [16.2, -12.6, 3.0, 0.7],
      [-12.2, 12.6, 4.0, 0.7],
      [7.8, 12.6, 4.2, 0.7],
      [22.6, -3.4, 0.75, 3.2],
      [22.6, 3.4, 0.75, 3.2],
    ];
    for (const [hx, hz, hw, hd] of hedges) {
      this.addHedge(hx, hz, hw, hd);
    }

    // Stylized trees framing the grander campus (varied greens + warm autumn accents)
    const treeCoords: [number, number, number, number][] = [
      [-23.5, -13.1, 0.92, 0x64965b],
      [-23.0, -4.4, 0.92, 0x73a568],
      [-23.2, 0.8, 0.86, 0xd8a35a],
      [-22.8, 12.5, 0.98, 0x6c9a63],
      [-17.2, 12.5, 0.82, 0x7ba86e],
      [-9.2, 12.4, 0.92, 0x6c9a63],
      [-6.8, 12.0, 0.74, 0xd69a5c],
      [4.2, 12.4, 0.95, 0x64965b],
      [11.6, 12.4, 0.84, 0x73a568],
      [14.8, 12.7, 0.9, 0x5f8f58],
      [-15.2, -12.6, 0.88, 0x73a568],
      [-9.8, -12.6, 0.78, 0xd6a45e],
      [9.4, -12.6, 0.96, 0x6c9a63],
      [14.0, -12.6, 0.86, 0x7ba86e],
      [19.2, -12.4, 1.02, 0x5f8f58],
      [23.2, -11.4, 0.85, 0x6c9a63],
      [23.0, -5.2, 0.76, 0xd9a059],
      [23.0, 5.4, 0.88, 0x6c9a63],
      [-20.8, -2.8, 0.72, 0x6c9a63],
      [-20.6, 2.9, 0.74, 0x7ba86e],
      [19.6, 3.0, 0.76, 0x64965b],
      [19.6, -3.2, 0.72, 0x73a568],
      [-8.0, -11.8, 0.68, 0x64965b],
      [2.6, 11.4, 0.7, 0x7ba86e],
    ];
    for (const [tx, tz, s, col] of treeCoords) {
      this.addTree(tx, tz, s, col);
    }

    // Subtle wooden benches along walkways
    const benches: [number, number, number][] = [
      [-6.8, 1.65, 0],
      [6.8, 1.65, 0],
      [-6.8, -1.65, 0],
      [6.8, -1.65, 0],
      [-4.2, 10.6, Math.PI],
      [2.2, 10.6, Math.PI],
      [-15.6, -0.2, Math.PI / 2],
      [12.4, 3.8, -Math.PI / 2],
    ];
    for (const [bx, bz, ry] of benches) {
      this.addBench(bx, bz, ry);
    }

    // Crisp pedestrian lamp posts with warm cream globes
    const lamps: [number, number][] = [
      [-9.8, 1.6],
      [-3.8, 1.6],
      [3.8, 1.6],
      [9.8, 1.6],
      [19.6, 1.6],
      [-19.6, -1.6],
      [-1.5, -5.0],
      [1.5, 4.8],
      [-5.6, 8.2],
      [3.6, 8.2],
    ];
    for (const [lx, lz] of lamps) {
      this.addLampPost(lx, lz);
    }

    // Zone floor labels (flat decals painted cleanly in open pad space!)
    this.addZoneFloorLabel('Festival Quad', '10.10.1.0/24', -15.0, 8.75);
    this.addZoneFloorLabel('Library', '10.10.1.0/24', -14.6, -8.55);
    this.addZoneFloorLabel('Campus Core', 'L3 Router', 0.0, 3.85);
    this.addZoneFloorLabel('Dormitory Hall', '10.30.1.0/24', -2.8, -7.25);
    this.addZoneFloorLabel('Wi-Fi Courtyard', 'Wireless AP', -1.0, 9.85);
    this.addZoneFloorLabel('Eng Lab & Servers', '10.20.1.0/24', 14.4, 2.35);
    this.addZoneFloorLabel('Data Center', 'ACL / Security', 16.6, 10.2);
    this.addZoneFloorLabel('ISP Gate', 'Campus Uplink', 20.0, -2.5);
  }

  private addFestivalTent(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    for (const [px, pz] of [
      [-1.35, -1.1],
      [1.35, -1.1],
      [-1.35, 1.1],
      [1.35, 1.1],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 8), poleMat);
      pole.position.set(px, 0.92, pz);
      pole.castShadow = true;
      g.add(pole);
    }
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.18, 1.4, 4),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.62 }),
    );
    canopy.rotation.y = Math.PI / 4;
    canopy.position.y = 2.48;
    canopy.castShadow = true;
    g.add(canopy);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(3.05, 0.22, 2.55),
      new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.6 }),
    );
    trim.position.y = 1.82;
    g.add(trim);
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 }),
    );
    finial.position.y = 3.24;
    g.add(finial);
    this.scene.add(g);
  }

  private addFestivalKiosk(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.0, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.72 }),
    );
    booth.position.y = 0.5;
    booth.castShadow = true;
    g.add(booth);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.16, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.6 }),
    );
    awning.position.y = 1.22;
    awning.rotation.z = -0.14;
    awning.castShadow = true;
    g.add(awning);
    this.scene.add(g);
  }

  private addLibraryBuilding(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 0.22, 2.9),
      new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 }),
    );
    plinth.position.y = 0.11;
    plinth.receiveShadow = true;
    g.add(plinth);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 2.05, 2.5),
      new THREE.MeshStandardMaterial({ color: 0xb45349, roughness: 0.72 }),
    );
    body.position.y = 1.24;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.95, 1.35, 4),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.06, 1, 0.78);
    roof.position.y = 2.9;
    roof.castShadow = true;
    g.add(roof);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.0, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.25 }),
    );
    glass.position.set(0, 1.22, 1.26);
    g.add(glass);
    // Classical entrance columns
    const colMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.65 });
    for (const cx of [-1.25, 1.25]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.7, 10), colMat);
      col.position.set(cx, 1.05, 1.32);
      col.castShadow = true;
      g.add(col);
    }
    this.scene.add(g);
  }

  private addDormitoryHall(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    // Warm cream & terracotta twin-wing student residence
    const main = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 2.25, 2.0),
      new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.75 }),
    );
    main.position.y = 1.12;
    main.castShadow = true;
    main.receiveShadow = true;
    g.add(main);

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 1.85, 2.45),
      new THREE.MeshStandardMaterial({ color: 0xebe2d0, roughness: 0.76 }),
    );
    wing.position.set(-2.35, 0.92, 0.2);
    wing.castShadow = true;
    g.add(wing);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.85, 1.05, 4),
      new THREE.MeshStandardMaterial({ color: 0xc26d4a, roughness: 0.65 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.06, 1, 0.52);
    roof.position.y = 2.75;
    roof.castShadow = true;
    g.add(roof);

    const wingRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, 0.85, 4),
      new THREE.MeshStandardMaterial({ color: 0xc26d4a, roughness: 0.65 }),
    );
    wingRoof.rotation.y = Math.PI / 4;
    wingRoof.scale.set(0.85, 1, 1.08);
    wingRoof.position.set(-2.35, 2.24, 0.2);
    wingRoof.castShadow = true;
    g.add(wingRoof);

    // Warm sunlit windows grid
    const winMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.25 });
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.06), winMat);
        win.position.set(col * 1.25 + 0.35, 0.88 + row * 0.78, 1.02);
        g.add(win);
      }
    }
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.72, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x5b4a78, roughness: 0.55 }),
    );
    door.position.set(-2.35, 0.36, 1.44);
    g.add(door);

    this.scene.add(g);
  }

  private addLectureAmphitheater(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    // Stepped circular limestone rotunda + copper-teal dome
    const step1 = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.85, 0.34, 28),
      new THREE.MeshStandardMaterial({ color: 0xe7e2d5, roughness: 0.82 }),
    );
    step1.position.y = 0.17;
    step1.receiveShadow = true;
    g.add(step1);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 2.1, 1.65, 24),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62 }),
    );
    drum.position.y = 1.16;
    drum.castShadow = true;
    drum.receiveShadow = true;
    g.add(drum);

    const glassBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.04, 2.04, 0.48, 24),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.22, metalness: 0.2 }),
    );
    glassBand.position.y = 1.38;
    g.add(glassBand);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.02, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x4b8e8d, roughness: 0.48, metalness: 0.18 }),
    );
    dome.position.y = 1.98;
    dome.scale.y = 0.58;
    dome.castShadow = true;
    g.add(dome);

    // Subtle open stepped terrace arc facing south
    const arc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.1, 3.2, 0.16, 20, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({ color: 0xdfd8c8, roughness: 0.88 }),
    );
    arc.position.y = 0.08;
    arc.receiveShadow = true;
    g.add(arc);

    this.scene.add(g);
  }

  private addEngLabBuilding(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 2.55, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.2 }),
    );
    body.position.y = 1.28;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(3.68, 0.52, 2.68),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.3 }),
    );
    band.position.y = 1.65;
    g.add(band);
    const bandLower = new THREE.Mesh(
      new THREE.BoxGeometry(3.66, 0.28, 2.66),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25 }),
    );
    bandLower.position.y = 0.82;
    g.add(bandLower);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(3.78, 0.18, 2.78),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 }),
    );
    top.position.y = 2.6;
    g.add(top);
    // Rooftop comms mast
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 1.05, 8),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4 }),
    );
    mast.position.set(-0.9, 3.18, -0.4);
    g.add(mast);
    this.scene.add(g);
  }

  private addWifiGazebo(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.25, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 }),
    );
    base.position.y = 0.11;
    base.receiveShadow = true;
    g.add(base);

    const colMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.6, 10), colMat);
      col.position.set(Math.cos(a) * 1.55, 1.0, Math.sin(a) * 1.55);
      col.castShadow = true;
      g.add(col);
    }

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.15, 0.95, 6),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4, transparent: true, opacity: 0.92 }),
    );
    roof.position.y = 2.25;
    roof.castShadow = true;
    g.add(roof);

    const spire = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.7 }),
    );
    spire.position.y = 2.8;
    g.add(spire);
    this.scene.add(g);
  }

  private addDataCenterAnnex(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 1.9, 2.7),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.46, metalness: 0.28 }),
    );
    body.position.y = 0.95;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(3.58, 0.16, 2.78),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
    );
    trim.position.y = 1.6;
    g.add(trim);

    // Rooftop cooling chiller units
    for (const cx of [-0.9, 0.9]) {
      const unit = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.42, 0.95),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 }),
      );
      unit.position.set(cx, 2.1, 0);
      unit.castShadow = true;
      g.add(unit);
      const fan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.06, 16),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }),
      );
      fan.position.set(cx, 2.34, 0);
      g.add(fan);
    }

    // Recessed bay doors
    for (const dx of [-0.75, 0.75]) {
      const bay = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 1.0, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }),
      );
      bay.position.set(dx, 0.5, -1.36);
      g.add(bay);
    }
    this.scene.add(g);
  }

  private addIspGateArch(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.3,
      roughness: 0.3,
    });

    // Twin gateway piers flanking the main E-W promenade (z = -1.75 / +1.75)
    for (const pz of [-1.75, 1.75]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.45, 0.95), stoneMat);
      plinth.position.set(0, 0.22, pz);
      plinth.castShadow = true;
      g.add(plinth);

      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.3, 0.72), stoneMat);
      pier.position.set(0, 2.0, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      g.add(pier);

      const fiberStrip = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.6, 0.14), accentMat);
      fiberStrip.position.set(0, 1.85, pz + (pz > 0 ? -0.34 : 0.34));
      g.add(fiberStrip);
    }

    // Overhead gateway beam
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 4.45), stoneMat);
    beam.position.set(0, 3.72, 0);
    beam.castShadow = true;
    g.add(beam);

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 4.72), accentMat);
    topCap.position.set(0, 4.16, 0);
    g.add(topCap);

    // 3D sign plaque facing west (toward the campus) and east
    const signTex = createSignTexture('ISP GATE', '#1e3a8a', '#f8fafc');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signGeo = new THREE.PlaneGeometry(3.2, 0.62);

    const westSign = new THREE.Mesh(signGeo, signMat);
    westSign.position.set(-0.49, 3.72, 0);
    westSign.rotation.y = -Math.PI / 2;
    g.add(westSign);

    const eastSign = new THREE.Mesh(signGeo, signMat);
    eastSign.position.set(0.49, 3.72, 0);
    eastSign.rotation.y = Math.PI / 2;
    g.add(eastSign);

    this.scene.add(g);
  }

  private addReflectionPool(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.2, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.78 }),
    );
    rim.position.y = 0.08;
    rim.receiveShadow = true;
    g.add(rim);
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.12, metalness: 0.25 }),
    );
    water.position.y = 0.16;
    g.add(water);
    this.scene.add(g);
  }

  private addHedge(x: number, z: number, w: number, d: number): void {
    const hedge = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.48, d),
      new THREE.MeshStandardMaterial({ color: 0x5c8b55, roughness: 0.9 }),
    );
    hedge.position.set(x, 0.24, z);
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    this.scene.add(hedge);
  }

  private addTree(x: number, z: number, scale: number, crownColor = 0x6c9a63): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 0.76, 8),
      new THREE.MeshStandardMaterial({ color: 0x7c5a43, roughness: 0.9 }),
    );
    trunk.position.y = 0.38;
    trunk.castShadow = true;
    g.add(trunk);
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({ color: crownColor, roughness: 0.85 }),
    );
    crown.position.y = 1.1;
    crown.castShadow = true;
    g.add(crown);
    this.scene.add(g);
  }

  private addBench(x: number, z: number, rotY = 0): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.08, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xb07d52, roughness: 0.8 }),
    );
    seat.position.y = 0.28;
    seat.castShadow = true;
    g.add(seat);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.24, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x9a6a42, roughness: 0.82 }),
    );
    back.position.set(0, 0.44, -0.14);
    g.add(back);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    for (const lx of [-0.46, 0.46]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.3), legMat);
      leg.position.set(lx, 0.14, 0);
      g.add(leg);
    }
    this.scene.add(g);
  }

  private addLampPost(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 1.55, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.4 }),
    );
    pole.position.y = 0.78;
    pole.castShadow = true;
    g.add(pole);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      }),
    );
    globe.position.y = 1.62;
    g.add(globe);
    this.scene.add(g);
  }

  private buildPlacementPads(): void {
    for (const pad of BUILD_PADS) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.88, 24),
        new THREE.MeshBasicMaterial({
          color: 0x2563eb,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pad.x, 0.06, pad.z);
      this.padGroup.add(ring);
    }
    this.padGroup.visible = false;
  }

  setToolMode(mode: ToolMode): void {
    this.toolMode = mode;
    if (mode !== 'wire') {
      this.clearWirePreview();
    }
    const isPlace = mode.startsWith('place-');
    this.padGroup.visible = isPlace;
    if (!isPlace && this.ghostMesh) {
      this.overlayGroup.remove(this.ghostMesh);
      this.ghostMesh = null;
      this.ghostType = null;
    }
    if (isPlace) {
      const type = mode.replace('place-', '') as DeviceType;
      if (this.ghostType !== type) {
        if (this.ghostMesh) this.overlayGroup.remove(this.ghostMesh);
        this.ghostMesh = makeDeviceMesh(type);
        this.ghostMesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mat = obj.material as THREE.MeshStandardMaterial;
            if (mat && 'transparent' in mat) {
              obj.material = mat.clone();
              (obj.material as THREE.MeshStandardMaterial).transparent = true;
              (obj.material as THREE.MeshStandardMaterial).opacity = 0.52;
            }
          }
        });
        if (type === 'ap') {
          this.ghostMesh.add(makeWifiCoverageRing(DEFAULT_WIFI_RADIUS));
        }
        this.ghostMesh.visible = false;
        this.ghostType = type;
        this.overlayGroup.add(this.ghostMesh);
      }
    }
    this.renderer.domElement.style.cursor =
      mode === 'wire' ? 'crosshair' : isPlace ? 'copy' : 'grab';
  }

  setSelection(selection: SelectionState | null): void {
    this.selection = selection;
  }

  setSimpleMode(simple: boolean): void {
    if (this.simpleMode === simple) return;
    this.simpleMode = simple;
    this.zoneLabelsAdv.visible = !simple && !this.hideZoneSubnets;
    this.zoneLabelsSimple.visible = simple || this.hideZoneSubnets;
    this.lastTopologySig = '';
  }

  setLearnPrivacy(opts: { hideIpLabels: boolean; hideZoneSubnets: boolean }): void {
    if (this.hideIpLabels === opts.hideIpLabels && this.hideZoneSubnets === opts.hideZoneSubnets) return;
    this.hideIpLabels = opts.hideIpLabels;
    this.hideZoneSubnets = opts.hideZoneSubnets;
    this.zoneLabelsAdv.visible = !this.simpleMode && !this.hideZoneSubnets;
    this.zoneLabelsSimple.visible = this.simpleMode || this.hideZoneSubnets;
    this.lastTopologySig = '';
  }

  focusCamera(preset: CameraPreset): void {
    const p = CAMERA_PRESETS[preset];
    this.cameraLerpTarget = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }

  /**
   * Smoothly frames the active exercise's devices so students immediately see
   * what they need to wire or inspect — without locking free camera movement.
   */
  focusOnDevices(devices: DeviceNode[]): void {
    if (devices.length === 0) {
      this.focusCamera('overview');
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const d of devices) {
      if (d.position.x < minX) minX = d.position.x;
      if (d.position.x > maxX) maxX = d.position.x;
      if (d.position.z < minZ) minZ = d.position.z;
      if (d.position.z > maxZ) maxZ = d.position.z;
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const spanX = Math.max(8, maxX - minX + 10);
    const spanZ = Math.max(6, maxZ - minZ + 8);
    // Keep extra breathing margin so devices clear left/right side panels at 1280–1440px
    const dist = Math.max(15, Math.min(62, Math.max(spanX * 1.45, spanZ * 2.1)));
    this.cameraLerpTarget = {
      pos: new THREE.Vector3(cx, dist * 0.62, cz + dist * 0.76),
      target: new THREE.Vector3(cx, 0.35, cz),
    };
  }

  private applyZoomFactor(factor: number, immediate: boolean): void {
    const safeFactor = Math.max(0.5, Math.min(2.0, factor));
    const target = this.cameraLerpTarget && !immediate
      ? this.cameraLerpTarget.target.clone()
      : this.controls.target.clone();
    const basePos = this.cameraLerpTarget && !immediate
      ? this.cameraLerpTarget.pos.clone()
      : this.camera.position.clone();

    const offset = basePos.sub(target);
    const curDist = Math.max(0.01, offset.length());
    const nextDist = Math.max(
      this.controls.minDistance,
      Math.min(this.controls.maxDistance, curDist * safeFactor),
    );
    offset.normalize().multiplyScalar(nextDist);
    const nextPos = target.clone().add(offset);

    if (immediate) {
      this.cameraLerpTarget = null;
      this.camera.position.copy(nextPos);
      this.controls.update();
    } else {
      this.cameraLerpTarget = { pos: nextPos, target };
    }
  }

  zoomBy(factor: number): void {
    this.applyZoomFactor(factor, false);
  }

  private clearWirePreview(): void {
    this.wireStartDeviceId = null;
    if (this.wirePreviewLine) {
      this.overlayGroup.remove(this.wirePreviewLine);
      this.wirePreviewLine.geometry.dispose();
      this.wirePreviewLine = null;
    }
  }

  private getPortWorldPosition(device: DeviceNode, portId: string): THREE.Vector3 {
    const port = device.ports.find((p) => p.id === portId) ?? device.ports[0];
    const off = port?.localOffset ?? { x: 0, y: 0.45, z: 0 };
    return new THREE.Vector3(
      device.position.x + off.x,
      device.position.y + off.y,
      device.position.z + off.z,
    );
  }

  private rebuildTopologyMeshes(snapshot: EngineSnapshot): void {
    disposeGroupContents(this.deviceGroup);
    disposeGroupContents(this.cableGroup);
    this.deviceMeshes.clear();
    this.cableCurves.clear();
    this.cableHitMeshes = [];

    const devMap = new Map(snapshot.topology.devices.map((d) => [d.id, d]));

    // Build device meshes
    for (const dev of snapshot.topology.devices) {
      const group = makeDeviceMesh(dev.type);
      group.position.set(dev.position.x, dev.position.y, dev.position.z);
      group.userData = { kind: 'device', deviceId: dev.id };
      group.traverse((child) => {
        child.userData = { kind: 'device', deviceId: dev.id };
      });

      // Wi-Fi AP translucent ground coverage ring (non-raycastable!)
      if (dev.type === 'ap') {
        const radius = dev.wifiRadius ?? DEFAULT_WIFI_RADIUS;
        group.add(makeWifiCoverageRing(radius));
      }

      const selected =
        (this.selection?.kind === 'device' && this.selection.id === dev.id) ||
        this.wireStartDeviceId === dev.id;

      if (selected) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.22, 1.48, 32),
          new THREE.MeshBasicMaterial({
            color: this.wireStartDeviceId === dev.id ? 0xf59e0b : 0x0ea5e9,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.16;
        ring.raycast = () => {};
        group.add(ring);
      }

      const hasUpLink = snapshot.topology.links.some(
        (l) => l.up && (l.a.deviceId === dev.id || l.b.deviceId === dev.id),
      );
      const cleanBadge = this.simpleMode || this.hideIpLabels;
      const badgeInfo = getDeviceBadgeInfo(dev, hasUpLink, cleanBadge);
      const badge = createDeviceBadgeSprite(
        dev.name,
        badgeInfo.subtitle,
        DEVICE_COLORS[dev.type] ?? '#475569',
        selected,
        { simple: cleanBadge, statusDotHex: badgeInfo.dotHex },
      );
      badge.position.set(0, getBadgeHeight(dev.type), 0);
      badge.userData = { kind: 'device', deviceId: dev.id };
      group.add(badge);

      this.deviceGroup.add(group);
      this.deviceMeshes.set(dev.id, group);
    }

    // Build physical cable & wireless link layer
    const metricsMap = new Map(snapshot.metrics.links.map((m) => [m.linkId, m]));
    for (const link of snapshot.topology.links) {
      const devA = devMap.get(link.a.deviceId);
      const devB = devMap.get(link.b.deviceId);
      if (!devA || !devB) continue;

      const portA = devA.ports.find((p) => p.id === link.a.portId);
      const portB = devB.ports.find((p) => p.id === link.b.portId);
      const isWireless =
        portA?.kind === 'wifi' ||
        portB?.kind === 'wifi' ||
        link.a.portId.toLowerCase().includes('wlan') ||
        link.b.portId.toLowerCase().includes('wlan');

      const pA = this.getPortWorldPosition(devA, link.a.portId);
      const pB = this.getPortWorldPosition(devB, link.b.portId);
      const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
      const dist = pA.distanceTo(pB);
      mid.y = isWireless
        ? Math.max(pA.y, pB.y) + Math.min(2.2, dist * 0.16 + 0.65)
        : Math.max(0.18, Math.min(pA.y, pB.y) - Math.min(0.45, dist * 0.03) + 0.15);

      const ctrl1 = new THREE.Vector3().lerpVectors(pA, mid, 0.5);
      const ctrl2 = new THREE.Vector3().lerpVectors(mid, pB, 0.5);
      const curve = new THREE.CatmullRomCurve3([pA, ctrl1, mid, ctrl2, pB]);

      this.cableCurves.set(link.id, { curve, link, fromWorldA: pA, fromWorldB: pB });

      const lm = metricsMap.get(link.id);
      const isSelected = this.selection?.kind === 'link' && this.selection.id === link.id;
      const bwMbps = link.bandwidthBps / 1_000_000;
      const radius = bwMbps >= 100 ? 0.08 : bwMbps >= 10 ? 0.06 : bwMbps >= 5 ? 0.05 : 0.036;

      if (!link.up) {
        const mat = new THREE.LineDashedMaterial({
          color: 0xdc2626,
          dashSize: 0.42,
          gapSize: 0.28,
        });
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
        const line = new THREE.Line(geo, mat);
        line.computeLineDistances();
        this.cableGroup.add(line);

        const cutSprite = createLinkStatusSprite(
          this.simpleMode ? 'BROKEN' : 'CUT · DOWN',
          '#dc2626',
        );
        cutSprite.position.copy(mid).add(new THREE.Vector3(0, 0.58, 0));
        this.cableGroup.add(cutSprite);
      } else if (isWireless) {
        const mat = new THREE.LineDashedMaterial({
          color: isSelected ? 0x0284c7 : 0x06b6d4,
          dashSize: 0.34,
          gapSize: 0.24,
        });
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
        const line = new THREE.Line(geo, mat);
        line.computeLineDistances();
        this.cableGroup.add(line);

        if (isSelected || !this.simpleMode) {
          const apDev = devA.type === 'ap' ? devA : devB.type === 'ap' ? devB : null;
          const outOfRange =
            apDev &&
            Math.hypot(devA.position.x - devB.position.x, devA.position.z - devB.position.z) >
              (apDev.wifiRadius ?? DEFAULT_WIFI_RADIUS);
          const tag = outOfRange
            ? 'OUT OF RANGE'
            : this.simpleMode
              ? 'Wi-Fi'
              : `Wi-Fi · ${formatBps(link.bandwidthBps)}`;
          const bg = outOfRange ? '#dc2626' : isSelected ? '#0f172a' : '#0891b2';
          const badge = createLinkStatusSprite(tag, bg);
          badge.position.copy(mid).add(new THREE.Vector3(0, 0.45, 0));
          this.cableGroup.add(badge);
        }
      } else {
        const util = lm?.utilizationRatio ?? 0;
        const color =
          util > 0.85
            ? 0xea580c
            : util > 0.45
              ? 0xd97706
              : link.cableKind === 'fiber'
                ? 0x2563eb
                : 0x0f766e;

        const tubeGeo = new THREE.TubeGeometry(curve, 28, radius, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.45,
          metalness: 0.15,
          emissive: util > 0.7 ? color : 0x000000,
          emissiveIntensity: util > 0.7 ? 0.35 : 0,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        tube.castShadow = true;
        this.cableGroup.add(tube);

        if (isSelected) {
          const halo = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 28, radius + 0.06, 8, false),
            new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.42 }),
          );
          this.cableGroup.add(halo);
        }

        if (isSelected || bwMbps <= 10) {
          const tag = this.simpleMode
            ? util > 0.75
              ? 'CROWDED'
              : bwMbps <= 1
                ? 'SLOW LINK'
                : 'FAST LINK'
            : `${formatBps(link.bandwidthBps)}${util > 0.75 ? ' · BUSY' : ''}`;
          const bg = util > 0.75 ? '#c2410c' : isSelected ? '#0f172a' : '#334155';
          const badge = createLinkStatusSprite(tag, bg);
          badge.position.copy(mid).add(new THREE.Vector3(0, 0.45, 0));
          this.cableGroup.add(badge);
        }
      }

      // Generous invisible click tube so cables & wireless links are easy to select
      const hitMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 18, 0.28, 6, false),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitMesh.userData = { kind: 'link', linkId: link.id };
      this.cableGroup.add(hitMesh);
      this.cableHitMeshes.push(hitMesh);
    }
  }

  private spawnDropPulse(ev: TraceEvent, snapshot: EngineSnapshot): void {
    const dev = snapshot.topology.devices.find((d) => d.id === ev.deviceId);
    if (!dev) return;
    let pos = new THREE.Vector3(dev.position.x, dev.position.y + 0.85, dev.position.z);
    if (ev.linkId) {
      const c = this.cableCurves.get(ev.linkId);
      if (c) pos = c.curve.getPoint(0.5).add(new THREE.Vector3(0, 0.22, 0));
    }
    const mesh = new THREE.Mesh(
      this.geoPulse,
      new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.copy(pos);
    mesh.rotation.x = -Math.PI / 2;
    this.pulseGroup.add(mesh);
    this.pulseRings.push({ mesh, ageSec: 0, maxAgeSec: 0.7 });
  }

  render(
    snapshot: EngineSnapshot,
    speed: number,
    paused: boolean,
    realDeltaSec: number,
    simpleMode?: boolean,
  ): void {
    if (this.disposed) return;

    if (typeof simpleMode === 'boolean') {
      this.setSimpleMode(simpleMode);
    }

    this.animPhase += realDeltaSec * (paused ? 0 : Math.min(2, speed));

    // Smooth camera preset & zoomBy transitions
    if (this.cameraLerpTarget) {
      const t = Math.min(1, realDeltaSec * 5.8);
      this.camera.position.lerp(this.cameraLerpTarget.pos, t);
      this.controls.target.lerp(this.cameraLerpTarget.target, t);
      if (
        this.camera.position.distanceTo(this.cameraLerpTarget.pos) < 0.05 &&
        this.controls.target.distanceTo(this.cameraLerpTarget.target) < 0.05
      ) {
        this.cameraLerpTarget = null;
      }
    }
    this.controls.update();

    // Detect topology/selection/mode/utilization-bucket change for cable/device rebuild
    const selSig = `${this.selection?.kind ?? ''}:${this.selection?.id ?? ''}:${this.wireStartDeviceId ?? ''}:${this.simpleMode ? 1 : 0}`;
    const topoSig = [
      snapshot.topology.devices
        .map(
          (d) =>
            `${d.id}:${d.name}@${d.position.x},${d.position.z}:${d.interfaces[0]?.ip ?? ''}:${d.interfaces.length}:${d.wifiRadius ?? ''}`,
        )
        .join('|'),
      snapshot.topology.links
        .map((l) => {
          const lm = snapshot.metrics.links.find((m) => m.linkId === l.id);
          const uBucket = Math.floor((lm?.utilizationRatio ?? 0) * 4);
          return `${l.id}:${l.a.deviceId}.${l.a.portId}-${l.b.deviceId}.${l.b.portId}:${l.up ? 1 : 0}:${l.bandwidthBps}:${uBucket}`;
        })
        .join('|'),
    ].join('##');

    if (topoSig !== this.lastTopologySig || selSig !== this.lastSelectionSig) {
      this.lastTopologySig = topoSig;
      this.lastSelectionSig = selSig;
      this.rebuildTopologyMeshes(snapshot);
    }

    // Spawn drop pulses for newly recorded packet drops (skipping silent L2 filters)
    for (const ev of snapshot.recentTrace) {
      if (ev.seq <= this.lastSeenDropSeq) continue;
      if (
        (ev.kind === 'DROPPED' && ev.dropReason !== 'WRONG_L2_DEST') ||
        ev.kind === 'ACL_BLOCKED'
      ) {
        this.spawnDropPulse(ev, snapshot);
      }
    }
    if (snapshot.recentTrace.length > 0) {
      const last = snapshot.recentTrace[snapshot.recentTrace.length - 1];
      if (last.seq > this.lastSeenDropSeq) this.lastSeenDropSeq = last.seq;
    } else {
      this.lastSeenDropSeq = 0;
    }

    // Update drop pulses
    for (let i = this.pulseRings.length - 1; i >= 0; i--) {
      const p = this.pulseRings[i];
      p.ageSec += realDeltaSec;
      const frac = p.ageSec / p.maxAgeSec;
      if (frac >= 1) {
        this.pulseGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.pulseRings.splice(i, 1);
      } else {
        p.mesh.scale.setScalar(1 + frac * 3.8);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - frac);
      }
    }

    this.updateTrafficOverlay(snapshot, speed, paused);
    this.renderer.render(this.scene, this.camera);
  }

  private updateTrafficOverlay(snapshot: EngineSnapshot, speed: number, paused: boolean): void {
    while (this.trafficGroup.children.length > 0) {
      const child = this.trafficGroup.children[0];
      this.trafficGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        const mat = child.material as THREE.Material;
        mat.dispose();
        // Dispose temporary lock-dot sphere geometry (shared geos stay alive!)
        if (
          child.geometry !== this.geoArp &&
          child.geometry !== this.geoIcmp &&
          child.geometry !== this.geoHttps &&
          child.geometry !== this.geoStream &&
          child.geometry !== this.geoDns &&
          child.geometry !== this.geoDhcp
        ) {
          child.geometry.dispose();
        }
      }
    }
    this.packetMeshes = [];

    const showAggregatePulses = !paused && speed >= 1;

    if (showAggregatePulses) {
      for (const lm of snapshot.metrics.links) {
        if (!lm.up) continue;
        const cached = this.cableCurves.get(lm.linkId);
        if (!cached) continue;
        const activeCount = snapshot.activeTransits.filter((t) => t.linkId === lm.linkId).length;
        const load = Math.max(lm.utilizationRatio, activeCount > 0 ? 0.3 : 0);
        if (load <= 0.01) continue;

        const beads = lm.utilizationRatio > 0.65 ? 5 : 3;
        const color = lm.utilizationRatio > 0.75 ? 0xf97316 : 0x10b981;
        for (let i = 0; i < beads; i++) {
          const t = (this.animPhase * (0.55 + lm.utilizationRatio * 0.9) + i / beads) % 1;
          const pos = cached.curve.getPoint(t);
          const mesh = new THREE.Mesh(this.geoStream, new THREE.MeshBasicMaterial({ color }));
          mesh.position.copy(pos).add(new THREE.Vector3(0, 0.16, 0));
          mesh.scale.setScalar(lm.utilizationRatio > 0.65 ? 0.95 : 0.75);
          this.trafficGroup.add(mesh);
        }
      }
    }

    const maxTokens = showAggregatePulses ? 24 : 72;
    const nowMs = snapshot.virtualTimeMs;
    const prioritized = [...snapshot.activeTransits].sort((a, b) => {
      const rank = (t: ActiveTransit) => (t.protocol === 'UDP_STREAM' ? 1 : 0);
      return rank(a) - rank(b);
    });

    const visible = prioritized.slice(0, maxTokens);
    for (const tr of visible) {
      const cached = this.cableCurves.get(tr.linkId);
      if (!cached) continue;
      const span = Math.max(0.01, tr.arriveTimeMs - tr.departTimeMs);
      const frac = Math.max(0, Math.min(1, (nowMs - tr.departTimeMs) / span));
      const isForward = tr.fromDeviceId === cached.link.a.deviceId;
      const curveT = isForward ? frac : 1 - frac;
      const pos = cached.curve.getPoint(curveT);

      const geo =
        tr.colorTag === 'arp'
          ? this.geoArp
          : tr.colorTag === 'icmp'
            ? this.geoIcmp
            : tr.colorTag === 'https'
              ? this.geoHttps
              : tr.colorTag === 'dns'
                ? this.geoDns
                : tr.colorTag === 'dhcp'
                  ? this.geoDhcp
                  : this.geoStream;

      const pktColor = PACKET_COLORS[tr.colorTag] ?? 0x64748b;
      const isSelected =
        this.selection?.kind === 'packet' && this.selection.id === tr.packetId;

      const mat = new THREE.MeshStandardMaterial({
        color: pktColor,
        emissive: pktColor,
        emissiveIntensity: isSelected ? 0.9 : 0.42,
        roughness: 0.25,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos).add(new THREE.Vector3(0, 0.28, 0));
      mesh.scale.setScalar(isSelected ? 1.55 : showAggregatePulses ? 1.0 : 1.18);
      mesh.rotation.y = nowMs * 0.008;
      mesh.userData = { kind: 'packet', transit: tr };
      this.trafficGroup.add(mesh);
      this.packetMeshes.push(mesh);

      if (tr.isEncryptedTeachingModel) {
        const lockDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xfde047 }),
        );
        lockDot.position.copy(mesh.position).add(new THREE.Vector3(0, 0.25, 0));
        this.trafficGroup.add(lockDot);
      }
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false, capture: true });
    dom.addEventListener('contextmenu', this.handleContextMenu);
  }

  private updatePointer(ev: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handleWheel = (ev: WheelEvent): void => {
    // macOS trackpad pinch-to-zoom reports ctrlKey === true on wheel events
    if (!ev.ctrlKey) return;
    ev.preventDefault();
    ev.stopPropagation();
    const rawFactor = Math.exp(ev.deltaY * 0.01);
    const factor = Math.max(0.75, Math.min(1.35, rawFactor));
    this.applyZoomFactor(factor, true);
  };

  private handleContextMenu = (ev: MouseEvent): void => {
    if (this.toolMode === 'wire' && this.wireStartDeviceId) {
      ev.preventDefault();
      this.clearWirePreview();
    }
  };

  private handlePointerDown = (ev: PointerEvent): void => {
    this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
    this.dragCandidateId = null;
    this.draggingDeviceId = null;
    this.dragLastPos = null;
    if (ev.button === 0 && this.toolMode === 'select') {
      this.updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const devHits = this.raycaster.intersectObjects(Array.from(this.deviceMeshes.values()), true);
      if (devHits.length > 0) {
        const devId = devHits[0].object.userData?.deviceId as string | undefined;
        if (devId) {
          this.dragCandidateId = devId;
        }
      }
    }
  };

  private handlePointerMove = (ev: PointerEvent): void => {
    this.updatePointer(ev);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Drag-to-move 3D device when in Select mode
    if (this.dragCandidateId && this.toolMode === 'select') {
      const moved = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
      if (moved > 6 && !this.draggingDeviceId) {
        this.draggingDeviceId = this.dragCandidateId;
        this.controls.enabled = false;
        this.renderer.domElement.style.cursor = 'grabbing';
        this.padGroup.visible = true;
      }
      if (this.draggingDeviceId) {
        const hits = this.raycaster.intersectObject(this.groundHitPlane, false);
        if (hits.length > 0) {
          const p = hits[0].point;
          const pb = this.getPlaceBounds();
          const sx = Math.max(
            pb.minX,
            Math.min(pb.maxX, Math.round(p.x / GRID_SNAP) * GRID_SNAP),
          );
          const sz = Math.max(
            pb.minZ,
            Math.min(pb.maxZ, Math.round(p.z / GRID_SNAP) * GRID_SNAP),
          );
          if (!this.dragLastPos || this.dragLastPos.x !== sx || this.dragLastPos.z !== sz) {
            this.dragLastPos = { x: sx, z: sz };
            const g = this.deviceMeshes.get(this.draggingDeviceId);
            if (g) g.position.set(sx, 0, sz);
            this.callbacks.onMoveDevice?.(this.draggingDeviceId, { x: sx, y: 0, z: sz });
          }
        }
        return;
      }
    }

    // Update ghost device preview when in placement mode
    if (this.toolMode.startsWith('place-') && this.ghostMesh) {
      const hits = this.raycaster.intersectObject(this.groundHitPlane, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        const pb = this.getPlaceBounds();
        const sx = Math.max(
          pb.minX,
          Math.min(pb.maxX, Math.round(p.x / GRID_SNAP) * GRID_SNAP),
        );
        const sz = Math.max(
          pb.minZ,
          Math.min(pb.maxZ, Math.round(p.z / GRID_SNAP) * GRID_SNAP),
        );
        this.ghostMesh.position.set(sx, 0, sz);
        this.ghostMesh.visible = true;
      }
      return;
    }

    // Update rubber-band wire preview
    if (this.toolMode === 'wire' && this.wireStartDeviceId) {
      const startGroup = this.deviceMeshes.get(this.wireStartDeviceId);
      if (!startGroup) return;
      const startPt = startGroup.position.clone().add(new THREE.Vector3(0, 0.7, 0));
      let endPt: THREE.Vector3 | null = null;
      const devHits = this.raycaster.intersectObjects(Array.from(this.deviceMeshes.values()), true);
      if (devHits.length > 0) {
        const targetId = devHits[0].object.userData?.deviceId as string | undefined;
        const targetG = targetId ? this.deviceMeshes.get(targetId) : undefined;
        if (targetG) endPt = targetG.position.clone().add(new THREE.Vector3(0, 0.7, 0));
      }
      if (!endPt) {
        const gHits = this.raycaster.intersectObject(this.groundHitPlane, false);
        if (gHits.length > 0) endPt = gHits[0].point.clone().add(new THREE.Vector3(0, 0.4, 0));
      }
      if (endPt) {
        const mid = new THREE.Vector3().addVectors(startPt, endPt).multiplyScalar(0.5);
        mid.y += 1.05;
        const pts = new THREE.QuadraticBezierCurve3(startPt, mid, endPt).getPoints(24);
        if (!this.wirePreviewLine) {
          this.wirePreviewLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 0.35, gapSize: 0.2 }),
          );
          this.wirePreviewLine.computeLineDistances();
          this.overlayGroup.add(this.wirePreviewLine);
        } else {
          this.wirePreviewLine.geometry.setFromPoints(pts);
          this.wirePreviewLine.computeLineDistances();
        }
      }
    }
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    if (ev.button !== 0) return; // Ignore right/middle clicks (contextmenu cancels active wire)

    // Finish drag-to-move device
    if (this.draggingDeviceId) {
      const finishedId = this.draggingDeviceId;
      this.draggingDeviceId = null;
      this.dragCandidateId = null;
      this.dragLastPos = null;
      this.controls.enabled = true;
      this.padGroup.visible = this.toolMode.startsWith('place-');
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onSelectDevice(finishedId);
      return;
    }
    this.dragCandidateId = null;

    const moved = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
    if (moved > 6) return; // Ignore orbit drags

    this.updatePointer(ev);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Placement click
    if (this.toolMode.startsWith('place-')) {
      const hits = this.raycaster.intersectObject(this.groundHitPlane, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        const pb = this.getPlaceBounds();
        const x = Math.max(
          pb.minX,
          Math.min(pb.maxX, Math.round(p.x / GRID_SNAP) * GRID_SNAP),
        );
        const z = Math.max(
          pb.minZ,
          Math.min(pb.maxZ, Math.round(p.z / GRID_SNAP) * GRID_SNAP),
        );
        const type = this.toolMode.replace('place-', '') as DeviceType;
        this.callbacks.onPlaceDevice(type, { x, y: 0, z });
      }
      return;
    }

    // Check clickable packets first (only when in select mode)
    if (this.toolMode === 'select' && this.packetMeshes.length > 0) {
      const pktHits = this.raycaster.intersectObjects(this.packetMeshes, false);
      if (pktHits.length > 0) {
        const transit = pktHits[0].object.userData?.transit as ActiveTransit | undefined;
        if (transit) {
          this.callbacks.onSelectPacket(transit);
          return;
        }
      }
    }

    // Check clickable edge/corner "+ Expand Campus" handles
    if (this.expandHitMeshes.length > 0) {
      const expHits = this.raycaster.intersectObjects(this.expandHitMeshes, false);
      if (expHits.length > 0) {
        const d = expHits[0].object.userData as { dx: -1 | 0 | 1; dz: -1 | 0 | 1 };
        this.expandBoard(d.dx, d.dz);
        return;
      }
    }

    // Check devices
    const devHits = this.raycaster.intersectObjects(Array.from(this.deviceMeshes.values()), true);
    if (devHits.length > 0) {
      const devId = devHits[0].object.userData?.deviceId as string | undefined;
      if (devId) {
        if (this.toolMode === 'wire') {
          if (!this.wireStartDeviceId) {
            this.wireStartDeviceId = devId;
            this.callbacks.onSelectDevice(devId);
          } else if (this.wireStartDeviceId === devId) {
            this.clearWirePreview();
          } else {
            // Sticky Wire Mode: complete link, clear rubber-band, stay in 'wire' mode!
            const first = this.wireStartDeviceId;
            this.clearWirePreview();
            this.callbacks.onWireComplete(first, devId);
          }
        } else {
          this.callbacks.onSelectDevice(devId);
        }
        return;
      }
    }

    // Check cables & wireless links
    if (this.toolMode === 'select') {
      const cableHits = this.raycaster.intersectObjects(this.cableHitMeshes, false);
      if (cableHits.length > 0) {
        const linkId = cableHits[0].object.userData?.linkId as string | undefined;
        if (linkId) {
          this.callbacks.onSelectLink(linkId);
          return;
        }
      }
    }

    if (this.toolMode === 'wire') {
      this.clearWirePreview();
    } else {
      this.callbacks.onClearSelection();
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    // Keep the horizontal field of view wide enough for both endpoints on phones.
    this.camera.zoom = Math.min(1, this.camera.aspect / 1.25);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel, { capture: true });
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    disposeGroupContents(this.deviceGroup);
    disposeGroupContents(this.cableGroup);
    this.geoArp.dispose();
    this.geoIcmp.dispose();
    this.geoHttps.dispose();
    this.geoStream.dispose();
    this.geoDns.dispose();
    this.geoDhcp.dispose();
    this.geoPulse.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
