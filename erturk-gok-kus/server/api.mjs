const ID = /^[a-zA-Z0-9-]{1,48}$/;
const CODE = /^[A-HJ-NP-Z2-9]{7}$/;
const WALLET = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FRIEND_CODE = /^[0-9A-F]{14}$/;
const GIFT_AMOUNT = /^[1-9][0-9]{0,17}$/;
const colors = ["#81f1e9","#ff96cd","#d7f58e","#ffd27b","#c8aeff","#8ac5ff"];
const nameOf = (value, max) => typeof value === "string" ? [...value.replace(/[\p{Cc}\p{Cf}]/gu," ").trim()].slice(0,max).join("") : "";
const json = (data,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const error = (message,status=400) => json({error:message},status);
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeOf = () => [...crypto.getRandomValues(new Uint8Array(7))].map(value=>alphabet[value&31]).join("");
function readPaint(value){
  return typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():null;
}
function readAvatar(value){
  const jacket=readPaint(value?.jacket);
  if(!jacket||!["light","tan","brown","dark"].includes(value.skin)||!["bare","cap","headset"].includes(value.gear))return null;
  return {jacket,skin:value.skin,gear:value.gear};
}
function readRoomConditions(data){
  if(!Number.isInteger(data.variant)||data.variant<1||data.variant>90_000_000)return null;
  const airport=typeof data.airport==="string"&&/^[A-Z0-9-]{3,8}$/.test(data.airport)?data.airport:"LTFM";
  return {id:data.variant,airport};
}
function readAircraftControls(value){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const limit=(key,min,max,fallback=0)=>Number.isFinite(value[key])?Math.min(max,Math.max(min,value[key])):fallback;
  const wing=value.wing===-1||value.wing===1?value.wing:0;
  return {gear:limit("gear",0,1),flaps:limit("flaps",0,1),spoilers:limit("spoilers",0,1),
    flex:limit("flex",-1,1),aileron:limit("aileron",-1,1),speed:limit("speed",0,2200),wing,
    partial:value.partial===true,fire:value.fire===true,rolling:value.rolling===true,powered:value.powered===true,lights:value.lights!==false};
}
function readPlane(value) {
  if (!value || typeof value.id!=="string" || !ID.test(value.id)) return null;
  const limits={x:12000,y:15000,z:12000,yaw:Math.PI*3,pitch:Math.PI*3,roll:Math.PI*3};
  const result={id:value.id};
  if(value.id==="custom-aircraft"){
    const design=value.design;
    if(!design||!["cessna172","spitfire","a320","f16"].includes(design.body)||
        !["short","standard","long"].includes(design.wing)||
        !["economy","balanced","power"].includes(design.engine)||
        !readPaint(design.color))return null;
    result.design={body:design.body,wing:design.wing,engine:design.engine,color:design.color.toLowerCase(),
      name:nameOf(design.name,24)||"Özel Uçağım"};
  }else if(readPaint(value.paint))result.paint=readPaint(value.paint);
  if(["ups","fedex","dhl","thy","selami"].includes(value.livery))result.livery=value.livery;
  if(value.scene==="ww1")result.scene=value.scene;
  const controls=readAircraftControls(value.controls);
  if(controls)result.controls=controls;
  for(const [key,limit] of Object.entries(limits)) {
    if (!Number.isFinite(value[key]) || Math.abs(value[key])>limit) return null;
    result[key]=value[key];
  }
  if(value.lat!==undefined||value.lon!==undefined||value.alt!==undefined){
    for(const [key,limit] of Object.entries({lat:90,lon:180,alt:15000})){
      if(!Number.isFinite(value[key])||Math.abs(value[key])>limit)return null;
      result[key]=value[key];
    }
  }
  return result;
}
function planeDistance(a,b){
  if(a.scene!==b.scene)return Infinity;
  if((a.lat===undefined)!==(b.lat===undefined))return Infinity;
  if(a.lat===undefined)return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const radians=Math.PI/180;
  const dLat=(a.lat-b.lat)*radians,dLon=(a.lon-b.lon)*radians;
  const chord=Math.sin(dLat/2)**2+Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin(dLon/2)**2;
  return Math.hypot(12742017.6*Math.asin(Math.min(1,Math.sqrt(chord))),a.alt-b.alt);
}
function state(room,player) {
  const crew=room.crews?.find(item=>item.captain===player.id||item.copilot===player.id);
  const captain=crew&&room.players.find(item=>item.id===crew.captain);
  const signals=(room.mediaSignals??[]).filter(signal=>signal.to===player.id&&signal.session===player.media?.session)
    .map(({at,to,session,...signal})=>signal);
  return {self:player.id,slot:player.slot,players:room.players.map(({id,name,color,plane,score,tagUntil,media,at,wallet,avatar})=>
    ({id,name,color,plane,score,tagUntil,media,at,avatar,giftReady:!!wallet&&wallet!==player.wallet})),
    conditions:room.conditions??null,messages:room.messages,events:room.events,signals,
    cockpit:crew?{...crew,snapshot:captain?.cockpitState??null,updated:captain?.at??0}:null,
    cockpitInvites:(room.cockpitInvites??[]).filter(invite=>invite.to===player.id||invite.from===player.id),
    cockpitAck:player.cockpitActionId,cockpitError:player.cockpitError??""};
}
function readAircraftCollision(value){
  if(!value||!["nose","tail","left","right","belly"].includes(value.part)||
      !Number.isFinite(value.relativeSpeed)||value.relativeSpeed<0||value.relativeSpeed>6000)return null;
  return {name:nameOf(value.name,48),part:value.part,relativeSpeed:value.relativeSpeed,airborne:value.airborne===true};
}
function readAirportDamage(value){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const entries=Object.entries(value).slice(-16).filter(([key,item])=>
    /^[A-Z0-9-]{2,18}:(?:gate-\d+-\d+|taxi-\d+)$/i.test(key)&&item&&
    ["x","z","yaw","damage"].every(field=>Number.isFinite(item[field]))&&
    Math.abs(item.x)<12000&&Math.abs(item.z)<12000&&Math.abs(item.yaw)<10&&item.damage>=0&&item.damage<=6000);
  return Object.fromEntries(entries.map(([key,item])=>[key,{x:item.x,z:item.z,yaw:item.yaw,damage:item.damage}]));
}
function readAutoTraffic(value){
  const plane=readPlane(value);
  if(!plane||!["vx","vy","vz"].every(key=>Number.isFinite(value[key])&&Math.abs(value[key])<=2200))return null;
  return {...plane,vx:value.vx,vy:value.vy,vz:value.vz};
}
function readCockpitSnapshot(value){
  if(!value||!["free","ww1"].includes(value.mode)||value.practice)return null;
  const plane=readPlane({id:value.plane,...value.values,design:value.design,paint:value.paint,livery:value.livery});
  if(!plane)return null;
  const ranges={x:12000,y:15000,z:12000,yaw:10,pitch:10,roll:10,vY:500,speed:2200,throttle:1,elapsed:1e9,
    engineHealth:1,gearPosition:1,flapPosition:1,flapStep:20,spoilerPosition:1,missingWing:1,wingFlex:2,
    aileron:2,phase:20,landings:1e6,windX:100,windZ:100,downdraft:100,landingBounces:100,
    touchdownAt:1e9,touchdownForce:10,brakeTemperature:1500,tireWear:1,wheelSlip:1,buffet:1,engineN1:110};
  const values={};
  for(const [key,limit] of Object.entries(ranges)){
    const number=value.values[key];
    if(Number.isFinite(number)&&Math.abs(number)<=limit)values[key]=number;
  }
  if(!["x","y","z","yaw","pitch","roll","vY","speed","throttle","elapsed"].every(key=>Object.hasOwn(values,key))||
      values.speed<0||values.throttle<0||values.elapsed<0)return null;
  for(const key of ["gearDown","flaps","engineFire","rolling","landingSettled","landingLamps",
    "navigationLamps","flightControlFault","emergencyLanding","parkingBrake","realismPack","antiSkid"])
    values[key]=Object.hasOwn(value.values,key)?value.values[key]===true:["realismPack","antiSkid"].includes(key);
  for(const key of ["tireWear","wheelSlip","buffet","engineN1"])if(Object.hasOwn(values,key))values[key]=Math.max(0,values[key]);
  let gear=null;
  if(value.gear&&["compression","rate","rotation","wheelSpeed","contactAt"].every(key=>Number.isFinite(value.gear[key]))){
    const item=value.gear;
    if(item.compression>=0&&item.compression<=1&&Math.abs(item.rate)<=25&&Math.abs(item.rotation)<=7&&
        item.wheelSpeed>=0&&item.wheelSpeed<=10000&&item.contactAt>=0&&item.contactAt<=1e9)gear={
      compression:item.compression,rate:item.rate,rotation:item.rotation,wheelSpeed:item.wheelSpeed,contactAt:item.contactAt};
  }
  let frame=null;
  if(value.frame){
    const item=value.frame;
    if(!Array.isArray(item.origin)||item.origin.length!==2||!item.origin.every(Number.isFinite)||
        Math.abs(item.origin[0])>90||Math.abs(item.origin[1])>180||!Number.isFinite(item.heading)||
        Math.abs(item.heading)>20||!Number.isFinite(item.elevation)||Math.abs(item.elevation)>12000)return null;
    const airport=id=>typeof id==="string"&&/^[A-Z0-9-]{3,8}$/.test(id)?id:null;
    frame={origin:[...item.origin],heading:item.heading,elevation:item.elevation,
      primary:airport(item.primary),airport:airport(item.airport)??"LTFM"};
  }
  let aero=null;
  if(value.aero){
    aero={stall:value.aero.stall===true};
    for(const [key,limit] of Object.entries({path:4,spool:1,indicated:2500,mach:20,alpha:10,load:30})){
      const number=value.aero[key];
      if(!Number.isFinite(number)||Math.abs(number)>limit)return null;
      aero[key]=number;
    }
  }
  const load=value.load&&Number.isFinite(value.load.startFuel)&&Number.isFinite(value.load.startPayload)?
    {startFuel:Math.max(0,Math.min(1,value.load.startFuel)),startPayload:Math.max(0,Math.min(1,value.load.startPayload)),
      unlimitedFuel:value.load.unlimitedFuel===true}:null;
  const robin=value.robin&&plane.id==="robin-dr400"?{battery:value.robin.battery===true,fuel:value.robin.fuel===true,
    magnetos:["off","left","right","both"].includes(value.robin.magnetos)?value.robin.magnetos:"off",
    running:value.robin.running===true,coldStart:value.robin.coldStart===true,
    starter:Math.max(0,Math.min(2,Number(value.robin.starter)||0)),
    rpm:Math.max(0,Math.min(5000,Number(value.robin.rpm)||0)),trim:Math.max(-10,Math.min(10,Number(value.robin.trim)||0))}:null;
  return {plane:plane.id,design:plane.design??null,paint:plane.paint??null,livery:plane.livery??"",values,frame,aero,load,robin,gear,
    mode:value.mode,practice:false,fuel:Number.isFinite(value.fuel)?Math.max(0,Math.min(1e7,value.fuel)):null,
    ended:["","crash","rough","edge","complete","arrived"].includes(value.ended)?value.ended:"",
    detailed:value.detailed===true,paused:value.paused===true,
    spoilerMode:["off","armed","extended"].includes(value.spoilerMode)?value.spoilerMode:"off",
    spoilerLiftDump:value.spoilerLiftDump===true,
    city:["istanbul","izmir","paris","newyork"].includes(value.city)?value.city:"istanbul",
    cabinFire:value.cabinFire&&["started","x","z"].every(key=>Number.isFinite(value.cabinFire[key]))?
      {started:value.cabinFire.started,x:value.cabinFire.x,z:value.cabinFire.z}:null,
    weather:["clear","breeze","crosswind","rain"].includes(value.weather)?value.weather:"clear",
    light:["day","sunrise","sunset","night"].includes(value.light)?value.light:"day",
    variant:Number.isInteger(value.variant)&&value.variant>=1&&value.variant<=90_000_000?value.variant:null,
    autoCollision:value.autoCollision===true,
    autoNext:Number.isFinite(value.autoNext)?Math.max(0,Math.min(1e9,value.autoNext)):0,
    autoSequence:Number.isSafeInteger(value.autoSequence)?Math.max(0,Math.min(1e9,value.autoSequence)):0,
    autoTaxi:readAirportDamage(value.autoTaxi),autoTraffic:readAutoTraffic(value.autoTraffic),
    partialDamage:value.partialDamage?.arcade===true?{arcade:true,wingSide:value.partialDamage.wingSide===1?1:-1,
      tailLost:true,cabinHalfLost:true}:null,
    collision:value.ended==="crash"?readAircraftCollision(value.collision):null,airportDamage:readAirportDamage(value.airportDamage)};
}
function cleanCockpits(room,now){
  const live=new Set(room.players.map(player=>player.id));
  room.crews=(room.crews??[]).filter(crew=>live.has(crew.captain)&&live.has(crew.copilot));
  room.cockpitInvites=(room.cockpitInvites??[]).filter(invite=>live.has(invite.from)&&live.has(invite.to)&&now-invite.at<60000);
}
function applyCockpit(room,player,data,now){
  if(Object.hasOwn(data,"cockpitState"))player.cockpitState=readCockpitSnapshot(data.cockpitState);
  const action=data.cockpitAction;
  let crew=room.crews.find(item=>item.captain===player.id||item.copilot===player.id);
  if(crew?.captain===player.id&&!player.cockpitState){
    room.crews=room.crews.filter(item=>item!==crew);crew=null;
  }
  if(action&&typeof action.id==="string"&&ID.test(action.id)&&action.id!==player.cockpitActionId){
    player.cockpitActionId=action.id;player.cockpitError="";
    if(action.type==="invite"){
      const target=room.players.find(item=>item.id===action.to&&item!==player);
      const occupied=target&&room.crews.some(item=>item.captain===target.id||item.copilot===target.id);
      if(!target||crew||occupied)player.cockpitError="Pilot başka bir kokpitte veya odadan ayrıldı.";
      else if(!player.cockpitState||player.cockpitState.ended)player.cockpitError="Önce serbest uçuşa veya meydan görevine başla.";
      else if(!room.cockpitInvites.some(item=>item.from===player.id&&item.to===target.id))
        room.cockpitInvites.push({id:action.id,from:player.id,to:target.id,name:player.name,at:now});
    }else if(action.type==="accept"||action.type==="decline"){
      const invite=room.cockpitInvites.find(item=>item.id===action.invite&&item.to===player.id);
      const captain=invite&&room.players.find(item=>item.id===invite.from);
      if(!invite)player.cockpitError="Kokpit davetinin süresi doldu.";
      else if(action.type==="decline")room.cockpitInvites=room.cockpitInvites.filter(item=>item!==invite);
      else if(crew||room.crews.some(item=>item.captain===captain.id||item.copilot===captain.id)||
          !captain.cockpitState||captain.cockpitState.ended)player.cockpitError="Kaptanın uçuşu şu anda uygun değil.";
      else{
        crew={id:crypto.randomUUID(),captain:captain.id,copilot:player.id,controller:captain.id,
          input:null,command:null,commands:[],commandId:null};
        room.crews.push(crew);
        room.cockpitInvites=room.cockpitInvites.filter(item=>![captain.id,player.id].includes(item.from)&&
          ![captain.id,player.id].includes(item.to));
      }
    }else if(action.type==="leave"&&crew){
      room.crews=room.crews.filter(item=>item!==crew);crew=null;
    }else if(action.type==="transfer"&&crew?.captain===player.id){
      crew.controller=crew.controller===crew.captain?crew.copilot:crew.captain;
      crew.input=null;crew.command=null;crew.commands=[];
    }
  }
  if(!crew)return;
  if(crew.copilot===player.id)player.plane=null;
  if(crew.controller===player.id&&player.id===crew.copilot&&data.cockpitInput){
    const input={at:now};
    for(const key of ["pitch","roll","gas","rudder","brake"]){
      const value=data.cockpitInput[key];
      input[key]=Number.isFinite(value)?Math.max(key==="brake"?0:-1,Math.min(1,value)):0;
    }
    crew.input=input;
    const command=data.cockpitCommand;
    crew.commands??=[];
    if(command&&crew.commands.length<12&&typeof command.id==="string"&&ID.test(command.id)&&command.id!==crew.commandId&&
        ["gear","flaps","spoilers","parking","emergency","throttle"].includes(command.kind)){
      let value=command.value===true;
      if(command.kind==="flaps")value=Math.max(0,Math.min(20,Math.round(Number(command.value)||0)));
      if(command.kind==="throttle")value=Math.max(0,Math.min(1,Number(command.value)||0));
      if(command.kind==="spoilers")value=["off","armed","extended"].includes(command.value)?command.value:"off";
      crew.commands.push({id:command.id,kind:command.kind,value});crew.commandId=command.id;
    }
  }
  if(crew.captain===player.id&&crew.command?.id===data.cockpitCommandAck)crew.commands.shift();
  crew.command=crew.commands?.[0]??null;
}
function readMedia(value){
  if(!value||typeof value.session!=="string"||!ID.test(value.session))return null;
  return {session:value.session,audio:value.audio===true,video:value.video===true};
}
function acceptMedia(room,player,entries,now){
  if(!player.media||!Array.isArray(entries))return [];
  const ack=[];
  for(const entry of entries.slice(0,4)){
    if(!entry||typeof entry.id!=="string"||!ID.test(entry.id))continue;
    ack.push(entry.id);
    if((entry.type!=="offer"&&entry.type!=="answer")||typeof entry.sdp!=="string"||
      entry.sdp.length>9000||!entry.sdp.startsWith("v=0\r\n"))continue;
    const recipient=room.players.find(other=>other.id===entry.to&&other!==player&&other.media?.session===entry.session);
    if(!recipient||room.mediaSignals.some(signal=>signal.from===player.id&&signal.id===entry.id))continue;
    room.mediaSignals.push({id:entry.id,from:player.id,fromSession:player.media.session,to:recipient.id,
      session:recipient.media.session,type:entry.type,sdp:entry.sdp,at:now});
  }
  room.mediaSignals=room.mediaSignals.slice(-60);
  return ack;
}
function newPlayer(name,now,slot,wallet,avatar) {
  return {id:crypto.randomUUID(),token:crypto.randomUUID(),slot,name,plane:null,wallet,avatar,color:colors[slot%colors.length],score:0,tagUntil:0,at:now,lastChat:0,lastAction:0,actionId:"",chatId:""};
}

function validWallet(value){return typeof value==="string"&&WALLET.test(value)?value.toLowerCase():null;}
async function liveGiftRoom(store,code,token,wallet,now){
  if(typeof code!=="string"||!CODE.test(code)||typeof token!=="string")return null;
  const stored=await store.get(code);
  if(!stored||now-stored.updated>=3600000)return null;
  const players=stored.body.players.filter(p=>now-p.at<25000);
  const sender=players.find(p=>p.token===token&&p.wallet===wallet);
  return sender?{players,sender}:null;
}
const utf8=new TextEncoder();
const base64Url=(data)=>btoa(String.fromCharCode(...data)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
async function friendCode(wallet){
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",utf8.encode(wallet)));
  return Array.from(hash.slice(0,7),value=>value.toString(16).padStart(2,"0")).join("").toUpperCase();
}
function pushEndpoint(input){
  if(typeof input!=="string"||input.length>1800)return null;
  let url;
  try{url=new URL(input);}catch{return null;}
  const host=url.hostname;
  const trusted=host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||
    host==="web.push.apple.com"||host==="notify.windows.com"||host.endsWith(".notify.windows.com")||host.endsWith(".wns.windows.com");
  return trusted&&url.protocol==="https:"&&!url.port&&!url.username&&!url.password&&!url.hash?url:null;
}
async function pushIdentity(store){
  const existing=await store.config("web-push");
  if(existing)return JSON.parse(existing);
  const keys=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const publicKey=base64Url(new Uint8Array(await crypto.subtle.exportKey("raw",keys.publicKey)));
  const privateKey=await crypto.subtle.exportKey("jwk",keys.privateKey);
  return JSON.parse(await store.config("web-push",JSON.stringify({publicKey,privateKey})));
}
async function sendInvitationPush(store,address,origin){
  const url=pushEndpoint(address);
  if(!url)return false;
  const {publicKey,privateKey}=await pushIdentity(store);
  const jwt=part=>base64Url(utf8.encode(JSON.stringify(part)));
  const header=jwt({typ:"JWT",alg:"ES256"});
  const claims=jwt({aud:url.origin,exp:Math.floor(Date.now()/1000)+5400,sub:origin});
  const input=header+"."+claims;
  const key=await crypto.subtle.importKey("jwk",privateKey,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const sig=new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,utf8.encode(input)));
  const response=await fetch(url,{method:"POST",headers:{Authorization:`vapid t=${input}.${base64Url(sig)}, k=${publicKey}`,
    TTL:"3600",Urgency:"normal"},redirect:"error",signal:AbortSignal.timeout(4300)});
  return response.ok;
}

async function socialApi(data,store,origin,now){
  const wallet=validWallet(data.wallet);
  if(!wallet)return error("Cüzdan bağlanamadı.");
  if(data.action==="friends")return json({friends:await store.friendsFor(wallet)});
  if(data.action==="friendRequest"){
    const code=typeof data.to==="string"?data.to.trim().toUpperCase():"";
    if(!FRIEND_CODE.test(code))return error("14 haneli arkadaş kodunu gir.");
    const profile=await store.findProfile(code);
    if(!profile)return error("Bu kodla bir pilot bulunamadı.",404);
    if(profile.wallet===wallet)return error("Kendi koduna arkadaşlık isteği gönderemezsin.");
    const own=await store.profile(wallet,await friendCode(wallet));
    if(!own)return error("Arkadaş kodu oluşturulamadı.",503);
    const [a,b]=[wallet,profile.wallet].sort();
    const outcome=await store.saveFriendRequest({id:crypto.randomUUID(),pair:a+":"+b,sender:wallet,
      recipient:profile.wallet,sender_name:nameOf(data.name,20)||"Pilot",created:now});
    const status=outcome.inserted?"sent":outcome.status==="accepted"?"accepted":outcome.sender===wallet?"pending":"incoming";
    return json({status});
  }
  if(data.action==="friendRespond"){
    const id=validWallet(data.id);
    if(!id||typeof data.accept!=="boolean")return error("Geçerli bir arkadaşlık isteği seç.");
    const done=await store.respondToFriend(wallet,id,data.accept,nameOf(data.name,20)||"Pilot");
    return done?json({status:data.accept?"accepted":"declined"}):error("Bu arkadaşlık isteği artık beklemiyor.",404);
  }
  if(data.action==="sendGift"){
    const id=validWallet(data.id);
    const amount=typeof data.amount==="string"&&GIFT_AMOUNT.test(data.amount)?data.amount:null;
    if(!id||!amount)return error("Geçerli bir kredi tutarı gir.");
    const existing=await store.findGift(wallet,id);
    if(existing)return json(existing);
    const room=await liveGiftRoom(store,data.room,data.token,wallet,now);
    const recipient=room?.players.find(p=>p.id===data.to&&p.wallet&&p.wallet!==wallet);
    await store.saveGift({id,sender:wallet,recipient:recipient?.wallet??"",sender_name:room?.sender.name??"",
      recipient_name:recipient?.name??"",amount,status:recipient?"sent":"returned",created:now});
    return json(await store.findGift(wallet,id));
  }
  if(data.action==="inbox"){
    const ack=Array.isArray(data.ack)?data.ack.slice(0,24).map(validWallet).filter(Boolean):[];
    return json({gifts:await store.giftInbox(wallet,ack),invites:await store.invitesFor(wallet,now)});
  }
  if(data.action==="dismissInvite"){
    const id=validWallet(data.id);
    if(!id)return error("Geçerli bir davet seç.");
    await store.dismissInvite(wallet,id);
    return json({ok:true});
  }
  if(data.action==="profile"||data.action==="subscribe"){
    const endpoint=data.action==="subscribe"?(data.endpoint===null?null:pushEndpoint(data.endpoint)?.href):undefined;
    if(data.action==="subscribe"&&endpoint===undefined)return error("Tarayıcının bildirim adresi desteklenmiyor.");
    const avatar=data.action==="profile"?readAvatar(data.avatar):null;
    if(data.action==="profile"&&data.avatar!=null&&!avatar)return error("Pilot görünümünü kontrol et.");
    const profile=await store.profile(wallet,await friendCode(wallet),endpoint,avatar);
    if(!profile)return error("Davet kodu oluşturulamadı.",503);
    const publicKey=data.push===true?(await pushIdentity(store)).publicKey:undefined;
    return json({friendCode:profile.friend_code,subscribed:!!profile.endpoint,publicKey,invites:await store.invitesFor(wallet,now)});
  }
  if(data.action==="invite"){
    const code=typeof data.to==="string"?data.to.trim().toUpperCase():"";
    const id=validWallet(data.id);
    if(!id||!FRIEND_CODE.test(code))return error("Geçerli bir davet kodu gir.");
    const room=await liveGiftRoom(store,data.room,data.token,wallet,now);
    if(!room)return error("Davet göndermek için odada ol.",409);
    const profile=await store.findProfile(code);
    if(!profile||profile.wallet===wallet)return error("Arkadaşın davet kodunu kontrol et.",404);
    if(room.players.some(player=>player.wallet===profile.wallet))return error("Arkadaşın zaten grupta.",409);
    const created=await store.saveInvite({id,sender:wallet,recipient:profile.wallet,name:room.sender.name,room_code:data.room,created:now});
    const pushed=created&&profile.endpoint?await sendInvitationPush(store,profile.endpoint,origin).catch(()=>false):false;
    return json({invited:true,pushed,pending:!created});
  }
  return error("İşlem bulunamadı.",404);
}
function playTag(room,player,type,now) {
  const plane=player.plane;
  if(!plane) return;
  const range=490;
  const near=room.players.filter(p=>p!==player&&p.plane&&p.tagUntil<=now&&now-p.at<2600).map(p=>({
    p,d:planeDistance(p.plane,plane)
  })).filter(({d})=>d<=range).sort((a,b)=>a.d-b.d);
  const targets=near.slice(0,1).map(({p})=>p);
  for(const target of targets)target.tagUntil=now+1900;
  player.score+=targets.length;
  room.events.push({id:crypto.randomUUID(),type,by:player.id,to:targets.map(p=>p.id),at:now,origin:plane,finish:targets[0]?.plane??null,color:player.color});
  room.events=room.events.slice(-35);
}
async function readBody(request) {
  if(!request.body) throw Error();
  const reader=request.body.getReader(), decoder=new TextDecoder();
  let size=0,body="";
  while(true){
    const {value,done}=await reader.read();
    if(done) return JSON.parse(body+decoder.decode());
    size+=value.byteLength;
    if(size>44000){await reader.cancel();throw Error();}
    body+=decoder.decode(value,{stream:true});
  }
}
export async function onlineApi(request,store) {
  const url=new URL(request.url);
  const social=url.pathname==="/api/social";
  const match=/^\/api\/rooms(?:\/([A-HJ-NP-Z2-9]{7})\/(sync|leave))?$/.exec(url.pathname);
  if(!match&&!social) return error("Bu adres bulunamadı.",404);
  if(request.method!=="POST") return error("Bu işlem POST gerektirir.",405);
  const origin=request.headers.get("origin");
  if(origin&&origin!==url.origin)return error("Farklı siteden istek kabul edilmez.",403);
  let data;
  try{data=await readBody(request);}catch{return error("İstek okunamadı.");}
  if(!data||typeof data!=="object"||Array.isArray(data))return error("İstek okunamadı.");
  const now=Date.now();
  if(social)return socialApi(data,store,url.origin,now);
  const joining=!match[1];
  const name=joining?nameOf(data.name,20):"";
  if(joining&&!name)return error("Bir pilot adı yaz.");
  const code=match[1]??(typeof data.code==="string"?data.code.trim().toUpperCase():"");
  if(joining&&!code) {
    await store.clean(now-3600000);
    for(let i=0;i<5;i++) {
      const created=codeOf(), player=newPlayer(name,now,0,validWallet(data.wallet),readAvatar(data.avatar));
      const room={players:[player],messages:[],events:[],conditions:readRoomConditions(data)};
      if(await store.create(created,room,now))return json({code:created,token:player.token,...state(room,player)},201);
    }
    return error("Oda oluşturulamadı. Tekrar dene.",503);
  }
  if(!CODE.test(code))return error("Oda kodu geçersiz.");
  for(let attempt=0;attempt<8;attempt++){
    const current=await store.get(code);
    if(!current||current.updated<now-3600000)return error("Oda bulunamadı.",404);
    const room=current.body;
    room.players=room.players.filter(p=>now-p.at<25000);
    cleanCockpits(room,now);
    room.mediaSignals=(room.mediaSignals??[]).filter(signal=>now-signal.at<26000);
    let player,mediaAck=[];
    if(joining) {
      if(room.players.length>=12)return error("Oda dolu.",409);
      const slot=Array.from({length:12},(_,index)=>index).find(value=>!room.players.some(p=>p.slot===value));
      player=newPlayer(name,now,slot,validWallet(data.wallet),readAvatar(data.avatar));
      room.players.push(player);
    } else {
      player=room.players.find(p=>p.token===data.token);
      if(!player)return error("Bağlantın sona erdi. Odaya tekrar gir.",401);
      if(match[2]==="leave")room.players=room.players.filter(p=>p!==player);
      else {
        if(now-player.at<250)return error("Biraz bekleyip tekrar dene.",429);
        player.at=now;
        player.plane=readPlane(data.plane);
        applyCockpit(room,player,data,now);
        if(Object.hasOwn(data,"avatar"))player.avatar=readAvatar(data.avatar);
        player.media=readMedia(data.media);
        mediaAck=acceptMedia(room,player,data.signals,now);
        const chat=data.chat, message=nameOf(chat?.text,200);
        if(message&&typeof chat.id==="string"&&ID.test(chat.id)&&player.chatId!==chat.id&&now-player.lastChat>=900){
          player.chatId=chat.id;player.lastChat=now;
          room.messages.push({id:player.id+":"+chat.id,name:player.name,color:player.color,text:message});
          room.messages=room.messages.slice(-50);
        }
        const action=data.action;
        if((action?.type==="shot"||action?.type==="burst")&&typeof action.id==="string"&&ID.test(action.id)&&player.actionId!==action.id){
          player.actionId=action.id;
          const cooldown=action.type==="burst"?1800:650;
          if(now-player.lastAction>=cooldown&&player.plane) {
            player.lastAction=now;
            playTag(room,player,action.type,now);
          }
        }
      }
    }
    cleanCockpits(room,now);
    room.mediaSignals=room.mediaSignals.filter(signal=>room.players.some(p=>p.id===signal.from&&p.media?.session===signal.fromSession)&&
      room.players.some(p=>p.id===signal.to&&p.media?.session===signal.session));
    if(await store.save(code,current.version,room,now)){
      if(match[2]==="leave")return json({ok:true});
      return json({code,...(joining?{token:player.token}:{}),...state(room,player),chatAck:player.chatId,actionAck:player.actionId,mediaAck});
    }
  }
  return error("Oda meşgul. Biraz sonra tekrar dene.",503);
}
