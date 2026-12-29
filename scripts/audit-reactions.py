"""Report reaction coverage without treating unscoped links as validated branches."""
import sys
from pathlib import Path
from collections import defaultdict
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from app.ingest import load_data

nodes, edges = load_data()
names = {n["id"]: n["name"] for n in nodes}
incoming, outgoing = defaultdict(set), defaultdict(list)
for e in edges:
    if e["type"] in ("HAS_DEFENSIVE_RESPONSE", "ON_REACTION"):
        incoming[e["target_id"]].add(e["source_id"])
    if e["type"] == "RESPONDED_TO_BY":
        outgoing[e["source_id"]].append(e)
reactions = sorted((n for n in nodes if n["label"] == "OpponentReaction"), key=lambda n: n["name"])
lines = ["# Reaction coverage", "", "Branches are conditional. Source-listed evidence requires the unverified option in Pathfinder.",
         "Unscoped responses need review when a reaction has multiple triggers.", "",
         "| Reaction | Triggers | Scoped responses | Unscoped responses |", "| --- | ---: | ---: | ---: |"]
for n in reactions:
    out = outgoing[n["id"]]
    scoped = sum(bool(e.get("trigger_technique_id")) for e in out)
    lines.append(f"| {n['name']} ({n['id']}) | {len(incoming[n['id']])} | {scoped} | {len(out)-scoped} |")
lines += ["", f"Total reactions: {len(reactions)}. Without outgoing responses: {sum(not outgoing[n['id']] for n in reactions)}."]
out = root / "docs/validation/reaction-coverage.md"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("\n".join(lines) + "\n")
print(out)
