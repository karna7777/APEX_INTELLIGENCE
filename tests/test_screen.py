import pandas as pd
import pytest
from apex.eligibility import screen, interruptions
from apex.forecast import FEATURES


def sample():
    times = pd.date_range("2024-01-01", periods=15, freq="90s", tz="UTC").astype(str)
    laps = pd.DataFrame(dict(session_key=1, driver_number=7, lap_number=range(1,16),
                             date_start=times, lap_duration=90., is_pit_out_lap=False))
    pit = pd.DataFrame([dict(session_key=1,driver_number=7,lap_number=10,date=times[10])])
    stint = pd.DataFrame([dict(session_key=1,driver_number=7,lap_start=1,lap_end=15,compound="HARD")])
    control = pd.DataFrame([dict(session_key=1,date=times[0],message="SESSION STARTED",flag=None,scope=None,sector=None)])
    return laps,pit,stint,control


def test_target_screen_and_future_isolation():
    laps,pit,stint,control = sample()
    a,_ = screen(laps,pit,stint,control,1)
    assert a.lap_number.tolist() == [3,4,5,6,12]
    laps.loc[4,"lap_duration"] += 1
    b,_ = screen(laps,pit,stint,control,1)
    pd.testing.assert_frame_equal(a.loc[:1,FEATURES], b.loc[:1,FEATURES])
    assert b.target.iloc[1] != a.target.iloc[1]
    assert screen(laps,pit.iloc[:0],stint,control,1)[0].empty


def test_sector_and_safety_overlap():
    laps,pit,stint,control = sample()
    for i,(msg,flag,scope,sector) in enumerate([
        ("","YELLOW","Sector",3),("SAFETY CAR DEPLOYED",None,None,None),
        ("TRACK CLEAR","CLEAR","Track",None),("","CLEAR","Sector",2)
    ],2):
        control.loc[len(control)] = [1,laps.date_start.iloc[i],msg,flag,scope,sector]
    assert any(b is None for a,b in interruptions(control)[1])
    assert screen(laps,pit,stint,control,1)[0].empty


def test_rank():
    pytest.importorskip("torch")
    from apex.benchmark import radius
    assert radius([-1,2,3,4,5]) == 5
    with pytest.raises(ValueError):
        radius([1])
