import * as THREE from 'three'
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const ramp = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const lerp = (a, b, t) => a + (b - a) * t
export const f1 = n => n.toFixed(1)
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

// Inverse of the neutral tone mapper for mid tones, so a backdrop lands on the exact page colour.
export function untone(c) {
  const k = new THREE.Color(c), m = Math.min(k.r, k.g, k.b), o = (m >= .04 ? m + .04 : Math.sqrt(m / 6.25)) - m
  k.r += o; k.g += o; k.b += o; return k
}
export function backdrop(top, bottom = top, mid = .0, soft = .6) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { a: { value: untone(top) }, b: { value: untone(bottom) }, s: { value: new THREE.Vector2(mid - soft, mid + soft) } },
    vertexShader: 'varying float y;void main(){y=normalize(position).y;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
    fragmentShader: 'varying float y;uniform vec3 a,b;uniform vec2 s;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(s.x,s.y,y)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }))
  m.frustumCulled = false; m.renderOrder = -10; return m
}
export function sun(scene, color, power, pos, size, map = 2048) {
  const l = new THREE.DirectionalLight(color, power); l.position.set(...pos); l.castShadow = true; l.shadow.mapSize.setScalar(map); l.shadow.radius = 4; l.shadow.normalBias = .02; l.shadow.bias = -.0004
  Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: .1, far: 60 }); scene.add(l, l.target); return l
}
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
const q = new THREE.Vector3()
export function corners(sx, sy, sz, cx = 0, cy = 0, cz = 0) { const o = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) o.push(V(cx + a * sx / 2, cy + b * sy / 2, cz + c * sz / 2)); return o }
// Screen-space box around a set of local points.
export function bbox(pts, matrix, pr) {
  let l = 1e9, t = 1e9, r = -1e9, b = -1e9, ok = true
  for (const p of pts) { const [x, y, z] = pr(q.copy(p).applyMatrix4(matrix)); if (z > 1) ok = false; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y) }
  return ok ? [l, t, r, b] : null
}
export function brackets([l, t, r, b], on, col, label, w = 2) {
  const g = lerp(1.5, 1, on), cx = (l + r) / 2, cy = (t + b) / 2, x = ((r - l) / 2 + 5) * g, y = ((b - t) / 2 + 5) * g, c = Math.min(x, y) * .42
  const d = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => `M${f1(cx + i * x)} ${f1(cy + j * (y - c))}V${f1(cy + j * y)}H${f1(cx + i * (x - c))}`).join('')
  return `<g opacity="${f1(on * 10) / 10}"><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>${label ? `<text x="${f1(cx - x)}" y="${f1(cy - y - 8)}" fill="${col}">${label}</text>` : ''}</g>`
}
