const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("luminoSpeech",{
  synthesize:(text,voice)=>ipcRenderer.invoke("lumino:synthesize",text,voice)
});
