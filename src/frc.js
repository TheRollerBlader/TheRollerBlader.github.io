import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Part } from './rover.js'
import { M } from './materials.js'
import { V, rng, ramp, lerp, clamp, sun, canvasTexture, corners, bbox, brackets, backdrop } from './util.js'

const PI = Math.PI
function robot(color, number) {
  const p = new Part('robot'), fabric = new THREE.MeshStandardMaterial({ color, roughness: .78 })
  p.box(M.black, .72, .09, .72, [0, .1, 0])
  for (const x of [-.3, .3]) for (const z of [-.3, .3]) { p.cyl(M.rubber, .05, .045, [x, .05, z], 'z', 28); p.cyl(M.alu, .034, .05, [x, .05, z], 'z', 24); p.cyl(M.black, .045, .1, [x, .2, z], 'y', 24) }
  for (const s of [-1, 1]) { p.box(fabric, .94, .13, .09, [0, .135, s * .425], undefined, .035); p.box(fabric, .09, .13, .76, [s * .425, .135, 0], undefined, .035) }
  // superstructure: hopper, intake and flywheel shooter
  for (const s of [-1, 1]) {
    p.box(M.alu, .62, .025, .025, [0, .28, s * .3]); p.box(M.alu, .025, .42, .025, [-.28, .4, s * .3]); p.box(M.alu, .025, .3, .025, [.24, .34, s * .3])
    p.box(M.alu, .58, .025, .02, [-.02, .55, s * .3], [0, 0, -.24]); p.box(M.black, .3, .2, .012, [-.1, .4, s * .315])
    p.cyl(M.amber, .03, .03, [.36, .3, s * .3], 'z', 24)
    p.box(M.alu, .24, .03, .02, [.36, .34, s * .28], [0, 0, -.5])
  }
  for (let i = 0; i < 3; i++) p.cyl(M.rubber, .032, .56, [.46 - i * .075, .29 + i * .055, 0], 'z', 24)
  p.cyl(M.black, .07, .5, [-.2, .62, 0], 'z', 36); for (const z of [-.15, 0, .15]) p.cyl(M.rubber, .085, .06, [-.2, .62, z], 'z', 36)
  p.box(M.aluDark, .02, .16, .5, [-.32, .66, 0], [0, 0, .4]); p.box(M.black, .3, .06, .22, [0, .19, 0]); p.box(M.shell, .1, .08, .07, [.05, .24, .16])
  p.cyl(M.black, .02, .05, [.2, .53, .3], 'x', 16)
  p.done(); const g = p.group
  if (number) {
    const t = canvasTexture(512, 96, (c, w, h) => { c.fillStyle = '#fff'; c.font = '700 92px Archivo Variable,Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(number, w / 2, h / 2 + 6) })
    for (const [x, z, r] of [[0, .4712, 0], [.4712, 0, PI / 2], [0, -.4712, PI], [-.4712, 0, -PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.56, .105), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7 })); m.position.set(x, .135, z); m.rotation.y = r; g.add(m) }
  }
  g.userData.pts = corners(.94, .13, .94, 0, .135, 0); return g
}

export function buildFrc(env, small) {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = .34; scene.fog = new THREE.Fog('#0a0a0b', 9, 34)
  scene.add(backdrop('#060607', '#0b0b0d'))
  const key = sun(scene, '#fff6e8', 3.1, [4, 11, 5], 7, small ? 1024 : 2048), fill = new THREE.PointLight('#5b7cff', 14, 12), fill2 = new THREE.PointLight('#ff5140', 14, 12)
  fill.position.set(-7.5, 2.4, 0); fill2.position.set(7.5, 2.4, 0); scene.add(fill, fill2)

  const carpet = canvasTexture(2048, 1024, (c, w, h) => {
    c.fillStyle = '#5c5e60'; c.fillRect(0, 0, w, h); const r = rng(3)
    for (let i = 0; i < 60000; i++) { const v = 70 + r() * 50; c.fillStyle = `rgba(${v},${v},${v + 2},.5)`; c.fillRect(r() * w, r() * h, 2, 2) }
    const L = (col, x, y, ww, hh) => { c.fillStyle = col; c.fillRect(x, y, ww, hh) }
    L('#e9e9e6', w / 2 - 5, 0, 10, h); L('#c4392b', w * .74, 0, 10, h); L('#2b57c4', w * .26 - 10, 0, 10, h)
    for (const [x, col] of [[w * .1, '#2b57c4'], [w * .9 - 10, '#c4392b']]) { L(col, x, h * .28, 10, h * .44) }
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 8).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: carpet, roughness: .95 })); floor.receiveShadow = true
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(70, 70).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: .6 })); outer.position.y = -.01; scene.add(floor, outer)

  // perimeter
  const rail = new Part('rail'), poly = new THREE.MeshPhysicalMaterial({ color: '#dfe8ef', roughness: .05, transparent: true, opacity: .1, clearcoat: 1, depthWrite: false })
  for (const s of [-1, 1.4]) { rail.box(M.alu, 16, .05, .05, [0, .51, s * 4]); rail.box(M.alu, 16, .05, .05, [0, .03, s * 4]); for (let i = 0; i <= 16; i++) rail.box(M.alu, .04, .5, .04, [-8 + i, .27, s * 4]); const g = new THREE.Mesh(new THREE.BoxGeometry(16, .46, .012), poly); g.position.set(0, .27, s * 4); scene.add(g) }
  for (const s of [-1, 1]) {
    const glow = new THREE.MeshStandardMaterial({ color: '#000', emissive: s < 0 ? '#2f63ff' : '#ff3b28', emissiveIntensity: 2.2 })
    for (let i = 0; i < 3; i++) { const z = -2.6 + i * 2.6; rail.box(M.black, .1, .95, 2.5, [s * 8.05, .47, z]); rail.box(M.alu, .08, 1.95, .05, [s * 8.05, .98, z - 1.28]); rail.box(glow, .06, .05, 2.3, [s * 8.0, .97, z]); const g = new THREE.Mesh(new THREE.BoxGeometry(.02, .95, 2.45), poly); g.position.set(s * 8.05, 1.45, z); scene.add(g) }
    rail.box(M.alu, .08, .06, 7.8, [s * 8.05, 1.95, 0])
    // scoring towers, simplified
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; rail.box(M.alu, .045, 1.5, .045, [s * 4.1 + Math.cos(a) * .55, .75, Math.sin(a) * .55]) }
    rail.ring(M.black, .66, .5, .1, [s * 4.1, 1.5, 0], 'y', 6); rail.ring(glow, .665, .63, .03, [s * 4.1, 1.58, 0], 'y', 6)
    rail.add(new THREE.CylinderGeometry(.6, .26, .42, 6, 1, true), M.aluDark, [s * 4.1, 1.28, 0])
  }
  rail.done(); scene.add(rail.group)

  // stands and lighting truss
  const r = rng(12), N = small ? 900 : 2200, seats = new THREE.InstancedMesh(new RoundedBoxGeometry(.34, .5, .26, 1, .08), new THREE.MeshStandardMaterial({ roughness: .9 }), N), m4 = new THREE.Matrix4(), col = new THREE.Color()
  const pal = ['#25272c', '#33363d', '#5a2a26', '#26375e', '#77715f', '#a9a59c', '#1b1c20']
  for (let i = 0; i < N; i++) {
    const row = Math.floor(r() * 11), side = r() < .72 ? -1 : 1, x = -14 + r() * 28, end = r() < .3
    if (end) m4.makeRotationY(PI / 2).setPosition((side) * (11 + row * .75), .7 + row * .5, -8 + r() * 16); else m4.makeTranslation(x, .7 + row * .5, side * (7 + row * .75))
    seats.setMatrixAt(i, m4); seats.setColorAt(i, col.set(pal[Math.floor(r() * pal.length)]).multiplyScalar(.3))
  }
  scene.add(seats)
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e0').multiplyScalar(4), fog: false }), truss = new Part('t')
  for (let k = -1; k <= 1; k++) { truss.box(M.aluDark, 20, .08, .08, [0, 7.2, k * 5 - 3]); for (let i = 0; i < 9; i++) truss.cyl(lamp, .13, .05, [-9 + i * 2.25, 7.1, k * 5 - 3], 'y', 20) }
  truss.done(); truss.group.children.forEach(c => c.castShadow = false); scene.add(truss.group)

  // game pieces
  const BR = .076, balls = [], ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BR, 28, 18), new THREE.MeshStandardMaterial({ color: '#f3c21a', roughness: .72 }), 90); ballMesh.castShadow = ballMesh.receiveShadow = true
  const near = [[.75, 1.35], [1.75, 1.75], [2.65, .75], [2.0, .1], [1.55, 1.0], [2.3, 2.15], [3.2, 1.5]]
  for (let i = 0; i < 90; i++) { const a = near[i], x = a ? a[0] : -6.5 + r() * 13, z = a ? a[1] : -3.7 + r() * (x < .4 ? 2.6 : 3.9); balls.push(V(x, BR, z)); ballMesh.setMatrixAt(i, m4.makeTranslation(x, BR, z)) }
  scene.add(ballMesh)
  const bots = [robot('#b8251b', '6369'), robot('#1f49b6'), robot('#1f49b6'), robot('#b8251b')]; bots.forEach(b => scene.add(b))
  const ballPts = corners(BR * 1.45, BR * 1.45, BR * 1.45)

  const pose = (b, x, z, a) => { b.position.set(x, 0, z); b.rotation.y = a }
  const base = { key: key.intensity, col: key.color.clone(), env: scene.environmentIntensity }
  const lights = [['#fff6e8', 1, 1], ['#ffd9a8', .8, .7], ['#bcd4ff', 1.1, 1.2], ['#fff', 1.7, 1.6], ['#ffc48a', .45, .4], ['#dfe6ff', .6, 1.7], ['#fff1d6', 1.3, .6], ['#c9b8ff', .7, .9], ['#ffffff', .3, .5]]
  const views = [null, [[-1.5, .5, 3.6], [1.4, .1, .6]], [[5.6, 3.2, 3.8], [.6, 0, .2]], [[1.2, .25, 3.0], [1.4, .2, 0]], [[-3.8, 1.9, -2.2], [1.1, .1, .8]], [[3.9, .7, -.9], [.9, .1, .9]], [[1.4, 5.4, 1.2], [1.2, 0, .8]], [[-2.4, .35, .4], [1.4, .25, .5]], [[4.6, 1.2, 3.0], [1.2, .2, .4]]]
  const tcam = new THREE.PerspectiveCamera(40, 1, .05, 80)

  function rects(T, W, H, mobile) {
    const u = ramp(T, 9.98, 10.28), nx = mobile ? 3 : 3, gap = mobile ? 8 : 12
    const box = mobile ? [W * .06, 74, W * .88, H * .43] : [W * .43, H * .17, W * .53, H * .66], tw = (box[2] - gap * (nx - 1)) / nx, th = (box[3] - gap * 2) / 3
    return views.map((_, i) => {
      const slot = [4, 0, 1, 2, 3, 5, 6, 7, 8][i], x = box[0] + (slot % 3) * (tw + gap), y = box[1] + Math.floor(slot / 3) * (th + gap)
      if (i === 0) return { x: lerp(0, x, u), y: lerp(0, y, u), w: lerp(W, tw, u), h: lerp(H, th, u), on: 1 }
      const on = ramp(T, 10.16 + i * .015, 10.26 + i * .015), k = lerp(.7, 1, on); return { x: x + tw * (1 - k) / 2, y: y + th * (1 - k) / 2, w: tw * k, h: th * k, on }
    })
  }
  const keys = [
    { t: 8.6, p: [3.2, .75, 6.4], a: [1.2, .3, .3], ox: .17 }, { t: 9.05, p: [1.75, .62, 3.85], a: [1.1, .3, .4], ox: .23, fov: 39, ma: [.55, .3, .3], mp: [1.5, .66, 4.0] }, { t: 9.6, p: [1.15, .56, 3.7], a: [1.15, .3, .4], ox: .23, fov: 39, ma: [.62, .3, .3], mp: [1.1, .6, 3.85] },
    { t: 10.25, p: [1.0, .55, 3.7], a: [1.3, .25, .4], ox: 0 }, { t: 11, p: [.7, .55, 3.7], a: [1.3, .25, .4], ox: 0 },
  ]
  return {
    scene, keys, fit: 1.35,
    update(T, time) {
      const u = clamp(T - 8.7, 0, 2), w = Math.sin(time * .6) * .04
      pose(bots[0], .35 + u * .38, .15 + u * .12 + w, -.5 - u * .25); pose(bots[1], 2.75 - u * .28, -.75 + w, 2.5 + u * .3); pose(bots[2], 3.3 - u * .4, -3.0, .3 + u * .2); pose(bots[3], -4.6 + u * .3, -2.9, 3 + w)
    },
    overlay(T, pr, W, H, mobile) {
      if (T > 9.98) return ''; const dark = mobile ? '<linearGradient id="sc" x1="0" y1="1" x2="0" y2="0"><stop offset=".3" stop-color="#0a0a0b"/><stop offset=".55" stop-color="#0a0a0b" stop-opacity="0"/></linearGradient>' : '<linearGradient id="sc"><stop offset=".1" stop-color="#0a0a0b" stop-opacity=".94"/><stop offset=".52" stop-color="#0a0a0b" stop-opacity="0"/></linearGradient>'
      let o = `<defs>${dark}</defs><rect width="${W}" height="${H}" fill="url(#sc)" opacity="${ramp(T, 8.9, 9.06) * (1 - ramp(T, 9.86, 9.98))}"/>`; const out = 1 - ramp(T, 9.86, 9.96)
      bots.slice(0, 3).forEach((b, i) => { b.updateMatrixWorld(); const on = ramp(T, 9.02 + i * .05, 9.12 + i * .05) * out, r = on > .01 && bbox(b.userData.pts, b.matrixWorld, pr); if (r) o += brackets(r, on, '#fff', i < 2 ? 'Bumper' : '') })
      near.forEach((_, i) => { const on = ramp(T, 9.1 + i * .035, 9.2 + i * .035) * out; if (on < .01) return; const r = bbox(ballPts, m4.makeTranslation(...balls[i].toArray()), pr); if (r) o += brackets(r, on, '#ffb02e', i === 0 || i === 1 ? 'Game piece' : '') })
      return o
    },
    // Second beat: the same field from nine cameras under nine lighting setups.
    tiles(T) { return T > 9.98 },
    drawTiles(T, renderer, target, cam, W, H, dpr, mobile) {
      let svg = ''; const R = rects(T, W, H, mobile); renderer.setRenderTarget(target)
      if (target) { target.viewport.set(0, 0, W * dpr, H * dpr); target.scissorTest = false } else { renderer.setViewport(0, 0, W, H); renderer.setScissorTest(false) }
      renderer.setRenderTarget(target); renderer.setClearColor(0x0a0a0b, 1); renderer.clear(); const lab = ramp(T, 10.34, 10.44) * (1 - ramp(T, 10.58, 10.64))
      R.forEach((r, i) => {
        if (r.on < .02) return
        let c = cam
        if (views[i]) { c = tcam; tcam.position.set(...views[i][0]); tcam.lookAt(...views[i][1]) } else { tcam.position.copy(cam.position); tcam.quaternion.copy(cam.quaternion); tcam.fov = cam.fov; c = tcam }
        c.fov = views[i] ? 40 : cam.fov; c.aspect = r.w / r.h; c.updateProjectionMatrix(); c.updateMatrixWorld()
        const [lc, li, le] = lights[i], y = H - r.y - r.h; key.color.set(lc); key.intensity = base.key * li * r.on; scene.environmentIntensity = base.env * le * r.on
        if (target) { target.viewport.set(r.x * dpr, y * dpr, r.w * dpr, r.h * dpr); target.scissor.copy(target.viewport); target.scissorTest = true; renderer.setRenderTarget(target) } else { renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h); renderer.setScissorTest(true) }
        renderer.render(scene, c); renderer.shadowMap.autoUpdate = false
        if (lab > .01) {
          const v = V(), pr = p => { v.copy(p).project(c); return [r.x + (v.x * .5 + .5) * r.w, r.y + (.5 - v.y * .5) * r.h, v.z] }
          const put = (b, col) => { if (!b) return; const l = Math.max(b[0], r.x), t = Math.max(b[1], r.y), rr = Math.min(b[2], r.x + r.w), bb = Math.min(b[3], r.y + r.h); if (rr - l > 3 && bb - t > 3) svg += `<rect x="${l.toFixed(1)}" y="${t.toFixed(1)}" width="${(rr - l).toFixed(1)}" height="${(bb - t).toFixed(1)}" fill="none" stroke="${col}" stroke-width="1.25" opacity="${lab}"/>` }
          bots.slice(0, 2).forEach(b => put(bbox(b.userData.pts, b.matrixWorld, pr), '#fff')); near.forEach((_, k) => put(bbox(ballPts, m4.makeTranslation(...balls[k].toArray()), pr), '#ffb02e'))
        }
      })
      renderer.shadowMap.autoUpdate = true; key.color.copy(base.col); key.intensity = base.key; scene.environmentIntensity = base.env
      if (target) { target.viewport.set(0, 0, W * dpr, H * dpr); target.scissorTest = false } else { renderer.setViewport(0, 0, W, H); renderer.setScissorTest(false) }
      return svg
    },
  }
}
