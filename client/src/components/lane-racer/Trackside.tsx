import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { LaneRacerController3D } from '@/lib/laneRacerController3d';
import type { CircuitSetting } from './atmosphere';

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Repeatable silhouettes and spectator colours across restarts.
function variation(n: number) {
  const x = Math.sin(n * 78.233 + 1.4) * 43758.5453;
  return x - Math.floor(x);
}

function skyline(ctx: CanvasRenderingContext2D, setting: CircuitSetting) {
  for (let x = 0; x < 3072;) {
    const width = 14 + Math.floor(variation(x) * 36);
    const height = (25 + variation(x + 4) ** 2 * 108) * Math.min(1, Math.abs(x - 1536) / 105);
    const top = 310 - height;
    ctx.fillStyle = setting.night ? '#111633' : '#455674';
    ctx.fillRect(x, top, width, height);
    ctx.fillRect(x + width / 3, top - 6, width / 3, 6);
    ctx.fillStyle = setting.night ? setting.accent : '#a6c5db';
    ctx.fillRect(x, top, width, 2);
    if (height > 85) ctx.fillRect(x + width / 2, top - 21, 1.5, 20);
    ctx.fillStyle = setting.night ? '#ffe8a5' : '#9ebcd1';
    for (let y = top + 6; y < 308; y += 6) {
      for (let col = 3; col < width - 3; col += 5) {
        if (variation(x + col + y * 11) < 0.45) ctx.fillRect(x + col, y, 2.5, 2);
      }
    }
    x += width + 2;
  }
}

/** A single distant panorama. Keep the vanishing point clear of high contrast. */
function makeSky(setting: CircuitSetting) {
  const { sky: palette, landscape, night } = setting;
  return paint(3072, 384, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 305);
    sky.addColorStop(0.25, palette.high);
    sky.addColorStop(0.73, palette.low);
    sky.addColorStop(1, palette.horizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 3072, 384);
    const sunX = night ? 1380 : 1704;
    const sunY = night ? 182 : 234;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 170);
    glow.addColorStop(0, '#fffdf2');
    glow.addColorStop(night ? 0.055 : 0.135, '#fff4d6');
    glow.addColorStop(night ? 0.06 : 0.14, night ? '#a0bbff44' : '#ffbf6699');
    glow.addColorStop(1, night ? '#a0bbff00' : '#ffdf9d00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 3072, 384);

    const ridges = setting.floodlit ? ['#9f6278', '#694671', '#393056'] : ['#b1c4cf', '#8caabd', '#64869b'];
    if (landscape === 'city') {
      skyline(ctx, setting);
    } else ridges.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 384);
      for (let x = 0; x <= 3072; x += 6) {
        const ridge = Math.sin(x * (0.013 + i * 0.006)) * 15 + Math.cos(x * 0.031 + i) * 8
          + Math.sin(x * 0.066 + i) * 6 + Math.sin(x * 0.31) * 2;
        const valley = Math.min(1, Math.abs(x - 1536) / 200);
        const dunes = 32 + 16 * Math.sin(x / 65 + i * 2);
        const peaks = (landscape === 'pines' ? 88 : 50) + ridge;
        ctx.lineTo(x, 302 - ((landscape === 'desert' ? dunes : peaks) - i * 12) * valley);
      }
      ctx.lineTo(3072, 384);
      ctx.fill();
    });
    const haze = ctx.createLinearGradient(0, 256, 0, 310);
    haze.addColorStop(0, `${palette.fog}00`);
    haze.addColorStop(1, palette.fog);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 250, 3072, 134);
  });
}

const WALL_TILE = 24;
const WALL_LENGTH = WALL_TILE * 9;

/** Paint the mesh, catch fence uprights and crash barrier into one repeat.
 * Two draw calls for the entire straight, regardless of the post count. */
function makeBarrier({ accent, floodlit }: CircuitSetting) {
  const texture = paint(2048, 208, ctx => {
    ctx.fillStyle = '#23384a33';
    ctx.fillRect(0, 0, 2048, 134);
    ctx.fillStyle = '#142c3a66';
    for (let x = 0; x < 2048; x += 8) ctx.fillRect(x, 0, 1, 134);
    for (let y = 0; y < 134; y += 8) ctx.fillRect(0, y, 2048, 1);
    ctx.fillStyle = '#344658';
    for (let x = 0; x < 2048; x += 256) ctx.fillRect(x, 0, 6, 134);
    ctx.fillRect(0, 0, 2048, 4);
    ctx.fillRect(0, 66, 2048, 2);
    ctx.fillStyle = '#192938';
    ctx.fillRect(0, 134, 2048, 74);
    ctx.fillStyle = '#f5f5ed';
    ctx.fillRect(0, 134, 2048, 5);
    ctx.fillRect(0, 139, 1024, 56);
    ctx.fillStyle = accent;
    for (let x = 0; x < 1024; x += 256) ctx.fillRect(x, 139, 128, 56);
    if (floodlit) ctx.fillRect(1024, 138, 1024, 5);
    for (let x = 1450; x < 1610; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 148);
      ctx.lineTo(x + 21, 148);
      ctx.lineTo(x + 42, 167);
      ctx.lineTo(x + 21, 186);
      ctx.lineTo(x, 186);
      ctx.lineTo(x + 21, 167);
      ctx.fill();
    }
    ctx.fillStyle = '#0a121b';
    ctx.fillRect(0, 195, 2048, 13);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = WALL_LENGTH / WALL_TILE;
  texture.anisotropy = 4;
  return texture;
}

const STAND_TILE = 96;
const STAND_LENGTH = STAND_TILE * 3;
const STAND_ATLAS_WIDTH = 2048;
const SEAT_START = 36;
const SEAT_WIDTH = 1024;
const STAND_OFFSETS = [12, 52];
const STAND_FRONT = 10;
const STAND_BACK = 15;
const FIRST_ROW = 2;
const LAST_ROW = 6.45;
const STAND_BASE = -0.1;

/** One bank of seats, a roof with projecting trusses and a gap to see the landscape.
 * All rows and spectators are baked at setup, not individual scene objects. */
function makeGrandstand({ accent, floodlit }: CircuitSetting) {
  const seats = paint(STAND_ATLAS_WIDTH, 192, ctx => {
    ctx.fillStyle = '#1b2434';
    ctx.fillRect(SEAT_START, 47, SEAT_WIDTH, 145);
    ctx.fillStyle = '#354251';
    for (let x = SEAT_START; x < SEAT_START + SEAT_WIDTH; x += 128) ctx.fillRect(x, 20, 6, 32);
    const shirts = ['#263344', '#f5efe3', '#fc464c', '#328ac8', '#febd37', accent];
    for (let row = 0; row < 12; row++) {
      const y = 50 + row * 8;
      ctx.fillStyle = '#51586a';
      ctx.fillRect(SEAT_START, y + 6, SEAT_WIDTH, 2);
      for (let i = 0; i < SEAT_WIDTH / 8; i++) {
        const x = SEAT_START + i * 8;
        if (i % 16 === 0) {
          ctx.fillStyle = '#b2bbc4';
          ctx.fillRect(x, y + 3, 8, 4);
          continue;
        }
        const v = variation(row * 128 + i);
        ctx.fillStyle = shirts[Math.floor(v * shirts.length)];
        ctx.fillRect(x, y + 1, 7, 5);
        ctx.fillStyle = v > 0.4 ? '#dbab87' : '#855746';
        ctx.fillRect(x + 1, y - 3, 4, 4);
      }
    }
    const shade = ctx.createLinearGradient(0, 45, 0, 151);
    shade.addColorStop(0, '#0c1325ae');
    shade.addColorStop(1, '#0c13254a');
    ctx.fillStyle = shade;
    ctx.fillRect(SEAT_START, 45, SEAT_WIDTH, 106);
    ctx.fillStyle = accent;
    ctx.fillRect(SEAT_START, 151, SEAT_WIDTH, 6);
    for (let x = 0; x < 1024; x += 128) {
      ctx.fillStyle = '#252e43';
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x + 68, 5);
      ctx.lineTo(x + 137, 26);
      ctx.lineTo(x + 128, 40);
      ctx.lineTo(x + 10, 40);
      ctx.fill();
      ctx.fillStyle = '#cedbe5';
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x + 68, 5);
      ctx.lineTo(x + 137, 26);
      ctx.fill();
      ctx.fillStyle = floodlit ? '#fffbd6' : accent;
      ctx.fillRect(x + 5, 26, 128, 3);
    }
  });
  seats.wrapS = THREE.RepeatWrapping;
  seats.repeat.x = STAND_LENGTH / STAND_TILE;
  seats.anisotropy = 4;
  return seats;
}

/** Fold the atlas along the roof lip, canopy, back wall and seat rake.
 * The crowd recedes from the fence, while the roof projects over it. */
function standGeometry(side: number) {
  const profile = [
    // Texture row, height above the road, distance from centreline
    [0, 8.4, 9.5], [29, 7.5, 9.5], [40, 7.1, STAND_BACK],
    [47, LAST_ROW, STAND_BACK], [151, FIRST_ROW, STAND_FRONT], [192, STAND_BASE, STAND_FRONT],
  ];
  const geometry = new THREE.PlaneGeometry(STAND_LENGTH, 1, 1, profile.length - 1);
  const { position, uv } = geometry.attributes;
  profile.forEach(([pixel, height, distance], row) => {
    for (const vertex of [row * 2, row * 2 + 1]) {
      position.setY(vertex, height);
      position.setZ(vertex, side * distance);
      uv.setY(vertex, 1 - pixel / 192);
    }
  });
  return geometry;
}

/** Close the exposed ends of the seating banks. Only half of each atlas
 * repeat contains seats, so leave the gaps between grandstands open. */
function standEndWalls(accent: string) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const trim = new THREE.Color(accent);
  const top = new THREE.Color('#47566c');
  const base = new THREE.Color('#1b2434');

  STAND_OFFSETS.forEach((offset, i) => {
    const side = i === 0 ? -1 : 1;
    for (let tile = 0; tile < STAND_LENGTH; tile += STAND_TILE) {
      for (const edge of [SEAT_START, SEAT_START + SEAT_WIDTH]) {
        const z = offset - tile - STAND_TILE * edge / STAND_ATLAS_WIDTH;
        const first = positions.length / 3;
        for (const [distance, height] of [[STAND_FRONT, FIRST_ROW], [STAND_BACK, LAST_ROW]]) {
          const x = side * distance;
          positions.push(x, STAND_BASE, z, x, height - 0.28, z, x, height - 0.28, z, x, height, z);
          for (const color of [base, top, trim, trim]) colors.push(color.r, color.g, color.b);
        }
        for (const n of [first, first + 2]) {
          indices.push(n, n + 1, n + 4, n + 1, n + 5, n + 4);
        }
      }
    }
  });
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  walls.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  walls.setIndex(indices);
  return walls;
}

/** Silhouettes face the approaching car. Each repeating row costs a single draw. */
function makeScenery(kind: 'pines' | 'palms' | 'lights') {
  return paint(256, 384, ctx => {
    if (kind === 'lights') {
      ctx.fillStyle = '#33374a';
      ctx.fillRect(124, 72, 8, 312);
      ctx.fillRect(68, 38, 120, 42);
      ctx.save();
      ctx.translate(0, 29);
      ctx.scale(1, 0.5);
      const bloom = ctx.createRadialGradient(128, 58, 8, 128, 58, 105);
      bloom.addColorStop(0, '#fffde8f0');
      bloom.addColorStop(1, '#c4e6ff00');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, 256, 180);
      ctx.restore();
      ctx.fillStyle = '#fffef0';
      for (let x = 73; x < 182; x += 16) ctx.fillRect(x, 43, 13, 32);
    } else if (kind === 'pines') {
      ctx.fillStyle = '#42392e';
      ctx.fillRect(119, 285, 18, 99);
      for (let j = 0; j < 7; j++) {
        ctx.fillStyle = j % 2 ? '#164437' : '#245a43';
        const y = 8 + j * 35;
        ctx.beginPath();
        ctx.moveTo(128, y);
        ctx.lineTo(96 - j * 13, y + 110);
        ctx.lineTo(160 + j * 13, y + 110);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#513745';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(110, 384);
      ctx.quadraticCurveTo(145, 210, 128, 96);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i % 2 ? '#164439' : '#236451';
        const x = 128 + 120 * Math.cos(i * 2.4);
        const y = 100 + 65 * Math.sin(i * 2.4);
        ctx.beginPath();
        ctx.moveTo(128, 100);
        ctx.quadraticCurveTo(x, y - 57, x, y + 30);
        ctx.quadraticCurveTo(x, y - 20, 128, 100);
        ctx.fill();
      }
    }
  });
}

function SceneryRow({ kind, controller }: {
  kind: Parameters<typeof makeScenery>[0];
  controller: LaneRacerController3D;
}) {
  const map = useMemo(() => makeScenery(kind), [kind]);
  const row = useRef<THREE.InstancedMesh>(null);
  const spacing = kind === 'lights' ? 24 : kind === 'palms' ? 13 : 4;
  // Wrap an entire pattern, so differently sized trees don't pop at the seam.
  const pattern = kind === 'lights' ? 1 : 8;
  const count = Math.ceil(180 / spacing) + pattern;
  useEffect(() => () => map.dispose(), [map]);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count * 2; i++) {
      const side = i % 2 ? 1 : -1;
      const light = kind === 'lights';
      const v = variation(i % (pattern * 2));
      const h = light ? 6.6 : 6 + v * 5;
      const z = -(count - 1 - Math.floor(i / 2)) * spacing;
      matrix.makeScale(h * 2 / 3, h, 1).setPosition(side * (light ? 7.5 : 14 + v * 3), h / 2, z);
      row.current!.setMatrixAt(i, matrix);
    }
    row.current!.instanceMatrix.needsUpdate = true;
  }, [kind, count, spacing]);
  useFrame(() => {
    if (row.current) row.current.position.z = controller.renderState.worldScrollZ % (spacing * pattern);
  });
  return (
    <instancedMesh ref={row} args={[undefined, undefined, count * 2]} renderOrder={kind === 'lights' ? -1 : -3}>
      <planeGeometry />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

export function Trackside({ controller, setting }: { controller: LaneRacerController3D; setting: CircuitSetting }) {
  const sky = useMemo(() => makeSky(setting), [setting]);
  const barrier = useMemo(() => makeBarrier(setting), [setting]);
  const stand = useMemo(() => makeGrandstand(setting), [setting]);
  const decks = useMemo(() => [-1, 1].map(standGeometry), []);
  const endWalls = useMemo(() => standEndWalls(setting.accent), [setting.accent]);
  const aspect = useThree(({ size }) => size.width / Math.max(1, size.height));
  const walls = useRef<THREE.Group>(null);
  const stands = useRef<THREE.Group>(null);
  useEffect(() => () => decks.forEach(deck => deck.dispose()), [decks]);
  useEffect(() => () => endWalls.dispose(), [endWalls]);
  useEffect(() => () => {
    sky.dispose();
    barrier.dispose();
    stand.dispose();
  }, [sky, barrier, stand]);
  useFrame(() => {
    if (walls.current) walls.current.position.z = controller.renderState.worldScrollZ % WALL_TILE;
    if (stands.current) stands.current.position.z = controller.renderState.worldScrollZ % STAND_TILE;
  });
  return (
    <>
      <mesh position={[0, 24, -180]} scale-x={Math.max(1, aspect / 2.8)}>
        <planeGeometry args={[576, 72]} />
        <meshBasicMaterial map={sky} fog={false} toneMapped={false} />
      </mesh>
      {setting.landscape === 'pines' && <SceneryRow kind="pines" controller={controller} />}
      {(setting.landscape === 'palms' || setting.landscape === 'desert') && <SceneryRow kind="palms" controller={controller} />}
      {setting.floodlit && <SceneryRow kind="lights" controller={controller} />}
      <group ref={stands}>
        <mesh geometry={endWalls}>
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {decks.map((deck, i) => (
          <mesh key={i} geometry={deck} renderOrder={-2} rotation-y={Math.PI / 2} position-z={STAND_OFFSETS[i] - STAND_LENGTH / 2}>
            <meshBasicMaterial map={stand} side={THREE.DoubleSide} transparent depthWrite={false} forceSinglePass toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={walls}>
        {[-1, 1].map(side => (
          <mesh key={side} rotation-y={Math.PI / 2} position={[side * 6.9, 1.14, 12 - WALL_LENGTH / 2]}>
            <planeGeometry args={[WALL_LENGTH, 2.44]} />
            <meshBasicMaterial map={barrier} side={THREE.DoubleSide} transparent forceSinglePass toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}

export function ContactShadow() {
  const shadow = useMemo(() => paint(128, 128, ctx => {
    const fade = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    fade.addColorStop(0, '#000000e0');
    fade.addColorStop(0.62, '#00000099');
    fade.addColorStop(1, '#00000000');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 128, 128);
  }), []);
  useEffect(() => () => shadow.dispose(), [shadow]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.045, 0.05]} renderOrder={2}>
      <planeGeometry args={[2.65, 3.7]} />
      <meshBasicMaterial map={shadow} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
