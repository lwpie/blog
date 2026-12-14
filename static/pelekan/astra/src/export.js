/* glTF 2.0 binary writer for this sculpture. Surfaces are separated by optical
   material, and all linkage transforms are sampled in their own local frames.
   The 6-turn period closes the 42:18 drive and the full 84-link chain. */
function pelicanGLB(model,light=0,rate=1) {
  const colorways=[
    [[1,.541,.139],[.907,.235,.043],[1,.711,.366],[1,.463,.092]],
    [[.41,.714,.977],[.195,.461,.733],[.638,.837,1],[.416,.822,1]],
    [[1,.375,.305],[.924,.159,.107],[1,.629,.528],[1,.284,.287]]
  ];
  const [gold,bronze,pale,fire]=colorways[light];
  const mats=[
    ['Platinum',[.82,.846,.93],.88,.208],
    ['Electrum',gold,.84,.197],
    ['Gular copper',bronze,.684,.298],
    ['Black rhodium',[.031,.036,.047],.71,.24],
    ['Crystal tubing',[.811,.901,1],.319,.089,.47],
    ['Brilliant cut',[.917,.96,1],.48,.072,.36],
    ['Obsidian',[.008,.006,.009],.315,.086],
    ['Champagne',pale,.895,.186],
    ['Gunmetal',[.209,.232,.292],.841,.31],
    ['Inlaid lume',pale,.384,.26,0,pale.map(x=>x*.674)],
    ['Point light',[1,1,1],.0,.2,0,[1,1,1]],
    ['Iris',fire,.438,.128,0,fire.map(x=>x*.274)],
    ['Mandible',gold.map((x,i)=>.692*x+.308*bronze[i]),.807,.22]
  ];
  const materials=mats.map(([name,rgb,metallicFactor,roughnessFactor,glass,emissiveFactor])=>{
    const m={name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor,roughnessFactor}};
    if(glass)m.extensions={KHR_materials_transmission:{transmissionFactor:glass},KHR_materials_ior:{ior:2.417}};
    if(emissiveFactor)m.emissiveFactor=emissiveFactor;
    return m;
  });
  const json={
    asset:{version:'2.0',generator:'Atelier Orbite / Kinetic Sculpture 01'},
    extensionsUsed:['KHR_materials_ior','KHR_materials_transmission'],
    scene:0,scenes:[{name:'The Gilded Pelican',nodes:[0]}],
    nodes:[{name:'Pelican • study 01',children:[],scale:[.48,.48,.48]}],
    meshes:[],materials,bufferViews:[],accessors:[],buffers:[],animations:[]
  };
  let byteLength=0;
  const payload=[];
  function accessor(array,dim,target,bounds=false){
    const view={buffer:0,byteOffset:byteLength,byteLength:array.byteLength};
    if(target)view.target=target;
    const result={bufferView:json.bufferViews.length,componentType:array instanceof Uint16Array?5123:array instanceof Uint32Array?5125:5126,count:array.length/dim,type:['','SCALAR','VEC2','VEC3','VEC4'][dim]};
    if(bounds){
      const low=new Array(dim).fill(Infinity),high=low.map(()=>-Infinity);
      for(let i=0;i<array.length;i++){
        const j=i%dim;
        low[j]=Math.min(low[j],array[i]);high[j]=Math.max(high[j],array[i]);
      }
      result.min=low;result.max=high;
    }
    json.bufferViews.push(view);json.accessors.push(result);
    payload.push([byteLength,array]);
    byteLength+=Math.ceil(array.byteLength/4)*4;
    return json.accessors.length-1;
  }
  const saved=model.groups.map(g=>[g.position.clone(),g.quaternion.clone()]);
  const phase0=.73, steps=540,seconds=9/rate;
  model.pose(phase0);
  const ids=new Map(model.groups.map((g,i)=>[g,i+1]));
  const links=new Map();
  for(const g of model.groups){
    const parentId=ids.get(g.parent)||0;
    const node={name:g.name,translation:g.position.toArray(),rotation:g.quaternion.toArray()};
    json.nodes.push(node);
    const parent=json.nodes[parentId];(parent.children??=[]).push(ids.get(g));
    const mesh=g.children.find(x=>x.isMesh);
    if(!mesh)continue;
    const link=g.name.startsWith('Link '),parity=Number(g.name.slice(5))%2;
    if(link&&links.has(parity)){node.mesh=links.get(parity);continue;}
    const geo=mesh.geometry,{position,normal,spec}=geo.attributes;
    const result={name:g.name,primitives:[]};
    node.mesh=json.meshes.length;json.meshes.push(result);
    if(link)links.set(parity,node.mesh);
    const list=Array.from(mats,()=>[]),indices=geo.index.array;
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      if(a===b||b===c||c===a)continue;
      list[spec.getX(a)].push(a,b,c);
    }
    list.forEach((indexList,material)=>{
      if(!indexList.length)return;
      const unique=new Map(),P=[],N=[],I=[];
      for(const i of indexList){
        if(!unique.has(i)){
          unique.set(i,unique.size);
          P.push(position.getX(i),position.getY(i),position.getZ(i));
          const x=normal.getX(i),y=normal.getY(i),z=normal.getZ(i),len=Math.hypot(x,y,z);
          if(len<.00001)N.push(0,1,0);else N.push(x/len,y/len,z/len);
        }
        I.push(unique.get(i));
      }
      const index=unique.size<65536?new Uint16Array(I):new Uint32Array(I);
      result.primitives.push({material,attributes:{POSITION:accessor(new Float32Array(P),3,34962,true),NORMAL:accessor(new Float32Array(N),3,34962)},indices:accessor(index,1,34963)});
    });
  }
  const clip={name:'Pedalling / '+(40*rate)+' rpm',samplers:[],channels:[]};
  json.animations.push(clip);
  const times=new Float32Array(steps+1);
  const channels=model.groups.map(()=>({translation:new Float32Array((steps+1)*3),rotation:new Float32Array((steps+1)*4)}));
  for(let i=0;i<=steps;i++){
    times[i]=seconds*i/steps;
    model.pose(phase0+Math.PI*12*i/steps);
    model.groups.forEach((g,j)=>{
      const track=channels[j],idx=i*4;
      g.position.toArray(track.translation,i*3);g.quaternion.toArray(track.rotation,idx);
      if(!i)return;
      const q=track.rotation;
      if(q[idx-4]*q[idx]+q[idx-3]*q[idx+1]+q[idx-2]*q[idx+2]+q[idx-1]*q[idx+3]<0)
        for(let k=0;k<4;k++)q[idx+k]*=-1;
    });
  }
  const input=accessor(times,1,null,true);
  channels.forEach((ch,i)=>{
    for(const path of ['rotation','translation']){
      const arr=ch[path],dim=path==='rotation'?4:3;
      if(!arr.some((v,k)=>Math.abs(v-arr[k%dim])>.0000001))continue;
      const output=accessor(arr,dim);
      clip.channels.push({sampler:clip.samplers.length,target:{path,node:i+1}});
      clip.samplers.push({input,output,interpolation:'LINEAR'});
    }
  });
  model.groups.forEach((g,i)=>{g.position.copy(saved[i][0]);g.quaternion.copy(saved[i][1]);});
  model.sculpture.updateMatrixWorld(true);
  json.buffers.push({byteLength});
  const text=new TextEncoder().encode(JSON.stringify(json)),len=Math.ceil(text.length/4)*4;
  const total=28+len+byteLength, bytes=new Uint8Array(total);
  const header=new DataView(bytes.buffer);
  [0x46546c67,2,total,len,0x4e4f534a].forEach((v,i)=>header.setUint32(i*4,v,true));
  bytes.set(text,20);bytes.fill(0x20,20+text.length,20+len);
  header.setUint32(20+len,byteLength,true);header.setUint32(24+len,0x004e4942,true);
  for(const [offset,a] of payload)bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),28+len+offset);
  return new Blob([bytes],{type:'model/gltf-binary'});
}
