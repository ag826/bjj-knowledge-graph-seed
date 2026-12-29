from app.ingest import load_data


def test_throw_followups_have_provenance_and_position_targets():
    nodes, edges = load_data()
    by_id = {n["id"]: n for n in nodes}
    new = [e for e in edges if e["type"] == "RESULTS_IN"
           and e.get("extraction_method") == "public_reference_mapping"
           and str(e.get("source_ref", "")).startswith("SRC-THROW-")]
    assert len(new) >= 25
    assert all(by_id[e["target_id"]]["label"] == "Position" and e.get("condition")
               and e.get("source_url") and e.get("outcome_stage") in ("direct", "follow_up") for e in new)
    assert any(e["source_id"] == "TECH-JUDO-035" and e["target_id"] == "POS-KESA-GATAME" for e in new)
    assert any(e["source_id"] == "TECH-GP-BODY-LOCK-TAKEDOWN" and e["target_id"] == "POS-MOUNT" for e in new)
