import {memo} from "react";

// A bounded lexical pass on fenced code. React escapes all text, including markup.
const keywords=new Set(("as async await break case catch class const continue def default do else elif enum export extends false finally for from function if import in int interface is lambda let new None null of pass private public raise return static struct switch this throw true try type typedef undefined var void while with yield False True and or not select where order by join insert into values update set").split(" "));
const token=/(?:\/\/|#)[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60[^\x60]*\x60|\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?)\b|[a-zA-Z_$][\w$]*/g;

export const CodeCard=memo(function CodeCard({code,language}:{code:string;language?:string}){
  const parts:React.ReactNode[]=[];
  let start=0;
  if(code.length<=24000){
    for(const match of code.matchAll(token)){
      const value=match[0], index=match.index!;
      const end=index+value.length;
      const kind=/^[#/]/.test(value)?"comment":/^["'\x60]/.test(value)?"literal":
        /^\d/.test(value)?"number":keywords.has(value)||keywords.has(value.toLowerCase())?"keyword":
        code[end]==="("?"function":null;
      if(!kind)continue;
      parts.push(code.slice(start,index),<span className={"syntax-"+kind} key={index}>{value}</span>);
      start=end;
    }
  }
  parts.push(code.slice(start));
  return <div className="code-card">
    <div>{language?.slice(0,36)||"Code"}</div>
    <pre><code>{parts}</code></pre>
  </div>;
});

