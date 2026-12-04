"""Narrow fixes to the preserved tower dialog and account transaction boundary."""
def patch_main(source):
    def replace(old,new):
        nonlocal source
        assert source.count(old)==1,old
        source=source.replace(old,new)
    for old,new in (
        ('function e1(a){return et("GET",`endless?char=${encodeURIComponent(a)}`)}','function e1(a){return localTowerRequest("GET",`endless?char=${encodeURIComponent(a)}`)}'),
        ('function sB(a,e){return et("POST","endless/upgrade",{char:a,id:e})}','function sB(a,e){return localTowerRequest("POST","endless/upgrade",{char:a,id:e})}'),
        ('function nB(a){return et("POST","endless/floors/reset",{char:a})}','function nB(a){return localTowerRequest("POST","endless/floors/reset",{char:a})}'),
        ('function oB(a,e){return et("POST","endless/skills",{char:a,skills:e})}','function oB(a,e){return localTowerRequest("POST","endless/skills",{char:a,skills:e})}'),
        ('function p9(a,e){if(!it(a))return;let s="tower",n="",o=null;', 'function p9(a,e){if(!it(a))return;let localTowerBusy=false;let s="tower",n="",o=null;'),
        ('O.onclick=async()=>{const G=O.dataset.skill;', 'O.onclick=async()=>{if(localTowerBusy)return;const G=O.dataset.skill;'),
        ('if(j.includes(G))return;let L=N.filter', 'if(j.includes(G))return;localTowerBusy=true;let L=N.filter'),
        ('try{o.progress=(await oB(a,L)).progress}catch{return}else Lu(a,B=>B.skills=L);H.ui("ef_blessing",.25),C()', 'try{o.progress=(await oB(a,L)).progress}catch(error){Re(d("Habilidades"),La(Zs(error)),[{label:d("Cerrar")}]);return}finally{localTowerBusy=false}else{Lu(a,B=>B.skills=L);localTowerBusy=false}H.ui("ef_blessing",.25),C()'),
        ('try{o.progress=(await sB(a,G.id)).progress,L=!0}catch{L=!1}', 'try{o.progress=(await sB(a,G.id)).progress,L=!0}catch(error){n=La(Zs(error));L=!1}'),
    ):replace(old,new)
    replace('h9=new Set(["taekwon"])','h9=new Set([])')
    replace('async function $B(a){return(await an({op:"towerReset",char:a})).progress}','async function $B(a){return(await localTowerRequest("POST","op",{op:"towerReset",char:a})).progress}')
    assert source.count('secondAffixRules:1,token:')==3
    source=source.replace('secondAffixRules:1,token:','secondAffixRules:1,towerRules:1,token:')
    # Preserve old receipts while displaying the synchronous settlement status.
    assert source.count('p==="pending"')==3
    source=source.replace('p==="pending"','(p==="verified"||p==="pending")')
    replace('d("Partida registrada: el servidor la comprobará a lo largo del día. Los puntos y el ladder se apuntan al comprobarla.")','"本次挑戰已驗證，塔點數與排行榜已更新。"')
    replace('d("Cuenta la mejor partida de cada personaje: la puntuación más alta y, a igualdad, el piso más alto superado. Solo partidas comprobadas por el servidor (las comprueba a lo largo del día). Las temporadas son por mes (hora UTC).")','"計入每個角色的最佳一局：分數最高者，同分時以通過樓層最高者為準。僅計入已通過伺服器驗證的遊戲。賽季每月一期（UTC）。"')
    source+='''
let localTowerQueue=Promise.resolve();
async function localTowerRequest(method,path,body){
  if(!se)throw new Error(d("No se pudo conectar con el servidor."));
  const session=se;
  const task=localTowerQueue.then(async()=>{
    if(se!==session||Xw)throw new Error(d("No se pudo conectar con el servidor."));
    for(let attempt=0;attempt<2;attempt++){
      await Ys(true);
      if(se!==session||Xw)throw new Error(d("No se pudo conectar con el servidor."));
      if(K4())break;
    }
    if(!K4())throw new Error(d("No se pudo conectar con el servidor."));
    let reply=await et(method,path,body);
    if(se!==session)throw new Error(d("No se pudo conectar con el servidor."));
    if(reply.rev<Wt(session.id).rev){
      reply={...reply,...await et("GET",method==="GET"?path:`endless?char=${encodeURIComponent(body.char)}`)};
      if(se!==session||reply.rev<Wt(session.id).rev)throw new Error(d("No se pudo conectar con el servidor."));
    }
    Qo(session.id,reply.rev,reply.doc);
    if(reply.trade)ni=reply.trade;
    return reply;
  });
  localTowerQueue=task.catch(()=>{});
  return task;
}
'''
    return source
