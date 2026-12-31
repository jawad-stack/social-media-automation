function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Build a self-contained Three.js 3D Diorama HTML scene inspired by the cartoon-3d-short skill:
 * - Warm sunlit 3D miniature diorama plaza (cobble base, grass banks, stylized trees, floating dust)
 * - 2D paper-cutout characters (white paperEdge border, warm-grey cut edge, expressive talking poses, cast shadows)
 * - Per-scene interactive 3D hero props (problem monolith, code screens, network crystals, pipeline gears, bar towers)
 * - Overhead diorama macro camera motion + Shorts-safe kinetic captions
 */
export function buildCartoon3dHtml({
  segments = [],
  brandName = 'Jawad Iqbal',
  brandSubtitle = '',
  brandType = 'PERSONAL',
  eyebrow = 'STORYTELLING',
  videoTitle = '',
  subtitle = '',
  totalDurationSec = 45,
  aspectRatio = '9:16',
  threeImportUrl = '/three.module.js',
} = {}) {
  const isLandscape = aspectRatio === '16:9';
  const width = isLandscape ? 1280 : 720;
  const height = isLandscape ? 720 : 1280;
  const safeDuration = Math.max(8, Number(totalDurationSec) || 45);

  const normalizedSegments = segments.map((seg, idx) => ({
    index: idx,
    type: seg.type || (idx === 0 ? 'hook' : idx === segments.length - 1 ? 'outro' : 'scene'),
    badge: seg.eyebrow || seg.title || (idx === 0 ? eyebrow : `SCENE 0${idx}`),
    headline: seg.headline || seg.text || videoTitle || 'Real-World Lesson',
    subtext: seg.subtext || seg.caption || (idx === 0 ? subtitle : ''),
    visualTheme: String(seg.visualTheme || 'ARCHITECTURE_FLOW').toUpperCase(),
    visualAccent: String(seg.visualAccent || 'CYAN').toUpperCase(),
    visualCodeOrStat: seg.visualCodeOrStat || seg.stat || seg.subtext || '',
    start: Number(seg.start ?? 0),
    end: Number(seg.end ?? safeDuration),
    duration: Math.max(1.4, Number(seg.duration ?? 3.5)),
    wordTimings: Array.isArray(seg.wordTimings) ? seg.wordTimings : [],
  }));

  const safeDataJson = JSON.stringify({
    width,
    height,
    isLandscape,
    duration: safeDuration,
    brandName,
    brandSubtitle: brandSubtitle || (brandType === 'COMPANY' ? 'Tech & AI Systems' : 'Senior Full-Stack & AI'),
    segments: normalizedSegments,
  }).replaceAll('</script>', '<\\/script>');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(videoTitle || brandName)} — Cartoon 3D Diorama</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body {
  width: ${width}px;
  height: ${height}px;
  overflow: hidden;
  background: #1b2840;
  font-family: "Plus Jakarta Sans", "Inter", "Segoe UI", "DejaVu Sans", system-ui, sans-serif;
  color: #F8FAFC;
}
#stage {
  position: relative;
  width: ${width}px;
  height: ${height}px;
  overflow: hidden;
}
#gl-canvas {
  position: absolute;
  inset: 0;
  width: ${width}px;
  height: ${height}px;
  display: block;
}
#hud-top {
  position: absolute;
  top: ${isLandscape ? 24 : 88}px;
  left: ${isLandscape ? 36 : 28}px;
  right: ${isLandscape ? 36 : 28}px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
  z-index: 15;
}
.creator-chip {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 7px 14px 7px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(8px);
}
.creator-av {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #10B981;
  color: #052E16;
  font-weight: 900;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.creator-meta b { display: block; font-size: 12px; line-height: 1.1; color: #FFFFFF; }
.creator-meta span { font-size: 10px; color: #CBD5E1; }
.scene-badge {
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.94);
  color: #2A1A2E;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  box-shadow: 0 6px 18px rgba(0,0,0,0.28);
}
#story-banner {
  position: absolute;
  top: ${isLandscape ? 78 : 150}px;
  left: ${isLandscape ? 36 : 28}px;
  right: ${isLandscape ? 380 : 120}px;
  pointer-events: none;
  z-index: 15;
}
#story-headline {
  font-size: ${isLandscape ? 34 : 36}px;
  line-height: 1.08;
  font-weight: 900;
  color: #FFFBEB;
  text-shadow: 0 4px 0 #2A1A2E, 0 8px 20px rgba(0,0,0,0.55);
}
#story-sub {
  margin-top: 8px;
  display: inline-block;
  padding: 6px 12px;
  border-radius: 10px;
  background: rgba(42, 26, 46, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.18);
  font-size: 14px;
  font-weight: 700;
  color: #FDE68A;
}
#caption-wrap {
  position: absolute;
  left: ${isLandscape ? 80 : 48}px;
  right: ${isLandscape ? 80 : 48}px;
  bottom: ${isLandscape ? 34 : 265}px;
  display: flex;
  justify-content: center;
  pointer-events: none;
  z-index: 20;
  opacity: 0;
}
#caption-pill {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 10px;
}
#caption-pill .cw {
  padding: 4px 10px;
  border-radius: 10px;
  background: #0F172A;
  border: 2px solid #2A1A2E;
  font-size: ${isLandscape ? 27 : 31}px;
  line-height: 1.15;
  font-weight: 900;
  text-transform: uppercase;
  color: #FFFFFF;
  text-shadow: 2px 2px 0 #000000;
  box-shadow: 0 4px 0 #000000;
}
#caption-pill .cw.active {
  background: #FACC15;
  color: #1E1B4B;
  text-shadow: none;
  transform: scale(1.1);
}
#progress-bar {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 5px;
  width: 0%;
  background: linear-gradient(90deg, #F59E0B, #38BDF8, #10B981);
  z-index: 30;
}
</style>
</head>
<body>
<div id="stage">
  <canvas id="gl-canvas" width="${width}" height="${height}"></canvas>
  <div id="hud-top">
    <div class="creator-chip">
      <div class="creator-av" id="hud-av">JI</div>
      <div class="creator-meta">
        <b id="hud-name">${escapeHtml(brandName)}</b>
        <span id="hud-sub">${escapeHtml((brandSubtitle || 'Cartoon 3D Story').slice(0, 34))}</span>
      </div>
    </div>
    <div class="scene-badge" id="scene-badge">${escapeHtml(eyebrow)}</div>
  </div>
  <div id="story-banner">
    <h1 id="story-headline">${escapeHtml(videoTitle || brandName)}</h1>
    <div id="story-sub">${escapeHtml(subtitle || '')}</div>
  </div>
  <div id="caption-wrap"><div id="caption-pill"></div></div>
  <div id="progress-bar"></div>
</div>

<script type="module">
import * as THREE from '${threeImportUrl}';

const DATA = ${safeDataJson};
const W = DATA.width;
const H = DATA.height;
const DURATION = DATA.duration;

const badgeEl = document.getElementById('scene-badge');
const headEl = document.getElementById('story-headline');
const subEl = document.getElementById('story-sub');
const capWrap = document.getElementById('caption-wrap');
const capPill = document.getElementById('caption-pill');
const progEl = document.getElementById('progress-bar');
const avEl = document.getElementById('hud-av');
avEl.textContent = (DATA.brandName || 'JI').split(/\\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'JI';

const canvas = document.getElementById('gl-canvas');
let renderer = null;
let webglOk = false;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  webglOk = Boolean(renderer.getContext());
} catch (err) {
  console.error('Cartoon3D WebGLRenderer init error:', err?.message || err);
}
if (renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc4eb);
scene.fog = new THREE.Fog(0xb8d0ec, 14, 42);

const camera = new THREE.PerspectiveCamera(DATA.isLandscape ? 38 : 44, W / H, 0.1, 100);
camera.position.set(0, 4.4, 9.2);

// Warm late-afternoon diorama lighting (inspired by cartoon-3d-short PBR/diorama preset)
const hemi = new THREE.HemisphereLight(0xdcebff, 0x5c4738, 1.05);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffddb0, 2.7);
sun.position.set(7.5, 11.0, 6.5);
sun.castShadow = true;
sun.shadow.mapSize.set(512, 512);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 36;
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
sun.shadow.bias = -0.0008;
scene.add(sun);

const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.85);
rimLight.position.set(-7, 5, -6);
scene.add(rimLight);

// Diorama base slab + textured cobblestone courtyard + grass rim
function makePlazaTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8b28d';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const offset = ((y / 32) % 2) * 16;
    for (let x = -16; x < 528; x += 32) {
      const shade = ((x * 13 + y * 7) % 18) - 9;
      ctx.fillStyle = 'rgb(' + (192 + shade) + ',' + (168 + shade) + ',' + (134 + shade) + ')';
      ctx.fillRect(x + offset + 2, y + 2, 28, 28);
      ctx.strokeStyle = 'rgba(62, 42, 46, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + offset + 2, y + 2, 28, 28);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const groundGroup = new THREE.Group();
scene.add(groundGroup);

const grassDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(11.5, 11.8, 0.8, 48),
  new THREE.MeshStandardMaterial({ color: 0x5c9452, roughness: 0.9 })
);
grassDisc.position.y = -0.45;
grassDisc.receiveShadow = true;
groundGroup.add(grassDisc);

const plaza = new THREE.Mesh(
  new THREE.CylinderGeometry(5.8, 6.0, 0.14, 40),
  new THREE.MeshStandardMaterial({ map: makePlazaTexture(), roughness: 0.86 })
);
plaza.position.y = -0.02;
plaza.receiveShadow = true;
groundGroup.add(plaza);

// Surrounding miniature toy trees & stone pillars
const treePositions = [
  [-6.8, -4.5, 1.15],
  [6.6, -4.8, 1.25],
  [-7.2, 1.6, 0.95],
  [7.1, 1.8, 1.05],
  [-3.8, -6.9, 1.3],
  [4.1, -6.6, 1.1],
];
for (const [tx, tz, sc] of treePositions) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x6d4c3d, roughness: 0.9 })
  );
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.85, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b7d44, roughness: 0.82 })
  );
  crown.position.y = 1.65;
  crown.castShadow = true;
  tree.add(trunk, crown);
  tree.position.set(tx, 0, tz);
  tree.scale.setScalar(sc);
  groundGroup.add(tree);
}

// Low stylized stone parapet arch at back of courtyard
const archGroup = new THREE.Group();
const pillarGeo = new THREE.BoxGeometry(0.75, 2.7, 0.75);
const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd8c8ae, roughness: 0.85 });
const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
leftPillar.position.set(-2.4, 1.35, -5.2);
leftPillar.castShadow = true;
const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
rightPillar.position.set(2.4, 1.35, -5.2);
rightPillar.castShadow = true;
const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.65, 0.9), stoneMat);
lintel.position.set(0, 2.85, -5.2);
lintel.castShadow = true;
archGroup.add(leftPillar, rightPillar, lintel);
groundGroup.add(archGroup);

// Draw 2D cartoon paper-cutout character onto a CanvasTexture with thick white cutout border (paperEdge signature)
function createCutoutCharacter(config) {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 640;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const state = { pose: 'idle', expr: 'neutral', armSwing: 0, bounce: 0 };

  function redraw(tSec, expr, armSwing) {
    ctx.clearRect(0, 0, 420, 640);
    const ink = '#2A1A2E';
    const cx = 210;
    const headBob = Math.sin(tSec * 4.5) * 3;
    const swing = armSwing;

    function drawFigure(strokeColor, strokeExtra) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Legs & boots
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 22 + strokeExtra;
      ctx.beginPath();
      ctx.moveTo(cx - 28, 435);
      ctx.lineTo(cx - 34, 575);
      ctx.moveTo(cx + 28, 435);
      ctx.lineTo(cx + 34, 575);
      ctx.stroke();

      ctx.fillStyle = strokeExtra ? strokeColor : '#1E293B';
      ctx.beginPath();
      ctx.ellipse(cx - 40, 585, 24 + strokeExtra * 0.4, 13 + strokeExtra * 0.3, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40, 585, 24 + strokeExtra * 0.4, 13 + strokeExtra * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Torso hoodie/jacket
      ctx.fillStyle = strokeExtra ? strokeColor : config.shirt;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 10 + strokeExtra;
      ctx.beginPath();
      ctx.roundRect(cx - 62 - strokeExtra * 0.4, 275 + headBob * 0.4 - strokeExtra * 0.4, 124 + strokeExtra * 0.8, 170 + strokeExtra * 0.8, 36);
      ctx.fill();
      if (!strokeExtra) ctx.stroke();

      // Arms (animated gesture)
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 20 + strokeExtra;
      ctx.beginPath();
      ctx.moveTo(cx - 56, 305 + headBob * 0.4);
      ctx.quadraticCurveTo(cx - 108, 345 + swing * 25, cx - 96, 290 - swing * 45);
      ctx.moveTo(cx + 56, 305 + headBob * 0.4);
      ctx.quadraticCurveTo(cx + 114, 345 - swing * 20, cx + 118, 255 + swing * 35);
      ctx.stroke();

      // Hands
      ctx.fillStyle = strokeExtra ? strokeColor : config.skin;
      ctx.beginPath();
      ctx.arc(cx - 96, 290 - swing * 45, 16 + strokeExtra * 0.4, 0, Math.PI * 2);
      ctx.arc(cx + 118, 255 + swing * 35, 16 + strokeExtra * 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Bean Head
      ctx.fillStyle = strokeExtra ? strokeColor : config.skin;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 10 + strokeExtra;
      ctx.beginPath();
      ctx.ellipse(cx, 175 + headBob, 86 + strokeExtra * 0.4, 92 + strokeExtra * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!strokeExtra) ctx.stroke();

      // Cap / Hair silhouette
      ctx.fillStyle = strokeExtra ? strokeColor : config.hat;
      ctx.beginPath();
      ctx.ellipse(cx, 108 + headBob, 88 + strokeExtra * 0.4, 42 + strokeExtra * 0.3, -0.06, Math.PI, Math.PI * 2);
      ctx.fill();
      if (config.hasBrim) {
        ctx.beginPath();
        ctx.roundRect(cx - 10, 102 + headBob, 114 + strokeExtra * 0.4, 22 + strokeExtra * 0.3, 10);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1. Cut-edge outer grey rim + 2. Crisp white paper cutout margin (paperEdge)
    drawFigure('#9CA3AF', 34);
    drawFigure('#FFFFFF', 26);
    drawFigure(ink, 0);

    // Expressive eyes + mouth
    const blink = Math.sin(tSec * 2.1 + config.seed) > 0.96;
    ctx.fillStyle = ink;
    if (blink) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(cx - 38, 172 + headBob);
      ctx.lineTo(cx - 16, 172 + headBob);
      ctx.moveTo(cx + 16, 172 + headBob);
      ctx.lineTo(cx + 38, 172 + headBob);
      ctx.stroke();
    } else {
      const eyeR = expr === 'shocked' ? 11 : 8;
      ctx.beginPath();
      ctx.arc(cx - 28, 172 + headBob, eyeR, 0, Math.PI * 2);
      ctx.arc(cx + 28, 172 + headBob, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx - 25, 169 + headBob, 3.2, 0, Math.PI * 2);
      ctx.arc(cx + 31, 169 + headBob, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth based on expression
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 6;
    ctx.beginPath();
    if (expr === 'shocked') {
      ctx.ellipse(cx, 214 + headBob, 12, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (expr === 'happy') {
      ctx.arc(cx, 202 + headBob, 22, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else {
      ctx.moveTo(cx - 16, 210 + headBob);
      ctx.quadraticCurveTo(cx, 218 + headBob + Math.abs(swing) * 8, cx + 16, 208 + headBob);
      ctx.stroke();
    }

    tex.needsUpdate = true;
  }

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.72,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.65), mat);
  mesh.castShadow = true;
  mesh.position.set(config.x, 1.32, config.z);
  scene.add(mesh);

  return { mesh, redraw, baseX: config.x, baseZ: config.z, state };
}

const leadChar = createCutoutCharacter({
  x: DATA.isLandscape ? -2.35 : -1.28,
  z: 1.05,
  shirt: '#0A66C2',
  skin: '#FCD5B5',
  hat: '#10B981',
  hasBrim: true,
  seed: 0.4,
});

const peerChar = createCutoutCharacter({
  x: DATA.isLandscape ? 2.35 : 1.28,
  z: 0.9,
  shirt: '#F97316',
  skin: '#F7C8A0',
  hat: '#1E293B',
  hasBrim: false,
  seed: 1.7,
});

// Hero 3D center prop stage that morphs cleanly per visualTheme
const propGroup = new THREE.Group();
propGroup.position.set(0, 0, -0.35);
scene.add(propGroup);

// Shared 3D Hero Prop sub-assemblies
const chaosProp = new THREE.Group();
const monolith = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 2.1, 0.7),
  new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })
);
monolith.position.y = 1.05;
monolith.rotation.z = 0.08;
monolith.castShadow = true;
const warnSign = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.48, 0),
  new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45 })
);
warnSign.position.set(0, 2.65, 0);
warnSign.castShadow = true;
chaosProp.add(monolith, warnSign);
propGroup.add(chaosProp);

const terminalProp = new THREE.Group();
const desk = new THREE.Mesh(
  new THREE.BoxGeometry(2.1, 0.9, 1.0),
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
);
desk.position.y = 0.45;
desk.castShadow = true;
const screen = new THREE.Mesh(
  new THREE.BoxGeometry(1.85, 1.15, 0.14),
  new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0284c7, emissiveIntensity: 0.55 })
);
screen.position.set(0, 1.55, -0.1);
screen.castShadow = true;
terminalProp.add(desk, screen);
propGroup.add(terminalProp);

const growthProp = new THREE.Group();
const bars = [0.85, 1.35, 1.95, 2.55].map((h, i) => {
  const b = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, h, 0.46),
    new THREE.MeshStandardMaterial({
      color: i === 3 ? 0x10b981 : 0x38bdf8,
      emissive: i === 3 ? 0x059669 : 0x0369a1,
      emissiveIntensity: 0.25,
    })
  );
  b.position.set(-0.9 + i * 0.6, h / 2, 0);
  b.castShadow = true;
  growthProp.add(b);
  return b;
});
propGroup.add(growthProp);

const networkProp = new THREE.Group();
const coreCrystal = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.75, 0),
  new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x6d28d9, emissiveIntensity: 0.45, roughness: 0.25 })
);
coreCrystal.position.y = 1.65;
coreCrystal.castShadow = true;
networkProp.add(coreCrystal);
const satellites = Array.from({ length: 4 }, (_, i) => {
  const s = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 })
  );
  s.castShadow = true;
  networkProp.add(s);
  return { mesh: s, angle: (i * Math.PI) / 2 };
});
propGroup.add(networkProp);

// Floating sunlight dust motes
const moteCount = 36;
const moteGeo = new THREE.SphereGeometry(0.045, 8, 8);
const moteMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.72 });
const motes = Array.from({ length: moteCount }, (_, i) => {
  const m = new THREE.Mesh(moteGeo, moteMat);
  scene.add(m);
  return {
    mesh: m,
    x: ((i * 1.7) % 10) - 5,
    y: 0.5 + ((i * 0.9) % 4.5),
    z: ((i * 1.3) % 8) - 4,
    phase: i * 0.6,
  };
});

function renderCaptions(tSec, activeSeg) {
  if (!activeSeg || !activeSeg.wordTimings || !activeSeg.wordTimings.length) {
    capWrap.style.opacity = '0';
    return;
  }
  const relMs = (tSec - activeSeg.start) * 1000;
  const words = activeSeg.wordTimings;
  let activeIdx = words.findIndex((w) => {
    const s = w.startMs ?? (w.startSec ?? 0) * 1000;
    const e = w.endMs ?? (w.endSec ?? 0) * 1000;
    return relMs >= s && relMs < e + 130;
  });
  if (activeIdx === -1) {
    activeIdx = words.findLastIndex((w) => relMs >= (w.startMs ?? (w.startSec ?? 0) * 1000));
  }
  if (activeIdx < 0) activeIdx = 0;

  const win = 3;
  const start = Math.floor(activeIdx / win) * win;
  const slice = words.slice(start, start + win);
  if (!slice.length) {
    capWrap.style.opacity = '0';
    return;
  }
  capWrap.style.opacity = '1';
  capPill.innerHTML = slice
    .map((w, i) => {
      const cls = start + i === activeIdx ? 'cw active' : 'cw';
      return '<span class="' + cls + '">' + String(w.word || '').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>';
    })
    .join('');
}

function seekScene(tSec) {
  const seg =
    DATA.segments.find((s) => tSec >= s.start && tSec < s.end) ||
    DATA.segments[DATA.segments.length - 1] ||
    { index: 0, visualTheme: 'ARCHITECTURE_FLOW', start: 0, end: DURATION, duration: DURATION, wordTimings: [] };

  badgeEl.textContent = seg.badge || 'STORY';
  headEl.textContent = seg.headline || '';
  subEl.textContent = seg.subtext || seg.visualCodeOrStat || '';
  subEl.style.display = subEl.textContent ? 'inline-block' : 'none';
  progEl.style.width = (Math.min(1, tSec / DURATION) * 100).toFixed(2) + '%';

  // Camera diorama orbit + tilt
  const segLocalT = Math.max(0, tSec - seg.start);
  const segFrac = Math.min(1, segLocalT / Math.max(0.5, seg.duration));
  const camOrbit = Math.sin(seg.index * 1.15 + segFrac * 0.6) * (DATA.isLandscape ? 1.45 : 0.72);
  const baseZ = DATA.isLandscape ? 7.8 : 9.8;
  const camZoom = (seg.type === 'hook' ? baseZ + 0.5 : baseZ) + Math.cos(seg.index * 0.9) * 0.55;
  camera.position.set(camOrbit, 3.8 + Math.sin(tSec * 0.4) * 0.15, camZoom);
  camera.lookAt(0, 1.35, -0.2);

  // Switch active 3D Hero Prop
  const theme = seg.visualTheme || 'ARCHITECTURE_FLOW';
  chaosProp.visible = theme === 'PROBLEM_CHAOS';
  terminalProp.visible = theme === 'CODE_TERMINAL';
  growthProp.visible = theme === 'GROWTH_METRICS';
  networkProp.visible = !chaosProp.visible && !terminalProp.visible && !growthProp.visible;

  // Animate 3D props continuously
  warnSign.rotation.y = tSec * 2.2;
  warnSign.position.y = 2.6 + Math.sin(tSec * 3.5) * 0.12;
  monolith.rotation.z = Math.sin(tSec * 4) * 0.06;
  screen.material.emissiveIntensity = 0.45 + Math.abs(Math.sin(tSec * 2.5)) * 0.35;
  coreCrystal.rotation.y = tSec * 1.4;
  coreCrystal.position.y = 1.65 + Math.sin(tSec * 2.1) * 0.14;
  satellites.forEach((s, i) => {
    const a = s.angle + tSec * 1.6;
    s.mesh.position.set(Math.cos(a) * 0.92, 1.55 + Math.sin(tSec * 2.6 + i) * 0.22, Math.sin(a) * 0.92);
  });
  bars.forEach((b, i) => {
    const pulse = 0.85 + 0.18 * Math.abs(Math.sin(tSec * 2.2 + i * 0.7));
    b.scale.y = pulse;
  });

  // Animate 2D paper-cutout characters (always alive; quantize Canvas2D texture redraws to ~10 Hz for fast SwiftShader throughput)
  const leadExpr = theme === 'PROBLEM_CHAOS' ? 'shocked' : seg.type === 'outro' ? 'happy' : 'neutral';
  const qStep = Math.floor(tSec * 10);
  if (leadChar.state.lastQ !== qStep || leadChar.state.expr !== leadExpr) {
    leadChar.state.lastQ = qStep;
    leadChar.state.expr = leadExpr;
    const qt = qStep / 10;
    leadChar.redraw(qt, leadExpr, Math.sin(qt * 6.5) * 0.45);
    peerChar.redraw(qt + 0.7, 'happy', Math.cos(qt * 4.2) * 0.35);
  }

  leadChar.mesh.position.y = 1.32 + Math.abs(Math.sin(tSec * 3.2)) * 0.06;
  leadChar.mesh.rotation.y = Math.sin(tSec * 0.9) * 0.08 + 0.16;
  peerChar.mesh.position.y = 1.32 + Math.abs(Math.cos(tSec * 2.9)) * 0.05;
  peerChar.mesh.rotation.y = Math.cos(tSec * 0.8) * 0.08 - 0.18;

  // Sun motes drift
  motes.forEach((m) => {
    m.mesh.position.set(
      m.x + Math.sin(tSec * 0.6 + m.phase) * 0.35,
      ((m.y + tSec * 0.25) % 4.5) + 0.4,
      m.z + Math.cos(tSec * 0.5 + m.phase) * 0.35
    );
  });

  renderCaptions(tSec, seg);
  if (renderer && webglOk) {
    renderer.render(scene, camera);
  }
}

window.CARTOON3D = { seek: seekScene, webglOk };
seekScene(0);
</script>
</body>
</html>`;
}
