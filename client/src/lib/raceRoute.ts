import routes from './raceRoutes.json';

// Centre lines traced from the 23 setup_track assets. Each starts at the
// chequered flag, follows the first sector and closes at the start line.
export function raceRoute(id: string) {
  const path = (routes as Record<string, string>)[id];
  if (!path) return null;
  const points = path.slice(1, -1).split('L').map(pair => pair.split(' ').map(Number));
  points.push(points[0]);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  const unit = Math.max(width, height) / 320;
  const pad = Math.ceil(unit * 16);
  const viewBox = [left - pad, top - pad, width + pad * 2, height + pad * 2].join(' ');
  const segments = points.slice(1).map(([x, y], i) => {
    const [x0, y0] = points[i];
    return { x0, y0, dx: x - x0, dy: y - y0, len: Math.hypot(x - x0, y - y0) };
  });
  const length = segments.reduce((sum, s) => sum + s.len, 0);

  // Use race distance, not map tours. Drivers on different laps must never
  // appear tied just because they are crossing the same part of the circuit.
  function at(fraction: number) {
    let distance = length * Math.max(0, Math.min(1, fraction));
    for (const { x0, y0, dx, dy, len } of segments) {
      if (len && distance <= len) return { x: x0 + dx * distance / len, y: y0 + dy * distance / len };
      distance -= len;
    }
    return { x: points[0][0], y: points[0][1] };
  }
  return { path, length, viewBox, unit, at };
}
