import * as THREE from 'three'
import { Part, extrude, poly } from './rover.js'
import { M, relief } from './materials.js'
import { V, rng, ramp, lerp, clamp, sun, backdrop } from './util.js'

// Rubble Radar: debris settles into a pile, the radar unit lands on top, then the front opens to show
// what it is looking for. The breathing thing inside is the motorized test rig, not a person.
const PI = Math.PI, TOP = 1.99
export function buildRubble(env, small) {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = .72; scene.add(backdrop('#d3d2cd', '#c3c2bc'))
  sun(scene, '#fff3e0', 2.8, [-3.5, 7, 6], 3.6, small ? 1024 : 2048)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-PI / 2), new THREE.ShadowMaterial({ color: '#1c1a16', opacity: .32 })); floor.receiveShadow = true; scene.add(floor)
  const std = (color, r = .92) => new THREE.MeshStandardMaterial({ color, roughness: r })
  const CON = relief(std('#a6a39c'), 'fbm3(vObj*9.)+fbm3(vObj*34.)*.5', .035, 'diffuseColor.rgb*=.8+.4*fbm3(vObj*5.);'), CON2 = relief(std('#8f8c86'), 'fbm3(vObj*8.)+fbm3(vObj*30.)*.5', .04, 'diffuseColor.rgb*=.78+.45*fbm3(vObj*4.+3.);')
  const BRICK = relief(std('#a9543a'), 'fbm3(vObj*14.)+fbm3(vObj*44.)*.4', .022, 'diffuseColor.rgb*=.75+.5*fbm3(vObj*6.);'), WALL = relief(std('#e6e3da'), 'fbm3(vObj*12.)', .012), PAPER = std('#b99b72'), BAR = relief(std('#7a4d36', .6), 'sin(dot(vObj,vec3(160.)))*.5', .006)

  // ---------- debris ----------
  const r = rng(41), items = []
  // pos: resting place; at: when it lands; out: how far it slides when the pile opens
  const drop = (make, pos, rot, at, out = 0) => { const p = new Part('d'); make(p); p.done(); p.group.position.set(...pos); p.group.rotation.set(...rot); scene.add(p.group); items.push({ g: p.group, p: V(...pos), q: [...rot], at, out, s: r() * 2 - 1 }); return p }
  const jag = (w, h, d, n = 7, k = .07) => { const o = [], e = (x0, y0, x1, y1, m) => { for (let i = 0; i < m; i++) { const t = i / m; o.push([lerp(x0, x1, t) + (r() - .5) * k * (y0 === y1 ? .5 : 1.6), lerp(y0, y1, t) + (r() - .5) * k * (y0 === y1 ? .5 : 1)]) } }; e(-w / 2, -h / 2, w / 2, -h / 2, n); e(w / 2, -h / 2, w / 2, h / 2, 3); e(w / 2, h / 2, -w / 2, h / 2, n); e(-w / 2, h / 2, -w / 2, -h / 2, 3); return extrude(poly(o), d, .02) }
  const chunk = (w, h, d, m = CON) => p => p.add(jag(w, h, d, 4, Math.min(w, h) * .28), m)
  const brick = p => { p.box(BRICK, .4, .15, .2, [0, 0, 0], undefined, .012) }
  const block = p => { const s = poly([[-.29, -.15], [.29, -.15], [.29, .15], [-.29, .15]]); for (const x of [-.135, .135]) s.holes.push(poly([[x - .095, -.1], [x + .095, -.1], [x + .095, .1], [x - .095, .1]])); p.add(extrude(s, .84, .012), CON) }
  const bent = (p, a, b, c) => p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(...a), V(...b), V(...c)]), 16, .017, 8), BAR)

  // side supports, back wall, then the stack over the cavity: concrete and rebar, brick, block, drywall
  drop(chunk(.95, .52, .95, CON2), [-1.52, .27, -.02], [0, .05, .03], .02); drop(chunk(.9, .5, .95, CON2), [1.55, .26, 0], [0, -.06, -.04], .05)
  drop(chunk(.72, .5, .9), [-1.4, .77, 0], [0, -.08, -.04], .12); drop(chunk(.74, .5, .9), [1.42, .76, -.02], [0, .06, .05], .15)
  drop(chunk(2.4, 1.0, .3, CON2), [0, .5, -.62], [-.05, 0, .01], .08); drop(chunk(1.2, 1.1, .5), [-1.1, 1.0, -.85], [.1, .3, .12], .2); drop(chunk(1.3, 1.2, .5), [1.05, .95, -.9], [.05, -.35, -.1], .22)
  drop(p => {
    p.add(jag(3.3, .27, .98, 15, .07), CON); for (const x of [-1.3, -.87, -.43, 0, .43, .87, 1.3]) p.cyl(BAR, .023, 1.03, [x, -.04, 0], 'z', 16)
    for (const [z, y] of [[-.25, .03], [.1, .01], [.34, .04]]) { bent(p, [1.4, y, z], [1.85, y + .02, z], [2.1, y + .16 + r() * .2, z + .1]); bent(p, [-1.4, y, z], [-1.66, y, z + .02], [-1.76, y - .1 - r() * .14, z + .1]) }
  }, [0, 1.17, 0], [0, 0, -.012], .3)
  for (let i = 0; i < 7; i++) for (const z of [-.28, 0, .28]) drop(brick, [-1.29 + i * .43 + (r() - .5) * .02 + (z ? .06 : 0), 1.39, z + (r() - .5) * .03], [0, (r() - .5) * .07, -.012], .4 + r() * .07)
  for (let i = 0; i < 4; i++) drop(block, [-.96 + i * .62 + (r() - .5) * .02, 1.625, .02 + (r() - .5) * .05], [0, (r() - .5) * .05, (r() - .5) * .02], .52 + r() * .05)
  drop(brick, [1.5, 1.56, .1], [.1, .5, .22], .6); drop(brick, [-1.42, 1.55, .2], [0, -.4, -.12], .58)
  drop(p => { p.add(jag(2.5, .05, .92, 12, .05), WALL); p.add(jag(2.46, .012, .9, 10, .04), PAPER, [0, -.03, 0]) }, [-.03, 1.83, 0], [0, .02, .006], .66)
  drop(chunk(1.0, .07, .85, CON2), [0, 1.905, 0], [0, .02, 0], .72)
  // loose debris around the base
  for (let i = 0; i < (small ? 22 : 38); i++) { const a = r() * PI * 2, d = 1.9 + r() * .95, w = .07 + r() * .2, x = Math.cos(a) * d * 1.12, z = Math.sin(a) * d * .6 + .15; if (z > .9 && Math.abs(x) < 1.1) continue; drop(r() < .3 ? brick : chunk(w * 1.4, w, w * 1.2, r() < .5 ? CON : CON2), [x, w * .45, z], [(r() - .5) * .7, r() * 6, (r() - .5) * .7], .1 + r() * .5) }
  // the front that opens
  const F = [[-.95, .3, .74, .62, .56, .4, .1], [-.3, .28, .82, .66, .52, .42, -.06], [.38, .3, .78, .68, .58, .4, .08], [1.02, .27, .76, .6, .5, .42, -.1], [-.62, .78, .66, .72, .46, .3, .14], [.12, .8, .7, .74, .5, .3, -.09], [.8, .77, .66, .66, .48, .3, .12]]
  F.forEach(([x, y, z, w, h, d, t], i) => drop(p => { p.add(jag(w, h, d, 4, .13), i % 2 ? CON : CON2); if (i % 3 === 1) bent(p, [w * .3, 0, 0], [w * .62, .05, .05], [w * .75, .25, .16]) }, [x, y, z], [-.16, (r() - .5) * .3, t], .34 + i * .04, x < .05 ? -1 : 1))
  for (const [x, y, z, a, o] of [[-.7, .1, 1.22, .5, -1], [.62, .1, 1.24, -.3, 1], [.1, .09, 1.32, .15, 1], [-.2, 1.06, .72, .3, -1], [.55, 1.07, .68, -.4, 1]]) drop(brick, [x, y, z], [0, a, a * .2], .62 + r() * .08, o)

  // ---------- the motorized stand-in for a breathing chest ----------
  const rig = new Part('rig'); rig.box(M.alu, 1.35, .05, .62, [0, .045, 0]); for (const x of [-.6, .6]) for (const z of [-.24, .24]) rig.bolt([x, .078, z], 'y', .02)
  rig.box(M.black, .27, .25, .27, [-.47, .2, 0]); for (const x of [-.625, -.32]) rig.box(M.alu, .035, .27, .27, [x, .205, 0]); rig.cyl(M.steel, .017, .62, [-.03, .2, 0], 'x', 20); rig.box(M.aluDark, .06, .27, .24, [.31, .2, 0])
  for (const z of [-.2, .2]) rig.cyl(M.steel, .016, .46, [0, .29, z]); rig.done(); scene.add(rig.group)
  const cam = new Part('cam'); cam.cyl(M.amber, .085, .06, [0, .028, 0], 'x', 40); cam.cyl(M.steel, .03, .075, [0, 0, 0], 'x', 24); cam.done(); cam.group.position.set(0, .2, 0); scene.add(cam.group)
  const chest = new THREE.Group(), plate = new Part('plate'); plate.box(M.alu, 1.0, .03, .52, [0, 0, 0]); plate.cyl(M.steel, .03, .1, [0, -.04, 0], 'x', 24); for (const z of [-.2, .2]) plate.ring(M.black, .035, .017, .06, [0, .0, z], 'y', 24); plate.done(); chest.add(plate.group)
  const bagG = new THREE.SphereGeometry(1, 64, 40), bp = bagG.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), sq = v => Math.sign(v) * Math.pow(Math.abs(v), .62); bp.setXYZ(i, sq(x) * .46, y > 0 ? Math.pow(y, .8) * .2 : y * .055, sq(z) * .235) } bagG.computeVertexNormals()
  const bag = new THREE.Mesh(bagG, new THREE.MeshPhysicalMaterial({ color: '#6fb3cf', roughness: .16, clearcoat: 1, clearcoatRoughness: .1, transparent: true, opacity: .82, envMapIntensity: 1.3 })); bag.position.y = .07; bag.castShadow = true; chest.add(bag); chest.position.y = .36; scene.add(chest)

  // ---------- the radar unit ----------
  const unit = new THREE.Group(), u = new Part('unit'); scene.add(unit)
  u.box(M.shell, .98, .5, .42, [0, .33, 0], undefined, .05); u.box(M.black, 1.0, .07, .44, [0, .105, 0], undefined, .025); u.cyl(M.black, .15, .06, [0, .055, 0], 'y', 48); u.ring(M.amber, .165, .148, .025, [0, .07, 0], 'y', 64)
  for (const x of [-.4, .4]) { u.box(M.rubber, .09, .07, .34, [x, .04, 0], undefined, .02); u.cyl(M.alu, .022, .13, [x * .8, .63, 0]) } u.cyl(M.alu, .03, .74, [0, .7, 0], 'x', 32); u.cyl(M.rubber, .037, .42, [0, .7, 0], 'x', 32)
  u.box(M.black, .66, .32, .02, [-.1, .35, .21], undefined, .012); u.cyl(M.amber, .042, .035, [.345, .43, .215], 'z', 36); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) u.cyl(M.chip, .009, .012, [.317 + i * .028, .25 + j * .028, .208], 'z', 12)
  for (const x of [-.455, .455]) for (const y of [.17, .49]) u.cyl(M.steel, .013, .012, [x, y, .21], 'z', 16); u.done(); unit.add(u.group)
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 240; const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.61, .286), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); scr.position.set(-.1, .35, .2215); unit.add(scr)
  // reference vibration sensor, wired to the unit
  const geoS = new Part('geo'); geoS.cyl(M.aluDark, .085, .13, [.84, -.02, .22]); geoS.cyl(M.amber, .087, .025, [.84, .01, .22]); geoS.cyl(M.black, .06, .03, [.84, .06, .22]); geoS.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.48, .2, .05), V(.62, .2, .1), V(.74, .16, .2), V(.84, .14, .22), V(.84, .06, .22)]), 30, .013, 8), M.rubber); geoS.done(); unit.add(geoS.group)

  // ---------- radar waves, drawn over the section so they read through the layers ----------
  const wu = { a: { value: 0 }, b: { value: 0 }, t: { value: 0 } }, wave = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: wu, vertexShader: 'varying vec2 q;void main(){q=position.xy+vec2(0.,1.06);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 q;uniform float a,b,t;
    float arc(float r,float f,float s,float w){float k=fract(r*f-t*s),e=fwidth(r*f)*1.2;return smoothstep(0.,e+.01,k)*smoothstep(w+e,w,k);}
    void main(){vec2 d=vec2(q.x,${(TOP + .02).toFixed(2)}-q.y);float r=length(d),c=d.y/max(r,1e-4);float o=arc(r,7.,.55,.17)*smoothstep(.86,.93,c)*smoothstep(.05,.16,r)*smoothstep(1.46,1.3,r)*a;
    vec2 g=vec2(q.x,q.y-.36);float R=length(g),C=g.y/max(R,1e-4);float th=atan(g.x,g.y);float i=arc(R,7.,.55,.10)*smoothstep(.80,.9,C)*smoothstep(.3,.42,R)*smoothstep(1.5,1.2,R)*step(.35,fract(th*R*16.+.2))*b;
    vec3 col=mix(vec3(.93,.50,.02),vec3(.03,.22,.42),step(o,i));gl_FragColor=vec4(col,max(o,i)*.92);\n#include <colorspace_fragment>\n}` }))
  wave.position.set(0, 1.06, .56); wave.renderOrder = 6; scene.add(wave)

  const breath = t => { const p = (t * .25) % 1; return p < .42 ? .5 - .5 * Math.cos(p / .42 * PI) : .5 + .5 * Math.cos((p - .42) / .58 * PI) }
  const hash = n => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s) }, noise = x => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), k) * 2 - 1 }
  function screen(time, clean, on) {
    cx.fillStyle = '#07090a'; cx.fillRect(0, 0, 512, 240); if (on < .01) { tex.needsUpdate = true; return }
    cx.globalAlpha = on; cx.strokeStyle = 'rgba(255,255,255,.09)'; cx.lineWidth = 1.5; for (let i = 1; i < 8; i++) { cx.beginPath(); cx.moveTo(i * 64, 0); cx.lineTo(i * 64, 240); cx.stroke() }
    cx.strokeStyle = clean > .5 ? '#ffb02e' : '#e9e7e1'; cx.lineWidth = 7; cx.lineJoin = 'round'; cx.beginPath()
    for (let x = 0; x <= 512; x += 4) { const t = time - (512 - x) / 512 * 9, n = noise(t * 9) * .6 + noise(t * 23 + 40) * .45, y = 120 - (breath(t) - .5) * 130 * lerp(.55, 1, clean) - n * 88 * (1 - clean); x ? cx.lineTo(x, y) : cx.moveTo(x, y) } cx.stroke(); cx.globalAlpha = 1; tex.needsUpdate = true
  }

  return {
    scene, fit: 1.22, near: .05,
    keys: [
      { t: 10.5, p: [3.4, 2.9, 9.2], a: [.1, 1.32, 0], ox: .19 }, { t: 11.05, p: [2.6, 2.6, 8.6], a: [.1, 1.32, 0], ox: .19 }, { t: 11.75, p: [1.9, 2.3, 8.2], a: [.1, 1.32, 0], ox: .19 },
      { t: 12.25, p: [.45, 1.75, 7.7], a: [.05, 1.3, 0], ox: .2, mp: [.4, 1.75, 9.1] }, { t: 12.9, p: [.2, 1.65, 7.5], a: [.05, 1.3, 0], ox: .2, mp: [.2, 1.7, 8.9] },
    ],
    update(T, time, reduced) {
      const open = ramp(T, 11.78, 12.2)
      for (const i of items) {
        const t0 = 10.74 + i.at * .78, f = clamp((T - t0) / .17), fall = 1 - f * f, b = f >= 1 ? Math.sin(clamp((T - t0 - .17) / .07) * PI) * .03 : 0
        i.g.visible = f > 0; i.g.position.set(i.p.x + i.out * open * (1.2 + Math.abs(i.p.x) * .28), i.p.y + fall * 4.2 + b - (i.out ? open * Math.max(0, i.p.y - .3) * .85 : 0), i.p.z + (i.out ? Math.sin(open * PI) * .35 + open * .1 : 0))
        i.g.rotation.set(i.q[0] + fall * i.s, i.q[1] + (i.out ? i.out * open * .5 : 0), i.q[2] + fall * i.s * .7 - (i.out ? i.out * open * .25 : 0))
      }
      const l = clamp((T - 11.36) / .17), e = 1 - (1 - l) ** 3; unit.visible = l > 0; unit.position.y = TOP - .045 + (1 - e) * 2.6
      const tt = reduced ? 1.6 : time, br = breath(tt); chest.position.y = .345 + br * .055; bag.scale.set(1 + br * .015, 1 + br * .1, 1 + br * .02); cam.group.rotation.x = Math.PI * 2 * ((tt * .25) % 1)
      const clean = ramp(T, 12.32, 12.44); screen(tt, clean, ramp(T, 11.55, 11.62))
      wu.t.value = tt; wu.a.value = ramp(T, 12.06, 12.18); wu.b.value = ramp(T, 12.18, 12.28)
    },
    overlay(T, pr, W, H, mobile) {
      const o = ramp(T, 12.24, 12.34) * (1 - ramp(T, 12.56, 12.63)); if (o < .01) return ''
      const s = 'fill="none" stroke="#17181a" stroke-width="1.25"', k = mobile ? 26 : 70
      const lab = (p, dy, a) => { const [x, y] = pr(p), end = mobile ? Math.min(x + k, W - 118) : x + k; return `<path d="M${x} ${y}L${x + (end - x) * .45} ${y + dy}H${end}" ${s}/><circle cx="${x}" cy="${y}" r="3.5" fill="#ffb02e" stroke="#17181a"/><text x="${end + 8}" y="${y + dy + 5}" fill="#17181a">${a}</text>` }
      return `<g opacity="${o}">${lab(V(.46, TOP + .42, .2), mobile ? -14 : -30, '24 GHz radar')}${mobile ? '' : lab(V(.9, TOP - .02, .25), -8, 'Vibration sensor')}${mobile ? '' : lab(V(.44, .46, .2), 118, 'Test rig')}</g>`
    },
  }
}
