"use strict";

const groundDynamicsProfiles=new WeakMap();
function groundDynamicsProfile(s){
  let profile=groundDynamicsProfiles.get(s.plane);
  if(profile)return profile;
  const jet=s.plane.era==="jet",heavy=s.plane.era==="civil"&&s.plane.stall>175;
  profile={pressurePsi:heavy?185:jet?125:36,capacityPerKg:heavy?2.2:4.2,
    massFactor:heavy?210:jet?85:["ww1","ww2"].includes(s.plane.era)?38:10};
  groundDynamicsProfiles.set(s.plane,profile);return profile;
}
function groundDynamicsMass(s){
  return s.loading?.published?s.loading.mass:Math.max(420,(s.wingSpan??12)**2*groundDynamicsProfile(s).massFactor)*(s.loading?flightMassRatio(s):1);
}
function brakeGripDynamics(s,brake){
  const profile=groundDynamicsProfile(s);
  const wet=flightWeather[s.weatherPreset]?.wet===true&&s.groundContact?.kind==="runway";
  // FAA approximation for dynamic hydroplaning onset, in knots. Standing-water effects are simplified.
  const hydroplaningKnots=8.6*Math.sqrt(profile.pressurePsi);
  const hydro=wet?clamp((s.speed/.514444-hydroplaningKnots*.82)/(hydroplaningKnots*.42),0,1):0;
  const fade=1-clamp(((s.brakeTemperature??20)-420)/700,0,.68);
  const skid=s.antiSkid===false&&brake>.8&&s.speed>5?clamp(.28+hydro*.6,0,.9):hydro*.55;
  s.wheelSlip=s.rolling?skid:0;
  return Math.max(.12,(1-hydro*.78)*fade*(1-(s.tireWear??0)*.18)*(s.antiSkid===false?1-skid*.34:1));
}
function advanceBrakeDynamics(s,brakeDeceleration,dt){
  const profile=groundDynamicsProfile(s),mass=groundDynamicsMass(s);
  const altitude=s.y+(s.field?.elevation??0),ambient=clamp(15-.0065*altitude,-55,35);
  const initial=Number.isFinite(s.brakeTemperature)?s.brakeTemperature:20;
  const heat=mass*Math.max(0,s.speed)*Math.max(0,brakeDeceleration)*dt*.72;
  const referenceMass=s.loading?.published?s.loading.referenceMass:mass/(s.loading?flightMassRatio(s):1);
  const cooling=1-Math.exp(-dt*(.003+s.speed*.00012+(s.rolling?0:s.gearPosition*.018)));
  s.brakeTemperature=clamp(mix(initial,ambient,cooling)+heat/(referenceMass*profile.capacityPerKg),-60,1400);
  s.tireWear=clamp((s.tireWear??0)+(s.rolling?s.speed*(s.wheelSlip??0)*Math.max(0,brakeDeceleration)*dt*.0000007:0),0,1);
}
function advanceSuspensionDynamics(s,dt){
  const gear=s.undercarriage??={compression:0,rate:0,rotation:0,wheelSpeed:0};
  const supported=s.rolling&&s.gearPosition>.95&&s.groundContact?.kind!=="water";
  const unloading=clamp(s.speed/cleanStallSpeed(s),0,1);
  const roughness=(s.groundContact?.kind==="runway"?.005:.026)*clamp(s.speed/25,0,1);
  const texture=(Math.sin(s.x*.73+s.z*.91)+Math.sin(s.z*1.71)*.4)*roughness;
  const rest=supported?clamp(.27-.13*unloading*(1-s.spoilerPosition*.7)+texture,.04,.6):0;
  if(supported&&s.touchdownAt!==gear.contactAt&&s.elapsed-s.touchdownAt<.12){
    gear.rate+=s.touchdownForce*2.7;gear.contactAt=s.touchdownAt;
  }
  // Exact critically damped spring update remains stable when frame time changes.
  const omega=11,offset=gear.compression-rest,slope=gear.rate+omega*offset,decay=Math.exp(-omega*dt);
  const next=rest+(offset+slope*dt)*decay;
  gear.compression=clamp(next,0,.95);gear.rate=next===gear.compression?(gear.rate-omega*slope*dt)*decay:0;
  const wheelTarget=supported?s.speed/.29:0;
  gear.wheelSpeed=mix(gear.wheelSpeed??0,wheelTarget,1-Math.exp(-dt*(supported?9:.24)));
  gear.rotation=(gear.rotation+gear.wheelSpeed*dt)%turn;
}
