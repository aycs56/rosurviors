"""Enable compatible second-job affixes without changing legacy run RNG."""


def patch_shared(source):
    def change(old, new):
        nonlocal source
        assert source.count(old) == 1, old
        source = source.replace(old, new)

    # Keep the initial caller's eligibility through all fallback recursion.
    # An unrelated first-job drop must retain its original first-job-only pool.
    change('function Fw(t,e,a){var n;const o=e>=S8,',
           'function Fw(t,e,a,second=!1){var n;if(second){const jobs=new Set(t);if(a)for(const r of t)if(w8[r]?.includes(a))jobs.add($n(r).base);return [...jobs]}const o=e>=S8,')
    change('function nk(t,e,a){var d;', 'function nk(t,e,a,second=!1){var d;')
    change('n=Fw(o,a,s);', 'n=Fw(o,a,s,second);')
    change('r=Fw(Bw(t),a,s),', 'r=Fw(Bw(t),a,s,second),')
    change('function ay(t,e,a){const o=(Xo==null?void 0:Xo.damaging(nk(t,e,a)))',
           'function ay(t,e,a,second=!!localSecondAffixVersion()&&(!e||!!$n(e).base)){const o=(Xo==null?void 0:Xo.damaging(nk(t,e,a,second)))')
    assert source.count('ay(t,void 0,a)') == 2
    source = source.replace('ay(t,void 0,a)', 'ay(t,void 0,a,second)')
    change('function E8(t,e,a){const o=ay(t,a,e),', 'function E8(t,e,a,second){const o=ay(t,a,e,second),')
    change('function BJ(t,e=1,a=0,o){', 'function BJ(t,e=1,a=0,o,second){')
    change('const l=E8(a,e,o);', 'const l=E8(a,e,o,second);')
    return source


def patch_main(source):
    # New clients announce support on both new tower runs and resumes.
    old='JSON.stringify({t:"start",'
    assert source.count(old) == 1
    source=source.replace(old,'JSON.stringify({t:"start",secondAffixRules:1,')
    old='JSON.stringify({t:"resume",'
    assert source.count(old) == 2
    return source.replace(old,'JSON.stringify({t:"resume",secondAffixRules:1,')
