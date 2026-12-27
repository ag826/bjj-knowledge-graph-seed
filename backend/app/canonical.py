"""Reviewed identity consolidation and English-first display names.

Only exact duplicate records and explicit seed aliases are folded. Related
families, positional states and specific techniques remain separate.
"""
MERGES = {
    "TECH-GP-ARMBAR-FROM-CLOSED-GUARD": "TECH-ARMBAR-CLOSED-GUARD",
    "TECH-GP-KIMURA-CLOSED-GUARD": "TECH-KIMURA-CLOSED-GUARD",
    "TECH-GP-HIP-BUMP-SWEEP": "TECH-HIP-BUMP-SWEEP",
    "TECH-JUDO-082": "TECH-GP-REAR-NAKED-CHOKE",
    "ALIAS-FULL-GUARD": "POS-CLOSED-GUARD",
    "ALIAS-GUARDA-FECHADA": "POS-CLOSED-GUARD",
    "ALIAS-CROSS-ARMBAR": "TECH-ARMBAR-CLOSED-GUARD",
}
# These cross-catalogue identities have matching English and Japanese names.
# A generic family and a named variant are kept separate.
CROSS_CATALOGUE_IDENTITIES = {
    "TECH-JUDO-082": ("Hadaka-jime", "Rear naked choke"),
}
# Descriptive English display names for Kodokan techniques. These are
# descriptive translations, not assertions of equivalence to BJJ variants.
JUDO_ENGLISH = """Shoulder throw
One-arm shoulder throw
Shoulder drop
Body drop
Shoulder wheel
Scoop throw
Belt drop
Floating drop
Corner drop
Mountain storm throw
Belt lift reversal
Two-thigh grab throw
Single-leg lift drop
Heel pick takedown
Inner-thigh throw slip
Minor inner reap reversal
Floating hip throw
Major hip throw
Hip wheel
Lifting hip throw
Sleeve lifting hip throw
Sweeping hip throw
Lifting hip throw
Spring hip throw
Hip transfer throw
Rear hip throw
Advancing foot sweep
Knee wheel
Supporting foot lift sweep
Major outer reap
Major inner reap
Minor outer reap
Minor inner reap
Following foot sweep
Inner-thigh throw
Minor outer hook
Leg wheel
Sweeping lift foot throw
Large wheel throw
Major outer wheel
Major outer drop
Foot sweep reversal
Major outer reap reversal
Major inner reap reversal
Spring hip reversal
Sweeping hip reversal
Inner-thigh throw reversal
Circle throw
Corner reversal
Drawing-in reversal
Barrel reversal
Rear sacrifice throw
Side drop
Valley drop
Spring wraparound throw
Outer wraparound throw
Inner wraparound throw
Floating technique
Side separation
Side wheel
Side body drop
Lift separation
Major outer wraparound throw
Inner-thigh wraparound throw
Sweeping wraparound throw
Minor inner wraparound throw
Flying scissor throw
One-leg entanglement throw
Scarf hold
Modified scarf hold
Reverse scarf hold
Shoulder hold
Upper four-corner hold
Modified upper four-corner hold
Side four-corner hold
Vertical four-corner hold
Floating hold
Reverse hold
Cross collar choke
Reverse cross collar choke
Half cross collar choke
Rear naked choke
Sliding collar choke
One-sided collar choke
One-hand choke
Two-hand choke
Sleeve wheel choke
Thrust choke
Triangle choke
Trunk squeeze
Entangled arm lock
Cross arm lock
Straight arm lock
Knee-assisted arm lock
Armpit arm lock
Belly arm lock
Leg-assisted arm lock
Hand arm lock
Triangle arm lock
Entangled leg lock""".splitlines()

# Scoped alternate names. A family name does not imply identical execution.
DISPLAY_ALTERNATES = {
    "POS-CLOSED-GUARD": ("Full Guard", "Guarda Fechada"),
    "TECH-ARMBAR-CLOSED-GUARD": ("Cross Armlock", "Juji-gatame"),
    "TECH-WBC-009": ("Juji-gatame",),
    "TECH-GP-ARMBAR-FROM-BACK": ("Juji-gatame",),
    "TECH-GP-S-MOUNT-ARMBAR": ("Juji-gatame",),
    "TECH-KIMURA-CLOSED-GUARD": ("Kimura lock",),
    "TECH-WBC-001": ("Kimura lock",),
    "TECH-WBC-013": ("Americana lock",),
    "TECH-GP-AMERICANA": ("Americana lock",),
    "TECH-GP-REAR-NAKED-CHOKE": ("Hadaka-jime",),
}
# Family names are not added as exact synonyms for specific variants.

def canonicalize(nodes, edges):
    by_id = {n["id"]: n for n in nodes}
    for old, new in MERGES.items():
        if old not in by_id or new not in by_id or new in MERGES:
            raise ValueError(f"Invalid merge {old} -> {new}")
        a, b = by_id[old], by_id[new]
        if a["label"] == "Technique":
            if old in CROSS_CATALOGUE_IDENTITIES:
                old_name, new_name = CROSS_CATALOGUE_IDENTITIES[old]
                if b["label"] != "Technique" or a["name"] != old_name or b["name"] != new_name:
                    raise ValueError(f"Cross-catalogue identity mismatch: {old} -> {new}")
                b["alternate_names"] = list(dict.fromkeys([*b.get("alternate_names", []), old_name]))
                b["martial_arts"] = sorted({x for x in [a.get("martial_art"), b.get("martial_art")] if x})
                b["merged_categories"] = sorted({x for x in [a.get("category"), b.get("category")] if x})
                b["merged_source_urls"] = list(dict.fromkeys(
                    [*b.get("merged_source_urls", []), "https://www.kodokan.org/en/techniques/names-of-judo-techniques/"]))
            elif b["label"] != "Technique" or a["name"].casefold() != b["name"].casefold():
                raise ValueError(f"Technique identity mismatch: {old} -> {new}")
        elif a["label"] != "Alias" or b["label"] not in ("Position", "Technique"):
            raise ValueError(f"Alias identity mismatch: {old} -> {new}")
        elif not any(e["type"] == "ALIASED_AS" and e["source_id"] == new
                     and e["target_id"] == old for e in edges):
            raise ValueError(f"Missing explicit alias link: {old} -> {new}")
        b.setdefault("merged_ids", []).append(old)
        if a["label"] == "Alias":
            b.setdefault("alternate_names", []).append(a["name"])
        b.setdefault("merged_source_ids", [])
        if a.get("source_id") and a["source_id"] not in b["merged_source_ids"]:
            b["merged_source_ids"].append(a["source_id"])

    result_edges = []
    seen_edges = set()
    for original in edges:
        e = dict(original)
        a, b = e["source_id"], e["target_id"]
        e["source_id"], e["target_id"] = MERGES.get(a, a), MERGES.get(b, b)
        if e.get("via_technique") in MERGES:
            e["via_technique"] = MERGES[e["via_technique"]]
        if e["source_id"] == e["target_id"] and e["type"] in ("ALIASED_AS", "SHARES_TECHNIQUE_FAMILY", "CORRESPONDS_TO"):
            continue  # Identity links become redundant after consolidation.
        identity = repr(sorted(e.items()))
        if identity not in seen_edges:
            seen_edges.add(identity)
            result_edges.append(e)

    if len(JUDO_ENGLISH) != 100:
        raise ValueError("Expected 100 reviewed Judo display names")
    category_names = {
        "Te-waza": "Hand techniques", "Koshi-waza": "Hip techniques",
        "Ashi-waza": "Foot and leg techniques", "Ma-sutemi-waza": "Rear sacrifice techniques",
        "Yoko-sutemi-waza": "Side sacrifice techniques", "Osaekomi-waza": "Holding techniques",
        "Shime-waza": "Choking techniques", "Kansetsu-waza": "Joint-lock techniques",
    }
    result_nodes = []
    for n in nodes:
        if n["id"] in MERGES:
            continue
        n = dict(n)
        original_name = n["name"]
        n["canonical_name"] = original_name
        if n["id"].startswith("TECH-JUDO-"):
            index = int(n["id"].rsplit("-", 1)[1]) - 1
            english = {"TECH-JUDO-020": "Lifting-pulling hip throw",
                       "TECH-JUDO-079": "Normal cross collar choke"}.get(n["id"], JUDO_ENGLISH[index])
            n["canonical_name"] = english
            n["english_name"] = english
            n["alternate_names"] = list(dict.fromkeys([*n.get("alternate_names", []), original_name]))
            n["name"] = f"{english} ({original_name})"
            n["english_name_type"] = "descriptive translation"
        elif n["id"] == "POS-KESA-GATAME" or n["id"].startswith("CAT-JUDO-"):
            english = "Scarf hold" if n["id"] == "POS-KESA-GATAME" else category_names[original_name]
            n["canonical_name"] = english
            n["english_name"] = english
            n["alternate_names"] = [original_name]
            n["name"] = f"{english} ({original_name})"
        elif n["id"] in DISPLAY_ALTERNATES:
            alternatives = list(dict.fromkeys([*n.get("alternate_names", []), *DISPLAY_ALTERNATES[n["id"]]]))
            n["alternate_names"] = alternatives
            n["english_name"] = original_name
            n["name"] = f"{original_name} ({' / '.join(alternatives)})"
        result_nodes.append(n)
    return result_nodes, result_edges
