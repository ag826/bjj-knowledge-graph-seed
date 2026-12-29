import type { Edge } from './lib';
export type EdgePattern = 'solid'|'dashed'|'dotted';
export function edgePattern(e:Edge):EdgePattern {
  if(e.type==='VARIANT_OF'||e.type==='VARIATION_OF')return 'dashed';
  if(e.type!=='RESULTS_IN')return 'solid';
  if(e.props.inferred===true || String(e.props.verification_status).toLowerCase()==='unverified')return 'dotted';
  return e.props.outcome_stage==='follow_up'?'dashed':'solid';
}
export function edgeDescription(e:Edge):string {
  const stage=e.props.outcome_stage==='follow_up'?'Follow-up':e.props.outcome_stage==='direct'?'Direct landing':'';
  return [stage,e.props.condition,e.props.source_title].filter(Boolean).join(' · ');
}
