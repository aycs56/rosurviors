// Canonical E / E1 uses the same controls as the product, with in-memory sample data only.
const signedIn=true;
let previewXP={ok:true,version:0,values:{base:1,job:1},defaults:{base:1,job:1},updatedBy:null,updatedAt:null};
async function api(path,body){if(path==='experience/save')previewXP={...previewXP,version:previewXP.version+1,values:{...body.values},updatedBy:'預覽管理員',updatedAt:new Date().toISOString()};return structuredClone(previewXP);}
window.addEventListener('DOMContentLoaded',()=>{if(location.hash==='#experience')loadExperience();});
window.addEventListener('hashchange',()=>{if(location.hash==='#experience')loadExperience();});
