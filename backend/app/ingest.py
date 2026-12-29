"""Repeatable import of the seed and reviewed supplement into Neo4j."""
from __future__ import annotations
import argparse
import csv
import hashlib
import json
import os
from collections import Counter, defaultdict
from pathlib import Path
from .model import LABELS, RELATIONS
from .canonical import canonicalize

DATA = Path(__file__).resolve().parents[1] / "data"

def read_csv(path):
    with path.open(newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))

def load_data(root=DATA):
    nodes = read_csv(root / "processed/nodes.csv")
    edges = read_csv(root / "processed/relationships.csv")
    sources = {s["source_id"]: s for s in read_csv(root / "processed/sources.csv")}
    extra = json.loads((root / "curated/supplement.json").read_text())
    existing = {n["id"] for n in nodes}
    for sid, source in sources.items():
        if sid not in existing:
            nodes.append(dict(id=sid, label="Source", name=source["name"], category=source["source_type"],
                              description=source["scope"], url=source["url"], source_id=sid,
                              verification_status=source["status"], access_notes=source["access_notes"]))
    for n in nodes:
        override = extra.get("overrides", {}).get(n["id"], {})
        n.update(override)
    nodes += extra["nodes"]
    edges += extra["relationships"]
    for file in sorted((root / "curated/approved").glob("*.json")):
        approved = json.loads(file.read_text())
        nodes += approved["nodes"]
        edges += approved["relationships"]
    nodes, edges = canonicalize(nodes, edges)
    for n in nodes:
        n["canonical_name"] = n.get("canonical_name") or n["name"]
        if n["label"] == "Technique":
            n["primary_category"] = {"Passing": "Guard Pass"}.get(n.get("category"), n.get("category", "Unknown"))
            n.setdefault("secondary_categories", [])
        source = sources.get(n.get("source_id"), {})
        for k, v in {"source_url": source.get("url"), "source_title": source.get("name")}.items():
            if not n.get(k) and v:
                n[k] = v
    for e in edges:
        source = sources.get(e.get("source_ref"), {})
        e["source_url"] = e.get("source_url") or source.get("url", "")
        e["source_title"] = e.get("source_title") or source.get("name", "")
        e["source_locator"] = e.get("source_locator") or e.get("evidence", "")
        e["extraction_method"] = e.get("extraction_method") or "seed_import"
        e["inferred"] = e.get("inferred", False)
        identity = [e.get(k, "") for k in ("source_id", "target_id", "type", "source_ref", "source_locator", "context", "role")]
        e["claim_id"] = hashlib.sha256(json.dumps(identity, ensure_ascii=False).encode()).hexdigest()[:24]
    return nodes, edges

def validate(nodes, edges):
    errors, review = [], []
    ids = [n.get("id") for n in nodes]
    known = set(ids)
    for id, count in Counter(ids).items():
        if count > 1:
            errors.append(f"Duplicate id: {id}")
    names = defaultdict(list)
    for n in nodes:
        if n.get("label") not in LABELS:
            errors.append(f"Unknown label: {n.get('id')}")
        if not n.get("name") or not n.get("canonical_name"):
            errors.append(f"Missing name: {n.get('id')}")
        if n.get("label") == "Technique":
            names[n.get("name", "").casefold()].append(n["id"])
            if not n.get("primary_category"):
                errors.append(f"Missing category: {n['id']}")
    for name, matches in names.items():
        if len(matches) > 1:
            review.append(f"Possible duplicate {name}: {matches}")
    aliases = defaultdict(list)
    for n in nodes:
        if n["label"] == "Alias":
            aliases[n["name"].casefold()].append(n["id"])
        if n["label"] in ("Technique", "Position") and n.get("applicability") not in ("both", "gi", "nogi", "context-dependent"):
            review.append(f"Unknown Gi / No-Gi classification: {n['id']}")
    for name, matches in aliases.items():
        if len(matches) > 1:
            review.append(f"Possible duplicate alias {name}: {matches}")
    claims = set()
    for e in edges:
        if e["source_id"] not in known or e["target_id"] not in known:
            errors.append(f"Missing endpoint: {e['source_id']} -> {e['target_id']}")
        if e["type"] not in RELATIONS:
            errors.append(f"Unknown relationship: {e['type']}")
        if not e.get("source_ref") or not e.get("source_url"):
            errors.append(f"Missing provenance: {e['source_id']} {e['type']}")
        if e["source_id"] == e["target_id"]:
            review.append(f"Self relationship: {e['source_id']} {e['type']}")
        if e["claim_id"] in claims:
            errors.append(f"Duplicate claim: {e['claim_id']}")
        claims.add(e["claim_id"])
    start = {e["source_id"] for e in edges if e["type"] == "AVAILABLE_FROM"}
    end = {e["source_id"] for e in edges if e["type"] == "RESULTS_IN"}
    positions = {n["id"] for n in nodes if n["label"] == "Position"}
    position_results = {e["source_id"] for e in edges
                        if e["type"] == "RESULTS_IN" and e["target_id"] in positions}
    for n in nodes:
        categories = {str(c).casefold() for c in
                      [n.get("category", ""), n.get("primary_category", ""),
                       *(n.get("secondary_categories") or [])]}
        if n["label"] == "Technique" and categories & {"sweep", "reversal"} and n["id"] not in position_results:
            errors.append(f"Sweep or reversal missing resulting position: {n['id']}")
        if n["label"] == "Technique" and n["id"] not in start:
            review.append(f"Missing starting position: {n['id']}")
        if n["label"] == "Technique" and n.get("category") in ("Sweep", "Escape", "Passing", "Transition") and n["id"] not in end:
            review.append(f"Missing transition outcome: {n['id']}")
    legal = defaultdict(set)
    for e in edges:
        if e["type"] == "PERMITTED_UNDER":
            key = tuple(e.get(k, "") for k in ("source_id", "target_id", "version", "age", "belt", "division"))
            legal[key].add(e.get("status", "Unknown"))
    for key, statuses in legal.items():
        if "Permitted" in statuses and "Prohibited" in statuses:
            review.append(f"Conflicting legality claims: {key}")
    return {"errors": errors, "review_queue": review,
            "node_count": len(nodes), "relationship_count": len(edges),
            "nodes_by_label": dict(Counter(n["label"] for n in nodes)),
            "relationships_by_type": dict(Counter(e["type"] for e in edges)),
            "limitations": ["Partial catalogue; source-listed seed claims have not been independently verified.",
                            "Judo entries retain their origin and are not automatically BJJ techniques.",
                            "Ruleset legality is unknown until dated division-specific evidence is added."]}

def driver_from_env():
    from neo4j import GraphDatabase
    return GraphDatabase.driver(os.getenv("NEO4J_URI", "bolt://localhost:7687"),
                                auth=(os.getenv("NEO4J_USER", "neo4j"), os.environ["NEO4J_PASSWORD"]))

def clean(row):
    return {k: v for k, v in row.items() if v is not None and v != ""}

def import_graph(driver, nodes, edges, database="neo4j"):
    report = validate(nodes, edges)
    if report["errors"]:
        raise ValueError(report["errors"])
    with driver.session(database=database) as session:
        session.run("CREATE CONSTRAINT entity_id_unique IF NOT EXISTS FOR (n:Entity) REQUIRE n.id IS UNIQUE").consume()
        session.run("CREATE INDEX entity_name IF NOT EXISTS FOR (n:Entity) ON (n.name)").consume()
        for label in sorted(LABELS):
            rows = [clean(n) for n in nodes if n["label"] == label]
            if rows:
                session.run(f"UNWIND $rows AS row MERGE (n:Entity {{id: row.id}}) ON CREATE SET n.created_at = toString(datetime()) SET n += row, n.updated_at = toString(datetime()) SET n:{label}", rows=rows).consume()
        for kind in sorted(RELATIONS):
            rows = []
            for e in edges:
                if e["type"] == kind:
                    rows.append({"a": e["source_id"], "b": e["target_id"],
                                 "props": clean({k: v for k, v in e.items() if k not in ("source_id", "target_id", "type")})})
            if rows:
                session.run(f"UNWIND $rows AS row MATCH (a:Entity {{id:row.a}}), (b:Entity {{id:row.b}}) "
                            f"MERGE (a)-[r:{kind} {{claim_id:row.props.claim_id}}]->(b) ON CREATE SET r.created_at = toString(datetime()) SET r += row.props, r.updated_at = toString(datetime())", rows=rows).consume()
    return report

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["validate", "import"])
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    nodes, edges = load_data()
    report = validate(nodes, edges)
    if args.report:
        args.report.write_text(json.dumps(report, indent=2) + "\n")
    if report["errors"]:
        raise SystemExit(json.dumps(report["errors"], indent=2))
    if args.action == "import":
        with driver_from_env() as driver:
            import_graph(driver, nodes, edges, os.getenv("NEO4J_DATABASE", "neo4j"))
    print(json.dumps({k: v for k, v in report.items() if k != "review_queue"}, indent=2))
    print(f"Review queue: {len(report['review_queue'])} items")

if __name__ == "__main__":
    main()
