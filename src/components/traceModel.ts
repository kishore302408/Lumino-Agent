// Only timing, counts and fixed UI labels go into this transient client trace.
// No prompt, memory text, model-internal reasoning or output is retained here.
export const stages=[
  "PARSING_INTENT","QUERYING_VECTOR_MEMORY","EXECUTING_TOOL_CALLS","SYNTHESIZING_OUTPUT"
] as const;
export type Lane="auto"|"web"|"chat"|"voice";
type Result="running"|"complete"|"failed"|"stopped";
export type Snapshot={
  id:number; lane:Lane; starts:number[]; end:number|null; result:Result;
  memories:number|null; sources:number|null; characters:number; chunks:number;
};

export function metrics(trace:Snapshot,now:number){
  const stop=trace.end??now;
  const elapsed=Math.max(0,stop-trace.starts[0]);
  const durations=trace.starts.map((t,i)=>Math.max(0,(trace.starts[i+1]??stop)-t));
  // The endpoint does not guarantee usage frames. Report approximate text
  // throughput over the whole request, including time to first output.
  const rate=elapsed>0?trace.characters*250/elapsed:0;
  return {elapsed,durations,rate};
}
export function ms(value:number){
  if(value<1)return "<1 ms";
  return Math.round(value)+" ms";
}

export class TraceStore {
  private listeners=new Set<()=>void>();
  private snapshot:Snapshot|null=null;
  private serial=0;
  constructor(private clock:()=>number=()=>performance.now()){}
  subscribe=(listener:()=>void)=>{
    this.listeners.add(listener);
    return ()=>{this.listeners.delete(listener)};
  };
  read=()=>this.snapshot;
  private publish(next:Snapshot|null){
    this.snapshot=next;
    for(const listener of this.listeners)listener();
  }
  reset(){
    if(this.snapshot?.result!=="running")this.publish(null);
  }
  begin(lane:Lane){
    const id=++this.serial;
    let data:Snapshot={id,lane,starts:[this.clock()],end:null,result:"running",
      memories:null,sources:null,characters:0,chunks:0};
    this.publish(data);
    const update=(patch:Partial<Snapshot>)=>{
      if(this.snapshot?.id!==id||data.result!=="running")return;
      data={...data,...patch};
      this.publish(data);
    };
    const advance=(index:number)=>{
      if(data.starts.length!==index)return;
      update({starts:[...data.starts,this.clock()]});
    };
    return {
      memory:()=>advance(1),
      dispatch:(memories:number|null)=>{
        update({memories});advance(2);
      },
      evidence:(sources:number)=>update({sources}),
      output:(characters:number)=>{
        if(!characters)return;
        advance(3);
        update({characters:data.characters+characters,chunks:data.chunks+1});
      },
      finish:(result:Exclude<Result,"running">)=>{
        update({end:this.clock(),result});
      }
    };
  }
}

