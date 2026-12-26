"use strict";

// Original simulator presentation. Aircraft physics remain in the flight model.
const simulatorView={focus:true,info:true,tools:false,systems:false,aircraft:null};
const simulatorCameraNames=["Pilot koltuğu","Takip kamerası","Dış kamera","Sol kanat","Sağ kanat","Kule kamerası"];
function simulatorClass(name,on){sim.classList[on?"add":"remove"](name);}
function simulatorText(id,value){const node=$(id),text=String(value);if(node.textContent!==text)node.textContent=text;}
function syncSimulatorChrome(){
  simulatorClass("sim-focus",simulatorView.focus);
  simulatorClass("sim-tools-open",simulatorView.tools);
  simulatorClass("sim-systems-open",simulatorView.systems);
  simulatorClass("sim-info-hidden",!simulatorView.info);
  $("sim-focus-toggle").setAttribute("aria-pressed",String(simulatorView.focus));
  $("sim-tools-toggle").setAttribute("aria-expanded",String(simulatorView.tools));
  $("sim-systems-toggle").setAttribute("aria-expanded",String(simulatorView.systems));
  $("sim-info-toggle").setAttribute("aria-pressed",String(simulatorView.info));
}
function simulatorCameraIndex(s){return s.simCamera==="left"?3:s.simCamera==="right"?4:s.simCamera==="tower"?5:s.camera===1?0:s.camera===0?1:2;}
function updateSimulatorView(s){
  if(simulatorView.aircraft!==s){
    simulatorView.aircraft=s;simulatorView.tools=false;simulatorView.systems=false;syncSimulatorChrome();
  }
  const unavailable=!!s.impact||!!groundPerson(s)||!!s.cabin?.active||spaceReplacesWorld(s);
  $("sim-view-controls").hidden=unavailable;
  $("sim-flight-info").hidden=unavailable;
  const airspeed=(s.aero?.indicated??s.speed)*metersPerSecondToKnots;
  const velocity=Math.max(0,s.speed*Math.cos(s.aero?.path??0));
  const vx=Math.sin(s.yaw)*velocity+(s.rolling?0:s.windX),vz=Math.cos(s.yaw)*velocity+(s.rolling?0:s.windZ);
  simulatorText("sim-ias",Math.round(airspeed));
  simulatorText("sim-alt",number.format(Math.round((s.y-1.8+(s.field?.elevation??0))*metersToFeet)));
  simulatorText("sim-heading",deckHeading(s.yaw+(s.field?.heading??0)));
  simulatorText("sim-vs",(s.vY>=0?"+":"")+number.format(Math.round(s.vY*metersToFeet*60)));
  simulatorText("sim-gs",Math.round(Math.hypot(vx,vz)*metersPerSecondToKnots));
  simulatorText("sim-deck-name",s.plane.maker+" · "+s.plane.name);
  const index=simulatorCameraIndex(s);
  simulatorText("sim-camera-label",simulatorCameraNames[index]);
  $("cockpit-panel").setAttribute("data-layout",airframeFor(s.plane)?.cockpit??"default");
  for(let i=0;i<6;i++)$("sim-camera-"+(i+1)).setAttribute("aria-pressed",String(i===index));
  $("sim-zoom").value=String(Math.round((s.viewZoom??1)*100));
  simulatorText("sim-zoom-value",(s.viewZoom??1).toFixed(2).replace(".",",")+"×");
}
function selectSimulatorCamera(index){
  if(!flight||flight.ended||groundPerson(flight)||flight.cabin?.active||spaceReplacesWorld(flight))return;
  if(typeof photoMode!=="undefined"&&photoMode)closePhotoMode(false);
  flight.camera=index===0?1:index===1?0:2;
  flight.simCamera=index===3?"left":index===4?"right":index===5?"tower":null;
  delete flight.towerView;
  if(index===0){flight.lookYaw=flight.lookPitch=0;delete flight.viewLook;}
  showFlightMessage(flight,simulatorCameraNames[index],1.4);updateHud();renderFlight();
}
function setSimulatorZoom(value){
  if(!flight)return;
  flight.viewZoom=clamp(value,.7,1.55);updateSimulatorView(flight);renderFlight();
}
function resetSimulatorLook(){
  if(!flight)return;
  flight.lookYaw=flight.lookPitch=0;flight.viewZoom=1;delete flight.viewLook;
  updateSimulatorView(flight);renderFlight();
}
function handleSimulatorViewKey(event){
  if(flight.cabin?.active||groundPerson(flight)||spaceReplacesWorld(flight))return false;
  const digit=/^Digit([1-6])$/.exec(event.code);
  if(digit){if(!event.repeat)selectSimulatorCamera(Number(digit[1])-1);return true;}
  if(event.code==="F3"){if(!event.repeat){simulatorView.info=!simulatorView.info;syncSimulatorChrome();}return true;}
  if(event.code==="Home"){resetSimulatorLook();return true;}
  if(event.code==="Equal"||event.code==="Minus"){setSimulatorZoom((flight.viewZoom??1)+(event.code==="Equal"?.05:-.05));return true;}
  return false;
}
function simulatorHeadLook(s){
  const now=(globalThis.performance?.now?.()??Date.now())/1000;
  const yaw=s.lookYaw??0,pitch=s.lookPitch??0;
  if(!s.viewLook)s.viewLook={yaw,pitch,time:now};
  const pose=s.viewLook,blend=1-Math.exp(-clamp(now-pose.time,0,.1)*18);
  pose.yaw=mix(pose.yaw,yaw,blend);pose.pitch=mix(pose.pitch,pitch,blend);pose.time=now;
  return pose;
}
function simulatorCameraPose(s,pos,model){
  if(!s.simCamera)return null;
  const axes=aircraftAxes(s.yaw,s.pitch,s.roll);
  if(s.simCamera==="left"||s.simCamera==="right"){
    const side=s.simCamera==="left"?-1:1;
    return {eye:add(add(add(pos,times(axes.right,side*model.span*.63)),times(axes.up,1.8+model.span*.065)),times(axes.forward,-model.length*.24)),
      target:add(add(pos,times(axes.forward,model.length*.65)),times(axes.right,side*model.span*.1))};
  }
  if(s.simCamera==="tower"){
    if(!s.towerView||Math.hypot(s.x-s.towerView[0],s.z-s.towerView[2])>8000){
      const x=s.x+420*Math.cos(s.yaw)+580*Math.sin(s.yaw),z=s.z-420*Math.sin(s.yaw)+580*Math.cos(s.yaw);
      s.towerView=[x,Math.max(ground(x,z,s.field)+32,s.y+25),z];
    }
    return {eye:[...s.towerView],target:add(pos,[0,1,0])};
  }
  return null;
}
function drawSimulatorEngineDisplay(canvas,s){
  const ctx=canvas?.getContext("2d");if(!ctx)return;
  ctx.fillStyle="#080e12";ctx.fillRect(0,0,260,225);
  deckText(ctx,"UÇAK SİSTEMLERİ",130,22,"#b8d8d2",13);
  const power=clamp(s.detailedFlight&&s.realismPack?(s.engineN1??0):s.throttle*enginePower(s)*100,0,110);
  ctx.beginPath();ctx.arc(130,87,44,Math.PI*.8,Math.PI*2.2);ctx.strokeStyle="#253a40";ctx.lineWidth=6;ctx.stroke();
  ctx.beginPath();ctx.arc(130,87,44,Math.PI*.8,Math.PI*(.8+1.4*Math.min(1,power/100)));ctx.strokeStyle=s.engineFire?"#ff9473":"#83e3bb";ctx.stroke();
  deckText(ctx,power.toFixed(0)+"%",130,91,"#c5ffe4",27);
  deckText(ctx,s.engineFire?"MOTOR YANGINI":"MOTOR GÜCÜ",130,112,s.engineFire?"#ff9473":"#8ba9ac",11);
  const fuel=s.loading?s.loading.unlimitedFuel?"∞":number.format(Math.round(s.loading.fuel))+" kg":"—";
  const rows=[["YAKIT",fuel],["FREN",Math.round(s.brakeTemperature??20)+" °C"],
    ["FLAP",Math.round(s.flapPosition*100)+"%"],["TAKIM",s.gearPosition>.95?"AÇIK":s.gearPosition<.05?"KAPALI":"HAREKET"]];
  for(let i=0;i<rows.length;i++){
    const y=145+i*21;deckText(ctx,rows[i][0],16,y,"#8aa6aa",11,"left");
    deckText(ctx,rows[i][1],244,y,i===1&&s.brakeTemperature>420?"#ffba7b":"#b5efce",13,"right");
  }
}
$("sim-focus-toggle").addEventListener("click",()=>{simulatorView.focus=!simulatorView.focus;syncSimulatorChrome();});
$("sim-info-toggle").addEventListener("click",()=>{simulatorView.info=!simulatorView.info;syncSimulatorChrome();});
$("sim-tools-toggle").addEventListener("click",()=>{simulatorView.tools=!simulatorView.tools;syncSimulatorChrome();});
$("sim-systems-toggle").addEventListener("click",()=>{simulatorView.systems=!simulatorView.systems;syncSimulatorChrome();});
for(let i=0;i<6;i++)$("sim-camera-"+(i+1)).addEventListener("click",()=>selectSimulatorCamera(i));
$("sim-zoom").addEventListener("input",()=>setSimulatorZoom(Number($("sim-zoom").value)/100));
$("sim-look-reset").addEventListener("click",resetSimulatorLook);
canvas.addEventListener("wheel",event=>{
  if(!flight||paused||flight.ended||flight.cabin?.active||groundPerson(flight)||spaceReplacesWorld(flight)||photoMode)return;
  if(event.ctrlKey||event.metaKey)return;
  event.preventDefault();setSimulatorZoom((flight.viewZoom??1)-clamp(event.deltaY,-120,120)*.001);
},{passive:false});
$("simulator-quick").addEventListener("click",()=>{
  freeAirport=airportById.get("LTFM");$("mode").value="free";
  showBrief(fleet.find(plane=>plane.id==="b737-800"),"thy");
  $("initial-camera").value="1";$("cockpit-mode").value="panel";$("physics-profile").value="detailed";
  $("realism-pack").checked=true;$("anti-skid").checked=true;$("auto-collision").checked=false;
  $("start").value="air";$("flight-lighting").value="sunset";$("weather-profile").value="clear";
  $("fire-mode").value="off";$("wing-damage").value="off";$("wind-level").value="off";$("cabin-start").value="pilot";
  syncWindOptions();syncFlightLoadingOptions();syncBriefRoute();
  simulatorView.focus=true;syncSimulatorChrome();
});
syncSimulatorChrome();
