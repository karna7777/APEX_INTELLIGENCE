"""Retrospective screening of target laps. Never use these labels as inputs."""
import pandas as pd

from apex.forecast import make_examples


def utc(values):
    return pd.to_datetime(values, utc=True, format="ISO8601", errors="coerce")


def interruptions(control):
    """Closed intervals. Independent sector warnings survive unrelated clears."""
    events = control.assign(time=utc(control.date)).sort_values("time", kind="stable")
    if events.time.isna().any():
        raise ValueError("Undated race control")
    active, spans = {}, []
    start = None
    for e in events.itertuples():
        msg = str(e.message).strip().upper()
        if msg == "SESSION STARTED" and start is None:
            start = e.time
        key = ("sector", e.sector) if e.scope == "Sector" and pd.notna(e.sector) else "track"
        if e.flag in ("YELLOW", "DOUBLE YELLOW", "RED", "CHEQUERED") or any(
            word in msg for word in ("SAFETY CAR DEPLOYED", "SESSION SUSPENDED", "SESSION ABORTED")
        ):
            active.setdefault(key if e.flag in ("YELLOW", "DOUBLE YELLOW") else "track", e.time)
        elif e.flag in ("CLEAR", "GREEN") and "PIT EXIT" not in msg and (
            e.scope == "Track" or key != "track"
        ) and key in active:
            spans.append((active.pop(key), e.time))
    spans.extend((t, None) for t in active.values())
    return start, spans


def screen(laps, pit, stints, control, session):
    examples = make_examples(laps, session)
    audit = dict(source=len(laps), contiguous=len(examples))
    if any(f.empty for f in (pit, stints, control)):
        return examples.iloc[:0], dict(audit, excluded="missing endpoint", retained=0)
    for f in (pit, stints, control):
        if not f.session_key.eq(session).all():
            raise ValueError("Mixed session evidence")
    start, spans = interruptions(control)
    if start is None:
        return examples.iloc[:0], dict(audit, excluded="unknown session start", retained=0)
    f = laps.sort_values(["driver_number", "lap_number"]).copy()
    f["begin"] = utc(f.date_start)
    g = f.groupby("driver_number")
    end = g.begin.shift(-1)
    elapsed = (end - f.begin).dt.total_seconds()
    ok = (g.lap_number.shift(-1).eq(f.lap_number + 1) & f.begin.ge(start)
          & elapsed.gt(0) & (elapsed - f.lap_duration).abs().le(2))
    pad = pd.Timedelta(seconds=2)
    for a, b in spans:
        overlap = end.ge(a - pad)
        if b is not None:
            overlap &= f.begin.le(b + pad)
        ok &= ~overlap
    audit["timing_and_control_candidates"] = int(ok.sum())
    ok &= f.is_pit_out_lap.eq(False) & g.is_pit_out_lap.shift(-1).eq(False)
    for p in pit.assign(time=utc(pit.date)).itertuples():
        if pd.isna(p.driver_number):
            raise ValueError("Unassigned pit event")
        driver = f.driver_number.eq(p.driver_number)
        if pd.isna(p.time) or pd.isna(p.lap_number):
            ok &= ~driver
        else:
            near = f.lap_number.sub(p.lap_number).abs().le(2)
            overlap = f.begin.le(p.time + pad) & end.ge(p.time - pad)
            ok &= ~(driver & (near | overlap))
    count = pd.Series(0, index=f.index)
    interior = pd.Series(False, index=f.index)
    f["compound"] = "UNKNOWN"
    for s in stints.itertuples():
        inside = f.driver_number.eq(s.driver_number) & f.lap_number.between(s.lap_start, s.lap_end)
        count += inside.astype(int)
        interior |= inside & f.lap_number.between(s.lap_start + 2, s.lap_end - 2)
        if pd.notna(s.compound):
            f.loc[inside, "compound"] = s.compound
    labels = f.loc[ok & count.eq(1) & interior, ["driver_number", "lap_number", "compound"]].copy()
    labels["lap_number"] -= 1
    result = examples.merge(labels, on=["driver_number", "lap_number"], validate="one_to_one")
    return result, dict(audit, retained=len(result))
