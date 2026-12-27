from collections import defaultdict
from app.ingest import load_data, validate

def test_complete_network_is_connected():
    nodes, edges = load_data()
    assert not validate(nodes, edges)["errors"]
    adjacency = defaultdict(set)
    for e in edges:
        a, b = e["source_id"], e["target_id"]
        adjacency[a].add(b)
        adjacency[b].add(a)
    seen = {nodes[0]["id"]}
    pending = list(seen)
    while pending:
        for neighbor in adjacency[pending.pop()] - seen:
            seen.add(neighbor)
            pending.append(neighbor)
    assert seen == {n["id"] for n in nodes}

def test_judo_taxonomy_is_explicitly_broad():
    nodes, edges = load_data()
    judo = {n["id"] for n in nodes if n["id"].startswith("TECH-JUDO-")
            or any(old.startswith("TECH-JUDO-") for old in n.get("merged_ids", []))}
    assert len(judo) == 100
    for kind in ("AVAILABLE_FROM", "RESULTS_IN"):
        claims = [e for e in edges if e["source_id"] in judo and e["type"] == kind
                  and e["extraction_method"] == "taxonomy_mapping"]
        assert {e["source_id"] for e in claims} == judo
        assert all(e["inferred"] for e in claims)
