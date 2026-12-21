'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let english = new URLSearchParams(location.search).get('lang') === 'en';
const t = (th,en) => english ? en : th;
const paths = {
  form:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8M8 16h5',
  chart:'M4 20V9m7 11V4m7 16v-7',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',
  time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
  arrow:'M4 12h16m-7-7 7 7-7 7', check:'M4 12l5 5L20 6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  refresh:'M20 7a9 9 0 1 0 1 9M20 2v6h-6',
  down:'M6 9l6 6 6-6'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
const isDashboard = document.body.classList.contains('dashboard');
const dataLabels = () => ({
 role: t(['รังสีแพทย์','แพทย์ออร์โธปิดิกส์','แพทย์เวชศาสตร์ฉุกเฉิน','แพทย์ทั่วไป','นักศึกษาแพทย์','อื่น ๆ'],
         ['Radiologist','Orthopaedic surgeon','Emergency physician','General practitioner','Medical student','Other']),
 frequency: t(['ทุกวัน','หลายครั้งต่อสัปดาห์','หลายครั้งต่อเดือน','นาน ๆ ครั้ง','ไม่เคย'],
         ['Daily','Several times a week','Several times a month','Rarely','Never']),
 issues: t(['ปริมาณภาพที่ต้องประเมินมาก','รอยร้าวหรือความผิดปกติที่สังเกตได้ยาก','คุณภาพของภาพไม่เหมาะสม','ข้อจำกัดด้านเวลา','ความไม่มั่นใจในการแปลผล','การเข้าถึงข้อมูลประกอบการวินิจฉัย','ข้อจำกัดของซอฟต์แวร์ที่ใช้งาน','ไม่พบปัญหาที่สำคัญ','อื่น ๆ'],
          ['High image volume','Subtle fractures or abnormalities','Poor image quality','Time pressure','Uncertainty in interpretation','Access to clinical information','Software limitations','No significant problems','Other']),
 stage: t(['การเข้าถึงภาพและข้อมูลผู้ป่วย','การคัดกรองภาพเบื้องต้น','การค้นหาตำแหน่งความผิดปกติ','การตรวจสอบและยืนยันความผิดปกติ','การจัดทำรายงานผล','ไม่มีขั้นตอนที่ต้องการปรับปรุง','อื่น ๆ'],
          ['Accessing images and patient information','Initial screening','Locating abnormalities','Confirming findings','Reporting','No changes needed','Other']),
 hip: t(['พบปัญหา','ไม่พบปัญหาเป็นพิเศษ','ยังไม่เคยประเมินภาพบริเวณนี้'],['I have encountered difficulties','No particular difficulties','I have not reviewed this region'])
});
function navigation(){
 document.documentElement.lang=t('th','en');
 const suffix = english ? '?lang=en' : '';
 const link = (page, symbol, label,active) => '<a href="./'+page+'.html'+suffix+'" '+(active?'aria-current="page"':'')+'>'+icon(symbol)+label+'</a>';
 const language = '<label class="lang">'+icon('globe')+'<select aria-label="Language / ภาษา"><option value="th">TH</option><option value="en">EN</option></select>'+icon('down')+'</label>';
 if(!isDashboard) $('#language').innerHTML=language;
 else $('header').innerHTML='<nav><div class="brand"><img src="mark.svg" alt="">Rad<span>Survey</span></div>'+
 link('index','form',t('แบบสอบถาม','Survey'),!isDashboard)+link('dashboard','chart',t('แดชบอร์ด','Dashboard'),isDashboard)+
 language+'</nav>';
 $('.lang select').value=document.documentElement.lang;
 $('.lang select').onchange=e=>{
  english=e.target.value==='en';
  history.replaceState(null,'',location.pathname+(english?'?lang=en':''));
  navigation(); render();
 };
}
const configured = projectURL.startsWith('https://') && publicKey.length>20;
async function request(path, {method='GET',token,body,headers={}}={}){
 if(!configured) throw Error('setup');
 const res=await fetch(projectURL+path,{
   method, signal:AbortSignal.timeout(16000), cache:'no-store',
   headers:{apikey:publicKey,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},
   body:body?JSON.stringify(body):undefined
 });
 const str=await res.text();
 const data=str?JSON.parse(str):null;
 if(!res.ok) throw Error(data?.code || String(res.status));
 return data;
}
function setupMessage(){
 return t('ยังไม่ได้เชื่อมต่อ Supabase กรุณาแจ้งผู้ดูแลแบบสอบถาม','Supabase is not configured. Please contact the survey owner.');
}

// v1 labels are immutable; only v2 gets time-bounded questions and new selections.
const responseVersion = r => r.survey_version===2 ? 2 : 1;
const versionLabel = v => v===2 ? t('V2 · ฉบับปรับปรุง','V2 · Updated') : t('V1 · ฉบับเดิม','V1 · Original');
function versionLabels(v=2){
 const l=dataLabels();
 if(v!==2)return l;
 l.frequency[4]=t('ไม่ได้ประเมินเลย','No reviews');
 l.issues.push(t('ไม่ได้ประเมินภาพในช่วง 30 วัน','No reviews in the past 30 days'));
 l.stage[5]=t('ไม่มีขั้นตอนที่ใช้เวลามากเป็นพิเศษ','No particularly time-consuming step');
 l.stage.push(t('ไม่ได้ประเมินภาพในช่วง 30 วัน','No reviews in the past 30 days'));
 l.hip=t(['พบปัญหา','ประเมินแล้ว ไม่พบปัญหาเป็นพิเศษ','ไม่ได้ประเมินภาพบริเวณนี้ในช่วง 30 วัน'],['Encountered difficulties','Reviewed, no particular difficulties','No reviews of this region in the past 30 days']);
 l.case_volume=t(['0 เคส','น้อยกว่า 1 เคส/สัปดาห์ (แต่มีเคสในรอบ 30 วัน)','1–5 เคส','6–10 เคส','11–25 เคส','26–50 เคส','51 เคสขึ้นไป','ไม่แน่ใจ'],['0 cases','Less than 1/week (but reviewed in the last 30 days)','1–5 cases','6–10 cases','11–25 cases','26–50 cases','51 or more cases','Not sure']);
 l.extra_time=t(['ไม่เพิ่มเวลา','1–5 นาที','6–10 นาที','11–20 นาที','21–30 นาที','มากกว่า 30 นาที','ไม่แน่ใจ'],['No extra time','1–5 minutes','6–10 minutes','11–20 minutes','21–30 minutes','Over 30 minutes','Not sure']);
 l.impact_actions=t(['ต้องปรึกษาแพทย์ผู้เชี่ยวชาญ','ต้องกลับมาประเมินภาพซ้ำ','ต้องส่งตรวจเพิ่มเติมหรือถ่ายภาพเพิ่ม','รายงานผลหรือการดูแลผู้ป่วยล่าช้า','ไม่มีผลในลักษณะข้างต้น','ไม่แน่ใจ'],['Consulted a specialist','Re-reviewed images','Ordered additional tests or imaging','Delayed reporting or patient care','None of the above','Not sure']);
 l.hip_frequency=t(['1 ครั้ง','2–5 ครั้ง','6–10 ครั้ง','11 ครั้งขึ้นไป','จำไม่ได้ / ไม่แน่ใจ'],['Once','2–5 times','6–10 times','11 or more times','Cannot recall / not sure']);
 return l;
}
