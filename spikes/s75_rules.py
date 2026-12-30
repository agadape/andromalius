# S75: which release rule pays creators who stay, and can faked trades beat it? Uses the 44 real tokens of S74. Run: python -I spikes/s75_rules.py
import json, os
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'logs', 's74_pulse.json'), encoding='utf8'))
BASE = .25
def first(w, k):   # only the royalty of step 1 is held, later royalty is free at once
    later = sum(w[1:]); return min(sum(w), BASE * w[0] + (1 + k) * later)
def every(w, k, pace=True):   # every step is held the same way: a quarter at its end, the rest when newer royalty arrives
    held = earned = seen = paid = 0
    for i, x in enumerate(w, 1):
        free = min(held, k * x); held += (1 - BASE) * x - free; earned += BASE * x + free; seen += x
        paid = max(paid, min(earned, seen * min(i, 4) / 4) if pace else earned)
    return paid
shapes = {'all in step 1': [1, 0, 0, 0], 'waits, then all in step 2': [0, 1, 0, 0], 'even for 4 steps': [.25] * 4, 'even for 12 steps': [1 / 12] * 12, 'halves each step': [8 / 15, 4 / 15, 2 / 15, 1 / 15]}
print('PART OF THE ROYALTY PAID TO A CREATOR WHO STAYS, no objections')
for name, rule in (('held: step 1 only', first), ('held: every step', every)):
    for k in (.5, .75, 1, 1.5, 2):
        g = sorted(rule(r['week'], k) for r in R); n = len(g)
        print(f'  {name}, k={k}: 44 tokens median {g[n//2]:.0%}, over 60% {sum(x > .6 for x in g)}, under 30% {sum(x < .3 for x in g)} |', ', '.join(f'{s} {rule(w, k):.0%}' for s, w in shapes.items()))
print('\nFAKED TRADES, every step held: result of 1 BNB of faked royalty, for the best case of the creator')
print('share = part of the tax that is royalty; own = part of the supply the creator owns; rest of the tax goes to holders; 6% makers, 0.25% pool fee')
def fake(k, share, own, tax):
    spend = 1 / share + .0025 / (tax * share) - (1 / share - 1) * own
    return .94 * (BASE + k * (1 - own) + (1 - BASE) * own) - spend   # held money goes to holders in the end, so the creator values it at `own`
for k in (.5, .75, 1, 1.5, 2):
    print(f'  k={k}:', ' | '.join(f'share {s:.0%}: ' + ' '.join(f'{max(fake(k, s, o, t) for t in (.01, .03, .1)):+.2f}' for o in (0, .5, .9)) for s in (.5, .8, .9, 1)), ' (own 0, 50, 90%)')

# The rule that was built (TheCoil v3): measured in tax instead of royalty. A step frees a quarter of its own royalty plus held royalty, together never more than its tax.
def built(royalty, tax, pace=True):
    held = earned = seen = paid = left = quiet = 0
    for i, (x, t) in enumerate(zip(royalty, tax), 1):
        out = min(BASE * x + held, max(t, BASE * x)); quiet = quiet + 1 if t * 10 < held else 0; held += x - out; earned += out; seen += x
        if quiet == 4: left += held; held = quiet = 0
        paid = max(paid, min(earned, seen * min(i, 4) / 4) if pace else earned)
    return paid, held, left
print('\nTHE RULE THAT WAS BUILT, first four weeks, no objections. share = part of the tax that is royalty (our launch page uses 90%)')
for share in (.9, .5, .2):
    pay = lambda w: built(w, [x / .94 / share for x in w])[0]; g = sorted(pay(r['week']) for r in R); n = len(g)
    print(f'  share {share:.0%}: 44 tokens median {g[n//2]:.0%}, over 60% {sum(x > .6 for x in g)}, under 30% {sum(x < .3 for x in g)} |', ', '.join(f'{s} {pay(w):.0%}' for s, w in shapes.items()))
print('\nA DEAD TOKEN WHOSE CREATOR FAKES TRADES: launch royalty 100, then nothing real. Best result of all plans tried, compared with doing nothing.')
print('own = part of the supply the creator owns, who then also gets that part of everything holders receive. 0.25% pool fee')
import itertools
def result(plan, share, own, fee):
    tax = [100 / .94 / share] + list(plan) + [0] * 6; roy = [.94 * share * t for t in tax]; paid, held, left = built(roy, tax, False); spent = sum(plan)
    return paid + own * (left + held) + own * (1 - share) * spent - spent * (1 + fee)
for share in (1, .9, .5, .2):
    row = []
    for own in (0, .5, .9, 1):
        best = max((result(p, share, own, .0025 / .1) - result((0,) * 5, share, own, 0), p) for p in itertools.product((0, 3, 10, 30, 75, 150), repeat=5) if any(p)); row.append(f'own {own:.0%}: {best[0]:+.2f} with {best[1]}')
    print(f'  share {share:.0%}, 10% tax:', ' | '.join(row))
