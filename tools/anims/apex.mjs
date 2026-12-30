// Uso: node tools/anims/apex.mjs armadura/attack_repulsor ...  (de dentro de cronoverso/). Acha o pico de extensão da mão para sincronizar OVERS em lib/arena/render/locoBrain.ts.
import fs from "fs"; import * as T from "three";
const j=JSON.parse(fs.readFileSync("public/models/arena/anims/clips.json","utf8"));
const names=j.src.bones, par=j.src.parent, N=names.length;
const idx=n=>names.findIndex(x=>x.replace(/^mixamorig:?/,"")===n);
const map=j.ossos.map(idx);
const dec=s=>{const b=Buffer.from(s,"base64");const i=new Int16Array(b.buffer,b.byteOffset,b.length/2);return Float32Array.from(i,x=>x/32767)};
const rest=j.src.restQ, rp=j.src.restP;
const want=process.argv.slice(2);
for(const name of want){const c=j.clips[name]; if(!c){console.log(name,"?");continue;}
 const q=dec(c.q), nb=j.ossos.length; const best={d:0,t:0,rh:0,rht:0}; let prev=null, vmax=0, vt=0;
 const RH=idx("RightHand"), LH=idx("LeftHand"), SP=idx("Spine2");
 for(let f=0;f<c.n;f++){
  const wq=[],wp=[];
  for(let i=0;i<N;i++){
   const lq=new T.Quaternion(...rest[i]); const k=map.indexOf(i); if(k>=0){const o=(f*nb+k)*4; lq.set(q[o],q[o+1],q[o+2],q[o+3]).normalize();}
   const lp=new T.Vector3(...rp[i]); if(par[i]<0){wq[i]=lq;wp[i]=lp;} else {wq[i]=wq[par[i]].clone().multiply(lq); wp[i]=wp[par[i]].clone().add(lp.applyQuaternion(wq[par[i]]));}
  }
  const dr=wp[RH].distanceTo(wp[SP]), dl=wp[LH].distanceTo(wp[SP]); const d=Math.max(dr,dl);
  if(d>best.d){best.d=d;best.t=f/c.fps;}
  const cur=[wp[RH].clone(),wp[LH].clone()];
  if(prev){const v=Math.max(cur[0].distanceTo(prev[0]),cur[1].distanceTo(prev[1]))*c.fps; if(v>vmax){vmax=v;vt=f/c.fps;}}
  prev=cur;
 }
 console.log(name.padEnd(20),"dur",(c.n/c.fps).toFixed(2),"apex",best.t.toFixed(2),"ext",best.d.toFixed(2),"vmaxAt",vt.toFixed(2));
}
