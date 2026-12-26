import * as THREE from 'three'
import { M } from './materials.js'
import { buildRover } from './rover.js'
import { buildFace } from './face.js'
import { buildSpace } from './space.js'
import { buildFrc } from './frc.js'
import { buildRubble } from './rubble.js'
import { buildHand } from './hand.js'
import { buildMake } from './make.js'
import { untone } from './util.js'
import { MEDIA, NEWS } from './media.js'

const $ = s => document.querySelector(s), svg = $('#overlay')
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ramp = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const stacked = matchMedia('(max-width:760px),(max-aspect-ratio:6/5)')
const lerp = (a, b, t) => a + (b - a) * t
// Reduced motion shows one still per section. Add ?still to the URL to preview it.
const mq = matchMedia('(prefers-reduced-motion: reduce)'), force = new URLSearchParams(location.search).has('still'), still = { get matches() { return force || mq.matches } }
const sections = [...document.querySelectorAll('[data-scene]')], fades = [...document.querySelectorAll('.fade')].map(el => ({ el, sec: el.closest('section') }))
const PAPER = new THREE.Color('#e4e3df'), STUDIO = new THREE.Color('#cbcac6')

// ---------- files that may still be missing ----------
for (const [id, list] of [['#media', MEDIA], ['#news', NEWS]]) $(id).replaceChildren(...list.map(m => {
  const li = document.createElement('li'), fig = document.createElement('figure'), shot = document.createElement('div'), cap = document.createElement('figcaption'), b = document.createElement('b')
  shot.className = 'shot'; b.textContent = m.title; cap.append(b, m.kind)
  const yt = m.src?.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([\w-]{11})/)
  // YouTube only loads once someone presses play.
  if (yt) {
    const btn = document.createElement('button'), img = document.createElement('img'); btn.type = 'button'; btn.className = 'play'; btn.setAttribute('aria-label', `Play ${m.title} ${m.kind.toLowerCase()}`); img.src = m.poster ?? `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`; img.alt = ''; img.loading = 'lazy'; btn.append(img)
    btn.onclick = () => { const f = document.createElement('iframe'); f.src = `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0`; f.title = `${m.title} ${m.kind.toLowerCase()}`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; btn.replaceWith(f); f.focus() }
    shot.append(btn)
  } else if (m.src) { const video = /\.(mp4|webm|mov)$/i.test(m.src), el = document.createElement(video ? 'video' : 'img'); el.src = m.src; if (video) { el.controls = true; el.preload = m.poster ? 'none' : 'metadata'; if (m.poster) el.poster = m.poster; el.setAttribute('aria-label', `${m.title} ${m.kind.toLowerCase()}`); el.playsInline = true } else { el.alt = `${m.title}: ${m.kind}`; el.loading = 'lazy' }
    if (m.full) { const a = document.createElement('a'); a.href = m.full; a.target = '_blank'; a.rel = 'noopener'; a.append(el); el.alt = `Open the full ${m.title} ${m.kind.toLowerCase()}`; shot.append(a) } else shot.append(el) }
  else shot.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0L100 100M100 0L0 100" stroke="#17181a" stroke-width="1" vector-effect="non-scaling-stroke" opacity=".28"/></svg><span>Coming soon</span>'
  fig.append(shot, cap); li.append(fig); return li
}))
const menu = $('.menu'); addEventListener('click', e => { if (menu.open && (!menu.contains(e.target) || e.target.closest('.menu a'))) menu.open = false }); addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus() } })

let renderer
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }) }
catch { document.body.classList.add('nogl') }
if (renderer) start()

function start() {
  const small = Math.min(innerWidth, innerHeight) < 600
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.localClippingEnabled = true; renderer.autoClear = false

  // ---------- studio ----------
  const scene = new THREE.Scene(), rover = buildRover(), face = buildFace(small); scene.add(rover.root, face.root)
  scene.environment = studioEnv(); scene.environmentIntensity = .82
  const key = new THREE.DirectionalLight('#fffaf2', 2.3); key.position.set(3.5, 9, 5); key.target.position.set(0, 1.5, 0)
  key.castShadow = true; key.shadow.mapSize.setScalar(small ? 1024 : 2048); key.shadow.radius = 5; key.shadow.normalBias = .02; key.shadow.bias = -.0004
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -4, near: 1, far: 18 }); scene.add(key, key.target)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#191714', opacity: 0 })); floor.receiveShadow = true
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); blob.position.y = .004
  scene.add(floor, blob)

  const solidCut = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), inkCut = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)
  for (const m of Object.values(M)) { m.clippingPlanes = [solidCut]; m.clipShadows = true }
  const scan = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[0, 0, -1.6], [0, 0, 1.6], [0, 3.1, 1.6], [0, 3.1, -1.6]].map(p => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: '#d98200', transparent: true, toneMapped: false })); scene.add(scan)

  // ---------- technical drawing pass: outlines from normals and depth ----------
  const inkRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const inkMat = new THREE.ShaderMaterial({ clipping: true, clippingPlanes: [inkCut], side: THREE.DoubleSide, uniforms: { dist: { value: 1 } },
    vertexShader: `varying vec3 n;varying float z;\n#include <clipping_planes_pars_vertex>\nvoid main(){n=normalMatrix*normal;vec4 mvPosition=modelViewMatrix*vec4(position,1.);z=-mvPosition.z;gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}`,
    fragmentShader: `varying vec3 n;varying float z;uniform float dist;\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\ngl_FragColor=vec4(normalize(n)*(gl_FrontFacing?1.:-1.),z-dist+12.);}` })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { t: { value: inkRT.texture }, px: { value: new THREE.Vector2() }, paper: { value: new THREE.Color() }, reveal: { value: 1 } },
    vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform vec3 paper;uniform float reveal;
    float E(vec4 a,vec4 b,vec4 c){float ha=step(.5,a.a),hb=step(.5,b.a),hc=step(.5,c.a);float s=max(abs(ha-hc),abs(hb-hc));
      float n=max(1.-dot(a.xyz,c.xyz),1.-dot(b.xyz,c.xyz))*ha*hb*hc;float d=abs(a.a+b.a-2.*c.a)*ha*hb*hc;return max(s,max(smoothstep(.12,.4,n)*.75,smoothstep(.03,.09,d)));}
    void main(){vec4 c=texture2D(t,u);vec2 x=vec2(px.x,0.),y=vec2(0.,px.y);
      float e=max(E(texture2D(t,u-x),texture2D(t,u+x),c),E(texture2D(t,u-y),texture2D(t,u+y),c));
      float has=step(.5,c.a),r=smoothstep(reveal+.02,reveal-.02,u.x);e*=r;
      float a=max(e,has*r);if(a<.01)discard;gl_FragColor=vec4(mix(paper,vec3(.012),e*.92),a);
      #include <colorspace_fragment>
    }` }))
  quad.frustumCulled = false; const quadScene = new THREE.Scene(); quadScene.add(quad); const flat = new THREE.Camera()

  // ---------- space, first seen through the iris ----------
  const space = buildSpace(small); space.bake(renderer)
  const portal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const iris = new THREE.Mesh(new THREE.CircleGeometry(rover.irisRadius, 72), new THREE.ShaderMaterial({ clipping: true, clippingPlanes: [solidCut],
    uniforms: { t: { value: portal.texture }, res: { value: new THREE.Vector2() }, a: { value: 0 }, R: { value: rover.irisRadius } },
    vertexShader: `varying vec2 q;\n#include <clipping_planes_pars_vertex>\nvoid main(){q=position.xy;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}`,
    fragmentShader: `varying vec2 q;uniform sampler2D t;uniform vec2 res;uniform float a,R;\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>
      float m=-1.,m2=-1.,id=0.;for(int i=0;i<9;i++){float th=float(i)*.698132+a*5.;float d=dot(q,vec2(cos(th),sin(th)));if(d>m){m2=m;m=d;id=float(i);}else if(d>m2)m2=d;}
      vec3 c;float w=fwidth(m);
      if(m<a)c=texture2D(t,gl_FragCoord.xy/res).rgb;
      else{float th=id*.698132+a*5.;float s=dot(q,vec2(-sin(th),cos(th)))/R;c=vec3(.035)+.13*pow(clamp(.5+.5*sin(th*2.+s*2.2),0.,1.),3.);
        c+=.22*smoothstep(w*2.5,0.,m-a);c*=mix(.35,1.,smoothstep(0.,w*2.5,m-m2));c*=mix(1.,.4,smoothstep(.75,1.,length(q)/R));}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }))
  iris.rotation.y = Math.PI / 2; iris.position.copy(rover.iris); rover.seeGroup.add(iris)

  // ---------- camera timeline ----------
  // Units are sections: 0 hero, 1 build, 2 parts, 3 dive, 4 onward space. H is framed height in metres-ish.
  const K = [
    { t: 0, az: 0, el: 0, H: 5.1, fov: 3, x: 0, y: 1.35, z: 0, ox: .1, oy: -.145, m: [6.7, .01, -.06], fit: 1 },
    { t: .12, az: 0, el: 0, H: 5.1, fov: 3, x: 0, y: 1.35, z: 0, ox: .1, oy: -.145, m: [6.7, .01, -.06], fit: 1 },
    { t: 1.0, az: 40, el: 15, H: 4.9, fov: 22, x: 0, y: 1.35, z: 0, ox: .19, oy: 0, m: [5.6, 0, .17], fit: 1 },
    { t: 1.62, az: 54, el: 13, H: 4.7, fov: 24, x: 0, y: 1.35, z: 0, ox: .19, oy: 0, m: [5.4, 0, .17], fit: 1 },
    { t: 2.1, az: 47, el: 15, H: 7.3, fov: 24, x: 0, y: 2.1, z: 0, ox: 0, oy: 0, m: [7.2, 0, .1], fit: 1 },
    { t: 2.6, az: 40, el: 13, H: 7.1, fov: 24, x: 0, y: 2.1, z: 0, ox: 0, oy: 0, m: [7.0, 0, .1], fit: 1 },
    { t: 3.3, az: 82, el: 5, H: 1.9, fov: 30, iris: 1, ox: 0, oy: 0, fit: 0 },
    { t: 3.5, az: 90, el: 0, H: 1.3, fov: 30, iris: 1, ox: 0, oy: 0, fit: 0 },
    { t: 4.0, az: 90, el: 0, H: .06, fov: 30, iris: 1, ox: 0, oy: 0, fit: 0 },
    { t: 19.6, az: 28, el: 16, H: 7.8, fov: 24, x: 0, y: 2.1, z: 0, ox: .19, oy: 0, m: [7.2, 0, .13], fit: 1 },
    { t: 20.5, az: 54, el: 12, H: 4.9, fov: 24, x: 0, y: 1.35, z: 0, ox: .19, oy: 0, m: [5.5, 0, .17], fit: 1 },
    { t: 21.0, az: 62, el: 11, H: 4.9, fov: 24, x: 0, y: 1.35, z: 0, ox: .19, oy: 0, m: [5.5, 0, .17], fit: 1 },
    { t: 30, az: 52, el: 14, H: 5.4, fov: 24, x: 0, y: 1.35, z: 0, ox: .2, oy: 0, m: [5.6, 0, .15], fit: 1 },
    { t: 31, az: 66, el: 9, H: 4.3, fov: 26, x: 0, y: 1.42, z: 0, ox: .2, oy: 0, m: [5.0, 0, .15], mf: 1.36, fit: 1 },
  ]
  const SK = [
    { t: 3.4, p: [2.5, 1, 30], a: [0, 0, 0], ox: 0 }, { t: 4.0, p: [.6, .4, 11.5], a: [0, 0, 0], ox: .2 }, { t: 4.55, p: [-1.2, .5, 9.8], a: [0, 0, 0], ox: .2 },
    { t: 5.0, p: [1.6, .4, 14.6], a: [1.6, -.35, -3], ox: .2 }, { t: 5.6, p: [2.0, .3, 14], a: [1.6, -.35, -3], ox: .2 },
    { t: 6.0, p: [2.6, .7, 11.6], a: [1.1, -.1, -1], ox: .2 }, { t: 6.6, p: [3.0, .8, 10.8], a: [1.0, -.05, -1], ox: .2 },
    { t: 7.05, p: [-6.5, 4.2, 15], a: [9.5, -1.5, -16], ox: .1 }, { t: 7.6, p: [-5.2, 4, 13.5], a: [10.5, -2, -16], ox: .1 },
    { t: 8.05, p: [17, 3, -3], a: [40, -9, -62], ox: .14 }, { t: 9, p: [21, 2, -9], a: [42, -10, -62], ox: .14 }, { t: 10, p: [23, 8, -14], a: [42, 2, -62], ox: 0 },
  ]
  const cam = new THREE.PerspectiveCamera(), scam = new THREE.PerspectiveCamera(38, 1, .1, 900)
  let W, H, dpr, aspect, mobile, quality = 1, tune = true, avg = 16, count = 0, before = 0
  function resize() {
    const r = $('#gl').getBoundingClientRect(); W = Math.round(r.width); H = Math.round(r.height); aspect = W / H; mobile = stacked.matches
    dpr = Math.min(devicePixelRatio || 1, W <= 760 ? 1.75 : 2); if (W * H * dpr * dpr > 6.5e6) dpr = Math.sqrt(6.5e6 / (W * H)); dpr = Math.max(1, dpr * quality)
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false)
    const b = renderer.getDrawingBufferSize(new THREE.Vector2()); inkRT.setSize(b.x, b.y); portal.setSize(b.x, b.y); second.setSize(b.x, b.y); mixer.material.uniforms.asp.value = aspect
    iris.material.uniforms.res.value.copy(b); quad.material.uniforms.px.value.set(.6 * dpr / b.x, .6 * dpr / b.y); space.stars.material.uniforms.px.value = dpr
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  }
  function seg(keys, T) { let i = 0; while (i < keys.length - 2 && T > keys[i + 1].t) i++; return [keys[i], keys[i + 1], ramp(T, keys[i].t, keys[i + 1].t)] }
  function shift(c, ox, oy) { c.aspect = aspect; if (ox || oy) c.setViewOffset(W, H, -ox * W, oy * H, W, H); else c.clearViewOffset(); c.updateProjectionMatrix() }

  const look = new THREE.Vector3(), tmp = new THREE.Vector3(), v = new THREE.Vector3()
  function studioCam(T) {
    const [a, b, u] = seg(K, T), eye = rover.lensPos()
    const get = k => { const xyz = k.iris ? eye : k, m = mobile && k.m; return { x: xyz.x, y: xyz.y, z: xyz.z, H: (m ? m[0] : k.H) * (k.fit ? Math.max(mobile && k.mf || 1, (mobile ? 1.36 : 1.5) / aspect * (mobile ? .62 : 1)) : 1), ox: m ? m[1] : k.ox, oy: m ? m[2] : k.oy } }
    const A = get(a), B = get(b), az = lerp(a.az, b.az, u) * Math.PI / 180, el = lerp(a.el, b.el, u) * Math.PI / 180, fov = lerp(a.fov, b.fov, u)
    const h = Math.exp(lerp(Math.log(A.H), Math.log(B.H), u)), d = h / 2 / Math.tan(fov * Math.PI / 360)
    look.set(lerp(A.x, B.x, u), lerp(A.y, B.y, u), lerp(A.z, B.z, u))
    cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(look); cam.lookAt(look)
    cam.fov = fov; cam.near = Math.max(.015, d - 7); cam.far = d + 26; shift(cam, lerp(A.ox, B.ox, u), lerp(A.oy, B.oy, u)); inkMat.uniforms.dist.value = d
  }
  function spaceCam(T) {
    const [a, b, u] = seg(SK, T), near = mobile ? 1 - ramp(T, 6.6, 7.05) : 0, f = mobile ? 1.5 + .7 * ramp(T, 7.6, 8.05) : Math.max(1, 1.45 / aspect)
    look.fromArray(a.a).lerp(tmp.fromArray(b.a), u); look.x -= near * look.x * .85; scam.position.fromArray(a.p).lerp(tmp.fromArray(b.p), u).sub(look).multiplyScalar(!mobile && T > 7 ? lerp(f, f * f, ramp(T, 7.6, 8)) : f).add(look)
    scam.lookAt(look); const ox = lerp(a.ox, b.ox, u); shift(scam, mobile ? 0 : ox, mobile ? ox * .95 + .1 * ramp(T, 7.6, 8.05) : 0)
  }
  // ---------- the project worlds, built while the visitor reads the opening ----------
  const make = { frc: buildFrc, rubble: buildRubble, hand: buildHand, make: buildMake }, worlds = {}
  function world(n) {
    if (!worlds[n]) { const w = worlds[n] = make[n](scene.environment, small); w.cam = new THREE.PerspectiveCamera(32, 1, w.near ?? .05, w.far ?? 120); w.pr = p => project(p, w.cam) }
    return worlds[n]
  }
  const wa = new THREE.Vector3(), wp = new THREE.Vector3()
  function worldCam(w, T) {
    const [a, b, u] = seg(w.keys, T), g = (k, m, d) => (mobile && k[m]) || k[d], c = w.cam, f = mobile ? w.fit * lerp(a.mk ?? 1, b.mk ?? 1, u) : Math.max(1, 1.5 / aspect)
    wa.fromArray(g(a, 'ma', 'a')).lerp(tmp.fromArray(g(b, 'ma', 'a')), u); wp.fromArray(g(a, 'mp', 'p')).lerp(tmp.fromArray(g(b, 'mp', 'p')), u).sub(wa).multiplyScalar(f).add(wa)
    const y = lerp(a.fol ?? 0, b.fol ?? 0, u) * (w.height ?? 0); wa.y += y; wp.y += y; c.position.copy(wp); c.lookAt(wa); c.rotateZ(lerp(a.roll ?? 0, b.roll ?? 0, u) * (mobile ? .45 : 1)); c.fov = lerp(a.fov ?? 32, b.fov ?? 32, u)
    shift(c, mobile ? 0 : lerp(a.ox, b.ox, u), mobile ? (w.oy ?? .17) : 0); c.updateMatrixWorld()
  }

  // ---------- transitions: two worlds mixed by one shader ----------
  const second = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 2 : 4 })
  const CUTS = [['space', 'frc', 8.68, 8.96, 0], ['frc', 'rubble', 10.66, 10.9, 1], ['rubble', 'hand', 12.64, 12.88, 2], ['hand', 'make', 14.66, 14.86, 4], ['make', 'studio', 19.66, 19.94, 3]], ENDS = [['space', 8.96], ['frc', 10.9], ['rubble', 12.88], ['hand', 14.86], ['make', 19.94]]
  const mixer = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { A: { value: portal.texture }, B: { value: second.texture }, u: { value: 0 }, mode: { value: 0 }, asp: { value: 1 }, c: { value: new THREE.Vector2(.5, .5) } },
    vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 q;uniform sampler2D A,B;uniform float u,asp;uniform int mode;uniform vec2 c;
    float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.3);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 o;vec2 s=vec2(asp,1.),d=(q-c)*s;float r=length(d);
      if(mode==0){float k=sin(u*3.14159),R=.045*k,m=smoothstep(.38,.62,u);vec3 sum=vec3(0.);float w=0.;for(int i=0;i<40;i++){float fi=float(i),a=fi*2.39996,l=sqrt((fi+.5)/40.)*R;vec2 p=q+vec2(cos(a),sin(a))*l/s;vec3 t=mix(texture2D(A,p).rgb,texture2D(B,p).rgb,m);t=min(t,vec3(6.));float g=1.+dot(t,vec3(.6));sum+=t*g;w+=g;}o=sum/w;}
      else if(mode==1){float e=u*1.9,x=r-e;vec2 dir=d/max(r,1e-4)/s;float wv=sin(x*46.)*exp(-abs(x)*7.)*.016*smoothstep(0.,.1,u)*smoothstep(1.,.8,u);vec2 p=q+dir*wv;o=mix(texture2D(B,p).rgb,texture2D(A,p).rgb,smoothstep(-.012,.012,x+.02*sin(x*46.)*exp(-abs(x)*9.)));o+=.16*exp(-abs(x)*60.);}
      else if(mode==2){float a=u*1.35,m=-1.,m2=-1.;for(int i=0;i<9;i++){float th=float(i)*.698132+u*1.6;float v=dot(d,vec2(cos(th),sin(th)));if(v>m){m2=m;m=v;}else if(v>m2)m2=v;}
        float inn=smoothstep(.0015,-.0015,m-a),band=smoothstep(.16*(1.-u),0.,m-a)*(1.-inn);vec3 blade=vec3(.05)+.16*smoothstep(.01,0.,m-a);blade*=mix(.4,1.,smoothstep(0.,.008,m-m2));o=mix(texture2D(A,q).rgb,blade,band);o=mix(o,texture2D(B,q).rgb,inn);}
      else if(mode==3){vec2 p=q*s*2.6;float f=n(p+u)*.5+n(p*2.1+3.)*.3+n(p*4.3-u)*.2,k=u*1.7-.35;float cl=smoothstep(k-.32,k-.05,f);float white=smoothstep(k+.3,k-.02,f)*smoothstep(0.,.12,u);o=mix(texture2D(B,q).rgb,mix(texture2D(A,q).rgb,vec3(.93,.94,.95),white),cl);}
      else o=mix(texture2D(A,q).rgb,texture2D(B,q).rgb,smoothstep(0.,1.,u));
      gl_FragColor=vec4(o,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); mixer.frustumCulled = false
  const mixScene = new THREE.Scene(); mixScene.add(mixer)

  const project = (p, c) => { v.copy(p).project(c); return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H, v.z] }

  // ---------- overlay ----------
  const f1 = n => n.toFixed(1)
  function drawOverlay(T, intro, more = '') {
    let o = more
    const dim = (1 - ramp(T, .1, .4)) * ramp(intro, .75, 1)
    if (dim > .01) {
      const [x0, y0] = project(tmp.set(-1.835, 0, 0), cam), [x1] = project(tmp.set(1.835, 0, 0), cam), [xr, yt] = project(tmp.set(1.835, 2.715, 0), cam)
      const y = y0 + 22, x = xr + 26, L = (d) => `<path d="${d}"/>`, ar = (x, y, dx, dy) => `<path fill="#17181a" stroke="none" d="M${x} ${y}l${dx * 9 + dy * 3} ${dy * 9 + dx * 3}l${-dy * 6} ${-dx * 6}z"/>`
      const mx = (x0 + x1) / 2, my = (yt + y0) / 2
      o += `<g opacity="${dim}" stroke="#17181a" stroke-width="1" fill="none">${L(`M${x0} ${y0 + 6}V${y + 6}M${x1} ${y0 + 6}V${y + 6}M${x0} ${y}H${mx - 36}M${mx + 36} ${y}H${x1}M${x1 + 8} ${y0}H${x + 6}M${x - 60} ${yt}H${x + 6}M${x} ${yt}V${my - 14}M${x} ${my + 14}V${y0}M${x0 - 40} ${y0}H${x1 + 8}`)}${ar(x0, y, 1, 0)}${ar(x1, y, -1, 0)}${ar(x, yt, 0, 1)}${ar(x, y0, 0, -1)}
        <g fill="#17181a" stroke="none" text-anchor="middle"><text x="${mx}" y="${y + 5}">734 mm</text><text x="${x}" y="${my + 5}">543 mm</text></g></g>`
    }
    const lab = ramp(T, 1.95, 2.15) * (1 - ramp(T, 2.55, 2.66))
    if (lab > .01) for (const li of document.querySelectorAll('.parts li')) {
      const r = li.getBoundingClientRect(), [ax, ay] = project(rover.anchor(li.dataset.part), cam), right = r.left > W / 2
      const sx = mobile ? r.left + 14 : right ? r.left - 14 : r.left + li.querySelector("h3").textContent.length * 24 + 14, sy = mobile ? r.top - 10 : r.top + 24
      const ex = lerp(sx, ax, lab), ey = lerp(sy, ay, lab), kx = mobile ? sx : lerp(sx, ax, .45), ky = mobile ? lerp(sy, ay, .45) : sy
      if (mobile) { o += `<g opacity="${lab}"><circle cx="${f1(ax)}" cy="${f1(ay)}" r="5" fill="#ffb02e" stroke="#17181a" stroke-width="1.25"/><text x="${f1(ax)}" y="${f1(ay + (li.dataset.part === 'listen' ? 34 : -18))}" text-anchor="middle" fill="#17181a">${{ see: 'See', listen: 'Listen', act: 'Act' }[li.dataset.part]}</text></g>`; continue }
      o += `<g opacity="${lab}"><path d="M${f1(sx)} ${f1(sy)}L${f1(kx)} ${f1(ky)}L${f1(ex)} ${f1(ey)}" fill="none" stroke="#17181a" stroke-width="1.25"/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="5" fill="#ffb02e" stroke="#17181a" stroke-width="1.25"/></g>`
    }
    if (T > 4.9 && T < 6.85) {
      const out = 1 - ramp(T, 6.66, 6.82)
      space.targets.forEach((m, i) => {
        const on = ramp(T, 4.98 + i * .05, 5.08 + i * .05); if (on < .01) return
        let l = 1e9, t = 1e9, rt = -1e9, bt = -1e9; for (const p of m.userData.pts) { const [a, b] = project(tmp.copy(p).applyMatrix4(m.matrixWorld), scam); l = Math.min(l, a); rt = Math.max(rt, a); t = Math.min(t, b); bt = Math.max(bt, b) }
        const x = (l + rt) / 2, y = (t + bt) / 2, grow = lerp(1.7, 1, on), rx = ((rt - l) / 2 + 7) * grow, ry = ((bt - t) / 2 + 7) * grow
        const ok = m.userData.kind === 'hit', j = ramp(T, 5.97 + i * .06, 6.06 + i * .06), c = Math.min(rx, ry) * .36
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => `M${f1(x + a * rx)} ${f1(y + b * (ry - c))}V${f1(y + b * ry)}H${f1(x + a * (rx - c))}`).join('')
        const label = j < .5 ? 'Candidate' : ok ? 'Verified' : 'Rejected', col = j > .5 && !ok ? '#a9a59c' : '#ffb02e', op = on * out * ramp(y - ry, 44, 76) * (ok ? 1 : 1 - j * .1)
        const box = ok ? `<rect x="${f1(x - rx)}" y="${f1(y - ry)}" width="${f1(rx * 2)}" height="${f1(ry * 2)}" opacity="${j}"/>` : `<path opacity="${j}" d="M${f1(x - rx * .8 * j)} ${f1(y - ry * .8 * j)}L${f1(x + rx * .8 * j)} ${f1(y + ry * .8 * j)}"/>`
        o += `<g opacity="${f1(op * 10) / 10}"><g fill="none" stroke="${col}" stroke-width="2">`+ `<path d="${q}"/>${box}</g><text x="${f1(x - rx)}" y="${f1(y - ry - 9)}" fill="${col}">${label}</text></g>`
      })
    }
    if (o !== drawOverlay.last) svg.innerHTML = drawOverlay.last = o
  }

  // ---------- frame ----------
  const measure = () => {
    const y = innerHeight * .0
    for (let i = 0; i < sections.length; i++) { const r = sections[i].getBoundingClientRect(); if (r.bottom > y || i === sections.length - 1) return i + clamp((y - r.top) / r.height, 0, 2) }
    return 0
  }
  const STILL = [0, 1.64, 2.3, 2.3, 4.2, 5.45, 6.5, 7.5, 8.4, 9.5, 10.45, 11.7, 12.5, 13.2, 14.45, 15.45, 16.35, 17.14, 18.42, 19.42, 20.56, 21, 21]

  // drag to spin the CAD part
  const grab = $('.grab'); let drag = null
  grab.addEventListener('pointerdown', e => { if (e.target.closest('a')) return; drag = e.clientX; world('make').held = true; grab.classList.add('held') })
  addEventListener('pointermove', e => { if (drag !== null) { world('make').drag(e.clientX - drag); drag = e.clientX } })
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { if (drag !== null) { drag = null; world('make').held = false; grab.classList.remove('held') } })
  let yaw = 0

  // ---------- drawing one world ----------
  const typed = $('#typed'), full = typed.textContent, footer = $('#contact'); let extraSvg = ''
  function updateWorld(n, T) {
    if (n === 'space') { space.tick(time, ramp(T, 6.6, 7.1)); spaceCam(T); scam.updateMatrixWorld(); return }
    if (n === 'studio') { lateStudio(T, 0); return }
    const w = world(n); w.update(T, time, still.matches); worldCam(w, T)
  }
  function drawWorld(n, T, target) {
    renderer.setRenderTarget(target)
    if (n === 'space') { if (target) space.scene.background.setRGB(.0172, .0172, .0175, THREE.LinearSRGBColorSpace); else space.scene.background.set('#060607'); renderer.clear(); renderer.render(space.scene, scam) }
    else if (n === 'studio') { scene.background = target ? untone(STUDIO) : null; renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); scene.background = null }
    else { const w = world(n); if (w.tiles?.(T)) extraSvg += w.drawTiles(T, renderer, target, w.cam, W, H, dpr, mobile); else { renderer.clear(); renderer.render(w.scene, w.cam) } }
  }
  // the rover reassembles and drives off after the last project; Krish's own head takes its place at the contact section
  const FACE_AZ = 66 * Math.PI / 180, facePos = new THREE.Vector3(), mouse = { x: 0, y: 0, d: 0, on: false, link: false }; face.root.rotation.y = FACE_AZ
  addEventListener('pointermove', e => { mouse.d += Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y); mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouse.link = !!e.target.closest?.('a,button') })
  addEventListener('pointerdown', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; if (!e.target.closest?.('a,button')) face.wink() })
  document.documentElement.addEventListener('pointerleave', () => { mouse.on = mouse.link = false })
  footer.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { const b = e.target.getBoundingClientRect(); Object.assign(mouse, { x: b.left + b.width / 2, y: b.top + b.height / 2, on: true, link: true }) } }); footer.addEventListener('focusout', () => { mouse.link = false })
  function lateStudio(T, contact, dt = 0) {
    const done = contact > 0, me = done && face.ready; scan.visible = false; iris.material.uniforms.a.value = 0; rover.lens(0); rover.explode(done ? 0 : 1 - ramp(T, 19.98, 20.42))
    const x = done ? 0 : ramp(T, 20.5, 21) * 1.1; rover.root.position.x = x; blob.position.x = me ? -.4 : x; rover.roll(-x / .467); rover.look(yaw += (-.42 * +done - yaw) * (dt ? 1 - Math.exp(-dt * 5) : 1))
    rover.root.visible = !me; face.root.visible = me; blob.scale.setScalar(me ? .46 : 1)
    floor.material.opacity = .3; blob.material.opacity = .55; studioCam(done ? 30 + contact : T); cam.updateMatrixWorld()
    if (me && contact < 1) { cam.view.offsetY = (cam.view.offsetY || 0) - (1 - contact) * H; cam.updateProjectionMatrix() } // rises with the page
    if (me) {
      face.root.updateMatrixWorld(); facePos.set(0, .1, .3); face.inner.localToWorld(facePos); const [fx, fy] = project(facePos, cam), w = H * .2 * (mobile ? .8 : 1), box = $('#gl').getBoundingClientRect()
      face.update(dt, time, { x: (mouse.x - box.left - fx) / w, y: (fy - mouse.y + box.top) / w, moved: mouse.d / w, active: mouse.on, mood: mouse.link ? 'link' : '', wake: ramp(contact, .35, .95), still: still.matches }); mouse.d = 0
    }
  }
  let T = null, born = performance.now(), last = born, time = 0
  function frame(now) {
    const raw = now - last, dt = Math.min(.05, raw / 1000); last = now
    // Drop resolution if the device misses frames, but undo it when that does not help (some browsers cap at 30fps).
    if (tune && now - born > 2500 && raw < 200) {
      avg += (raw - avg) * .06
      if (++count > 70 && avg > 24) {
        if (before && avg > before * .88) { quality += .18; tune = false } else if (quality > .55) { before = avg; quality -= .18 } else tune = false
        count = 0; resize()
      }
    }
    const vh = innerHeight; let goal = measure()
    if (still.matches) { const i = sections.findLastIndex(s => s.getBoundingClientRect().top < vh * .5); goal = STILL[Math.max(0, i)]; T = goal }
    else { time += dt; if (T === null || Math.abs(goal - T) > 1.6) { if (T !== null) $('#gl').animate([{ opacity: 0 }, { opacity: 1 }], 500); T = goal } else T += (goal - T) * (1 - Math.exp(-dt * 7)) }
    if (window.__T !== undefined) T = window.__T

    for (const { el, sec } of fades) {
      const r = sec.getBoundingClientRect(), o = clamp((vh * .5 - r.top) / (vh * .4)) * clamp((r.bottom - vh * .72) / (vh * .24))
      el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : ''
    }
    document.body.classList.toggle('dark', T > 3.72 && T < 10.78); document.body.classList.toggle('solid', T > 20.72);
    const nt = still.matches ? full.length : Math.round(clamp((T - 14.84) / .3) * full.length); if (typed.textContent.length !== nt) typed.textContent = full.slice(0, nt); document.body.classList.toggle('top', T < .5)

    const intro = still.matches ? 1 : clamp((now - born) / 1900)
    const inStudio = T < 4, lit = ramp(T, .95, 1.6)
    if (inStudio) {
      const cut = lerp(-2.1, 2.3, clamp((T - 1.0) / .58)), sweeping = T > 1 && T < 1.58
      rover.root.position.x = blob.position.x = 0; rover.root.position.y = 0; yaw = 0; rover.root.visible = true; face.root.visible = false; blob.scale.setScalar(1)
      solidCut.constant = T >= 1.58 ? 99 : T <= 1 ? -99 : cut; inkCut.constant = -solidCut.constant
      scan.position.x = cut; scan.visible = sweeping; scan.material.opacity = Math.sin(clamp((T - 1) / .58) * Math.PI) ** .4
      rover.explode(ramp(T, 1.66, 2.12)); rover.look(0); rover.lens(ramp(T, 3.12, 3.42)); rover.roll(-lerp(0, .5, ramp(T, 1.0, 1.6)))
      floor.material.opacity = .3 * lit; blob.material.opacity = .55 * lit * (1 - .45 * ramp(T, 1.66, 2.12))
      iris.material.uniforms.a.value = ramp(T, 3.5, 3.84) * (rover.irisRadius * 1.02)
      const bg = quad.material.uniforms.paper.value.copy(PAPER).lerp(STUDIO, lit); document.documentElement.style.backgroundColor = '#' + bg.getHexString()
      studioCam(T); cam.updateMatrixWorld()
    } else { document.documentElement.style.backgroundColor = T < 10.78 ? '#070708' : '#cbcac6'; solidCut.constant = 99 }
    const seeSpace = T > 3.48 && T < 8.96; extraSvg = ''
    if (seeSpace) {
      space.tick(time, ramp(T, 6.6, 7.1)); spaceCam(T); scam.updateMatrixWorld()
      space.fan.material.uniforms.edge.value.set(mobile ? -2 : W * dpr * .36, mobile ? -1 : W * dpr * .56); space.fan.material.uniforms.p.value = ramp(T, 6.95, 7.6); space.fan.material.uniforms.o.value = ramp(T, 6.9, 7.05) * lerp(1, .55, ramp(T, 8.7, 9.6))
    }
    if (inStudio) {
      if (seeSpace) { space.scene.background.setRGB(.0172, .0172, .0175, THREE.LinearSRGBColorSpace); renderer.setRenderTarget(portal); renderer.clear(); renderer.render(space.scene, scam) } // pre-compensated: the iris shader tone-maps it
      if (T < 1.6) {
        iris.visible = false; floor.visible = blob.visible = false; const s = scan.visible; scan.visible = false
        rover.root.traverse(o => { if (o.userData.glass) o.visible = false })
        const env = scene.environment; renderer.shadowMap.autoUpdate = false
        renderer.setRenderTarget(inkRT); renderer.setClearColor(0, 0); renderer.clear(); scene.overrideMaterial = inkMat; renderer.render(scene, cam); scene.overrideMaterial = null
        rover.root.traverse(o => { if (o.userData.glass) o.visible = true })
        renderer.shadowMap.autoUpdate = true; iris.visible = floor.visible = blob.visible = true; scan.visible = s; scene.environment = env
      }
      renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear()
      if (T > 1) renderer.render(scene, cam)
      if (T < 1.6) { quad.material.uniforms.reveal.value = still.matches ? 1.1 : lerp(-.05, 1.1, 1 - Math.pow(1 - clamp(intro / .8), 2)); renderer.render(quadScene, flat) }
    } else {
      const contact = clamp(1 - footer.getBoundingClientRect().top / vh), cutting = CUTS.find(c => T > c[2] && T < c[3])
      if (T >= 20.995 || contact > 0) { if (contact > 0) { lateStudio(21, still.matches ? 1 : contact, dt); drawWorld('studio', 21, null) } }
      else if (cutting) {
        const [a, b, t0, t1, mode] = cutting, u = mixer.material.uniforms; updateWorld(a, T); updateWorld(b, T); drawWorld(a, T, portal); drawWorld(b, T, second)
        u.u.value = (T - t0) / (t1 - t0); u.mode.value = mode; u.c.value.set(mobile ? .5 : mode === 1 ? .78 : .68, mobile ? .67 : .5); renderer.setRenderTarget(null); renderer.render(mixScene, flat)
      } else {
        const n = (ENDS.find(e => T < e[1]) ?? ['studio'])[0]; if (n !== 'space') updateWorld(n, T); drawWorld(n, T, null)
        if (worlds[n]) extraSvg += worlds[n].overlay(T, worlds[n].pr, W, H, mobile)
      }
      if (T > 14.62 && T < 15.4) { // the hand's 21 landmarks become the sketch's construction points
        const h = world('hand'), m = world('make'); if (T > 14.86) { h.update(14.62, time); worldCam(h, 14.62) } if (T < 14.66) { m.update(T, time); worldCam(m, T) }
        const a = h.points(h.pr), b = m.points(m.pr), o = 1 - ramp(T, 15.26, 15.38)
        extraSvg += `<g opacity="${o}" fill="#ffb02e" stroke="#17181a" stroke-width="1.25">${a.map((p, i) => { const k = ramp(T, 14.66 + i * .006, 14.84 + i * .006); return `<circle cx="${f1(lerp(p[0], b[i][0], k))}" cy="${f1(lerp(p[1], b[i][1], k) - Math.sin(k * Math.PI) * 40)}" r="${mobile ? 3.5 : 4.5}"/>` }).join('')}</g>`
      }
    }
    drawOverlay(T, intro, extraSvg)
    requestAnimationFrame(frame)
  }
  resize(); addEventListener('resize', resize)
  // compile both scenes up front so the first scroll does not hitch
  solidCut.constant = 99; studioCam(2); spaceCam(4); renderer.compile(scene, cam); renderer.compile(space.scene, scam)
  requestAnimationFrame(frame)
  const queue = Object.keys(make), next = async () => { const n = queue.shift(); if (!n) return; const w = world(n); w.update(w.keys[0].t, 0); worldCam(w, w.keys[0].t); try { await renderer.compileAsync(w.scene, w.cam) } catch {} setTimeout(next, 250) }
  setTimeout(next, 2300)

  function studioEnv() {
    const s = new THREE.Scene(), box = (c, i, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
    s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying float y;void main(){y=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;void main(){gl_FragColor=vec4(mix(vec3(.2,.19,.18),vec3(.62,.62,.63),smoothstep(-.35,.5,y)),1.);}' })))
    box('#fff', 9, 11, 7, .1, 1, 12, 2); box('#fff8ec', 7, 3, 12, .1, 13, 5, 8); box('#eaf1ff', 5, 2.4, 12, .1, -13, 4, 7); box('#fff', 6, 2, 10, .1, 14, 3, -7)
    box('#0a0a0a', 1, 3, 12, .1, 7, 3, 12); box('#0a0a0a', 1, 10, 2.5, .1, 0, -3, 13); box('#fff', 5, 9, 1.4, .1, -2, 6, -13)
    const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .025).texture; p.dispose(); return t
  }
  function blobTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 20, 128, 128, 128)
    r.addColorStop(0, 'rgba(20,18,15,.8)'); r.addColorStop(.55, 'rgba(20,18,15,.4)'); r.addColorStop(1, 'rgba(20,18,15,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256)
    return new THREE.CanvasTexture(c)
  }
}
