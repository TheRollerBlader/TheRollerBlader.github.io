import * as THREE from 'three'
import { Part, crisp } from './rover.js'
import { M } from './materials.js'
import { V, rng, ramp, lerp, clamp } from './util.js'

// Krish's face scan (public/media/face.bin) as a studio piece: the scan is a faceplate on a machined head and neck.
// Face units: the scan is about 2 tall, centred on the nose bridge, +z forward. K scales it into the studio.
const WIDE = 1.1 // face width; 1 is the raw scan, 1.1 matches the proportions in Krish's photo
const PI = Math.PI, K = .88, LIFT = 1.62, PIVOT = V(0, -.62, -.62), EYE = V(.334, .342, .07)
const UP = [-13.7071, 3.4264, -2.1334, -.0489, .3752], LO = [-12.8487, 4.3903, 1.9191, -.0295, .2828] // eyelid edges, y as a function of |x| - .34
const S = (x, a, b) => ramp(x, a, b), poly4 = (k, x) => k.reduce((s, c) => s * x + c, 0), G = (x, y, cx, cy, sx, sy = sx) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)

export function buildFace(small) {
  const root = new THREE.Group(), head = new THREE.Group(), inner = new THREE.Group(); root.add(head); head.add(inner)
  root.scale.setScalar(K); head.position.set(PIVOT.x, LIFT / K + PIVOT.y, PIVOT.z); inner.position.copy(PIVOT).negate(); inner.scale.x = WIDE; root.visible = false
  const U = { gaze: { value: [V(0, 0, 1), V(0, 0, 1)] }, lid: { value: new THREE.Vector2(1, 1) }, pupil: { value: 1 }, glint: { value: V(-.25, .3, .92).normalize() } }

  // ---------- neck and stand ----------
  const neck = new Part('neck'), base = LIFT / K
  neck.cyl(M.black, .86, .07, [0, .035, -.5], 'y', 96); neck.ring(M.alu, .84, .5, .07, [0, .105, -.5], 'y', 128); neck.ring(M.amber, .505, .47, .05, [0, .15, -.5], 'y', 96)
  neck.cyl(M.aluDark, .47, .1, [0, .17, -.5], 'y', 96)
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; neck.bolt([Math.cos(a) * .67, .147, -.5 + Math.sin(a) * .67], 'y', .032) }
  for (let i = 0; i < 9; i++) neck.ring(i % 4 === 3 ? M.alu : M.black, .4 - .012 * Math.sin(i / 8 * PI) - (i % 2) * .018, .2, .098, [0, .27 + i * .098, -.5 - i * .009], 'y', 72)
  neck.done(); root.add(neck.group)

  // ---------- face ----------
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .46, clearcoat: .3, clearcoatRoughness: .38, sheen: .12, sheenRoughness: .6, sheenColor: new THREE.Color('#ffc9ad') })
  skin.onBeforeCompile = s => {
    Object.assign(s.uniforms, { gaze: U.gaze, lid: U.lid, pupil: U.pupil, glint: U.glint })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest;varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=rest;')
    const h = k => `((((${k[0].toFixed(4)}*q+${k[1].toFixed(4)})*q+${k[2].toFixed(4)})*q+${k[3].toFixed(4)})*q+${k[4].toFixed(4)})`
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vR;uniform vec3 gaze[2];uniform vec2 lid;uniform float pupil;uniform vec3 glint;float eyeM=0.,glow=0.;
      float hs(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.3);return fract(p.x*p.y);}
      float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float ax=abs(vR.x),q=clamp(ax-.34,-.16,.16),px=max(fwidth(vR.y),.0006);bool rt=vR.x>0.;
        // eyebrows: fine strokes along a curve
        float bt=clamp((ax-.10)/.47,0.,1.),by=.517+.046*sin(min(bt*1.15,1.)*2.0)-.04*smoothstep(.62,1.,bt),bw=mix(.044,.013,smoothstep(.4,1.,bt))*smoothstep(-.02,.16,bt);
        float st=ns(vec2((ax*1.1-(vR.y-by)*mix(.35,1.3,bt))*95.,(vR.y-by)*16.+bt*3.)),bd=abs(vR.y-by)/max(bw,.001);
        float br=smoothstep(1.25,.35,bd+(st-.5)*.75)*step(.0,vR.z+.35)*step(.095,ax)*smoothstep(.1,.15,ax)*step(ax,.585);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.0105,.008),br*.93);
        float hi=${h(UP)},lo=${h(LO)};
        if(vR.z>0.&&ax>.17&&ax<.51){
          float open=rt?lid.y:lid.x,ly=mix(lo+.004,hi,open),in_=smoothstep(-px,px,hi-vR.y)*smoothstep(-px,px,vR.y-lo);
          float e=in_*smoothstep(-px,px,ly-vR.y);
          vec3 c=vec3(rt?${EYE.x}:-${EYE.x},${EYE.y},${EYE.z}),d=normalize((vR-c)*vec3(${WIDE.toFixed(3)},1.,1.)),g=rt?gaze[1]:gaze[0];
          float a=acos(clamp(dot(d,g),-1.,1.)),w=max(fwidth(a),.004);
          vec3 up=normalize(vec3(0,1,0)-g*g.y),ri=cross(up,g);vec2 ip=vec2(dot(d,ri),dot(d,up));float th=atan(ip.y,ip.x);
          vec3 white=vec3(.80,.755,.71)*mix(1.,.62,smoothstep(.45,.85,length(vec2(d.x,d.y))));
          white=mix(white,vec3(.62,.30,.25),smoothstep(.045,.0,ax-.195)*.75);
          float fib=ns(vec2(th*9.,a*7.))*.6+ns(vec2(th*26.,a*4.))*.4;
          vec3 ic=mix(vec3(.016,.0075,.004),vec3(.085,.036,.014),fib*smoothstep(.36,.2,a));ic*=.75+1.1*smoothstep(.1,-.3,ip.y);
          ic=mix(ic,vec3(.004),smoothstep(.31,.385,a));ic=mix(vec3(.0015),ic,smoothstep(.15*pupil-w,.15*pupil+w+.012,a));
          vec3 col=mix(ic,white,smoothstep(.385-w,.385+w+.012,a));
          col*=mix(.28,1.,smoothstep(-.004,.05,ly-vR.y))*mix(.7,1.,smoothstep(0.,.02,vR.y-lo));
          vec3 shut=diffuseColor.rgb*mix(.72,.95,smoothstep(.0,.07,hi-vR.y));shut=mix(diffuseColor.rgb,shut,in_*smoothstep(1.02,.9,open));
          diffuseColor.rgb=mix(shut,col,e);
          float lw=mix(.006,.013,smoothstep(-.1,.13,q))*smoothstep(.158,.12,abs(q));
          float ll=smoothstep(lw+px,lw-px,abs(vR.y-ly-lw*.4));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.010,.007,.006),ll*.95*step(.0,lw));
          float lx=.0035*smoothstep(.155,.1,abs(q));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.03,.025),smoothstep(lx+px,lx-px,abs(vR.y-lo))*.6);
          float ga=acos(clamp(dot(d,normalize(g*.55+glint*.6)),-1.,1.)),gb=acos(clamp(dot(d,normalize(g*.75+vec3(.22,-.2,.3))),-1.,1.));
          glow=e*(1.-ll)*(smoothstep(.075+w,.075-w,ga)*.95+smoothstep(.05,.0,gb)*.18);eyeM=e;
        } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12,eyeM);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(glow);')
  }
  const names = ['smileL', 'smileR', 'jaw', 'browL', 'browR', 'frown', 'wide', 'ooh', 'squint'], ix = Object.fromEntries(names.map((n, i) => [n, i]))
  let mesh = null

  function assemble(buf) {
    const [n, nf, ne, nm] = new Uint32Array(buf, 0, 4); let o = 16
    const q = new Int16Array(buf, o, n * 3); o += n * 6; const idx = new Uint16Array(buf, o, nf * 3); o += nf * 6; const edge = new Uint16Array(buf, o, ne); o += ne * 2; const mouth = new Uint16Array(buf, o, nm); o += nm * 2; const rgb = new Uint8Array(buf, o, n * 3)
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { P[i] = q[i] / 32767 * 1.1; C[i] = Math.pow(rgb[i] / 255, 2.2) * [.98, 1.1, 1.28][i % 3] }
    const rest = P.slice()

    // Close the lips: the scan has them slightly parted.
    const top = [], bot = []; for (const i of mouth) { const x = P[i * 3], y = P[i * 3 + 1], mid = -.444; (y > mid ? top : bot).push([x, y]) } top.sort((a, b) => a[0] - b[0]); bot.sort((a, b) => a[0] - b[0])
    const at = (l, x) => { if (x <= l[0][0] || x >= l[l.length - 1][0]) return -.445; let i = 1; while (l[i][0] < x) i++; const [a, b] = [l[i - 1], l[i]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)) }
    const side = new Int8Array(n), mid = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], t = at(top, x), b = at(bot, x), m = (t + b) / 2 - .004; mid[i] = m; side[i] = y > (t + b) / 2 ? 1 : -1
      if (z > .1 && Math.abs(x) < .24) { const e = side[i] > 0 ? t : b, k = Math.exp(-(((y - e) / .07) ** 2)); P[i * 3 + 1] += (m - e + side[i] * -.0015) * k }
      const ax = Math.abs(x), bt = clamp((ax - .1) / .47); if (z > -.2) P[i * 3 + 2] += .014 * G(0, y, 0, .522 + .04 * Math.sin(bt * PI), 1, .04) * S(ax, .1, .17) * (1 - S(ax, .5, .58))
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals()

    // Expressions, each one a displacement of the resting face.
    const smile = s => (x, y, z, sd, m) => {
      const k = G(x, y, s * .235, -.44, .14, .12), c = G(x, y, s * .4, -.06, .17, .17), u = G(x, y, s * .34, .24, .15, .06), l = S(x * s, -.05, .2) * G(0, y, 0, -.45, 1, .1) * (1 - S(x * s, .2, .4)); const f = S(z, -.35, .05)
      return [s * (.06 * k + .016 * c) * f, (.08 * k + .042 * c + .014 * u + .012 * l) * f, (-.035 * k + .03 * c) * f]
    }
    const brow = s => (x, y, z) => { const k = G(x, y, s * .36, .55, .24, .13) * S(z, -.45, -.1); return [0, .085 * k, .006 * k] }
    const F = {
      smileL: smile(-1), smileR: smile(1), browL: brow(-1), browR: brow(1),
      jaw: (x, y, z, sd, m) => {
        const f = S(z, -.16, .22) * (1 - S(Math.abs(x), .3, .72)), r = Math.sqrt(Math.max(0, 1 - (x / .235) ** 2))
        if (sd > 0) { const w = Math.exp(-(((y - m) / .09) ** 2)) * r; return [0, .02 * w * f, .004 * w * f] }
        const w = lerp(r, 1, S(m - y, .04, .24)); return [-x * .1 * w * f, -.15 * w * f, -.03 * w * f]
      },
      frown: (x, y, z) => { const s = Math.sign(x), k = G(x, y, s * .16, .49, .15, .1) * S(Math.abs(x), 0, .08) * S(z, 0, .2); return [-s * .03 * k, -.05 * k, .014 * k] },
      wide: (x, y, z) => { const s = Math.sign(x), a = G(x, y, s * .335, .395, .13, .05), b = G(x, y, s * .335, .27, .13, .04), f = S(z, 0, .1); return [0, (.026 * a - .010 * b) * f, 0] },
      ooh: (x, y, z, sd, m) => { const s = Math.sign(x), k = G(x, y, 0, -.45, .3, .17) * S(z, 0, .2), c = G(x, y, 0, -.45, .15, .12); return [-x * .42 * k, (y - m) * .12 * k, .06 * c] },
      squint: (x, y, z) => { const s = Math.sign(x), k = G(x, y, s * .34, .265, .14, .05) * S(z, 0, .1); return [0, .024 * k, .006 * k] },
    }
    geo.morphAttributes.position = []; geo.morphAttributes.normal = []; geo.morphTargetsRelative = true
    const N0 = geo.attributes.normal.array, tmp = new THREE.BufferGeometry(); tmp.setIndex(geo.index)
    for (const k of names) {
      const D = new Float32Array(n * 3), Q = P.slice()
      for (let i = 0; i < n; i++) { const d = F[k](P[i * 3], P[i * 3 + 1], P[i * 3 + 2], side[i], mid[i]); for (let j = 0; j < 3; j++) { D[i * 3 + j] = d[j]; Q[i * 3 + j] += d[j] } }
      tmp.setAttribute('position', new THREE.BufferAttribute(Q, 3)); tmp.deleteAttribute('normal'); tmp.computeVertexNormals(); const N = tmp.attributes.normal.array.slice(); for (let i = 0; i < n * 3; i++) N[i] -= N0[i]
      geo.morphAttributes.position.push(new THREE.BufferAttribute(D, 3)); geo.morphAttributes.normal.push(new THREE.BufferAttribute(N, 3))
    }
    mesh = new THREE.Mesh(geo, skin); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; inner.add(mesh)

    // ---------- mouth interior ----------
    const dark = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial({ color: '#2a0d0c', roughness: .8, side: THREE.BackSide })); dark.scale.set(.25, .2, .2); dark.position.set(0, -.49, .12); inner.add(dark)
    const arch = []; for (let i = 0; i <= 5; i++) { const y = i / 5; arch.push(new THREE.Vector2(.232 + .012 * Math.sin(y * PI), -.036 + y * .1)) }
    const tg = new THREE.LatheGeometry(arch, 60, -1.15, 2.3), tc = []; for (let i = 0; i < tg.attributes.position.count; i++) { const p = V().fromBufferAttribute(tg.attributes.position, i), a = Math.abs(Math.atan2(p.x, p.z)), gap = Math.pow(Math.abs(Math.sin(a * 13)), .25), k = (1 - S(a, .4, .85) * .9) * lerp(.72, 1, gap); tc.push(k, k * .97, k * .93) } tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3))
    const teeth = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#efe9df', roughness: .25, clearcoat: .6, side: THREE.DoubleSide })); teeth.position.set(0, -.438, .075); inner.add(teeth)

    // ---------- back of the head: a machined shell that continues the scan's own outline ----------
    let loop = [...edge].map(i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); const L = loop.length
    for (let k = 0; k < 14; k++) loop = loop.map((p, i) => p.clone().multiplyScalar(2).add(loop[(i + 1) % L]).add(loop[(i + L - 1) % L]).multiplyScalar(.25))
    const cen = V(0, .12, -.55), pole = V(0, .2, -1.62), rows = 20, pos = [], ind = []
    for (let r = 0; r <= rows; r++) { const u = r / rows * PI / 2; for (const p of loop) { const e = p.clone().sub(cen).multiplyScalar(.985); pos.push(...cen.clone().addScaledVector(e, Math.cos(u)).addScaledVector(pole.clone().sub(cen), Math.sin(u)).toArray()) } }
    const cw = loop.reduce((s, p, i) => { const q = loop[(i + 1) % L]; return s + p.x * q.y - q.x * p.y }, 0) > 0
    for (let r = 0; r < rows; r++) for (let i = 0; i < L; i++) { const a = r * L + i, b = r * L + (i + 1) % L, c = a + L, d = b + L; cw ? ind.push(a, c, b, b, c, d) : ind.push(a, b, c, b, d, c) }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(ind); sg.computeVertexNormals()
    const sh = new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({ color: '#d4d5d6', metalness: 1, roughness: .3, side: THREE.DoubleSide })); sh.castShadow = sh.receiveShadow = true; inner.add(sh)
    const trim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop.filter((_, i) => i % 4 === 0), true), 260, .022, 10, true), M.black); trim.castShadow = true; inner.add(trim)
    const caps = new Part('ears'); for (const s of [-1, 1]) { const x = s * .86; caps.cyl(M.black, .2, .16, [x - s * .04, .05, -.66], 'x', 64); caps.ring(M.alu, .19, .11, .07, [x + s * .06, .05, -.66], 'x', 96); caps.ring(M.amber, .112, .085, .05, [x + s * .06, .05, -.66], 'x', 64); caps.cyl(M.aluDark, .085, .05, [x + s * .05, .05, -.66], 'x', 48) } caps.done(); inner.add(caps.group)
    const locks = hair(small); locks.scale.x = 1.05 / WIDE; inner.add(locks); ready = true
  }

  // ---------- state ----------
  let ready = false; const v = Object.fromEntries(names.map(k => [k, 0])), eye = V(0, 0, 1), ray = V(), a = V(), q = new THREE.Quaternion()
  let yaw = 0, pitch = 0, tilt = 0, blink = 0, nextBlink = 1.6, wink = 0, lidY = .9, gx = 0, gy = 0, speed = 0, idle = 0
  fetch(import.meta.env.BASE_URL + 'media/face.bin').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer() }).then(b => setTimeout(() => { performance.mark('face0'); assemble(b); performance.measure('face', 'face0') }, 0)).catch(e => console.warn('Face model not loaded', e))
  return {
    root, get ready() { return ready }, head, inner,
    wink() { wink = 1 },
    // look: cursor relative to the face in face widths (x right, y up); mood: 'link' over a link; wake: 0 asleep to 1 awake
    update(dt, time, { x = 0, y = 0, moved = 0, active = false, mood = '', wake = 1, still = false }) {
      if (!ready) return
      const k = r => dt ? 1 - Math.exp(-dt * r) : 1, near = active ? 1 - S(Math.hypot(x, y * .85), .25, 1.05) : 0
      idle = active && moved > .002 ? 0 : idle + dt; speed += (moved / Math.max(dt, .008) - speed) * k(moved ? 9 : 3)
      if (still) { x = -.6; y = .05 } else if (!active || idle > 7) { const s = Math.floor(time / 2.6), h = n => Math.sin(n * 127.1) * 43758.5 % 1; x = h(s) * 1.7 - .3; y = h(s + 9) * .6 }
      const wide = clamp((speed - 5) / 9) * (1 - near), far = S(Math.abs(x), 1.3, 3)
      gx += (x - gx) * k(18); gy += (y - gy) * k(18)
      const ty = clamp(x * .24, -.62, .62), tp = clamp(-y * .2, -.3, .34)
      yaw += (lerp(-.9, ty, wake) - yaw) * k(5); pitch += (lerp(.34, tp, wake) - pitch) * k(5); tilt += ((mood === 'link' ? .09 : near * .05) + clamp(-x * .02, -.05, .05) - tilt) * k(4)
      head.rotation.set(pitch + (still ? 0 : Math.sin(time * 1.1) * .008), yaw, tilt, 'YXZ')
      // Eyes aim at a point on a plane in front of the face, so they cross when the cursor is on the nose.
      ray.set(gx * .84, gy, lerp(3.4, 1.9, near)); q.copy(head.quaternion).invert()
      U.gaze.value.forEach((g, i) => { a.copy(EYE); if (!i) a.x *= -1; const o = a.clone().sub(PIVOT).applyQuaternion(head.quaternion).add(PIVOT); g.copy(ray).sub(o).applyQuaternion(q); const m = Math.max(g.z, .3); g.set(clamp(g.x / m, -.62, .62), clamp(g.y / m, -.4, .4), 1).normalize(); if (wake < 1) g.lerp(V(0, 0, 1), 1 - wake).normalize() }); eye.copy(U.gaze.value[0])
      if (!still) { nextBlink -= dt; if (nextBlink < 0) { blink = 1; nextBlink = Math.random() < .18 ? .26 : 2.2 + Math.random() * 3.4 } } blink = Math.max(0, blink - dt / .17); wink = Math.max(0, wink - dt / .5)
      const shut = Math.sin(blink * PI), wk = S(Math.sin(wink * PI), 0, .7), link = mood === 'link' ? 1 : 0
      const goal = still ? { smileL: .6, smileR: .7 } : {
        smileL: .22 + near * .55 + link * .75, smileR: .3 + near * .6 + link * .8 + S(x, .6, 2.2) * .2 + wk * .6,
        jaw: near * .3 + link * .26 + wide * .75, browL: near * .35 + link * .7 + wide + S(y, .5, 1.5) * .8, browR: near * .2 + link * .7 + wide + S(y, .5, 1.5) * .8 + far * (1 - link) * .75,
        frown: S(-y, .7, 1.9) * (1 - link) * .8 + far * .12, wide: .35 + wide + link * .3 + near * .35, ooh: wide * .7, squint: Math.max(link * .6, near * .12) + S(-y, .7, 1.9) * .5 + wk * .8,
      }
      for (const n of names) { v[n] += (clamp(goal[n] ?? 0) * wake - v[n]) * k(n === 'wide' || n === 'jaw' ? 11 : 7); mesh.morphTargetInfluences[ix[n]] = v[n] }
      const up = U.gaze.value[0].y; lidY += (clamp(.97 + up * .4 + v.wide * .1 - v.squint * .06 - v.frown * .08, .55, 1) - lidY) * k(20)
      const o = lidY * (1 - shut) * S(wake, .25, .75); U.lid.value.set(o, o * (1 - wk)); U.pupil.value = 1 + near * .22 + link * .15
    },
  }
}

// Sculpted hair: tapered, grooved locks that drape from the crown over a head-shaped surface.
function hair(small) {
  const g = new THREE.Group(), r = rng(77), pos = [], nor = [], col = [], ind = [], C = V(0, .46, -.6), R = V(.9, .84, 1.06), seg = small ? 9 : 13, sides = 8, c = new THREE.Color(), A = new THREE.Color('#0a0706'), B = new THREE.Color('#2a1a13')
  const surf = (az, ph, lift) => V(Math.sin(az) * Math.sin(ph) * (R.x + lift), Math.cos(ph) * (R.y + lift), Math.cos(az) * Math.sin(ph) * (R.z + lift)).add(C)
  const endOf = az => { const f = Math.cos(az); return f > .55 ? lerp(1.52, 1.36, S(f, .55, .95)) : f > -.2 ? lerp(1.72, 1.52, S(f, -.2, .55)) : lerp(2.25, 1.72, S(f, -1, -.2)) }
  const lock = (az, p0, p1, w, lift, curl, tone) => {
    const pts = [], f0 = pos.length / 3, ph = r() * 6.28
    for (let i = 0; i <= seg; i++) { const t = i / seg, f = Math.sin(az * 3.1 + 1.3) * .5 + Math.sin(az * 7.3 + p0 * 4 + .4) * .32 + Math.sin(az * 13 + p0 * 7) * .14, a = az + (f * .5 + curl * .3 * Math.sin(t * 3.6 + ph)) * t * (.35 + .65 * t); pts.push(surf(a, lerp(p0, p1, t), .02 + lift * S(lerp(p0, p1, t), .02, .5) * Math.sin(Math.min(1, t * 1.15) * PI * .86) + .06 * (1 - S(lerp(p0, p1, t), .1, .6)) + .03 * t)) }
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, p = pts[i], tan = pts[Math.min(seg, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), up = p.clone().sub(C).divide(R).normalize(), sd = V().crossVectors(tan, up).normalize(); up.crossVectors(sd, tan)
      const k = (.35 + .65 * Math.sin(Math.min(1, t * 2.1 + .12) * PI / 2)) * Math.pow(1 - Math.pow(t, 2.6), .8) + .012
      for (let j = 0; j < sides; j++) { const a = j / sides * PI * 2, gr = j % 2 ? .8 : 1, x = Math.cos(a) * w * k * gr, y = Math.sin(a) * w * .55 * k * gr; const q = p.clone().addScaledVector(sd, x).addScaledVector(up, y), n = sd.clone().multiplyScalar(Math.cos(a) * .55).addScaledVector(up, Math.sin(a)).normalize(); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); c.copy(A).lerp(B, clamp(tone * (.45 + .75 * t) * (gr < 1 ? .55 : 1))); col.push(c.r, c.g, c.b) }
      if (i) for (let j = 0; j < sides; j++) { const a = f0 + (i - 1) * sides + j, b = f0 + (i - 1) * sides + (j + 1) % sides; ind.push(a, b, a + sides, b, b + sides, a + sides) }
    }
  }
  const N = small ? 900 : 1700
  for (let i = 0; i < N; i++) {
    const az = r() * PI * 2, e = endOf(az), u = Math.pow(r(), .7), len = lerp(.4, .85, r()), p1 = Math.min(e - Math.pow(r(), 1.6) * .3, .25 + u * e + .2), p0 = Math.max(.1 + r() * .12, p1 - len), loose = r() < .3
    lock(az, p0, p1, lerp(.026, .062, r()), lerp(.08, .2, r()) + .07 * Math.sin(az * 5 + u * 9) + (loose ? .1 : 0), (r() - .5) * (loose ? 1.5 : .75), r())
  }
  // the fringe: longer, swept locks that fall to the brows
  for (let i = 0; i < 130; i++) { const az = (i / 129 - .5) * 1.9 + (r() - .5) * .1, e = endOf(az); lock(az, e - lerp(.6, .95, r()), e + .07 - Math.pow(r(), 1.3) * .26, lerp(.026, .055, r()), lerp(.09, .19, r()), (r() - .5) * .8, r()) }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(ind)
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .62, specularIntensity: .55, envMapIntensity: .5, sheen: .35, sheenRoughness: .45, sheenColor: new THREE.Color('#4a3024'), side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m)
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32, 0, PI * 2, 0, PI * .47), new THREE.MeshStandardMaterial({ color: '#0f0a08', roughness: .8 })); cap.scale.set(R.x - .015, R.y, R.z - .03); cap.position.copy(C); cap.rotation.x = -.42; cap.castShadow = true; g.add(cap)
  return g
}
