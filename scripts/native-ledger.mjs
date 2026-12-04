// Minimal non-rendering host for the original build's pure game rules.
globalThis.window=globalThis;
globalThis.addEventListener=()=>{};globalThis.removeEventListener=()=>{};
globalThis.dispatchEvent=()=>true;
globalThis.setInterval=()=>0;
globalThis.matchMedia=()=>({matches:false,addEventListener(){}});
globalThis.localStorage={getItem(){return null},setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={
  createElement:()=>({relList:{supports:()=>true},style:{},getContext:()=>null,addEventListener(){}}),
  documentElement:{style:{}},querySelectorAll:()=>[],addEventListener(){},hasFocus:()=>true,
  body:{classList:{contains:()=>false},addEventListener(){},append(){}},
  getElementById:()=>null,querySelector:()=>null,
};
globalThis.location={href:'http://localhost/',hostname:'localhost',search:'',origin:'http://localhost'};
Object.defineProperty(globalThis,'navigator',{value:{userAgent:'node',platform:'Linux',hardwareConcurrency:2},configurable:true});
try {
  const chunks=[];for await(const c of process.stdin)chunks.push(c);
  const {doc,body,run,mail}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const {pathToFileURL}=await import('node:url');
  const m=await import(process.env.COFFEE_ENGINE_PATH?pathToFileURL(process.env.COFFEE_ENGINE_PATH).href:'../native-engine.mjs');
  const {readFileSync}=await import('node:fs');
  const manifest=JSON.parse(readFileSync(new URL('../client/assets/manifest.json',import.meta.url),'utf8'));
  m.nativeSetManifest(manifest);
  let result;
  if(mail){
    result=m.nativeMail(doc,mail,manifest);
  }else result=m.nativeTransaction(doc,body,run);
  // On Linux a pipe write is asynchronous; exiting early truncates large saves.
  await new Promise((resolve,reject)=>process.stdout.write(JSON.stringify(result),error=>error?reject(error):resolve()));
  process.exit(0);
}catch(e){
  process.stderr.write(['bad','missing','unsupported','mailFull'].includes(e.message)?e.message:'native');
  process.exit(1);
}
