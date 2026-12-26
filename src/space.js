import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { relief, NOISE } from './materials.js'

function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function noise3(seed) {
  const r = rng(seed), T = new Float32Array(4096).map(() => r()), at = (x, y, z) => T[(x & 15) | (y & 15) << 4 | (z & 15) << 8]
  const f = t => t * t * (3 - 2 * t), m = (a, b, t) => a + (b - a) * t
  return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = f(x - i), v = f(y - j), w = f(z - k)
    return m(m(m(at(i, j, k), at(i + 1, j, k), u), m(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), m(m(at(i, j, k + 1), at(i + 1, j, k + 1), u), m(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w) }
}
function samplePts(g) { const p = g.attributes.position, o = [], st = Math.max(1, Math.floor(p.count / 260)); for (let i = 0; i < p.count; i += st) o.push(new THREE.Vector3().fromBufferAttribute(p, i)); return o }
function rockGeometry(seed, detail) {
  const r = rng(seed), n = noise3(seed), g0 = new THREE.IcosahedronGeometry(1, detail); g0.deleteAttribute('uv'); g0.deleteAttribute('normal')
  const g = mergeVertices(g0, 1e-5), p = g.attributes.position, v = new THREE.Vector3()
  const craters = Array.from({ length: 26 }, () => ({ c: new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), s: .07 + Math.pow(r(), 3) * .42 }))
  const sq = [1 + r() * .35, .72 + r() * .2, .82 + r() * .2]
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let h = 1 + (n(v.x * 1.3 + 5, v.y * 1.3 + 5, v.z * 1.3 + 5) - .5) * .75 + (n(v.x * 3 + 9, v.y * 3 + 9, v.z * 3 + 9) - .5) * .22 + (n(v.x * 8 + 20, v.y * 8 + 20, v.z * 8 + 20) - .5) * .06
    for (const { c, s } of craters) { const d = v.distanceTo(c) / s; if (d < 1.5) h += s * (d < 1 ? (d * d - 1) * .3 + .07 * d * d : .07 * Math.pow((1.5 - d) * 2, 2)) }
    p.setXYZ(i, v.x * h * sq[0], v.y * h * sq[1], v.z * h * sq[2])
  }
  g.computeVertexNormals(); g.computeBoundingSphere(); return g
}

// x, y, z, size, geometry, kind: 'hit' is verified, 'no' is rejected, '' is background only
const ROCKS = [
  [0, 0, 0, 1.55, 0, 'hit'], [4.4, 2.5, -5, .62, 1, 'no'], [3.4, -2.35, -2.5, .42, 2, 'no'], [-.8, 3.0, -7, .55, 3, 'no'], [7.6, -.4, -9, .85, 2, 'hit'], [1.2, -4.0, -8, .6, 1, 'no'],
  [-8.6, 6.4, -8, .8, 3, ''], [-5.2, -5.0, -5, .5, 1, ''], [-1.7, 2.1, 5.5, .12, 2, ''], [2.3, 1.2, 5.6, .13, 1, ''], [-2, 9, -18, 1.1, 2, ''], [11, 5, -20, 1.2, 3, ''], [3, 6.5, -20, .9, 1, ''], [-1.6, -1.9, 7, .12, 3, ''], [1.9, -1.1, 10, .14, 2, ''],
]
export const EARTH = new THREE.Vector3(46, -13, -62), ER = 20

export function buildSpace(small) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#060607')
  const sunDir = new THREE.Vector3(-.8, .5, -.02).normalize()
  const sun = new THREE.DirectionalLight('#fff3e4', 7.5); sun.position.copy(sunDir); scene.add(sun)
  const rim = new THREE.DirectionalLight('#a8a49e', .45); rim.position.set(.8, -.5, -.6); scene.add(rim, new THREE.AmbientLight('#9a9690', .08))

  const mat = relief(new THREE.MeshStandardMaterial({ color: '#8d8780', roughness: .96, metalness: 0 }), 'fbm3(vObj*7.)*.6+fbm3(vObj*24.)*.25', .1, 'diffuseColor.rgb*=mix(vec3(.55,.5,.47),vec3(1.12,1.08,1.02),smoothstep(.3,.68,fbm3(vObj*2.6+4.)));')
  const geos = [rockGeometry(11, small ? 34 : 60), ...[23, 37, 58].map(s => rockGeometry(s, 24))]
  const rocks = ROCKS.map(([x, y, z, s, g, kind], i) => {
    const m = new THREE.Mesh(geos[g], mat); m.position.set(x, y, z); m.scale.setScalar(s)
    m.rotation.set(i * 1.7, i * 2.3, i); m.userData = { kind, spin: (.03 + (i % 5) * .025) * (i % 2 ? 1 : -1), s0: m.position.clone(), pts: samplePts(geos[g]), rx: i * 1.7, ry: i * 2.3 }
    scene.add(m); return m
  })

  // stars, denser along one band
  const r = rng(4), N = small ? 3500 : 7000, pos = new Float32Array(N * 3), dat = new Float32Array(N * 2), v = new THREE.Vector3(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(.5, 0, .55))
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, band = i < N * .6, y = band ? (r() + r() + r() - 1.5) * .3 : r() * 2 - 1, c = Math.sqrt(Math.max(0, 1 - y * y))
    v.set(Math.cos(a) * c, y, Math.sin(a) * c).applyQuaternion(q).multiplyScalar(400); v.toArray(pos, i * 3)
    dat[i * 2] = band ? .5 + Math.pow(r(), 8) * 1.6 : .6 + Math.pow(r(), 10) * 2.6; dat[i * 2 + 1] = r()
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('d', new THREE.BufferAttribute(dat, 2))
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: { px: { value: 2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 d;uniform float px;varying vec2 vd;void main(){vd=d;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.4,d.x*1.75*px);}`,
    fragmentShader: `varying vec2 vd;void main(){float a=smoothstep(.5,.05,length(gl_PointCoord-.5));vec3 c=mix(vec3(1.,.82,.66),vec3(.78,.87,1.),vd.y);gl_FragColor=vec4(c*a*clamp(vd.x*.85,.1,1.6),a);\n#include <colorspace_fragment>\n}`,
  })); stars.frustumCulled = false; scene.add(stars)

  // Earth
  const eu = { sun: { value: sunDir } }
  const vs = `varying vec3 vN,vP,vO;void main(){vO=normalize(position);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
  const earth = new THREE.Mesh(new THREE.SphereGeometry(ER, 96, 64), new THREE.ShaderMaterial({
    uniforms: { ...eu, map: { value: null } }, vertexShader: vs, fragmentShader: `varying vec3 vN,vP,vO;uniform vec3 sun;uniform sampler2D map;
    void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP),o3=normalize(vO);float l=dot(n,sun);
      vec4 m=texture2D(map,vec2(atan(o3.z,o3.x)/6.2831853+.5,acos(clamp(o3.y,-1.,1.))/3.14159265));vec3 c=m.rgb*m.rgb;
      c+=pow(max(dot(reflect(-sun,n),v),0.),26.)*m.a*.5;float day=smoothstep(-.08,.35,l);float f=pow(1.-max(dot(n,v),0.),3.);
      gl_FragColor=vec4(c*day*1.5+vec3(.2,.5,1.)*f*day*.9,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }))
  // The surface is computed once into a texture so each frame only samples it.
  function bake(renderer) {
    const w = small ? 2048 : 4096, rt = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false }); rt.texture.wrapS = THREE.RepeatWrapping
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, toneMapped: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;${NOISE}
      void main(){float a=(u.x-.5)*6.2831853,b=u.y*3.14159265;vec3 vO=vec3(cos(a)*sin(b),cos(b),sin(a)*sin(b));
      float land=smoothstep(.5,.54,fbm(vO*2.1+3.)+.12*fbm(vO*9.)-.06);
      vec3 q=vO*3.2;q+=1.3*vec3(fbm(q),fbm(q+9.),fbm(q+17.));float cl=smoothstep(.47,.78,fbm(q*vec3(1.,1.9,1.)));
      vec3 sea=mix(vec3(.008,.04,.1),vec3(.012,.085,.16),fbm(vO*4.));vec3 ground=mix(vec3(.07,.1,.04),vec3(.25,.18,.1),smoothstep(.35,.65,fbm(vO*5.+20.)));
      gl_FragColor=vec4(sqrt(mix(mix(sea,ground,land),vec3(.85),cl)),(1.-land)*(1.-cl));}` }))
    q.frustumCulled = false; renderer.setRenderTarget(rt); renderer.render(q, new THREE.Camera()); renderer.setRenderTarget(null)
    q.geometry.dispose(); q.material.dispose(); earth.material.uniforms.map.value = rt.texture
  }
  const air = new THREE.Mesh(new THREE.SphereGeometry(ER * 1.05, 96, 64), new THREE.ShaderMaterial({
    uniforms: eu, vertexShader: vs, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `varying vec3 vN,vP,vO;uniform vec3 sun;void main(){vec3 v=normalize(cameraPosition-vP);float f=max(dot(-normalize(vN),v),0.);float a=pow(clamp(f*3.1,0.,1.),2.6)*smoothstep(-.25,.5,dot(normalize(vN),sun));gl_FragColor=vec4(vec3(.25,.55,1.)*a*.75,a);\n#include <colorspace_fragment>\n}` }))
  earth.add(air); earth.position.copy(EARTH); scene.add(earth)

  // Monte Carlo fan: sampled curves from the asteroid toward Earth. Illustrative only.
  const P = 150, S = 72, lp = [], ld = [], rr = rng(9), g1 = () => (rr() + rr() + rr() + rr() - 2) * 1.0
  const dir = EARTH.clone().normalize(), up = new THREE.Vector3(0, 1, 0), side = dir.clone().cross(up).normalize(), upp = side.clone().cross(dir)
  for (let i = 0; i < P; i++) {
    const a = g1() * 38, b = g1() * 26 + 12, end = EARTH.clone().addScaledVector(side, a).addScaledVector(upp, b).addScaledVector(dir, 34)
    const mid = EARTH.clone().multiplyScalar(.45).addScaledVector(side, a * .22).addScaledVector(upp, b * .28 + 5)
    const pts = []; let hit = 0
    for (let k = 0; k <= S; k++) { const u = k / S, w = new THREE.Vector3().multiplyScalar(0).addScaledVector(mid, 2 * u * (1 - u)).addScaledVector(end, u * u); pts.push(w); if (w.distanceTo(EARTH) < ER) { hit = 1; break } }
    for (let k = 1; k < pts.length; k++) for (const j of [k - 1, k]) { pts[j].toArray(lp, lp.length); ld.push(j / S, hit, rr() * 0 + (i % 17) / 17) }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('d', new THREE.Float32BufferAttribute(ld, 3))
  const fan = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
    uniforms: { p: { value: 0 }, o: { value: 0 }, edge: { value: new THREE.Vector2(0, 1) } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 d;varying vec3 vd;void main(){vd=d;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 vd;uniform float p,o;uniform vec2 edge;void main(){float h=p*1.35-vd.z*.35;if(vd.x>h)discard;float tip=smoothstep(.07,0.,h-vd.x)*step(h,1.);vec3 c=mix(vec3(.72,.74,.78),vec3(1.,.55,.07),vd.y);gl_FragColor=vec4(c,(mix(.32,.95,vd.y)+tip*.6)*o*smoothstep(.02,.1,vd.x)*smoothstep(edge.x,edge.y,gl_FragCoord.x));\n#include <colorspace_fragment>\n}` }))
  fan.frustumCulled = false; scene.add(fan)

  return { scene, bake, rocks, targets: rocks.filter(r => r.userData.kind), fan, stars,
    tick(t, part) { for (const m of rocks) { if (m !== rocks[0]) m.position.copy(m.userData.s0).multiplyScalar(1 + part * part * 9); m.rotation.y = m.userData.ry + t * m.userData.spin; m.rotation.x = m.userData.rx + t * m.userData.spin * .4 } earth.rotation.y = t * .004 } }
}
