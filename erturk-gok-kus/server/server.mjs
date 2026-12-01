import {gunzipSync} from "node:zlib";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {Readable} from "node:stream";
import {networkInterfaces} from "node:os";
import {webcrypto} from "node:crypto";
import {onlineApi} from "./api.mjs";

globalThis.crypto ??= webcrypto;
const rooms=new Map();
const gifts=new Map(),profiles=new Map(),invites=new Map(),configuration=new Map();
const friendships=new Map();
const store={
  get:async code=>structuredClone(rooms.get(code)),
  create:async (code,body,updated)=>{
    if(rooms.has(code)||rooms.size>=1000)return false;
    rooms.set(code,{body,updated,version:1});return true;
  },
  save:async (code,version,body,updated)=>{
    if(rooms.get(code)?.version!==version)return false;
    rooms.set(code,{body,updated,version:version+1});return true;
  },
  clean:async expiry=>{
    for(const [code,room] of rooms)if(room.updated<expiry)rooms.delete(code);
    for(const [id,invite] of invites)if(invite.created<expiry)invites.delete(id);
  },
  findGift:async(wallet,id)=>{
    const gift=gifts.get(wallet+"/"+id);
    return gift?{status:gift.status,recipient_name:gift.recipient_name}:null;
  },
  saveGift:async gift=>{
    const key=gift.sender+"/"+gift.id;
    if(!gifts.has(key))gifts.set(key,{...gift,claimed:false});
  },
  giftInbox:async(wallet,acks)=>{
    const received=[...gifts.values()].filter(gift=>gift.recipient===wallet);
    for(const gift of received)if(acks.includes(gift.id))gift.claimed=true;
    return received.filter(gift=>!gift.claimed).slice(0,24).map(({id,sender_name,amount})=>({id,sender_name,amount}));
  },
  profile:async(wallet,friend_code,endpoint,avatar)=>{
    const profile=profiles.get(wallet)??{wallet,friend_code,endpoint:null};
    if(endpoint!==undefined)profile.endpoint=endpoint;
    if(avatar)profile.avatar=avatar;
    profiles.set(wallet,profile);return profile;
  },
  findProfile:async code=>[...profiles.values()].find(profile=>profile.friend_code===code),
  saveFriendRequest:async request=>{
    const existing=friendships.get(request.pair);
    if(existing)return {sender:existing.sender,status:existing.status};
    friendships.set(request.pair,{...request,recipient_name:"",status:"pending"});
    return {inserted:true};
  },
  respondToFriend:async(wallet,id,accept,name)=>{
    const request=[...friendships.values()].find(row=>row.id===id&&row.recipient===wallet&&row.status==="pending");
    if(!request)return false;
    if(accept){request.status="accepted";request.recipient_name=name;}
    else friendships.delete(request.pair);
    return true;
  },
  friendsFor:async wallet=>[...friendships.values()].filter(row=>row.sender===wallet||row.recipient===wallet)
    .sort((a,b)=>b.created-a.created||a.id.localeCompare(b.id)).map(row=>{
      const outgoing=row.sender===wallet;
      const profile=profiles.get(outgoing?row.recipient:row.sender);
      return {id:row.id,status:row.status,code:profile.friend_code,avatar:profile.avatar??null,
        name:outgoing?row.recipient_name:row.sender_name,direction:outgoing?"outgoing":"incoming"};
    }),
  saveInvite:async invite=>{
    if(invites.has(invite.id)||[...invites.values()].some(item=>item.sender===invite.sender&&
        item.recipient===invite.recipient&&item.room_code===invite.room_code&&item.created>invite.created-3600000))return false;
    invites.set(invite.id,invite);return true;
  },
  dismissInvite:async(wallet,id)=>{
    if(invites.get(id)?.recipient===wallet)invites.delete(id);
  },
  invitesFor:async(wallet,now)=>[...invites.values()].filter(invite=>invite.recipient===wallet&&now-invite.created<3600000)
    .sort((a,b)=>b.created-a.created).slice(0,20).map(({id,name,room_code,created})=>({id,name,room_code,created})),
  config:async(key,value)=>{
    if(value!==undefined&&!configuration.has(key))configuration.set(key,value);
    return configuration.get(key);
  },
};
const manifest=JSON.parse(await readFile(new URL("../manifest.json",import.meta.url),"utf8"));
const page=process.env.FLIGHT_PAGE?await readFile(process.env.FLIGHT_PAGE):gunzipSync(Buffer.concat(await Promise.all(manifest.parts.map(part=>readFile(new URL("../"+part.path,import.meta.url))))));
const gameWorker=await readFile(new URL("game-sw.js",import.meta.url)).catch(()=>readFile(new URL("../dist/game-sw.js",import.meta.url)));
const host=process.env.FLIGHT_HOST||"0.0.0.0";
const port=Number(process.env.FLIGHT_PORT||8765);
const server=createServer(async(req,res)=>{
  try{
    const forwarded=req.headers["x-forwarded-proto"];
    const proto=process.env.FLIGHT_TRUST_PROXY==="1"&&forwarded==="https"?"https":"http";
    const url=new URL(req.url,`${proto}://${req.headers.host}`);
    if(req.method==="GET"&&(url.pathname==="/api/game-notifications"||url.pathname==="/"&&url.searchParams.get("notification-worker")==="1")){
      res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"no-cache","Service-Worker-Allowed":"/"});res.end(gameWorker);
    } else if(url.pathname.startsWith("/api/")){
      const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Readable.toWeb(req),duplex:"half"}:{})});
      const result=await onlineApi(request,store);
      res.writeHead(result.status,Object.fromEntries(result.headers));
      res.end(await result.text());
    } else if(url.pathname==="/"&&(req.method==="GET"||req.method==="HEAD")){
      res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","X-Content-Type-Options":"nosniff"});res.end(req.method==="HEAD"?undefined:page);
    } else {res.writeHead(404);res.end();}
  }catch{
    if(!res.headersSent)res.writeHead(500,{"Content-Type":"application/json; charset=utf-8"});
    res.end(JSON.stringify({error:"Sunucu isteği tamamlayamadı."}));
  }
});
server.listen(port,host,()=>{
  console.log(`Oyun: http://localhost:${server.address().port}/`);
  if(host==="0.0.0.0")for(const adapter of Object.values(networkInterfaces()))for(const address of adapter??[])if(address.family==="IPv4"&&!address.internal)console.log(`Yerel ağ: http://${address.address}:${server.address().port}/`);
});
server.requestTimeout=10000;
