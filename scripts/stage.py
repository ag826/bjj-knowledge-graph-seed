"""Stage structured source records for review. Approval is explicit and repeatable."""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.ingest import load_data, validate

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path, help="JSON with nodes and relationships")
    parser.add_argument("--approve", action="store_true", help="Publish reviewed records to the import input")
    args = parser.parse_args()
    raw = args.input.read_bytes()
    candidate = json.loads(raw)
    name = re.sub(r"[^a-zA-Z0-9_-]", "_", args.input.stem)
    stage = ROOT / "data/staging" / name
    stage.mkdir(parents=True, exist_ok=True)
    (stage / "raw.json").write_bytes(raw)
    nodes, edges = load_data()
    additions = candidate["nodes"]
    claims = candidate["relationships"]
    for n in additions:
        n.setdefault("canonical_name", n.get("name", ""))
        if n.get("label") == "Technique":
            n.setdefault("primary_category", n.get("category", ""))
    for e in claims:
        if not e.get("claim_id"):
            import hashlib
            e["claim_id"] = hashlib.sha256(json.dumps([e.get(k, "") for k in
                ("source_id", "target_id", "type", "source_ref", "source_locator", "context", "role")]).encode()).hexdigest()[:24]
    report = validate(nodes + additions, edges + claims)
    for n in additions:
        if n.get("verification_status") not in ("Reviewed", "Verified"):
            report["review_queue"].append("Review node: " + n.get("id", "?"))
    for e in claims:
        if e.get("verification_status") not in ("Reviewed", "Verified") or e.get("inferred"):
            report["review_queue"].append("Review claim: " + e["claim_id"])
    (stage / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"{len(report['errors'])} errors, {len(report['review_queue'])} total review items. See {stage}")
    if args.approve:
        if report["errors"] or any(n.get("verification_status") not in ("Reviewed", "Verified") for n in additions) or any(
            e.get("verification_status") not in ("Reviewed", "Verified") or e.get("inferred") for e in claims):
            raise SystemExit("Resolve errors and review new records before approval.")
        for folder in (ROOT / "data/curated/approved", ROOT / "backend/data/curated/approved"):
            folder.mkdir(parents=True, exist_ok=True)
            (folder / (name + ".json")).write_text(json.dumps(candidate, indent=2) + "\n")
        print("Approved batch saved. Run the importer to apply it to Neo4j.")

if __name__ == "__main__":
    main()
