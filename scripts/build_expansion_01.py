"""Build a source-located supplement from manually reviewed public technique pages.

Only factual start/end/category/context fields and independently worded reaction
labels are recorded. No instructional prose or ruleset claims are imported.
"""
import json
from pathlib import Path

BASE = "https://jiujitsuauthority.com/grapplepedia/techniques/"
# slug, name, category, start, outcome, context, defensive reaction
ROWS = [
("cross-collar-choke","Cross collar choke","Submission","CLOSED-GUARD","SUBMISSION","gi","Strip the collar grip"),
("straight-ankle-lock","Straight ankle lock","Submission","SINGLE-LEG-X","SUBMISSION","both","Hide the heel"),
("inside-heel-hook-saddle","Inside heel hook from saddle","Submission","SADDLE","SUBMISSION","nogi","Clear the knee line"),
("toe-hold","Toe hold","Submission","SADDLE","SUBMISSION","both","Straighten the leg"),
("kneebar","Kneebar","Submission","SADDLE","SUBMISSION","both","Stack toward the attack"),
("americana","Americana from side control","Submission","SIDE-CONTROL","SUBMISSION","both","Straighten the arm"),
("arm-triangle-choke","Arm triangle choke","Submission","SIDE-CONTROL","SUBMISSION","both","Retract the trapped elbow"),
("paper-cutter-choke","Paper cutter choke","Submission","SIDE-CONTROL","SUBMISSION","gi","Frame against the forearm"),
("north-south-choke","North-south choke","Submission","NORTH-SOUTH","SUBMISSION","both","Turn in to recover guard"),
("armbar-from-mount","Armbar from mount","Submission","MOUNT","SUBMISSION","both","Hitchhiker escape"),
("ezekiel-choke","Ezekiel choke from mount","Submission","MOUNT","SUBMISSION","gi","Bridge and recover half guard"),
("rear-naked-choke","Rear naked choke","Submission","BACK-CONTROL","SUBMISSION","both","Two-on-one wrist defense"),
("bow-and-arrow-choke","Bow and arrow choke","Submission","BACK-CONTROL","SUBMISSION","gi","Strip the collar grip"),
("armbar-from-back","Armbar from back control","Submission","BACK-CONTROL","SUBMISSION","both","Stack toward the attack"),
("waiter-sweep","Waiter sweep","Sweep","DEEP-HALF","SIDE-CONTROL","both","Widen the free-leg base"),
("butterfly-sweep","Butterfly sweep","Sweep","BUTTERFLY-GUARD","MOUNT","both","Post the free hand"),
("scissor-sweep","Scissor sweep","Sweep","CLOSED-GUARD","MOUNT","gi","Strip the sleeve grip"),
("standing-guard-break","Standing guard break","Passing","CLOSED-GUARD-TOP","HEADQUARTERS","both","Pull the standing passer down"),
("toreando-pass","Toreando pass","Passing","OPEN-GUARD-TOP","SIDE-CONTROL","both","Control the passer's wrists"),
("over-under-pass","Over-under pass","Passing","OPEN-GUARD-TOP","SIDE-CONTROL","both","Free the trapped leg"),
("double-under-pass","Double under pass","Passing","OPEN-GUARD-TOP","SIDE-CONTROL","both","Frame against the hips"),
("body-lock-pass","Body lock pass","Passing","OPEN-GUARD-TOP","SIDE-CONTROL","both","Frame inside the body lock"),
("leg-drag-pass","Leg drag pass","Passing","OPEN-GUARD-TOP","LEG-DRAG","both","Hip escape and re-square"),
("knee-cut-pass","Knee cut pass","Passing","HEADQUARTERS","SIDE-CONTROL","both","Hook the cutting leg"),
("long-step-pass","Long step pass","Passing","HEADQUARTERS","SIDE-CONTROL","both","Recover guard under the stepping leg"),
("underhook-half-guard-pass","Underhook half guard pass","Passing","HALF-GUARD-TOP","SIDE-CONTROL","both","Establish a knee shield"),
("double-leg-takedown","Double leg takedown","Takedown","STANDING","SIDE-CONTROL","both","Sprawl against the entry"),
("single-leg-takedown","Single leg takedown","Takedown","STANDING",None,"both","Whizzer and re-square"),
("front-headlock-escape","Front headlock escape","Escape","FRONT-HEADLOCK","CLINCH","both","Snap down again"),
("granby-roll","Granby roll","Escape","TURTLE","OPEN-GUARD","both","Secure the seatbelt grip"),
("sit-out","Sit-out","Escape","TURTLE","STANDING","both","Re-square behind"),
("side-control-escape","Side control escape","Escape","SIDE-CONTROL","OPEN-GUARD","both","Switch hips to retain the pin"),
("upa-escape","Upa escape","Escape","MOUNT","CLOSED-GUARD","both","Widen the base"),
("elbow-knee-escape","Elbow-knee escape","Escape","MOUNT","HALF-GUARD","both","Grapevine the legs"),
("back-escape","Back escape to half guard","Escape","BACK-CONTROL","HALF-GUARD","both","Re-hook the far shoulder"),
("guard-pull","Guard pull","Transition","STANDING","CLOSED-GUARD","both","Release grips and pass"),
("knee-shield-entry","Knee shield entry","Transition","HALF-GUARD","KNEE-SHIELD","both","Collapse the knee line"),
("x-guard-entry","X-guard entry","Transition","BUTTERFLY-GUARD","X-GUARD","both","Sprawl before the entry"),
("mount-transition","Mount transition","Transition","SIDE-CONTROL","MOUNT","both","Catch half guard with the knee"),
("s-mount-climb","S-mount climb","Transition","MOUNT","S-MOUNT","both","Elbow-knee escape during the climb"),
("leg-drag-finish","Leg drag finish","Transition","LEG-DRAG","SIDE-CONTROL","both","Wrestle up with an underhook"),
("turtle-back-take","Turtle back take","Transition","TURTLE","BACK-CONTROL","both","Sit out of the seatbelt grip"),
]
POSITIONS = {"SADDLE":"Saddle","DEEP-HALF":"Deep half guard","HEADQUARTERS":"Headquarters",
             "LEG-DRAG":"Leg drag position","FRONT-HEADLOCK":"Front headlock","CLINCH":"Clinch",
             "MOUNT-BOTTOM":"Mount bottom","SIDE-CONTROL-BOTTOM":"Side control bottom",
             "BACK-DEFENSE":"Back defense","TURTLE-BOTTOM":"Turtle bottom",
             "FRONT-HEADLOCK-DEFENSE":"Front headlock defense"}
EXISTING = {"armbar-from-mount":"TECH-WBC-009"}
CATS = {"Submission":"SUBMISSION","Sweep":"SWEEP","Passing":"PASSING","Takedown":"TAKEDOWN",
        "Escape":"ESCAPE","Transition":"TRANSITION"}
nodes, edges = [], []
def slug(s):
    import re
    return re.sub(r"[^A-Z0-9]+","-",s.upper()).strip("-")
def add_node(id,label,name,category,url,context="unknown",description=""):
    nodes.append(dict(id=id,label=label,name=name,canonical_name=name,category=category,
        description=description,applicability=context,source_id="SRC-GRAPPLEPEDIA",
        source_url=url,source_title="Grapplepedia",source_locator=name,
        extraction_method="manual_public_page",verification_status="Reviewed",
        reviewer="public page review",martial_art="BJJ"))
def add_edge(a,b,kind,url,locator,context="both",role=""):
    edges.append(dict(source_id=a,target_id=b,type=kind,source_ref="SRC-GRAPPLEPEDIA",
        source_url=url,source_title="Grapplepedia",source_locator=locator,
        extraction_method="manual_public_page",verification_status="Reviewed",
        reviewer="public page review",confidence=0.75,inferred=False,context=context,role=role,
        evidence="Public page lists this connection"))
POSITION_PAGES = {"MOUNT-BOTTOM":"upa-escape/","SIDE-CONTROL-BOTTOM":"side-control-escape/",
                  "BACK-DEFENSE":"back-escape/","TURTLE-BOTTOM":"granby-roll/",
                  "FRONT-HEADLOCK-DEFENSE":"front-headlock-escape/"}
for id,name in POSITIONS.items():
    add_node("POS-"+id,"Position",name,"position",
             BASE+({"SADDLE":"inside-heel-hook-saddle/","DEEP-HALF":"waiter-sweep/",
                      "HEADQUARTERS":"standing-guard-break/","LEG-DRAG":"leg-drag-pass/",
                      "FRONT-HEADLOCK":"front-headlock-escape/","CLINCH":"front-headlock-escape/"} .get(id, POSITION_PAGES.get(id))))
reaction_ids={}
for page,name,cat,start,end,context,reaction in ROWS:
    url=BASE+page+"/"
    tid=EXISTING.get(page,"TECH-GP-"+slug(page))
    if page not in EXISTING:
        description=f"{cat} listed from {start.replace('-',' ').lower()}."
        add_node(tid,"Technique",name,cat,url,context,description)
        add_edge(tid,"CAT-"+CATS[cat],"CLASSIFIED_AS",url,"Technique category",context)
        add_edge(tid,"SRC-GRAPPLEPEDIA","DOCUMENTED_BY",url,"Technique page",context)
    start={"upa-escape":"MOUNT-BOTTOM","elbow-knee-escape":"MOUNT-BOTTOM",
           "side-control-escape":"SIDE-CONTROL-BOTTOM","back-escape":"BACK-DEFENSE",
           "granby-roll":"TURTLE-BOTTOM","sit-out":"TURTLE-BOTTOM",
           "front-headlock-escape":"FRONT-HEADLOCK-DEFENSE"}.get(page,start)
    role="bottom" if start.endswith("BOTTOM") or start.endswith("DEFENSE") else "top" if start.endswith("TOP") else ""
    add_edge(tid,"POS-"+start,"AVAILABLE_FROM",url,"Start state",context,role)
    if end:
        target="OUTCOME-SUBMISSION" if end=="SUBMISSION" else "POS-"+end
        add_edge(tid,target,"RESULTS_IN",url,"Listed possible end state",context)
    rid="REACTION-GP-"+slug(reaction)
    if rid not in reaction_ids:
        reaction_ids[rid]=True
        add_node(rid,"OpponentReaction",reaction,"Defensive reaction",url,context,
                 "A defensive response described on the linked technique page.")
        add_edge(rid,"SRC-GRAPPLEPEDIA","DOCUMENTED_BY",url,"Defensive response",context)
    add_edge(tid,rid,"HAS_DEFENSIVE_RESPONSE",url,"How opponents counter it",context)
for n in nodes:
    if n["label"]=="Position":
        add_edge(n["id"],"SRC-GRAPPLEPEDIA","DOCUMENTED_BY",n["source_url"],"Position named in start or end state")
root=Path(__file__).resolve().parents[1]
out=root/"data/curated/approved/expansion_01.json"
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(json.dumps({"nodes":nodes,"relationships":edges},indent=2)+"\n")
print(len(nodes),"nodes,",len(edges),"claims")
