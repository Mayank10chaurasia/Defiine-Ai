type Point={x:number;y:number};
type Pose={x:number;y:number;side:number;down:number};

// Project landmarks onto local eye axes so camera roll and distance have less influence.
export function measurePose(points:Point[],width:number,height:number):Pose|null{
 if(points.length<478||width<=0||height<=0)return null;
 const p=(i:number)=>({x:points[i].x*width,y:points[i].y*height});
 const axis=(a:Point,b:Point,c:Point)=>{
  const dx=b.x-a.x,dy=b.y-a.y;
  return ((c.x-a.x)*dx+(c.y-a.y)*dy)/(dx*dx+dy*dy);
 };
 const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
 const eye=(left:number,right:number,top:number,bottom:number,iris:number)=>{
  const w=dist(p(left),p(right)),h=dist(p(top),p(bottom));
  if(w<14||h<3||h/w<.15)return null;
  const x=axis(p(left),p(right),p(iris)),y=axis(p(top),p(bottom),p(iris));
  if(x<.06||x>.94||y<-.05||y>1.05)return null;
  return {x,y};
 };
 const a=eye(33,133,159,145,468),b=eye(362,263,386,374,473);
 if(!a||!b||Math.abs(a.x-b.x)>.19||Math.abs(a.y-b.y)>.24)return null;
 const left=p(33),right=p(263);
 const center={x:(left.x+right.x)/2,y:(left.y+right.y)/2};
 if(dist(center,p(152))<45||dist(left,right)<65)return null;
 const pose={x:(a.x+b.x)/2,y:(a.y+b.y)/2,side:axis(left,right,p(1)),down:axis(center,p(152),p(1))};
 return Object.values(pose).every(Number.isFinite)?pose:null;
}

export class PoseCalibration{
 private frames:Pose[]=[];
 private baseline?:Pose;
 get ready(){return !!this.baseline}
 measure(p:Pose|null){
  if(!p){if(!this.baseline)this.frames=[];return null}
  if(!this.baseline){
   this.frames.push(p);
   if(this.frames.length<15)return null;
   const median=(k:keyof Pose)=>this.frames.map(f=>f[k]).sort((a,b)=>a-b)[7];
   const m={x:median('x'),y:median('y'),side:median('side'),down:median('down')};
   const stable=this.frames.filter(f=>Math.abs(f.x-m.x)<.06&&Math.abs(f.y-m.y)<.10&&Math.abs(f.side-m.side)<.05&&Math.abs(f.down-m.down)<.035);
   this.frames.shift();
   if(stable.length<12||Math.abs(m.side-.5)>.13||Math.abs(m.x-.5)>.16)return null;
   this.baseline=m;
   this.frames=[];
  }
  const base=this.baseline;
  return {calibrated:true,gaze_x:p.x-base.x,gaze_y:p.y-base.y,head_side:p.side-base.side,head_down:p.down-base.down};
 }
}