import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { M } from './materials.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const PI = Math.PI

// Collects geometry per material so each part draws in a handful of calls.
export class Part {
  constructor(name, explode = V(0, 0, 0), delay = 0) { this.group = new THREE.Group(); this.group.name = name; this.explode = explode; this.delay = delay; this.bag = new Map() }
  add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)))
    if (!this.bag.has(mat)) this.bag.set(mat, [])
    this.bag.get(mat).push(g); return this
  }
  box(m, w, h, d, p, r, rad = .02) { return this.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), m, p, r) }
  // axis: x, y or z; ends are softly chamfered
  cyl(m, r, len, p, axis = 'y', seg = 48, r2 = r) {
    const c = Math.min(.012, len * .25, r * .3)
    const g = new THREE.LatheGeometry(crisp([[0, -len / 2], [r - c, -len / 2], [r, -len / 2 + c], [r2, len / 2 - c], [r2 - c, len / 2], [0, len / 2]]), seg)
    return this.add(g, m, p, axis === 'x' ? [0, 0, -PI / 2] : axis === 'z' ? [PI / 2, 0, 0] : [0, 0, 0])
  }
  ring(m, ro, ri, len, p, axis = 'x', seg = 72) {
    const c = Math.min(.012, len * .2), a = len / 2
    const g = new THREE.LatheGeometry(crisp([[ri, -a], [ro - c, -a], [ro, -a + c], [ro, a - c], [ro - c, a], [ri + c, a], [ri, a - c], [ri, -a]]), seg)
    return this.add(g, m, p, axis === 'x' ? [0, 0, -PI / 2] : axis === 'z' ? [PI / 2, 0, 0] : [0, 0, 0])
  }
  bolt(p, axis = 'y', r = .03) {
    this.cyl(M.steel, r, .03, p, axis, 20)
    const o = [...p]; o['xyz'.indexOf(axis)] += .0155 * (this.flip ? -1 : 1)
    return this.add(new THREE.CylinderGeometry(r * .5, r * .5, .004, 6), M.chip, o, axis === 'x' ? [0, 0, PI / 2] : axis === 'z' ? [PI / 2, 0, 0] : [0, 0, 0])
  }
  done() {
    for (const [mat, list] of this.bag) {
      const m = new THREE.Mesh(mergeGeometries(list), mat)
      m.castShadow = m.receiveShadow = true; this.group.add(m)
    }
    this.bag.clear(); return this
  }
}
// Doubling profile points keeps lathe corners hard instead of smearing normals across them.
export function crisp(pts) {
  const out = []
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]; out.push(new THREE.Vector2(Math.max(x, 0), y))
    if (i && i < pts.length - 1) { const [a, b] = pts[i + 1], l = Math.hypot(a - x, b - y) || 1; out.push(new THREE.Vector2(x + (a - x) / l * 1e-4, y + (b - y) / l * 1e-4)) }
  }
  return out
}
export function extrude(shape, depth, bevel = .015) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 20 })
  g.translate(0, 0, -(depth - bevel * 2) / 2); return g
}
export function poly(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s }
export function circle(x, y, r) { const p = new THREE.Path(); p.absarc(x, y, r, 0, PI * 2, true); return p }
export function slot(x0, y0, x1, y1, r) {
  const a = Math.atan2(y1 - y0, x1 - x0), p = new THREE.Path()
  p.absarc(x1, y1, r, a + PI / 2, a - PI / 2, true); p.absarc(x0, y0, r, a - PI / 2, a - PI * 1.5, true); p.closePath(); return p
}
export function link([x0, y0], [x1, y1], r0, r1, depth, holes = true) {
  const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), s = new THREE.Shape()
  s.absarc(L, 0, r1, PI / 2, -PI / 2, true); s.absarc(0, 0, r0, -PI / 2, -PI * 1.5, true); s.closePath()
  if (holes && L > .5) s.holes.push(slot(r0 * 1.7, 0, L - r1 * 1.7, 0, Math.min(r0, r1) * .42))
  const g = extrude(s, depth, .014); g.rotateZ(a); g.translate(x0, y0, 0); return g
}

export function buildRover() {
  const root = new THREE.Group(), parts = []
  const P = (...a) => { const p = new Part(...a); parts.push(p); return p }

  // chassis tub
  const tub = P('tub', V(0, -.12, 0))
  const prof = poly([[-1.55, .98], [-1.38, .84], [1.16, .84], [1.5, 1.02], [1.5, 1.31], [-1.55, 1.31]])
  for (const k of [1, -1]) tub.add(extrude(prof, .07, .02), M.black, [0, 0, k * .645])
  tub.add(extrude(poly([[-1.55, .98], [-1.38, .84], [1.16, .84], [1.5, 1.02], [1.5, 1.31], [1.44, 1.31], [1.44, 1.05], [1.14, .9], [-1.36, .9], [-1.49, 1.0], [-1.49, 1.31], [-1.55, 1.31]]), 1.26, .012), M.black)
  for (const x of [-1.42, 1.37]) for (const k of [1, -1]) tub.cyl(M.aluDark, .05, .3, [x, 1.15, k * .55], 'y', 24)
  for (let i = 0; i < 3; i++) tub.box(M.aluDark, .04, .09, 1.2, [-.9 + i * .9, .93, 0], undefined, .01)
  for (const s of [1, -1]) {
    tub.box(M.alu, 2.5, .035, .03, [-.1, 1.24, s * .69])
    for (let i = 0; i < 9; i++) tub.box(M.chip, .035, .16, .02, [-1.22 + i * .085, 1.09, s * .682], [0, 0, .25], .008)
    for (const x of [-1.25, -.45, .35, 1.05]) { tub.flip = s < 0; tub.bolt([x, 1.24, s * .715], 'z', .022) }
    tub.cyl(M.aluDark, .13, .1, [.15, 1.06, s * .72], 'z')
  }
  tub.flip = false
  tub.box(M.alu, .04, .1, 1.0, [-1.57, 1.13, 0])

  // battery and electronics, hidden until the rover opens
  const bat = P('battery', V(-.0, .62, 0), .1)
  bat.box(M.kapton, 1.25, .3, .95, [-.65, 1.12, 0], undefined, .05)
  for (const x of [-1.0, -.3]) bat.box(M.black, .09, .32, .97, [x, 1.12, 0], undefined, .02)
  bat.box(M.black, .14, .12, .3, [.03, 1.14, .2]); bat.cyl(M.gold, .035, .1, [.12, 1.14, .27], 'x', 20); bat.cyl(M.gold, .035, .1, [.12, 1.14, .13], 'x', 20)

  const pcb = P('board', V(0, .72, 0), .13)
  pcb.box(M.board, .98, .035, .98, [.72, 1.12, 0], undefined, .01)
  pcb.box(M.chip, .3, .05, .3, [.66, 1.16, .02], undefined, .01)
  pcb.box(M.alu, .32, .03, .32, [.66, 1.195, .02], undefined, .008)
  for (let i = 0; i < 9; i++) pcb.box(M.alu, .012, .09, .32, [.52 + i * .035, 1.25, .02], undefined, .004)
  for (const [x, z, w, d] of [[.36, -.3, .14, .2], [.36, .3, .16, .16], [1.02, -.26, .18, .12], [1.0, .3, .12, .22], [.7, -.36, .2, .1]]) pcb.box(M.chip, w, .035, d, [x, 1.155, z], undefined, .006)
  for (let i = 0; i < 14; i++) { pcb.box(M.gold, .022, .05, .022, [.34 + i * .055, 1.16, .44], undefined, .004); pcb.box(M.gold, .03, .012, .016, [.4 + (i % 7) * .09, 1.143, i < 7 ? .21 : -.2], undefined, .003) }
  for (const [x, z] of [[1.12, .05], [1.12, -.06], [.27, 0]]) pcb.cyl(M.aluDark, .04, .11, [x, 1.19, z], 'y', 24)
  for (const x of [.28, 1.16]) for (const z of [-.44, .44]) pcb.cyl(M.gold, .03, .042, [x, 1.12, z], 'y', 20)

  // deck plate
  const deck = P('deck', V(0, 1.3, 0), .06)
  const d = new THREE.Shape(), W = 1.5, H = .76, r = .14
  d.moveTo(-W + r, -H); d.lineTo(W - .3, -H); d.lineTo(W, -H + .3); d.lineTo(W, H - .3); d.lineTo(W - .3, H); d.lineTo(-W + r, H)
  d.absarc(-W + r, H - r, r, PI / 2, PI, false); d.lineTo(-W, -H + r); d.absarc(-W + r, -H + r, r, PI, PI * 1.5, false)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) d.holes.push(circle(-.35 + i * .16, s * .6, .035))
  d.holes.push(slot(.15, -.22, .15, .1, .06))
  const dg = extrude(d, .07, .014); dg.rotateX(-PI / 2)
  deck.add(dg, M.alu, [0, 1.35, 0])
  for (const x of [-1.36, -.65, .62, 1.1]) for (const z of [-.65, .65]) deck.bolt([x, 1.395, z])
  // rear equipment case
  deck.box(M.shell, .82, .3, 1.0, [-.98, 1.54, 0], undefined, .06)
  for (let i = 0; i < 7; i++) deck.box(M.aluDark, .5, .05, .018, [-1.02, 1.7, -.3 + i * .1], undefined, .006)
  deck.box(M.amber, .012, .09, .5, [-1.394, 1.54, 0], undefined, .005)
  deck.cyl(M.black, .045, .1, [-1.24, 1.73, -.4], 'y', 24); deck.cyl(M.black, .012, .95, [-1.24, 2.2, -.4], 'y', 12)
  deck.cyl(M.amber, .022, .05, [-1.24, 2.69, -.4], 'y', 16)

  // running gear, one per side
  for (const s of [1, -1]) {
    const z = s * .86, arm = P('arm' + s, V(0, 0, s * .42), .02)
    arm.add(link([.15, 1.06], [1.35, .5], .12, .1, .09), M.alu, [0, 0, z])
    arm.add(link([.15, 1.06], [-.68, .86], .12, .09, .09), M.alu, [0, 0, z])
    arm.add(link([-.68, .86], [0, .5], .09, .09, .07), M.aluDark, [0, 0, z - s * .085])
    arm.add(link([-.68, .86], [-1.35, .5], .09, .09, .07), M.aluDark, [0, 0, z - s * .085])
    arm.flip = s < 0
    for (const [x, y] of [[.15, 1.06], [-.68, .86]]) { arm.cyl(M.black, .075, .05, [x, y, z + s * .065], 'z', 32); arm.bolt([x, y, z + s * .1], 'z', .035) }
    for (const x of [-1.35, 0, 1.35]) {
      arm.cyl(M.black, .1, .2, [x, .5, z - s * .02], 'z', 32)
      const w = P('wheel', V(0, 0, s * .95), .03); w.wheel = true
      const c = [x, .5, s * 1.13]
      w.ring(M.rubber, .455, .37, .38, [0, 0, 0], 'z', 80)
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * PI * 2
        for (const k of [1, -1]) w.add(new RoundedBoxGeometry(.04, .035, .2, 2, .008).rotateY(k * .42).translate(0, .467, k * .093).rotateZ(a), M.rubber)
      }
      for (const k of [1, -1]) w.ring(M.alu, .385, .335, .05, [0, 0, k * .155], 'z')
      w.ring(M.black, .375, .355, .3, [0, 0, 0], 'z')
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * PI * 2
        w.add(link([.07, 0], [.35, 0], .05, .032, .06, false).rotateZ(a), M.alu, [0, 0, s * .08])
      }
      w.cyl(M.aluDark, .12, .12, [0, 0, s * .09], 'z'); w.cyl(M.black, .075, .03, [0, 0, s * .16], 'z', 32); w.cyl(M.amber, .03, .02, [0, 0, s * .178], 'z', 24)
      w.home = V(...c)
    }
  }

  // ultrasonic sensor
  const ear = P('listen', V(1.0, .1, 0), .1)
  ear.box(M.black, .07, .32, .92, [1.54, 1.15, 0], undefined, .03)
  ear.box(M.board, .02, .24, .82, [1.585, 1.15, 0], undefined, .006)
  for (const z of [-.23, .23]) {
    ear.cyl(M.alu, .135, .2, [1.68, 1.15, z], 'x', 56); ear.ring(M.steel, .145, .115, .03, [1.785, 1.15, z])
    ear.cyl(M.chip, .114, .012, [1.782, 1.15, z], 'x', 40)
    for (let i = -4; i <= 4; i++) { const h = Math.sqrt(.108 ** 2 - (i * .024) ** 2) * 2; ear.box(M.aluDark, .008, .006, h, [1.791, 1.15 + i * .024, z], undefined, .002); ear.box(M.aluDark, .008, h, .006, [1.793, 1.15, z + i * .024], undefined, .002) }
  }
  ear.box(M.gold, .03, .05, .1, [1.6, 1.15, 0], undefined, .006)

  // manipulator arm
  const act = P('act', V(-.35, 1.95, .1), .14), z = .3
  act.cyl(M.black, .2, .08, [-.2, 1.43, z]); act.cyl(M.alu, .15, .16, [-.2, 1.54, z]); act.box(M.black, .16, .24, .24, [-.2, 1.7, z], undefined, .04)
  act.cyl(M.alu, .115, .3, [-.2, 1.76, z], 'z')
  for (const k of [-.1, .1]) act.add(link([-.2, 1.76], [-.82, 2.42], .1, .085, .045), M.shell, [0, 0, z + k])
  act.cyl(M.black, .1, .27, [-.82, 2.42, z], 'z'); act.cyl(M.amber, .055, .285, [-.82, 2.42, z], 'z', 32); act.cyl(M.amber, .055, .315, [-.2, 1.76, z], 'z', 32)
  act.add(link([-.82, 2.42], [-.12, 2.86], .08, .06, .11), M.shell, [0, 0, z])
  act.cyl(M.black, .075, .19, [-.12, 2.86, z], 'z')
  act.add(link([-.12, 2.86], [.1, 2.8], .055, .05, .08, false), M.alu, [0, 0, z])
  act.box(M.black, .1, .14, .26, [.15, 2.785, z], [0, 0, -.27], .025)
  for (const k of [-1, 1]) {
    act.add(link([.15, 2.785], [.33, 2.75], .035, .03, .035, false), M.alu, [0, 0, z + k * .1])
    act.add(link([.33, 2.75], [.47, 2.64], .03, .018, .035, false), M.alu, [0, 0, z + k * .1])
    act.box(M.rubber, .1, .03, .045, [.41, 2.675, z + k * .1], [0, 0, -.67], .01)
  }

  // mast and camera head
  const see = P('see', V(.35, 1.85, 0), .08), hy = 2.5, hx = .9
  see.cyl(M.black, .17, .06, [hx, 1.42, 0]); for (let i = 0; i < 6; i++) see.bolt([hx + Math.cos(i * PI / 3) * .13, 1.455, Math.sin(i * PI / 3) * .13], 'y', .016)
  see.cyl(M.alu, .07, .72, [hx, 1.8, 0]); see.cyl(M.black, .1, .1, [hx, 1.62, 0]); see.cyl(M.black, .12, .12, [hx, 2.16, 0])
  see.box(M.shell, .56, .5, .8, [hx, hy, 0], undefined, .07)
  see.box(M.black, .05, .42, .72, [hx + .285, hy, 0], undefined, .02)
  see.box(M.aluDark, .4, .02, .6, [hx - .02, hy + .255, 0], undefined, .008)
  see.ring(M.alu, .075, .055, .06, [hx + .325, hy + .1, -.27]); see.cyl(M.chip, .056, .03, [hx + .32, hy + .1, -.27], 'x', 32)
  see.cyl(M.amber, .028, .03, [hx + .32, hy - .1, -.27], 'x', 24)
  for (const y of [-.16, .16]) for (const q of [-.32, .32]) see.bolt([hx + .315, hy + y, q], 'x', .016)
  for (const k of [1, -1]) { see.flip = k < 0; see.cyl(M.alu, .1, .05, [hx, hy, k * .415], 'z', 40); see.bolt([hx, hy, k * .445], 'z', .03) }

  // lens stack: slides apart along x during the dive
  const LX = hx + .31, LZ = .08, lens = []
  const L = (off, make) => { const p = new Part('lens'); make(p); p.done(); p.group.position.set(LX, hy, LZ); p.off = off; lens.push(p); see.group.add(p.group) }
  const R = .17
  L(0, p => { p.ring(M.alu, .235, R, .05, [.025, 0, 0]); p.ring(M.black, .205, R, .06, [.07, 0, 0]) })
  L(.3, p => { p.ring(M.black, .215, R + .008, .05, [.1, 0, 0]); p.ring(M.gold, .2155, .19, .012, [.1, 0, 0]); cap(p, .06, .1) })
  L(.62, p => { p.ring(M.alu, .218, R + .012, .035, [.14, 0, 0]); for (let i = 0; i < 40; i++) p.add(new RoundedBoxGeometry(.03, .01, .012, 1, .002).translate(0, .219, 0).rotateX(i / 40 * PI * 2), M.aluDark, [.14, 0, 0]) })
  L(.98, p => { p.ring(M.black, .225, R + .015, .07, [.185, 0, 0]); p.ring(M.amber, .2255, .2, .01, [.2, 0, 0]); cap(p, .07, .18) })
  L(1.38, p => p.ring(M.black, .235, .19, .06, [.235, 0, 0]))
  function cap(p, h, x) {
    const rr = R + .008, s = (rr * rr + h * h) / (2 * h), g = new THREE.SphereGeometry(s, 56, 12, 0, PI * 2, 0, Math.asin(rr / s))
    g.translate(0, -s + h * .5, 0); p.add(g, M.glass, [x, 0, 0], [0, 0, -PI / 2])
  }

  for (const p of parts) { p.done(); if (p.home) p.group.position.copy(p.home); p.base = p.group.position.clone(); root.add(p.group) }
  root.traverse(o => { if (o.material === M.glass) { o.castShadow = o.receiveShadow = false; o.renderOrder = 3; o.userData.glass = true } })

  const iris = V(LX + .012, hy, LZ), see0 = see
  const anchor = { see: V(1.25, 2.72, .15), listen: V(1.72, 1.02, .23), act: V(-.82, 2.42, .45) }
  const by = Object.fromEntries(parts.map(p => [p.group.name, p]))
  return {
    root, iris, irisRadius: R + .004, seeGroup: see.group,
    explode(t) {
      for (const p of parts) {
        const u = Math.min(1, Math.max(0, (t - p.delay) / (1 - .16))), e = 1 - Math.pow(1 - u, 3)
        p.group.position.copy(p.base).addScaledVector(p.explode, e)
      }
    },
    // turns the mast around its own axis
    look(a) { const g = see0.group, x = .9; g.rotation.y = a; if (a) { g.position.x += x - x * Math.cos(a); g.position.z += x * Math.sin(a) } },
    roll(a) { for (const p of parts) if (p.wheel) p.group.rotation.z = a },
    lens(t) { for (const p of lens) p.group.position.x = LX + p.off * t },
    lensPos() { return iris.clone().add(see0.group.position) },
    anchor(name) { return anchor[name].clone().add(by[name].group.position) },
  }
}
