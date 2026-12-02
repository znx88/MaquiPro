// MAQUIPRO · STARTER PARA EL ESTUDIANTE
// Conserva el diseño HTML/CSS. Completa las secciones marcadas como TODO.
// Todas las acciones son simuladas: nunca controles maquinaria real.
const $ = id => document.getElementById(id);
let tasks=[];
function notify(message){
 const toast=$("toast");toast.textContent=message;toast.classList.add("show");
 setTimeout(()=>toast.classList.remove("show"),2400);
}
function renderTasks(){
 $("taskCount").textContent=`${tasks.length} tareas`;
 const list=$("taskList");list.innerHTML="";
 if(!tasks.length){list.innerHTML='<p class="hint">Todavía no hay tareas registradas.</p>';return}
 tasks.forEach(t=>{const row=document.createElement("div");row.className="taskrow";row.textContent=t;list.appendChild(row)});
}
function executeAction(action,source="Interfaz"){
 const allowed=["Abrir puerta","Cerrar puerta","Iniciar carga","Pausar operación","Detener equipos","Confirmar tarea","Cancelar acción"];
 if(!allowed.includes(action)){notify("Acción no válida");return}
 tasks.push(`${action} · ${source} · ${new Date().toLocaleTimeString("es-ES")}`);
 renderTasks();notify(`Acción registrada: ${action}`);
}
document.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>executeAction(b.dataset.action,"Botón")));
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>{
 document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===tab));
 document.querySelectorAll(".modepanel").forEach(p=>p.classList.remove("active"));
 $(tab.dataset.tab==="voice"?"voicePanel":"handsPanel").classList.add("active");
}));

// A. Reconocimiento de voz
const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.,!?¿¡]/g,'').trim().replace(/\s+/g,' ');
const commands = new Map(Object.entries({'abrir puerta':'Abrir puerta','cerrar puerta':'Cerrar puerta','iniciar carga':'Iniciar carga','pausar':'Pausar operación','pausar operacion':'Pausar operación','detener maquina':'Detener equipos','detener equipos':'Detener equipos','confirmar tarea':'Confirmar tarea','cancelar accion':'Cancelar acción'}));
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition, listening=false, voiceError=false;
function voiceStatus(message){$('voiceStatus').textContent=message;$('stateVoice').textContent='Voz: '+message;}
if(Speech){
 recognition=new Speech(); recognition.lang='es-ES'; recognition.continuous=true; recognition.interimResults=false;
 recognition.onstart=()=>{listening=true;voiceStatus('Escuchando');};
 recognition.onend=()=>{listening=false;$('micBtn').setAttribute('aria-pressed','false');if(!voiceError)voiceStatus('Reconocimiento detenido');};
 recognition.onerror=e=>{voiceError=true;voiceStatus(['not-allowed','service-not-allowed'].includes(e.error)?'Permiso de micrófono denegado': 'Error de reconocimiento: '+e.error);};
 recognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){if(!e.results[i].isFinal)continue;const phrase=e.results[i][0].transcript;$('voiceTranscript').textContent=phrase;const action=commands.get(normalize(phrase));if(action){voiceStatus('Escuchando');executeAction(action,'Voz');}else voiceStatus('Comando no reconocido');}};
 $('micBtn').onclick=()=>{try{if(listening){recognition.stop();}else{voiceError=false;recognition.start();listening=true;$('micBtn').setAttribute('aria-pressed','true');voiceStatus('Activando micrófono');}}catch(e){listening=false;voiceStatus(e.message);}};
}else{voiceStatus('Navegador sin reconocimiento de voz');$('micBtn').onclick=()=>notify('Utiliza Chrome o Edge, o los botones manuales');}
// B y C. MediaPipe y gestión de cámara
let landmarker, stream, frame, cameraGeneration=0, lastVideo=-1, lastScan=0;
let candidate='', candidateSince=0, latched='', lastAction=-Infinity, history=[];
const video=$('cameraVideo'), canvas=$('handCanvas');
function cameraStatus(s){$('handStatus').textContent=s;$('stateCamera').textContent='Cámara: '+s;}
let handsLoading;
async function loadHands(){
 if(landmarker)return;
 if(handsLoading)return handsLoading;
 handsLoading=(async()=>{
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';
  if(!window.Hands){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=base+'/hands.js';script.crossOrigin='anonymous';
    script.onload=resolve;script.onerror=()=>reject(Error('No se pudo descargar MediaPipe Hands'));
    document.head.appendChild(script);
   });
  }
  const hands=new window.Hands({locateFile:file=>base+'/'+file});
  hands.setOptions({maxNumHands:2,modelComplexity:0,minDetectionConfidence:0.4,minTrackingConfidence:0.4});
  await hands.initialize();
  landmarker=hands;
 })();
 try{await handsLoading;}finally{handsLoading=null;}
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function angle(a,b,c){const x=a.x-b.x,y=a.y-b.y,z=c.x-b.x,w=c.y-b.y;return Math.acos(Math.max(-1,Math.min(1,(x*z+y*w)/(Math.hypot(x,y)*Math.hypot(z,w)||1))));}
function classify(hands,now){
 if(!hands.length){history=[];return '';}
 if(hands.length===2){history=[];const a=hands[0],b=hands[1];if(dist(a[9],b[9])<0.24 || (dist(a[0],b[0])<0.28 && dist(a[9],b[9])<0.38))return 'Detener equipos';return '';}
 const h=hands[0], x=1-h[0].x; // coordenada de la vista espejo
 history.push({x,y:h[0].y,t:now});history=history.filter(p=>now-p.t<650);
 const first=history[0];if(first && Math.abs(x-first.x)>0.20 && Math.abs(h[0].y-first.y)<0.16){history=[];return x<first.x?'Abrir puerta':'Cerrar puerta';}
 const fingers=[8,12,16,20].map(i=>angle(h[i-3],h[i-2],h[i])>2.15 && dist(h[i],h[0])>dist(h[i-2],h[0])*1.05);
 const thumbUp=h[4].y<h[3].y && h[4].y<h[6].y && angle(h[2],h[3],h[4])>2.4 && dist(h[4],h[9])>dist(h[3],h[9]);
 if(fingers.every(Boolean))return 'Iniciar carga';
 if(fingers.every(f=>!f))return thumbUp?'Confirmar tarea':'Pausar operación';
 return '';
}
function drawHands(hands){
 const ctx=canvas.getContext('2d');canvas.width=video.videoWidth;canvas.height=video.videoHeight;ctx.clearRect(0,0,canvas.width,canvas.height);
 const links=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
 for(const h of hands){ctx.strokeStyle='#22c55e';ctx.lineWidth=3;for(const chain of links){ctx.beginPath();chain.forEach((i,j)=>{const x=h[i].x*canvas.width,y=h[i].y*canvas.height;j?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}ctx.fillStyle='#fff';for(const p of h){ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,3,0,Math.PI*2);ctx.fill();}}
}
async function scan(now){
 const generation=cameraGeneration;
 if(!stream)return;
 try{
  if(video.readyState>=2 && video.currentTime!==lastVideo && now-lastScan>=65){
   lastVideo=video.currentTime;lastScan=now;
   let detected=[];
   landmarker.onResults(results=>{detected=results.multiHandLandmarks||[];});
   await landmarker.send({image:video});
   if(generation!==cameraGeneration||!stream)return;
   drawHands(detected);
   const gesture=classify(detected,now);
   if(gesture!==candidate){candidate=gesture;candidateSince=now;}
   if(!gesture && now-candidateSince>250)latched='';
   const swipe=gesture==='Abrir puerta'||gesture==='Cerrar puerta';
   if(gesture&&(swipe||now-candidateSince>=650)&&gesture!==latched&&now-lastAction>=1500){executeAction(gesture,'Gestos');lastAction=now;latched=gesture;}
   $('handStatus').textContent=gesture?'Gesto detectado: '+gesture:(detected.length?'Mano detectada. Esperando gesto.':'Cámara activa. Muestra las manos.');
  }
 }catch(e){if(generation===cameraGeneration)cameraStatus('Error de reconocimiento: '+e.message);return;}
 if(generation===cameraGeneration&&stream)frame=requestAnimationFrame(scan);
}
async function startCamera(){
 const generation=++cameraGeneration;
 $('startCamera').disabled=true;
 $('stopCamera').disabled=false;
 cameraStatus('Solicitando permiso de cámara…');
 try {
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Abre la web en localhost o HTTPS');
  const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480}},audio:false});
  if(generation!==cameraGeneration){acquired.getTracks().forEach(t=>t.stop());return;}
  stream=acquired;
  video.srcObject=stream;
  video.autoplay=true;video.muted=true;video.playsInline=true;
  $('cameraPlaceholder').hidden=true;$('cameraPlaceholder').style.display='none';
  video.hidden=false;canvas.hidden=false;
  video.style.transform='scaleX(-1)';canvas.style.transform='scaleX(-1)';
  await video.play();
  if(generation!==cameraGeneration)return;
  cameraStatus('Cámara activa. Cargando MediaPipe…');
  try {
   await loadHands();
   if(generation!==cameraGeneration)return;
   lastVideo=-1;lastScan=0;
   cameraStatus('Activa. Muestra la mano completa.');
   frame=requestAnimationFrame(scan);
  } catch(e) {
   if(generation!==cameraGeneration)return;
   console.error('MediaPipe:',e);
   cameraStatus('Cámara activa, reconocimiento no disponible: '+e.message);
  }
 } catch(e) {
  if(generation!==cameraGeneration)return;
  console.error('Cámara:',e);
  stopCamera();
  cameraStatus(e.name+': '+e.message);
 }
}
function stopCamera(){++cameraGeneration;cancelAnimationFrame(frame);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true;canvas.hidden=true;$('cameraPlaceholder').hidden=false;$('cameraPlaceholder').style.display='';$('startCamera').disabled=false;$('stopCamera').disabled=true;history=[];candidate='';latched='';cameraStatus('Apagada');}
$('startCamera').onclick=startCamera;$('stopCamera').onclick=stopCamera;
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{if(t.dataset.tab==='voice')stopCamera();else if(listening)recognition.stop();}));
window.addEventListener('pagehide',()=>{stopCamera();if(listening)recognition.abort();});
// D. Visor de excavadora con Three.js
async function init3D(){
 const T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
 const surface=$('threeCanvas'), renderer=new T.WebGLRenderer({canvas:surface,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 const scene=new T.Scene();scene.background=new T.Color(0xe8edf2);const camera=new T.PerspectiveCamera(42,1,0.1,100);const machine=new T.Group();scene.add(machine);
 scene.add(new T.HemisphereLight(0xffffff,0x59616a,2.4));const light=new T.DirectionalLight(0xffffff,3);light.position.set(5,8,4);scene.add(light);
 const yellow=0xf5b51b,dark=0x30343a,glass=0x6595ad;
 function box(w,h,d,x,y,z,color,parent=machine){const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));m.position.set(x,y,z);parent.add(m);return m;}
 function beam(a,b,w,d,color){const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);const m=box(w,v.length(),d,0,0,0,color);m.position.copy(p.add(q).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return m;}
 for(const z of [-.85,.85]){box(3.1,.55,.65,0,.4,z,dark);for(let x=-1.4;x<=1.41;x+=.28)box(.17,.08,.72,x,.72,z,0x50545a);}
 box(2.5,.4,1.6,0,.88,0,dark);box(2.3,.85,1.65,-.25,1.45,0,yellow);box(.95,1.05,.85,.35,2.25,.4,glass);box(1.05,.13,.95,.35,2.83,.4,yellow);
 beam([.65,1.65,-.35],[1.8,3.35,-.35],.35,.38,yellow);beam([1.8,3.35,-.35],[3.1,1.05,-.35],.28,.32,yellow);beam([.6,1.3,-.35],[1.65,2.95,-.35],.12,.13,0x999999);
 const bucket=box(.85,.55,.9,3.28,.78,-.35,dark);bucket.rotation.z=-.35;for(let i=0;i<4;i++)box(.22,.15,.13,3.7,.55,-.7+i*.23,dark);
 const ground=new T.GridHelper(16,16,0xaab3bd,0xc8d0d8);scene.add(ground);
 let yaw=.65,distance=10,rotating=false;function reset(){yaw=.65;distance=10;rotating=false;}function resize(){const w=surface.clientWidth,h=surface.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}}new ResizeObserver(resize).observe(surface);resize();
 $('rotate3d').onclick=()=>{rotating=!rotating;yaw+=.25;};$('zoomIn3d').onclick=()=>distance=Math.max(5,distance-1);$('zoomOut3d').onclick=()=>distance=Math.min(18,distance+1);$('reset3d').onclick=reset;
 let last=0;renderer.setAnimationLoop(t=>{if(rotating&&last)yaw+=Math.min(t-last,50)*.0007;last=t;camera.position.set(1+Math.cos(yaw)*distance,distance*.48+1,Math.sin(yaw)*distance);camera.lookAt(1,1.4,0);renderer.render(scene,camera);});
}
init3D().catch(e=>{console.error(e);const c=$('threeCanvas');c.title='Visor 3D no disponible: '+e.message;const ctx=c.getContext('2d');if(ctx){c.width=600;c.height=200;ctx.font='16px sans-serif';ctx.fillText('Visor no disponible. Comprueba Internet y WebGL.',15,50);}});
renderTasks();
