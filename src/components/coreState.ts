export type Phase="idle"|"listening"|"thinking"|"speaking";
export const labels:Record<Phase,string>={
 idle:"NEURAL_ACTIVE",listening:"LISTENING",thinking:"THINKING",speaking:"SPEAKING",
};

export function coreState(workspace:Phase,busy:boolean):Phase{
 if(workspace==="speaking")return "speaking";
 if(busy||workspace==="thinking")return "thinking";
 return workspace;
}

export function voiceState(listening:boolean,busy:boolean,speaking:boolean):Phase{
 return speaking?"speaking":busy?"thinking":listening?"listening":"idle";
}

export function signalLevel(samples:Uint8Array):number{
 let power=0;
 for(const sample of samples)power+=((sample-128)/128)**2;
 return Math.min(1,Math.sqrt(power/Math.max(1,samples.length))*5.5);
}

export function envelope(before:number,target:number,seconds:number){
 const value=Math.min(1,Math.max(0,target));
 return before+(value-before)*(1-Math.exp(-seconds/(value>before?.045:.17)));
}

