"""Loopback research API. Only load this project's locally produced artifacts."""
from functools import lru_cache
import json
import os
from pathlib import Path


import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from apex.benchmark import digest
from apex.relative import predict
from apex.strategy import compare
from apex.presentation import context

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT/"data/experiments"
LOCAL = os.getenv("APEX_LOCAL_BUILD") == "1"
app = FastAPI(title="APEX historical research",version="1")
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["localhost","127.0.0.1","testserver"])


@lru_cache
def report(name):
    path = (DATA if LOCAL else ROOT/"experiments")/name/"report.json"
    if not path.is_file():
        raise HTTPException(503,"Research report unavailable")
    return json.loads(path.read_text())


@lru_cache
def artifact():
    path = DATA/"screened-v3/local.joblib"
    if not path.is_file() or digest(path)!=report("screened-v3")["artifact_sha256"]:
        raise HTTPException(503,"Missing or mismatched local model")
    return joblib.load(path)


@lru_cache
def records(name):
    path = DATA/name
    if not path.is_file():
        raise HTTPException(503,"Local research data unavailable")
    if name == "screened-v3/predictions.parquet" and digest(path) != report("screened-v3")["predictions_sha256"]:
        raise HTTPException(503,"Prediction checksum mismatch")
    return pd.read_parquet(path)


@app.get("/api/research")
def research():
    r = report("screened-v3")
    return {k:r[k] for k in ("scope","test","selected","contenders","validation_race_mae","by_race",
                             "permutation_mae_increase","lock_sha256","audit","nominal","within_one_second","median_absolute_error","paired_bootstrap_95")}


@app.get("/api/replay/{session}")
def replay(session:int):
    f = records("screened-v3/predictions.parquet")
    g = f[f.session_key==session]
    if g.empty:
        raise HTTPException(404,"No screened laps")
    return g.to_dict("records")


@app.get("/api/context/{session}")
@lru_cache
def race_context(session:int):
    if str(session) not in report("screened-v3")["by_race"]:
        raise HTTPException(404,"No scored race")
    try:
        return context(ROOT, LOCAL, session)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(503,"Verified race context unavailable") from exc


@app.get("/api/studies")
def studies():
    current = report("screened-v3")
    result = {k:current[k] for k in ("folds","calibration_n","by_compound","code")}
    result["local_build"] = LOCAL
    if not LOCAL:
        sequence = report("sequence-study")
        result["sequence"] = [{k:t[k] for k in ("cell","optimizer","weight_decay","final")}
                              for t in sequence["trials"]]
        result["previous"] = {v:report(v)["test"] for v in ("screened-v1","screened-v2")}
    return result


@app.get("/api/telemetry")
def telemetry():
    r = report("telemetry-v1")
    return dict(scores=r["scores"],scope=r["scope"],test=r["test"],
                rows=records("telemetry-v1/windows.parquet").to_dict("records"))


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid",allow_inf_nan=False,strict=True)


class History(Strict):
    lap:int = Field(ge=3,le=100)
    history:list[float] = Field(min_length=3,max_length=3)


@app.post("/api/forecast")
def forecast(q:History):
    if not all(30<=v<=600 for v in q.history):
        raise HTTPException(422,"Enter three completed times between 30 and 600 seconds")
    a,b,c = q.history
    x = pd.DataFrame([dict(lap_number=q.lap,last_lap=c,lag2=b,lag3=a,rolling3=np.mean(q.history))])
    bundle = artifact()
    p = float(predict(bundle["models"],x,bundle["selected"])[bundle["selected"]][0])
    r = bundle["radius"]
    if not np.isfinite(p) or p<=r:
        raise HTTPException(422,"Unsupported forecast")
    return dict(model=bundle["selected"],seconds=p,lower=p-r,upper=p+r,versus_last=p-c,
                scope="Historical screened proxy. Nominal 80% interval. Input support and live timing unverified.")


class Scenario(Strict):
    pace:float = Field(ge=30,le=600)
    laps:int = Field(ge=2,le=80)
    wear:float = Field(ge=0,le=5)
    gain:float = Field(ge=0,le=10)
    pit:float = Field(ge=0,le=120)
    noise:float = Field(ge=0,le=10)


@app.post("/api/strategy")
def strategy(q:Scenario):
    return compare(**q.model_dump())


class Question(Strict):
    topic:str = Field(max_length=100)
    scenario:Scenario|None = None


@app.post("/api/engineer")
def engineer(q:Question):
    topic = q.topic.strip().lower()
    if topic in ("pace","coverage"):
        r = research()
        t = r["test"]
        answer = (f"The validation-selected {r['selected'].upper()} averaged {t['mae_seconds']:.3f} s absolute error on {t['n']} screened historical laps."
                  if topic=="pace" else f"The nominal 80% interval covered {t['coverage']:.1%} of screened test laps. Coverage varies by race.")
        return dict(answer=answer,source="screened-v3 / test",evidence=t)
    if topic=="anomalies":
        s = report("telemetry-v1")["scores"]["robust"]
        return dict(answer=f"The robust detector flagged {s['injected_flag_rate']:.1%} of injected jumps. Mechanical failures are unverified.",
                    source="telemetry-v1 / scores / robust",evidence=s)
    if topic=="strategy" and q.scenario:
        result = strategy(q.scenario)
        stop = result["best"]
        action = f"stop after scenario lap {stop}" if stop else "stay out"
        return dict(answer=f"Under these assumptions the shortest expected time is to {action}. Rules and traffic are excluded.",
                    source="strategy / submitted assumptions",evidence=result["rows"][stop])
    return dict(answer="Insufficient evidence. Choose pace, coverage, anomalies or supply a strategy scenario.",source=None)


app.mount("/",StaticFiles(directory=ROOT/"web",html=True),name="workstation")
