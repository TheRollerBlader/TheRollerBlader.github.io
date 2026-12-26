import * as THREE from 'three'

export const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
float fbm3(vec3 p){return (.5*vn(p)+.25*vn(p*2.03+7.1)+.125*vn(p*4.12+21.5))*1.1;}`

// Adds procedural relief to a standard material. `height` is a GLSL expression of vObj.
export function relief(mat, height, amount, tint = '') {
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;varying float vSc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position;vSc=length(modelMatrix[0].xyz);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj;varying float vSc;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${tint}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float hh=(${height})*${amount.toFixed(4)}*vSc;
        vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
        vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
        vec3 g=sign(det)*(dFdx(hh)*r1+dFdy(hh)*r2);
        normal=normalize(abs(det)*normal-g); }`)
  }
  mat.customProgramCacheKey = () => height + amount + tint
  return mat
}

const S = (color, metalness, roughness, extra = {}) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra })
export const M = {
  alu: S('#d4d5d6', 1, .27),
  aluDark: S('#8b8d90', 1, .36),
  black: S('#1b1c1e', .55, .4, { clearcoat: .25, clearcoatRoughness: .5 }),
  shell: S('#e9e8e4', .0, .38, { clearcoat: .5, clearcoatRoughness: .3 }),
  rubber: S('#1d1d1e', 0, .82),
  steel: S('#a9abad', 1, .2),
  board: S('#10251f', .1, .42, { clearcoat: .8, clearcoatRoughness: .25 }),
  chip: S('#121214', .1, .5),
  gold: S('#e2a94a', 1, .25),
  amber: S('#f0980f', .1, .35, { clearcoat: 1, clearcoatRoughness: .15 }),
  kapton: relief(S('#e39019', .72, .24, { clearcoat: 1, clearcoatRoughness: .12 }), 'abs(vn(vObj*vec3(3.1,6.,3.7)+4.)-.5)+.45*abs(vn(vObj*vec3(8.,7.,6.))-.5)', .05),
  glass: S('#4a3a78', 0, .02, { transparent: true, opacity: .2, clearcoat: 1, clearcoatRoughness: 0, iridescence: 1, iridescenceIOR: 1.8, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
}
