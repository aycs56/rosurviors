"""Local progression rules; keep the preserved upstream files unchanged."""
def once(source, old, new):
    assert source.count(old) == 1, old[:120]
    return source.replace(old, new)


def patch_shared(source):
    source = once(source, 'class Mn{constructor(e){', 'class Mn{constructor(e){_(this,"localTargetCardCap",localCardTargetLimit());')
    source = once(source, 'targets:{base:1,max:4,int:!0}', 'targets:{base:1,max:15,int:!0}')
    source = once(source, 'function EU(t,e,a=KP(),o=1/0,s=null){', 'function EU(t,e,a=KP(),o=1/0,s=null,localTargetCount=false){')
    source = once(source, '(c==="targets"&&s!==null?Math.min(s,yu[c].max):yu[c].max)-e[c]', '(c==="count"&&localTargetCount?15:c==="targets"&&s!==null?Math.min(s,yu[c].max):yu[c].max)-e[c]')
    source = once(source, 'EU(m,p,e,s,this.targetCardCap())', 'EU(m,p,e,s,this.targetCardCap(),this.localTargetCardCap===15&&this.countUnit()==="objetivo")')
    source = once(source, 'LU=4,kw=4,DU=3,', 'LU=4,kw=15,DU=3,')
    source = once(source, 'targetCardCap(){return null}', 'targetCardCap(){return this.localTargetCardCap}')
    source = once(source, 'targetCardCap(){return this.cfg.targetCards??null}', 'targetCardCap(){return this.localTargetCardCap===15?15:this.cfg.targetCards??4}')
    source = once(source, '(this.countCardCap()??kw)*this.countStep:0}', '(this.localTargetCardCap===15?15:(this.countCardCap()??4)*this.countStep):0}')
    source = once(source, 'countLeft(){if(BU.includes(this.id))return 0;', 'countLeft(){if(BU.includes(this.id))return 0;if(this.localTargetCardCap===15&&this.countUnit()==="objetivo")return Math.max(0,15-this.up.count)/this.countStep;')
    source = once(source, '?kw-this.up.count/this.countStep', '?4-this.up.count/this.countStep')
    source = once(source, '{...f,rarity:Sw,amount:this.countStep}', '{...f,rarity:Sw,amount:this.localTargetCardCap===15?Math.min(this.countStep,d*this.countStep):this.countStep}')
    return source


def patch_main(source):
    # Settlement uses raw run totals. Multiplying only here preserves the
    # original in-run EXP, level penalties, party scaling and Job cap rules.
    source += '\nimport{localExperienceValues}from"./soul_linker-B1Cg7XXW.js";\n'
    source = once(source, 'const n=Math.round(e.baseExp),o=a.level;', 'const localXP=localExperienceValues(e.experience),n=Math.round(e.baseExp*localXP.base),o=a.level;')
    source = once(source, 'const i=a.promotion?0:Math.round(e.jobExp);', 'const i=a.promotion?0:Math.round(e.jobExp*localXP.job);')
    source = once(source, 'baseExp:X.charExp.base,jobExp:X.charExp.job,', 'baseExp:X.charExp.base,jobExp:X.charExp.job,experience:X.probabilities.experience,')
    source = once(source, 'baseExp:a.charExp.base,jobExp:a.charExp.job,', 'baseExp:a.charExp.base,jobExp:a.charExp.job,experience:a.experience,')
    # The recover/abandon path operates on the local saved run, not current rates.
    source = once(source, 'charExp:{base:i.base,job:i.job,level:i.level,exp:i.exp}', 'experience:this.probabilities.experience,charExp:{base:i.base,job:i.job,level:i.level,exp:i.exp}')
    return source
