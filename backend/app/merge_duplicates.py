"""Apply reviewed cross-catalogue identities to a live graph with a backup."""
import argparse
import json
import os
import re
from pathlib import Path

from .canonical import CROSS_CATALOGUE_IDENTITIES, MERGES
from .ingest import driver_from_env
from .merge_live import claim_id

MAPPING = {old: MERGES[old] for old in CROSS_CATALOGUE_IDENTITIES}
RENAMES = {
    "TECH-JUDO-020": "Lifting-pulling hip throw",
    "TECH-JUDO-079": "Normal cross collar choke",
}


def unique(values):
    return list(dict.fromkeys(v for v in values if v))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--backup", type=Path)
    args = parser.parse_args()
    if args.apply and not args.backup:
        parser.error("--apply requires a new --backup file")
    ids = set(MAPPING) | set(MAPPING.values()) | set(RENAMES)
    with driver_from_env() as driver:
        with driver.session(database=os.getenv("NEO4J_DATABASE", "neo4j")) as session:
            with session.begin_transaction() as tx:
                rows = [r.data() for r in tx.run(
                    "MATCH (n:Entity) WHERE n.id IN $ids RETURN n.id AS id, properties(n) AS props, labels(n) AS labels",
                    ids=list(ids))]
                nodes = {r["id"]: r for r in rows}
                active = {a: b for a, b in MAPPING.items() if a in nodes}
                if not active and not any(i in nodes for i in RENAMES):
                    raise ValueError("Expected graph nodes were not found")
                for old, new in active.items():
                    if new not in nodes or "Technique" not in nodes[old]["labels"] or "Technique" not in nodes[new]["labels"]:
                        raise ValueError(f"Invalid merge endpoints: {old} -> {new}")
                    if nodes[old]["props"].get("canonical_name") != "Rear naked choke" or nodes[new]["props"].get("canonical_name") != "Rear naked choke":
                        raise ValueError("Live identity does not match the reviewed pair")
                affected = [r.data() for r in tx.run("""
                    MATCH (a)-[r]->(b)
                    WHERE a.id IN $old OR b.id IN $old
                    RETURN a.id AS a, b.id AS b, type(r) AS kind, properties(r) AS props
                """, old=list(active))]
                via = [r.data() for r in tx.run("""
                    MATCH (a)-[r]->(b) WHERE r.via_technique IN $old
                    RETURN a.id AS a, b.id AS b, type(r) AS kind, properties(r) AS props
                """, old=list(active))]
                if any(not r["a"] or not r["b"] or not re.fullmatch(r"[A-Za-z_][A-Za-z_0-9]*", r["kind"]) for r in affected):
                    raise ValueError("An affected relationship has an unsupported endpoint or type")
                print(f"{len(active)} reviewed merges, {len(affected)} incident relationships, {len(via)} via references")
                if not args.apply:
                    tx.rollback()
                    return
                with args.backup.open("x", encoding="utf-8") as f:
                    json.dump({"nodes": rows, "relationships": affected, "via_references": via,
                               "mapping": active}, f, indent=2, default=str)
                for old, new in active.items():
                    source, target = nodes[old]["props"], nodes[new]["props"]
                    additions = {
                        "merged_ids": unique([*target.get("merged_ids", []), old]),
                        "merged_source_ids": unique([*target.get("merged_source_ids", []), source.get("source_id")]),
                        "merged_source_urls": unique([*target.get("merged_source_urls", []), source.get("source_url")]),
                        "martial_arts": unique([*target.get("martial_arts", []), target.get("martial_art"), source.get("martial_art")]),
                        "merged_categories": unique([*target.get("merged_categories", []), target.get("category"), source.get("category")]),
                        "alternate_names": unique([*target.get("alternate_names", []), *source.get("alternate_names", [])]),
                    }
                    tx.run("MATCH (n:Entity {id:$id}) SET n += $props", id=new, props=additions).consume()
                for r in affected:
                    a, b = active.get(r["a"], r["a"]), active.get(r["b"], r["b"])
                    kind, props = r["kind"], dict(r["props"])
                    if a == b and kind in ("SHARES_TECHNIQUE_FAMILY", "CORRESPONDS_TO", "ALIASED_AS"):
                        continue
                    if props.get("via_technique") in active:
                        props["via_technique"] = active[props["via_technique"]]
                    match = "MATCH (a:Entity {id:$a}), (b:Entity {id:$b}) "
                    if props.get("claim_id"):
                        props["claim_id"] = claim_id(a, b, kind, props)
                        query = match + f"MERGE (a)-[r:`{kind}` {{claim_id:$cid}}]->(b) ON CREATE SET r = $props"
                        tx.run(query, a=a, b=b, cid=props["claim_id"], props=props).consume()
                    else:
                        tx.run(match + f"CREATE (a)-[r:`{kind}`]->(b) SET r = $props",
                               a=a, b=b, props=props).consume()
                for old, new in active.items():
                    tx.run("MATCH ()-[r]->() WHERE r.via_technique=$old SET r.via_technique=$new",
                           old=old, new=new).consume()
                tx.run("MATCH (n:Entity) WHERE n.id IN $old DETACH DELETE n", old=list(active)).consume()
                for id, english in RENAMES.items():
                    if id not in nodes:
                        continue
                    original = nodes[id]["props"].get("alternate_names", [])
                    japanese = original[0] if original else nodes[id]["props"].get("english_name", "")
                    if not japanese:
                        raise ValueError(f"Missing alternate name for {id}")
                    tx.run("""MATCH (n:Entity {id:$id})
                        SET n.name=$name, n.canonical_name=$english, n.english_name=$english""",
                           id=id, name=f"{english} ({japanese})", english=english).consume()
                tx.commit()
                print(f"Committed. Backup: {args.backup}")


if __name__ == "__main__":
    main()
