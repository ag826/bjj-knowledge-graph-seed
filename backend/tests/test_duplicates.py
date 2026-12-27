from app.ingest import load_data, validate


def test_cross_catalogue_identity():
    nodes, edges = load_data()
    by_id = {n["id"]: n for n in nodes}
    assert not validate(nodes, edges)["errors"]
    assert "TECH-JUDO-082" not in by_id
    rear = by_id["TECH-GP-REAR-NAKED-CHOKE"]
    assert "TECH-JUDO-082" in rear["merged_ids"]
    assert set(rear["martial_arts"]) == {"BJJ", "Judo"}
    assert "SRC-KODOKAN" in rear["merged_source_ids"]
    assert "Hadaka-jime" in rear["alternate_names"]
    assert any(e["source_id"] == rear["id"] and e["type"] == "AVAILABLE_FROM" for e in edges)
    assert all("TECH-JUDO-082" not in (e["source_id"], e["target_id"]) for e in edges)
    assert by_id["TECH-JUDO-020"]["name"] != by_id["TECH-JUDO-023"]["name"]
    assert by_id["TECH-JUDO-079"]["name"] != by_id["TECH-GP-CROSS-COLLAR-CHOKE"]["name"]
