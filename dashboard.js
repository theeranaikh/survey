'use strict';
const results=$('#results'),login=$('#login');
let token='',rows=[],role='',region='',expiry;
let pending=false, sentTo='', resendAt=0, countdown;
const target='https://theeranaikh.github.io/survey/dashboard.html';
function render(){
 clearInterval(countdown);
 document.title=t('แดชบอร์ด','Dashboard')+' · RadSurvey';
 login.hidden=!!token;
 results.hidden=!token;
 if(token){draw();return;}
 const email=$('#email')?.value||'';
 if(sentTo){
  login.innerHTML=`<div class="seal">${icon('check')}</div>
  <h2>${t('ตรวจสอบอีเมลของคุณ','Check your inbox')}</h2>
  <p role="status">${t('เปิดลิงก์เข้าสู่ระบบที่ส่งไปยัง','Open the sign-in link sent to')}<br><strong id="recipient"></strong></p>
  <p>${t('หากไม่พบอีเมล ลองตรวจโฟลเดอร์สแปม ใช้ลิงก์ล่าสุดเพียงครั้งเดียว','Check your spam folder. Use the most recent link only once.')}</p>
  <div role="alert" class="error"></div>
  <button id="resend" class="primary"></button><button id="change" class="link">${t('เปลี่ยนอีเมล','Change email')}</button>`;
  $('#recipient').textContent=sentTo;
  $('#change').onclick=()=>{sentTo='';render();$('#email').focus();};
  $('#resend').onclick=()=>sendLink(sentTo);
  function tick(){
   const seconds=Math.max(0,Math.ceil((resendAt-Date.now())/1000));
   $('#resend').disabled=pending||seconds>0;
   $('#resend').textContent=t('ส่งลิงก์อีกครั้ง','Resend link')+(seconds?' ('+seconds+'s)':'');
   if(!seconds)clearInterval(countdown);
  }
  countdown=setInterval(tick,1000);tick();return;
 }
 login.innerHTML=`<div class="seal">${icon('lock')}</div><h2>${t('แดชบอร์ดทีมวิจัย','Team dashboard')}</h2>
 <p>${t('กรอกอีเมลผู้ดูแลเพื่อรับลิงก์เข้าสู่ระบบ','Enter your team email to receive a sign-in link.')}</p>
 <form><label for="email">${t('อีเมล','Email')}</label><input type="email" id="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" required>
 <div role="alert" class="error"></div>
 <button class="primary">${t('ส่งลิงก์เข้าสู่ระบบ','Email me a sign-in link')}</button></form>`;
 $('#email').value=email;
 $('#login form').onsubmit=e=>{e.preventDefault();sendLink($('#email').value.trim().toLowerCase());};
}
async function sendLink(email){
 if(pending)return;
 pending=true;
 clearInterval(countdown);
 login.inert=$('.lang select').disabled=true;
 $('#login .primary').textContent=t('กำลังส่ง…','Sending…');
 $('#login .error').textContent='';
 let message='';
 try{
  await request('/auth/v1/otp?redirect_to='+encodeURIComponent(target),{method:'POST',body:{email,create_user:true}});
  sentTo=email;resendAt=Date.now()+60000;
 }catch(err){
  const reason=err.message;
  message=reason==='setup'?setupMessage():/429|rate_limit/.test(reason)
   ?t('ส่งอีเมลถึงขีดจำกัดแล้ว กรุณารอสักครู่แล้วลองใหม่','Too many requests. Please wait before trying again.')
   :t('ส่งลิงก์ไม่ได้ โปรดตรวจอีเมลหรือแจ้งผู้ดูแลให้ตรวจการตั้งค่าส่งอีเมล','Could not send a link. Check your address or contact the administrator about email delivery.');
 }finally{
  pending=false;login.inert=$('.lang select').disabled=false;
  render();$('#login .error').textContent=message;
 }
}
async function handleLink(){
 const params=new URLSearchParams(location.hash.slice(1));
 const access=params.get('access_token');
 if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 const invalid=t('ลิงก์หมดอายุหรือใช้แล้ว กรุณาขอลิงก์ใหม่','This link expired or was already used. Request another link.');
 if(!access){
  if(params.has('error')||params.has('error_code'))$('#login .error').textContent=invalid;
  return;
 }
 params.delete('refresh_token');params.delete('access_token');
 login.inert=$('.lang select').disabled=true;
 $('#login .primary').textContent=t('กำลังตรวจสอบสิทธิ์…','Verifying access…');
 try{
  const user=await request('/auth/v1/user',{token:access});
  if(!user?.email_confirmed_at)throw Error('forbidden');
  const data=await fetchRows(access);
  const seconds=Number(params.get('expires_in'))||3600;
  const remaining=Math.min(3600,seconds,params.get('expires_at')?Number(params.get('expires_at'))-Date.now()/1000:3600);
  if(!Number.isFinite(remaining)||remaining<1)throw Error('expired');
  rows=data;token=access;
  expiry=setTimeout(()=>logout(t('เซสชันหมดอายุ กรุณาขอลิงก์ใหม่','Session expired. Request another link.')),remaining*1000);
  login.innerHTML='';
  render();
 }catch(err){
  revoke(access);
  render();
  $('#login .error').textContent=err.message==='forbidden'?t('อีเมลนี้ไม่มีสิทธิ์ดูผลสำรวจ','This email cannot access the results.'):t('ตรวจสอบลิงก์ไม่ได้ กรุณาขอลิงก์ใหม่','Could not verify this link. Request another link.');
 }finally{login.inert=$('.lang select').disabled=false;}
}
async function fetchRows(jwt){
 const member=await request('/rest/v1/rad_admins?select=email&limit=1',{token:jwt});
 if(!member?.length)throw Error('forbidden');
 const all=[];
 for(;;){
  const part=await request('/rest/v1/rad_responses?select=*&order=created_at.desc,id.desc&limit=500&offset='+all.length,{token:jwt});
  if(!part.length)break;
  all.push(...part);
  if(part.length<500)break;
 }
 return [...new Map(all.map(row=>[row.id,row])).values()];
}
function revoke(jwt){
 request('/auth/v1/logout?scope=local',{method:'POST',token:jwt}).catch(()=>{});
}
function logout(message=''){
 clearTimeout(expiry);
 if(token)revoke(token);
 sentTo=token=role=region='';
 rows=[];results.innerHTML='';render();
 $('#login .error').textContent=message;
}
function draw(){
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
 <div class="stats">${stat(t('คำตอบในกลุ่ม','Responses'),n)}${stat(t('มีปัญหาภาพสะโพก','Hip difficulties'),filtered.filter(r=>r.hip===0).length)}${stat(t('ผลกระทบเฉลี่ย','Mean impact'),avg+' / 5')}</div>
 ${n?`<div class="charts">
 ${chart('issues',t('ปัญหาที่พบในการอ่านภาพ X-ray','X-ray interpretation difficulties'),true)}
 ${chart('role',t('ตำแหน่งผู้ตอบ','Roles'))}${chart('frequency',t('ความถี่ในการอ่านภาพ','Reading frequency'))}
 ${chart('stage',t('ขั้นตอนที่อยากปรับปรุง','Steps to improve'))}${chart('hip',t('สะโพกและเชิงกราน','Hip and pelvis'))}
 <section class="card wide" id="feedback"><h2>${t('ความคิดเห็นจากผู้ตอบ','Written feedback')}</h2></section></div>`:`<section class="card empty">${rows.length?t('ไม่พบคำตอบที่ตรงกับตัวกรอง','No matching responses.'):t('ยังไม่มีคำตอบ เมื่อมีผู้ตอบให้กดอัปเดต','No responses yet. Refresh to check again.')}</section>`}
 <p class="dashNote">${t('คะแนนเฉลี่ยคำนวณจากผู้ที่ให้คะแนนเท่านั้น จำนวน ','The mean includes only respondents who provided a score. n = ')}${scores.length}</p>`;
 if(n){
  const comments=filtered.filter(r=>r.suggestion||r.detail||r.issues_other||r.role_other||r.stage_other);
  const container=$('#feedback');
  if(!comments.length)container.append(t('ยังไม่มีความคิดเห็น','No comments yet.'));
  for(const r of comments){
   const item=document.createElement('article');item.className='comment';
   const heading=document.createElement('small');
   heading.textContent=labels.role[r.role]+(r.role_other?' · '+r.role_other:'')+' · '+new Date(r.created_at).toLocaleDateString(t('th-TH','en-GB'),{timeZone:'Asia/Bangkok'});
   item.append(heading);
   for(const [title,content] of [[t('ปัญหาอื่น','Other problem'),r.issues_other],[t('ขั้นตอนอื่น','Other step'),r.stage_other],[t('สะโพกและเชิงกราน','Hip and pelvis'),r.detail],[t('ข้อเสนอแนะ','Suggestion'),r.suggestion]]){
    if(!content)continue;
    const p=document.createElement('p');p.textContent=title+' — '+content;item.append(p);
   }
   container.append(item);
  }
 }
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
 const lines=[['UTC','Role','Other role','Frequency','Issues','Other issue','Impact (1–5)','Stage','Other stage','Hip / pelvis','Details','Suggestion']];
 for(const r of records)lines.push([r.created_at,labels.role[r.role],r.role_other,labels.frequency[r.frequency],r.issues.map(i=>labels.issues[i]).join(' | '),r.issues_other,r.impact,labels.stage[r.stage],r.stage_other,labels.hip[r.hip],r.detail,r.suggestion]);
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
navigation();render();handleLink();
