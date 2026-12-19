'use strict';
const results=$('#results'),login=$('#login');
let token='',rows=[],role='',region='',expiry;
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
 token=role=region='';
 individual=false;rows=[];results.innerHTML='';render();
 $('#login .error').textContent=message;
}
let individual=false;
function respondentNumbers(){
 // Data arrives newest first. Assign numbers before applying any filters.
 return new Map(rows.map((r,i)=>[r.id,String(rows.length-i).padStart(3,'0')]));
}
function showPeople(records,labels,numbers){
 const list=$('#people');
 const date=new Intl.DateTimeFormat(t('th-TH','en-GB'),{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const titles=t(['ตำแหน่ง','ความถี่ในการอ่านภาพ X-ray','ปัญหาที่พบ','ผลกระทบต่อการทำงาน','ขั้นตอนที่ต้องการปรับปรุง','การประเมินภาพสะโพกและเชิงกราน','ข้อเสนอแนะและเหตุผล'],
 ['Role','X-ray review frequency','Problems encountered','Impact on work','Step to improve','Hip and pelvic X-rays','Suggested improvement and reason']);
 const extra=(main,other)=>other?main+' — '+other:main;
 for(const r of records){
  const entry=document.createElement('details');
  const summary=document.createElement('summary');
  const roleName=extra(labels.role[r.role],r.role_other);
  summary.innerHTML='<strong></strong><span></span><time></time>'+icon('down');
  summary.querySelector('strong').textContent=t('ผู้ตอบ #','Respondent #')+numbers.get(r.id);
  summary.querySelector('span').textContent=roleName;
  summary.querySelector('time').dateTime=r.created_at;
  summary.querySelector('time').textContent=date.format(new Date(r.created_at));
  entry.append(summary);
  entry.addEventListener('toggle',()=>{
   if(!entry.open||entry.querySelector('dl'))return;
   const answers=[roleName,labels.frequency[r.frequency],
    r.issues.map(i=>extra(labels.issues[i],i===8?r.issues_other:null)).join('\n'),
    r.impact==null?t('ข้ามข้อนี้ เพราะไม่พบปัญหาที่สำคัญ','Skipped because no significant problems were reported'):r.impact+' / 5',
    extra(labels.stage[r.stage],r.stage_other),extra(labels.hip[r.hip],r.detail),
    r.suggestion||t('ไม่ได้ตอบ','No answer')];
   const dl=document.createElement('dl');
   answers.forEach((answer,i)=>{
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=(i+1)+'. '+titles[i];
    dd.textContent=answer;
    dl.append(dt,dd);
   });
   entry.append(dl);
  });
  list.append(entry);
 }
}
function draw(){
 const numbers=respondentNumbers();
 const labels=dataLabels();
 const filtered=rows.filter(r=>(!role||String(r.role)===role)&&(!region||String(r.hip)===region));
 const n=filtered.length;
 const scores=filtered.filter(r=>r.impact!=null);
 const avg=scores.length?(scores.reduce((s,r)=>s+r.impact,0)/scores.length).toFixed(2):'–';
 const select=(id,list,title)=>`<select id="${id}" aria-label="${title}"><option value="">${title}</option>${list.map((v,i)=>`<option value="${i}">${v}</option>`).join('')}</select>`;
 const stat=(title,num)=>`<section class="card">${title}<b>${num}</b></section>`;
 const chart=(key,title,wide=false)=>{
  const items=labels[key].map((s,i)=>({s,count:filtered.filter(r=>key==='issues'?r.issues.includes(i):r[key]===i).length}));
  if(key==='issues'||key==='stage')items.sort((a,b)=>b.count-a.count);
  return `<section class="card ${wide?'wide':''}"><h2>${title}</h2>${key==='issues'?'<small>'+t('เลือกได้หลายข้อ ร้อยละคิดจากผู้ตอบในกลุ่มที่เลือก','Multiple selections. Percentages use the filtered group.')+'</small>':''}
  ${items.map(o=>`<div class="row"><span>${o.s}</span><b>${o.count} · ${Math.round(o.count*100/n)}%</b></div><progress aria-label="${o.s}" value="${o.count}" max="${n}"></progress>`).join('')}</section>`;
 };
 results.innerHTML=`<div class="toolbar"><h1>${t('ผลแบบสอบถาม','Survey results')}</h1>
 <button id="reload">${icon('refresh')}${t('อัปเดต','Refresh')}</button>
 <button id="csv" class="primary" ${n?'':'disabled'}>${icon('download')}CSV</button>
 <button class="link" id="logout">${t('ออกจากระบบ','Sign out')}</button></div>
 <div class="filters">${select('role',labels.role,t('ทุกตำแหน่ง','All roles'))}${select('region',labels.hip,t('ประสบการณ์อ่านภาพสะโพกทั้งหมด','All hip X-ray experience'))}</div>
 <div class="stats">${stat(t('ผู้ตอบทั้งหมด','Total responses'),rows.length)}${stat(t('ผู้ตอบตามตัวกรอง','Filtered responses'),n)}${stat(t('มีปัญหาภาพสะโพก','Hip difficulties'),filtered.filter(r=>r.hip===0).length)}${stat(t('ผลกระทบเฉลี่ย','Mean impact'),avg+' / 5')}</div>
 <p class="dashNote">${t('นับจากจำนวนครั้งที่ส่งแบบสอบถามแบบไม่ระบุชื่อ ผู้ตอบคนเดิมอาจส่งได้มากกว่าหนึ่งครั้ง','Anonymous submissions are counted separately, including repeat submissions.')}</p>
 <div class="views">
 <button id="overview" aria-pressed="${!individual}">${icon('chart')}${t('ภาพรวม','Overview')}</button>
 <button id="individual" aria-pressed="${individual}">${icon('form')}${t('คำตอบรายคน','Individual answers')} (${n})</button>
 </div>
 ${n?`<section id="people" class="card" hidden><h2>${t('คำตอบรายคน','Individual answers')}</h2><small>${t('เรียงจากล่าสุดตามเวลาไทย · เลือกผู้ตอบเพื่อดูทั้ง 7 ข้อ','Newest first, Bangkok time · Select a response to view all 7 answers')}</small></section><div class="charts">
 ${chart('issues',t('ปัญหาที่พบในการอ่านภาพ X-ray','X-ray interpretation difficulties'),true)}
 ${chart('role',t('ตำแหน่งผู้ตอบ','Roles'))}${chart('frequency',t('ความถี่ในการอ่านภาพ','Reading frequency'))}
 ${chart('stage',t('ขั้นตอนที่อยากปรับปรุง','Steps to improve'))}${chart('hip',t('สะโพกและเชิงกราน','Hip and pelvis'))}
 <section class="card wide" id="feedback"><h2>${t('ความคิดเห็นจากผู้ตอบ','Written feedback')}</h2></section></div>`:`<section class="card empty">${rows.length?t('ไม่พบคำตอบที่ตรงกับตัวกรอง','No matching responses.'):t('ยังไม่มีคำตอบ เมื่อมีผู้ตอบให้กดอัปเดต','No responses yet. Refresh to check again.')}</section>`}
 <p class="dashNote" id="scoreNote">${t('คะแนนเฉลี่ยคำนวณจากผู้ที่ให้คะแนนเท่านั้น จำนวน ','The mean includes only respondents who provided a score. n = ')}${scores.length}</p>`;
 if(n){
  const comments=filtered.filter(r=>r.suggestion||r.detail||r.issues_other||r.role_other||r.stage_other);
  const container=$('#feedback');
  if(!comments.length)container.append(t('ยังไม่มีความคิดเห็น','No comments yet.'));
  for(const r of comments){
   const item=document.createElement('article');item.className='comment';
   const heading=document.createElement('small');
   heading.textContent=t('ผู้ตอบ #','Respondent #')+numbers.get(r.id)+' · '+labels.role[r.role]+(r.role_other?' · '+r.role_other:'')+' · '+new Date(r.created_at).toLocaleDateString(t('th-TH','en-GB'),{timeZone:'Asia/Bangkok'});
   item.append(heading);
   for(const [title,content] of [[t('ปัญหาอื่น','Other problem'),r.issues_other],[t('ขั้นตอนอื่น','Other step'),r.stage_other],[t('สะโพกและเชิงกราน','Hip and pelvis'),r.detail],[t('ข้อเสนอแนะ','Suggestion'),r.suggestion]]){
    if(!content)continue;
    const p=document.createElement('p');p.textContent=title+' — '+content;item.append(p);
   }
   container.append(item);
  }
 }
 function switchView(personal){
  individual=personal;
  $('#overview').setAttribute('aria-pressed',String(!personal));
  $('#individual').setAttribute('aria-pressed',String(personal));
  $('#scoreNote').hidden=personal||!n;
  if(!n)return;
  $('.charts').hidden=personal;
  $('#people').hidden=!personal;
  if(personal&&!$('#people details'))showPeople(filtered,labels,numbers);
 }
 $('#overview').onclick=()=>switchView(false);
 $('#individual').onclick=()=>switchView(true);
 switchView(individual);
 $('#role').value=role;$('#region').value=region;
 $('#role').onchange=e=>{role=e.target.value;draw();};
 $('#region').onchange=e=>{region=e.target.value;draw();};
 $('#logout').onclick=()=>logout();
 $('#csv').onclick=()=>downloadCSV(filtered,labels);
 $('#reload').onclick=async e=>{
  const current=token;
  e.currentTarget.disabled=true;
  try{const latest=await fetchRows(current);if(token===current){rows=latest;draw();}}
  catch{if(token===current)logout(t('โหลดข้อมูลไม่ได้ โปรดเข้าสู่ระบบอีกครั้ง','Could not refresh. Please sign in again.'));}
 };
}
function downloadCSV(records,labels){
 const numbers=respondentNumbers();
 const lines=[['Respondent','UTC','Role','Other role','Frequency','Issues','Other issue','Impact (1–5)','Stage','Other stage','Hip / pelvis','Details','Suggestion']];
 for(const r of records)lines.push(['#'+numbers.get(r.id),r.created_at,labels.role[r.role],r.role_other,labels.frequency[r.frequency],r.issues.map(i=>labels.issues[i]).join(' | '),r.issues_other,r.impact,labels.stage[r.stage],r.stage_other,labels.hip[r.hip],r.detail,r.suggestion]);
 const cell=v=>{
  let s=String(v??'');
  if(/^\s*[=+@\-]|^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 };
 const blob=new Blob(['\uFEFF'+lines.map(line=>line.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='RadSurvey-'+new Date().toISOString().slice(0,10)+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
window.addEventListener('pagehide',()=>{if(token)logout();});
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
navigation();render();
