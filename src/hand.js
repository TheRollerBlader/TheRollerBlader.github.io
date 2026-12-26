import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Part, extrude, circle } from './rover.js'
import { M } from './materials.js'
import { V, ramp, lerp, clamp, sun, backdrop, f1 } from './util.js'

// Right hand, palm toward the viewer, so the thumb is on the viewer's right.
const BASE = [V(.33, .98), V(.11, 1.04), V(-.115, .99), V(-.33, .88)], LEN = [[.46, .29, .22], [.52, .33, .23], [.47, .31, .22], [.36, .23, .19]]
const CURL = [1.5, 1.72, 1.0, 0], UP = [.04, .06, .04, 0], TL = [.4, .34, .27], CMC = V(.27, .2, .06)
const T = (...p) => p.map(a => V(...a))
const POSE = {
  open: { f: [[0.02, .05, .03, -.12], [0, .04, .03, -.02], [.02, .05, .03, .08], [.05, .06, .04, .2]], t: T([.6, .44, .14], [.86, .68, .18], [1.03, .9, .2]) },
  K: { f: [[0, .04, .02, -.05], [.72, .06, .03, 0], CURL, CURL], t: T([.5, .55, .22], [.36, .86, .4], [.25, 1.1, .5]) },
  R: { f: [[.08, .05, .03, .17], [-.07, .04, .06, -.2], CURL, CURL], t: T([.48, .48, .28], [.22, .68, .5], [-.05, .74, .58]) },
  I: { f: [CURL, CURL, CURL, [.02, .05, .03, .06]], t: T([.5, .48, .3], [.27, .72, .53], [.0, .78, .6]) },
  S: { f: [CURL, CURL, CURL, CURL], t: T([.5, .48, .3], [.3, .74, .54], [.03, .82, .62]) },
  H: { f: [[.02, .03, .02, .0], [.02, .03, .02, -.03], CURL, CURL], t: T([.48, .5, .28], [.22, .7, .5], [-.04, .72, .56]), side: 1 },
}
const SEQ = [[12.6, 'open'], [13.0, 'K'], [13.32, 'R'], [13.62, 'I'], [13.9, 'S'], [14.16, 'H'], [14.46, 'open']], LETTERS = 'KRISH'
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20], [5, 9], [9, 13], [13, 17], [0, 17]]

export function buildHand(env, small) {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = .8; scene.add(backdrop('#d2d1cd', '#c6c5c1'))
  sun(scene, '#fffaf0', 2.4, [3, 5, 6], 2.4, small ? 1024 : 2048)
  const root = new THREE.Group(); scene.add(root)
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 9), own = new Map(), mat = m => { if (!own.has(m)) { const c = m.clone(); c.clippingPlanes = [cut]; c.clipShadows = true; c.side = THREE.DoubleSide; own.set(m, c) } return own.get(m) }
  const SH = mat(M.shell), BK = mat(M.black), AL = mat(M.alu), AM = mat(M.amber), RB = mat(M.rubber), ST = mat(M.steel)

  // palm
  const palm = new Part('palm'), s = new THREE.Shape(); s.moveTo(-.25, .02); s.lineTo(.22, .02); s.quadraticCurveTo(.42, .1, .46, .42); s.lineTo(.47, .84); s.quadraticCurveTo(.46, .93, .36, .94); s.lineTo(.02, .97); s.quadraticCurveTo(-.3, .92, -.42, .82); s.quadraticCurveTo(-.49, .74, -.46, .6); s.lineTo(-.34, .1); s.quadraticCurveTo(-.32, .03, -.25, .02)
  palm.add(extrude(s, .2, .035), SH, [0, 0, -.03])
  const pad = new THREE.Shape(); pad.moveTo(-.2, .14); pad.lineTo(.12, .14); pad.quadraticCurveTo(.2, .4, .33, .56); pad.lineTo(.34, .78); pad.lineTo(-.33, .74); pad.closePath(); for (const x of [-.18, -.02, .14]) pad.holes.push(circle(x, .62, .035))
  palm.add(extrude(pad, .04, .012), BK, [0, 0, .085])
  palm.cyl(BK, .2, .1, [0, -.05, -.03], 'y', 48); palm.cyl(AL, .235, .06, [0, -.13, -.03], 'y', 56); palm.cyl(AM, .222, .025, [0, -.18, -.03], 'y', 56); palm.cyl(BK, .22, .16, [0, -.28, -.03], 'y', 56, .215)
  for (const b of BASE) { palm.cyl(BK, .092, .17, [b.x, b.y - .02, 0], 'x', 32); palm.cyl(AL, .05, .19, [b.x, b.y - .02, 0], 'x', 28) }
  for (const [x, y] of [[-.3, .66], [.36, .66], [-.15, .2], [.1, .2]]) palm.cyl(ST, .02, .02, [x, y, .112], 'z', 16)
  palm.done(); root.add(palm.group)

  const bones = []
  const bone = (len, w, tip) => {
    const p = new Part('b'), g = w * .5
    p.cyl(BK, w * .47, w * .92, [0, 0, 0], 'x', 32); p.cyl(AL, w * .24, w * 1.04, [0, 0, 0], 'x', 24)
    p.box(AL, w * .42, len * .9, w * .4, [0, len * .5, -w * .05], undefined, .02)
    if (tip) { p.box(SH, w * .86, len * .74, w * .78, [0, len * .62, -w * .06], undefined, w * .3); p.box(RB, w * .7, len * .6, w * .3, [0, len * .64, w * .24], undefined, w * .14) }
    else { p.box(SH, w * .88, len * .62, w * .8, [0, len * .52, -w * .04], undefined, w * .2); p.box(BK, w * .5, len * .4, w * .1, [0, len * .52, w * .37], undefined, w * .04) }
    p.done(); root.add(p.group); bones.push(p.group); return p.group
  }
  const fb = LEN.map((l, i) => l.map((n, k) => bone(n, [.2, .205, .2, .175][i] * (1 - k * .07), k === 2))), tb = TL.map((n, k) => bone(n, .215 * (1 - k * .06), k === 2))

  const lm = Array.from({ length: 21 }, () => V()), x = V(1), y = V(), z = V(), m = new THREE.Matrix4(), flip = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(1, 0, 0), V(0, 0, -1))), id = new THREE.Quaternion(), C = V(0, .82, 0)
  function place(g, a, b, hint) { y.copy(b).sub(a).normalize(); z.crossVectors(hint, y).normalize(); const xx = V().crossVectors(y, z); m.makeBasis(xx, y, z); g.quaternion.setFromRotationMatrix(m); g.position.copy(a) }
  let word = 0, cur = 0
  function set(Tm) {
    let i = 0; while (i < SEQ.length - 2 && Tm > SEQ[i + 1][0]) i++
    const A = POSE[SEQ[i][1]], B = POSE[SEQ[i + 1][1]], u = ramp(Tm, SEQ[i + 1][0] - .14, SEQ[i + 1][0]); lm[0].set(0, -.02, 0)
    BASE.forEach((b, n) => {
      const fa = A.f[n], fbb = B.f[n], a = k => lerp(fa[k], fbb[k], u), sp = a(3); let ang = 0; const p = b.clone(), idx = 5 + n * 4, hint = V(Math.cos(sp), Math.sin(sp), 0); lm[idx].copy(p)
      for (let k = 0; k < 3; k++) { ang += a(k); const c = Math.cos(ang), nx = p.clone().add(V(-Math.sin(sp) * c, Math.cos(sp) * c, Math.sin(ang)).multiplyScalar(LEN[n][k])); place(fb[n][k], p, nx, hint); p.copy(nx); lm[idx + k + 1].copy(nx) }
    })
    const p = CMC.clone(); lm[1].copy(p)
    for (let k = 0; k < 3; k++) { const want = A.t[k].clone().lerp(B.t[k], u), nx = p.clone().add(want.sub(p).normalize().multiplyScalar(TL[k])); place(tb[k], p, nx, V(.75, -.1, -.65)); p.copy(nx); lm[2 + k].copy(nx) }
    root.quaternion.slerpQuaternions(A.side ? flip : id, B.side ? flip : id, u); root.position.copy(C).sub(C.clone().applyQuaternion(root.quaternion)); root.updateMatrixWorld()
    word = 0; cur = -1; for (let k = 1; k <= 5; k++) if (Tm >= SEQ[k][0] - .02) { word = k; if (Tm < SEQ[k + 1][0] - .12) cur = k - 1 }
  }
  const w = V()
  return {
    scene, fit: 1.5,
    keys: [{ t: 12.6, p: [.9, 1.5, 6.6], a: [0, .66, 0], ox: .18 }, { t: 13.05, p: [.75, 1.15, 5.3], a: [0, .66, 0], ox: .18 }, { t: 14, p: [-.55, 1.0, 5.2], a: [0, .66, 0], ox: .18 }, { t: 14.45, p: [0, .95, 5.2], a: [0, .66, 0], ox: .18 }, { t: 15, p: [0, .9, 5.0], a: [0, .66, 0], ox: .18 }],
    update(T, time) { set(T); root.rotation.y += Math.sin(time * .5) * .03; root.updateMatrixWorld(); cut.constant = T < 14.4 ? 9 : lerp(2.4, -1.1, ramp(T, 14.4, 14.62)) },
    points(pr) { return lm.map(p => pr(w.copy(p).applyMatrix4(root.matrixWorld))) },
    overlay(T, pr, W, H, mobile) {
      const on = ramp(T, 12.92, 13.05); if (on < .01) return ''
      const p = this.points(pr), line = on * (1 - ramp(T, 14.62, 14.72))
      let o = `<g opacity="${line}" stroke="#d98200" stroke-width="2">${BONES.map(([a, b]) => `<path d="M${f1(p[a][0])} ${f1(p[a][1])}L${f1(p[b][0])} ${f1(p[b][1])}"/>`).join('')}</g>`
      if (T < 14.62) o += `<g opacity="${on}" fill="#ffb02e" stroke="#17181a" stroke-width="1.25">${p.map(a => `<circle cx="${f1(a[0])}" cy="${f1(a[1])}" r="${mobile ? 3.5 : 4.5}"/>`).join('')}</g>`
      const wo = on * (1 - ramp(T, 14.5, 14.6)), sz = mobile ? 28 : 42, cx = mobile ? W / 2 : W * .68, yy = mobile ? H * .61 : H * .93
      if (wo > .01) o += `<g opacity="${wo}" text-anchor="middle">${[...LETTERS].map((c, i) => `<text class="ltr" style="font-size:${sz}px" x="${cx + (i - 2) * sz * 1.05}" y="${yy}" fill="#17181a" opacity="${i < word ? (i === cur || cur < 0 ? 1 : .45) : .12}">${c}</text>`).join('')}</g>`
      return o
    },
  }
}
