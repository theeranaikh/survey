'use strict';
const results=$('#results'),login=$('#login');
let token='',rows=[],role='',region='',version='',expiry;
let pending=false;
const endpoint='/rest/v1/rpc/rad_dashboard';
function render(){
 document.title=t('แดชบอร์ด','Dashboard')+' · RadSurvey';
 login.hidden=!!token;
 results.hidden=!token;
 if(token){draw();return;}
 login.innerHTML=`<div class="seal">${icon('lock')}</div><h2>${t('แดชบอร์ดทีมวิจัย','Team dashboard')}</h2>
 <p>${t('กรอก PIN 6 หลักเพื่อดูผลสำรวจ','Enter your 6-digit PIN to view the results.')}</p>
 <form><label for="pin">PIN</label><input type="password" id="pin" inputmode="numeric" pattern="[0-9]{6}" autocomplete="off" minlength="6" maxlength="6" placeholder="••••••" required>
 <div role="alert" class="error"></div>
 <button class="primary">${t('เข้าสู่ระบบ','Sign in')}</button></form>`;
 $('#pin').oninput=e=>{e.target.value=e.target.value.replace(/[^0-9]/g,'').slice(0,6);};
 $('#login form').onsubmit=signIn;
}
async function rpc(operation,credential,skip_rows=0){
 const data=await request(endpoint,{method:'POST',body:{operation,credential,skip_rows}});
 if(data?.error)throw Error(data.error);
 if(!data)throw Error('unavailable');
 return data;
}
async function signIn(event){
 event.preventDefault();
 if(pending)return;
 pending=true;
 const button=$('#login button');
 button.disabled=$('.lang select').disabled=true;
 button.textContent=t('กำลังตรวจสอบ…','Verifying…');
 $('#login .error').textContent='';
 let key='';
 try{
  const response=rpc('login',$('#pin').value);
  $('#pin').value='';
  key=(await response).session;
  if(!key)throw Error('unavailable');
  rows=await fetchRows(key);
  token=key;
  expiry=setTimeout(()=>logout(t('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่','Session expired. Please sign in again.')),1800000);
  login.innerHTML='';
  render();
 }catch(err){
  if(key)revoke(key);
  $('#login .error').textContent=err.message==='locked'?t('ลองผิดครบ 5 ครั้ง โปรดลองอีกครั้งหลังครบ 15 นาที','Too many attempts. Try again after the 15-minute lockout.'):err.message==='denied'?t('PIN ไม่ถูกต้อง','Incorrect PIN.'):t('เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง','Unable to connect. Please try again.');
  button.textContent=t('เข้าสู่ระบบ','Sign in');
  $('#pin').focus();
 }finally{pending=false;button.disabled=$('.lang select').disabled=false;}
}
async function fetchRows(key){
 const all=[];
 for(;;){
  const {rows:part}=await rpc('list',key,all.length);
  if(!Array.isArray(part))throw Error('unavailable');
  all.push(...part);
  if(part.length<250)break;
 }
 return [...new Map(all.map(row=>[row.id,row])).values()];
}
function revoke(key){
 fetch(projectURL+endpoint,{method:'POST',keepalive:true,headers:{apikey:publicKey,'Content-Type':'application/json'},body:JSON.stringify({operation:'logout',credential:key})}).catch(()=>{});
}
function logout(message=''){
 clearTimeout(expiry);
 if(token)revoke(token);
 token=role=region=version='';
 individual=false;rows=[];results.innerHTML='';render();
 $('#login .error').textContent=message;
}
let individual=false;
function respondentNumbers(){
 // Data arrives newest first. Assign numbers before applying any filters.
 return new Map(rows.map((r,i)=>[r.id,String(rows.length-i).padStart(3,'0')]));
}
const extra=(main,other)=>other?main+' — '+other:main;
const missing=()=>t('ไม่ได้ตอบ / ไม่เกี่ยวข้อง','No answer / not applicable');
const label=(l,k,v)=>v==null?missing():(l[k]?.[v]??missing());
const multiLabel=(l,k,values)=>values?.length?values.map(i=>label(l,k,i)).join('\n'):missing();
function answersFor(r){
 const v=responseVersion(r),l=versionLabels(v);
 const base=[
 extra(l.role[r.role],r.role_other),
 l.frequency[r.frequency],
 r.issues.map(i=>extra(l.issues[i],i===8?r.issues_other:null)).join('\n'),
 r.impact==null?missing():r.impact+' / 5',
 extra(l.stage[r.stage],r.stage_other),
 extra(l.hip[r.hip],r.detail),
 r.suggestion||missing()
 ];
 if(v===2){
  base[1]+='\n'+t('เคสต่อสัปดาห์: ','Cases per week: ')+label(l,'case_volume',r.case_volume);
  if(r.impact!=null)base[3]+='\n'+t('เวลาเพิ่มต่อเคส: ','Extra time per case: ')+label(l,'extra_time',r.extra_time)+'\n'+t('ผลกระทบจริง: ','Actual outcomes: ')+multiLabel(l,'impact_actions',r.impact_actions);
  if(r.hip===0)base[5]+='\n'+t('ความถี่: ','Frequency: ')+label(l,'hip_frequency',r.hip_frequency)+'\n'+t('วิธีจัดการ: ','Current approach: ')+(r.hip_management||missing());
  base[6]=r.latest_problem?t('ปัญหาที่เกิดขึ้น: ','What happened: ')+r.latest_problem+'\n'+t('วิธีจัดการ: ','How handled: ')+(r.latest_resolution||missing()):missing();
 }
 const titles=v===1?t(['ตำแหน่ง','ความถี่ในการอ่านภาพ X-ray','ปัญหาที่พบ','ผลกระทบต่อการทำงาน','ขั้นตอนที่ต้องการปรับปรุง','การประเมินภาพสะโพกและเชิงกราน','ข้อเสนอแนะและเหตุผล'],['Role','X-ray review frequency','Problems encountered','Impact on work','Step to improve','Hip and pelvic X-rays','Suggested improvement and reason']):
 t(['ตำแหน่ง','ความถี่และปริมาณเคสใน 30 วัน','ปัญหาที่พบบ่อยใน 30 วัน (ไม่เกิน 3)','คะแนนและผลกระทบจริง','ขั้นตอนที่ใช้เวลามากที่สุดใน 30 วัน','ปัญหาสะโพกและเชิงกรานใน 30 วัน','เหตุการณ์ล่าสุดและวิธีจัดการ'],['Role','Review frequency and volume in 30 days','Most frequent difficulties in 30 days (up to 3)','Rating and actual impact','Most time-consuming step in 30 days','Hip and pelvic difficulties in 30 days','Most recent difficulty and response']);
 return [titles,base];
}
function showPeople(records,numbers){
 const list=$('#people');
 const date=new Intl.DateTimeFormat(t('th-TH','en-GB'),{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 for(const r of records){
  const entry=document.createElement('details'),summary=document.createElement('summary');
  summary.innerHTML='<strong></strong><span></span><time></time>'+icon('down');
  summary.querySelector('strong').textContent=t('ผู้ตอบ #','Respondent #')+numbers.get(r.id);
  summary.querySelector('span').textContent=extra(dataLabels().role[r.role],r.role_other)+' · '+versionLabel(responseVersion(r));
  summary.querySelector('time').dateTime=r.created_at;
  summary.querySelector('time').textContent=date.format(new Date(r.created_at));
  entry.append(summary);
  entry.addEventListener('toggle',()=>{
   if(!entry.open||entry.querySelector('dl'))return;
   const [titles,answers]=answersFor(r),dl=document.createElement('dl');
   answers.forEach((answer,i)=>{
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=(i+1)+'. '+titles[i];dd.textContent=answer;dl.append(dt,dd);
   });
   entry.append(dl);
  });
  list.append(entry);
 }
}
function draw(){
 const numbers=respondentNumbers(),l=dataLabels();
 const filtered=rows.filter(r=>(!role||String(r.role)===role)&&(!region||String(r.hip)===region)&&(!version||String(responseVersion(r))===version));
 const n=filtered.length;
 const select=(id,list,title)=>`<select id="${id}" aria-label="${title}"><option value="">${title}</option>${list.map((v,i)=>`<option value="${i}">${v}</option>`).join('')}</select>`;
 const stat=(title,num)=>`<section class="card">${title}<b>${num}</b></section>`;
 function chart(records,labels,key,title,wide=false,exclude=[]){
  const population=records.filter(r=>r[key]!=null),n=population.length;
  const multi=['issues','impact_actions'].includes(key);
  const items=labels[key].map((s,i)=>({s,i,count:population.filter(r=>multi?r[key].includes(i):r[key]===i).length})).filter(o=>!exclude.includes(o.i));
  if(key==='issues'||key==='stage')items.sort((a,b)=>b.count-a.count);
  return `<section class="card ${wide?'wide':''}"><h2>${title}</h2><small>${t('ผู้ตอบข้อนี้ ','Responses: ')}${n}${multi?t(' · เลือกได้หลายข้อ',' · Multiple selections'):''}</small>${n?items.map(o=>`<div class="row"><span>${o.s}</span><b>${o.count} · ${Math.round(o.count*100/n)}%</b></div><progress aria-label="${o.s}" value="${o.count}" max="${n}"></progress>`).join(''):`<p class="hint inline-hint">${t('ยังไม่มีข้อมูลที่เกี่ยวข้อง','No applicable responses yet.')}</p>`}</section>`;
 }
 function versionCharts(v){
  const records=filtered.filter(r=>responseVersion(r)===v);
  if(!records.length)return '';
  const labels=versionLabels(v),scores=records.filter(r=>r.impact!=null),avg=scores.length?(scores.reduce((s,r)=>s+r.impact,0)/scores.length).toFixed(2):'–';
  const reviewed=v===2?records.filter(r=>r.frequency!==4):records;
  const hipReviewed=v===2?records.filter(r=>r.hip!==2):records;
  const c=(key,title,wide=false,subset=records,exclude=[])=>chart(subset,labels,key,title,wide,exclude);
  return `<div class="version-block"><h2 class="version-heading">${versionLabel(v)} · ${records.length} ${t('คำตอบ','responses')}</h2>
  <section class="card wide"><strong>${t('คะแนนผลกระทบเฉลี่ย','Mean impact score')}: ${avg} / 5</strong><p class="dashNote">${t('จากผู้ที่ให้คะแนน ','Rated responses: ')}${scores.length}${v===2?t(' · ปัญหาในช่วง 30 วันที่ผ่านมา',' · Difficulties in the past 30 days'):''}</p></section>
  ${c('issues',t('ปัญหาที่พบในการอ่านภาพ X-ray','X-ray interpretation difficulties'),true,reviewed,v===2?[9]:[])}
  ${c('role',t('ตำแหน่งผู้ตอบ','Roles'))}${c('frequency',t('ความถี่ในการอ่านภาพ','Reading frequency'))}
  ${v===2?c('case_volume',t('จำนวนเคสต่อสัปดาห์','Cases per week'))+c('extra_time',t('เวลาเพิ่มต่อเคสที่มีปัญหา','Extra time per affected case'))+c('impact_actions',t('ผลกระทบที่เกิดขึ้นจริง','Actual outcomes'),true):''}
  ${c('stage',v===2?t('ขั้นตอนที่ใช้เวลามากที่สุด','Most time-consuming step'):t('ขั้นตอนที่อยากปรับปรุง','Steps to improve'),false,reviewed,v===2?[7]:[])}
  ${c('hip',t('ประสบการณ์อ่านภาพสะโพกและเชิงกราน','Hip and pelvic X-ray experience'))}
  ${v===2?c('hip_frequency',t('จำนวนครั้งที่พบปัญหาสะโพกใน 30 วัน','Hip difficulties in 30 days')):''}
  <section class="card wide" id="feedback${v}"><h2>${t('คำตอบปลายเปิด','Written feedback')}</h2></section>
  </div>`;
 }
 results.innerHTML=`<div class="toolbar"><h1>${t('ผลแบบสอบถาม','Survey results')}</h1>
 <button id="reload">${icon('refresh')}${t('อัปเดต','Refresh')}</button>
 <button id="csv" class="primary" ${n?'':'disabled'}>${icon('download')}CSV</button>
 <button class="link" id="logout">${t('ออกจากระบบ','Sign out')}</button></div>
 <div class="filters"><select id="version" aria-label="${t('เวอร์ชันแบบสอบถาม','Survey version')}"><option value="">${t('ทุกเวอร์ชัน','All versions')}</option><option value="1">${versionLabel(1)}</option><option value="2">${versionLabel(2)}</option></select>${select('role',l.role,t('ทุกตำแหน่ง','All roles'))}${select('region',l.hip,t('ประสบการณ์อ่านภาพสะโพกทั้งหมด','All hip X-ray experience'))}</div>
 <div class="stats">${stat(t('ผู้ตอบทั้งหมด','Total responses'),rows.length)}${stat(t('ผู้ตอบตามตัวกรอง','Filtered responses'),n)}${stat(t('V1 · ฉบับเดิม','V1 · Original'),filtered.filter(r=>responseVersion(r)===1).length)}${stat(t('V2 · ฉบับปรับปรุง','V2 · Updated'),filtered.filter(r=>responseVersion(r)===2).length)}</div>
 <p class="dashNote">${t('สถิติแยกตามเวอร์ชัน เพราะคำถามมีความหมายต่างกัน · นับจากจำนวนครั้งที่ส่ง ไม่ใช่จำนวนบุคคลที่ยืนยันตัวตน','Statistics are separated by survey version because the questions differ. Counts represent anonymous submissions, not verified unique people.')}</p>
 <div class="views"><button id="overview" aria-pressed="${!individual}">${icon('chart')}${t('ภาพรวม','Overview')}</button><button id="individual" aria-pressed="${individual}">${icon('form')}${t('คำตอบรายคน','Individual answers')} (${n})</button></div>
 ${n?`<section id="people" class="card" hidden><h2>${t('คำตอบรายคน','Individual answers')}</h2><small>${t('เรียงจากล่าสุดตามเวลาไทย · เลือกผู้ตอบเพื่อดูคำตอบทั้ง 7 ข้อ','Newest first, Bangkok time · Select a response to view all 7 answers')}</small></section><div class="charts">${versionCharts(2)}${versionCharts(1)}</div>`:`<section class="card empty">${rows.length?t('ไม่พบคำตอบที่ตรงกับตัวกรอง','No matching responses.'):t('ยังไม่มีคำตอบ เมื่อมีผู้ตอบให้กดอัปเดต','No responses yet. Refresh to check again.')}</section>`}`;
 for(const v of [1,2]){
  const container=$('#feedback'+v);if(!container)continue;
  const comments=filtered.filter(r=>responseVersion(r)===v&&(r.suggestion||r.detail||r.issues_other||r.stage_other||r.hip_management||r.latest_problem));
  if(!comments.length)container.append(t('ยังไม่มีความคิดเห็น','No comments yet.'));
  for(const r of comments){
   const item=document.createElement('article');item.className='comment';
   const heading=document.createElement('small');
   heading.textContent=t('ผู้ตอบ #','Respondent #')+numbers.get(r.id)+' · '+extra(l.role[r.role],r.role_other);
   item.append(heading);
   for(const [title,content] of [[t('ปัญหาอื่น','Other problem'),r.issues_other],[t('ขั้นตอนอื่น','Other step'),r.stage_other],[t('สะโพกและเชิงกราน','Hip and pelvis'),r.detail],[t('วิธีจัดการปัญหาสะโพก','Hip management'),r.hip_management],[t('ข้อเสนอแนะ','Suggestion'),r.suggestion],[t('ปัญหาล่าสุด','Most recent difficulty'),r.latest_problem],[t('วิธีจัดการ','How handled'),r.latest_resolution]]){
    if(!content)continue;
    const p=document.createElement('p');p.textContent=title+' — '+content;item.append(p);
   }
   container.append(item);
  }
 }
 function switchView(personal){
  individual=personal;$('#overview').setAttribute('aria-pressed',String(!personal));$('#individual').setAttribute('aria-pressed',String(personal));
  if(!n)return;
  $('.charts').hidden=personal;$('#people').hidden=!personal;
  if(personal&&!$('#people details'))showPeople(filtered,numbers);
 }
 $('#overview').onclick=()=>switchView(false);$('#individual').onclick=()=>switchView(true);switchView(individual);
 $('#role').value=role;$('#region').value=region;$('#version').value=version;
 $('#role').onchange=e=>{role=e.target.value;draw();};
 $('#region').onchange=e=>{region=e.target.value;draw();};
 $('#version').onchange=e=>{version=e.target.value;draw();};
 $('#logout').onclick=()=>logout();$('#csv').onclick=()=>downloadCSV(filtered);
 $('#reload').onclick=async e=>{
  const current=token;e.currentTarget.disabled=true;
  try{const latest=await fetchRows(current);if(token===current){rows=latest;draw();}}
  catch{if(token===current)logout(t('โหลดข้อมูลไม่ได้ โปรดเข้าสู่ระบบอีกครั้ง','Could not refresh. Please sign in again.'));}
 };
}
function downloadCSV(records){
 const numbers=respondentNumbers();
 const lines=[['Respondent','UTC','Survey version','Role','Other role','Frequency','V2 Cases per week','Issues','Other issue','Impact (1–5)','V2 Extra time per affected case','V2 Actual impacts','V1 Step to improve','V2 Most time-consuming step','Other stage','Hip / pelvis','Details','V2 Hip problem frequency (30 days)','V2 Hip management','V1 Suggestion','V2 Most recent difficulty','V2 Resolution']];
 for(const r of records){
  const v=responseVersion(r),l=versionLabels(v),val=(k)=>r[k]==null?'':l[k]?.[r[k]]??'';
  lines.push(['#'+numbers.get(r.id),r.created_at,v,l.role[r.role],r.role_other,l.frequency[r.frequency],val('case_volume'),r.issues.map(i=>l.issues[i]).join(' | '),r.issues_other,r.impact,val('extra_time'),r.impact_actions?.map(i=>l.impact_actions[i]).join(' | '),v===1?l.stage[r.stage]:'',v===2?l.stage[r.stage]:'',r.stage_other,l.hip[r.hip],r.detail,val('hip_frequency'),r.hip_management,r.suggestion,r.latest_problem,r.latest_resolution]);
 }
 const cell=v=>{
  let s=String(v??'');if(/^\s*[=+@\-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';
 };
 const blob=new Blob(['\uFEFF'+lines.map(line=>line.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='RadSurvey-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
window.addEventListener('pagehide',()=>{if(token)logout();});
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
navigation();render();
