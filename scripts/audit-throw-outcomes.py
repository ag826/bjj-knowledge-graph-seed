"""Report position coverage for standing throws and takedowns in the seed."""
import sys
from pathlib import Path
from collections import defaultdict

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from app.ingest import load_data

nodes, edges = load_data()
by_id = {n["id"]: n for n in nodes}
categories = {"te-waza", "koshi-waza", "ashi-waza", "ma-sutemi-waza", "yoko-sutemi-waza", "throw", "takedown"}
techniques = sorted((n for n in nodes if n["label"] == "Technique"
                     and str(n.get("category", "")).casefold() in categories), key=lambda n: n["name"])
results = defaultdict(lambda: defaultdict(set))
for e in edges:
    if e["type"] == "RESULTS_IN" and by_id.get(e["target_id"], {}).get("label") == "Position":
        results[e["source_id"]][e.get("outcome_stage", "unspecified")].add(e["target_id"])
covered = sum(bool(results[n["id"]]) for n in techniques)
multi = sum(len(set().union(*results[n["id"]].values())) > 1 for n in techniques)
lines = ["# Throw and takedown outcome audit", "",
         f"{len(techniques)} techniques audited. {covered} have a position link, {multi} have multiple distinct positions. "
         f"{len(techniques)-covered} still need technique-specific landing evidence.", "",
         "Follow-up links describe an additional control or pass. Unspecified links are older seed claims whose stage has not been established. "
         "Source-listed claims have not been independently reviewed by a coach. Pathfinder excludes follow-ups as single-step routes.", "",
         "| Technique | Direct | Follow-up | Stage unspecified |", "|---|---|---|---|"]
for n in techniques:
    r = results[n["id"]]
    cells = [", ".join(by_id[p]["name"] for p in sorted(r.get(stage, set()))) or "—"
             for stage in ("direct", "follow_up", "unspecified")]
    lines.append("| " + n["name"] + " | " + " | ".join(cells) + " |")
out = root / "docs/validation/throw-outcomes.md"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("\n".join(lines) + "\n")
print("\n".join(lines[:3]))
