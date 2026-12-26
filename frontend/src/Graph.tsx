'use client';
import { useEffect, useRef } from 'react';
import cytoscape, { Core, ElementDefinition } from 'cytoscape';
import { Node, Edge, color, edgeKey } from './lib';
import { Icon } from './Icons';
export function Graph({nodes, edges, selected, onSelect, onExpand, tree}: {
  nodes: Node[]; edges: Edge[]; selected: string; onSelect: (id:string)=>void; onExpand: (id:string)=>void; tree: boolean
}) {
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const topology = useRef('');
  const callbacks = useRef({onSelect, onExpand});
  callbacks.current = {onSelect, onExpand};
  useEffect(() => {
    if (!container.current) return;
    const cy = cytoscape({container: container.current, minZoom: .25, maxZoom: 3, wheelSensitivity: .22,
      style: [
        { selector:'node', style: { 'background-color':'data(color)', 'border-color':'data(color)', 'border-width': 2,
          width: 33, height: 33, label:'data(name)', color:'#27384d', 'font-size': 13, 'font-weight': 600,
          'text-valign':'bottom', 'text-margin-y': 8, 'text-wrap':'wrap', 'text-max-width':'110px',
          'text-background-color':'#f8fafc', 'text-background-opacity':.94, 'text-background-padding':'3px',
          'overlay-opacity':0 } },
        { selector:'node[isPosition = 1]', style:{width:44,height:44,'background-opacity':1,'border-width':2.5} },
        { selector:'node.selected', style:{'background-opacity':1,'border-color':'data(color)','border-width':2,
          'font-size':13,'font-weight':700,'text-margin-y':10,'text-background-color':'#f8fafc'} },
        { selector:'node.dim', style:{opacity:.62} },
        { selector:'edge', style:{width:1.7,'line-color':'data(color)','target-arrow-color':'data(color)',
          'target-arrow-shape':'triangle','arrow-scale':.8,'curve-style':'bezier',opacity:.68} },
        { selector:'edge[dashed = 1]', style:{'line-style':'dashed'} },
        { selector:'edge.dim', style:{opacity:.13} },
        { selector:'edge.active', style:{width:2.5,opacity:1} }
      ]});
    let lastId = '', lastTime = 0;
    cy.on('tap', 'node', evt => {
      const id = evt.target.id(), now = Date.now();
      callbacks.current.onSelect(id);
      if (lastId === id && now-lastTime < 330) callbacks.current.onExpand(id);
      lastId=id; lastTime=now;
    });
    graph.current=cy;
    const observer = new ResizeObserver(() => cy.resize());
    observer.observe(container.current);
    return () => { observer.disconnect(); cy.destroy(); graph.current=null; };
  }, []);
  useEffect(() => {
    const cy=graph.current;
    if (!cy || !nodes.length) return;
    const signature = nodes.map(n=>n.id).sort().join('|') + ':' + edges.map(edgeKey).sort().join('|') + ':' + tree;
    if (signature === topology.current) return;
    topology.current = signature;
    const old = new Map(cy.nodes().map(n => [n.id(), n.position()]));
    const elements: ElementDefinition[] = [
      ...nodes.map((n, i) => ({data:{id:n.id,name:n.name,color:color(n),isPosition:n.label==='Position'?1:0},
        position: old.get(n.id) || {x:250+Math.cos(i*2.4)*120,y:230+Math.sin(i*2.4)*120} })),
      ...edges.map(e => ({data:{id:'e-'+edgeKey(e),source:e.source,target:e.target,
        color: e.type==='COUNTERS'||e.type==='HAS_DEFENSIVE_RESPONSE'?'#d45151':e.type==='CHAINS_TO'?'#8660cc':e.type==='DOCUMENTED_BY'?'#a2aab5':'#8ba5c4',
        dashed:e.type==='VARIANT_OF'||e.type==='VARIATION_OF'?1:0}}))
    ];
    cy.batch(() => {cy.elements().remove();cy.add(elements);});
    if (tree) {
      cy.layout({name:'breadthfirst', directed:true, padding:55, spacingFactor:1.4, animate:false} as cytoscape.LayoutOptions).run();
    } else {
      cy.layout({name:'cose', animate:false, padding:30, nodeRepulsion:()=>cy.width()<600?4500:8500, idealEdgeLength:()=>cy.width()<600?65:90,
        edgeElasticity:()=>80, gravity:.3, numIter:1000, randomize:false, fit:true} as cytoscape.LayoutOptions).run();
    }
  }, [nodes, edges, tree]);
  useEffect(() => {
    const cy=graph.current;
    if (!cy) return;
    cy.elements().removeClass('selected dim active');
    const n=cy.getElementById(selected);
    if (n.empty()) return;
    n.addClass('selected');
    const connected=n.connectedEdges();
    connected.addClass('active');
    cy.elements().difference(n.union(connected).union(connected.connectedNodes())).addClass('dim');
  }, [selected, nodes, edges]);
  function zoom(factor:number) {
    const cy=graph.current;
    if (!cy) return;
    cy.zoom({level:cy.zoom()*factor, renderedPosition:{x:cy.width()/2,y:cy.height()/2}});
  }
  return <div className="graphSurface">
    <div ref={container} className="cy" aria-label="Interactive knowledge graph"/>
    <div className="zoomControls">
      <button title="Zoom in" onClick={()=>zoom(1.25)}><Icon name="plus" size={17}/></button>
      <button title="Zoom out" onClick={()=>zoom(.8)}><Icon name="minus" size={17}/></button>
      <button title="Fit graph" onClick={()=>graph.current?.fit(undefined,45)}><Icon name="fit" size={17}/></button>
    </div>
  </div>;
}
