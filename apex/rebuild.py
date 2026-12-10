"""Build a separate local release from current authorised public snapshots."""
import json
from pathlib import Path
import time

from threadpoolctl import threadpool_limits

from apex.benchmark import digest
from apex.relative import run
from apex.openf1 import capture
from apex.windows import main as windows
from apex.anomaly import run as telemetry


def main():
    root = Path("data")
    out = root/"experiments/screened-v3"
    if out.exists():
        raise FileExistsError("A local release exists. Use a separate checkout to rebuild.")
    cfg = json.loads(Path("configs/screened_v3.json").read_text())
    for key in cfg["development"]+cfg["calibration"]+cfg["test"]:
        path = capture(key,root,reuse=True)
        cfg["sources"][str(key)] = [str(path),digest(path/"manifest.json")]
        time.sleep(2.1)
    lock = root/"local-release.json"
    lock.write_text(json.dumps(cfg,indent=2)+"\n")
    if not (root/"experiments/telemetry-v1").exists():
        windows(cfg)
        telemetry()
    with threadpool_limits(limits=1):
        run(lock,out)
    print("Start with APEX_LOCAL_BUILD=1 to use the regenerated reports.")


if __name__ == "__main__":
    main()
