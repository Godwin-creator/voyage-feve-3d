// Le voyage d'une fève : récit 3D au défilement pour ChainCacao.
// Three.js r170 (modules ES), GSAP ScrollTrigger, Lenis. Tout est réglé pour PC d'abord, téléphone ensuite.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const $ = s => document.querySelector(s);
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = !fine || innerWidth < 860;
const gsap = window.gsap, ST = window.ScrollTrigger;

// ---------- quality tiers ----------
const Q = mobile
  ? { dpr: Math.min(devicePixelRatio, 1.5), shadows: false, bloom: false, samples: 0, beans: 240, pod: [72, 40], sphere: 72, dust: 260, stars: 900 }
  : { dpr: Math.min(devicePixelRatio, 2), shadows: true, bloom: true, samples: 4, beans: 720, pod: [180, 96], sphere: 160, dust: 900, stars: 2400 };

if (!mobile) $('#hint1').textContent = 'Glisse la souris sur la cabosse pour la tourner. Molette ou touches J et K pour avancer.';
if (mobile) { $('#hint1').textContent = 'Glisse ton doigt de côté pour tourner la cabosse. Fais défiler pour suivre la fève.'; $('#hint4').textContent = 'Touche un bloc pour lire ce qu\'il contient.'; }

// ---------- renderer, with a fallback when WebGL is missing ----------
const canvas = $('#gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  $('#loader').classList.add('done'); $('#nogl').hidden = false;
  throw e;
}
renderer.setPixelRatio(Q.dpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const bg = new THREE.Color('#0d2118');
scene.background = bg;
scene.fog = new THREE.FogExp2(bg.clone(), 0.05);
const camera = new THREE.PerspectiveCamera(mobile ? 46 : 36, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0, 0.4, 6.4);

// ---------- loading with real progress ----------
const manager = new THREE.LoadingManager();
const ltext = $('#ltext'), lfill = $('#lfill');
manager.onProgress = (url, done, total) => {
  lfill.style.transform = `scaleX(${done / total})`;
  ltext.textContent = `Images chargées : ${done} sur ${total}`;
};
manager.onError = url => { ltext.textContent = `Une image n'a pas pu se charger (${url.split('/').pop()}). La page continue sans elle.`; };
const tl = new THREE.TextureLoader(manager);
const tex = (p, srgb) => { const t = tl.load(p); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
const T = {
  env: tex('assets/env-sunset.jpg', true),
  day: tex('assets/earth-day.webp', true),
  night: tex('assets/earth-night.webp', true),
  relief: tex('assets/earth-relief.webp'),
  rough: tex('assets/earth-rough.webp')
};

// shared GLSL helpers
const NOISE = `
float h3(vec3 p){p=fract(p*0.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const U = { uTime: { value: 0 } };

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#cfe7c0', '#2a1a0c', 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
sun.position.set(4, 6, 5);
sun.castShadow = Q.shadows;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -5; sun.shadow.camera.right = 5; sun.shadow.camera.top = 5; sun.shadow.camera.bottom = -5;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 30;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#9fd0ff', 0.8);
rim.position.set(-5, 2, -4);
scene.add(rim);

// ---------- the forest: cacao trunk, leaves, far trunks ----------
const forest = new THREE.Group(); scene.add(forest);
function barkMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      float n=vn(vLoc*vec3(9.,1.6,9.))*.6+vn(vLoc*22.)*.4;
      float lich=smoothstep(.62,.75,vn(vLoc*3.1+7.));
      vec3 c=mix(vec3(.07,.05,.035),vec3(.2,.15,.1),n);
      c=mix(c,vec3(.33,.36,.27),lich*.35);
      diffuseColor.rgb=c;`);
  };
  return m;
}
function trunkGeo(r0, r1, h) {
  const g = new THREE.CylinderGeometry(r0, r1, h, 56, 48, true);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.x, v.z);
    const k = 1 + 0.05 * Math.sin(a * 9 + v.y * 1.3) + 0.03 * Math.sin(a * 23 - v.y * 4) + 0.02 * Math.sin(v.y * 11 + a * 3);
    p.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
const trunk = new THREE.Mesh(trunkGeo(0.32, 0.4, 9), barkMat());
trunk.position.set(-0.95, 1.2, -0.55); trunk.rotation.z = 0.06;
trunk.castShadow = trunk.receiveShadow = true;
forest.add(trunk);
for (let i = 0; i < 7; i++) {
  const t = new THREE.Mesh(trunkGeo(0.28 + Math.random() * 0.2, 0.4, 14), barkMat());
  const a = i / 7 * Math.PI * 2 + 0.4;
  t.position.set(Math.cos(a) * (6 + i % 3 * 3), 3, -9 - Math.abs(Math.sin(a)) * 6 - i % 2 * 3);
  forest.add(t);
}
// leaves
function leafGeo() {
  const s = new THREE.Shape(); const L = 1.7, W = 0.36;
  s.moveTo(0, 0);
  s.bezierCurveTo(W, L * 0.2, W * 1.05, L * 0.7, 0, L);
  s.bezierCurveTo(-W * 1.05, L * 0.7, -W, L * 0.2, 0, 0);
  const g = new THREE.ShapeGeometry(s, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, -Math.pow(y / L, 2) * 0.35 - Math.abs(x) * 0.25);
  }
  g.computeVertexNormals();
  return g;
}
const leafMat = new THREE.MeshStandardMaterial({ color: '#2f5a26', roughness: 0.55, side: THREE.DoubleSide, transparent: true });
leafMat.onBeforeCompile = s => {
  s.uniforms.uTime = U.uTime;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    vLoc=position;
    float ph=instanceMatrix[3].x*3.1+instanceMatrix[3].y*1.7;
    transformed.z+=sin(uTime*1.4+ph+position.y*2.2)*.05*position.y;
    transformed.x+=sin(uTime*1.1+ph*1.3)*.03*position.y;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
    float mid=1.-smoothstep(.006,.018,abs(vLoc.x));
    float vein=1.-smoothstep(.0,.06,abs(fract((vLoc.y-abs(vLoc.x)*1.4)*7.)-.5));
    vein*=smoothstep(.02,.06,abs(vLoc.x));
    float n=vn(vLoc*14.);
    vec3 c=mix(vec3(.05,.16,.04),vec3(.13,.3,.07),smoothstep(0.,1.7,vLoc.y)*.6+n*.4);
    c=mix(c,vec3(.32,.45,.12),max(mid,vein*.45));
    diffuseColor.rgb=c;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance+=vec3(.05,.12,.02)*(1.-abs(dot(normal,normalize(vViewPosition))));`);
};
const LEAVES = 14;
const leaves = new THREE.InstancedMesh(leafGeo(), leafMat, LEAVES);
leaves.castShadow = true;
{
  const o = new THREE.Object3D();
  for (let i = 0; i < LEAVES; i++) {
    const a = i / LEAVES * Math.PI * 2;
    const y = 1.3 + (i % 5) * 0.45;
    o.position.set(-0.95 + Math.cos(a) * 0.32, y, -0.55 + Math.sin(a) * 0.32);
    o.rotation.set(0, -a + Math.PI / 2, 0);
    o.rotateX(-0.9 - (i % 3) * 0.25);
    o.rotateY((i % 2 ? 1 : -1) * 0.3);
    const sc = 0.9 + (i % 5) * 0.12; o.scale.set(sc, sc, sc);
    o.updateMatrix(); leaves.setMatrixAt(i, o.matrix);
  }
}
forest.add(leaves);

// ---------- the pod, in two halves so it can open ----------
const pod = new THREE.Group(); pod.position.set(0, 0.25, 0); scene.add(pod);
const podSpin = new THREE.Group(); pod.add(podSpin);
function podProfile() {
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const r = 0.66 * Math.pow(Math.sin(Math.PI * t), 0.72) * (1 + 0.12 * (t - 0.5)) + 0.001;
    pts.push(new THREE.Vector2(r, -1.25 + t * 2.5 + 0.08 * Math.pow(1 - t, 6)));
  }
  return pts;
}
function podHalf(phiStart) {
  const g = new THREE.LatheGeometry(podProfile(), Q.pod[0] / 2, phiStart, Math.PI);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.x, v.z);
    const ridge = Math.pow(Math.abs(Math.cos(a * 5)), 2.2);
    const wr = 0.012 * Math.sin(v.y * 31 + a * 4) + 0.008 * Math.sin(v.y * 57 - a * 9);
    const k = 1 + 0.085 * ridge + wr;
    p.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
const uRipe = { value: 1 };
const skin = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffd08a') });
skin.onBeforeCompile = s => {
  s.uniforms.uRipe = uRipe;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; uniform float uRipe;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
    float t=clamp(vLoc.y/2.5+.5,0.,1.);
    float ph=atan(vLoc.x,vLoc.z);
    float ridge=pow(abs(cos(ph*5.)),2.2);
    float n=vn(vLoc*5.)*.6+vn(vLoc*17.)*.4;
    vec3 yel=vec3(.86,.48,.05), red=vec3(.62,.16,.03), grn=vec3(.2,.32,.05);
    vec3 c=mix(yel,red,smoothstep(.25,1.05,t*.8+n*.45+(1.-ridge)*.15));
    c=mix(grn,c,smoothstep(.05,.45,uRipe+t*.4+n*.3-.2));
    c*=mix(.62,1.08,ridge);
    float spot=smoothstep(.74,.84,vn(vLoc*8.+3.));
    c=mix(c,vec3(.16,.07,.02),spot*.7);
    diffuseColor.rgb=c;`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor=mix(.32,.78,smoothstep(.74,.84,vn(vLoc*8.+3.))+(1.-pow(abs(cos(atan(vLoc.x,vLoc.z)*5.)),2.2))*.35);`);
};
const pulp = new THREE.MeshPhysicalMaterial({ color: '#efe6d2', roughness: 0.42, side: THREE.BackSide, sheen: 1, sheenColor: new THREE.Color('#fff7e6'), sheenRoughness: 0.4 });
const halves = [0, Math.PI].map(ph => {
  const g = podHalf(ph);
  const h = new THREE.Group();
  const outer = new THREE.Mesh(g, skin), inner = new THREE.Mesh(g, pulp);
  inner.scale.setScalar(0.985);
  outer.castShadow = true;
  h.add(outer, inner); podSpin.add(h);
  return h;
});
// stem toward the trunk
const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.75, 12), new THREE.MeshStandardMaterial({ color: '#4d5b2a', roughness: 0.8 }));
stem.position.set(-0.32, 1.42, -0.24); stem.rotation.z = 0.9; stem.rotation.x = 0.4;
pod.add(stem);
pod.rotation.z = -0.18;

// ---------- beans, instanced, with a drying shader ----------
function beanGeo() {
  const g = new THREE.SphereGeometry(0.1, 20, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * 0.92 * (1 - 0.18 * z * 10 * 0.1), y * 0.58 + 0.025 * (z * 10) * (z * 10) * 0.12, z * 1.55);
  }
  g.computeVertexNormals();
  return g;
}
const uDry = { value: 0 };
const beanMat = new THREE.MeshStandardMaterial({ roughness: 0.4 });
beanMat.onBeforeCompile = s => {
  s.uniforms.uDry = uDry;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSeed; varying float vSeed; varying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed=aSeed; vLoc=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSeed; varying vec3 vLoc; uniform float uDry;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
    float d=clamp(uDry*1.35-vSeed*.35,0.,1.);
    float n=vn(vLoc*26.+vSeed*40.);
    vec3 pul=vec3(.6,.55,.47), pur=vec3(.3,.08,.12), brn=vec3(.27,.12,.05);
    vec3 c=mix(pul,pur,smoothstep(.05,.45,d+n*.12));
    c=mix(c,brn,smoothstep(.45,.95,d+n*.1));
    c*=.82+.36*n;
    float crack=smoothstep(.04,0.,abs(vLoc.x))*smoothstep(.3,.8,d);
    c*=1.-crack*.45;
    diffuseColor.rgb=c;`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor=mix(.22,.8,clamp(uDry*1.35-vSeed*.35,0.,1.));`);
};
const NB = Q.beans, NPOD = 34;
const beans = new THREE.InstancedMesh(beanGeo(), beanMat, NB);
beans.castShadow = true; beans.receiveShadow = true;
beans.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const seeds = new Float32Array(NB);
const BA = [], BB = [], BC = [], BD = [], ROT = [];
let rs = 7;
const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
for (let j = 0; j < NB; j++) {
  seeds[j] = rnd();
  const a = rnd() * Math.PI * 2, y = -0.85 + rnd() * 1.7;
  BA.push(new THREE.Vector3(Math.cos(a) * 0.2, y, Math.sin(a) * 0.2));
  const h = j / NPOD;
  BB.push(j < NPOD ? new THREE.Vector3(Math.cos(h * Math.PI * 4) * (1.15 + 0.2 * Math.sin(j)), -0.9 + h * 2.1, Math.sin(h * Math.PI * 4) * (1.15 + 0.2 * Math.cos(j)))
                   : new THREE.Vector3((rnd() - 0.5) * 5.4, 5 + rnd() * 3, (rnd() - 0.5) * 3.2));
  BC.push(new THREE.Vector3((rnd() - 0.5) * 5.3, -1.02 + rnd() * 0.04, (rnd() - 0.5) * 3.1));
  BD.push(j % 5);
  ROT.push([rnd() * 6.28, rnd() * 6.28, rnd() * 6.28]);
}
beans.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
scene.add(beans);

// ---------- drying rack (woven raffia) ----------
const matMat = new THREE.MeshStandardMaterial({ roughness: 0.92, transparent: true });
matMat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=uv;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
    vec2 g=vU*vec2(90.,54.); vec2 c=floor(g), f=fract(g);
    float over=mod(c.x+c.y,2.);
    float w=over>.5?smoothstep(.5,.38,abs(f.x-.5)):smoothstep(.5,.38,abs(f.y-.5));
    float n=vn(vec3(c*.37,1.));
    vec3 straw=mix(vec3(.42,.3,.15),vec3(.66,.5,.27),n);
    vec3 col=mix(vec3(.1,.06,.03),straw*(over>.5?1.:.86),w);
    float edge=smoothstep(.0,.03,min(min(vU.x,1.-vU.x),min(vU.y,1.-vU.y)));
    diffuseColor.rgb=mix(vec3(.18,.12,.07),col,edge);`);
};
const rack = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.6), matMat);
rack.rotation.x = -Math.PI / 2; rack.position.y = -1.08; rack.receiveShadow = true;
scene.add(rack);

// ---------- the ledger: five blocks and their links ----------
const BLOCKS = [
  { t: 'Récolte', d: 'Parcelle KPA-12, position GPS enregistrée, 3 nov.' },
  { t: 'Fermentation', d: '6 jours en caisse, coopérative de Kpalimé' },
  { t: 'Séchage', d: '7 jours sur claie, 64 kg pesés' },
  { t: 'Contrôle', d: 'Pas de déforestation après le 31 déc. 2020' },
  { t: 'Export', d: 'Port de Lomé, conteneur vers Anvers' }
];
const blockVert = `varying vec3 vN, vV, vP, vON;
void main(){ vP=position; vON=normal; vec4 wp=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`;
const blockFrag = `uniform float uTime,uHover,uA,uSeed; uniform vec3 uCol; varying vec3 vN,vV,vP,vON;
void main(){
 float fr=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
 vec3 a=abs(vP)*2.;
 float e1=min(a.x,a.y), e2=min(a.y,a.z), e3=min(a.x,a.z);
 float edge=smoothstep(.84,.97,max(e1,max(e2,e3)));
 vec3 on=abs(vON);
 vec2 f=on.z>.5?vP.xy:(on.x>.5?vP.zy:vP.xz);
 f+=.5;
 float rows=14., r=floor(f.y*rows);
 float len=fract(sin(r*12.9898+uSeed*7.)*43758.5)*.55+.2;
 float line=step(abs(fract(f.y*rows)-.5),.16)*step(f.x,len)*step(.12,f.x)*step(.1,f.y)*step(f.y,.9);
 float scan=smoothstep(.06,0.,abs(fract(vP.y*.5+.5-uTime*.18)-.5)-.0);
 vec3 col=uCol*(edge*1.7+fr*.9+line*(.35+.45*uHover)+scan*.25)+vec3(.01,.03,.04);
 col+=vec3(1.,.85,.6)*uHover*edge*.6;
 gl_FragColor=vec4(col*uA,1.);
}`;
const ledger = new THREE.Group(); scene.add(ledger);
const blockGeo = new RoundedBoxGeometry(0.95, 0.95, 0.95, 4, 0.1);
const blocks = BLOCKS.map((b, k) => {
  const m = new THREE.ShaderMaterial({ vertexShader: blockVert, fragmentShader: blockFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uHover: { value: 0 }, uA: { value: 0 }, uSeed: { value: k + 1 }, uCol: { value: new THREE.Color('#f08a24') } } });
  const mesh = new THREE.Mesh(blockGeo, m);
  const x = (k - 2) * (mobile ? 1.05 : 1.55);
  mesh.position.set(x, 0.35 + Math.sin(k * 1.3) * 0.35, Math.cos(k * 0.9) * 0.5);
  mesh.userData = { k, base: mesh.position.clone(), hover: 0 };
  ledger.add(mesh);
  return mesh;
});
const linkFrag = `uniform float uTime,uA; varying vec2 vUv;
void main(){ float d=smoothstep(.75,1.,fract(vUv.x*3.-uTime*.9)); gl_FragColor=vec4(vec3(.94,.54,.14)*(.25+d*1.6)*uA,1.); }`;
const links = [];
for (let k = 0; k < 4; k++) {
  const a = blocks[k].position, b = blocks[k + 1].position;
  const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.25, 0));
  const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
  const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: linkFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uA: { value: 0 } } });
  const l = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.025, 8), m);
  ledger.add(l); links.push(l);
}

// ---------- the globe, with NASA imagery ----------
const R = 2.1;
const globe = new THREE.Group(); scene.add(globe);
const earthMat = new THREE.MeshStandardMaterial({ map: T.day, bumpMap: T.relief, bumpScale: 3, roughnessMap: T.rough, roughness: 1, metalness: 0 });
const uSunW = { value: new THREE.Vector3(1, 0.3, 0.6).normalize() };
earthMat.onBeforeCompile = s => {
  s.uniforms.tNight = { value: T.night }; s.uniforms.uSunW = uSunW;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN=normalize(mat3(modelMatrix)*normal);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN; uniform sampler2D tNight; uniform vec3 uSunW;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    float dn=dot(normalize(vWN),uSunW);
    vec3 nl=texture2D(tNight,vMapUv).rgb;
    float lights=smoothstep(.25,.6,max(nl.r,nl.g)*1.4-nl.b*.6);
    totalEmissiveRadiance+=vec3(1.,.72,.38)*lights*1.6*smoothstep(.1,-.25,dn);
    float rimv=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.5);
    totalEmissiveRadiance+=vec3(.35,.6,1.)*rimv*.35;`);
};
const earth = new THREE.Mesh(new THREE.SphereGeometry(R, Q.sphere, Q.sphere / 2), earthMat);
globe.add(earth);
const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.13, 64, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
  vertexShader: 'varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform float uA; varying vec3 vN; void main(){ float d=-vN.z; float i=pow(clamp(d/.47,0.,1.),3.)*1.3; gl_FragColor=vec4(vec3(.35,.62,1.)*i*uA,1.); }'
}));
globe.add(atmo);
const ll = (lat, lon, r) => {
  const phi = (lon + 180) * Math.PI / 180, th = lat * Math.PI / 180;
  return new THREE.Vector3(-Math.cos(phi) * Math.cos(th) * r, Math.sin(th) * r, Math.sin(phi) * Math.cos(th) * r);
};
const LOME = [6.13, 1.22], ANVERS = [51.22, 4.4];
const pA = ll(...LOME, R), pB = ll(...ANVERS, R);
const arcPts = [];
for (let i = 0; i <= 80; i++) {
  const t = i / 80;
  const v = new THREE.Vector3().copy(pA).normalize().lerp(pB.clone().normalize(), t).normalize();
  // drift west over the ocean like a ship route, then lift the arc a little
  v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.sin(Math.PI * t) * 0.32);
  arcPts.push(v.multiplyScalar(R * (1.01 + Math.sin(Math.PI * t) * 0.12)));
}
const uArc = { value: 0 };
const arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 160, 0.014, 8), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uP: uArc },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform float uTime,uP; varying vec2 vUv; void main(){ if(vUv.x>uP) discard; float head=smoothstep(uP-.08,uP,vUv.x); float d=smoothstep(.7,1.,fract(vUv.x*9.-uTime*1.2)); gl_FragColor=vec4(vec3(1.,.62,.2)*(.55+d*.9+head*2.5),1.); }'
}));
globe.add(arc);
const pins = [pA, pB].map(p => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffb060' }));
  m.position.copy(p.clone().multiplyScalar(1.005)); globe.add(m);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 40), new THREE.MeshBasicMaterial({ color: '#ffb060', transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ring.position.copy(p.clone().multiplyScalar(1.006)); ring.lookAt(p.clone().multiplyScalar(2)); globe.add(ring);
  return { m, ring };
});
function face(lat, lon) {
  const v = ll(lat, lon, 1);
  return { y: -Math.atan2(v.x, v.z), x: lat * Math.PI / 180 };
}

// ---------- particles: dust in the forest light, stars in space ----------
function pointsMat(color, size) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uA: { value: 1 }, uC: { value: new THREE.Color(color) }, uS: { value: size * Q.dpr }, uDrift: { value: reduce ? 0 : 1 } },
    vertexShader: `attribute float aS; uniform float uTime,uS,uDrift; varying float vT;
      void main(){ vec3 p=position; p.x+=sin(uTime*.25*uDrift+aS*30.)*.35*uDrift; p.y+=sin(uTime*.18*uDrift+aS*17.)*.25*uDrift;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vT=aS; gl_PointSize=uS*(.4+aS)*(10./-mv.z); }`,
    fragmentShader: `uniform float uA; uniform vec3 uC; varying float vT; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); gl_FragColor=vec4(uC*a*uA*(.4+vT*.6),1.); }` });
}
function cloud(n, fn, mat) {
  const pos = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = fn(); pos.set([v.x, v.y, v.z], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const p = new THREE.Points(g, mat); p.frustumCulled = false; scene.add(p); return p;
}
const dust = cloud(Q.dust, () => new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.4) * 7, (Math.random() - 0.6) * 9), pointsMat('#ffd9a0', 2.2));
const stars = cloud(Q.stars, () => new THREE.Vector3().randomDirection().multiplyScalar(40 + Math.random() * 40), pointsMat('#dfe8ff', 3));

// ---------- post-processing ----------
const rt = new THREE.WebGLRenderTarget(innerWidth * Q.dpr, innerHeight * Q.dpr, { type: THREE.HalfFloatType, samples: Q.samples });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(Q.dpr);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.55, 0.92);
bloom.enabled = Q.bloom;
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uCA: { value: 0 }, uGrain: { value: reduce ? 0.02 : 0.045 } },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uCA,uGrain; varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){ vec2 d=vUv-.5; float r2=dot(d,d); vec2 o=d*uCA;
      vec3 c=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
      c*=1.-r2*.85; c+=(h(vUv*1024.+fract(uTime)*61.)-.5)*uGrain; gl_FragColor=vec4(c,1.); }`
});
composer.addPass(grade);

// environment lighting from the Poly Haven panorama
const pmrem = new THREE.PMREMGenerator(renderer);

// ---------- chapters: one key per section ----------
const K = [
  { bg: '#0d2118', fog: .07, env: .55, pos: [0, .5, 5.3], tgt: [0, .4, 0], shift: 1, sun: [4, 6, 5], sunI: 2.6, sunC: '#ffe2b8', hemi: .6, exp: 1.05 },
  { bg: '#1a120b', fog: .05, env: .6, pos: [1.6, 1.1, 5.2], tgt: [0, .3, 0], shift: -1, sun: [-3, 5, 4], sunI: 2.4, sunC: '#ffd4a0', hemi: .45, exp: 1.05 },
  { bg: '#2a1a0d', fog: .03, env: .7, pos: [0, 5.2, 6.2], tgt: [0, -1.05, 0], shift: .55, sun: [5, 7, 2], sunI: 2.8, sunC: '#fff0d0', hemi: .55, exp: 1.1 },
  { bg: '#08121c', fog: .03, env: .25, pos: [0, .9, 10], tgt: [0, .35, 0], shift: -.5, sun: [2, 4, 6], sunI: .6, sunC: '#cfe0ff', hemi: .2, exp: 1 },
  { bg: '#030914', fog: .0, env: .2, pos: [0, .1, 9.6], tgt: [0, 0, 0], shift: 1, sun: [-6, 2, 5], sunI: 2.8, sunC: '#fff4e4', hemi: .05, exp: 1.05 },
  { bg: '#030914', fog: .0, env: .2, pos: [0, .6, 12.5], tgt: [0, 0, 0], shift: 1.5, mY: 1.5, sun: [-6, 2, 5], sunI: 2.8, sunC: '#fff4e4', hemi: .05, exp: 1 }
].map(k => ({ ...k, bg: new THREE.Color(k.bg), sunC: new THREE.Color(k.sunC), pos: new THREE.Vector3(...k.pos), tgt: new THREE.Vector3(...k.tgt), sun: new THREE.Vector3(...k.sun) }));
const secs = [...document.querySelectorAll('#c1,#c2,#c3,#c4,#c5,#c6')];
let centers = [];
function measure() { centers = secs.map(s => s.offsetTop + s.offsetHeight / 2 - innerHeight / 2); }
function scrollF() {
  const y = window.scrollY;
  if (y <= centers[0]) return 0;
  for (let i = 0; i < centers.length - 1; i++) if (y < centers[i + 1]) return i + (y - centers[i]) / (centers[i + 1] - centers[i]);
  return centers.length - 1;
}
const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => x * x * x * (x * (x * 6 - 15) + 10);
const r = (f, a, b) => ease(clamp01((f - a) / (b - a)));

// ---------- smooth scroll, chapter nav, keyboard ----------
let lenis = null;
if (gsap && ST) {
  gsap.registerPlugin(ST);
  if (!reduce && !mobile && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
    lenis.on('scroll', ST.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const navs = [...document.querySelectorAll('.steps a')];
  secs.slice(0, 5).forEach((s, i) => ST.create({ trigger: s, start: 'top 55%', end: 'bottom 45%', onToggle: self => { if (self.isActive) navs.forEach((a, j) => a.classList.toggle('on', j === i)); } }));
}
function goTo(i) {
  const el = secs[Math.max(0, Math.min(secs.length - 1, i))];
  if (lenis) lenis.scrollTo(el, { duration: 1.4 }); else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}
document.querySelectorAll('.steps a,.brand').forEach(a => a.addEventListener('click', e => { e.preventDefault(); goTo(+(a.dataset.i || 0)); }));
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,textarea')) return;
  const cur = Math.round(fS);
  if (e.key === 'j' || e.key === 'J') goTo(cur + 1);
  else if (e.key === 'k' || e.key === 'K') goTo(cur - 1);
  else if (/^[1-6]$/.test(e.key)) goTo(+e.key - 1);
});

// ---------- pointer: parallax, drag to turn, hover the blocks ----------
const mouse = new THREE.Vector2(), par = new THREE.Vector2(), ray = new THREE.Raycaster();
let drag = null, spin = 0, spinV = 0, hovered = -1, pointerMoved = false, lastPX = 0, lastPY = 0;
const cursor = $('#cursor'), dotEl = cursor.querySelector('.dot'), ringEl = cursor.querySelector('.ring'), clabel = $('#clabel');
const ringP = { x: innerWidth / 2, y: innerHeight / 2 };
if (fine) document.documentElement.classList.add('cur');
addEventListener('pointermove', e => {
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  lastPX = e.clientX; lastPY = e.clientY; pointerMoved = true;
  if (fine) dotEl.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.touch && !drag.lock) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) drag.lock = 'x'; else if (Math.abs(dy) > 10) { drag = null; return; } }
    if (!drag.touch || drag.lock) { spinV = (e.clientX - drag.lx) * 0.008; spin += spinV; drag.lx = e.clientX; drag.moved = Math.abs(dx) > 6; }
  }
}, { passive: true });
addEventListener('pointerdown', e => {
  if (e.target.closest('a,button,summary')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  drag = { x: e.clientX, y: e.clientY, lx: e.clientX, touch: e.pointerType !== 'mouse', lock: null, moved: false };
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); pointerMoved = true;
});
addEventListener('pointerup', e => {
  if (drag && !drag.moved && e.pointerType !== 'mouse') { pointerMoved = true; tapAt = { x: e.clientX, y: e.clientY }; }
  drag = null;
});
let tapAt = null;
document.querySelectorAll('a,button').forEach(el => { el.addEventListener('pointerenter', () => cursor.classList.add('big')); el.addEventListener('pointerleave', () => cursor.classList.remove('big')); });
const tip = $('#tip');
function showTip(k, x, y) {
  const b = BLOCKS[k];
  tip.innerHTML = `<b></b><span></span><br><small>Bloc ${k + 1} sur 5, empreinte 0x${(0x7f3a1c + k * 0x1b2d4).toString(16)}…${(0xc21e + k * 77).toString(16)}, données d'exemple</small>`;
  tip.querySelector('b').textContent = b.t; tip.querySelector('span').textContent = b.d;
  tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.hidden = false;
}

// ---------- labels projected from 3D ----------
const labels = [...BLOCKS.map(b => b.t), 'Lomé', 'Anvers'].map(t => { const d = document.createElement('span'); d.className = 'lab'; d.textContent = t; document.body.appendChild(d); return d; });
const labStyle = document.createElement('style');
labStyle.textContent = '.lab{position:fixed;left:0;top:0;z-index:3;pointer-events:none;font:700 13px/1 Manrope,system-ui,sans-serif;color:#f3ead8;background:rgba(7,21,16,.55);padding:5px 9px;border-radius:999px;transform:translate(-50%,0);white-space:nowrap;opacity:0}';
document.head.appendChild(labStyle);
const tmpV = new THREE.Vector3();
function place(el, world, alpha, dy) {
  tmpV.copy(world).project(camera);
  if (tmpV.z > 1 || alpha < 0.02) { el.style.opacity = 0; return; }
  el.style.opacity = alpha;
  el.style.transform = `translate(${(tmpV.x * .5 + .5) * innerWidth}px,${(-tmpV.y * .5 + .5) * innerHeight + dy}px) translate(-50%,0)`;
}

// ---------- resize ----------
let dpr = Q.dpr;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  composer.setPixelRatio(dpr); composer.setSize(w, h);
  bloom.resolution.set(w, h);
  camera.aspect = w / h; camera.fov = (w / h < 0.8) ? 52 : (mobile ? 46 : 36); camera.updateProjectionMatrix();
  measure();
}
addEventListener('resize', resize);

// ---------- frame loop ----------
const clock = new THREE.Clock();
let fS = 0, fPrev = 0, vel = 0, frames = 0, acc = 0, slow = 0, tier = 0;
const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), o3 = new THREE.Object3D(), q = new THREE.Quaternion(), e3 = new THREE.Euler();
const bgC = new THREE.Color(), sunC = new THREE.Color(), right = new THREE.Vector3(), up = new THREE.Vector3();
const lerpK = (a, b, t, key) => a[key] + (b[key] - a[key]) * t;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  U.uTime.value = reduce ? 0 : t; grade.uniforms.uTime.value = t;

  // adaptive quality from measured frame rate
  frames++; acc += dt;
  if (acc > 1) { const fps = frames / acc; frames = 0; acc = 0;
    if (fps < (mobile ? 26 : 45)) { if (++slow >= 2 && tier < 2) { tier++; slow = 0; if (tier === 1) { dpr = Math.max(1, dpr * 0.75); resize(); } else { bloom.enabled = false; dpr = Math.max(0.8, dpr * 0.8); resize(); } } } else slow = 0; }

  const f = scrollF();
  fS += (f - fS) * (1 - Math.exp(-dt * (reduce ? 20 : 5)));
  vel += ((fS - fPrev) / Math.max(dt, 1e-3) - vel) * 0.1; fPrev = fS;
  grade.uniforms.uCA.value = reduce ? 0 : Math.min(Math.abs(vel) * 0.004, 0.006);

  const i = Math.min(Math.floor(fS), K.length - 2), fr = ease(clamp01((fS - i - 0.12) / 0.76));
  const A = K[i], B = K[i + 1];
  bgC.copy(A.bg).lerp(B.bg, fr); scene.background.copy(bgC); scene.fog.color.copy(bgC); scene.fog.density = lerpK(A, B, fr, 'fog');
  scene.environmentIntensity = lerpK(A, B, fr, 'env');
  sun.position.copy(A.sun).lerp(B.sun, fr); sun.intensity = lerpK(A, B, fr, 'sunI'); sun.color.copy(A.sunC).lerp(B.sunC, fr);
  hemi.intensity = lerpK(A, B, fr, 'hemi'); renderer.toneMappingExposure = lerpK(A, B, fr, 'exp');
  uSunW.value.copy(sun.position).normalize();

  // camera, with mouse parallax on PC
  camPos.copy(A.pos).lerp(B.pos, fr); camTgt.copy(A.tgt).lerp(B.tgt, fr);
  if (mobile) { camPos.z *= 1.25; camPos.y += 0.5; camTgt.y += (A.mY ?? -0.55) + ((B.mY ?? -0.55) - (A.mY ?? -0.55)) * fr; }
  par.lerp(fine && !reduce ? mouse : par.set(0, 0), 1 - Math.exp(-dt * 3));
  camera.position.copy(camPos);
  camera.lookAt(camTgt);
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, par.x * 0.35).addScaledVector(up, par.y * 0.22);
  camera.lookAt(camTgt);
  const shift = mobile ? 0 : lerpK(A, B, fr, 'shift');
  camera.filmOffset = -shift * (camera.aspect > 1.4 ? 9 : 6); camera.updateProjectionMatrix();

  // drag spin with inertia, settles back when released
  if (!drag) { spin += spinV; spinV *= Math.pow(0.92, dt * 60); spin *= Math.pow(0.985, dt * 60); }

  // pod and forest
  const open = r(fS, 0.55, 1.1), podOut = r(fS, 1.3, 1.8);
  pod.visible = podOut < 0.999; forest.visible = podOut < 0.999;
  podSpin.rotation.y = spin + (reduce ? 0 : Math.sin(t * 0.4) * 0.12) + fS * 0.6;
  halves[0].position.x = open * 0.55; halves[0].rotation.z = -open * 0.55;
  halves[1].position.x = -open * 0.55; halves[1].rotation.z = open * 0.55;
  pod.scale.setScalar(1 - podOut * 0.6); pod.position.y = 0.25 - podOut * 1.5;
  forest.children.forEach(c => { c.material.opacity = (c === trunk || c === leaves) ? 1 - podOut : 1 - r(fS, 0.8, 1.6); });
  uRipe.value = 1;

  // beans
  uDry.value = r(fS, 1.65, 2.5);
  const podM = pod.matrixWorld; pod.updateMatrixWorld();
  for (let j = 0; j < NB; j++) {
    const sd = seeds[j], isPod = j < NPOD;
    const g1 = isPod ? r(fS, 0.7 + sd * 0.2, 1.15 + sd * 0.2) : 0;
    const g2 = r(fS, 1.3 + sd * 0.4, 1.8 + sd * 0.4);
    const g3 = r(fS, 2.4 + sd * 0.3, 2.8 + sd * 0.3);
    let s = 1;
    if (isPod) {
      tmpV.copy(BA[j]).applyMatrix4(podM);
      o3.position.copy(tmpV).lerp(BB[j], g1);
      if (g1 > 0 && g1 < 1) o3.position.y += Math.sin(g1 * Math.PI) * 0.4;
      if (g1 > 0.999 && !reduce) o3.position.y += Math.sin(t * 1.2 + j) * 0.05;
      if (fS < 0.6) s = 0;
    } else { o3.position.copy(BB[j]); s = g2 > 0 ? 1 : 0; }
    if (g2 > 0) { const from = o3.position.clone(); o3.position.lerpVectors(from, BC[j], g2); if (!isPod) o3.position.y = BB[j].y + (BC[j].y - BB[j].y) * Math.min(1, g2 * g2); else o3.position.y += Math.sin(g2 * Math.PI) * 0.6; }
    const blk = blocks[BD[j]].position;
    if (g3 > 0) { o3.position.lerp(blk, g3); s *= 1 - g3; }
    const rest = g2 * (1 - g3);
    const tum = (1 - rest) * (reduce ? 0 : 1);
    e3.set(ROT[j][0] * tum + (1 - tum) * 0, ROT[j][1] + t * 0.3 * tum * (isPod && g2 === 0 ? 1 : 0), ROT[j][2] * tum);
    o3.rotation.copy(e3);
    o3.scale.setScalar(s * (0.68 + sd * 0.2));
    o3.updateMatrix(); beans.setMatrixAt(j, o3.matrix);
  }
  beans.instanceMatrix.needsUpdate = true;

  // drying rack
  const rackA = r(fS, 1.2, 1.6) * (1 - r(fS, 2.55, 2.95));
  rack.visible = rackA > 0.01; matMat.opacity = rackA; rack.position.y = -1.08 - (1 - rackA) * 1.2;

  // ledger
  let anyBlock = false;
  blocks.forEach((b, k) => {
    const a = r(fS, 2.35 + k * 0.08, 2.75 + k * 0.08) * (1 - r(fS, 3.5, 3.85));
    b.visible = a > 0.01; anyBlock ||= b.visible;
    b.userData.hover += ((hovered === k ? 1 : 0) - b.userData.hover) * 0.15;
    b.material.uniforms.uA.value = a; b.material.uniforms.uHover.value = b.userData.hover;
    b.position.copy(b.userData.base); b.position.y += (reduce ? 0 : Math.sin(t * 0.8 + k) * 0.06) + b.userData.hover * 0.18;
    b.rotation.y = spin * 0.5 + k * 0.2 + (reduce ? 0 : t * 0.1); b.rotation.x = 0.25;
    b.scale.setScalar(0.7 + 0.3 * a + b.userData.hover * 0.08);
    place(labels[k], tmpV.copy(b.position).add(new THREE.Vector3(0, -0.85, 0)), a * (fine ? 1 : 0.9), 0);
  });
  if (!anyBlock && hovered >= 0) { hovered = -1; tip.hidden = true; }
  links.forEach((l, k) => { l.material.uniforms.uA.value = Math.min(blocks[k].material.uniforms.uA.value, blocks[k + 1].material.uniforms.uA.value); l.visible = l.material.uniforms.uA.value > 0.01; });

  // globe
  const gA = r(fS, 3.4, 3.95);
  globe.visible = gA > 0.01;
  if (globe.visible) {
    const k = r(fS, 3.9, 4.6), a = face(...LOME), b = face(30, 2.5);
    globe.rotation.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + spin * 0.6 - (1 - gA) * 1.2, 0, 'XYZ');
    globe.scale.setScalar(0.55 + 0.45 * gA);
    atmo.material.uniforms.uA.value = gA;
    uArc.value = r(fS, 4.0, 4.7);
    pins.forEach((p, n) => { const s = 1 + (reduce ? 0 : Math.sin(t * 3 + n) * 0.25); p.ring.scale.setScalar(s); p.ring.material.opacity = gA * 0.8; });
    globe.updateMatrixWorld();
    place(labels[5], tmpV.copy(pA).multiplyScalar(1.02).applyMatrix4(globe.matrixWorld), gA * r(fS, 3.8, 4.0), 12);
    place(labels[6], tmpV.copy(pB).multiplyScalar(1.02).applyMatrix4(globe.matrixWorld), gA * r(fS, 4.45, 4.7), -36);
  } else { labels[5].style.opacity = 0; labels[6].style.opacity = 0; }
  dust.material.uniforms.uA.value = 1 - r(fS, 3.1, 3.5);
  dust.visible = dust.material.uniforms.uA.value > 0.01;
  stars.material.uniforms.uA.value = r(fS, 3.3, 3.9); stars.visible = stars.material.uniforms.uA.value > 0.01;

  // hover and tap: blocks show their record, the pod and globe offer a drag
  if (pointerMoved || tapAt) {
    pointerMoved = false;
    ray.setFromCamera(mouse, camera);
    let label = '';
    hovered = -1;
    if (anyBlock) { const hit = ray.intersectObjects(blocks.filter(b => b.visible), false)[0]; if (hit) { hovered = hit.object.userData.k; label = 'Lire'; } }
    if (!label && pod.visible && ray.intersectObjects(halves, true).length) label = 'Glisser';
    if (!label && globe.visible && ray.intersectObject(earth, false).length) label = 'Glisser';
    if (fine) { clabel.textContent = label; cursor.classList.toggle('big', !!label); document.body.style.cursor = ''; }
    const tx = tapAt ? tapAt.x : lastPX, ty = tapAt ? tapAt.y : lastPY;
    if (hovered >= 0) showTip(hovered, tx, ty); else tip.hidden = true;
    tapAt = null;
  }
  if (fine) { ringP.x += (lastPX - ringP.x) * 0.2; ringP.y += (lastPY - ringP.y) * 0.2; ringEl.style.transform = `translate(${ringP.x}px,${ringP.y}px)`; }

  composer.render(dt);
}

// ---------- start once the images are in ----------
manager.onLoad = () => {
  const envRT = pmrem.fromEquirectangular(T.env); scene.environment = envRT.texture; T.env.dispose();
  resize();
  try { renderer.compile(scene, camera); } catch (e) { console.warn(e); }
  renderer.setAnimationLoop(frame);
  requestAnimationFrame(() => {
    canvas.classList.add('on');
    $('#loader').classList.add('done');
    if (gsap && !reduce) gsap.from('#c1 .copy > *', { y: 26, opacity: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out', delay: 0.15 });
    if (ST) ST.refresh();
    measure();
  });
};
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('#nogl').hidden = false; });
measure();
