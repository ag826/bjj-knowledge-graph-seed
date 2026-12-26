"""Consolidate legacy Neo4j IDs with a backup. Dry run unless --apply is given."""
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
from .canonical import MERGES
from .ingest import clean, driver_from_env, load_data, validate
from .model import LABELS


def claim_id(a, b, kind, props):
    identity = [a, b, kind, *(props.get(k, "") for k in
                ("source_ref", "source_locator", "context", "role"))]
    return hashlib.sha256(json.dumps(identity, ensure_ascii=False).encode()).hexdigest()[:24]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--backup", type=Path)
    args = parser.parse_args()
    if args.apply and not args.backup:
        parser.error("--apply requires a new --backup file")
    nodes, edges = load_data()
    if validate(nodes, edges)["errors"]:
        raise SystemExit("Import validation failed")
    by_id = {n["id"]: n for n in nodes}
    with driver_from_env() as driver:
        with driver.session(database=os.getenv("NEO4J_DATABASE", "neo4j")) as session:
            with session.begin_transaction() as tx:
                old = [r.data() for r in tx.run(
                    "MATCH (n:Entity) WHERE n.id IN $ids RETURN elementId(n) AS eid, properties(n) AS props, labels(n) AS labels",
                    ids=list(MERGES))]
                affected = [r.data() for r in tx.run(
                    """MATCH (a)-[r]->(b)
                    WHERE (a:Entity AND a.id IN $ids) OR (b:Entity AND b.id IN $ids)
                    RETURN elementId(a) AS ae, elementId(b) AS be,
                           CASE WHEN a:Entity THEN a.id ELSE null END AS aid,
                           CASE WHEN b:Entity THEN b.id ELSE null END AS bid,
                           type(r) AS kind, properties(r) AS props""", ids=list(MERGES))]
                print(f"{len(old)} legacy nodes, {len(affected)} incident relationships")
                if not args.apply:
                    tx.rollback()
                    return
                # Include canonical target properties in the backup as well.
                targets = [r.data() for r in tx.run(
                    "MATCH (n:Entity) WHERE n.id IN $ids RETURN elementId(n) AS eid, properties(n) AS props, labels(n) AS labels",
                    ids=list(set(MERGES.values())))]
                with args.backup.open("x", encoding="utf-8") as f:
                    json.dump({"legacy": old, "targets": targets, "relationships": affected,
                               "mapping": MERGES}, f, indent=2, default=str)
                for target in set(MERGES.values()):
                    n = by_id[target]
                    label = n["label"]
                    if label not in LABELS:
                        raise ValueError("Invalid label")
                    tx.run(f"MERGE (n:Entity {{id:$id}}) SET n += $props SET n:{label}",
                           id=target, props=clean(n)).consume()
                for r in affected:
                    a, b = MERGES.get(r["aid"], r["aid"]), MERGES.get(r["bid"], r["bid"])
                    kind, props = r["kind"], dict(r["props"])
                    if a == b and kind == "ALIASED_AS":
                        continue
                    if not re.fullmatch(r"[A-Za-z_][A-Za-z_0-9]*", kind):
                        raise ValueError("Unsupported relationship type")
                    ae = None if r["aid"] in MERGES else r["ae"]
                    be = None if r["bid"] in MERGES else r["be"]
                    # Match endpoints separately so non-Entity endpoints are retained.
                    match = ("MATCH (a:Entity {id:$a})" if ae is None else "MATCH (a) WHERE elementId(a)=$ae")
                    match += (" MATCH (b:Entity {id:$b})" if be is None else " MATCH (b) WHERE elementId(b)=$be")
                    params = dict(a=a, b=b, ae=ae, be=be, props=props)
                    if props.get("claim_id") and a and b:
                        props["claim_id"] = claim_id(a, b, kind, props)
                        params["cid"] = props["claim_id"]
                        query = f"{match} MERGE (a)-[r:`{kind}` {{claim_id:$cid}}]->(b) ON CREATE SET r = $props"
                    else:
                        query = f"{match} CREATE (a)-[r:`{kind}`]->(b) SET r = $props"
                    tx.run(query, **params).consume()
                tx.run("MATCH (n:Entity) WHERE n.id IN $ids DETACH DELETE n",
                       ids=list(MERGES)).consume()
                tx.commit()
                print(f"Merge committed. Backup saved to {args.backup}")


if __name__ == "__main__":
    main()
