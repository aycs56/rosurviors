let localPetPurchaseBusy=false;
async function localBuyPetAccessory(id){
  if(localPetPurchaseBusy)return false;
  localPetPurchaseBusy=true;
  try{
    if(en()){
      const session=se;
      for(let attempt=0;attempt<2;attempt++){
        await Ys(true);
        if(se!==session||Xw)throw Error('save');
        if(K4())break;
      }
      if(!K4())throw Error('save');
    }
    if(Ho()<Wn||!N_(id))return false;
    Lw(-Wn);
    return true;
  }finally{localPetPurchaseBusy=false;}
}
// End pet accessory purchase
