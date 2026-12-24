import React from "react";
// Asal pehli wali simple opening: logo + naam + progress. Halki CSS,
// kamzor phone par smooth, sirf ek dafa (App session me yaad rakhta hai).
export default function OpeningSplash({visible,progress,logoSrc,onSkip}:{visible:boolean;progress:number;logoSrc:string;onSkip:()=>void}){
  if(!visible) return null;
  const p=Math.max(0,Math.min(100,Math.round(progress)));
  return <div onClick={onSkip} className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#E21B70] text-white select-none" role="presentation" aria-label="Dadu Food">
    <style>{`@keyframes daduPop{from{opacity:0;transform:scale(.88)}to{opacity:1;transform:scale(1)}}`}</style>
    <div style={{animation:"daduPop .35s ease-out both"}} className="flex flex-col items-center px-6 text-center">
      <img src={logoSrc} alt="Dadu Food" className="w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover border-4 border-white shadow-xl"/>
      <h1 className="mt-5 text-3xl sm:text-5xl font-black tracking-[0.18em] uppercase">Dadu Food</h1>
      <p className="mt-2 text-[11px] sm:text-xs font-bold tracking-[0.26em] uppercase text-white/90">Fresh Food · Dadu City</p>
      <div className="mt-8 w-[220px] h-1.5 bg-white/25 rounded-full overflow-hidden"><div className="h-full bg-white rounded-full origin-left" style={{transform:`scaleX(${p/100})`,transition:"transform 80ms linear"}}/></div>
      <p className="mt-2 text-[10px] font-bold tracking-[0.2em] text-white/80 tabular-nums">{p}%</p>
    </div>
  </div>;
}
