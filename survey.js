'use strict';
const form=$('#survey');
let sent=false,busy=false,tried=false;
const responseId=crypto.randomUUID();
const value=key=>form.elements[key]?.value?.trim()||'';
const ticks=key=>$$('[name='+key+']:checked').map(el=>Number(el.value));
const choose=(key,i)=>{const el=form.querySelector('[name="'+key+'"][value="'+i+'"]');if(el)el.checked=true;};
const extra=name=>`<input type="text" hidden name="${name}" maxlength="160" placeholder="${t('โปรดระบุ','Please specify')}" aria-label="${t('ระบุคำตอบอื่น','Specify other')}">`;
const textBox=(key,placeholder)=>`<textarea name="${key}" aria-label="${placeholder}" placeholder="${placeholder}" maxlength="800" rows="3"></textarea>`;
const choices=(key,labels,multi=false,scale=false,hide=[])=>`<div class="choices ${scale?'scale':''}">${labels.map((label,j)=>`<label ${hide.includes(j)?'hidden':''}><input type="${multi?'checkbox':'radio'}" name="${key}" value="${scale?j+1:j}"><span>${label}</span></label>`).join('')}</div>`;
const sub=(title,body)=>`<div class="subquestion"><h3>${title}</h3>${body}</div>`;
function render(){
 const saved=[...new FormData(form)],l=versionLabels();
 document.title=t('แบบสำรวจการอ่านภาพ X-ray','X-ray workflow survey')+' · RadSurvey';
 $('#cover').innerHTML=`<h1>${t('แบบสำรวจปัญหาในการ<br>อ่านภาพ X-ray','X-ray interpretation<br>workflow survey')}</h1>
 <p>${t('สำหรับบุคลากรทางการแพทย์และนักศึกษาแพทย์','For healthcare professionals and medical students')}</p>
 <div class="meta"><span>${icon('time')}${t('4–5 นาที','4–5 min')}</span><span>${icon('form')}${t('7 คำถาม','7 questions')}</span><span>${icon('shield')}${t('ไม่ระบุชื่อ','Anonymous')}</span></div>`;
 $('#success').innerHTML=`<div class="seal">${icon('check')}</div><h2>${t('ขอบคุณสำหรับคำตอบ','Thank you for your feedback')}</h2><p>${t('บันทึกคำตอบเรียบร้อยแล้ว ปิดหน้านี้ได้เลย','Your response has been saved. You can close this page.')}</p>`;
 if(sent)return;
 const section=(i,title,content,optional=false)=>`<section class="card question" id="q${i}" role="group" aria-labelledby="title${i}" tabindex="-1"><h2 id="title${i}"><span class="num">${i+1}</span><span>${title}${optional?' <small>'+t('(ไม่บังคับ)','(optional)')+'</small>':' <b class="star">*</b>'}</span></h2>${content}<div class="error" hidden>${t('กรุณาตอบข้อนี้ให้ครบ','Please complete this question.')}</div></section>`;
 const noReview=t('ข้ามข้อนี้ เนื่องจากไม่ได้ประเมิน X-ray ในช่วง 30 วันที่ผ่านมา','Not applicable: no X-rays reviewed in the past 30 days.');
 form.innerHTML=
 section(0,t('ปัจจุบันท่านปฏิบัติงานในตำแหน่งใด','What is your current role?'),choices('role',l.role)+extra('role_other'))+
 section(1,t('ในช่วง 30 วันที่ผ่านมา ท่านอ่านหรือประเมินภาพ X-ray บ่อยเพียงใด','In the past 30 days, how often did you review X-rays?'),choices('frequency',l.frequency)+sub(t('โดยเฉลี่ย ท่านต้องประเมิน X-ray กี่เคสต่อสัปดาห์?','On average, how many X-ray cases did you review per week?'),'<p class="hint inline-hint">'+t('นับเป็นเคสผู้ป่วย ไม่ใช่จำนวนภาพ','Count patient cases, not individual images.')+'</p>'+choices('case_volume',l.case_volume,false,false,[0])))+
 section(2,t('ในช่วง 30 วันที่ผ่านมา ท่านพบปัญหาใดบ่อยที่สุดในการประเมิน X-ray','In the past 30 days, which difficulties did you encounter most frequently when reviewing X-rays?'),`<div id="issue-fields"><p class="hint">${t('เลือกไม่เกิน 3 ข้อ','Select up to 3')}</p>${choices('issues',l.issues,true,false,[9])}${extra('issues_other')}<p class="hint inline-hint" id="issue-limit" role="status"></p></div><div class="na" id="issue-na" hidden>${noReview}</div>`)+
 section(3,t('ปัญหาที่พบส่งผลกระทบต่อการทำงานจริงอย่างไร','How did these difficulties affect your actual work?'),`<div id="impact-fields">${sub(t('ระดับผลกระทบต่อการทำงาน (1–5)','Overall impact on work (1–5)'),choices('impact',['1','2','3','4','5'],false,true)+'<div class="ends"><span>'+t('น้อยมาก','Very little')+'</span><span>'+t('มากที่สุด','Very much')+'</span></div>')}${sub(t('โดยทั่วไป ปัญหาทำให้ใช้เวลาเพิ่มขึ้นประมาณกี่นาทีต่อเคสที่มีปัญหา?','Typically, how many extra minutes per affected case?'),choices('extra_time',l.extra_time))}${sub(t('มีผลกระทบใดเกิดขึ้นจริงในช่วง 30 วันที่ผ่านมา?','Which outcomes actually occurred in the past 30 days?'),'<p class="hint inline-hint">'+t('เลือกได้หลายข้อ','Select all that apply')+'</p>'+choices('impact_actions',l.impact_actions,true))}</div><div class="na" id="impact-na" hidden>${t('ข้ามข้อนี้ เนื่องจากไม่พบปัญหาที่สำคัญหรือไม่ได้ประเมินภาพ','Not applicable: no significant problems or no reviews.')}</div>`)+
 section(4,t('จากการทำงานจริงในช่วง 30 วันที่ผ่านมา ขั้นตอนใดใช้เวลามากที่สุดในการประเมิน X-ray','Based on your actual work in the past 30 days, which step took the most time?'),`<div id="stage-fields">${choices('stage',l.stage,false,false,[7])}${extra('stage_other')}</div><div class="na" id="stage-na" hidden>${noReview}</div>`)+
 section(5,t('ในช่วง 30 วันที่ผ่านมา ท่านพบปัญหาในการประเมิน X-ray บริเวณสะโพกหรือเชิงกรานหรือไม่','In the past 30 days, did you encounter difficulties reviewing hip or pelvic X-rays?'),`<div id="hip-fields">${choices('hip',l.hip)}<div id="details" hidden>${sub(t('พบปัญหาอะไร?','What difficulties did you encounter?'),textBox('detail',t('อธิบายปัญหาที่พบ','Describe the difficulties')))}${sub(t('พบปัญหาดังกล่าวกี่ครั้งในช่วง 30 วันที่ผ่านมา?','How many times did these difficulties occur in the past 30 days?'),choices('hip_frequency',l.hip_frequency))}${sub(t('ปัจจุบันท่านจัดการกับปัญหานี้อย่างไร?','How do you currently manage these difficulties?'),textBox('hip_management',t('อธิบายวิธีจัดการจริง หรือระบุว่ายังแก้ไม่ได้','Describe your actual approach, or state if unresolved')))}</div></div><div class="na" id="hip-na" hidden>${noReview}</div>`)+
 section(6,t('ครั้งล่าสุดที่ท่านพบความยากลำบากในการประเมิน X-ray เกิดอะไรขึ้น และท่านแก้ไขอย่างไร','Think of the most recent difficulty you encountered reviewing an X-ray. What happened, and how did you handle it?'),sub(t('ปัญหาที่เกิดขึ้นจริง','What happened?'),textBox('latest_problem',t('เล่าเหตุการณ์จริงโดยไม่ระบุข้อมูลผู้ป่วย','Describe an actual event without patient identifiers')))+sub(t('วิธีที่ท่านจัดการกับปัญหานั้น','How did you handle it?'),textBox('latest_resolution',t('ระบุวิธีที่ใช้จริง หรือระบุว่ายังไม่ได้แก้ไข','Describe what you actually did, or state if unresolved')))+'<p class="hint inline-hint">'+t('หากไม่มีประสบการณ์หรือจำไม่ได้ สามารถเว้นทั้งสองช่องได้','If you have no such experience or cannot recall, leave both fields blank.')+'</p>',true)+
 `<p class="notice">${icon('shield')}${t('การตอบเป็นไปโดยสมัครใจ ทีมจะใช้ข้อมูลเพื่อพัฒนาโครงการ Hackathon และนำเสนอผลในภาพรวม กรุณาอย่าระบุชื่อหรือข้อมูลที่ระบุตัวผู้ป่วยได้','Participation is voluntary. The hackathon team will use responses to develop the project and present combined results. Do not enter names or identifying patient information.')}</p>
 <p id="message" class="error" role="alert"></p><div class="actions"><button type="reset" class="link">${t('ล้างคำตอบ','Clear answers')}</button><button type="submit" class="primary">${t('ส่งแบบสอบถาม','Submit response')} ${icon('arrow')}</button></div>`;
 for(const [key,v] of saved){
  const el=form.querySelector('[name="'+key+'"]');
  if(!el)continue;
  if(el.matches('textarea,[type=text]'))el.value=v;
  else choose(key,v);
 }
 sync();
}
function clearChoice(key){$$('[name='+key+']').forEach(el=>el.checked=false);}
function sync(){
 const noReview=value('frequency')==='4';
 const setSkip=(key,skipCode)=>{
  if(noReview){clearChoice(key);if(form.querySelector('[name="'+key+'"][value="'+skipCode+'"]'))choose(key,skipCode);}
  else if(value(key)===String(skipCode)||ticks(key).includes(skipCode))clearChoice(key);
 };
 setSkip('case_volume',0); // zero is a distinct, automatic choice
 setSkip('issues',9);setSkip('stage',7);
 if(noReview){clearChoice('hip');choose('hip',2);}
 $('#q1 .subquestion').hidden=noReview;
 for(const key of ['issue','stage','hip']){
  $('#'+key+'-fields').hidden=noReview;$('#'+key+'-na').hidden=!noReview;
 }
 const selected=ticks('issues'),na=noReview||selected.includes(7);
 const hasOther=[value('role')==='5',selected.includes(8),value('stage')==='6'];
 ['role','issues','stage'].forEach((key,i)=>form.elements[key+'_other'].hidden=!hasOther[i]);
 $('#details').hidden=value('hip')!=='0';
 $('#impact-fields').hidden=na;$('#impact-na').hidden=!na;
 $$('#issue-fields input[type=checkbox]').forEach(el=>el.disabled=selected.length>=3&&!el.checked&&el.value!=='7');
 $('#issue-limit').textContent=t('เลือกแล้ว '+(noReview?0:selected.length)+' / 3','Selected '+(noReview?0:selected.length)+' / 3');
 const complete=[
  value('role')&&(!hasOther[0]||value('role_other')),
  value('frequency')&&value('case_volume'),
  selected.length&&(!hasOther[1]||value('issues_other')),
  na||(value('impact')&&value('extra_time')&&ticks('impact_actions').length),
  value('stage')&&(!hasOther[2]||value('stage_other')),
  value('hip')&&(value('hip')!=='0'||(value('detail')&&value('hip_frequency')&&value('hip_management'))),
  (!!value('latest_problem')===!!value('latest_resolution'))
 ];
 const count=complete.slice(0,6).filter(Boolean).length;
 $('#progress').innerHTML=`<div class="progressTitle"><strong>${t('ความคืบหน้า','Progress')}</strong><span><b>${count}</b> ${t('จาก 6 ข้อบังคับ','of 6 required questions')}</span></div><progress aria-label="${t('ความคืบหน้า','Progress')}" max="6" value="${count}"></progress>`;
 complete.forEach((ok,i)=>$('#q'+i+' .error').hidden=!tried||!!ok);
 return complete.findIndex(x=>!x);
}
form.oninput=e=>{
 const el=e.target;
 if(el.name==='frequency'&&el.value!=='4'){
  if(value('case_volume')==='0')clearChoice('case_volume');
  if(ticks('issues').includes(9))clearChoice('issues');
  if(value('stage')==='7')clearChoice('stage');
  if(value('hip')==='2')clearChoice('hip');
 }
 if(el.name==='issues'&&el.checked){
  $$('[name=issues]').forEach(c=>{if(c!==el&&(el.value==='7'||c.value==='7'||c.value==='9'))c.checked=false;});
 }
 if(el.name==='impact_actions'&&el.checked){
  $$('[name=impact_actions]').forEach(c=>{if(c!==el&&(Number(el.value)>=4||Number(c.value)>=4))c.checked=false;});
 }
 sync();
};
form.onreset=e=>{
 if(busy||!confirm(t('ล้างคำตอบทั้งหมดหรือไม่','Clear all answers?')))return e.preventDefault();
 tried=false;$('#message').textContent='';
 setTimeout(()=>{sync();scrollTo(0,0);},0);
};
form.onsubmit=async e=>{
 e.preventDefault();if(busy||sent)return;
 tried=true;const first=sync();if(first!==-1){$('#q'+first).focus();return;}
 const body={id:responseId,survey_version:2,issues:ticks('issues')};
 for(const k of ['role','frequency','case_volume','stage','hip'])body[k]=Number(value(k));
 const na=body.issues.includes(7)||body.issues.includes(9);
 body.impact=na?null:Number(value('impact'));
 body.extra_time=na?null:Number(value('extra_time'));
 body.impact_actions=na?null:ticks('impact_actions');
 body.hip_frequency=body.hip===0?Number(value('hip_frequency')):null;
 for(const k of ['role_other','issues_other','stage_other','detail','hip_management','latest_problem','latest_resolution'])body[k]=form.elements[k].closest('[hidden]')?null:value(k)||null;
 busy=true;form.inert=true;$('.lang select').disabled=true;$('#message').textContent='';
 const submit=$('[type=submit]'),normal=submit.innerHTML;
 submit.textContent=t('กำลังส่ง…','Sending…');
 try{
  await request('/rest/v1/rad_responses',{method:'POST',body,headers:{Prefer:'return=minimal'}});
  sent=true;form.hidden=$('#progress').hidden=true;$('#success').hidden=false;$('#success').focus();form.innerHTML='';
 }catch(err){
  $('#message').textContent=err.message==='setup'?setupMessage():err.message==='23505'?t('ได้รับคำตอบรหัสนี้แล้ว กรุณาอย่าส่งซ้ำ','This submission was already received. Please do not resubmit.'):t('ยังยืนยันการบันทึกไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง','Could not confirm submission. Check your connection and try again.');
 }finally{busy=false;form.inert=false;submit.innerHTML=normal;$('.lang select').disabled=false;}
};
navigation();render();
