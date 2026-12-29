from app.ingest import load_data, validate


def fixture(category="Sweep", target="Outcome"):
    nodes = [
        dict(id="T", label="Technique", name="Test", canonical_name="Test",
             category=category, primary_category=category),
        dict(id="P", label=target, name="Result", canonical_name="Result"),
    ]
    edges = [dict(source_id="T", target_id="P", type="RESULTS_IN",
                  source_ref="S", source_url="https://example.com", claim_id="1")]
    return nodes, edges


def test_sweep_requires_position_not_outcome():
    nodes, edges = fixture()
    assert any("missing resulting position" in e for e in validate(nodes, edges)["errors"])


def test_reversal_requires_position():
    nodes, edges = fixture("Reversal")
    assert any("missing resulting position" in e for e in validate(nodes, edges)["errors"])


def test_position_result_satisfies_rule():
    nodes, edges = fixture(target="Position")
    assert not validate(nodes, edges)["errors"]
    assert any("missing resulting position" in e for e in validate(nodes, [])["errors"])


def test_other_categories_can_have_non_position_results():
    nodes, edges = fixture("Submission")
    assert not validate(nodes, edges)["errors"]


def test_seed_sweeps_have_position_results():
    nodes, edges = load_data()
    assert not validate(nodes, edges)["errors"]
