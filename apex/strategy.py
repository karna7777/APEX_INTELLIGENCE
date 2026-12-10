"""Unconstrained single-driver scenarios, with stops after a completed lap."""
import numpy as np


def compare(pace, laps, wear, gain, pit, noise, seed=42):
    if not isinstance(laps,int) or not 2<=laps<=80 or not np.isfinite([pace,wear,gain,pit,noise]).all():
        raise ValueError("Invalid horizon or timing")
    if min(wear,gain,pit,noise)<0 or pace<=gain:
        raise ValueError("Invalid scenario assumptions")
    rng = np.random.default_rng(seed)
    # Paired pace shocks across alternatives. One shared stint offset plus lap noise.
    common = noise*(laps*rng.normal(size=5000)+rng.normal(size=5000)*np.sqrt(laps))/np.sqrt(2)
    pit_error = rng.normal(size=5000)*noise
    def total(n):
        return n*pace+wear*n*(n-1)/2
    base = total(laps)
    rows = []
    for stop in range(laps):
        remaining = laps-stop
        expected = total(stop)+total(remaining)-gain*remaining+pit if stop else base
        delta = expected-base+(pit_error if stop else np.zeros_like(common))
        draws = base+common+delta
        rows.append(dict(after=stop,seconds=expected,mean=float(draws.mean()),
                         p10=float(np.quantile(draws,.1)),p90=float(np.quantile(draws,.9)),
                         delta=expected-base,plus_two_pit=expected-base+(2 if stop else 0),
                         faster=float((delta<0).mean())))
    return dict(scope="Assumed wear and fresh-tyre gain. Unconstrained scenarios, no legality or causal claims.",
                seed=seed,draws=5000,best=min(rows,key=lambda x:x["seconds"])["after"],rows=rows)
