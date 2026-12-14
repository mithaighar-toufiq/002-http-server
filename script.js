
"use strict";
var LS_USERS="tousi002.users",LS_LOG="tousi002.log",LS_MW="tousi002.mw";
var REASONS={200:"OK",201:"Created",204:"No Content",400:"Bad Request",401:"Unauthorized",404:"Not Found",405:"Method Not Allowed",409:"Conflict",418:"I'm a teapot",422:"Unprocessable Entity",500:"Internal Server Error"};
var DEFAULT_USERS=[{id:1,name:"Asha Rao",role:"admin"},{id:2,name:"Vikram Mehta",role:"developer"},{id:3,name:"Sara Khan",role:"designer"}];
function load(k,f){try{var v=localStorage.getItem(k);return v?JSON.parse(v):f;}catch(e){return f;}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
var users=load(LS_USERS,null); if(!Array.isArray(users)||!users.length){users=DEFAULT_USERS.slice();}
var log=load(LS_LOG,[]); if(!Array.isArray(log))log=[];
var mw=load(LS_MW,{log:true,auth:true,cors:true});
var seq=log.length?log[log.length-1].n:0;

function parseRaw(raw){
  if(typeof raw!=="string"||!raw.trim())return{error:"Empty request. Write a request line like: GET /users HTTP/1.1"};
  var norm=raw.replace(/\r\n/g,"\n");
  var splitAt=norm.indexOf("\n\n");
  var head=splitAt>=0?norm.slice(0,splitAt):norm;
  var body=splitAt>=0?norm.slice(splitAt+2):"";
  var lines=head.split("\n").filter(function(l,i){return i===0||l.trim()!=="";});
  var parts=lines[0].trim().split(/\s+/);
  if(parts.length!==3)return{error:"Bad request line. Expected exactly: METHOD /path HTTP/1.1 — got: "+lines[0]};
  var method=parts[0],target=parts[1],version=parts[2];
  if(!/^[A-Z]+$/.test(method))return{error:"Method must be uppercase letters (GET, POST, …). Got: "+method};
  if(target.charAt(0)!=="/")return{error:"Path must start with /. Got: "+target};
  if(version!=="HTTP/1.1"&&version!=="HTTP/1.0")return{error:"Unsupported HTTP version: "+version+" (use HTTP/1.1)"};
  var headers={};
  for(var i=1;i<lines.length;i++){
    var c=lines[i].indexOf(":");
    if(c<=0)return{error:"Bad header line (needs Name: value): "+lines[i]};
    headers[lines[i].slice(0,c).trim().toLowerCase()]=lines[i].slice(c+1).trim();
  }
  if(headers["content-length"]!==undefined){
    var declared=parseInt(headers["content-length"],10);
    if(isNaN(declared)||declared<0)return{error:"Content-Length is not a valid number: "+headers["content-length"]};
    if(declared!==body.length)return{error:"Content-Length mismatch: header says "+declared+" bytes but body is "+body.length+" chars. Fix the header or remove it."};
  }
  var qAt=target.indexOf("?");
  var path=qAt>=0?target.slice(0,qAt):target;
  var query={};
  if(qAt>=0){target.slice(qAt+1).split("&").forEach(function(pair){if(!pair)return;var e=pair.indexOf("=");var k=e>=0?pair.slice(0,e):pair;var v=e>=0?pair.slice(e+1):"";try{query[decodeURIComponent(k)]=decodeURIComponent(v);}catch(err){query[k]=v;}});}
  try{path=decodeURIComponent(path);}catch(e){return{error:"Path contains invalid percent-encoding: "+path};}
  return{method:method,path:path,query:query,headers:headers,body:body,version:version};
}
function matchRoute(pattern,path){
  var p=pattern.split("/").filter(Boolean),a=path.split("/").filter(Boolean);
  if(p.length!==a.length)return null;
  var params={};
  for(var i=0;i<p.length;i++){if(p[i].charAt(0)===":")params[p[i].slice(1)]=a[i];else if(p[i]!==a[i])return null;}
  return params;
}
function jsonBody(req){
  if(!req.body.trim())return{error:"Body is empty. Send JSON, e.g. {\"name\":\"New User\",\"role\":\"developer\"}"};
  try{var v=JSON.parse(req.body);if(typeof v!=="object"||v===null||Array.isArray(v))return{error:"JSON body must be an object, not an array or a single value."};return{value:v};}
  catch(e){return{error:"Body is not valid JSON: "+e.message};}
}
var routes=[
 {method:"GET",pattern:"/",desc:"Server info",handler:function(){return{status:200,body:{server:"TOUSI HTTP Simulator",version:"1.0",routes:routes.map(function(r){return r.method+" "+r.pattern;})}};}},
 {method:"GET",pattern:"/health",desc:"Health check",handler:function(){return{status:200,body:{status:"ok",users:users.length,uptimeNote:"simulated"}};}},
 {method:"GET",pattern:"/users",desc:"List users (?role= filters)",handler:function(req){
   var list=users;
   if(req.query.role)list=list.filter(function(u){return u.role===req.query.role;});
   return{status:200,body:{count:list.length,users:list}};}},
 {method:"GET",pattern:"/users/:id",desc:"One user by id",handler:function(req,params){
   var u=users.filter(function(x){return String(x.id)===params.id;})[0];
   if(!u)return{status:404,body:{error:"User "+params.id+" not found"}};
   return{status:200,body:u};}},
 {method:"POST",pattern:"/users",desc:"Create user (auth, JSON body)",handler:function(req){
   var j=jsonBody(req);if(j.error)return{status:422,body:{error:j.error}};
   if(!j.value.name||typeof j.value.name!=="string"||!j.value.name.trim())return{status:422,body:{error:"Field 'name' is required and must be non-empty text."}};
   if(users.some(function(u){return u.name.toLowerCase()===j.value.name.trim().toLowerCase();}))return{status:409,body:{error:"A user named '"+j.value.name.trim()+"' already exists."}};
   var id=users.reduce(function(m,u){return Math.max(m,u.id);},0)+1;
   var u={id:id,name:j.value.name.trim(),role:(typeof j.value.role==="string"&&j.value.role.trim())?j.value.role.trim():"member"};
   users.push(u);save(LS_USERS,users);
   return{status:201,headers:{Location:"/users/"+id},body:u};}},
 {method:"PUT",pattern:"/users/:id",desc:"Update user (auth, JSON body)",handler:function(req,params){
   var u=users.filter(function(x){return String(x.id)===params.id;})[0];
   if(!u)return{status:404,body:{error:"User "+params.id+" not found"}};
   var j=jsonBody(req);if(j.error)return{status:422,body:{error:j.error}};
   if(j.value.name!==undefined){if(typeof j.value.name!=="string"||!j.value.name.trim())return{status:422,body:{error:"Field 'name' must be non-empty text."}};u.name=j.value.name.trim();}
   if(j.value.role!==undefined){if(typeof j.value.role!=="string"||!j.value.role.trim())return{status:422,body:{error:"Field 'role' must be non-empty text."}};u.role=j.value.role.trim();}
   save(LS_USERS,users);return{status:200,body:u};}},
 {method:"DELETE",pattern:"/users/:id",desc:"Delete user (auth)",handler:function(req,params){
   var before=users.length;users=users.filter(function(x){return String(x.id)!==params.id;});
   if(users.length===before)return{status:404,body:{error:"User "+params.id+" not found"}};
   save(LS_USERS,users);return{status:200,body:{deleted:params.id,remaining:users.length}};}},
 {method:"POST",pattern:"/echo",desc:"Echo body + headers back",handler:function(req){return{status:200,body:{echo:req.body,headers:req.headers,query:req.query}};}},
 {method:"GET",pattern:"/teapot",desc:"418 for fun",handler:function(){return{status:418,body:{error:"I'm a teapot. I cannot brew coffee."}};}},
 {method:"GET",pattern:"/boom",desc:"Deliberate 500",handler:function(){throw new Error("Simulated handler crash in /boom");}}
];
function handleRequest(raw){
  var t0=(typeof performance!=="undefined"&&performance.now)?performance.now():Date.now();
  var trace=[];
  var parsed=parseRaw(raw);
  if(parsed.error){
    trace.push("parser: REJECTED — "+parsed.error);
    return finish({status:400,body:{error:parsed.error}},null,trace,t0,"parse error");
  }
  trace.push("parser: "+parsed.method+" "+parsed.path+" ("+Object.keys(parsed.headers).length+" headers, body "+parsed.body.length+" chars)");
  if(mw.cors&&parsed.method==="OPTIONS"){
    trace.push("middleware cors: preflight answered 204");
    return finish({status:204,body:null,headers:{"Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization"}},parsed,trace,t0,"cors preflight");
  }
  if(mw.auth&&["POST","PUT","DELETE"].indexOf(parsed.method)>=0&&parsed.path.indexOf("/users")===0){
    if(parsed.headers["authorization"]!=="Bearer demo-token"){
      trace.push("middleware auth: REJECTED — missing/wrong Bearer token");
      return finish({status:401,body:{error:"Unauthorized. Add header: Authorization: Bearer demo-token"},headers:{"WWW-Authenticate":"Bearer"}},parsed,trace,t0,"auth rejected");
    }
    trace.push("middleware auth: token accepted");
  } else trace.push("middleware auth: skipped (public route or auth off)");
  var pathMatches=[],chosen=null,params=null;
  routes.forEach(function(r){var p=matchRoute(r.pattern,parsed.path);if(p){pathMatches.push(r.method);if(r.method===parsed.method){chosen=r;params=p;}}});
  if(!pathMatches.length){
    trace.push("router: no route for "+parsed.path);
    return finish({status:404,body:{error:"No route matches "+parsed.method+" "+parsed.path,hint:"Try GET / for the route list"}},parsed,trace,t0,"no route");
  }
  if(!chosen){
    trace.push("router: path exists, method "+parsed.method+" not allowed (Allow: "+pathMatches.join(", ")+")");
    return finish({status:405,body:{error:"Method "+parsed.method+" not allowed on "+parsed.path,allow:pathMatches},headers:{Allow:pathMatches.join(", ")}},parsed,trace,t0,"method not allowed");
  }
  trace.push("router: matched "+chosen.method+" "+chosen.pattern+(Object.keys(params).length?" params="+JSON.stringify(params):""));
  try{
    var res=chosen.handler(parsed,params);
    trace.push("handler: returned "+res.status);
    return finish(res,parsed,trace,t0,chosen.pattern);
  }catch(e){
    trace.push("handler: THREW — "+e.message+" (caught, 500 returned, server stays up)");
    return finish({status:500,body:{error:"Internal Server Error",detail:e.message}},parsed,trace,t0,"handler crash");
  }
}
function finish(res,parsed,trace,t0,note){
  var ms=Math.max(1,Math.round(((typeof performance!=="undefined"&&performance.now)?performance.now():Date.now())-t0));
  var bodyText=res.body===null||res.body===undefined?"":JSON.stringify(res.body,null,2);
  var headers={"Content-Type":"application/json","Content-Length":String(bodyText.length),"Server":"TOUSI-Sim/1.0","X-Response-Time":ms+"ms","Date":new Date().toUTCString()};
  if(res.headers)for(var k in res.headers)headers[k]=res.headers[k];
  if(mw.cors){headers["Access-Control-Allow-Origin"]="*";}
  var rawRes="HTTP/1.1 "+res.status+" "+(REASONS[res.status]||"")+"\n"+Object.keys(headers).map(function(h){return h+": "+headers[h];}).join("\n")+"\n\n"+bodyText;
  if(mw.log){
    seq++;log.push({n:seq,time:new Date().toLocaleTimeString(),method:parsed?parsed.method:"?",path:parsed?parsed.path:"(unparseable)",status:res.status,ms:ms,note:note});
    if(log.length>100)log=log.slice(-100);
    save(LS_LOG,log);
  }
  trace.push(mw.log?"middleware logging: recorded":"middleware logging: OFF (not recorded)");
  return{status:res.status,reason:REASONS[res.status]||"",headers:headers,body:res.body,raw:rawRes,parsed:parsed,trace:trace,ms:ms};
}
/* ---------- UI ---------- */
function $(id){return document.getElementById(id);}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
var PRESETS=[
 ["GET /users","GET /users HTTP/1.1\nHost: localhost\nAccept: application/json\n"],
 ["GET /users/2","GET /users/2 HTTP/1.1\nHost: localhost\n"],
 ["Filter ?role=","GET /users?role=developer HTTP/1.1\nHost: localhost\n"],
 ["POST create (auth)","POST /users HTTP/1.1\nHost: localhost\nContent-Type: application/json\nAuthorization: Bearer demo-token\n\n{\"name\":\"New Person\",\"role\":\"developer\"}"],
 ["POST no auth -> 401","POST /users HTTP/1.1\nHost: localhost\nContent-Type: application/json\n\n{\"name\":\"No Token\"}"],
 ["PUT update","PUT /users/2 HTTP/1.1\nHost: localhost\nContent-Type: application/json\nAuthorization: Bearer demo-token\n\n{\"role\":\"lead developer\"}"],
 ["DELETE user","DELETE /users/3 HTTP/1.1\nHost: localhost\nAuthorization: Bearer demo-token\n"],
 ["404 unknown","GET /nope HTTP/1.1\nHost: localhost\n"],
 ["405 wrong method","PATCH /users HTTP/1.1\nHost: localhost\n"],
 ["400 broken raw","GET users HTTP/1.1\nHost localhost\n"],
 ["500 crash","GET /boom HTTP/1.1\nHost: localhost\n"],
 ["OPTIONS preflight","OPTIONS /users HTTP/1.1\nHost: localhost\nOrigin: example.local\nAccess-Control-Request-Method: POST\n"]
];
function renderPresets(){$("presets").innerHTML=PRESETS.map(function(p,i){return '<button type="button" data-i="'+i+'">'+esc(p[0])+'</button>';}).join("");
 Array.prototype.forEach.call($("presets").querySelectorAll("button"),function(b){b.addEventListener("click",function(){$("raw").value=PRESETS[+b.getAttribute("data-i")][1];hideErr();});});}
function renderRoutes(){$("routes").innerHTML=routes.map(function(r){return '<div class="route"><b>'+r.method+'</b><span>'+esc(r.pattern)+'</span><span class="note">'+esc(r.desc)+'</span></div>';}).join("");}
function renderUsers(){$("usersBox").innerHTML=users.length?("<table><thead><tr><th>ID</th><th>Name</th><th>Role</th></tr></thead><tbody>"+users.map(function(u){return "<tr><td class='mono'>"+u.id+"</td><td>"+esc(u.name)+"</td><td>"+esc(u.role)+"</td></tr>";}).join("")+"</tbody></table>"):'<p class="note">Store is empty. POST /users to add one, or Reset data.</p>';}
function renderLog(){
 $("logBody").innerHTML=log.length?log.slice().reverse().map(function(e){return "<tr><td class='mono'>"+e.n+"</td><td>"+esc(e.time)+"</td><td class='mono'>"+esc(e.method)+"</td><td class='mono'>"+esc(e.path)+"</td><td class='mono "+(e.status<300?"s2":e.status<500?"s4":"s5")+"'>"+e.status+"</td><td class='mono'>"+e.ms+"</td><td>"+esc(e.note)+"</td></tr>";}).join(""):'<tr><td colspan="7" class="note">No requests yet.</td></tr>';
 $("stTotal").textContent=log.length;
 $("st2").textContent=log.filter(function(e){return e.status>=200&&e.status<300;}).length;
 $("st4").textContent=log.filter(function(e){return e.status>=400&&e.status<500;}).length;
 $("st5").textContent=log.filter(function(e){return e.status>=500;}).length;
}
function showErr(m){var b=$("errBox");b.textContent=m;b.className="err show";}
function hideErr(){$("errBox").className="err";}
function send(){
 hideErr();
 var raw=$("raw").value;
 if(!raw.trim()){showErr("Request is empty. Pick a preset above or type a request, then press Send.");return null;}
 var res=handleRequest(raw);
 var st=$("respStatus");st.textContent=res.status+" "+res.reason;st.className="status "+(res.status<300?"s2":res.status<500?"s4":"s5");
 $("respMeta").textContent=res.ms+" ms · "+(res.parsed?res.parsed.method+" "+res.parsed.path:"unparseable request");
 $("respRaw").textContent=res.raw;
 $("parsed").textContent=res.parsed?JSON.stringify(res.parsed,null,2):"(parse failed — see trace)";
 $("trace").textContent=res.trace.join("\n");
 if(res.status===400)showErr("400 Bad Request — "+(res.body&&res.body.error?res.body.error:"fix the raw request and send again."));
 renderLog();renderUsers();
 return res;
}
function syncMw(){$("mwLog").checked=!!mw.log;$("mwAuth").checked=!!mw.auth;$("mwCors").checked=!!mw.cors;}
["mwLog","mwAuth","mwCors"].forEach(function(id){$(id).addEventListener("change",function(){mw={log:$("mwLog").checked,auth:$("mwAuth").checked,cors:$("mwCors").checked};save(LS_MW,mw);});});
$("sendBtn").addEventListener("click",send);
$("clearBtn").addEventListener("click",function(){log=[];seq=0;save(LS_LOG,log);renderLog();});
$("resetBtn").addEventListener("click",function(){users=DEFAULT_USERS.slice();save(LS_USERS,users);renderUsers();});
$("buildBtn").addEventListener("click",function(){
 var m=$("bMethod").value,p=$("bPath").value.trim();
 if(p.charAt(0)!=="/"){showErr("Path must start with /. Example: /users");return;}
 hideErr();
 var needsBody=(m==="POST"||m==="PUT"||m==="PATCH");
 $("raw").value=m+" "+p+" HTTP/1.1\nHost: localhost\n"+(needsBody?"Content-Type: application/json\nAuthorization: Bearer demo-token\n\n{\"name\":\"Built User\",\"role\":\"developer\"}":"Accept: application/json\n");
});
$("raw").value=PRESETS[0][1];
renderPresets();renderRoutes();renderUsers();renderLog();syncMw();
window.HTTPServerLab={parseRaw:parseRaw,handleRequest:handleRequest,routes:routes,send:send,
 getUsers:function(){return users;},getLog:function(){return log;},setMw:function(m){mw=m;save(LS_MW,mw);syncMw();},getMw:function(){return mw;}};
