// SKY FIGHT: optional 3D Dai renderer. The original 2D battle remains a fallback.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const arena = document.getElementById('arena');
const wrap = arena?.parentElement;
const button = document.createElement('button');
button.type = 'button';
button.className = 'dai-3d-toggle';
button.textContent = '🎮 ダイ3D: 読込中';
button.disabled = true;
button.title = 'ダイの3Dモデル表示を切り替えます';
wrap?.appendChild(button);

const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(arena.width,arena.height,false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.className = 'dai-3d-layer';
renderer.domElement.setAttribute('aria-hidden','true');
wrap?.appendChild(renderer.domElement);
// The wrapper can be shorter than the game canvas in fullscreen/flex layouts.
// Match the actual canvas, not the clipped wrapper.
function syncCanvasLayer(){
  const layer=renderer.domElement;
  const width=arena.offsetWidth, height=arena.offsetHeight;
  if(!width || !height)return;
  layer.style.left=arena.offsetLeft+'px';
  layer.style.top=arena.offsetTop+'px';
  layer.style.right='auto'; layer.style.bottom='auto';
  layer.style.width=width+'px'; layer.style.height=height+'px';
}
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-5,5,2.6,-2.6,.1,100);
camera.position.set(0,0,15); camera.lookAt(0,0,0);
scene.add(new THREE.HemisphereLight(0xffffff,0x8b9ac7,2.6));
const key = new THREE.DirectionalLight(0xffffff,2.4); key.position.set(-3,7,9); scene.add(key);
const fill = new THREE.DirectionalLight(0x9dbaff,1.2); fill.position.set(4,3,-4); scene.add(fill);
let model, mixer, active, currentClip = '', enabled = true, lastFighter, lastMatch, lastRound;
const shoeMeshes = [];
const shoeVertex = new THREE.Vector3();
function shoeBottom(){
  model.updateMatrixWorld(true);
  let bottom = Infinity;
  for(const mesh of shoeMeshes){
    mesh.skeleton?.update();
    const count = mesh.geometry.attributes.position.count;
    for(let i=0;i<count;i++){
      mesh.getVertexPosition(i,shoeVertex);
      shoeVertex.applyMatrix4(mesh.matrixWorld);
      bottom=Math.min(bottom,shoeVertex.y);
    }
  }
  return bottom;
}
const hipPosition = new THREE.Vector3();
let hips, hipOrigin;
const attackNames = ['DAI_Punch','DAI_Kick'];
const clips = {};
const names = {idle:'DAI_Idle',run:'DAI_RUN',jump:'DAI_Jump',punch:'DAI_Punch',kick:'DAI_Kick',hit:'DAI_Damage'};
function setClip(name, force = false){
  const next = clips[name] || clips.DAI_Idle;
  if(!next || (!force && currentClip === name))return;
  const fade = attackNames.includes(name) || attackNames.includes(currentClip) ? .025 : .075;
  if(active && active !== mixer.clipAction(next))active.fadeOut(fade);
  const action = mixer.clipAction(next);
  action.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(fade).play();
  if(['DAI_Punch','DAI_Kick','DAI_Damage','DAI_Jump'].includes(name)){
    action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;
  }else{action.setLoop(THREE.LoopRepeat,Infinity);action.clampWhenFinished=false;}
  active=action;currentClip=name;
}
button.addEventListener('click',()=>{
 enabled=!enabled;
 button.textContent = enabled ? '🎮 ダイ3D: ON' : '🎮 ダイ3D: OFF';
 renderer.domElement.style.display = enabled ? '' : 'none';
});
new GLTFLoader().load('./assets/DAI_animated.glb', gltf=>{
  model = gltf.scene;
  model.traverse(o=>{if(o.isMesh && /Shoes/i.test(o.material?.name || ""))shoeMeshes.push(o);});
  if(!shoeMeshes.length) throw Error("Shoe mesh not found");
  // Normalize model height and center on its own ground plane.
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  if(!Number.isFinite(size.y) || size.y <= 0)throw Error('Invalid model bounds');
  const center = box.getCenter(new THREE.Vector3());
  const scale = 1.8 / size.y;
  const pivot = new THREE.Group();
  model.position.set(-center.x, -box.min.y, -center.z);
  pivot.scale.setScalar(scale);
  pivot.add(model);
  scene.add(pivot);
  pivot.updateMatrixWorld(true);
  hips = model.getObjectByName("mixamorigHips") || model.getObjectByName("mixamorig:Hips");
  if(hips) hipOrigin = pivot.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
  model.userData.pivot = pivot;
  mixer = new THREE.AnimationMixer(model);
  for(const clip of gltf.animations)clips[clip.name]=clip;
  if(!clips.DAI_Idle)throw Error('DAI_Idle not found');
  setClip('DAI_Idle');
  button.disabled=false;
  button.textContent='🎮 ダイ3D: ON';
  window.SkyDai3D = {
    isReady:()=>enabled && !!model,
    draw(match,dt,shakeX=0,shakeY=0){
      syncCanvasLayer();
      if(!enabled || !model || !match)return;
      const f = match.p?.f.id === 'dai' ? match.p : match.c?.f.id === 'dai' ? match.c : null;
      if(!f){renderer.clear();return;}
      const state = names[f.animState] || 'DAI_Idle';
      const fresh = lastMatch !== match || lastFighter !== f || lastRound !== match.round;
      if(fresh){mixer.stopAllAction();active=null;currentClip='';}
      lastMatch=match;lastFighter=f;lastRound=match.round;
      setClip(state, fresh);
      const pace = 1 + (f.f.stats[4] - 3) * .065;
      if(attackNames.includes(state)){
        const duration = (state === 'DAI_Kick' ? .30 : .22) / pace;
        active.setEffectiveTimeScale(active.getClip().duration / duration);
      }else if(state === 'DAI_Jump'){
        active.setEffectiveTimeScale(active.getClip().duration / (2*760/1550));
      }else if(state === 'DAI_Damage'){
        active.setEffectiveTimeScale(active.getClip().duration / .30);
      }else if(state === 'DAI_RUN'){
        active.setEffectiveTimeScale(THREE.MathUtils.clamp(Math.abs(f.vx)/270,.65,1.5));
      }else active.setEffectiveTimeScale(1);
      mixer.update(Math.min(dt||0,.05));
      const pivot=model.userData.pivot;
      // Combat facing remains untouched; only locomotion faces travel direction.
      const moving = Math.abs(f.vx)>20 && (f.animState==='run'||f.animState==='jump');
      const direction = moving ? Math.sign(f.vx) : (f.facing || 1);
      pivot.position.set(0,0,0);
      pivot.rotation.y = direction * Math.PI/2;
      pivot.updateMatrixWorld(true);
      // Remove baked horizontal root travel; game physics owns position.
      if(hips && hipOrigin && (state==='DAI_RUN'||state==='DAI_Jump')){
        hips.getWorldPosition(hipPosition);
        const base = pivot.localToWorld(hipOrigin.clone());
        pivot.position.x -= hipPosition.x-base.x;
        pivot.position.z -= hipPosition.z-base.z;
        pivot.updateMatrixWorld(true);
      }
      // Precise skinned bounds follow the actual animated shoe/mesh vertices.
      // Canvas y=0 is camera top (+2.6); f.y already includes jump physics.
      const bottom = shoeBottom();
      // The visible floor stripe begins six pixels below the physics baseline.
      const floorY = camera.top - (f.y+6+shakeY)/arena.height*(camera.top-camera.bottom);
      pivot.position.x += camera.left + (f.x+shakeX)/arena.width*(camera.right-camera.left);
      pivot.position.y += floorY-bottom;
      pivot.updateMatrixWorld(true);
      renderer.render(scene,camera);
    },
    hasDai(match){return !!match && (match.p?.f.id==='dai'||match.c?.f.id==='dai');}
  };
  console.info('SKY FIGHT Dai 3D loaded',Object.keys(clips));
}, undefined, err=>{
  button.textContent='ダイ3D: 読込失敗（2Dで継続）';
  button.title=String(err);
  renderer.domElement.style.display='none';
  console.error('Dai 3D failed; using 2D fallback',err);
});
