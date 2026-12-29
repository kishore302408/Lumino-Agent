// Two strands of light, their wisps, orbital dust and out-of-focus foreground stars.
// Layout stays stable across resizes and context restoration.
export function makeField(){
  let n=17361;
  const rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
  const normal=()=>rand()+rand()+rand()+rand()-2;
  const data:number[]=[];
  const emit=(r:number,angle:number,offset:number,depth:number,
              width:number,gain:number,kind:number,hue:number)=>
    data.push(r,angle,offset,depth,width,gain,kind,hue);

  for(let i=0;i<1350;i++){
    const rare=rand()**8;
    emit(rand()-.5,rand()-.5,rand(),normal()*.4,3+rare*9,.29+rare*.67,-1,rand()*.65+.35);
  }
  for(let arm=0;arm<2;arm++){
    for(let i=0;i<10500;i++){
      const r=.018+rand()**.89*1.12;
      const strand=i%9;
      const loose=strand>5;
      const spread=loose ? .45:.033+.024*strand;
      const bend=Math.sin(r*7+strand*2.13+arm)*(.065+.027*strand);
      const twist=5.6*(1-Math.pow(r,.73))-.36+arm*Math.PI;
      const angle=twist+bend+(strand-3)*.066+normal()*spread+.14*Math.sin(5*r+arm);
      const z=normal()*(loose?1.15:.27)+.28*Math.cos(strand+r*6);
      const edge=Math.min(1,(1.14-r)*3.45);
      // Warm and cool clusters overlap in the nucleus, with white highlights.
      const warm=rand()<(arm ? .2:.86);
      const color=rand()<.14 ? .95:warm?rand()*.5:.5+rand()*.5;
      const strength=edge*(.5+.5*rand())*(loose ? .69:1);
      const rad=Math.max(.008,r+normal()*(loose ? .13:.016));
      const rare=rand()**7;
      if(i<575){
        emit(rad,angle,strand,z,32+rand()*76,.036*strength*Math.min(1,r*6+.25),1,color);
      }else if(i<765){
        emit(rad,angle,strand,z*1.8,9+rand()**2*38,strength*(.07+.33*rand()),2,color);
      }else if(i<805){
        emit(rad,angle,strand,z,16+rand()**3*28,strength*1.42,3,color);
      }else{
        emit(rad,angle,strand,z,3.5+rare*10,.9*strength*(.42+rare*1.25),0,color);
      }
    }
  }
  // Sparse peripheral light keeps the full viewport alive beyond the spiral.
  for(let i=0;i<1600;i++){
    const foreground=i<52;
    emit(.2+rand()*1.5,rand()*Math.PI*2,rand()*7,normal()*1.6,
      foreground?16+rand()*48:4+rand()**5*14,foreground ? .06+rand()*.12:.15+rand()*.6,
      foreground?2:0,rand());
  }
  emit(0,0,0,0,.71,.22,4,.37);
  emit(0,0,0,0,.19,.61,4,.8);
  return new Float32Array(data);
}

