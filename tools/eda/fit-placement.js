const fs = require('node:fs');
const seed = require('../../hardware/pcb-placement.js');

function read(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).value;
}

const footprintRows = read(process.argv[2]);
const boardRows = read(process.argv[3]).parts;
const footprints = new Map(footprintRows.map(row => [row.code, row.full]));
const refs = new Map(boardRows.map(row => [row.ref, footprints.get(row.lcsc)]));
const fixed = ['U4', 'J2', 'J3', 'J4'];
const positioned = [];
const clearance = 10;

function box(ref, x, y, r) {
  const bounds = refs.get(ref);
  if (!bounds) throw new Error(`Missing footprint bounds ${ref}`);
  const { minX, minY, maxX, maxY } = bounds;
  switch (r % 360) {
    case 0: return [x + minX, y + minY, x + maxX, y + maxY];
    case 90: return [x - maxY, y + minX, x - minY, y + maxX];
    case 180: return [x - maxX, y - maxY, x - minX, y - minY];
    case 270: return [x + minY, y - maxX, x + maxY, y - minX];
    default: throw new Error(`Unsupported footprint rotation ${r}`);
  }
}

function separated(a, b) {
  return a[2] + clearance <= b[0] || b[2] + clearance <= a[0]
    || a[3] + clearance <= b[1] || b[3] + clearance <= a[1];
}

function legal(ref, candidate) {
  const [left, bottom, right, top] = candidate;
  if (left < clearance || right > seed.width - clearance) return false;
  if (ref !== 'J2' && bottom < clearance) return false;
  if (ref !== 'U4' && (top > seed.height - clearance || !separated(candidate, seed.antenna))) return false;
  return positioned.every(({ rectangle }) => separated(candidate, rectangle));
}

function place(ref, position) {
  const rectangle = box(ref, ...position);
  positioned.push({ ref, position, rectangle });
}

for (const ref of fixed) {
  const [x, y, rotation = 0] = seed.positions[ref];
  if (!legal(ref, box(ref, x, y, rotation))) throw new Error(`Fixed footprint encroachment ${ref}`);
  place(ref, [x, y, rotation]);
}

function size(ref) {
  const { minX, minY, maxX, maxY } = refs.get(ref);
  return (maxX - minX) * (maxY - minY);
}

const offsets = [];
for (let dx = -810; dx <= 810; dx += 9) {
  for (let dy = -810; dy <= 810; dy += 9) offsets.push([dx, dy]);
}
offsets.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

const movable = Object.keys(seed.positions).filter(ref => !fixed.includes(ref));
movable.sort((a, b) => size(b) - size(a));
for (const ref of movable) {
  const [x, y, rotation = 0] = seed.positions[ref];
  const rotations = /^[RCL]/.test(ref) ? [rotation, (rotation + 90) % 360] : [rotation];
  let selected;
  for (const [dx, dy] of offsets) {
    for (const r of rotations) {
      const position = [x + dx, y + dy, r];
      if (legal(ref, box(ref, ...position))) {
        selected = position;
        break;
      }
    }
    if (selected) break;
  }
  if (!selected) throw new Error(`No clear placement around ${ref}`);
  place(ref, selected);
}

const positions = Object.fromEntries(positioned.map(({ ref, position }) => [ref, position]));
process.stdout.write(JSON.stringify({ ...seed, positions }));
