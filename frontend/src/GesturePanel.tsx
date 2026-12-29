'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { SelectedHandInterpreter, type HandControlMode, type GestureAction } from './gestureNavigation';

export function GesturePanel({onAction,onClose,canvasRef}:{onAction:(action:GestureAction)=>string|undefined;onClose:()=>void;canvasRef:RefObject<HTMLElement|null>}) {
  const video=useRef<HTMLVideoElement>(null);
  const stream=useRef<MediaStream|null>(null);
  const tracker=useRef<HandLandmarker|null>(null);
  const frame=useRef(0),generation=useRef(0);
  const actionRef=useRef(onAction);actionRef.current=onAction;
  const [state,setState]=useState<'off'|'starting'|'on'>('off');
  const [message,setMessage]=useState('Camera is off.');
  const [pointer,setPointer]=useState<{x:number;y:number;progress:number;name?:string}|null>(null);
  const [handMode,setHandMode]=useState<HandControlMode>('one');
  const handModeRef=useRef(handMode);handModeRef.current=handMode;
  const [sensitivity,setSensitivity]=useState(1);
  const sensitivityRef=useRef(sensitivity);sensitivityRef.current=sensitivity;
  function release(){
    generation.current++;
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
    tracker.current?.close();tracker.current=null;
    if(video.current)video.current.srcObject=null;
  }
  function stop(){release();setState('off');setPointer(null);setMessage('Camera is off.');actionRef.current({kind:'idle'});}
  useEffect(()=>()=>{
    generation.current++;cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
    tracker.current?.close();tracker.current=null;
  },[]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop()};
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  // The handler uses refs for live camera resources.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  async function start(){
    if(!navigator.mediaDevices?.getUserMedia){setMessage('Camera access needs HTTPS or localhost and a supported browser.');return}
    release();const token=generation.current;
    setState('starting');setMessage('Requesting camera access…');
    try{
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640,height:480},audio:false});
      if(token!==generation.current){media.getTracks().forEach(t=>t.stop());return}
      stream.current=media;
      const el=video.current;if(!el)throw new Error('Camera preview unavailable.');
      el.srcObject=media;await el.play();
      setMessage('Loading hand tracker…');
      const {HandLandmarker,FilesetResolver}=await import('@mediapipe/tasks-vision');
      const base=(process.env.NEXT_PUBLIC_GRAPH_BASE_PATH||'')+'/gesture';
      const files=await FilesetResolver.forVisionTasks(base+'/wasm');
      if(token!==generation.current)return;
      const landmarker=await HandLandmarker.createFromOptions(files,{
        baseOptions:{modelAssetPath:base+'/hand_landmarker.task',delegate:'CPU'},
        runningMode:'VIDEO',numHands:2
      });
      if(token!==generation.current){landmarker.close();return}
      tracker.current=landmarker;
      const interpreter=new SelectedHandInterpreter();
      let lastTime=-1,lastRun=0,lastMessage='';
      const tick=(time:number)=>{
        if(token!==generation.current)return;
        if(time-lastRun>=65&&el.readyState>=2&&el.currentTime!==lastTime){
          lastRun=time;lastTime=el.currentTime;
          try{
            const hands=landmarker.detectForVideo(el,time).landmarks;
            const actions=interpreter.update(hands,time,sensitivityRef.current,handModeRef.current);
            let nextPointer:typeof pointer=null;
            const selected=handModeRef.current;
            const mode=actions.find(a=>a.kind!=='idle')?.kind||'tracking';
            const messages:Record<string,string>={orbit:'Open palm · orbit',pan:selected==='two'?'Two palms · pan':'Pinch · pan',
              zoom:selected==='two'?'Two palms · zoom':'Fist · move up or down to zoom',
              rotate:'Two palms · rotate',pointer:selected==='two'?'Point + pinch · select':'Point · hold to focus',
              focus:'Node focused',tracking:selected==='two'?'Two-hand mode':'One-hand mode'};
            const msg=hands.length<(selected==='two'?2:1)
              ?(selected==='two'?'Show both hands to the camera':'Show one hand to the camera')
              :messages[mode]||'Adjust hand pose';
            for(const a of actions){
              if(a.kind==='pointer'){
                const name=actionRef.current(a);nextPointer={x:a.x,y:a.y,progress:a.progress,name};
              }else if(a.kind==='focus'){actionRef.current(a)}
              else if(a.kind!=='idle')actionRef.current(a);
            }
            if(!nextPointer)actionRef.current({kind:'idle'});
            setPointer(nextPointer);
            if(msg!==lastMessage){lastMessage=msg;setMessage(msg)}
          }catch{
            release();setState('off');setPointer(null);setMessage('Hand tracking stopped. Try starting the camera again.');return;
          }
        }
        frame.current=requestAnimationFrame(tick);
      };
      setState('on');setMessage(handModeRef.current==='two'?'Show both hands to the camera':'Show one hand to the camera');
      frame.current=requestAnimationFrame(tick);
    }catch(err){
      if(token!==generation.current)return;
      release();setState('off');setPointer(null);
      const name=err instanceof Error?err.name:'';
      setMessage(name==='NotAllowedError'?'Camera permission was denied.':name==='NotFoundError'?'No camera was found.':'Could not start hand tracking. Check the camera and try again.');
    }
  }
  return <>
    {pointer&&canvasRef.current&&createPortal(<div className="gesturePointer" style={{left:pointer.x*100+'%',top:pointer.y*100+'%'}} aria-hidden="true">
      <svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="17" fill="none" stroke="#84a5bd" strokeWidth="2"/>
        <circle cx="22" cy="22" r="17" fill="none" stroke="#78e4c3" strokeWidth="3" pathLength="100" strokeDasharray={pointer.progress*100+' 100'} transform="rotate(-90 22 22)"/></svg>
      {pointer.name&&<span>{pointer.name}</span>}</div>,canvasRef.current)}
    <aside className="gesturePanel" aria-label="Hand gesture controls">
      <header><strong>Hand gestures</strong><button onClick={()=>{stop();onClose()}} aria-label="Close hand gestures">×</button></header>
      <video ref={video} autoPlay muted playsInline className={state==='on'?'gestureVideo':'gestureVideo hidden'}/>
      <p role="status">{message}</p>
      {state==='off'?<button className="gestureStart" onClick={start}>Enable camera</button>:
        <button className="gestureStart" onClick={stop}>{state==='starting'?'Cancel':'Stop camera'}</button>}
      <fieldset className="gestureMode"><legend>Control mode</legend>
        <div role="group" aria-label="Hand control mode">
          {(['one','two'] as const).map(mode=><button key={mode} type="button"
            aria-pressed={handMode===mode} onClick={()=>{
              handModeRef.current=mode;setHandMode(mode);setPointer(null);
              actionRef.current({kind:'idle'});
              if(state==='on')setMessage(mode==='two'?'Show both hands to the camera':'Show one hand to the camera');
            }}>{mode==='one'?'One hand':'Two hands'}</button>)}
        </div>
      </fieldset>
      <label>Sensitivity {sensitivity.toFixed(1)}×<input type="range" min=".5" max="2" step=".1" value={sensitivity}
        onChange={e=>setSensitivity(+e.target.value)}/></label>
      <details open={handMode==='two'} key='two'><summary>Two hands</summary><ul>
        <li>Two open palms · move together to pan</li>
        <li>Spread or bring palms together · zoom</li>
        <li>Turn the line between palms · rotate in 3D</li>
        <li>Point with one hand and pinch with the other · activate</li>
      </ul></details>
      <details open={handMode==='one'} key='one'><summary>One hand</summary><ul>
        <li>Open palm · orbit in 3D, pan in 2D</li>
        <li>Pinch thumb and index · drag to pan</li>
        <li>Fist · move up or down to zoom</li>
        <li>Point · hold over a node or toolbar button to activate</li>
      </ul></details>
      <small>Point at toolbar buttons and hold to activate in one-hand mode. In two-hand mode, point and pinch. Camera frames are processed in this browser. Turning off this panel stops the camera.</small>
    </aside>
  </>;
}
