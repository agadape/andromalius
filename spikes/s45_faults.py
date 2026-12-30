# S45 and S75: plants one fault at a time in a copy of the contracts and checks that a test fails. The project itself is not touched.
# Run anywhere: python spikes/s45_faults.py
import subprocess, tempfile, os, re, shutil, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'andromalius', 'contracts').replace('\\', '/')
S, C = 'src/TheSeal.sol', 'src/TheCoil.sol'
M = [(S,'r.end + ANSWER_TIME) revert WindowRunning','r.end) revert WindowRunning','leave after the window'),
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
(C,'if (!abandoned && pending == 0 && block','if (!abandoned && block','declared gone during a vote'),
(C,'uint128 own = b.stepRoyalty / 4;','uint128 own = b.stepRoyalty;','nothing held, the old hole'),
(C,'b.stepTax > own ? b.stepTax - own : 0','b.stepTax','a step frees more than its tax'),
(C,'if (old > before) old = before;','','frees more than is held'),
(C,'quiet += current - b.step - 1;','','silent steps not counted'),
(C,'* PULSE < before','< before / 100','dust keeps a dead token alive'),
(C,'if (quiet >= QUIET_STEPS)','if (quiet > QUIET_STEPS)','one quiet step too many'),
(C,'            b.held = 0;\n','','the same money for creator and holders'),
(C,'if (most > b.earned) most = b.earned;','','schedule only, the hole of version 2.1'),
(C,'uint256 most = uint256(b.received) * (b.step > STEPS ? STEPS : b.step) / STEPS;','uint256 most = b.earned;','no limit per step'),
(C,'if (msg.sender != _taxVaultInitializer) revert OnlyRoyalty();','','anybody can fake royalty'),
(C,'uint128 total = b.taxSeen + amount;','uint128 total = b.taxSeen;','broken tax counter frees nothing'),
(C,'        b.taxSeen = total;\n','','old tax counts again at every payment'),
(C,'if (abandoned || current == b.step)','if (current == b.step)','ten parts start over'),
(C,'if (!abandoned) b.forHolders -= uint128(amount);','','holders part shared twice'),
(C,'b.held = 0;\n            b.dripsLeft = DRIPS;','b.held = 0;','ten parts only once'),
(C,'block.timestamp < nextDripAt','false','all parts at once')]
top = tempfile.mkdtemp(prefix='andromalius_faults_')
def copy(name):
    d = os.path.join(top, name); os.mkdir(d)
    for x in ('out', 'cache'): # what the clean copy has built already
        if name != 'clean': shutil.copytree(f'{top}/clean/{x}', f'{d}/{x}')
    for x in ('src', 'test'): shutil.copytree(f'{ROOT}/{x}', f'{d}/{x}')
    toml = open(f'{ROOT}/foundry.toml', encoding='utf-8').read().replace('=node_modules/', f'={ROOT}/node_modules/').replace('=lib/', f'={ROOT}/lib/').replace('"lib/forge-fhevm/:', f'"{ROOT}/lib/forge-fhevm/:').replace('"node_modules/oz5', f'"{ROOT}/node_modules/oz5').replace('libs = ["lib", "node_modules"]', f'libs = ["{ROOT}/lib", "{ROOT}/node_modules"]\nallow_paths = ["{ROOT}"]')
    open(f'{d}/foundry.toml', 'w', encoding='utf-8').write(toml); return d
def run(d):
    r = subprocess.run(['forge', 'test', '--root', d, '--no-match-contract', 'RewardsFork'], capture_output=True, text=True, encoding='utf-8', errors='replace'); out = r.stdout + r.stderr
    return 'tests passed' in out, [re.findall(r'\] (test\w+)\(', l)[-1] for l in r.stdout.splitlines() if l.startswith('[FAIL') and re.search(r'\] test\w+\(', l)], out
def one(i):
    f, a, b, name = M[i]; d = copy(str(i)); p = f'{d}/{f}'; src = open(p, encoding='utf-8', newline='').read().replace('\r\n', '\n')
    if src.count(a) != 1: return False, f'NOT PLACED ({src.count(a)} times) {name}'
    open(p, 'w', encoding='utf-8', newline='').write(src.replace(a, b)); built, fails, _ = run(d)
    return built and bool(fails), ('CAUGHT' if built and fails else 'MISSED' if built else 'NO BUILD') + f' {name} | ' + ', '.join(dict.fromkeys(fails))[:150]
built, fails, out = run(copy('clean'))
if not built or fails: sys.exit('the tests must pass before a fault is planted\n' + out[-1500:])
with ThreadPoolExecutor(6) as pool: results = list(pool.map(one, range(len(M))))
for _, line in results: print(line)
print(sum(ok for ok, _ in results), 'of', len(M)); shutil.rmtree(top, ignore_errors=True)
