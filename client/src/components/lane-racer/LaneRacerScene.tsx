import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import type { TeamId } from '@/lib/carSvgs';
import { TEAMS } from '@/lib/carSvgs';
import type { LaneRacerController3D } from '@/lib/laneRacerController3d';
import { answerRow, CHASE_HEIGHT, CHASE_PITCH } from '@/lib/laneRacerCamera';
import { FOG_FAR, FOG_NEAR, type CircuitSetting } from './atmosphere';
import { ContactShadow, Trackside } from './Trackside';
import { RearAssembly } from './RearAssembly';

const ROAD_WIDTH = 7.2;
/** Long enough that the far tip meets the skyline (past the grass plane edge). */
const ROAD_LENGTH = 420;
const DASH_PERIOD = 3;
const KERB_W = 0.38;
const GROUND_SIZE = 800;
/** Ground texture tiles across the plane — keep in sync with makeGroundTexture. */
const GRASS_REPEAT = 24;
const GRASS_TILE = GROUND_SIZE / GRASS_REPEAT;

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function teamColor(teamId: TeamId): string {
  return TEAMS.find(t => t.id === teamId)?.color ?? '#00d2be';
}

/** Brighten a hex color for accent stripes (clamped). */
function accentColor(hex: string, amount = 0.35): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((n & 255) + (255 - (n & 255)) * amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

const tokenTextureCache = new Map<number, THREE.CanvasTexture>();

function getAnswerTokenTexture(value: number): THREE.CanvasTexture {
  const cached = tokenTextureCache.get(value);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#101e2d';
  ctx.beginPath();
  ctx.roundRect(0, 0, 320, 200, 22);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(8, 8, 304, 176, 15);
  ctx.fill();
  ctx.fillStyle = '#0b1624';
  ctx.font = '900 134px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(value), 160, 101, 280);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  tokenTextureCache.set(value, texture);
  return texture;
}

function AnswerTokenFace({ value, lane, controller }: { value: number; lane: number; controller: LaneRacerController3D }) {
  const texture = useRef(getAnswerTokenTexture(value)).current;
  const selection = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (selection.current) selection.current.visible = controller.renderState.carLane === lane;
  });
  return (
    <Billboard>
      {/* These are screen-fitted labels: the road and fence must not mask
          enlarged faces near the horizon. Cyan marks steering, not correctness. */}
      <mesh ref={selection} position={[0, -0.46, 0.01]} renderOrder={11}>
        <planeGeometry args={[1.15, 0.08]} />
        <meshBasicMaterial color="#36e6ff" transparent depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <mesh renderOrder={10}>
        <planeGeometry args={[1.5, 0.95]} />
        <meshBasicMaterial
          map={texture}
          transparent
          toneMapped={false}
          depthTest={false}
          depthWrite={false}
          fog={false}
        />
      </mesh>
    </Billboard>
  );
}

function makeKerbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const stripeH = 8;
  for (let i = 0; i < canvas.height / stripeH; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#e10600' : '#ffffff';
    ctx.fillRect(0, i * stripeH, canvas.width, stripeH);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, ROAD_LENGTH / 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** One dash + gap tile, repeated along the full road (2 meshes instead of hundreds). */
function makeLaneDashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  // Match prior dash: ~1.6 of 3.0 period ≈ 53% painted
  const dashH = Math.round(canvas.height * (1.6 / DASH_PERIOD));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, dashH);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, ROAD_LENGTH / DASH_PERIOD);
  // Mipmaps soften far dashes and kill horizon moiré/flicker from NearestFilter
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundTexture(setting: CircuitSetting): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = setting.ground;
  ctx.fillRect(0, 0, size, size);
  const grass = setting.landscape === 'pines' || setting.landscape === 'hills';
  if (grass) {
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#ffffff0e' : '#00000014';
      ctx.fillRect(Math.random() * size, Math.random() * size, 3 + Math.random() * 8, 2 + Math.random() * 7);
    }
  } else {
    // Painted run-off beyond the kerbs, mirrored either side of the centre.
    const half = size / 2;
    for (const side of [-1, 1]) {
      ctx.fillStyle = setting.accent;
      ctx.fillRect(half + side * 34, 0, side * 3, size);
      ctx.fillStyle = '#ffffff64';
      ctx.fillRect(half + side * 38, 0, side, size);
      ctx.fillStyle = '#0d183648';
      ctx.fillRect(half + side * 39, 0, side * 14, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  // The painted stripes only belong beside the road, never past the fence.
  tex.wrapS = grass ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(GRASS_REPEAT, GRASS_REPEAT);
  tex.offset.x = (1 - GRASS_REPEAT) / 2;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function Ground({ controller, setting }: { controller: LaneRacerController3D; setting: CircuitSetting }) {
  const grassTex = useMemo(() => makeGroundTexture(setting), [setting]);
  useEffect(() => () => grassTex.dispose(), [grassTex]);
  const groundRef = useRef<THREE.Mesh>(null);

  useFrame(() => {
    if (!groundRef.current) return;
    // Same worldScrollZ as road/tokens — shift by one grass-tile period so the
    // speckled plane streams toward the camera with the asphalt (seamless wrap).
    groundRef.current.position.z = mod(controller.renderState.worldScrollZ, GRASS_TILE);
  });

  return (
    <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} position-y={-0.08} renderOrder={0}>
      <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
      {/* Fog ON — distant grass softens into haze */}
      <meshBasicMaterial map={grassTex} toneMapped={false} />
    </mesh>
  );
}

function Road({ controller }: { controller: LaneRacerController3D }) {
  const kerbTex = useMemo(() => makeKerbTexture(), []);
  const dashTex = useMemo(() => makeLaneDashTexture(), []);
  const scrollGroupRef = useRef<THREE.Group>(null);

  const asphaltTex = useMemo(() => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#5c5c5c';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const b = 78 + Math.floor(Math.random() * 40);
      ctx.fillStyle = `rgb(${b},${b},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    // Match the dash period so the grain doesn't jump each time the group wraps.
    tex.repeat.set(1, ROAD_LENGTH / DASH_PERIOD);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => {
    asphaltTex.dispose();
    dashTex.dispose();
    kerbTex.dispose();
  }, [asphaltTex, dashTex, kerbTex]);

  const roadCenterZ = -ROAD_LENGTH / 2 + 20;

  useFrame(() => {
    if (!scrollGroupRef.current) return;
    // Same world-space scroll as answer tokens — one delta, all geometry moves together
    scrollGroupRef.current.position.z = mod(controller.renderState.worldScrollZ, DASH_PERIOD);
  });

  return (
    <group ref={scrollGroupRef}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, roadCenterZ]}>
        <planeGeometry args={[ROAD_WIDTH, ROAD_LENGTH]} />
        <meshStandardMaterial map={asphaltTex} color="#b4bfd0" roughness={0.95} metalness={0} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-ROAD_WIDTH / 2 + 0.06, 0.02, roadCenterZ]}>
        <planeGeometry args={[0.12, ROAD_LENGTH]} />
        <meshBasicMaterial color="#ffffff" fog={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROAD_WIDTH / 2 - 0.06, 0.02, roadCenterZ]}>
        <planeGeometry args={[0.12, ROAD_LENGTH]} />
        <meshBasicMaterial color="#ffffff" fog={false} />
      </mesh>

      {/* Lane dividers — full-length textured strips so dashes reach the horizon */}
      {[-ROAD_WIDTH / 6, ROAD_WIDTH / 6].map((x, idx) => (
        <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, roadCenterZ]}>
          <planeGeometry args={[0.14, ROAD_LENGTH]} />
          <meshBasicMaterial
            map={dashTex}
            transparent
            opacity={0.85}
            toneMapped={false}
            fog={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      ))}

      {/* Kerbs — single textured strip per side (flat paint, scrolls with road) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-ROAD_WIDTH / 2 - KERB_W / 2, 0.022, roadCenterZ]}>
        <planeGeometry args={[KERB_W, ROAD_LENGTH]} />
        <meshBasicMaterial map={kerbTex} toneMapped={false} fog={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROAD_WIDTH / 2 + KERB_W / 2, 0.022, roadCenterZ]}>
        <planeGeometry args={[KERB_W, ROAD_LENGTH]} />
        <meshBasicMaterial map={kerbTex} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

function PlayerCar({ teamId, controller }: { teamId: TeamId; controller: LaneRacerController3D }) {
  const color = teamColor(teamId);
  const accent = accentColor(color, 0.45);
  const graphite = '#2a2a2a';
  const carbon = '#3d3d3d';
  const rim = '#5a5a5a';
  const tire = '#0a0a0a';
  const bodyMat = { metalness: 0.45, roughness: 0.35 } as const;
  const darkMat = { metalness: 0.35, roughness: 0.45 } as const;

  return (
    <group>
      {/* Front half (less critical from chase cam) */}
      <mesh position={[0, 0.045, -0.2]}>
        <boxGeometry args={[0.45, 0.03, 1.0]} />
        <meshStandardMaterial color={carbon} metalness={0.25} roughness={0.75} fog={false} />
      </mesh>
      <mesh position={[0, 0.26, 0.0]}>
        <boxGeometry args={[0.42, 0.24, 0.9]} />
        <meshStandardMaterial color={color} {...bodyMat} fog={false} />
      </mesh>
      <mesh position={[0, 0.28, -0.55]}>
        <boxGeometry args={[0.32, 0.18, 0.4]} />
        <meshStandardMaterial color={color} {...bodyMat} fog={false} />
      </mesh>
      <mesh position={[0, 0.2, -0.9]}>
        <boxGeometry args={[0.22, 0.12, 0.35]} />
        <meshStandardMaterial color={color} {...bodyMat} fog={false} />
      </mesh>
      <mesh position={[0, 0.16, -1.15]}>
        <boxGeometry args={[0.12, 0.08, 0.2]} />
        <meshStandardMaterial color={color} {...bodyMat} fog={false} />
      </mesh>
      {/* Front wing — darker + slight pitch so it doesn't read as sitting on the rear wing */}
      <mesh position={[0, 0.1, -1.32]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[1.3, 0.035, 0.18]} />
        <meshBasicMaterial color="#141414" toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[-0.62, 0.16, -1.3]} rotation={[-0.2, 0, 0]}>
        <boxGeometry args={[0.04, 0.18, 0.2]} />
        <meshBasicMaterial color="#141414" toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0.62, 0.16, -1.3]} rotation={[-0.2, 0, 0]}>
        <boxGeometry args={[0.04, 0.18, 0.2]} />
        <meshBasicMaterial color="#141414" toneMapped={false} fog={false} />
      </mesh>
      {([-0.58, 0.58] as const).map((sx) => (
        <group key={`fw-${sx}`} position={[sx, 0.17, -0.55]} rotation={[0, 0, Math.PI / 2]}>
          <mesh>
            <cylinderGeometry args={[0.18, 0.18, 0.26, 12]} />
            <meshStandardMaterial color={tire} metalness={0.05} roughness={0.95} fog={false} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.1, 0.1, 0.28, 10]} />
            <meshStandardMaterial color={rim} metalness={0.5} roughness={0.4} fog={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[-0.28, 0.18, -0.55]} rotation={[0, 0, -0.3]}>
        <boxGeometry args={[0.4, 0.02, 0.025]} />
        <meshBasicMaterial color={graphite} toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0.28, 0.18, -0.55]} rotation={[0, 0, 0.3]}>
        <boxGeometry args={[0.4, 0.02, 0.025]} />
        <meshBasicMaterial color={graphite} toneMapped={false} fog={false} />
      </mesh>

      <mesh position={[0, 0.4, -0.05]}>
        <boxGeometry args={[0.32, 0.12, 0.4]} />
        <meshStandardMaterial color={graphite} {...darkMat} fog={false} />
      </mesh>
      <mesh position={[0, 0.55, -0.05]}>
        <boxGeometry args={[0.36, 0.04, 0.36]} />
        <meshBasicMaterial color={graphite} toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0, 0.48, -0.18]}>
        <boxGeometry args={[0.05, 0.16, 0.05]} />
        <meshBasicMaterial color={graphite} toneMapped={false} fog={false} />
      </mesh>

      <RearAssembly controller={controller} color={color} accent={accent} />
    </group>
  );
}

function AnimatedTokens({ controller }: { controller: LaneRacerController3D }) {
  const groupsRef = useRef<Map<number, THREE.Group>>(new Map());

  useFrame(({ camera, size }) => {
    const { tokens } = controller.renderState;
    if (!tokens.length || !size.height) {
      groupsRef.current.forEach(group => { group.visible = false; });
      return;
    }
    // All three faces share one depth. Fit only their presentation, never
    // their collision lanes or their distance from the player.
    const y = 1.25;
    const depth = (camera.position.z - tokens[0].z) * Math.cos(CHASE_PITCH)
      + (CHASE_HEIGHT - y) * Math.sin(CHASE_PITCH);
    const pixelsPerUnit = size.height * camera.projectionMatrix.elements[5] / (2 * depth);
    const { board, center, gap } = answerRow(size.width, size.height, pixelsPerUnit, camera.position.x);
    for (const token of tokens) {
      const group = groupsRef.current.get(token.id);
      if (!group) continue;
      group.visible = true;
      const x = camera.position.x + (center + (token.lane - 1) * gap) / pixelsPerUnit;
      group.position.set(x, y, token.z);
      group.scale.setScalar(board / (1.5 * pixelsPerUnit));
    }
  });

  return (
    <>
      {controller.renderState.tokens.map(token => (
        <group
          key={token.id}
          ref={(el) => {
            if (el) groupsRef.current.set(token.id, el);
            else groupsRef.current.delete(token.id);
          }}
        >
          <AnswerTokenFace value={token.value} lane={token.lane} controller={controller} />
        </group>
      ))}
    </>
  );
}

function AnimatedPlayerCar({ controller, teamId }: { controller: LaneRacerController3D; teamId: TeamId }) {
  const groupRef = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);

  useFrame(() => {
    const rs = controller.renderState;
    if (!groupRef.current || !body.current) return;
    groupRef.current.position.set(rs.carX, 0, 1.2);
    groupRef.current.rotation.y = rs.carYaw;
    body.current.rotation.z = rs.carRoll;
    body.current.scale.setScalar(rs.carPunchScale);
  });

  return (
    <group ref={groupRef}>
      <ContactShadow />
      <group ref={body}>
        <PlayerCar teamId={teamId} controller={controller} />
      </group>
    </group>
  );
}

function Particles({ controller }: { controller: LaneRacerController3D }) {
  const meshRefs = useRef<THREE.Mesh[]>([]);

  useFrame(() => {
    const particles = controller.renderState.particles;
    particles.forEach((p, i) => {
      const mesh = meshRefs.current[i];
      if (!mesh) return;
      mesh.position.set(p.x, p.y, p.z);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, p.life / p.maxLife);
      mesh.visible = mat.opacity > 0;
    });
  });

  return (
    <>
      {controller.renderState.particles.map((p, i) => (
        <mesh
          key={i}
          ref={(el) => { if (el) meshRefs.current[i] = el; }}
          position={[p.x, p.y, p.z]}
        >
          <boxGeometry args={[0.08, 0.08, 0.08]} />
          <meshBasicMaterial color={p.color} transparent opacity={1} fog={false} />
        </mesh>
      ))}
    </>
  );
}

interface LaneRacerSceneProps {
  controller: LaneRacerController3D;
  teamId: TeamId;
  setting: CircuitSetting;
}

export function LaneRacerScene({ controller, teamId, setting }: LaneRacerSceneProps) {
  return (
    <>
      <color attach="background" args={[setting.sky.fog]} />
      <fog attach="fog" args={[setting.sky.fog, FOG_NEAR, FOG_FAR]} />
      <ambientLight intensity={1.05} color={setting.floodlit ? '#b0c7ff' : '#ffffff'} />
      <directionalLight position={[4, 16, 8]} intensity={1.15} castShadow={false} />
      <directionalLight position={[-6, 5, -8]} intensity={1.5} color={setting.floodlit ? setting.accent : '#fff4db'} />

      <Trackside controller={controller} setting={setting} />
      <Ground controller={controller} setting={setting} />
      <Road controller={controller} />

      <AnimatedTokens controller={controller} />
      <AnimatedPlayerCar controller={controller} teamId={teamId} />
      <Particles controller={controller} />
    </>
  );
}

export function LaneRacerSceneKeyed({
  controller,
  teamId,
  setting,
  structureVersion,
}: LaneRacerSceneProps & { structureVersion: number }) {
  void structureVersion;
  return <LaneRacerScene controller={controller} teamId={teamId} setting={setting} />;
}
