import type { LaneRacerRenderState } from './laneRacerController3d';

export const CHASE_HEIGHT = 3;
export const CHASE_PITCH = 0.28;
export const START_CAMERA = { x: 0, z: 7.55, fov: 48 };

type CameraInput = Pick<LaneRacerRenderState, 'carX' | 'speedKmh' | 'flashColor' | 'flashAlpha'>;

/** The lens follows the displayed speed band, independent of the maths level. */
export function chaseFrame(
  previous: typeof START_CAMERA, car: CameraInput, aspect: number, delta: number, reducedMotion: boolean,
) {
  const dt = Math.min(delta, 0.05);
  const speed = Math.min(1, Math.max(0, (car.speedKmh - 120) / 220));
  const wide = Math.min(1, Math.max(0, (aspect - 0.65) / 0.85));
  const follow = reducedMotion ? 0 : 0.78 - 0.5 * wide;
  const x = previous.x + (car.carX * follow - previous.x) * (1 - Math.exp(-10 * dt));

  // Limit lag on narrow screens, including a two-lane switch. Allow for the
  // rear tyres at their nearest depth and the correct-answer scale punch.
  const halfFrame = 5.9 * Math.tan(START_CAMERA.fov * Math.PI / 360) * aspect;
  const room = Math.max(0, halfFrame - 1.15);
  const framedX = Math.max(car.carX - room, Math.min(car.carX + room, x));
  if (reducedMotion) return { ...START_CAMERA, x: framedX };

  // A brief pull back under acceleration and push towards the wing on braking.
  // Only translate the camera: the horizon never rolls or pitches on a hit.
  const impulse = car.flashColor === 'green' ? 0.34 : car.flashColor === 'red' ? -0.29 : 0;
  const targetZ = START_CAMERA.z + impulse * car.flashAlpha;
  const targetFov = START_CAMERA.fov + 6 * speed;
  return {
    x: framedX,
    z: previous.z + (targetZ - previous.z) * (1 - Math.exp(-16 * dt)),
    fov: previous.fov + (targetFov - previous.fov) * (1 - Math.exp(-5 * dt)),
  };
}

/** Board centres and width in canvas pixels. Preserve lane order when the
 * vanishing point crowds the numbers or an outer lane leaves a phone screen. */
export function answerRow(width: number, height: number, pixelsPerUnit: number, cameraX: number) {
  const minWidth = Math.min(100, Math.max(70, height * 0.13));
  const board = Math.min(width * 0.26, Math.max(minWidth, 1.5 * pixelsPerUnit));
  const margin = board * 0.62;
  const gap = Math.min(width / 2 - margin, Math.max(board * 1.15, 2.4 * pixelsPerUnit));
  const limit = width / 2 - margin - gap;
  const center = Math.max(-limit, Math.min(limit, -cameraX * pixelsPerUnit));
  return { board, gap, center };
}
