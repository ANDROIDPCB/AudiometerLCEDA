function channel(side, offset, number) {
  const suffix = `_${side}`;
  const nets = {
    req: `PA${suffix}_EN`, sd: `SD${suffix}`, bp: `BP${suffix}`, input: `DAC${suffix}`,
    minus: `AIN${suffix}_N`, plus: `AIN${suffix}_P`, voMinus: `VO${suffix}_N`, voPlus: `VO${suffix}_P`,
    headphoneMinus: `HP${suffix}_N`, headphonePlus: `HP${suffix}_P`,
    capMinus: `AC${suffix}_N`, capPlus: `AC${suffix}_P`,
    driveMinus: `ACOUT${suffix}_N`, drivePlus: `ACOUT${suffix}_P`,
  };
  const gnd = 'GND';
  const rail = 'AUD_5V';
  const r = index => `R${30 + 10 * number + index}`;
  const c = index => `C${30 + 10 * number + index}`;
  const u = `U${6 + number}`;
  const q = `Q${1 + number}`;
  const j = `J${3 + number}`;
  const part = (ref, lcsc, x, y, pins, options) => ({ ref, lcsc, x, y: y + offset, pins, ...options });
  const pass = (ref, lcsc, x, y, first, second) => part(ref, lcsc, x, y, { 1: first, 2: second });
  const p = (x, y) => [x, y + offset];

  return {
    parts: [
      part(u, 'C202146', 590, 760, {
        1: nets.sd, 2: nets.bp, 3: nets.plus, 4: nets.minus, 5: nets.voPlus,
        6: rail, 7: gnd, 8: nets.voMinus, 9: gnd,
      }, { device: 'TPA6203A1DGNR' }),
      part(j, 'C309284', 1120, 760, {
        3: nets.headphoneMinus, 4: nets.headphonePlus, 5: null, 6: null, 7: null,
      }, { device: 'PJ-612', mirror: true }),
      part(q, 'C8545', 425, 875, { 1: 'VBUS_PROTECTED', 2: gnd, 3: nets.sd }),
      pass(r(0), 'C22548', 170, 875, nets.req, nets.sd),
      pass(r(1), 'C98220', 260, 875, nets.sd, gnd),
      pass(r(2), 'C95177', 180, 720, gnd, nets.capPlus),
      pass(r(3), 'C105575', 430, 720, nets.drivePlus, nets.plus),
      pass(r(4), 'C95177', 180, 660, nets.input, nets.capMinus),
      pass(r(5), 'C105575', 430, 660, nets.driveMinus, nets.minus),
      pass(r(6), 'C98220', 590, 610, nets.minus, nets.voPlus),
      pass(r(7), 'C98220', 590, 910, nets.plus, nets.voMinus),
      pass(r(8), 'C95177', 990, 780, nets.voMinus, nets.headphoneMinus),
      pass(r(9), 'C95177', 990, 740, nets.voPlus, nets.headphonePlus),
      pass(c(0), 'C29936', 330, 805, gnd, nets.bp),
      pass(c(1), 'C1623', 295, 720, nets.capPlus, nets.drivePlus),
      pass(c(2), 'C1623', 295, 660, nets.capMinus, nets.driveMinus),
      pass(c(3), 'C15850', 870, 890, rail, gnd),
      pass(c(4), 'C1591', 870, 850, rail, gnd),
    ],
    routes: [
      [nets.sd, [`${r(0)}.2`, `${r(1)}.1`]],
      [gnd, [`${r(1)}.2`, p(305, 875), p(305, 850)]],
      [nets.capPlus, [`${r(2)}.2`, `${c(1)}.1`]],
      [nets.drivePlus, [`${c(1)}.2`, `${r(3)}.1`]],
      [nets.plus, [`${r(3)}.2`, p(470, 720), p(470, 760), `${u}.3`]],
      [nets.plus, [`${r(7)}.1`, p(470, 910), p(470, 760)]],
      [nets.capMinus, [`${r(4)}.2`, `${c(2)}.1`]],
      [nets.driveMinus, [`${c(2)}.2`, `${r(5)}.1`]],
      [nets.minus, [`${r(5)}.2`, p(485, 660), p(485, 750), `${u}.4`]],
      [nets.minus, [`${r(6)}.1`, p(485, 610), p(485, 660)]],
      [nets.voMinus, [`${u}.8`, p(790, 780), `${r(8)}.1`]],
      [nets.voMinus, [`${r(7)}.2`, p(790, 910), p(790, 780)]],
      [nets.voPlus, [`${u}.5`, p(810, 750), p(810, 740), `${r(9)}.1`]],
      [nets.voPlus, [`${r(6)}.2`, p(810, 610), p(810, 740)]],
      [nets.headphoneMinus, [`${r(8)}.2`, `${j}.3`]],
      [nets.headphonePlus, [`${r(9)}.2`, `${j}.4`]],
    ],
    labels: {
      [`${u}.1`]: p(485, 780), [`${u}.2`]: p(485, 770),
      [`${u}.6`]: p(715, 760), [`${u}.7`]: p(715, 770), [`${u}.9`]: p(715, 740),
      [`${q}.1`]: p(330, 875),
      [`${q}.3`]: p(435, 925),
    },
    wireLabels: [
      [nets.sd, ...p(205, 875)],
      [gnd, ...p(305, 850)],
      [nets.headphoneMinus, ...p(1040, 780)],
      [nets.headphonePlus, ...p(1040, 740)],
    ],
    notes: [
      [`${side === 'L' ? '左' : '右'}声道 | TPA6203A1 桥接输出`, 140, 960 + offset],
      ['3=Tip (VO-)，4=Sleeve (VO+)，7=Ring (NC)', 835, 820 + offset],
      ['接 USB 时 Q 管拉低 SHUTDOWN。', 140, 840 + offset],
    ],
  };
}

const left = channel('L', 90, 0);
const right = channel('R', -290, 1);

module.exports = {
  name: '04_双路BTL输出',
  paperSize: 'A3',
  parts: [...left.parts, ...right.parts],
  routes: [...left.routes, ...right.routes],
  labels: { ...left.labels, ...right.labels },
  wireLabels: [...left.wireLabels, ...right.wireLabels],
  notes: [...left.notes, ...right.notes],
};
