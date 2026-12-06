"use strict";

// Original, simplified game models. Profiles are tuning defaults, not OEM performance data.
const flightDynamicsProfiles=new WeakMap();
function flightDynamicsProfile(plane){
  if(flightDynamicsProfiles.has(plane))return flightDynamicsProfiles.get(plane);
  const jet=plane.era==="jet"||[4,5].includes(plane.configuration?.engineType)||["liner","wide","jumbo","double","concorde","rearjet","jet4","wide3","trijet","business"].includes(plane.shape);
  const fighter=plane.era==="jet"&&plane.max>1400;
  const fantasy=["oc-cocuk","gok-kusu-x1"].includes(plane.id);
  const profile={jet,fantasy,spoolUp:jet?3.6:plane.shape==="glider"?1:.62,spoolDown:jet?2.3:.43,
    aspectRatio:plane.shape==="glider"?18:fighter?4.2:jet?8:7.5,
    criticalMach:jet?(fighter?.94:plane.shape==="concorde"?1.12:.79):.63};
  flightDynamicsProfiles.set(plane,profile);return profile;
}
function advanceEngineDynamics(s,aero,requested,dt){
  const profile=flightDynamicsProfile(s.plane);
  const rising=requested>aero.spool;
  const response=(rising?profile.spoolUp:profile.spoolDown)*(rising?1.15-.45*aero.spool:1);
  aero.spool=mix(aero.spool,requested,1-Math.exp(-dt/response));
  s.engineN1=s.plane.shape==="glider"?0:s.robin?clamp(s.robin.rpm/robinMaximumRpm*100,0,110):
    (profile.jet?20+80*aero.spool:100*aero.spool)*enginePower(s);
}
function aerodynamicDragDynamics(s,p,coefficient,pressure){
  const profile=flightDynamicsProfile(s.plane),mach=p.aero.mach;
  // A bounded drag rise around the profile's critical Mach; fantasy aircraft keep their game performance.
  const compressibility=profile.fantasy?0:clamp((mach-profile.criticalMach)/.20,0,1);
  const waveDrag=compressibility**2*(profile.jet?1.55:.65)*p.densityRatio;
  const bankLift=1/Math.max(.45,Math.cos(s.roll));
  // Additional induced drag while banking, from Cdi = Cl² / (pi * AR * e).
  const induced=9.81*Math.max(0,bankLift**2-1)*Math.min(pressure,4)*Math.abs(coefficient)/(Math.PI*profile.aspectRatio*.82);
  const configuration=(s.gearPosition*.025+s.flapPosition*.045)*Math.min(pressure,7);
  const alphaExcess=Math.max(0,Math.abs(s.pitch-p.aero.path)-(12.8+1.5*s.flapPosition)*radians);
  s.buffet=clamp(alphaExcess*7+compressibility*.20,0,1);
  return waveDrag+induced+configuration;
}
