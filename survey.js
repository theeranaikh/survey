'use strict';
const form = $('#survey');
const fields = ['role','frequency','issues','impact','stage','hip','suggestion'];
let sent=false, busy=false, tried=false;
const responseId=crypto.randomUUID();
const value = key=>form.elements[key]?.value?.trim()||'';
const ticks = () => $$('[name=issues]:checked').map(el=>Number(el.value));
const extra = name => `<input type="text" hidden name="${name}" maxlength="160" placeholder="${t('โปรดระบุ','Please specify')}" aria-label="${t('ระบุคำตอบอื่น','Specify other')}">`;
function render(){
 const saved = [...new FormData(form)];
 const labels=dataLabels();
 document.title=t('แบบสำรวจการอ่านภาพ X-ray','X-ray workflow survey')+' · RadSurvey';
 $('#cover').innerHTML=`<h1>${t('แบบสำรวจปัญหาในการ<br>อ่านภาพ X-ray','X-ray interpretation<br>workflow survey')}</h1>
 <p>${t('สำหรับบุคลากรทางการแพทย์และนักศึกษาแพทย์','For healthcare professionals and medical students')}</p>
 <div class="meta"><span>${icon('time')}${t('2–3 นาที','2–3 min')}</span><span>${icon('form')}${t('7 คำถาม','7 questions')}</span><span>${icon('shield')}${t('ไม่ระบุชื่อ','Anonymous')}</span></div>`;
 $('#success').innerHTML=`<div class="seal">${icon('check')}</div><h2>${t('ขอบคุณสำหรับคำตอบ','Thank you for your feedback')}</h2><p>${t('บันทึกคำตอบเรียบร้อยแล้ว ปิดหน้านี้ได้เลย','Your response has been saved. You can close this page.')}</p>`;
 if(sent)return;
 const questions=t([
  'ปัจจุบันท่านปฏิบัติงานในตำแหน่งใด',
  'ท่านอ่านหรือประเมินภาพ X-ray บ่อยเพียงใด',
  'ท่านพบปัญหาใดบ้างในการประเมินภาพ X-ray',
  'ปัญหาที่พบส่งผลกระทบต่อการทำงานมากเพียงใด',
  'ขั้นตอนใดที่ท่านต้องการปรับปรุงมากที่สุด',
  'ท่านพบปัญหาในการประเมินภาพ X-ray บริเวณสะโพกหรือเชิงกรานหรือไม่',
  'หากปรับปรุงการทำงานได้หนึ่งอย่าง ท่านอยากปรับปรุงอะไร เพราะเหตุใด'
 ],[
  'What is your current role?','How often do you review X-rays?',
  'Which difficulties have you encountered when reviewing X-rays?',
  'How much do these difficulties affect your work?','Which step would you most like to improve?',
  'Have you experienced any difficulties reviewing hip or pelvic X-rays?',
  'If you could change one aspect of your workflow, what would it be and why?'
 ]);
 const textBox=(key,placeholder)=>`<textarea name="${key}" aria-label="${placeholder}" placeholder="${placeholder}" maxlength="800" rows="3"></textarea>`;
 labels.impact=['1','2','3','4','5'];
 form.innerHTML=fields.map((key,i)=>{
  const multi=key==='issues', scale=key==='impact';
  return `<section class="card question" id="q${i}" role="group" aria-labelledby="title${i}" tabindex="-1">
   <h2 id="title${i}"><span class="num">${i+1}</span><span>${questions[i]}${i===6?' <small>'+t('(ไม่บังคับ)','(optional)')+'</small>':' <b class="star">*</b>'}</span></h2>
   ${multi?'<p class="hint">'+t('เลือกได้หลายข้อ','Select all that apply')+'</p>':''}
   ${i===6?textBox(key,t('ข้อเสนอแนะของท่าน','Your suggestion')):`<div class="choices ${scale?'scale':''}">${labels[key].map((label,j)=>`<label><input type="${multi?'checkbox':'radio'}" name="${key}" value="${scale?j+1:j}"><span>${label}</span></label>`).join('')}</div>`}
   ${scale?`<div class="ends"><span>${t('น้อยมาก','Very little')}</span><span>${t('มากที่สุด','Very much')}</span></div><div class="na" hidden>${t('ไม่เกี่ยวข้อง เนื่องจากไม่พบปัญหาที่สำคัญ','Not applicable as no significant problems were reported.')}</div>`:''}
   ${['role','issues','stage'].includes(key)?extra(key+'_other'):''}
   ${i===5?'<div id="details" hidden>'+textBox('detail',t('กรุณาเล่าปัญหาโดยไม่ระบุข้อมูลผู้ป่วย','Describe the difficulty without patient details'))+'</div>':''}
   <div class="error" hidden>${t('กรุณาตอบข้อนี้ให้ครบ','Please complete this question.')}</div>
  </section>`;
 }).join('')+`<p class="notice">${icon('shield')}${t('การตอบเป็นไปโดยสมัครใจ ทีมจะใช้ข้อมูลเพื่อพัฒนาโครงการ Hackathon และนำเสนอผลในภาพรวม กรุณาอย่าระบุชื่อหรือข้อมูลที่ระบุตัวผู้ป่วยได้','Participation is voluntary. The hackathon team will use responses to develop the project and present combined results. Do not enter names or identifying patient information.')}</p>
  <p id="message" class="error" role="alert"></p>
  <div class="actions"><button type="reset" class="link">${t('ล้างคำตอบ','Clear answers')}</button><button type="submit" class="primary">${t('ส่งแบบสอบถาม','Submit response')} ${icon('arrow')}</button></div>`;
 for(const [key,v] of saved){
   const el=form.querySelector('[name="'+key+'"]');
   if(el.matches('textarea,[type=text]'))el.value=v;
   else form.querySelector('[name="'+key+'"][value="'+v+'"]').checked=true;
 }
 sync();
}
function sync(){
 const chosen=ticks(), na=chosen.includes(7);
 const hasOther=[value('role')==='5',chosen.includes(8),value('stage')==='6'];
 ['role','issues','stage'].forEach((key,i)=>form.elements[key+'_other'].hidden=!hasOther[i]);
 $('#details').hidden=value('hip')!=='0';
 $$('#q3 .scale,#q3 .ends').forEach(el=>el.hidden=na);
 $('#q3 .na').hidden=!na;
 const complete=[value('role')&&(!hasOther[0]||value('role_other')),value('frequency'),chosen.length&&(!hasOther[1]||value('issues_other')),na||value('impact'),value('stage')&&(!hasOther[2]||value('stage_other')),value('hip')&&(value('hip')!=='0'||value('detail')),value('suggestion')];
 const count=complete.filter(Boolean).length;
 $('#progress').innerHTML=`<div class="progressTitle"><strong>${t('ความคืบหน้า','Progress')}</strong><span><b>${count}</b> ${t('จาก 7 ข้อ','of 7 questions')}</span></div><progress aria-label="${t('ความคืบหน้า','Progress')}" max="7" value="${count}"></progress>`;
 complete.forEach((ok,i)=>$('#q'+i+' .error').hidden=!tried||!!ok||i===6);
 return complete.slice(0,6).findIndex(x=>!x);
}
form.oninput=e=>{
 if(e.target.name==='issues'&&e.target.checked){
  $$('[name=issues]').forEach(c=>{if(c!==e.target&&(c.value==='7'||e.target.value==='7'))c.checked=false;});
 }
 sync();
};
form.onreset=e=>{
 if(busy||!confirm(t('ล้างคำตอบทั้งหมดหรือไม่','Clear all answers?')))return e.preventDefault();
 tried=false; $('#message').textContent='';
 setTimeout(()=>{sync();scrollTo(0,0);},0);
};
form.onsubmit=async e=>{
 e.preventDefault();
 if(busy||sent)return;
 tried=true;
 const first=sync();
 if(first!==-1){$('#q'+first).focus();return;}
 const body={id:responseId,issues:ticks()};
 for(const k of ['role','frequency','stage','hip'])body[k]=Number(value(k));
 body.impact=body.issues.includes(7)?null:Number(value('impact'));
 for(const k of ['role_other','issues_other','stage_other','detail','suggestion']){
  body[k]=form.elements[k].closest('[hidden]')?null:value(k)||null;
 }
 busy=true;
 form.inert=true;
 $('.lang select').disabled=true;
 $('#message').textContent='';
 const submit=$('[type=submit]'),normal=submit.innerHTML;
 submit.textContent=t('กำลังส่ง…','Sending…');
 try{
  await request('/rest/v1/rad_responses',{method:'POST',body,headers:{Prefer:'return=minimal'}});
  sent=true;
  form.hidden=$('#progress').hidden=true;
  $('#success').hidden=false;
  $('#success').focus();
  form.innerHTML='';
 }catch(err){
  $('#message').textContent=err.message==='setup'?setupMessage():err.message==='23505'?t('ได้รับคำตอบรหัสนี้แล้ว กรุณาอย่าส่งซ้ำ','This submission was already received. Please do not resubmit.'):t('ยังยืนยันการบันทึกไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง','Could not confirm submission. Check your connection and try again.');
 }finally{
  busy=false;form.inert=false;submit.innerHTML=normal;$('.lang select').disabled=false;
 }
};
navigation();render();
