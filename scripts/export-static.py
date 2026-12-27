"""Export the canonical, public seed graph for browser-only deployment."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from app.ingest import load_data, validate, clean
from app.model import PUBLIC_LABELS, RELATIONS

nodes, edges = load_data()
report = validate(nodes, edges)
if report["errors"]:
    raise SystemExit(json.dumps(report["errors"], indent=2))
nodes = sorted((clean(n) for n in nodes if n["label"] in PUBLIC_LABELS), key=lambda n: n["id"])
ids = {n["id"] for n in nodes}
links = []
for e in edges:
    if e["source_id"] not in ids or e["target_id"] not in ids or e["type"] not in RELATIONS:
        continue
    links.append({"source": e["source_id"], "target": e["target_id"], "type": e["type"],
                  "props": clean({k: v for k, v in e.items() if k not in ("source_id", "target_id", "type")})})
links.sort(key=lambda e: (e["source"], e["target"], e["type"], e["props"].get("claim_id", "")))
out = root / "frontend/src/data/public-graph.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({"nodes": nodes, "edges": links}, ensure_ascii=False, separators=(",", ":")) + "\n")
print(f"Exported {len(nodes)} public nodes and {len(links)} links to {out}")
