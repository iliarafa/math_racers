import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { LaneRacerController3D } from '@/lib/laneRacerController3d';

// Static pieces share one material and one draw call. Keep the rotating axle
// and brake light separate so neither needs to rebuild the body geometry.
function assembly() {
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.translate(x, y, z);
    const tint = new THREE.Color(color);
    const rgb = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(geometry);
  }
  return { add, finish: () => mergeGeometries(parts) };
}

const carbon = '#1b202b';
const graphite = '#384252';
const silver = '#c9d4de';
const sides = [-1, 1];

function makeBody(paint: string, trim: string) {
  const { add, finish } = assembly();
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  // Rounded engine cover, roll hoop and raised camera pod.
  add(new RoundedBoxGeometry(0.39, 0.4, 0.9, 2, 0.16), paint, 0, 0.34, 0.34);
  add(new RoundedBoxGeometry(0.21, 0.28, 0.33, 2, 0.09), paint, 0, 0.565, 0.21);
  add(box(0.065, 0.25, 0.6).rotateX(0.36), trim, 0, 0.49, 0.47);
  add(box(0.17, 0.04, 0.09), '#ffce38', 0, 0.71, 0.2);
  for (const s of sides) {
    // Sweep the pods inward to expose the rear wishbones.
    add(new RoundedBoxGeometry(0.37, 0.29, 0.88, 2, 0.12).rotateY(-s * 0.27), paint, s * 0.32, 0.27, 0.16);
    add(box(0.09, 0.018, 0.65).rotateY(-s * 0.27), trim, s * 0.32, 0.413, 0.15);
    for (const slope of [-0.29, 0.29]) {
      add(box(0.55, 0.035, 0.06).rotateZ(s * slope), graphite, s * 0.36, 0.27, 0.66);
    }
    add(box(0.5, 0.044, 0.045), carbon, s * 0.35, 0.26, 0.57);
    add(box(0.033, 0.45, 0.066).rotateX(0.2), carbon, s * 0.125, 0.535, 0.865);
    add(box(0.05, 0.29, 0.32).rotateX(-0.24), carbon, s * 0.54, 0.745, 0.925);
    add(box(0.052, 0.215, 0.027).rotateX(-0.24), paint, s * 0.54, 0.79, 1.09);
  }

  // Two distinct wing elements with a narrow air gap and mirrored flashes.
  add(box(1.08, 0.045, 0.21).rotateX(-0.14), graphite, 0, 0.72, 0.945);
  add(box(1.06, 0.105, 0.06).rotateX(-0.32), carbon, 0, 0.837, 1.008);
  add(box(1.06, 0.021, 0.065), trim, 0, 0.897, 0.99);
  for (const s of sides) {
    add(box(0.26, 0.105, 0.015).rotateX(-0.32), paint, s * 0.395, 0.837, 1.045);
    for (const offset of [0.145, 0.208]) {
      add(box(0.036, 0.115, 0.018).rotateZ(-s * 0.45).rotateX(-0.32), trim, s * offset, 0.837, 1.05);
    }
  }

  // Gearbox, exhaust lip, lamp housing and flared diffuser channels.
  add(new RoundedBoxGeometry(0.33, 0.29, 0.31, 1, 0.04), carbon, 0, 0.308, 0.855);
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 20).rotateX(Math.PI / 2), silver, 0, 0.377, 1.019);
  add(new THREE.CircleGeometry(0.057, 20), '#06080b', 0, 0.377, 1.071);
  add(box(0.23, 0.118, 0.08), '#090d14', 0, 0.235, 1.02);
  add(box(0.92, 0.038, 0.42).rotateX(-0.19), carbon, 0, 0.105, 0.835);
  for (const i of [-3, -2, -1, 1, 2, 3]) {
    add(box(0.022, 0.124, 0.28).rotateY(i * 0.07), graphite, i * 0.138, 0.127, 0.925);
  }
  return finish();
}

function makeWheels() {
  const { add, finish } = assembly();
  // A rounded shoulder catches the rim light without a reflection map.
  const profile = [
    [0, -0.19], [0.215, -0.19], [0.25, -0.178], [0.265, -0.15],
    [0.269, 0], [0.265, 0.15], [0.25, 0.178], [0.215, 0.19], [0, 0.19],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  for (const s of sides) {
    add(new THREE.LatheGeometry(profile, 36).rotateZ(Math.PI / 2), '#24262c', s * 0.68, 0, 0);
    for (const edge of [-1, 1]) {
      const x = s * 0.68 + edge * 0.191;
      add(new THREE.TorusGeometry(0.213, 0.009, 5, 32).rotateY(Math.PI / 2), '#ffc53a', x, 0, 0);
      add(new THREE.CylinderGeometry(0.145, 0.145, 0.012, 24).rotateZ(Math.PI / 2), graphite, x, 0, 0);
      add(new THREE.CylinderGeometry(0.044, 0.044, 0.022, 12).rotateZ(Math.PI / 2), silver, x, 0, 0);
      add(new THREE.BoxGeometry(0.01, 0.02, 0.077), silver, x + edge * 0.007, 0, 0.096);
    }
  }
  return finish();
}

export function RearAssembly({ controller, color, accent }: {
  controller: LaneRacerController3D;
  color: string;
  accent: string;
}) {
  const body = useMemo(() => makeBody(color, accent), [color, accent]);
  const wheels = useMemo(makeWheels, []);
  const axle = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.MeshBasicMaterial>(null);
  useEffect(() => () => { body.dispose(); }, [body]);
  useEffect(() => () => { wheels.dispose(); }, [wheels]);
  useFrame(() => {
    const state = controller.renderState;
    if (axle.current) axle.current.rotation.x = -state.worldScrollZ / 0.269;
    if (light.current) light.current.color.set(state.flashColor === 'red' ? '#fff1d9' : '#ff203a');
  });
  return (
    <>
      <mesh geometry={body}>
        <meshStandardMaterial vertexColors roughness={0.4} metalness={0.17} fog={false} />
      </mesh>
      <mesh ref={axle} geometry={wheels} position={[0, 0.264, 0.55]}>
        <meshStandardMaterial vertexColors roughness={0.74} fog={false} />
      </mesh>
      <mesh position={[0, 0.235, 1.064]}>
        <boxGeometry args={[0.158, 0.072, 0.012]} />
        <meshBasicMaterial ref={light} color="#ff203a" toneMapped={false} fog={false} />
      </mesh>
    </>
  );
}
