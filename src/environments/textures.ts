import * as THREE from 'three';

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface TextureLibrary {
  plasterCream: THREE.CanvasTexture;
  plasterOchre: THREE.CanvasTexture;
  terracotta: THREE.CanvasTexture;
  paving: THREE.CanvasTexture;
  corridorTile: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  woodDark: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  blackboard: THREE.CanvasTexture;
  noticeBoard: THREE.CanvasTexture;
  collegeSign: THREE.CanvasTexture;
  canteenSign: THREE.CanvasTexture;
  roomSign: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  dispose: () => void;
}

export function createTextureLibrary(): TextureLibrary {
  const textures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
  };

  // Cream weathered plaster (typical Indian college walls)
  const plasterCream = track(makePlasterTexture('#e2d5be', '#cbb899', '#8a7a62', 11, 2, 1));
  // Ochre/sandstone plaster accent
  const plasterOchre = track(makePlasterTexture('#cf9e67', '#b8834d', '#6e4c2b', 29, 2, 1));
  // Terracotta dado trim
  const terracotta = track(makePlasterTexture('#8f4632', '#7a3726', '#4d2015', 43, 2, 1));
  // Courtyard concrete pavers
  const paving = track(makePavingTexture(10, 10));
  // Indian college mosaic/terrazzo corridor tiles
  const corridorTile = track(makeTerrazzoTexture(8, 3));
  // Grass lawn
  const grass = track(makeGrassTexture(10, 10));
  // Approach road asphalt
  const asphalt = track(makeAsphaltTexture(6, 4));
  // Dark wooden desks/doors
  const woodDark = track(makeWoodTexture('#5c3c24', '#3f2716'));
  // Tree bark
  const bark = track(makeBarkTexture());
  // Classroom blackboard with chalk formulas
  const blackboard = track(makeBlackboardTexture());
  // Notice board with pinned flyers
  const noticeBoard = track(makeNoticeBoardTexture());
  // Main college gate signage
  const collegeSign = track(
    makeSignTexture(
      'DAY SCHOLAR CAMPUS',
      'INSTITUTE OF ENGINEERING & TECHNOLOGY  •  EST. 1998',
      '#1e2b38',
      '#f1dfb6',
      '#c59a57'
    )
  );
  // Canteen signage
  const canteenSign = track(
    makeSignTexture('CAMPUS CANTEEN', 'CHAI  •  SAMOSA  •  TIFFIN', '#5c281c', '#fbe8c4', '#df9b45')
  );
  // Classroom signage
  const roomSign = track(
    makeSignTexture('ROOM 104 — CSE', 'FIRST YEAR ENGINEERING', '#1f362c', '#ecf2e6', '#86aa92')
  );
  // Pond water texture
  const water = track(makeWaterTexture());

  return {
    plasterCream,
    plasterOchre,
    terracotta,
    paving,
    corridorTile,
    grass,
    asphalt,
    woodDark,
    bark,
    blackboard,
    noticeBoard,
    collegeSign,
    canteenSign,
    roomSign,
    water,
    dispose: () => {
      for (const t of textures) t.dispose();
    }
  };
}

function makePlasterTexture(
  base: string,
  mid: string,
  grime: string,
  seed: number,
  rx: number,
  ry: number
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 512);
  const rand = seededRandom(seed);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle blotches
  for (let i = 0; i < 450; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 44;
    ctx.globalAlpha = 0.04 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? mid : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Monsoon vertical weathering streaks near bottom/top
  for (let i = 0; i < 95; i++) {
    const x = rand() * 512;
    const w = 2 + rand() * 8;
    const h = 60 + rand() * 180;
    const fromTop = rand() > 0.45;
    ctx.globalAlpha = 0.05 + rand() * 0.07;
    ctx.fillStyle = grime;
    ctx.fillRect(x, fromTop ? 0 : 512 - h, w, h);
  }

  // Fine plaster grain
  for (let i = 0; i < 1600; i++) {
    ctx.globalAlpha = 0.045;
    ctx.fillStyle = rand() > 0.5 ? '#2b241d' : '#fff8eb';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  ctx.globalAlpha = 1;

  return configureRepeat(new THREE.CanvasTexture(canvas), rx, ry);
}

function makePavingTexture(rx: number, ry: number): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 512);
  const rand = seededRandom(77);

  ctx.fillStyle = '#999284';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 4;
  const rows = 4;
  const w = 512 / cols;
  const h = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (w * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 148 + Math.floor((rand() - 0.5) * 24);
      const warm = Math.floor((rand() - 0.3) * 14);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.4)}, ${shade - 8})`;
      ctx.fillRect(c * w + offset + 3, r * h + 3, w - 6, h - 6);

      ctx.strokeStyle = 'rgba(255,248,232,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * w + offset + 4, r * h + 4, w - 8, h - 8);
    }
  }

  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(60,52,44,0.08)' : 'rgba(255,250,240,0.07)';
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }

  return configureRepeat(new THREE.CanvasTexture(canvas), rx, ry);
}

function makeTerrazzoTexture(rx: number, ry: number): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 512);
  const rand = seededRandom(123);

  ctx.fillStyle = '#c8c0b0';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle checkerboard classic college mosaic tiles
  const step = 128;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const alt = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = alt ? '#cec6b6' : '#bdb4a2';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  // Terrazzo speckles
  const chips = ['#706a5f', '#946e54', '#e5dfd1', '#4c463d'];
  for (let i = 0; i < 2000; i++) {
    ctx.fillStyle = chips[Math.floor(rand() * chips.length)];
    ctx.globalAlpha = 0.28 + rand() * 0.35;
    ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 2);
  }
  ctx.globalAlpha = 1;

  // Grout lines
  ctx.strokeStyle = '#7c7466';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  return configureRepeat(new THREE.CanvasTexture(canvas), rx, ry);
}

function makeGrassTexture(rx: number, ry: number): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 512);
  const rand = seededRandom(55);

  ctx.fillStyle = '#4e6f38';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 8 + rand() * 32;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(92,126,56,0.18)' : 'rgba(54,78,34,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#6d9146' : '#3a5526';
    ctx.globalAlpha = 0.45;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 5 + rand() * 4);
  }
  ctx.globalAlpha = 1;

  return configureRepeat(new THREE.CanvasTexture(canvas), rx, ry);
}

function makeAsphaltTexture(rx: number, ry: number): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 512);
  const rand = seededRandom(99);
  ctx.fillStyle = '#383a3e';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2800; i++) {
    const v = 45 + Math.floor(rand() * 45);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 2, 2 + rand() * 2);
  }
  return configureRepeat(new THREE.CanvasTexture(canvas), rx, ry);
}

function makeWoodTexture(base: string, grain: string): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  const rand = seededRandom(17);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    ctx.strokeStyle = grain;
    ctx.globalAlpha = 0.14 + rand() * 0.18;
    ctx.lineWidth = 1 + rand() * 3;
    const y = rand() * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (rand() - 0.5) * 14, 170, y + (rand() - 0.5) * 14, 256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return configureRepeat(new THREE.CanvasTexture(canvas), 1, 1);
}

function makeBarkTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  const rand = seededRandom(33);
  ctx.fillStyle = '#4c3a2b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#35271c' : '#654e3a';
    ctx.globalAlpha = 0.35;
    ctx.fillRect(rand() * 256, rand() * 256, 4 + rand() * 8, 28 + rand() * 64);
  }
  ctx.globalAlpha = 1;
  return configureRepeat(new THREE.CanvasTexture(canvas), 1, 2);
}

function makeBlackboardTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 256);
  ctx.fillStyle = '#1b3127';
  ctx.fillRect(0, 0, 512, 256);

  // Dusty chalk smudges
  const rand = seededRandom(201);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = 'rgba(220,232,224,0.03)';
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 256, 12 + rand() * 38, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(235, 240, 232, 0.72)';
  ctx.fillStyle = 'rgba(235, 240, 232, 0.78)';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('ENG. PHYSICS — LECTURE 07', 26, 40);
  ctx.beginPath();
  ctx.moveTo(26, 49);
  ctx.lineTo(310, 49);
  ctx.stroke();

  ctx.font = '16px monospace';
  ctx.fillText('d^2x/dt^2 + w0^2 x = 0', 30, 88);
  ctx.fillText('E(t) = E0 * sin(kx - wt)', 30, 122);
  ctx.fillText('Attendance Mandatory  — 75%', 30, 166);
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = 'rgba(240, 212, 195, 0.65)';
  ctx.fillText('DO NOT STAY AFTER 6:30 PM', 250, 218);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNoticeBoardTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(512, 256);
  ctx.fillStyle = '#8b5e34';
  ctx.fillRect(0, 0, 512, 256);

  const rand = seededRandom(88);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#754b25' : '#a47448';
    ctx.globalAlpha = 0.25;
    ctx.fillRect(rand() * 512, rand() * 256, 3, 3);
  }
  ctx.globalAlpha = 1;

  // Pinned notices
  const notes = [
    { x: 24, y: 24, w: 120, h: 140, c: '#f2ead3', title: 'CIRCULAR' },
    { x: 168, y: 34, w: 130, h: 108, c: '#e8d7c3', title: 'LIBRARY' },
    { x: 326, y: 22, w: 158, h: 130, c: '#e9efd8', title: 'BUS PASS' },
    { x: 185, y: 156, w: 165, h: 78, c: '#f0e2c8', title: 'CURFEW' }
  ];

  notes.forEach((n) => {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(n.x + 4, n.y + 5, n.w, n.h);
    ctx.fillStyle = n.c;
    ctx.fillRect(n.x, n.y, n.w, n.h);
    ctx.fillStyle = '#9e2a2b';
    ctx.beginPath();
    ctx.arc(n.x + n.w * 0.5, n.y + 10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b241d';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(n.title, n.x + 12, n.y + 30);
    ctx.fillStyle = 'rgba(43,36,29,0.5)';
    for (let ly = 44; ly < n.h - 14; ly += 11) {
      ctx.fillRect(n.x + 12, n.y + ly, n.w - 28 - (rand() * 20), 3);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  accent: string
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(1024, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 992, 224);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText(title, 512, 118);

  ctx.fillStyle = accent;
  ctx.font = '600 28px sans-serif';
  ctx.fillText(subtitle, 512, 184);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeWaterTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 256);
  const rand = seededRandom(404);
  ctx.fillStyle = '#244542';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(130,175,165,0.16)' : 'rgba(20,40,38,0.22)';
    ctx.lineWidth = 2;
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 16 + rand() * 38;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.5, y + (rand() - 0.5) * 8, x + w, y);
    ctx.stroke();
  }
  return configureRepeat(new THREE.CanvasTexture(canvas), 2, 2);
}
