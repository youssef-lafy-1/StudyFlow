(() => {
const $=id=>document.getElementById(id); let KEY='studyflow-v2:guest';
let subjects=[],plan=[],completed=new Set(),lessonStates={},settings={dailyHours:4,days:14,studyDays:6,exam:''},quizHistory=[],user=null,saving=false,saveTimer=null,lastSaved='',coachReply='',planMeta=null,activeQuiz=null,tasks=[],focusSeconds=0,focusSessions=0,timerConfig={focus:25,shortBreak:5,longBreak:15,every:4},timerMode='focus',timerRemaining=1500,timerRunning=false,timerEndsAt=0,timerHandle=null,taskFilter='all';
const today=()=>localDate(new Date());
const fmt=n=>Number(n||0).toLocaleString('ar-EG');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const profile=()=>({subjects,plan,completed:[...completed],lessonStates,settings,tasks,focusSeconds,focusSessions,timerConfig});
function localSave(){try{localStorage.setItem(KEY,JSON.stringify(profile()));}catch(e){}}
function localLoad(){try{let raw=localStorage.getItem(KEY);if(!raw&&KEY==='studyflow-v2:guest'){raw=localStorage.getItem('studyflow-v2');if(raw)localStorage.setItem(KEY,raw);}const p=JSON.parse(raw||'{}');subjects=p.subjects||[];plan=p.plan||[];completed=new Set(p.completed||[]);lessonStates=p.lessonStates||{};settings={...settings,...p.settings};quizHistory=p.quizHistory||[];tasks=Array.isArray(p.tasks)?p.tasks:[];focusSeconds=Number(p.focusSeconds)||0;focusSessions=Number(p.focusSessions)||0;timerConfig={...timerConfig,...p.timerConfig};timerRemaining=timerConfig.focus*60;}catch(e){}}
function setSync(t,ok=false){const el=$('syncStatus');if(el){el.textContent=t;el.style.color=ok?'#65e0bd':'#f3c879';}}
async function api(path,method='GET',body){const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,credentials:'same-origin'});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||'تعذر الاتصال بالخادم');return data;}
function scheduleSave(){localSave();if(!user){setSync('سجّل الدخول لحفظ بياناتك على أجهزتك');return;}clearTimeout(saveTimer);setSync('جارٍ حفظ التغييرات…');saveTimer=setTimeout(async()=>{try{saving=true;await api('/api/profile','PUT',{profile:profile()});lastSaved=JSON.stringify(profile());setSync('تمت المزامنة',true);}catch(e){setSync('تعذر الحفظ — '+e.message);}finally{saving=false;}},650);}
async function syncNow(){if(!user)return;setSync('جارٍ تحميل بيانات حسابك…');try{const r=await api('/api/profile');if(r.profile){const p=r.profile;subjects=p.subjects||[];plan=p.plan||[];completed=new Set(p.completed||[]);lessonStates=p.lessonStates||{};settings={...settings,...p.settings};quizHistory=p.quizHistory||[];tasks=Array.isArray(p.tasks)?p.tasks:[];focusSeconds=Number(p.focusSeconds)||0;focusSessions=Number(p.focusSessions)||0;timerConfig={...timerConfig,...p.timerConfig};timerRemaining=timerConfig.focus*60;localSave();}else{await api('/api/profile','PUT',{profile:profile()});}lastSaved=JSON.stringify(profile());setSync('بياناتك متزامنة',true);renderAll();}catch(e){setSync('تعذر تحميل البيانات: '+e.message);}}
function lessonKey(sid,i){return sid+'::'+i;}
function lessonStatus(sid,i){return lessonStates[lessonKey(sid,i)]||'pending';}
function setLessonStatus(sid,i,status){lessonStates[lessonKey(sid,i)]=status;calculateAdaptiveTimer();scheduleSave();renderLessons();renderMetrics();}
function renderSubjects(){const list=$('subjectList');list.innerHTML=subjects.length?subjects.map((s,i)=>{const hrs=s.count*s.minutes/60;return '<div class="subject-item"><div><b>'+esc(s.name)+'</b><small>'+fmt(s.count)+' درس · '+(s.difficulty===3?'صعبة':s.difficulty===2?'متوسطة':'سهلة')+' · '+fmt(s.minutes)+' دقيقة للدرس</small></div><div class="subject-meta"><strong>'+fmt(Math.round(hrs*10)/10)+' س</strong><button class="remove" data-remove="'+i+'" aria-label="حذف">×</button></div></div>';}).join(''):'<div class="empty">أضف موادك لبدء تحليل التراكم.</div>';$('totalLessons').textContent=fmt(subjects.reduce((a,s)=>a+s.count,0));$('subjectCount').textContent=fmt(subjects.length);$('totalHours').textContent=fmt(Math.round(subjects.reduce((a,s)=>a+s.count*s.minutes/60,0)*10)/10);$('dailyHoursView').textContent=fmt(settings.dailyHours);}
function renderLessons(){const root=$('lessonTracker');if(!root)return;if(!subjects.length){root.innerHTML='<div class="empty">أضف مادة أولًا لتسجيل حالة دروسها.</div>';return;}root.innerHTML=subjects.map(s=>'<div class="lesson-group"><h4>'+esc(s.name)+'</h4>'+Array.from({length:s.count},(_,i)=>{const st=lessonStatus(s.id,i);return '<div class="lesson-row"><span>درس '+fmt(i+1)+'</span><select data-lesson="'+esc(s.id)+'" data-index="'+i+'"><option value="pending" '+(st==='pending'?'selected':'')+'>لم يبدأ</option><option value="learning" '+(st==='learning'?'selected':'')+'>قيد الدراسة</option><option value="confused" '+(st==='confused'?'selected':'')+'>لم أفهمه</option><option value="done" '+(st==='done'?'selected':'')+'>مكتمل</option></select></div>';}).join('')+'</div>').join('');}
function metrics(){const all=subjects.reduce((a,s)=>a+s.count,0);let done=0,confused=0;subjects.forEach(s=>Array.from({length:s.count},(_,i)=>{const st=lessonStatus(s.id,i);if(st==='done')done++;if(st==='confused')confused++;}));const sessions=plan.flatMap((d,di)=>d.items.map((x,ii)=>({x,key:di+'-'+ii})));const completedSessions=sessions.filter(x=>completed.has(x.key)).length;const due=sessions.filter(({key})=>plan[Number(key.split('-')[0])]?.date<today());const past=due.filter(({key})=>!completed.has(key)).length;const doneDue=due.length-past;const adherence=due.length?Math.round(doneDue/due.length*100):0;return {all,done,confused,completedSessions,totalSessions:sessions.length,adherence,past};}
function renderMetrics(){const m=metrics(),root=$('performanceCards');if(root)root.innerHTML=[['إتقان الدروس',fmt(m.done)+' / '+fmt(m.all),m.all?Math.round(m.done/m.all*100)+'% من الدروس مكتملة':'أضف دروسك'],['دروس تحتاج مراجعة',fmt(m.confused),'علّمتها بأنها غير مفهومة'],['الالتزام بالخطة',m.adherence+'%',fmt(m.completedSessions)+' من '+fmt(m.totalSessions)+' جلسة مكتملة'],['جلسات فائتة',fmt(m.past),'سيعاد توزيعها تلقائيًا']].map(x=>'<div class="analysis-card"><span>'+x[0]+'</span><strong>'+x[1]+'</strong><small>'+x[2]+'</small></div>').join('');}
function localDate(d){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return y+'-'+m+'-'+day;}
function dateFromKey(key){return new Date(key+'T12:00:00');}
function addCalendarDays(date,n){const d=new Date(date);d.setDate(d.getDate()+n);return d;}
function dayActive(date,n){const weekday=date.getDay();return n===7||(n===6&&weekday!==5)||(n===5&&weekday!==5&&weekday!==6);}
function subjectBacklog(s){let done=0,confused=0,learning=0;for(let i=0;i<s.count;i++){const st=lessonStatus(s.id,i);if(st==='done')done++;else if(st==='confused')confused++;else if(st==='learning')learning++;}const remaining=Math.max(0,s.count-done)*s.minutes;const score=remaining*(1+(Number(s.difficulty||1)-1)*.3)+confused*s.minutes*1.8+learning*s.minutes*.45;return {done,confused,learning,remaining,score};}
function backlogTotals(){let lessons=0,done=0,confused=0,minutes=0;subjects.forEach(s=>{const x=subjectBacklog(s);lessons+=s.count;done+=x.done;confused+=x.confused;minutes+=x.remaining;});return {lessons,done,confused,minutes,hours:minutes/60};}
function makePlan(){
  if(!subjects.length){alert('أضف مادة واحدة على الأقل قبل إنشاء الخطة.');return;}
  const start=new Date();start.setHours(12,0,0,0);
  let horizon=Math.max(1,Number(settings.days)||14);
  let examNote='';
  if(settings.exam){const exam=dateFromKey(settings.exam);const until=Math.ceil((exam-start)/86400000);if(until>0)horizon=Math.min(horizon,until);else examNote=' موعد الامتحان المدخل اليوم أو مضى؛ راجع التاريخ إذا لزم.';}
  const remaining=subjects.map(s=>{const x=subjectBacklog(s);return {...s,remaining:x.remaining,score:x.score,confused:x.confused,learning:x.learning};});
  const total=remaining.reduce((a,s)=>a+s.remaining,0);
  const daily=Math.max(1,Number(settings.dailyHours)||1)*60;
  const dailyCap=Math.floor(daily*.85);
  plan=[];
  for(let offset=0;offset<horizon;offset++){
    const date=addCalendarDays(start,offset);
    if(!dayActive(date,Number(settings.studyDays)||6))continue;
    let capacity=dailyCap;const items=[];
    while(capacity>0){
      const candidates=remaining.filter(s=>s.remaining>0);
      if(!candidates.length)break;
      candidates.sort((a,b)=>b.score-a.score);
      const s=candidates[0];
      const minutes=Math.min(40,s.remaining,capacity);
      if(minutes<=0)break;
      items.push({subjectId:s.id,name:s.name,minutes});
      s.remaining-=minutes;
      capacity-=minutes;
      s.score=s.remaining*(1+(Number(s.difficulty||1)-1)*.3)+s.confused*s.minutes*1.8+s.learning*s.minutes*.45;
    }
    if(items.length)plan.push({date:localDate(date),items});
  }
  calculateAdaptiveTimer();
  const scheduled=plan.reduce((sum,d)=>sum+d.items.reduce((a,x)=>a+x.minutes,0),0);
  const unscheduled=Math.max(0,total-scheduled);
  const avgDailyCapacity=dailyCap*(Number(settings.studyDays)||6)/7;
  const estimatedCalendarDays=avgDailyCapacity?Math.ceil(total/avgDailyCapacity):0;
  planMeta={total,scheduled,unscheduled,dailyCap,horizon,estimatedCalendarDays,examNote};
  completed.clear();scheduleSave();renderPlan();renderMetrics();$('results').classList.remove('hidden');
}
function rescheduleMissed(){
  if(!plan.length)return;
  const t=today(),overdue=[],futureMap=new Map();
  plan.forEach((day,di)=>{
    if(day.date<t){day.items.forEach((item,ii)=>{if(!completed.has(di+'-'+ii))overdue.push({...item});});}
    else{const keep=day.items.filter((item,ii)=>!completed.has(di+'-'+ii)).map(x=>({...x}));if(keep.length)futureMap.set(day.date,{date:day.date,items:keep});}
  });
  if(!overdue.length)return;
  const carry=overdue.reduce((a,x)=>a+x.minutes,0);
  const cap=Math.floor((Number(settings.dailyHours)||1)*60*.85);
  let cursor=dateFromKey(t),guard=0;
  while(overdue.length&&guard<120){
    const key=localDate(cursor);
    if(dayActive(cursor,Number(settings.studyDays)||6)){
      const day=futureMap.get(key)||{date:key,items:[]};
      let slot=Math.max(0,cap-day.items.reduce((a,x)=>a+Number(x.minutes||0),0));
      while(slot>0&&overdue.length){
        const task=overdue[0],mins=Math.min(slot,task.minutes,40);
        if(mins<=0)break;
        const existing=day.items.find(x=>x.subjectId===task.subjectId);
        if(existing)existing.minutes+=mins;else day.items.push({...task,minutes:mins});
        task.minutes-=mins;slot-=mins;if(task.minutes<=0)overdue.shift();
      }
      if(day.items.length)futureMap.set(key,day);
    }
    cursor=addCalendarDays(cursor,1);guard++;
  }
  plan=[...futureMap.values()].sort((a,b)=>a.date.localeCompare(b.date));
  completed=new Set();scheduleSave();renderPlan();renderMetrics();
  const remaining=overdue.reduce((a,x)=>a+x.minutes,0);
  const note=$('rescheduleNote');
  if(note){note.textContent='أعدنا توزيع '+fmt(carry-remaining)+' دقيقة من الجلسات الفائتة مع الحفاظ على حد يومي واقعي.'+(remaining?' ويتبقى '+fmt(remaining)+' دقيقة تحتاج أيامًا إضافية.':'');note.hidden=false;}
}
function renderPlan(){
  const root=$('planDaysList');if(!root)return;
  const totals=backlogTotals();
  const scheduled=plan.reduce((sum,d)=>sum+d.items.reduce((a,x)=>a+Number(x.minutes||0),0),0);
  const unscheduled=Math.max(0,totals.minutes-scheduled);
  const cap=Math.floor((Number(settings.dailyHours)||1)*60*.85);
  const cards=$('analysisCards');
  const averageCapacity=cap*(Number(settings.studyDays)||6)/7;
  const estimatedDays=averageCapacity?Math.ceil(totals.minutes/averageCapacity):0;
  const risk=subjects.map(s=>({subject:s,stats:subjectBacklog(s)})).filter(x=>x.stats.remaining>0).sort((a,b)=>b.stats.score-a.stats.score)[0];
  if(cards)cards.innerHTML=[
    ['إجمالي وقت التراكم',fmt(Math.round(totals.hours*10)/10)+' ساعة',fmt(totals.lessons-totals.done)+' درس متبقٍ'],
    ['الوقت المجدول',fmt(Math.round(scheduled/60*10)/10)+' ساعة',fmt(plan.length)+' أيام مذاكرة في الخطة'],
    ['خارج نطاق الخطة',fmt(Math.round(unscheduled/60*10)/10)+' ساعة',unscheduled?'نحتاج أيامًا إضافية أو وقتًا متاحًا أكبر':'تم توزيع التراكم الحالي'],
    ['تقدير إنهاء التراكم',estimatedDays+' يومًا تقويميًا','بمتوسط الوقت المتاح وأيام الدراسة'],
    ['أعلى مادة أولوية',risk?esc(risk.subject.name):'لا يوجد',risk?fmt(risk.stats.confused)+' درس غير مفهوم مع مراعاة الصعوبة':'كل الدروس مسجلة كمكتملة']
  ].map(x=>'<div class="analysis-card"><span>'+x[0]+'</span><strong>'+x[1]+'</strong><small>'+x[2]+'</small></div>').join('');
  const summary=$('planSummary');
  if(summary&&plan.length){summary.textContent='تم توزيع '+fmt(Math.round(scheduled/60*10)/10)+' ساعة على '+fmt(plan.length)+' أيام مذاكرة. '+(unscheduled?'يتبقى '+fmt(Math.round(unscheduled/60*10)/10)+' ساعة خارج المدة المختارة؛ لن نضغطها داخل يومك.':'تم إدراج التراكم المقدر داخل المدة المختارة.')+(settings.exam?' راعينا تاريخ الامتحان المحدد.':'')+(planMeta?.examNote||'');}
  if(!plan.length){root.innerHTML='<div class="empty">أدخل المواد ثم أنشئ خطتك.</div>';return;}
  root.innerHTML=plan.map((d,di)=>'<div class="day-card"><div class="day-title"><span>'+dateFromKey(d.date).toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'})+'</span><small>'+fmt(Math.round(d.items.reduce((a,x)=>a+x.minutes,0)/60*10)/10)+' ساعة</small></div>'+d.items.map((x,ii)=>{const key=di+'-'+ii,done=completed.has(key);return '<div class="task '+(done?'done':'')+'"><input type="checkbox" data-task="'+key+'" '+(done?'checked':'')+'><label>'+esc(x.name)+'</label><small>'+fmt(x.minutes)+' دقيقة</small></div>';}).join('')+'</div>').join('');
}
function renderQuizHistory(){const root=$('quizHistory');if(!root)return;root.innerHTML=quizHistory.length?quizHistory.slice(-5).reverse().map(q=>'<div class="history-item"><b>'+esc(q.title||'اختبار قصير')+'</b><small>'+esc(q.date)+' · '+fmt(q.questions||5)+' أسئلة'+(Number.isFinite(q.score)?' · النتيجة '+fmt(q.score)+'/'+fmt(q.questions||5):'')+'</small></div>').join(''):'<div class="empty">لم تنشئ اختبارات بعد.</div>';}
function calculateAdaptiveTimer(){
  const active=subjects.filter(s=>subjectBacklog(s).remaining>0);
  let avgDifficulty=2,avgLesson=45,remainingLessons=0,estimatedHours=0;
  if(active.length){
    let weightedDifficulty=0,weightedLesson=0,totalLessons=0;
    active.forEach(s=>{
      const backlog=subjectBacklog(s);
      const lessons=Math.max(0,Number(s.count||0)-backlog.done);
      const difficulty=Math.max(1,Math.min(3,Number(s.difficulty)||2));
      const lessonMinutes=Math.max(10,Math.min(300,Number(s.minutes)||45));
      totalLessons+=lessons;
      weightedDifficulty+=difficulty*lessons;
      weightedLesson+=lessonMinutes*lessons;
      estimatedHours+=lessons*lessonMinutes/60*(1+(difficulty-1)*0.15);
    });
    remainingLessons=totalLessons;
    if(totalLessons){avgDifficulty=weightedDifficulty/totalLessons;avgLesson=weightedLesson/totalLessons;}
    const adherence=metrics().adherence;
    const performanceAdjustment=plan.length?(adherence<55?-3:adherence>85?2:0):0;
    const difficultyPart=(avgDifficulty-1)*5;
    const lessonPart=Math.max(-2,Math.min(5,(avgLesson-30)/12));
    const focus=Math.max(20,Math.min(40,Math.round((20+difficultyPart+lessonPart+performanceAdjustment)/5)*5));
    timerConfig={focus,shortBreak:Math.max(5,Math.min(9,Math.round(focus*0.22))),longBreak:Math.max(12,Math.min(20,Math.round(focus*0.55))),every:focus>=35?3:4};
  }else{
    timerConfig={focus:25,shortBreak:5,longBreak:15,every:4};
  }
  if(!timerRunning&&timerMode==='focus')timerRemaining=timerConfig.focus*60;
  const advice=$('timerAdvice');
  if(advice){
    const dailyMinutes=Math.max(60,(Number(settings.dailyHours)||4)*60);
    const cycleMinutes=timerConfig.focus+timerConfig.shortBreak;
    const sessions=Math.max(1,Math.floor(dailyMinutes/cycleMinutes));
    const difficultyLabel=avgDifficulty>=2.5?'صعبة':avgDifficulty>=1.7?'متوسطة':'سهلة';
    advice.textContent=active.length
      ? 'تم ضبط المؤقت تلقائيًا حسب '+fmt(remainingLessons)+' درس متبقٍ، وصعوبة '+difficultyLabel+'، ومتوسط '+fmt(Math.round(avgLesson))+' دقيقة للدرس. لديك نحو '+fmt(sessions)+' جلسات تركيز في يومك، وإجمالي التراكم المقدر '+fmt(Math.round(estimatedHours*10)/10)+' ساعة. تتغير التوصية عند تحديث بيانات المواد أو إنجاز الدروس.'
      : 'أضف المادة، وحدد صعوبتها ومتوسط وقت الدرس. سيختار StudyFlow مدة التركيز والاستراحة تلقائيًا.';
  }
  const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
  set('recommendedFocus',timerConfig.focus+' دقيقة');
  set('recommendedShortBreak',timerConfig.shortBreak+' دقائق');
  set('recommendedLongBreak',timerConfig.longBreak+' دقيقة');
  set('recommendedEvery',timerConfig.every+' جلسات');
}
function timerLabel(mode){return mode==='focus'?'جلسة تركيز':mode==='longBreak'?'استراحة طويلة':'استراحة قصيرة';}
function paintTimer(){const m=$('timerMode'),d=$('timerDisplay'),c=$('timerCycle'),b=$('timerStart');if(!d)return;const mm=Math.floor(timerRemaining/60),ss=timerRemaining%60;d.textContent=String(mm).padStart(2,'0')+':'+String(ss).padStart(2,'0');m.textContent=timerLabel(timerMode);c.textContent='جلسات التركيز المكتملة: '+fmt(focusSessions)+' · الاستراحة الطويلة كل '+fmt(timerConfig.every)+' جلسات';b.textContent=timerRunning?'إيقاف مؤقت':timerMode==='focus'?'ابدأ التركيز':'ابدأ الاستراحة';b.classList.toggle('running',timerRunning);}
function stopTimer(){timerRunning=false;if(timerHandle)clearInterval(timerHandle);timerHandle=null;paintTimer();localSave();}
function finishTimer(){timerRunning=false;if(timerHandle)clearInterval(timerHandle);timerHandle=null;if(timerMode==='focus'){focusSessions++;timerMode=focusSessions%Number(timerConfig.every)===0?'longBreak':'shortBreak';timerRemaining=(timerMode==='longBreak'?timerConfig.longBreak:timerConfig.shortBreak)*60;}else{timerMode='focus';timerRemaining=timerConfig.focus*60;}scheduleSave();paintTimer();renderProductivity();if('Notification'in window&&Notification.permission==='granted')new Notification('StudyFlow',{body:'انتهت الجلسة. خذ لحظة وابدأ المرحلة التالية.'});}
function timerTick(){if(!timerRunning)return;timerRemaining=Math.max(0,Math.ceil((timerEndsAt-Date.now())/1000));if(timerMode==='focus'){focusSeconds++;if(focusSeconds%30===0)scheduleSave();}paintTimer();if(timerRemaining<=0)finishTimer();}
function toggleTimer(){if(timerRunning){timerRemaining=Math.max(0,Math.ceil((timerEndsAt-Date.now())/1000));stopTimer();return;}timerEndsAt=Date.now()+timerRemaining*1000;timerRunning=true;timerHandle=setInterval(timerTick,1000);paintTimer();}
function resetTimer(){stopTimer();timerRemaining=(timerMode==='focus'?timerConfig.focus:timerMode==='longBreak'?timerConfig.longBreak:timerConfig.shortBreak)*60;paintTimer();}
function skipTimer(){stopTimer();if(timerMode==='focus'){timerMode='shortBreak';timerRemaining=timerConfig.shortBreak*60;}else{timerMode='focus';timerRemaining=timerConfig.focus*60;}paintTimer();}
function saveTimerSettings(){calculateAdaptiveTimer();scheduleSave();paintTimer();}
function renderTaskSubjectOptions(){const select=$('taskSubject');if(!select)return;const current=select.value;select.innerHTML='<option value="">بدون مادة</option>'+subjects.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');select.value=subjects.some(s=>s.id===current)?current:'';}
function renderTasks(){const root=$('taskList');if(!root)return;renderTaskSubjectOptions();const filtered=tasks.filter(t=>taskFilter==='all'||(taskFilter==='done'?t.done:!t.done));root.innerHTML=filtered.length?filtered.slice().sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'9999').localeCompare(b.due||'9999')).map(t=>{const subject=subjects.find(s=>s.id===t.subjectId);return '<div class="daily-task '+(t.done?'done':'')+'"><label><input type="checkbox" data-task-done="'+esc(t.id)+'" '+(t.done?'checked':'')+'><span><b>'+esc(t.title)+'</b><small>'+esc(subject?.name||'بدون مادة')+(t.due?' · '+esc(t.due):'')+'</small></span></label><button class="remove" type="button" data-task-delete="'+esc(t.id)+'" aria-label="حذف المهمة">×</button></div>';}).join(''):'<div class="empty">لا توجد مهام في هذا العرض.</div>';document.querySelectorAll('[data-task-filter]').forEach(b=>b.classList.toggle('active',b.dataset.taskFilter===taskFilter));}
function addDailyTask(e){e.preventDefault();const title=$('taskTitle').value.trim();if(!title)return;tasks.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),title,subjectId:$('taskSubject').value,due:$('taskDue').value,done:false,createdAt:Date.now()});$('taskTitle').value='';renderTasks();scheduleSave();renderProductivity();}
function renderProductivity(){const root=$('productivityCards');if(!root)return;const done=tasks.filter(t=>t.done).length,total=tasks.length,minutes=Math.round(focusSeconds/60);root.innerHTML=[['وقت التركيز',fmt(Math.floor(minutes/60))+' س '+fmt(minutes%60)+' د','إجمالي وقت جلسات التركيز'],['جلسات مكتملة',fmt(focusSessions),'جلسة تركيز انتهت بالكامل'],['المهام المنجزة',fmt(done)+' / '+fmt(total),total?Math.round(done/total*100)+'% من مهامك':'أضف مهامك اليومية'],['الدروس المكتملة',fmt(metrics().done)+' / '+fmt(metrics().all),'حسب حالة الدروس التي سجلتها']].map(x=>'<div class="analysis-card"><span>'+x[0]+'</span><strong>'+x[1]+'</strong><small>'+x[2]+'</small></div>').join('');}
function renderAll(){calculateAdaptiveTimer();renderSubjects();renderLessons();renderPlan();renderMetrics();renderQuizHistory();renderTasks();renderProductivity();paintTimer();}
function renderInteractiveQuiz(quiz){
  const out=$('quizOutput');activeQuiz=quiz;out.hidden=false;
  out.innerHTML='<div class="quiz-head"><strong>'+esc(quiz.title)+'</strong><span>5 أسئلة</span></div>'+
    quiz.questions.map((q,i)=>'<fieldset class="quiz-question"><legend>'+fmt(i+1)+'. '+esc(q.question)+'</legend>'+
      q.options.map((option,j)=>'<label class="quiz-option"><input type="radio" name="studyflow-q-'+i+'" value="'+j+'"><span>'+esc(option)+'</span></label>').join('')+
    '</fieldset>').join('')+
    '<button type="button" class="btn primary" data-grade-quiz>تصحيح الاختبار</button><div class="quiz-result" data-quiz-result hidden></div>';
}
function gradeActiveQuiz(){
  if(!activeQuiz)return;
  const out=$('quizOutput'),answers=activeQuiz.questions.map((q,i)=>{const selected=out.querySelector('input[name="studyflow-q-'+i+'"]:checked');return selected?Number(selected.value):-1;});
  const result=out.querySelector('[data-quiz-result]');
  if(answers.some(a=>a<0)){result.hidden=false;result.textContent='أجب عن الأسئلة الخمسة أولًا.';return;}
  let score=0;
  const details=activeQuiz.questions.map((q,i)=>{const correct=answers[i]===q.answer;if(correct)score++;return '<div class="quiz-feedback"><b>السؤال '+fmt(i+1)+': '+(correct?'إجابة صحيحة':'إجابة غير صحيحة')+'</b><p>الإجابة الصحيحة: '+esc(q.options[q.answer])+'</p><small>'+esc(q.explanation)+'</small></div>';}).join('');
  result.hidden=false;result.innerHTML='<h3>نتيجتك: '+fmt(score)+' / '+fmt(activeQuiz.questions.length)+'</h3>'+details;
  quizHistory.push({title:activeQuiz.title,date:new Date().toLocaleDateString('ar-EG'),questions:activeQuiz.questions.length,score});
  scheduleSave();renderQuizHistory();
}
async function callCoach(mode,question=''){
  if(!user){alert('سجّل الدخول لاستخدام المساعد الذكي.');return;}
  const btn=$(mode==='quiz'?'makeQuiz':'askCoach');
  btn.disabled=true;btn.textContent='جارٍ التفكير…';
  const out=$(mode==='quiz'?'quizOutput':'coachOutput');out.hidden=false;out.textContent='يجهّز لك StudyFlow الرد…';
  if(mode==='quiz')activeQuiz=null;
  try{
    const r=await api('/api/coach','POST',{mode,question});
    if(mode==='quiz')renderInteractiveQuiz(r.quiz);
    else out.textContent=r.text;
  }catch(e){out.textContent=e.message;}
  finally{btn.disabled=false;btn.textContent=mode==='quiz'?'إنشاء اختبار قصير':'اسأل مساعد StudyFlow';}
}
function addSubject(e){e.preventDefault();const name=$('subjectName').value.trim(),count=Number($('lessonCount').value),difficulty=Number($('difficulty').value),minutes=Number($('lessonMinutes').value);if(!name||count<1||count>100||minutes<10||minutes>300)return;if(subjects.some(s=>s.name.toLowerCase()===name.toLowerCase())){alert('المادة موجودة بالفعل.');return;}subjects.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),name,count,difficulty,minutes});$('subjectName').value='';renderAll();scheduleSave();}
$('subjectForm').addEventListener('submit',addSubject);
$('subjectList').addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(!b)return;subjects.splice(Number(b.dataset.remove),1);plan=[];completed.clear();renderAll();scheduleSave();});
$('lessonTracker').addEventListener('change',e=>{const el=e.target.closest('[data-lesson]');if(el)setLessonStatus(el.dataset.lesson,Number(el.dataset.index),el.value);});
$('planDaysList').addEventListener('change',e=>{const el=e.target.closest('[data-task]');if(!el)return;if(el.checked)completed.add(el.dataset.task);else completed.delete(el.dataset.task);renderPlan();renderMetrics();scheduleSave();});
$('dailyHours').addEventListener('input',()=>{$('hoursValue').textContent=$('dailyHours').value+' ساعات';settings.dailyHours=Number($('dailyHours').value);renderSubjects();});
$('dailyHours').addEventListener('change',scheduleSave);
$('planDays').addEventListener('change',()=>{settings.days=Number($('planDays').value);scheduleSave();});
$('studyDays').addEventListener('change',()=>{settings.studyDays=Number($('studyDays').value);scheduleSave();});
$('examDate').addEventListener('change',()=>{settings.exam=$('examDate').value;scheduleSave();});
$('generate').addEventListener('click',makePlan);
$('printPlan').addEventListener('click',()=>window.print());
$('taskForm').addEventListener('submit',addDailyTask);
$('taskList').addEventListener('change',e=>{const el=e.target.closest('[data-task-done]');if(!el)return;const task=tasks.find(t=>t.id===el.dataset.taskDone);if(task)task.done=el.checked;renderTasks();scheduleSave();renderProductivity();});
$('taskList').addEventListener('click',e=>{const b=e.target.closest('[data-task-delete]');if(!b)return;tasks=tasks.filter(t=>t.id!==b.dataset.taskDelete);renderTasks();scheduleSave();renderProductivity();});
document.querySelectorAll('[data-task-filter]').forEach(b=>b.addEventListener('click',()=>{taskFilter=b.dataset.taskFilter;renderTasks();}));
$('timerStart').addEventListener('click',toggleTimer);$('timerReset').addEventListener('click',resetTimer);$('timerSkip').addEventListener('click',skipTimer);
$('signOut').addEventListener('click',async()=>{await window.hatchable.auth.signOut();location.reload();});
localLoad();
calculateAdaptiveTimer();
$('dailyHours').value=settings.dailyHours;$('hoursValue').textContent=settings.dailyHours+' ساعات';$('planDays').value=settings.days;$('studyDays').value=settings.studyDays;$('examDate').value=settings.exam||'';$('focusLength').value=timerConfig.focus;$('shortBreakLength').value=timerConfig.shortBreak;$('longBreakLength').value=timerConfig.longBreak;$('longBreakEvery').value=timerConfig.every;$('focusLength').value=timerConfig.focus;$('shortBreakLength').value=timerConfig.shortBreak;$('longBreakLength').value=timerConfig.longBreak;$('longBreakEvery').value=timerConfig.every;
renderAll();
(async()=>{try{const session=await window.hatchable.auth.getSession();user=session&&session.user;if(user){KEY='studyflow-v2:user:'+user.id;localLoad();$('dailyHours').value=settings.dailyHours;$('hoursValue').textContent=settings.dailyHours+' ساعات';$('planDays').value=settings.days;$('studyDays').value=settings.studyDays;$('examDate').value=settings.exam||'';renderAll();$('accountEmail').textContent=user.email||'حسابك';$('accountArea').hidden=false;$('authPrompt').hidden=true;await syncNow();rescheduleMissed();}else{$('accountArea').hidden=true;$('authPrompt').hidden=false;setSync('بيانات محلية — سجّل الدخول للمزامنة');}}catch(e){setSync('تعذر التحقق من الحساب');}})();
})();
