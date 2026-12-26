import * as THREE from 'three'
import { Part, extrude, circle, poly, crisp } from './rover.js'
import { M, NOISE } from './materials.js'
import { V, rng, ramp, lerp, clamp, sun, backdrop, canvasTexture, untone, f1 } from './util.js'

// A centering ring is sketched, extruded and drilled, then slides into the rocket it belongs to.
// Rocky follows Krish's OpenRocket file: every size below is in millimetres measured up from the tail.
// The scene keeps the ring at .5 radius, so 40.5 mm (the real ring's diameter) is one unit, then the rocket is shrunk by KR to fit.
const PI = Math.PI, RO = .5, RB = .3, HR = .05, HC = .4, TH = .11, GROUND = -2.2, KR = .471, MM = 1 / 40.5, RING = 110.8
const zz = mm => (mm - RING) * MM
export function buildMake(env, small) {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = .85
  const paper = '#e4e3df', skyU = { k: { value: 0 }, p: { value: untone(paper) } }
  const dome = backdrop(paper); dome.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: skyU, vertexShader: dome.material.vertexShader,
    fragmentShader: `varying float y;uniform float k;uniform vec3 p;void main(){vec3 s=mix(vec3(.83,.88,.89),vec3(.36,.6,.82),smoothstep(-.02,.42,y));s=mix(s,vec3(.2,.42,.7),smoothstep(.35,1.,y));gl_FragColor=vec4(mix(p,s,k),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }); scene.add(dome)
  const key = sun(scene, '#fff6e6', 2.6, [5, 12, 7], 7, small ? 1024 : 2048), keyOff = key.position.clone()

  // ---------- the part ----------
  const spin = new THREE.Group(), ringMat = M.alu.clone(), metal = M.alu.clone(), PHEN = new THREE.Color('#9c6b3f'); ringMat.clippingPlanes = null; scene.add(spin)
  const cache = []; const N = 14
  const ringGeo = k => cache[k] ??= (() => { const s = new THREE.Shape(); s.absarc(0, 0, RO, 0, PI * 2, false); s.holes.push(circle(0, 0, RB)); if (k) for (let i = 0; i < 6; i++) s.holes.push(circle(Math.cos(i * PI / 3) * HC, Math.sin(i * PI / 3) * HC, HR * k / N))
    const g = new THREE.ExtrudeGeometry(s, { depth: TH - .024, bevelThickness: .012, bevelSize: .012, bevelOffset: -.012, bevelSegments: 3, curveSegments: 56 }); g.rotateX(-PI / 2); g.translate(0, .012, 0); return g })()
  const ring = new THREE.Mesh(ringGeo(0), ringMat); ring.castShadow = ring.receiveShadow = true; spin.add(ring)
  const lineM = new THREE.LineBasicMaterial({ color: '#17181a', transparent: true, toneMapped: false })
  const circ = (x, z, r, n = 96) => { const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: n + 1 }, (_, i) => V(x + Math.cos(i / n * PI * 2) * r, 0, z + Math.sin(i / n * PI * 2) * r))), l = new THREE.Line(g, lineM); l.userData.n = n + 1; spin.add(l); return l }
  const sketch = [circ(0, 0, RO, 160), circ(0, 0, RB, 128), ...Array.from({ length: 6 }, (_, i) => circ(Math.cos(i * PI / 3) * HC, Math.sin(i * PI / 3) * HC, HR, 48))]
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: canvasTexture(256, 256, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 12, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(20,18,15,.34)'); g.addColorStop(.3, 'rgba(20,18,15,.22)'); g.addColorStop(.6, 'rgba(20,18,15,.07)'); g.addColorStop(.82, 'rgba(20,18,15,.015)'); g.addColorStop(1, 'rgba(20,18,15,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w) }) })); shadow.position.y = -.22; scene.add(shadow)

  // ---------- the rocket ----------
  const rocket = new THREE.Group(), body = new THREE.Group(); scene.add(rocket); rocket.add(body)
  const mk = m => { const c = m.clone(); c.clippingPlanes = null; return c }
  const paint = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .38, clearcoat: .6, clearcoatRoughness: .25, ...o })
  const BK = mk(M.black), AL = mk(M.alu), DK = mk(M.aluDark), CARD = new THREE.MeshStandardMaterial({ color: '#b98d5c', roughness: .85, side: THREE.DoubleSide })
  const BLUE = paint('#3f82d0', { side: THREE.DoubleSide }), WHITE = paint('#f3f2ee'), GREY = paint('#aab2ba'), FIN = paint('#e3a04a', { roughness: .55, clearcoat: .2 }), FOAM = new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: .95 })
  const CAPS = new THREE.MeshPhysicalMaterial({ color: '#d8c04a', roughness: .6, transparent: true, opacity: .38, depthWrite: false }), EGG = paint('#fbf0dc', { roughness: .5, clearcoat: .1 }), PETG = paint('#ee8236'), CLOTH = new THREE.MeshStandardMaterial({ color: '#9a78dc', roughness: .8 }), NOMEX = new THREE.MeshStandardMaterial({ color: '#e8d25a', roughness: .9 })
  const turn = .55, lo = new THREE.Group(), hi = new THREE.Group(); body.add(lo, hi)
  const inner = [lo, hi].map(g => { const i = new THREE.Group(); i.scale.setScalar(KR); i.rotation.y = turn; g.add(i); return i })
  // off is how far each part sits from its place when the rocket is pulled apart, in scene units.
  const pieces = [], P = (g, off, make) => { const p = new Part('p'); make(p); p.done(); p.off = off / KR; pieces.push(p); inner[g].add(p.group); return p }
  const tube = (p, m, ro, ri, a, b) => p.ring(m, ro * MM, ri * MM, (b - a) * MM, [0, zz((a + b) / 2), 0], 'y', 96), rod = (p, m, rr, a, b) => p.cyl(m, rr * MM, (b - a) * MM, [0, zz((a + b) / 2), 0], 'y', 64)
  const lathe = (p, m, pts) => p.add(new THREE.LatheGeometry(crisp(pts.map(([q, z]) => [q * MM, zz(z)])), 96), m)
  // motor mount, F44W motor, printed retainer
  P(0, -.95, p => { tube(p, CARD, 12.4, 11.6, 3.4, 114); rod(p, BK, 11.5, -3, 67); tube(p, DK, 17, 10, -7, 0); tube(p, CARD, 11.6, 8, 67, 73) })
  // BT-60 booster with three balsa fins: root 130, tip 65, span 69.75, straight trailing edge
  P(0, 1.75, p => { tube(p, BLUE, 20.79, 20.25, 0, 150); const fin = extrude(poly([[20.4, 0], [20.4, 130], [90.5, 65], [90.5, 0]].map(([x, z]) => [x * MM, zz(z)])), 4.76 * MM, .03); for (let i = 0; i < 3; i++) p.add(fin.clone().rotateY(-PI / 2 + i * PI * 2 / 3), FIN) })
  // transition BT-80 to BT-60, with both shoulders
  P(0, 2.4, p => lathe(p, GREY, [[18.8, 125], [20.2, 125], [20.2, 150], [20.79, 150], [33.02, 215], [32.4, 215], [32.4, 245], [31, 245], [31, 215], [18.8, 150], [18.8, 125]]))
  const packed = [P(1, 2.3, p => { rod(p, CLOTH, 28, 307, 357); rod(p, NOMEX, 29.5, 282, 306) })]
  // BT-80 payload tube and its launch lug
  P(1, 4.3, p => { tube(p, BLUE, 33.02, 32.48, 215, 615); p.ring(CARD, 4.57 * MM, 3.5 * MM, 76 * MM, [0, zz(263), -37.6 * MM], 'y', 32) })
  P(1, 7.6, p => { rod(p, CARD, 32.3, 361.8, 365); tube(p, PETG, 31.5, 29, 365.5, 395) })
  P(1, 7.9, p => { for (const z of [501.5, 438.5]) { const e = new THREE.SphereGeometry(21.5 * MM, 48, 32); e.scale(1, 1.326, 1); p.add(e, EGG, [0, zz(z), 0]) } rod(p, CAPS, 32.2, 396, 545) })
  P(1, 8.25, p => { tube(p, FOAM, 32.25, 12.4, 545, 570); rod(p, BK, 12, 552.5, 566) })
  // 150 mm ogive nose
  P(1, 8.6, p => { const L = 150, R0 = 33.02, q = (R0 * R0 + L * L) / (2 * R0), pts = []; for (let i = 0; i <= 48; i++) { const x = L * (1 - Math.pow(i / 48, 1.4)); pts.push(new THREE.Vector2(Math.max(0, Math.sqrt(q * q - (L - x) ** 2) + R0 - q) * MM, zz(765 - x))) } p.add(new THREE.LatheGeometry(pts, 96), WHITE); lathe(p, WHITE, [[0, 570], [32.4, 570], [32.4, 615], [33.02, 615]]) })
  const aft = new THREE.Mesh(ringGeo(0), ringMat); aft.scale.y = .72; aft.castShadow = true; inner[0].add(aft)

  // ---------- launch site ----------
  const site = new THREE.Group(); scene.add(site)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(420, 64).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: 0 } }, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform float o;${NOISE}
    void main(){float d=length(w.xz),n=fbm(vec3(w.xz*.05,1.)),f=fbm3(vec3(w.xz*1.1,4.));vec2 c=floor(w.xz/46.+.3);float plot=h31(vec3(c,3.));
    vec3 g=mix(vec3(.17,.25,.07),vec3(.38,.36,.15),smoothstep(.3,.7,n));g=mix(g,mix(vec3(.13,.24,.07),vec3(.44,.38,.2),plot),smoothstep(30.,70.,d)*.75);g*=.72+.55*f*smoothstep(90.,0.,d)+.25*smoothstep(0.,90.,d);
    vec2 e=abs(fract(w.xz/46.+.3)-.5);g=mix(g,vec3(.5,.46,.36),smoothstep(.488,.494,max(e.x,e.y))*step(30.,d));
    vec3 haze=vec3(.83,.88,.89);float a=length(w-cameraPosition);g=mix(g,haze,smoothstep(50.,330.,a));gl_FragColor=vec4(g*1.25,o*smoothstep(420.,300.,d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); ground.position.y = GROUND; ground.renderOrder = -5; site.add(ground)
  const gs = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-PI / 2), new THREE.ShadowMaterial({ color: '#10160a', opacity: 0, depthWrite: false })); gs.renderOrder = -4; gs.position.y = GROUND + .01; gs.receiveShadow = true; site.add(gs)
  const pad = new Part('pad'); pad.box(DK, 1.9, .06, 1.9, [0, GROUND + .55, 0]); pad.cyl(AL, .034, 9.5, [-Math.sin(turn) * .437, GROUND + 5.2, -Math.cos(turn) * .437], 'y', 24)
  for (const a of [0, 1, 2]) { const t = a * PI * 2 / 3 + .5, x = Math.cos(t), z = Math.sin(t); pad.box(BK, 1.9, .09, .12, [x * 1.1, GROUND + .3, z * 1.1], [0, -t, 0]); pad.cyl(DK, .16, .06, [x * 2, GROUND + .06, z * 2]) }
  pad.cyl(BK, .16, .5, [0, GROUND + .3, 0]); pad.done(); site.add(pad.group); const padMats = pad.group.children

  // exhaust
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.2, 2.4, 32, 20, true).rotateX(PI).translate(0, -2.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, a: { value: 0 } },
    vertexShader: 'varying float h;uniform float t;void main(){h=(-position.y-1.3)/2.4;vec3 p=position;p.xz*=1.+.12*sin(t*50.+p.y*9.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader: 'varying float h;uniform float a;void main(){vec3 c=mix(vec3(2.2,1.9,1.4),vec3(1.8,.5,.05),smoothstep(0.,.55,h));gl_FragColor=vec4(c,a*pow(1.-clamp(h,0.,1.),1.4));}' })); body.add(flame)
  const puff = canvasTexture(256, 256, (c, w) => { const r = rng(21); for (let i = 0; i < 60; i++) { const a = r() * PI * 2, d = Math.sqrt(r()) * 62, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d * .8, R = 24 + r() * 36, g = c.createRadialGradient(x, y - R * .2, 0, x, y, R), v = 255 - Math.max(0, (y - w / 2)) * .5; g.addColorStop(0, `rgba(${v},${v},${v + 2},.3)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(0, 0, w, w) } })
  const sprite = (o, rot, c = '#ffffff') => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, opacity: o, depthWrite: false, rotation: rot, color: c })); scene.add(s); return s }
  const r = rng(5), smoke = Array.from({ length: small ? 46 : 80 }, (_, i) => { const s = sprite(0, r() * 6, '#e9e6e0'); s.userData = { u: i / (small ? 46 : 80), a: r() * 6.28, d: r(), y: r() }; return s })
  const clouds = Array.from({ length: small ? 26 : 44 }, () => { const s = sprite(0, r() * .6 - .3), a = r() * 6.28, d = 14 + r() * 46; s.position.set(Math.cos(a) * d, 24 + r() * 62, Math.sin(a) * d - 8); const k = 14 + r() * 22; s.scale.set(k * 1.5, k * .75, 1); s.userData.o = .55 + r() * .4; return s })

  // parachute
  const CR = 2.73, CL = 4.4, chute = new THREE.Group(), cg = new THREE.SphereGeometry(CR, 64, 20, 0, PI * 2, 0, PI * .42), cc = [], cp = cg.attributes.position, A = new THREE.Color('#8f6bd6'), B = new THREE.Color('#a98ae4')
  for (let i = 0; i < cp.count; i++) { const a = Math.atan2(cp.getZ(i), cp.getX(i)), g = Math.floor((a + PI) / (PI * 2) * 8 - 1e-4), k = Math.pow(Math.abs(Math.sin((a + PI) * 4)), .5), e = 1 - (cp.getY(i) / CR); cp.setXYZ(i, cp.getX(i) * (1 - .07 * (1 - k) * e), cp.getY(i) * .86 - (1 - k) * -.1 * e, cp.getZ(i) * (1 - .07 * (1 - k) * e)); (g % 2 ? A : B).toArray(cc, i * 3) }
  cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); cg.computeVertexNormals()
  const canopy = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75 })); canopy.position.y = CL; canopy.castShadow = true
  const cord = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, e = PI * .42; cord.push(V(0, 0, 0), V(Math.cos(a) * CR * Math.sin(e), CL + CR * Math.cos(e) * .86, Math.sin(a) * CR * Math.sin(e))) }
  chute.add(canopy, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cord), new THREE.LineBasicMaterial({ color: '#3a3a38' }))); chute.position.y = 7.55; body.add(chute)
  // The tube comes apart at the transition, so both halves hang from the parachute.
  const joint = zz(215) * KR, tie = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([V(), V(), V(), V()]), new THREE.LineBasicMaterial({ color: '#3a3a38' })); tie.frustumCulled = false; body.add(tie)
  const hang = (g, i, s, x, y, rot) => { const a = rot * s, px = x * s, py = lerp(joint, y, s); g.rotation.z = a; g.position.set(px + Math.sin(a) * joint, py - Math.cos(a) * joint, 0); const c = tie.geometry.attributes.position; c.setXYZ(i * 2, 0, 7.55, 0); c.setXYZ(i * 2 + 1, px, py, 0); c.needsUpdate = true }

  let yaw = 0, vel = 0, h = 0, t0 = 0
  return {
    scene, fit: 1.52, near: .05, far: 900,
    drag(dx) { vel = dx * .009; yaw += vel }, held: false,
    keys: [
      { t: 14.5, p: [0, 3.0, .3], a: [0, 0, 0], ox: .2, fov: 30 }, { t: 15.5, p: [0, 3.0, .3], a: [0, 0, 0], ox: .2, fov: 30 }, { t: 15.98, p: [1.1, 1.75, 2.3], a: [0, .02, 0], ox: .19, fov: 30 }, { t: 16.6, p: [.9, 1.6, 2.35], a: [0, .02, 0], ox: .19, fov: 30 },
      { t: 17.02, p: [7, 9.8, 31], a: [0, 6.95, 0], ox: .13, fov: 30, roll: -1.02, mk: 1.25 }, { t: 17.18, p: [7, 9.8, 31], a: [0, 6.95, 0], ox: .13, fov: 30, roll: -1.02, mk: 1.25 }, { t: 17.56, p: [6, 5, 16.5], a: [0, 3.1, 0], ox: .19, fov: 30, roll: -.8 },
      { t: 18.0, p: [3.2, -.5, 20.6], mp: [3.2, 1.7, 20.6], a: [0, 3.05, 0], ox: .18, fov: 30 }, { t: 18.2, p: [3.2, -.5, 20.6], mp: [3.2, 1.7, 20.6], a: [0, 3.05, 0], ox: .18, fov: 30 }, { t: 18.65, p: [6, -3, 17], a: [0, 1.6, 0], ox: .18, fov: 34, fol: 1 },
      { t: 19.05, p: [-5, 8.4, 30], a: [0, 6.7, 0], ox: .18, fov: 34, fol: 1 }, { t: 20, p: [-8, 6.9, 30], a: [0, 6.7, 0], ox: .18, fov: 34, fol: 1 },
    ],
    get height() { return h },
    update(T, time, reduced) {
      const dt = Math.min(.05, Math.max(0, time - t0)); t0 = time
      const cad = T < 17.3, ext = ramp(T, 15.56, 15.86), hole = Math.round(ramp(T, 15.9, 16.12) * N), free = ramp(T, 15.8, 16.0) * (1 - ramp(T, 16.6, 16.85))
      ring.geometry = ringGeo(hole); ring.scale.y = Math.max(.001, ext); ring.visible = ext > .002
      sketch.forEach((l, i) => { l.geometry.setDrawRange(0, Math.ceil(l.userData.n * ramp(T, 14.98 + i * .035, 15.16 + i * .035))) }); lineM.opacity = 1 - ramp(T, 16.0, 16.14); sketch.forEach(l => { l.visible = lineM.opacity > .01; l.position.y = TH * ext + .003 })
      if (!this.held) { vel *= Math.exp(-dt * 2.2); yaw += vel * dt * 60 + (reduced ? 0 : dt * .22 * free) }
      const fit = ramp(T, 16.62, 16.98)
      // On its way in, the sample ring becomes Rocky's own: plain, thinner, kraft phenolic.
      if (T > 16.6) { ring.geometry = ringGeo(Math.round(N * (1 - fit))); ring.scale.y = lerp(1, .72, fit) } ringMat.color.copy(metal.color).lerp(PHEN, fit); ringMat.metalness = metal.metalness * (1 - fit); ringMat.roughness = lerp(metal.roughness, .75, fit)
      const back = Math.round(yaw / (PI / 3)) * (PI / 3); spin.rotation.y = lerp(back, yaw, free); spin.rotation.x = free * .12 * Math.sin(time * .7)
      shadow.material.opacity = ext * (1 - ramp(T, 16.5, 16.75)); shadow.visible = shadow.material.opacity > .01

      const ex = 1 - ramp(T, 17.16, 17.52), inn = ramp(T, 16.62, 17.0); rocket.visible = T > 16.6; spin.visible = T < 17.6
      for (const p of pieces) p.group.position.y = p.off * ex + (1 - inn) * Math.sign(p.off || 1) * 22
      aft.position.y = zz(0) + ex * .84 / KR; aft.visible = inn > .3
      const day = ramp(T, 17.6, 17.94); skyU.k.value = day; ground.material.uniforms.o.value = day; gs.material.opacity = .42 * day; site.visible = day > .001; scene.environmentIntensity = lerp(.85, .72, day)
      pad.group.scale.setScalar(Math.max(.001, ramp(T, 17.66, 17.96)))
      const up = clamp((T - 18.2) / .85); h = 62 * up * up * (1.6 - .6 * up); if (T > 19.05) h = 62 - (T - 19.05) * 7
      const sway = ramp(T, 19.05, 19.25); rocket.position.y = h; spin.position.y = h; body.rotation.z = sway * (.16 + Math.sin(time * .8) * .05); body.rotation.x = sway * Math.sin(time * .6) * .04; spin.rotation.z = body.rotation.z; spin.scale.setScalar(lerp(1, KR, fit))
      const part = ramp(T, 19.04, 19.24); hang(lo, 0, part, -1.0, 5.4, .1); hang(hi, 1, part, .95, 6.2, PI + .06); tie.visible = part > .05; packed.forEach(p => p.group.visible = part < .02)
      const burn = ramp(T, 18.14, 18.19) * (1 - ramp(T, 18.86, 18.94)); flame.visible = burn > .01; flame.material.uniforms.a.value = burn; flame.material.uniforms.t.value = time; flame.scale.y = .9 + .1 * Math.sin(time * 60)
      const op = ramp(T, 19.06, 19.24); chute.visible = op > .01; chute.scale.set(Math.max(.02, op), Math.max(.05, ramp(T, 19.04, 19.14)), Math.max(.02, op))
      const s0 = ramp(T, 18.14, 18.24); smoke.forEach(s => {
        const { u, a, d, y } = s.userData, low = u < .38; s.visible = s0 > .01 && T < 19.2; if (!s.visible) return
        if (low) { const g = s0 * (1 + clamp(T - 18.24, 0, .5) * 1.6); s.position.set(Math.cos(a) * (1 + d * 5) * g, GROUND + .5 + y * 1.3 * g, Math.sin(a) * (1 + d * 5) * g); s.scale.setScalar((1.6 + d * 2.4) * g); s.material.opacity = .62 * s0 }
        else { const yy = GROUND + Math.max(0, h - 1.2) * (u - .38) / .62, age = (h - yy + GROUND) / 62; s.position.set(Math.cos(a) * (.25 + age * 2.2), yy + 1, Math.sin(a) * (.25 + age * 2.2)); s.scale.setScalar(.9 + age * 9 + d * .8); s.material.opacity = clamp(h / 5) * .66 * (1 - age * .6) * (1 - ramp(T, 18.95, 19.2)) }
      })
      const cl = ramp(T, 18.2, 18.5); clouds.forEach(c => { c.visible = cl > .01; c.material.opacity = c.userData.o * cl })
      key.position.copy(keyOff); key.position.y += h; key.target.position.set(0, h + (cad ? 0 : 2.4), 0)
      canopy.material.opacity = 1
    },
    // Where the 21 hand landmarks land on the sketch: 9 on the rim, 6 on the bore, 6 hole centres.
    points(pr) { const o = []; for (let i = 0; i < 9; i++) o.push([RO, i / 9 * PI * 2]); for (let i = 0; i < 6; i++) o.push([RB, i / 6 * PI * 2 + .3]); for (let i = 0; i < 6; i++) o.push([HC, i / 6 * PI * 2]); return o.map(([q, a]) => pr(V(Math.cos(a) * q, 0, Math.sin(a) * q))) },
    overlay(T, pr, W, H, mobile) {
      const o = ramp(T, 15.3, 15.42) * (1 - ramp(T, 15.54, 15.62)); if (o < .01) return ''
      const c = pr(V()), e = pr(V(RO * .72, 0, RO * .694)), g = pr(V(RB * Math.cos(-2.2), 0, RB * Math.sin(-2.2))), s = 'fill="none" stroke="#17181a" stroke-width="1"'
      return `<g opacity="${o}"><path ${s} d="M${f1(c[0] - 7)} ${f1(c[1])}h14M${f1(c[0])} ${f1(c[1] - 7)}v14M${f1(e[0])} ${f1(e[1])}l16 ${mobile ? 34 : 16}h${mobile ? 4 : 14}"/><text text-anchor="${mobile ? 'end' : 'start'}" x="${f1(mobile ? W - 24 : e[0] + 34)}" y="${f1(e[1] + (mobile ? 54 : 21))}" fill="#17181a">Outer edge</text><path ${s} d="M${f1(g[0])} ${f1(g[1])}L${f1(c[0] - (mobile ? 34 : 50))} ${f1(c[1] - 26)}"/><text text-anchor="middle" x="${f1(c[0] - (mobile ? 34 : 50))}" y="${f1(c[1] - 12)}" fill="#17181a">Bore</text></g>`
    },
  }
}
