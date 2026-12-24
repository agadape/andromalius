# S45: plants one fault at a time in the contracts and checks that a test fails. Run in andromalius/contracts. Puts every file back.
import subprocess, tempfile, os
T = os.path.join(tempfile.gettempdir(), 'andromalius_faults')
S,C='src/TheSeal.sol','src/TheCoil.sol'
M=[(S,'r.end + ANSWER_TIME) revert WindowRunning','r.end) revert WindowRunning','leave after the window'),
(S,'if (r.state == State.Open && block.timestamp >= r.end) revert CloseFirst();','','join after the window'),
(S,'uint64 weight = wholeTokens > cap ? cap : wholeTokens;','uint64 weight = wholeTokens;','no 1% cap'),
(S,'counted < quorum || quorum == 0','quorum == 0','no quorum'),
(S,'FHE.checkSignatures(handles, clearVerdict, proof);','','no signature check'),
(S,'if (_toRemove.length != 0) revert RemoveFirst();','','ghost ballots counted'),
(S,'FHE.add(FHE.sub(_against, s.objects), objects)','FHE.add(_against, objects)','old ballot stays'),
(S,'OBJECT_BPS = 6000','OBJECT_BPS = 5000','wrong bar'),
(C,'if (block.timestamp < nextRequestAt) revert TooEarly();','','ask without limit'),
(C,'delays += 1;','','block forever'),
(C,'paid -= amount;','','failed payment counted as paid'),
(C,'if (pending != 0) revert RequestPending();\n        if (!abandoned)','if (!abandoned)','share during a vote')]
caught=0;n=0
for f,a,b,name in M:
    src=open(f,encoding='utf-8',newline='').read(); a2=a if a in src else a.replace('\n','\r\n')
    assert src.count(a2)==1,(name,src.count(a2)); n+=1
    try:
        open(f,'w',encoding='utf-8',newline='').write(src.replace(a2,b))
        r=subprocess.run(['forge','test','--no-match-contract','RewardsFork','--out',T + '/out','--cache-path',T + '/cache'],capture_output=True,text=True,encoding='utf-8',errors='replace')
    finally: open(f,'w',encoding='utf-8',newline='').write(src)
    fails=[l.split(']')[1].split('(')[0].strip() for l in r.stdout.splitlines() if l.startswith('[FAIL')]
    built='Compiler run failed' not in r.stdout+r.stderr
    ok=built and bool(fails); caught+=ok; print('CAUGHT' if ok else 'MISSED' if built else 'NO BUILD',name,'|',', '.join(dict.fromkeys(fails))[:150],flush=True)
print(caught,'of',n)
