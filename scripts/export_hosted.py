"""Export verified workstation responses and portable inference parameters."""
import json
from pathlib import Path

import numpy as np
from apex import api


def save(name, value):
    path = Path("hosted", name + ".json")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, allow_nan=False, separators=(",", ":")))


for name in ("research", "studies", "telemetry"):
    save(name, getattr(api, name)())
for key in api.research()["by_race"]:
    save("context/" + key, api.race_context(int(key)))
    save("replay/" + key, api.replay(int(key)))
for topic in ("pace", "coverage", "anomalies"):
    save("engineer/" + topic, api.engineer(api.Question(topic=topic)))

bundle = api.artifact()
model = bundle["models"]
trees = []
for predictor, in model._predictors:
    trees.append([[float(n["value"])] if n["is_leaf"] else
                  [int(n["feature_idx"]), float(n["num_threshold"]), int(n["left"]), int(n["right"])]
                  for n in predictor.nodes])
save("model", dict(base=float(model._baseline_prediction.item()), trees=trees,
                   radius=bundle["radius"], selected=bundle["selected"]))
rng = np.random.default_rng(42)
stint, lap, pit = rng.normal(size=(3, 5000))
stats = {}
for laps in range(2, 81):
    common = (laps * stint + lap * np.sqrt(laps)) / np.sqrt(2)
    stats[laps] = [[values.mean(), *np.quantile(values, [.1, .9])]
                   for values in (common, common + pit)]
save("simulation", dict(stats=stats, pit=sorted(pit)))
