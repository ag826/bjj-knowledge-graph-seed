import React from 'react';
const paths: Record<string, React.ReactNode> = {
  graph: <><circle cx="5" cy="12" r="2.5"/><circle cx="15" cy="5" r="2.5"/><circle cx="19" cy="17" r="2.5"/><path d="m7 10 6-4m-6 7 10 3m-1-9 2 8"/></>,
  tree: <><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5H5v5m7-5h7v5"/></>,
  route: <><circle cx="5" cy="18" r="3"/><circle cx="19" cy="5" r="3"/><path d="M8 18h7a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8h5"/></>,
  book: <><path d="M12 6c-3-3-7-3-10-2v15c4-1 7 0 10 3 3-3 6-4 10-3V4c-3-1-7-1-10 2zm0 0v16"/></>,
  activity: <><path d="M2 12h5l3-8 4 16 3-8h5"/></>,
  search: <><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></>,
  sliders: <><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="9" cy="5" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="19" r="2" fill="currentColor"/></>,
  chevron: <path d="m9 6 6 6-6 6"/>, down: <path d="m6 9 6 6 6-6"/>,
  plus: <path d="M12 5v14M5 12h14"/>, minus: <path d="M5 12h14"/>,
  fit: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>,
  layers: <><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></>,
  external: <><path d="M13 4h7v7m0-7-9 9"/><path d="M10 5H5v15h15v-6"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  focus: <><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/></>,
  menu: <path d="M3 6h18M3 12h18M3 18h18"/>,
  link: <><path d="m9 15 6-6m-8 3-3 3a4 4 0 0 0 6 6l4-4m-4-10 4-4a4 4 0 0 1 6 6l-3 3"/></>
};
export function Icon({name, size=20}: {name:string; size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.graph}</svg>;
}
