'use strict';
// Shared by the real composer and its design preview. All text is rendered as text.
function createItemTooltip({root, requestFor, load}) {
  const tip=document.createElement('div');
  tip.id='mail-item-tooltip';tip.className='mail-item-tooltip';tip.setAttribute('popover','manual');
  tip.setAttribute('role','tooltip');root.append(tip);
  let active=null,sequence=0,openTimer,closeTimer;
  const cache=new Map();
  const visible=()=>tip.matches(':popover-open');
  function hide(){clearTimeout(openTimer);clearTimeout(closeTimer);sequence++;if(active)active.removeAttribute('aria-describedby');active=null;if(visible())tip.hidePopover();}
  function position(){
    if(!active?.isConnected)return hide();
    tip.style.maxHeight='';
    const a=active.getBoundingClientRect();let b=tip.getBoundingClientRect(),y=a.top;
    const right=a.right+12+b.width<=innerWidth-12,left=a.left-12-b.width>=12;
    const x=right?a.right+12:left?a.left-b.width-12:Math.max(12,Math.min(a.left,innerWidth-b.width-12));
    if(!right&&!left){
      const below=innerHeight-a.bottom-24,above=a.top-24;
      tip.style.maxHeight=Math.max(40,Math.max(below,above))+'px';b=tip.getBoundingClientRect();
      y=below>=above?a.bottom+12:a.top-b.height-12;
    }
    tip.style.left=Math.max(12,Math.min(x,innerWidth-b.width-12))+'px';
    tip.style.top=Math.max(12,Math.min(y,innerHeight-b.height-12))+'px';
  }
  function line(tag,text,cls=''){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;tip.append(e);}
  function render(data){
    tip.replaceChildren();line('h3',data.name);if(data.subtitle)line('p',data.subtitle,'tip-meta');
    for(const text of data.description||[])line('p',text,'tip-description');
    if(data.stats?.length){const list=document.createElement('ul');list.className='tip-stats';for(const text of data.stats){const li=document.createElement('li');li.textContent=text;list.append(li);}tip.append(list);}
    for(const text of data.notes||[])line('p',text,'tip-note');
    if(!visible())tip.showPopover();position();
  }
  async function show(trigger){
    clearTimeout(openTimer);clearTimeout(closeTimer);
    if(active===trigger&&visible())return;
    hide();active=trigger;const ticket=++sequence,request=requestFor(trigger);if(!request)return hide();
    trigger.setAttribute('aria-describedby',tip.id);
    render({name:request.name,notes:['載入道具說明中…']});
    const key=JSON.stringify(request.entry);
    try{
      let pending=cache.get(key);
      if(!pending){pending=Promise.resolve().then(()=>load(request.entry));cache.set(key,pending);if(cache.size>128)cache.delete(cache.keys().next().value);pending.catch(()=>cache.delete(key));}
      const data=await pending;
      if(ticket===sequence&&active===trigger&&root.open)render(data);
    }catch(error){if(ticket===sequence&&active===trigger&&root.open)render({name:request.name,notes:['暫時無法載入道具說明，請移開後重試。']});}
  }
  const triggerFor=target=>target.closest?.('[data-item-info]');
  root.addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const trigger=triggerFor(event.target);if(!trigger)return;clearTimeout(closeTimer);clearTimeout(openTimer);openTimer=setTimeout(()=>show(trigger),180);});
  root.addEventListener('pointerout',event=>{if(!triggerFor(event.target))return;const next=event.relatedTarget;if(active?.contains(next)||tip.contains(next))return;clearTimeout(openTimer);closeTimer=setTimeout(hide,150);});
  tip.addEventListener('pointerenter',()=>clearTimeout(closeTimer));
  tip.addEventListener('pointerleave',event=>{if(active?.contains(event.relatedTarget))return;closeTimer=setTimeout(hide,150);});
  root.addEventListener('focusin',event=>{const trigger=triggerFor(event.target);if(trigger?.matches(':focus-visible'))show(trigger);});
  root.addEventListener('focusout',event=>{if(triggerFor(event.target)&&!tip.contains(event.relatedTarget))hide();});
  root.addEventListener('click',event=>{const trigger=triggerFor(event.target);if(!trigger)return;event.preventDefault();event.stopPropagation();if(active===trigger&&visible())hide();else show(trigger);});
  document.addEventListener('pointerdown',event=>{if(active&&!active.contains(event.target)&&!tip.contains(event.target))hide();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&visible()){event.preventDefault();event.stopImmediatePropagation();hide();}},true);
  root.addEventListener('scroll',event=>{if(!tip.contains(event.target))hide();},true);
  root.addEventListener('input',hide);root.addEventListener('change',hide);root.addEventListener('close',hide);
  window.addEventListener('resize',hide);
  return {hide};
}
