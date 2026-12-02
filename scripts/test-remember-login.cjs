// Browser-storage privacy and credential-manager contract; disposable credentials only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../tools/access-login/remember.js'), 'utf8');
const key = 'yao-ro:remember:player';
const fixture = {enabled:true, username:'qa_remember'};
function field(value='') {
  return {value, checked:false, handlers:{}, addEventListener(name, callback) {this.handlers[name]=callback;}};
}
function harness({saved=null, get, store, supported=true, storageBlocked=false, initialUsername=''}={}) {
  const data=new Map(saved ? [[key,JSON.stringify(saved)]] : []), calls={get:[],store:[]};
  const username=field(initialUsername), password=field(), checkbox=field();
  const context={setTimeout,clearTimeout,isSecureContext:true,
    localStorage:{getItem:k=>{if(storageBlocked)throw Error('blocked');return data.get(k)??null;},
      setItem:(k,v)=>{if(storageBlocked)throw Error('blocked');data.set(k,v);},removeItem:k=>data.delete(k)},
    navigator:{credentials:{get:o=>{calls.get.push(o);return get?get():Promise.resolve(null);},
      store:c=>{calls.store.push(c);return store?store():Promise.resolve();}}}};
  if(supported)context.PasswordCredential=class {constructor(o){Object.assign(this,o);this.type='password';}};
  context.window=context;vm.createContext(context);vm.runInContext(source,context);
  const remembered=context.createRememberedLogin({scope:'player',username,password,checkbox});
  return {remembered,username,password,checkbox,data,calls};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  let h=harness();await h.remembered.save('qa_remember','TestOnlyPassword42!');
  assert.equal(h.calls.store.length,0);assert.equal(h.data.size,0);
  h.checkbox.checked=true;await h.remembered.save('qa_remember','TestOnlyPassword42!');
  assert.deepEqual(JSON.parse(h.data.get(key)),fixture);
  assert(![...h.data.values()].some(v=>v.includes('TestOnlyPassword42!')));
  assert.equal(h.calls.store.length,1);
  h.checkbox.checked=false;h.checkbox.handlers.change();assert.equal(h.data.size,0);

  h=harness({saved:fixture,get:()=>Promise.resolve({type:'password',id:'qa_remember',password:'SavedTestPassword42!'})});
  await tick();assert(h.checkbox.checked);assert.equal(h.password.value,'SavedTestPassword42!');
  assert.equal(h.calls.get[0].mediation,'silent');assert.equal(h.calls.store.length,0);

  h=harness({saved:fixture,initialUsername:'different_account',get:()=>Promise.resolve({type:'password',id:'qa_remember',password:'SavedTestPassword42!'})});
  await tick();assert.equal(h.username.value,'different_account');assert.equal(h.password.value,'');

  let resolveCredential;
  h=harness({saved:fixture,get:()=>new Promise(r=>{resolveCredential=r;})});
  h.password.value='UserTypedNow42!';h.password.handlers.input();
  resolveCredential({type:'password',id:'qa_remember',password:'OldPassword42!'});await tick();
  assert.equal(h.password.value,'UserTypedNow42!');

  h=harness({saved:fixture,get:()=>new Promise(r=>{resolveCredential=r;})});
  h.checkbox.checked=false;h.checkbox.handlers.change();
  resolveCredential({type:'password',id:'qa_remember',password:'OldPassword42!'});await tick();
  assert.equal(h.password.value,'');assert.equal(h.data.size,0);

  h=harness({store:()=>Promise.reject(Error('Password manager disabled'))});
  h.checkbox.checked=true;await h.remembered.save('qa_remember','TestOnlyPassword42!');assert(h.data.has(key));
  h=harness({supported:false});h.checkbox.checked=true;await h.remembered.save('qa_remember','TestOnlyPassword42!');
  assert.equal(h.calls.store.length,0);assert(h.data.has(key));
  h=harness({storageBlocked:true});h.checkbox.checked=true;await h.remembered.save('qa_remember','TestOnlyPassword42!');
  assert.equal(h.calls.store.length,1);
  h=harness({store:()=>new Promise(()=>{})});h.checkbox.checked=true;
  const began=Date.now();await h.remembered.save('qa_remember','TestOnlyPassword42!');assert(Date.now()-began<5000);
  // The password saved after a delayed login response must match the submitted one.
  const elements={'player-name':field('qa_remember'),'player-password':field('SubmittedTestPassword42!'),
    'player-error':field(),'player-remember':field()};
  const button={disabled:false},form={handlers:{},querySelector:()=>button,
    addEventListener:(event,callback)=>{form.handlers[event]=callback;},setAttribute(){},removeAttribute(){}};
  elements['player-form']=form;
  const savedCredentials=[];let submitted,finishLogin;
  const loginContext={document:{getElementById:id=>elements[id],querySelector:()=>field()},
    createRememberedLogin:()=>({save:async(name,password)=>{savedCredentials.push({name,password});}}),
    fetch:async(url,options)=>{submitted=JSON.parse(options.body);return new Promise(resolve=>{finishLogin=resolve;});},
    location:{replace(){}},setTimeout,clearTimeout};
  vm.createContext(loginContext);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../tools/access-login/login.js'),'utf8'),loginContext);
  const pending=form.handlers.submit({preventDefault(){}});
  elements['player-password'].value='EditedButNotVerified42!';
  finishLogin({ok:true,json:async()=>({ok:true})});await pending;
  assert.equal(savedCredentials[0].password,submitted.password);
  console.log('Remember-login: 11 privacy, restore, race and browser-failure scenarios passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
