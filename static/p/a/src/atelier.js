/* ORRERY · Étude 01
   Procedural kinetic sculpture. Local axes +X forward, +Y up, +Z drive side.
   Each rigid cluster is drawn once. All lengths are in model units. */
function makePelican(canvas,THREE,options) {
'use strict';
const glOptions={alpha:true,depth:true,stencil:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false};
const context=canvas.getContext('webgl2',glOptions)||canvas.getContext('webgl',glOptions);
if(!context)throw new Error('WebGL unavailable');
const T=THREE, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), X=V(1),Y=V(0,1),Z=V(0,0,1);
const {sin,cos,PI,sqrt,abs,min,max,atan2,acos,asin,pow,exp}=Math, TAU=2*PI;
const clamp=(x,a=0,b=1)=>max(a,min(b,x)), mix=(a,b,t)=>a+(b-a)*t, ease=t=>t*t*(3-2*t);
const lerp=(a,b,t)=>a.clone().lerp(b,t), add=(a,b,s=1)=>a.clone().addScaledVector(b,s);
function series(n,fn) {for(let i=0;i<n;i++)fn(i,i*TAU/n);}
const sides=fn=>[-1,1].forEach(fn);
const AG=0,AU=1,BR=2,OX=3,GL=4,JE=5,ON=6,PE=7,PL=8,EL=9,WH=10,FI=11;
const scene=new T.Scene(), sculpture=new T.Group();scene.add(sculpture);
const groups=[], glitter=[], glint=(p,v,s=1)=>glitter.push([p,v,s]);
function group(p,name,position=V()){
  const g=new T.Group(); g.position.copy(position); g.name=name; p.add(g);
  g.buf={xyz:[],n:[],spec:[],i:[]};groups.push(g);return g;
}
function vertex(buf,p,n,m,a,t){
  buf.xyz.push(p.x,p.y,p.z);buf.n.push(n.x,n.y,n.z);buf.spec.push(m,a,t);
}
function facet(g,a,b,c,m,ao=1,t=0){
  const buf=g.buf,n=add(b,a,-1).cross(add(c,a,-1)).normalize(),i=buf.xyz.length/3;
  vertex(buf,a,n,m,ao,t);vertex(buf,b,n,m,ao,t);vertex(buf,c,n,m,ao,t);buf.i.push(i,i+1,i+2);
}
function quad(g,a,b,c,d,m,ao=1,t=0) {facet(g,a,b,c,m,ao,t);facet(g,a,c,d,m,ao,t);}
// Tensor surface with a continuous normal across the periodic seam.
function surface(g,m,U,W,fn,ao=1,loop=true,tint=0){
  const buf=g.buf, base=buf.xyz.length/3, pts=[];
  for(let i=0;i<=U;i++){
    const row=[];for(let j=0;j<=W;j++)row.push(fn(i/U,j/W));pts.push(row);
  }
  for(let i=0;i<=U;i++)for(let j=0;j<=W;j++){
    const row=pts[i],u=add(pts[min(U,i+1)][j],pts[max(0,i-1)][j],-1);
    const v=add(row[j===W?(loop?1:W):j+1],row[j===0?(loop?W-1:0):j-1],-1);
    const n=u.cross(v).normalize();
    vertex(buf,row[j],n,m,typeof ao==='function'?ao(i/U,j/W):ao,tint);
    if(i<U&&j<W){
      const a=base+i*(W+1)+j,b=a+W+1;buf.i.push(a,b,a+1,b,b+1,a+1);
    }
  }
}
function ball(g,c,x,y=x,z=x,m=AG,seg=16,ao=1){
  surface(g,m,max(5,seg>>1),seg,(u,v)=>{
    const a=(.001+.998*u)*PI,b=v*TAU;
    return V(c.x+x*sin(a)*cos(b),c.y+y*cos(a),c.z+z*sin(a)*sin(b));
  },ao);
}
function basis(axis){
  const x=(abs(axis.z)<.92?Z:Y).clone().cross(axis).normalize();return [x,axis.clone().cross(x).normalize()];
}
function tube(g,a,b,r,m=AG,N=12,r2=r,ao=1){
  const n=add(b,a,-1).normalize(),[x,y]=basis(n),buf=g.buf,base=buf.xyz.length/3;
  const slope=(r-r2)/max(1e-8,a.distanceTo(b));
  series(N,(i,t)=>{
    const d=add(x.clone().multiplyScalar(cos(t)),y,sin(t)),normal=add(d,n,slope).normalize();
    vertex(buf,add(a,d,r),normal,m,ao,0);vertex(buf,add(b,d,r2),normal,m,ao,0);
    let k=base+i*2,h=base+((i+1)%N)*2;buf.i.push(k,h,k+1,k+1,h,h+1);
  });
}
function plug(g,c,axis,h,r,m=AG,N=16,r2=r,ao=1){
  const a=add(c,axis,-h/2),b=add(c,axis,h/2);
  tube(g,a,b,r,m,N,r2,ao);tube(g,add(a,axis,-.001),a,.00001,m,N,r,ao);tube(g,b,add(b,axis,.001),r2,m,N,.00001,ao);
}
function hoop(g,c,n,R,r,m=AG,U=48,W=8,arc=TAU,offset=0,ao=1){
  const [x,y]=basis(n);
  surface(g,m,U,W,(u,v)=>{
    const a=u*arc+offset,b=v*TAU,k=R+r*cos(b);
    return add(add(add(c,x,k*cos(a)),y,k*sin(a)),n,r*sin(b));
  },ao);
}
function path(g,controls,r,m=AG,U=22,W=9,ao=1){
  const c=new T.CatmullRomCurve3(controls),f=c.computeFrenetFrames(U,false);
  surface(g,m,U,W,(u,v)=>{
    const i=Math.round(u*U),d=typeof r==='number'?r:r(u);
    return add(add(c.getPointAt(u),f.normals[i],d*cos(TAU*v)),f.binormals[i],d*sin(TAU*v));
  },ao);
}
function box(g,p,w,h,d,m=OX,a=0,ao=1){
  const f=(i,j,k)=>V(p.x+w*i*cos(a)/2-h*j*sin(a)/2,p.y+h*j*cos(a)/2+w*i*sin(a)/2,p.z+d*k/2);
  sides(s=>{
    quad(g,f(s,s,s),f(s,-s,s),f(s,-s,-s),f(s,s,-s),m,ao);
    quad(g,f(s,s,s),f(s,s,-s),f(-s,s,-s),f(-s,s,s),m,ao);
    quad(g,f(s,s,s),f(-s,s,s),f(-s,-s,s),f(s,-s,s),m,ao);
  });
}
function cut(g,a,b,r,r2=r,N=8,m=GL,n=4,ao=1){
  const axis=add(b,a,-1).normalize(),[x,y]=basis(axis);
  const ring=(i,j)=>{
    const u=i/n,theta=(j+(i%2)*.46)*TAU/N,rad=mix(r,r2,u)*(i===0||i===n?.89:1);
    return add(add(lerp(a,b,u),x,rad*cos(theta)),y,rad*sin(theta));
  };
  for(let i=0;i<n;i++)series(N,j=>{
    const p=ring(i,j),q=ring(i,j+1),t=ring(i+1,j),w=ring(i+1,j+1);
    const tint=sin(j*41+i*127);
    if(i%2) {facet(g,p,q,w,m,ao,tint);facet(g,p,w,t,m,ao,-tint);}
    else {facet(g,p,q,t,m,ao,tint);facet(g,t,q,w,m,ao,-tint);}
  });
}
function gem(g,c,axis,r,m=JE,N=10){
  const [x,y]=basis(axis),ring=(h,d,turn)=>add(add(add(c,axis,h*r),x,d*r*cos(turn*TAU/N)),y,d*r*sin(turn*TAU/N));
  series(N,i=>{
    const a=ring(0,1,i),b=ring(0,1,i+1),d=ring(.32,.68,i+.5),e=ring(.32,.68,i+1.5),f=ring(.43,.44,i+1),h=ring(.43,.44,i);
    facet(g,a,b,d,m,1,cos(i*5));facet(g,b,e,d,m,1,sin(i*5));facet(g,d,e,f,m);facet(g,d,f,h,m,1,-sin(i*5));
    facet(g,h,f,add(c,axis,r*.43),m,1,.3);facet(g,b,a,add(c,axis,-r*.67),m);
  });
}
function pin(g,p,s,r=.06,m=AU,detail=1){
  const o=Z.clone().multiplyScalar(s);
  plug(g,p,o,r*.4,r*1.12,OX,18,r*1.03);
  hoop(g,add(p,o,.195*r),o,.86*r,.151*r,m,24,7);
  plug(g,add(p,o,r*.21),o,r*.06,r*.68,PL,12);
  if(detail)gem(g,add(p,o,r*.26),o,r*.56,detail===2?FI:JE,8);
  else plug(g,add(p,o,r*.26),o,r*.11,r*.47,AU,6);
}
// Interpolate a list of stations with a shape-preserving cubic spline.
function loft(points){
  return value=>{
    let i=0;
    while(i<points.length-2&&value>points[i+1][0])i++;
    const p=points[max(0,i-1)],a=points[i],b=points[i+1],q=points[min(points.length-1,i+2)];
    const h=b[0]-a[0],t=clamp((value-a[0])/h),k=t*(1-t);
    return a.slice(1).map((v,j)=>{
      const l=j+1,w=b[l];
      const s=(p[l]-v)*(w-v)>=0&&i>0?0:(w-p[l])/(b[0]-p[0]);
      const e=(v-w)*(q[l]-w)>=0&&i<points.length-2?0:(q[l]-v)/(q[0]-a[0]);
      return mix(v,w,ease(t))+h*k*((1-t)*s-t*e);
    });
  };
}
// The two wheels and the drive train share one phase. Pitch is solved from
// the length of the two external tangents plus the engaged sprocket arcs.
const wheelRadius=.73,front=V(1.12,wheelRadius,0),back=V(-1.12,wheelRadius,0),bb=V(-.14,.697);
const run=bb.distanceTo(back),teeth=42,cog=18,ratio=teeth/cog,linkCount=84;
const crankLength=.315,driveZ=.163;
let pitch=.038;
for(let i=0;i<16;i++){
  const gap=pitch*(teeth-cog)/TAU,alpha=asin(gap/run);
  pitch=(2*sqrt(run*run-gap*gap)+2*alpha*gap)/(linkCount-(teeth+cog)/2);
}
const R=pitch*teeth/TAU,small=pitch*cog/TAU,alpha=asin((R-small)/run),straight=run*cos(alpha);
const axisAngle=atan2(bb.y-back.y,bb.x-back.x);
const frame=group(sculpture,'Brilliant cut • chassis');
const wheels=[back,front].map((loc,idx)=>{
  const g=group(sculpture,idx?'Front wheel':'Drive wheel',loc);
  // The outer tyre is a dark sapphire sandwich. Two layers of radial and
  // staggered trapezoid facets catch the broad studio lights independently.
  const ring=(r,z,N,W,m,phase=0)=>{
    const at=(i,j)=>V(r[i]*cos((j+phase)*TAU/N),r[i]*sin((j+phase)*TAU/N),z[i]);
    for(let i=0;i<r.length-1;i++)series(N,j=>{
      const a=at(i,j),b=at(i,j+1),c=at(i+1,j+1),d=at(i+1,j);
      quad(g,a,b,c,d,m,W,sin(j*83+i*12));
    });
  };
  hoop(g,V(),Z,.695,.0345,PL,112,10);
  ring([.712,.73,.73,.712],[-.037,-.019,.019,.037],104,.85,GL);
  ring([.62,.62,.64,.68,.70,.70,.68,.64,.62],[-.02,.02,.031,.039,.037,-.037,-.039,-.031,-.02],72,.97,GL);
  hoop(g,V(),Z,.615,.007,AG,108,6);
  hoop(g,V(),Z,.604,.003,AU,108,5);
  sides(s=>{
    hoop(g,V(0,0,.038*s),Z,.71,.0057,AG,108,5);
    hoop(g,V(0,0,.039*s),Z,.686,.0066,AU,108,6);
    hoop(g,V(0,0,.039*s),Z,.677,.004,PL,108,5);
    series(18,(i,t)=>{
      const pos=V(.694*cos(t),.694*sin(t),.039*s);
      gem(g,pos,V(0,0,s),.0105,JE,6);
    });
    hoop(g,V(0,0,.029*s),Z,.642,.004,AG,108,5);
    series(18,(i,t)=>{
      const point=(r,z,a)=>V(r*cos(a),r*sin(a),z*s);
      const arc=(n,r,w,z,d,m)=>quad(g,point(r,z,n),point(r+w,z,n),point(r+w,z,n+d),point(r,z,n+d),m);
      for(let k=0;k<4;k++)arc(t+.016+k*.077,.65,.017,.038,.077, i%6===0?AU:JE);
      if(i%3===0) {
        for(let k=0;k<3;k++)arc(t-.016*k,.69,.017,.041,.009,EL);
        glint(g,point(.675,.044,t),.77);
      }
    });
    // Paired tangential lacing, offset between left and right hub flanges.
    series(9,(i,t)=>{
      const a=t+(s>0?.179:0), d=i%2?.36:-.36;
      const p=V(.057*cos(a+d),.057*sin(a+d),.063*s),q=V(.618*cos(a),.618*sin(a),.011*s);
      tube(g,p,q,.0051,AG,6,.0036);
      tube(g,lerp(q,p,.01),lerp(q,p,.071),.0088,AU,7,.0068);
      tube(g,lerp(q,p,.075),lerp(q,p,.14),.0047,PL,6);
      ball(g,p,.008,.008,.009,AU,7);
    });
    plug(g,V(0,0,s*.054),Z,.036,.073,AG,20);
    hoop(g,V(0,0,s*.07),Z,.061,.006,AU,28,6);
  });
  cut(g,V(0,0,-.043),V(0,0,.043),.048,.048,12,JE);
  return g;
});
const [rear,fore]=wheels;
const wheelJoint=(p,s,depth)=>{
  const c=add(p,Z,s*depth); pin(frame,c,s,.057);
  tube(frame,p,c,.029,OX);
};
function stay(a,b,r,m=GL,r2=r,segments=5){
  const d=add(b,a,-1).normalize();
  cut(frame,a,b,r,r2,9,m,segments);
  for(const [c,o,x] of [[a,1,r],[b,-1,r2]]){
    plug(frame,add(c,d,o*x*.55),d,1.8*x,x*1.1,AG,14);
    plug(frame,add(c,d,o*x*1.45),d,.34*x,x*1.14,AU,14);
    plug(frame,add(c,d,o*x*1.81),d,.25*x,x*.98,OX,14);
  }
}
const seatLug=V(-.47,1.665),headLow=V(.827,1.444),headTop=V(.715,1.758),bar=V(.889,1.964);
const steer=add(headTop,headLow,-1).normalize();
stay(bb,headLow,.066,GL,.061,7);
stay(bb,seatLug,.049,GL,.042);
stay(seatLug,add(headTop,steer,-.066),.047,GL,.048,6);
stay(seatLug,V(-.538,1.91),.031,PL);
stay(headLow,headTop,.073,JE,.069);
plug(frame,add(headTop,steer,.036),steer,.056,.079,AG,24);
plug(frame,add(headLow,steer,-.02),steer,.04,.079,PL,20);
plug(frame,bb,Z,.273,.088,PL,22);
plug(frame,seatLug,Y,.062,.062,AU);
sides(s=>{
  const a=add(back,Z,.099*s),b=add(front,Z,.096*s);
  wheelJoint(back,s,s>0?.197:.118);wheelJoint(front,s,.113);
  stay(a,add(bb,Z,.071*s),.03,GL,.04);
  stay(a,add(seatLug,Z,.036*s),.026,GL,.029);
  const crown=add(headLow,Z,.073*s);
  stay(crown,b,.048,GL,.029,6);
  path(frame,[add(headLow,Y,.02),add(crown,Y,-.004),lerp(crown,b,.08)],.053,AG,9);
  // Signature inlaid spine.
  const rail=V(.026,-.031,s*.051);
  tube(frame,add(lerp(bb,headLow,.15),rail),add(lerp(bb,headLow,.85),rail),.005,AU,7);
  for(let i=0;i<5;i++) {
    const p=add(lerp(bb,headLow,.52+i*.035),Z,s*.063);
    box(frame,p,.011,.048,.003,AU,.26);
  }
  pin(frame,add(headTop,Z,.066*s),s,.041,AU);
  pin(frame,add(seatLug,Z,.055*s),s,.037,AU);
});
stay(headTop,add(headTop,steer,.164),.041,OX);
stay(add(headTop,steer,.164),bar,.036,AG,.041);
tube(frame,add(bar,Z,-.428),add(bar,Z,.428),.024,AG,16);
plug(frame,bar,Z,.12,.041,PL);
sides(s=>{
  const z=.417*s;
  const points=[V(.889,1.964,.38*s),V(.963,1.96,z),V(1.08,1.914,z),V(1.118,1.801,z),V(1.05,1.702,z),V(.89,1.665,z),V(.829,1.661,z)];
  path(frame,points,.022,AG,28,10);
  path(frame,points.slice(3),.024,PL,14,10);
  plug(frame,V(.828,1.661,z),X,.03,.025,AU);
  const curve=new T.CatmullRomCurve3(points.slice(3));
  series(12,i=>{
    const u=(i+.5)/12;
    plug(frame,curve.getPointAt(u),curve.getTangentAt(u),.004,.0248,i%4===0?AU:OX,10);
  });
  plug(frame,V(.889,1.964,.079*s),Z,.013,.031,AU);
  path(frame,[V(.917,1.963,.346*s),V(1.056,1.825,.228*s),V(.95,1.665,.103*s),V(.858,1.51,.07*s)],.006,OX);
  path(frame,[V(-.695,1.928,.07*s),V(-.54,1.871,.06*s),V(-.36,1.908,.048*s)],.014,AG);
});
ball(frame,V(-.598,1.932,0),.221,.061,.154,ON,26);
ball(frame,V(-.437,1.931,0),.188,.037,.086,PL,20);
ball(frame,V(-.612,1.914,0),.201,.046,.144,AU,20);
glint(frame,add(headLow,Z,.07),.8);
glint(frame,add(front,Z,.13),.9);
glint(frame,V(-.477,1.684,.05),.6);
const crank=group(sculpture,'42 tooth chainwheel',bb);
function sprocket(g,x,z,count,rad){
  const v=(r,t,h)=>V(r*cos(t),r*sin(t),z+h);
  const l=TAU/count;
  series(count,(i,t)=>{
    const a=v(rad-.014,t-l*.32,-.008),b=v(rad+.008,t-l*.14,-.008),c=v(rad+.008,t+l*.14,-.008),d=v(rad-.014,t+l*.32,-.008);
    quad(g,a,b,add(b,Z,.016),add(a,Z,.016),AU);
    quad(g,b,c,add(c,Z,.016),add(b,Z,.016),AG);
    quad(g,c,d,add(d,Z,.016),add(c,Z,.016),AU);
    quad(g,a,b,c,d,AU);quad(g,add(a,Z,.016),add(b,Z,.016),add(c,Z,.016),add(d,Z,.016),AU);
  });
  hoop(g,V(0,0,z),Z,rad-.023,.013,AU,count*2,8);
  hoop(g,V(0,0,z),Z,rad-.04,.008,AG,count*2,7);
  series(x,(i,t)=>{
    cut(g,v(.03,t-.22,0),v(rad-.025,t,0),count>20?.032:.017,.016,6,PL,2);
    if(count>20){
      const p=v(rad-.039,t,.015);
      pin(g,p,1,.018,AU);glint(g,p,.38);
      const tip=v(rad-.032,t+.27,.011);
      cut(g,v(.068,t-.17,.014),tip,.018,.011,6,JE,2);
    }
  });
  plug(g,V(0,0,z),Z,.04,.058,AG);
}
sprocket(crank,7,driveZ,teeth,R);sprocket(rear,6,driveZ,cog,small);
plug(crank,V(),Z,.432,.045,AG);
const pedals=[];
sides(s=>{
  const p=V(crankLength*s,0,.214*s);
  cut(crank,V(0,0,.214*s),p,.041,.026,8,AG,3);
  pin(crank,V(0,0,.221*s),s,.048,AU);
  pin(crank,p,s,.027,AG,0);
  tube(crank,p,add(p,Z,.16*s),.021,AG);
  let pedal=group(crank,'Level pedal '+s,V(crankLength*s,0,.339*s));
  pedals.push(pedal);
  box(pedal,V(0,.009,0),.213,.049,.149,PL);box(pedal,V(0,-.001,0),.219,.016,.153,AU);
  pin(pedal,V(0,0,.083*s),s,.017,AG,0);
  for(let i=0;i<5;i++)box(pedal,V((i-2)*.04,.034,0),.012,.011,.149,AG);
});
function chainPoint(k){
  const bb=add(back,X,run),ang=PI/2+alpha,dir=(r,t)=>V(r*cos(t),r*sin(t),driveZ);
  const l0=2*ang*R, l1=(TAU-2*ang)*small;
  if(k<l0)return add(bb,dir(R,ang-k/R));
  k-=l0;
  if(k<straight)return lerp(add(bb,dir(R,-ang)),add(back,dir(small,-ang)),k/straight);
  k-=straight;
  if(k<l1)return add(back,dir(small,-ang-k/small));
  return lerp(add(back,dir(small,ang)),add(bb,dir(R,ang)),(k-l1)/straight);
}
const chain=group(sculpture,'Roller chain',back);
chain.rotation.z=axisAngle;
const rollers=[];
for(let i=0;i<linkCount;i++){
  const link=group(chain,'Link '+(i+1));
  box(link,V(),pitch*1.04,.017,.017,OX);
  sides(s=>box(link,V(0,0,s*.0115),pitch*.91,.018,.005,i%2?AU:AG));
  plug(link,V(pitch*.5,0,0),Z,.032,.0092,PL,7);
  rollers.push(link);
}
function animateChain(phase){
  const len=pitch*linkCount;
  function p(j) {
    const t=(((j*pitch+phase*R)%len)+len)%len;
    const q=chainPoint(t);
    return add(q,back,-1);
  }
  let a=p(0);
  rollers.forEach((g,i)=>{
    const b=p(i+1);
    g.position.lerpVectors(a,b,.5);g.rotation.z=atan2(b.y-a.y,b.x-a.x);a=b;
  });
}
// A stack of overlapping, rolled sheets follows the breast and S-curved neck.
// Each row has a small turned lip and shadow below the next row.
const body=group(sculpture,'Articulated cuirass');
const profile=loft([
 [1.927,-.54,.09,.08],[1.991,-.52,.32,.237],[2.114,-.485,.581,.372],[2.29,-.44,.737,.475],
 [2.54,-.377,.79,.512],[2.715,-.292,.713,.495],[2.91,-.206,.578,.418],
 [3.08,-.113,.416,.304],[3.21,-.067,.267,.221],[3.335,-.015,.169,.162],
 [3.45,.026,.14,.134],[3.61,.119,.145,.139],[3.756,.245,.168,.164],
 [3.858,.39,.18,.188],[3.93,.442,.149,.16],[4,.461,.01,.01]
]);
function shellPoint(y,t,d=0,wave=1){
  const [x,w,z]=profile(y);
  const o=(y-1.93)/2;
  const dy=wave*(.047*sin(o*PI*1.85)*sin(t)**2-.068*cos(2*t)*sin(o*PI)-.026*cos(4*t)*sin(o*PI));
  return V(x+cos(t)*(w+d),y+dy,sin(t)*(z+d));
}
surface(body,OX,52,44,(u,v)=>shellPoint(1.93+2.07*u,TAU*v,-.006),.55);
const levels=[1.938,2.05,2.161,2.287,2.42,2.555,2.698,2.837,2.962,3.077,3.18,3.272,3.358,3.446,3.536,3.629,3.72,3.812,3.93];
levels.slice(1).forEach((h,i)=>{
  const y=levels[i];
  const plaque=(u,v)=>shellPoint(mix(y,h-.008,u),v*TAU,.005+.018*pow(sin(u*PI),.64)+.008*(1-u));
  const neck=i>=11;
  const metal=neck?(i===11||i===16?AU:AG):(i<2?PL:AG);
  surface(body,metal,6,52,plaque,(u,v)=>(.75+.25*sin(PI*u))*(neck?.97:.97-.23*pow(abs(sin(v*PI)),2)));
  surface(body,i===10||i===1||i===14?AU:PL,2,52,(u,v)=>shellPoint(y-.006+.012*u,v*TAU,.002+.014*sin(PI*.65*u)),.81);
  if(i===10||i===11||i===16||i===2)
    surface(body,AU,2,52,(u,v)=>shellPoint(y+.007+.011*u,v*TAU,.025+.002*sin(PI*u)));
  if(i>1&&i<11) {
    sides(s=>{
      let a=(i%2?.48:.56)*s;
      const p=plaque(.33,a/TAU);
      ball(body,p,.013,.012,.013,AU,9);
      surface(body,PL,5,1,(u,v)=>plaque(u,(a+.052+.012*v+.12*u*s)/TAU),.8,false);
    });
  }
});
sides(s=>{
  path(body,Array.from({length:10},(_,i)=>shellPoint(3.257+i*.057,s*1.82,.026)),u=>.016+.009*sin(u*PI),AU,22,9);
  path(body,Array.from({length:10},(_,i)=>shellPoint(3.257+i*.057,s*2.23,.026)),.009,PL,18,7);
});
// Fluted flight feathers, two convex faces separated by a raised quill.
// Width axis comes from the local tangent plane, not the viewer.
function feather(g,a,b,n,width,depth,bend,m=AU,ao=1,fillet=false){
  const dir=add(b,a,-1).normalize(),side=n.clone().cross(dir).normalize(),up=dir.clone().cross(side).normalize();
  function at(u,v){
    const hump=sin(PI*(u*.961+.038)),t=TAU*v;
    const w=width*pow(hump,.64)*(.62+.69*(1-u));
    const edge=cos(t),bulge=sin(t);
    let p=lerp(a,b,u).addScaledVector(bend,sin(PI*u));
    p.addScaledVector(side,w*edge);
    p.addScaledVector(up,depth*pow(hump,.52)*(bulge-.47*abs(edge)+.21*max(0,bulge)**7));
    return p;
  }
  surface(g,m,12,14,at,(u,v)=>ao*(.60+.40*min(1,u*3))*(.8+.2*sin(TAU*v)));
  if(fillet){
    surface(g,PE,9,2,(u,v)=>add(at(.095+.82*u,.242+.016*v),up,.0015),ao,false);
  }
}
// Fan tail. The longest quills extend outward from beneath the folded wings.
for(let i=-5;i<=5;i++){
  const k=i/5;
  feather(body,V(-.83,2.54,.18*k),V(-1.82+.35*k*k,2.434+.152*k*k,.375*k),V(0,1,k*.41),.084,.031,V(.02,-.056,.035*k),i%2?AU:PL,.98,true);
}
const head=group(body,'Head • amber lens',V(.245,3.756));
const crown=V(.184,.173,0);
ball(head,crown,.283,.252,.235,AG,36);
ball(head,V(.202,.101),.238,.174,.247,PL,32);
// Swept crown of gilded blades.
for(let j=-3;j<=3;j++){
  const k=j/3;
  feather(head,V(.139,.247,k*.115),V(-.263+.121*k*k,.586-.188*k*k,k*.202),V(.51,1,k*.4),.053,.024,V(-.011,.032,.013*k),j%2?PE:AU,1,true);
}
sides(s=>{
  for(let j=0;j<5;j++){
    let a=.86-j*.304;
    feather(head,V(.14,.17,.11*s),V(.015-.33*cos(a),.196+.41*sin(a),(.164-j*.016)*s),V(0,.27,s),.061,.029,V(0,-.022,.045*s),j%2?AU:PE,1,true);
  }
  // Cheek armour seams, orbital bezel, iris, obsidian pupil and glint.
  for(let j=0;j<3;j++){
    feather(head,V(.22,.176,.204*s),V(-.03+j*.03,.24-.094*j,.134*s),V(0,.2,s),.054,.018,V(0,.024,s*.048),j===2?AU:AG,.98,true);
  }
  const eye=V(.299,.219,s*.221),out=V(.22,.13,s).normalize();
  plug(head,eye,out,.045,.087,OX,26,.091);
  hoop(head,add(eye,out,.024),out,.079,.013,AU,32,9);
  hoop(head,add(eye,out,.026),out,.058,.006,AG,32,7);
  gem(head,add(eye,out,.025),out,.058,FI,16);
  ball(head,add(eye,out,.046),.036,.037,.03,ON,24);
  ball(head,add(add(eye,out,.073),V(.007,.015,0)),.008,.009,.005,WH,9);
  path(head,[V(.13,.298,.19*s),V(.246,.334,.188*s),V(.358,.3,.187*s),V(.417,.239,.161*s)],u=>.005+.016*sin(u*PI),AU,18,7);
  pin(head,V(.075,.141,s*.217),s,.036,AU,0);
});
// Long hooked upper mandible and a separate, full, lower gular pouch.
const bill=loft([
 [0,.276,.144,.146,.108,.107],[.07,.387,.132,.194,.122,.163],
 [.19,.564,.102,.208,.126,.22],[.39,.886,.069,.191,.113,.266],
 [.58,1.183,.046,.163,.098,.25],[.78,1.473,.029,.128,.081,.179],
 [.913,1.656,.021,.082,.064,.086],[.972,1.735,.013,.048,.048,.031],
 [1,1.762,-.011,.002,.004,.006]
]);
function mandible(u,v,upper,scale=1){
  const [x,h,w,r,d]=bill(u),t=PI*v;
  const rib=upper?0:.003*cos(14*t+u)*sin(t)*sin(PI*u);
  return V(x,h+(upper?.006+r*sin(t):-.008-(d+rib)*sin(t))*scale,w*cos(t)*scale*(upper?1:.99-.09*sin(t)));
}
surface(head,BR,48,32,(u,v)=>mandible(u,v,false),(_,v)=>.8+.2*sin(v*PI),false);
surface(head,12,46,24,(u,v)=>mandible(u,v,true),1,false);
surface(head,ON,36,16,(u,v)=>{const [x,h,w]=bill(u);return V(x,h+.016*sin(TAU*v),w*.986*cos(TAU*v));});
sides(s=>{
  const end=s>0?0:1;
  for(let j=0;j<2;j++){
    const points=Array.from({length:19},(_,i)=>mandible(.032+i*.0535,j===0?end:end-s*-.102,j===0,1.008));
    path(head,points,u=>(j===0?.009:.004)*(.28+.72*sin(PI*(.15+.85*u))),j===0?PE:AU,36,6);
  }
  path(head,[V(.38,.2,s*.16),V(.455,.206,s*.166),V(.558,.183,s*.164)],u=>.011*pow(max(.001,sin(u*PI)),.68),OX,15,7);
});
path(head,[V(1.632,.084,0),V(1.715,.064),V(1.764,.017),V(1.74,-.042)],u=>.014+.016*sin(u*PI),PE,14,9);
glint(head,V(1.725,.048),.67);
glint(head,V(.324,.242,.286),.44);
const limbs=[];
function strut(name,L,r1,r2,s,kind){
  const g=group(sculpture,name);
  const radius=u=>mix(r1,r2,u)*(1+.09*sin(u*PI));
  tube(g,V(),V(L),r1*.91,OX,14,r2*.91,.87);
  if(kind===0){ // Telescoping shank with twin pushrods.
    plug(g,V(L*.28),X,L*.39,r1*1.02,AG,18,r2*.99);
    plug(g,V(L*.703),X,L*.39,r2*.92,AU,16);
    for(let j=0;j<2;j++){
      const y=(j-.5)*r1*2;
      tube(g,V(.054,y,r1*s*.29),V(L-.037,y*.67,r2*s*.33),.010,AU,8);
    }
    for(const u of [.095,.134,.438,.50,.82,.91])plug(g,V(L*u),X,.026,radius(u)*1.095,u===.438?AU:PL,12);
  }else {
    const n=kind>1?6:4;
    for(let i=0;i<n;i++){
      const a=.045+.905*i/n,b=.045+.905*(i+1)/n;
      surface(g,kind===1&&i===2?AU:AG,5,18,(u,v)=>{
        let t=mix(a,b-.009,u),r=radius(t)*(1.014+.048*sin(u*PI)+.068*(1-u));
        return V(t*L,cos(v*TAU)*r,sin(v*TAU)*r*.952);
      },u=>.85+.15*sin(u*PI));
      plug(g,V(a*L),X,.007,radius(a)*1.04,i%3===0?AU:PL,15);
      if(kind===2&&i%2===1)ball(g,V((a+.039)*L,0,radius(a)*s),.009,.009,.009,AU,8);
    }
    if(kind===1) {
      tube(g,V(.022,r1*.975,0),V(L-.023,r2*.975,0),.015,AU);
      tube(g,V(.022,-r1,0),V(L-.023,-r2,0),.011,PL);
    }
  }
  return g;
}
sides(s=>{
  const wing=group(body,'Scapulars '+s,V(.019,2.915,s*.392));
  const f=(a,b,w,d,k,m,ao,vein=true)=>{
    const p=V(a[0],a[1],s*a[2]),q=V(b[0],b[1],s*b[2]);
    feather(wing,p,q,V(-.06,.1,s),w,d,V(k[0],k[1],s*k[2]),m,ao,vein);
  };
  // Three interleaved fans form the silhouette from the wrist to the tail.
  for(let j=0;j<11;j++){
    const u=j/10;
    f([.193-.302*u,-.474+.307*u,.082],[-.229-1.322*u,-1.083+.326*u+.388*u*u,.164-.277*u*u],
      .098-.016*u,.044,[-.057,-.018-.049*u,.085],j%4===0?BR:AU,.97);
  }
  for(let j=0;j<10;j++){
    const u=j/9;
    f([.20-.312*u,-.308+.229*u,.084],[-.094-1.307*u,-.97+.277*u+.383*u*u,.231-.244*u*u],
      .104-.018*u,.052,[-.065,.005,.083],j%3===0?PE:AU,.992);
  }
  for(let j=0;j<9;j++){
    const u=j/8;
    f([.046-.11*u,-.152+.12*u,.06],[-.001-1.08*u,-.816+.527*u+.108*u*u,.243-.222*u*u],
      .095,.043,[-.069,.039,.115],j%3===1?AU:PE,1);
  }
  for(let j=0;j<7;j++){
    const u=j/6;
    f([-.028,.016,.041],[.023-.73*u,-.572+.61*u-.135*u*u,.24-.18*u*u],
      .087,.038,[-.016,.053,.104],j%2?AG:AU,1);
  }
  for(let j=0;j<6;j++){
    const u=j/5;
    f([-.035,.013,.07],[-1.47+.276*u,-.387-.059*u-.13*u*u,-.117-.30*u],
      .067,.031,[-.071,.063+.105*u,.104],j%2?AU:PL,.93);
  }
  for(let j=0;j<6;j++){
    const u=j/5;
    f([-.2,-.053,.01],[-.65-.57*u,-.015-.318*u,-.35+.17*u],.134,.04,[.04,.071,.16],j%2?PE:AU,.81);
  }
  // Shoulder socket and small rosette.
  ball(wing,V(.01,-.021,.041*s),.178,.169,.119,PL,22);
  pin(wing,V(.016,-.024,.151*s),s,.12,AU);
  glint(wing,V(-.014,.071,.186*s),.93);
  glint(wing,V(-.757,-.53,.235*s),.63);
  const hip=V(-.425,2.117,.305*s);
  const thigh=strut('Thigh '+s,.841,.103,.074,s,1), shin=strut('Piston '+s,.881,.053,.049,s,0);
  ball(thigh,V(),.118,.115,.115,PL,20);
  pin(thigh,V(0,0,.104*s),s,.064,AU);
  ball(shin,V(),.102,.102,.092,AG,20);
  pin(shin,V(0,0,.083*s),s,.071,AU);
  ball(shin,V(.881),.063,.062,.06,PL);
  pin(shin,V(.881,0,.053*s),s,.037,AU,0);
  const foot=group(sculpture,'Webbed foot '+s);
  const ankle=V(-.092,.117,0);
  ball(foot,V(-.039,.071,0),.113,.044,.068,BR);
  tube(foot,ankle,V(0,.057,0),.041,AU,12,.032);
  for(let j=-1;j<=1;j++){
    const z=j*.093;
    path(foot,[V(-.079,.089,j*.033),V(.017,.066,z*.56),V(.127,.045,z),V(.18-.043*abs(j),.024,z+.013*j)],u=>.024-.018*u,AU,10,7);
    if(j<1) surface(foot,BR,6,5,(u,v)=>V(-.074+.23*u-.038*sin(PI*v)*u,.071-.04*u+.011*sin(PI*u),.093*(j+v)*(.29+.71*u)),.91,false);
  }
  const upper=strut('Radius '+s,.68,.136,.098,s,2),wrist=strut('Ulna '+s,.696,.097,.063,s,2);
  ball(wrist,V(),.107,.108,.109,PL,18);
  pin(wrist,V(0,0,.097*s),s,.073,AU,0);
  ball(wrist,V(.69,0,0),.081,.071,.075,AG,16);
  for(let i=0;i<3;i++){
    const z=s*(i-1)*.04;
    path(wrist,[V(.663,.032,z),V(.72,.046,z),V(.753,.022,z),V(.745,-.044,z),V(.705,-.057,z)],.016,i===1?AU:AG,12,7);
  }
  limbs.push({s,hip,thigh,shin,ankle,foot,upper,wrist,wing});
});
// Closed-form inverse kinematics on the sagittal plane plus a lateral offset.
// Segment lengths remain constant. Parent roll moves both hip pivots.
const transform=new T.Matrix4();
function span(g,a,b){
  const d=add(b,a,-1).normalize(),e=Z.clone().cross(d).normalize(),f=d.clone().cross(e);
  g.position.copy(a);g.quaternion.setFromRotationMatrix(transform.makeBasis(d,e,f));
}
function joint(a,b,r,t,z,polarity){
  const u=r*r-(z-a.z)**2,v=t*t-(z-b.z)**2;
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  const h=(d*d+u-v)/(2*d),k=polarity*sqrt(max(.000001,u-h*h));
  return V(a.x+(dx*h-dy*k)/d,a.y+(dy*h+dx*k)/d,z);
}
function pose(q){
  body.rotation.set(.034*cos(q+.34),.021*sin(q),.016*sin(2*q-.67));
  body.position.copy(V(-.54,1.96,0)).sub(V(-.54,1.96,0).applyQuaternion(body.quaternion));
  body.position.y+=.01+.012*sin(2*q-.42);
  body.updateMatrix();
  head.rotation.set(.012*sin(q),.049*sin(q-.72),.026*sin(2*q+.32));
  wheels.forEach(g=>g.rotation.z=-q*ratio);
  crank.rotation.z=-q;
  pedals.forEach(g=>g.rotation.z=q);
  animateChain(q);
  limbs.forEach((l,i)=>{
    const {s,hip,thigh,shin,ankle,foot,upper,wrist,wing}=l;
    const angle=q+(s>0?0:PI);
    const H=hip.clone().applyMatrix4(body.matrix);
    foot.position.copy(pedals[i].position).applyQuaternion(crank.quaternion).add(bb);
    const A=add(foot.position,ankle);
    const K=joint(H,A,.841,.881,.361*s,1);
    span(thigh,H,K);span(shin,K,A);
    wing.rotation.set(.048*s*sin(q+.41),.038*s*sin(q-.65),.028*cos(2*q));
    const B=add(wing.position,V(.021,-.044,.077*s)).applyMatrix4(body.matrix);
    const D=add(bar,V(.014,.012,s*.397)),E=joint(B,D,.68,.696,s*.624,-1);
    span(upper,B,E);span(wrist,E,D);
  });
}
// Real-time materials. An analytic HDR studio reflects in all of the metals.
// The cut glass also sees a second, internally reflected and dispersed ray.
const renderer=new T.WebGLRenderer({canvas,context,alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
renderer.autoClear=false; renderer.setClearColor(0,0);
const camera=new T.PerspectiveCamera(25,1,.08,80);
const uniforms={
  clock:{value:0},tone:{value:V(1,.707,.385)},gold:{value:V(.98,.54,.154)},copper:{value:V(1,.29,.055)},
  theme:{value:V(1,0,0)},tilt:{value:0},bias:{value:0},resolution:{value:new T.Vector2(1,1)},
  rect:{value:new T.Vector4()},worldCam:{value:new T.Matrix4()},fov:{value:1},reach:{value:1},
  starCenter:{value:new T.Vector2()},floorpos:{value:V()},campos:{value:V()},rotation:{value:0},
  matte:{value:0}
};
const looks=[
 [[1,.689,.359],[1,.521,.132],[1,.193,.022]],
 [[.246,.722,1],[.446,.746,1],[.32,.596,.873]],
 [[1,.406,.435],[1,.365,.30],[1,.216,.15]]
];
const metals=new T.ShaderMaterial({
 side:T.DoubleSide,uniforms,
 vertexShader:`
  attribute vec3 spec; varying vec3 fSpec,wn,wp,objectP;
  void main(){
    vec4 w=modelMatrix*vec4(position,1.);
    wn=mat3(modelMatrix)*normal;wp=w.xyz;fSpec=spec;objectP=position;
    gl_Position=projectionMatrix*viewMatrix*w;
  }`,
 fragmentShader:`
  varying vec3 fSpec,wn,wp,objectP;
  uniform vec3 tone,gold,copper,theme; uniform float clock;
  float power2(float a){return a*a;}
  float pos(float v){return clamp(v,0.,1.);}
  float band(float x,float c,float w,float e){return 1.-smoothstep(w,w+e,abs(x-c));}
  vec3 studio(vec3 r,vec3 p,float fuzz){
    // Curved soft boxes, black flags and horizon strips.
    vec3 viewD=normalize(cameraPosition-vec3(0.,2.,0.));
    vec3 side=normalize(cross(vec3(0.,1.,0.),viewD));
    vec3 rig=vec3(dot(r,side),r.y,dot(r,viewD));
    r=normalize(r+p*vec3(-.088,-.096,-.071)+vec3(.0,.182,.0));
    float a=r.x,b=r.y,c=r.z,soft=.016+fuzz*.084;
    vec3 cold=vec3(.70,.807,1.);
    vec3 warm=mix(vec3(1.),tone,.59);
    vec3 env=mix(vec3(.023,.018,.024),vec3(.25,.265,.319),pos(.37+.63*b));
    env*=.23+.77*smoothstep(-.18,.32,b);
    env+=cold*(.32+.43*c)*band(b,.32,.25,.37);
    env*=1.-.88*band(b,-.025,.078,.071);
    env+=warm*(.095+.18*(1.-abs(a)))*band(b,-.58,.18,.24);
    float win=band(a+.15*b,-.52,.14,.14+soft)*smoothstep(-.51,-.32,b)*smoothstep(.05,.16,c);
    float win2=band(a-.22*b,.62,.105,.08+soft)*smoothstep(-.36,-.18,b)*smoothstep(-.1,.12,c);
    env*=1.-.82*band(a,.19,.14,.08+soft)*smoothstep(.1,.42,c);
    env+=vec3(1.,.952,.884)*win*(.93+3.52*band(b,.462,.38,soft)+2.2*band(b,-.24,.059,soft));
    env+=cold*win2*(.89+2.91*band(b,.29,.23,soft));
    env+=cold*band(a+.14*b,-.21,.018,soft)*smoothstep(.55,.71,c)*band(b,.18,.51,.1);
    env+=vec3(1.,.953,.88)*band(b,.853,.055,.036+soft)*2.22;
    env+=vec3(1.)*band(b+.16*c,.725,.008,.005+soft)*1.36;
    env+=warm*band(b,-.341,.029,soft)*1.38;
    env+=warm*band(b+.18*c,-.702,.021,soft)*.82;
    env+=cold*band(c,-.28,.05,.038+soft)*(.3+2.84*pos(-a));
    env+=warm*band(c,-.42,.107,.093+soft)*smoothstep(.1,.61,a)*5.21;
    env+=warm*band(c,-.63,.029,soft)*1.23;
    float back=dot(r,normalize(vec3(.40,.70,-.721)));
    env+=warm*(pow(pos(back),11.)*1.28+pow(pos(back),105.)*8.);
    env+=cold*pow(pos(dot(r,normalize(vec3(-.6,.3,.8)))),55.)*1.1;
    float softLobe=dot(rig,normalize(vec3(-.44,.59,.72)));
    env+=vec3(.91,.958,1.)*(.077+.179*pos(rig.y))*pow(pos(rig.z),3.);
    env+=mix(tone,vec3(1.),.82)*(2.26*pow(pos(softLobe),28.)+2.02*pow(pos(softLobe),113.));
    env+=warm*band(rig.x+.17*rig.y,.424,.042,.05+soft)*1.83*smoothstep(.12,.69,rig.z);
    env+=warm*pow(pos(dot(rig,normalize(vec3(-.53,.32,-.8)))),14.)*3.4;
    return env;
  }
  void main(){
    float m=floor(fSpec.x+.5);
    vec3 eye=normalize(cameraPosition-wp),N=normalize(wn);
    N=dot(N,eye)<0.?-N:N;
    float nv=pos(dot(eye,N));
    float edge=pow(1.-nv,3.);
    vec3 r=reflect(-eye,N);
    float rough=m==2.?.84:(m==1.||m==7.?.51:.24);
    vec3 tint=vec3(.799,.845,.932);
    if(m==1.)tint=gold;
    if(m==2.)tint=copper; if(m==12.)tint=mix(gold,copper,.47);
    if(m==3.)tint=vec3(.046,.051,.069);
    if(m==6.)tint=vec3(.013,.011,.017);
    if(m==7.)tint=mix(gold,vec3(1.),.27);
    if(m==8.)tint=vec3(.26,.277,.312);
    if(m==11.)tint=copper;
    float lit=pos(dot(N,normalize(vec3(.35,.67,.72))));
    float fill=(.014+.039*lit+.009*pos(N.y));
    vec3 env=studio(r,wp,rough);
    vec3 c=mix(tint,vec3(.95),edge*.78)*env + tint*fill;
    c+=tone*edge*(.19+.61*pos(N.y));
    float silk=pow(1.-nv,1.7)*pow(pos(.39+N.y*.9),1.5);
    c+=mix(tone,tint,.6)*silk*.82;
    c+=mix(tone,vec3(1.),.52)*pow(pos(dot(r,normalize(vec3(.8,.425,.66)))),156.)*2.7;
    float coverage=1.;
    if(m==4.||m==5.||m==11.){
      vec3 trans=refract(-eye,N,.414);
      vec3 internal=reflect(trans,normalize(N+vec3(.24+fSpec.z*.32,.38*fSpec.z,.33)));
      vec3 fire=studio(internal,wp,.0);
      float dispersion=dot(N,vec3(4.54,7.67,-6.3))+3.1*fSpec.z;
      vec3 prism=vec3(.625)+.366*cos(dispersion+vec3(.1,2.16,4.19));
      vec3 glass=env*(.31+1.13*edge)+mix(vec3(.626,.797,1.),prism,.65)*fire*.85;
      glass+=prism*pow(pos(dot(trans,normalize(vec3(.21,-.26,-1.)))),112.)*2.;
      glass+=vec3(.19,.235,.3)*(.22+.74*edge);
      vec3 backLight=mix(tone,vec3(1.),.75);
      c=glass*(.76+.63*fSpec.z)+backLight*(.058+.41*edge);
      c+=backLight*pow(abs(dot(normalize(cameraPosition-wp),N)),29.)*.65;
      c+=smoothstep(.777,.989,fSpec.z)*(.03+pow(abs(N.x),7.)*4.9)*backLight;
      c+=pow(pos(dot(N,vec3(.236,.732,.639))),46.)*backLight*5.5;
      c+=vec3(.021,.036,.077)*(.4+.62*edge);
      vec3 highlight=normalize(wp-cameraPosition);
      float flash=pow(pos(sin(dot(reflect(highlight,N),vec3(7.2,14.2,4.91))+fSpec.z*1.7)),44.);
      glass=prism*flash*1.57;
      c+=glass*1.25+flash*.67+backLight*pow(pos(dot(N,eye)),7.)*.094;
      if(m==4.)coverage=.57+.43*(1.-exp(-dot(c,vec3(.6))));
      if(m==11.)c=(c+.62)*copper*1.3;
    }
    if(m==9.)c=tone*3.6;
    if(m==10.)c=vec3(6.);
    if(m==2.||m==12.){
      float stroke=sin(1331.*objectP.y+36.*sin(objectP.x*3.4)+12.*objectP.z);
      float v=smoothstep(-.98,.94,N.y);
      vec3 coral=mix(copper,gold,v*.79);
      c=mix(coral,tint,.38)*(.32+.72*lit+.13*N.y)+c*.54+env*.028+stroke*.022*tint;
      c+=tint*(.063+.19*v);
    }
    float bounce=(m==0.||m==8.?1.:.53);
    c+=tone*bounce*(.044*pos(-N.y)+.011*pos(-r.y));
    c*=fSpec.y*fSpec.y;
    if(m==0.||m==8.)c*=.80;
    if(m==4.||m==5.)c*=.81;
    if(m==1.||m==7.)c*=.985;
    c*=.765+.235*smoothstep(-.82,.25,N.y);
    // Extended Reinhard shoulder with a soft white point.
    c=max(vec3(.0),c*.921-.013);
    vec3 mapped=c*(vec3(1.)+c*.061)/(c+.99);
    gl_FragColor=vec4(pow(min(vec3(1.),mapped),vec3(.50)),coverage);
  }`
});
let faces=0;
groups.forEach(g=>{
  const b=g.buf;delete g.buf;
  if(!b.i.length)return;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));
  geo.setAttribute('spec',new T.Float32BufferAttribute(b.spec,3));
  geo.setIndex(b.i);faces+=b.i.length/3;
  const mesh=new T.Mesh(geo,metals);
  mesh.name=g.name; g.add(mesh);
});
const hasDepth=renderer.capabilities.isWebGL2;
const makeRT=(depth=false)=>new T.WebGLRenderTarget(2,2,{depthBuffer:depth,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
const subject=makeRT(true),stage=makeRT(),blurA=makeRT(),blurB=makeRT(),half=makeRT();
if(hasDepth)subject.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
Object.assign(uniforms,{
  plate:{value:subject.texture},zBuf:{value:subject.depthTexture||subject.texture},image:{value:stage.texture},
  dir:{value:new T.Vector2()},source:{value:blurA.texture},glow:{value:blurA.texture},hi:{value:half.texture}
});
const screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1),screenQuad=new T.Mesh(new T.PlaneGeometry(2,2));
screen.add(screenQuad);
const post=fragment=>new T.ShaderMaterial({
  uniforms,depthWrite:false,depthTest:false,
  vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 st;
   uniform float clock,tilt,bias,fov,reach,rotation,matte;
   uniform vec3 tone,gold,copper,theme,campos,floorpos;
   uniform mat4 worldCam;uniform vec4 rect;
   uniform vec2 resolution,dir,starCenter;
   uniform sampler2D plate,zBuf,image,source,glow,hi;
   float sat(float x){return clamp(x,0.,1.);}
   float sq(float a){return a*a;}
   float noise21(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
   }`+fragment
});
const compose=post(`
  float starField(vec2 uv,float density,float size,float seed){
    vec2 cell=floor(uv*density),a=fract(uv*density)-.5;
    float id=noise21(cell+seed),b=noise21(cell.yx-seed);
    a+=vec2(id-.5,b-.5)*.77;
    float d=length(a)/density;
    float w=(.11+.88*id)*size;
    float twinkle=.6+.4*sin(30.*b+clock*(.43+id*.58));
    return pow(b,3.2)*twinkle*(1.18*exp(-sq(d/w))+.31*exp(-170.*d)*exp(-.46*d/w));
  }
  float clouds(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(noise21(i),noise21(i+vec2(1.,0.)),f.x),mix(noise21(i+vec2(0.,1.)),noise21(i+1.),f.x),f.y);
  }
  float line(float d,float w,float aa){return 1.-smoothstep(w,w+aa,abs(d));}
  float depth(vec2 p){return .08/(1.-.999*texture2D(zBuf,p).x);}
  vec3 gallery(vec2 p,float aspect){
    vec2 delta=vec2((p.x-rect.x)*aspect,p.y-rect.y);
    float dist=length(delta);
    vec2 d=delta/rect.z;
    float radius=length(d),rim=radius-1.;
    vec2 hue=vec2(tone.g,tone.b);
    vec3 warm=mix(tone,vec3(1.),.16),flake=mix(tone,vec3(1.),.5);
    vec3 base=vec3(.017,.016,.029)+vec3(.022,.024,.029)*(1.-smoothstep(.05,1.18,dist));
    float textureA=clouds(delta*5.+clock*.021);
    float haze=clouds(delta*vec2(3.,8.)+1.64+textureA+vec2(clock*.013,.0));
    float veil=.48+.43*haze+.16*textureA;
    float horizon=exp(-sq((p.y-.44)*4.2));
    base+=warm*exp(-2.54*dist)*(.064+.115*horizon)*veil;
    base+=tone*exp(-sq(dist*2.8))*.051;
    base+=warm*.034*horizon*veil;
    float ang=atan(d.y,d.x);
    float rays=.91+.046*sin(ang*13.+clock*.54)+.042*sin(ang*67.-clock)+.018*sin(ang*141.+clock*.35);
    float strength=.845+.13*cos(ang*2.9-.1-clock*.19)+.125*cos(ang-1.4);
    float moon=smoothstep(-.224,-.002,rim);
    base*=1.-.58*(1.-moon);
    base+=tone*.054*(1.-moon)*exp(-radius*radius);
    float orim=max(.0,rim);
    float outglow=(.265*exp(-5.15*orim)+.265*exp(-1.86*orim))*moon;
    vec3 halo=warm*outglow*rays*strength;
    halo+=tone*exp(-abs(rim+.024)*24.)*.472;
    halo+=warm*exp(-abs(rim)*54.)*.692;
    halo+=vec3(1.,.992,.986)*exp(-sq((rim-.008)*89.))*.707;
    halo+=copper*.329*exp(-sq((rim+.041)*42.));
    halo+=warm*.203*exp(-sq((rim-.038)*23.));
    halo+=flake*.58*exp(-240.*length(delta-rect.z*normalize(vec2(.543,.82))));
    base+=halo*rect.w;
    // The calibrated dial is evaluated on the ground plane, in model space.
    vec3 direction=mat3(worldCam)*vec3((p.x-starCenter.x)*aspect*fov,(p.y-starCenter.y)*fov,-1.);
    float hit=-campos.y/min(-.0001,direction.y);
    vec3 world=campos+hit*direction;
    vec2 floorUV=world.xz;
    float r=length(floorUV);
    float edge=1.-smoothstep(2.3,4.95,r);
    float aa=min(.25,max(.002,fwidth(r)*.62));
    float a=atan(floorUV.y,floorUV.x);
    float dialAngle=a*.159154943+rotation*.005;
    float ticks=fract(dialAngle*100.);
    float wideTicks=fract(dialAngle*20.);
    float thin=abs(ticks-.5);
    float wide=abs(wideTicks-.50);
    float left=abs(floorUV.x)-1.12;
    if(campos.y>.0&&direction.y<-.0001&&r<5.){
      float luster=.36+.59*pow(abs(sin(a+.5)),3.)+.064*sin(13.*a+.83*clock);
      float fresnel=1.-smoothstep(.19,3.92,r);
      vec3 floorCol=vec3(.031,.03,.039)+warm*(.056+.095*fresnel);
      vec2 fp=vec2((p.x-floorpos.x)*aspect,p.y-floorpos.y);
      float fres=length((fp+vec2(.0,.86*rect.z))/vec2(1.,.92))/rect.z;
      floorCol+=tone*(.16*exp(-sq((fres-1.)*13.))+.134*exp(-sq((fres-1.)*3.)))*fresnel;
      float floorOrigin=mix(floorpos.y,floorpos.y+(p.x-floorpos.x)*aspect*bias,smoothstep(.07,.39,abs(p.x-floorpos.x)*aspect));
      vec2 reflection=vec2(p.x,2.*floorOrigin-p.y+(textureA-.48)*.017);
      vec4 ref=texture2D(plate,reflection,2.);
      ref*=smoothstep(.0,.09,reflection.y);
      
      floorCol+=ref.rgb*ref.a*.283*exp(-abs(p.y-floorOrigin)*18.)*edge;
      floorCol+=tone*(.21*exp(-sq((fres-1.)*9.)))*edge;
      float sh=exp(-sq(left/.43)-sq(floorUV.y/.132))+.33*exp(-sq(floorUV.x/1.67)-sq(floorUV.y/.44));
      floorCol*=1.-sat(sh)*.91;
      floorCol+=tone*exp(-sq(left/.13)-sq(floorUV.y/.056))*.3;
      float marks=line(r-2.336,.006,aa)+.61*line(r-2.38,.003,aa)+.33*line(r-1.855,.004,aa);
      marks+=line(r-2.61,.004,aa)*.48+line(r-.28,.004,aa)*.31;
      marks+=line(r-2.485,.047,aa)*line(thin,.183,.095)*.79;
      marks+=line(r-2.47,.087,aa)*line(wide,.036,.018)*.87;
      marks+=line(r-2.263,.024,aa)*line(thin,.014,.052)*.64;
      marks+=line(r-2.721,.008,aa)*line(wide,.105,.014)*.69;
      marks+=line(r-2.701,.021,aa)*line(wide,.008,.019);
      floorCol+=flake*marks*luster*.853;
      base=mix(base,floorCol,edge*smoothstep(.0,.105,-direction.y));
    }
    vec2 sv=vec2((p.x-starCenter.x)*aspect,p.y-starCenter.y);
    float stars=starField(sv+vec2(.001*clock,-.005*clock),14.,.00167,12.);
    stars+=starField(sv+vec2(.0,-.0018*clock),31.,.00095,8.)*.65;
    stars+=starField(sv+vec2(.005,-.008)*clock,6.,.0021,22.)*.92;
    base+=flake*(.57+.46*horizon)*stars*(.36+.6*smoothstep(.09,.31,p.y));
    return max(base,vec3(0.));
  }
  void main(){
    vec4 model=texture2D(plate,st);
    vec3 sceneColor=vec3(0.);
    if(model.a<.995)sceneColor=gallery(st,resolution.x/resolution.y);
    vec3 col=model.rgb;
    #ifdef USE_OCCLUSION
    if(model.a>.97){
      float z=depth(st),ao=0.;
      vec2 rad=vec2(.15)/(z*fov)*vec2(resolution.y/resolution.x,1.);
      vec2 u=vec2(.98,.18);
      for(int i=1;i<=10;i++){
        u=mat2(-.737,.675,-.675,-.737)*u;
        float h=depth(st+u*rad*float(i)*.083);
        ao+=smoothstep(.006,.087,z-h)*(1.-smoothstep(.1,.27,z-h));
      }
      col*=1.-.066*ao;
    }
    #endif
    vec3 outcol=mix(sceneColor,col/max(model.a,.01),model.a);
    gl_FragColor=vec4(outcol,1.);
  }`);
if(hasDepth)compose.defines={USE_OCCLUSION:1};else compose.extensions.derivatives=true;
const highPass=post(`
  void main(){
    vec2 d=.72/resolution;
    vec3 c=(texture2D(image,st+d).rgb+texture2D(image,st-d).rgb+texture2D(image,st+d*vec2(-1.,1.)).rgb+texture2D(image,st+d*vec2(1.,-1.)).rgb)*.25;
    gl_FragColor=vec4(c*smoothstep(.523,.942,dot(c,vec3(.32,.56,.12))),1.);
  }`);
const blur=post(`
  void main(){
    vec3 col=texture2D(source,st).rgb*.227027;
    col+=.316216*(texture2D(source,st+dir*1.38462).rgb+texture2D(source,st-dir*1.38462).rgb);
    col+=.070270*(texture2D(source,st+dir*3.23077).rgb+texture2D(source,st-dir*3.23077).rgb);
    gl_FragColor=vec4(col,1.);
  }`);
const finish=post(`
  void main(){
    vec2 unit=1./resolution;
    vec3 c=texture2D(image,st).rgb;
    vec3 east=texture2D(image,st+vec2(unit.x,0.)).rgb;
    vec3 west=texture2D(image,st-vec2(unit.x,0.)).rgb;
    vec3 north=texture2D(image,st+vec2(0.,unit.y)).rgb;
    vec3 south=texture2D(image,st-vec2(0.,unit.y)).rgb;
    float grad=abs(dot((east+west+north+south)*.25-c,vec3(.3,.6,.1)));
    c=mix(c,(east+west+north+south)*.25,smoothstep(.039,.47,grad)*.397);
    vec3 bloom=texture2D(glow,st).rgb;
    vec3 tight=texture2D(hi,st).rgb;
    float grain=noise21(gl_FragCoord.xy)-.5;
    c+=bloom*.50+tight*.158;
    c=mix(c,vec3(.887)+.113*(1.-exp(-9.*max(vec3(0.),c-.887))),step(vec3(.887),c));
    c*=1.-.277*smoothstep(.235,.84,length(st-vec2(starCenter.x,.47)));
    c+=grain*.018;
    gl_FragColor=vec4(c,1.);
  }`);
const sparks=new T.Scene(),ptsGeo=new T.BufferGeometry(),points=new Float32Array(glitter.length*3),amps=new Float32Array(glitter.length*2);
ptsGeo.setAttribute('position',new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage));
ptsGeo.setAttribute('bright',new T.BufferAttribute(amps,2).setUsage(T.DynamicDrawUsage));
const sparkM=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
 vertexShader:`
  attribute vec2 bright;uniform vec2 resolution;varying vec2 k;varying float depth;
  void main(){
    vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
    depth=p.z/p.w*.5+.5;k=bright;gl_Position=p;
    gl_PointSize=clamp(resolution.y*.129*k.x,1.,164.);
  }`,
 fragmentShader:`
  varying vec2 k;varying float depth;uniform vec3 tone;uniform sampler2D zBuf;uniform vec2 resolution;
  void main(){
    vec2 p=2.*gl_PointCoord-1.;
    float a=k.y;
    p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
    float d=length(p);
    float streak=exp(-min(abs(p.x),abs(p.y))*95.)*(1.-sqrt(min(d,1.)));
    float power=streak*.9+.51*exp(-6.*d)+exp(-19.*d)*1.2;
    gl_FragColor=vec4(mix(tone,vec3(1.),.7),power*k.x);
  }`});
const stars=new T.Points(ptsGeo,sparkM);stars.frustumCulled=false;sparks.add(stars);
function setSparks(t){
  const vec=V();let n=0;
  glitter.forEach(([g,p,b],i)=>{
    const phase=(t*(.31+.073*sin(i*5.86))+i*.613)%1;
    if(phase>.146)return;
    const k=pow(sin(phase/.146*PI),2)*b*1.67;
    vec.copy(p).applyMatrix4(g.matrixWorld);
    if(vec.z*camera.position.z<-.07&&abs(camera.position.z)>1.3)return;
    vec.toArray(points,3*n);
    amps[n*2]=k;amps[n*2+1]=.24*sin(t+i*2.);
    n++;
  });
  ptsGeo.setDrawRange(0,n);ptsGeo.attributes.position.needsUpdate=ptsGeo.attributes.bright.needsUpdate=true;
}
let W=0,H=0;
function resize(w,h,dpr=1,samples=4) {
  const w1=max(2,Math.round(w*dpr)),h1=max(2,Math.round(h*dpr));
  if(W===w1&&H===h1)return;
  W=w1;H=h1;
  renderer.setSize(W,H,false);
  camera.aspect=W/H;
  subject.samples=hasDepth?min(samples,renderer.capabilities.maxSamples):0;
  uniforms.resolution.value.set(W,H);
  subject.setSize(W,H);stage.setSize(W,H);
  half.setSize(W>>1,H>>1);blurA.setSize(max(1,W>>2),max(1,H>>2));blurB.setSize(max(1,W>>2),max(1,H>>2));
}
const project=v=>{const c=v.clone().project(camera);return c.set(c.x*.5+.5,c.y*.5+.5,c.z);};
const defaults={yaw:.525,pitch:.093,x:.045,y:2.20,z:0,size:5.93,cx:.5,cy:.51,lamp:0,q:1.01,time:0};
function setup(cfg){
  const {yaw,pitch,x,y,z,size,cx,cy,q,time,lamp}={...defaults,...cfg};
  pose(q);
  camera.fov=25;
  const angle=2*Math.tan(camera.fov*PI/360),radius=size/angle;
  const focus=V(x,y,z);
  camera.position.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(radius).add(focus);
  camera.lookAt(focus);camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=1-cx*2;
  camera.projectionMatrix.elements[9]=1-cy*2;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const u=uniforms;
  u.fov.value=angle; u.worldCam.value.copy(camera.matrixWorld);
  u.campos.value.copy(camera.position);u.clock.value=time;
  u.starCenter.value.set(cx,cy);
  u.floorpos.value.copy(project(V()));
  const axis=project(V(1.12,0,0)).sub(project(V(-1.12,0,0)));
  u.bias.value=clamp(axis.y/(axis.x*camera.aspect),-.23,.23)*Math.min(1,abs(axis.x*camera.aspect)*6);
  u.tilt.value=yaw;
  u.rotation.value=q;
  const closeup=ease(clamp((5.9-size)/3.35));
  u.rect.value.set(cx+(.037*sin(yaw)*closeup),cy+.068-.058*closeup+.046*closeup*(2.3-y),1.535/size*(1-.49*closeup),1.-.63*closeup);
  let weights=typeof lamp==='number'?[+(lamp===0),+(lamp===1),+(lamp===2)]:lamp;
  u.theme.value.fromArray(weights);
  for(const [i,key] of ['tone','gold','copper'].entries()){
    u[key].value.set(0,0,0);looks.forEach((v,j)=>u[key].value.addScaledVector(V(...v[i]),weights[j]));
  }
  sculpture.updateMatrixWorld(true);
  setSparks(time);
}
function screenPass(material,target){
  screenQuad.material=material;renderer.setRenderTarget(target);
  renderer.render(screen,ortho);
}
function draw(cfg={}){
  setup(cfg);
  renderer.setRenderTarget(subject);renderer.clear();renderer.render(scene,camera);
  screenPass(compose,stage);
  screenPass(highPass,half);
  const u=uniforms;
  u.source.value=half.texture;u.dir.value.set(2.42/W,0);
  screenPass(blur,blurB);
  u.source.value=blurB.texture;u.dir.value.set(0,2.42/H);
  screenPass(blur,blurA);
  u.source.value=blurA.texture;u.dir.value.set(6.4/W,0);screenPass(blur,blurB);
  u.source.value=blurB.texture;u.dir.value.set(0,6.4/H);screenPass(blur,blurA);
  screenPass(finish,null);
  renderer.render(sparks,camera);
}
return {resize,draw,faces,defaults,pose,setup,project,renderer,sculpture,groups,limbs,head,frame,crank,pedals,R,pitch,chain,rollers};
}
