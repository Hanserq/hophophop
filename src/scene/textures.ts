import * as THREE from 'three';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createDeviceBadgeSprite(
  title: string,
  subtitle: string,
  accentHex: string,
  selected = false,
  options?: { simple?: boolean; statusDotHex?: string },
): THREE.Sprite {
  const simple = Boolean(options?.simple);
  const canvas = document.createElement('canvas');
  const w = simple ? 356 : 384;
  const h = simple ? 104 : 112;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle drop shadow
  ctx.shadowColor = 'rgba(15, 23, 42, 0.2)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  // Pill background
  ctx.fillStyle = selected ? '#0f172a' : 'rgba(255, 255, 255, 0.95)';
  roundRect(ctx, 14, 12, w - 28, h - 24, 24);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = selected ? 5 : 3;
  ctx.strokeStyle = selected ? accentHex : 'rgba(15, 23, 42, 0.14)';
  ctx.stroke();

  if (simple) {
    // Calm status dot + large projector-readable device name + 1-word status
    const dotHex = options?.statusDotHex ?? accentHex;
    ctx.beginPath();
    ctx.arc(46, h / 2, 11, 0, Math.PI * 2);
    ctx.fillStyle = dotHex;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = selected ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.9)';
    ctx.stroke();

    ctx.fillStyle = selected ? '#f8fafc' : '#0f172a';
    ctx.font = '700 29px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 72, subtitle ? 40 : h / 2, w - 98);

    if (subtitle) {
      ctx.fillStyle = selected ? '#cbd5e1' : dotHex;
      ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
      ctx.fillText(subtitle, 72, 69, w - 98);
    }
  } else {
    // Left color bar
    ctx.fillStyle = accentHex;
    roundRect(ctx, 26, 26, 12, h - 52, 6);
    ctx.fill();

    // Title
    ctx.fillStyle = selected ? '#f8fafc' : '#0f172a';
    ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 52, subtitle ? 44 : 56, w - 78);

    if (subtitle) {
      ctx.fillStyle = selected ? '#cbd5e1' : '#475569';
      ctx.font = '600 22px "SF Mono", "JetBrains Mono", Menlo, monospace';
      ctx.fillText(subtitle, 52, 74, w - 78);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(simple ? 2.85 : 2.95, simple ? 0.83 : 0.86, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export function createZoneLabelDecal(
  text: string,
  sub?: string,
  widthWorld = 6.2,
  depthWorld = 1.25,
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 200;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(24, 24, 27, 0.08)';
  roundRect(ctx, 24, 16, 976, 168, 30);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#27272a';
  ctx.font = '800 56px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(text.toUpperCase(), 512, sub ? 78 : 102, 920);

  if (sub) {
    ctx.fillStyle = '#52525b';
    ctx.font = '600 38px "SF Mono", "JetBrains Mono", Menlo, monospace';
    ctx.fillText(sub, 512, 138, 920);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthWorld, depthWorld), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 3;
  return mesh;
}

export function createExpandHandleSprite(label = '+'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  roundRect(ctx, 8, 12, 144, 72, 36);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#18181b';
  ctx.stroke();

  ctx.fillStyle = '#18181b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label, 80, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 1.44, 1);
  sprite.renderOrder = 18;
  return sprite;
}

export function createZoneLabelSprite(text: string, sub?: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  roundRect(ctx, 20, 12, 472, 72, 18);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#334155';
  ctx.font = '800 28px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(text.toUpperCase(), 256, sub ? 37 : 49);

  if (sub) {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 20px "SF Mono", Menlo, monospace';
    ctx.fillText(sub, 256, 65);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.8, 0.9, 1);
  sprite.renderOrder = 2;
  return sprite;
}

export function createLinkStatusSprite(text: string, bgHex: string, fgHex = '#ffffff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = bgHex;
  roundRect(ctx, 8, 8, 240, 48, 24);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.48, 1);
  sprite.renderOrder = 22;
  return sprite;
}

export function createSignTexture(
  text: string,
  bgHex = '#1e3a8a',
  fgHex = '#f8fafc',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
