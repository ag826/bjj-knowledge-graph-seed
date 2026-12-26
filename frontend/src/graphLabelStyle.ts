export const edgeLabelColor = '#d8ad79';

export function nodeLabelColor(color:string):string {
  const hex=color.match(/^#([0-9a-f]{6})$/i)?.[1];
  if(!hex)return '#c8d8e6';
  const rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
  return '#'+rgb.map(c=>Math.round(c*.65+255*.35).toString(16).padStart(2,'0')).join('');
}

// Gentle scaling keeps text readable without growing as fast as graph geometry.
export function labelVisualScale(zoom:number){
  return Math.round(Math.max(.55,Math.min(1.8,Math.pow(Math.max(.05,zoom),.5)))*20)/20;
}

export function relationshipLabel(text:string){
  return text.toLowerCase().replace(/(^|\n)([a-z])/g,(_,prefix:string,letter:string)=>prefix+letter.toUpperCase());
}
