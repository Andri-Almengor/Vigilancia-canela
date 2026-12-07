// Local opt-in only; authorization always comes from the HttpOnly camera cookie.
export const STATION_KEY='vc_station_mode_v1';
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const deviceId=value=>typeof value==='string'&&value.length<=512?value:'';
export function parseDetection(value){
 if(!value||value.resume!==true||typeof value.motion!=='boolean'||typeof value.sound!=='boolean'||(!value.motion&&!value.sound)||!Number.isInteger(value.sensitivity)||value.sensitivity<0||value.sensitivity>100)return null;
 return {resume:true,motion:value.motion,sound:value.sound,sensitivity:value.sensitivity};
}
export function parseStation(raw){
 try{const s=JSON.parse(raw);if(s?.version!==1||!validId(s.id))return null;const detection=parseDetection(s.detection);return {version:1,id:s.id,videoId:deviceId(s.videoId),micId:deviceId(s.micId),...(detection?{detection}:{})};}catch{return null;}
}
export function saveStation(storage,id,videoId='',micId=''){
 if(!validId(id))throw new Error('Registro de cámara inválido');
 const value={version:1,id,videoId:deviceId(videoId),micId:deviceId(micId)};
 storage.setItem(STATION_KEY,JSON.stringify(value));return value;
}
export function readStation(storage){try{return parseStation(storage.getItem(STATION_KEY));}catch{return null;}}
export function hardwareFor(camera,pref){
 if(!camera||camera.id!==pref?.id)return null;
 const video={width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}};
 const audio={echoCancellation:true,noiseSuppression:true};
 return {video:camera.video?{...video,...(pref.videoId?{deviceId:{exact:pref.videoId}}:{})}:false,audio:camera.microphone?{...audio,...(pref.micId?{deviceId:{exact:pref.micId}}:{})}:false,speaker:!!camera.speaker};
}

export function saveStationDetection(storage,id,settings){
 const station=readStation(storage);
 if(!station||station.id!==id)throw new Error('La activación local de la estación ya no está disponible');
 const detection=settings===null?null:parseDetection(settings);
 if(settings!==null&&!detection)throw new Error('Configuración de detección inválida');
 delete station.detection;if(detection)station.detection=detection;
 storage.setItem(STATION_KEY,JSON.stringify(station));return station;
}
export function resumableDetection(station,hardware){
 const config=parseDetection(station?.detection);
 if(!config||!hardware||config.motion&&!hardware.video||config.sound&&!hardware.audio)return null;
 return config;
}
