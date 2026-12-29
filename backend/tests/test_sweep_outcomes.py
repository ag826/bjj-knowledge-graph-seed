from app.ingest import load_data


def test_alternative_sweep_results_are_sourced_and_distinguished():
    nodes, edges = load_data()
    positions = {n["id"] for n in nodes if n["label"] == "Position"}
    results = [e for e in edges if e["type"] == "RESULTS_IN"]
    for tech in ("TECH-GP-BUTTERFLY-SWEEP", "TECH-WBC-014",
                 "TECH-GP-SCISSOR-SWEEP", "TECH-GP-WAITER-SWEEP",
                 "TECH-HIP-BUMP-SWEEP", "TECH-OMOPLATA-SWEEP",
                 "TECH-GP-FLOWER-SWEEP", "TECH-WBC-002"):
        matches = [e for e in results if e["source_id"] == tech and e["target_id"] in positions]
        assert len({e["target_id"] for e in matches}) >= 2
    assert all(e.get("source_url") and e.get("condition") for e in results if e.get("outcome_stage"))
    assert any(e.get("outcome_stage") == "follow_up" for e in results)
