import {memo} from "react";
import type {Config} from "./classroom";

export function Wordmark(){
 return <div className="brand" aria-label="RoomTune">
 <svg aria-hidden viewBox="0 0 52 42" width="46" height="39">
 <g transform="skewX(-14)" fill="currentColor">
 {[14,28,40,24,12].map((h,i)=><rect key={i} x={10+i*8.5} y={(42-h)/2} width={6.2} height={h}/>)}
 </g></svg><b>RoomTune</b>
 </div>
}

export const SoundField=memo(function SoundField({mode}:{mode:Config["mode"]}){
 // Two families of wave fronts spread behind the room, independent of the
 // acoustic overlay. They carry no measurement or sensitivity information.
 return <div className="soundfield" aria-hidden="true">
 <div className="halfTone"/>
 <svg viewBox="0 0 1100 600" preserveAspectRatio="none" fill="none" key={mode}>
 {[0,1].map(side=><g className={"wave wave"+side} key={side}>
 {Array.from({length:24},(_,i)=>{
 const h=i*4.6,d=mode==="lecture"?1:-1;
 const path=side===0?
 `M -60 ${395+h} C 120 ${120+h*2.7*d}, 210 ${645-h*1.4}, 470 ${327+h*.7} S 800 ${310+h},1200 460`:
 `M 600 360 C 835 ${140+h*2}, 932 ${235+h*1.8*d}, 1160 ${48+h*1.5}`;
 return <path key={i} d={path} stroke="currentColor" strokeWidth={i%6===0?1.35:.8} vectorEffect="non-scaling-stroke"/>;
 })}
 </g>)}
 </svg>
 </div>
});

export function RoomTitle({config,preset}:{config:Config;preset:number}){
 const [first,last]=config.layout?["Custom","Layout"]:[["Concrete","Corner"],["Ceiling","Trap"],["IB Seminar","Room"]][preset];
 return <div className="roomTitle" key={first}>
 <div className="eyebrow"><i/> ROOM / 0{preset+1}</div>
 <h1><span>{first}</span><em>{last}</em></h1>
 <div className="dimension">{config.size.join(" × ")} M</div>
 </div>
}
