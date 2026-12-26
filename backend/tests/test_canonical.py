from app.canonical import MERGES, JUDO_ENGLISH
from app.ingest import load_data, validate


def test_canonical_graph():
    nodes, edges = load_data()
    by_id = {n["id"]: n for n in nodes}
    assert not validate(nodes, edges)["errors"]
    assert len(JUDO_ENGLISH) == 100
    assert not (set(MERGES) & set(by_id))
    for old, new in MERGES.items():
        assert old in by_id[new]["merged_ids"]
    assert all(e["source_id"] in by_id and e["target_id"] in by_id for e in edges)
    assert by_id["POS-CLOSED-GUARD"]["name"] == "Closed guard (Full Guard / Guarda Fechada)"
    assert by_id["TECH-JUDO-069"]["name"] == "Scarf hold (Kesa-gatame)"
    assert "POS-KESA-GATAME" in by_id  # Position and technique stay distinct.


def test_rewired_claims():
    _, edges = load_data()
    assert any(e["source_id"] == "TECH-ARMBAR-CLOSED-GUARD" and
               e["target_id"] == "TECH-JUDO-092" and
               e["type"] == "SHARES_TECHNIQUE_FAMILY" for e in edges)
    assert any(e["source_id"] == "POS-CLOSED-GUARD" and
               e["target_id"] == "TECH-KIMURA-CLOSED-GUARD" and
               e["type"] == "OFFERS_SUBMISSION" for e in edges)
