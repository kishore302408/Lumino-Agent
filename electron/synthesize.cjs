// Keep speech in memory. The PowerShell program is constant. Only JSON data
// travels over stdin, including for voices or text containing special characters.
const {spawn} = require("node:child_process");
const path = require("node:path");
const program = `
$ErrorActionPreference='Stop'
$inputData=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())) | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
$buffer=New-Object IO.MemoryStream
try {
  if($inputData.voice){
    $match=$speaker.GetInstalledVoices() | Where-Object {
      $name=$_.VoiceInfo.Name -replace ' Desktop$',''
      $_.Enabled -and $inputData.voice.StartsWith($name,[StringComparison]::OrdinalIgnoreCase)
    } | Select-Object -First 1
    if(!$match){exit 2}
    $speaker.SelectVoice($match.VoiceInfo.Name)
  }
  $speaker.SetOutputToWaveStream($buffer)
  $speaker.Speak([string]$inputData.text)
  $speaker.SetOutputToNull()
  $bytes=$buffer.ToArray()
  $output=[Console]::OpenStandardOutput()
  $output.Write($bytes,0,$bytes.Length)
  $output.Flush()
} finally {
  $buffer.Dispose()
  $speaker.Dispose()
}`;

module.exports=function synthesize(text,voice){
  return new Promise(resolve=>{
    const exe=path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
    const proc=spawn(exe,["-NoProfile","-NonInteractive","-Command",program],{
      stdio:["pipe","pipe","ignore"],windowsHide:true,timeout:12000
    });
    let length=0;
    const chunks=[];
    proc.once("error",()=>resolve(null));
    proc.stdin.once("error",()=>resolve(null));
    proc.stdout.on("data",data=>{
      length+=data.length;
      if(length>16000000){proc.kill();return}
      chunks.push(data);
    });
    proc.once("close",code=>{
      if(code!==0 || length<45 || length>16000000)return resolve(null);
      const wav=Buffer.concat(chunks);
      resolve(wav.toString("ascii",0,4)==="RIFF" ? wav : null);
    });
    proc.stdin.end(Buffer.from(JSON.stringify({text,voice})).toString("base64"));
  });
};


