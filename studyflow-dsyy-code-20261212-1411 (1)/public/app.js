(() => {
const $ = id => document.getElementById(id);
const STORAGE_KEY = "studyflow-v1";
let subjects = [];
let plan = [];
let completed = new Set();
let lastSettings = null;

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({subjects, plan, completed:[...completed], lastSettings})); } catch(e) {}
}
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    subjects = Array.isArray(data.subjects) ? data.subjects : [];
    plan = Array.isArray(data.plan) ? data.plan : [];
    completed = new Set(data.completed || []);
    lastSettings = data.lastSettings || null;
  } catch(e) {}
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function fmt(n) { return Number(n).toLocaleString("ar-EG"); }
function renderSubjects() {
  $("subjectList").innerHTML = subjects.length ? subjects.map((s,i)=>`
    <div class="subject-item"><div><b>${esc(s.name)}</b><small>${fmt(s.count)} درس · ${s.difficulty===3?"صعبة":s.difficulty===2?"متوسطة":"سهلة"} · ${fmt(s.minutes)} دقيقة للدرس</small></div>
    <div class="subject-meta"><strong>${fmt(Math.round(s.count*s.minutes/60*10)/10)} س</strong><button class="remove" data-remove="${i}" aria-label="حذف المادة">×</button></div></div>`).join("") : '<div class="empty">لم تضف مواد بعد. ابدأ بإضافة أول مادة.</div>';
  $("totalLessons").textContent = fmt(subjects.reduce((a,s)=>a+s.count,0));
  $("subjectCount").textContent = fmt(subjects.length);
  const hours = subjects.reduce((a,s)=>a+s.count*s.minutes/60,0);
  $("totalHours").textContent = fmt(Math.round(hours*10)/10);
  $("dailyHoursView").textContent = fmt(Number($("dailyHours").value));
}
function addSubject(e) {
  e.preventDefault();
  const name = $("subjectName").value.trim();
  const count = Number($("lessonCount").value);
  const difficulty = Number($("difficulty").value);
  const minutes = Number($("lessonMinutes").value);
  if (!name || !Number.isFinite(count) || count<1 || count>100 || !Number.isFinite(minutes) || minutes<10 || minutes>300) return;
  if (subjects.some(s=>s.name.toLowerCase()===name.toLowerCase())) { alert("المادة دي موجودة بالفعل. يمكنك حذفها وتعديل بياناتها."); return; }
  subjects.push({id:crypto.randomUUID ? crypto.randomUUID() : String(Date.now()+Math.random()),name,count,difficulty,minutes});
  $("subjectName").value="";
  renderSubjects(); save();
}
function activeDay(i, count) {
  const d = i % 7;
  return count===7 || (count===6 && d!==6) || (count===5 && d!==5 && d!==6);
}
function buildPlan() {
  if (!subjects.length) { alert("أضف مادة واحدة على الأقل قبل إنشاء الخطة."); return; }
  const dailyHours = Number($("dailyHours").value);
  const days = Number($("planDays").value);
  const studyDays = Number($("studyDays").value);
  const exam = $("examDate").value;
  const dailyMinutes = dailyHours*60;
  const examDays = exam ? Math.max(1,Math.ceil((new Date(exam+"T23:59:00")-new Date())/86400000)) : null;
  let remaining = subjects.map(s=>({...s,remaining:s.count*s.minutes,original:s.count*s.minutes}));
  const totalMinutes = remaining.reduce((a,s)=>a+s.remaining,0);
  const activeDays = Array.from({length:days},(_,i)=>i).filter(i=>activeDay(i,studyDays));
  const available = activeDays.length*dailyMinutes;
  const urgency = examDays ? Math.max(1,Math.min(2.5,1+Math.max(0,days-examDays)/Math.max(days,1))) : 1;
  const priority = s => Math.max(0.1,s.remaining) * (1+(s.difficulty-1)*0.35) * urgency;
  plan = [];
  let dayCursor = new Date(); dayCursor.setHours(12,0,0,0);
  for (const dayIndex of activeDays) {
    const active = remaining.filter(s=>s.remaining>0.5);
    if (!active.length) break;
    let pool = dailyMinutes;
    const rows = [];
    // Give each active subject a small fair share, then allocate remaining time by weighted priority.
    const base = Math.min(25, Math.floor(pool/active.length));
    active.forEach(s=>{
      if (pool<=0 || s.remaining<=0) return;
      const mins = Math.min(base,s.remaining,pool);
      if (mins>=10) { rows.push({subjectId:s.id,name:s.name,minutes:Math.round(mins),done:false}); s.remaining-=mins; pool-=mins; }
    });
    while (pool>=10) {
      const eligible = remaining.filter(s=>s.remaining>=10);
      if (!eligible.length) break;
      const totalWeight = eligible.reduce((a,s)=>a+priority(s),0);
      let chosen = eligible.reduce((best,s)=>priority(s)>priority(best)?s:best,eligible[0]);
      // Weighted share is capped to keep the day balanced across subjects.
      const share = Math.max(10,Math.round(pool*(priority(chosen)/totalWeight)));
      const mins = Math.min(chosen.remaining,pool,Math.max(10,Math.min(share,45)));
      if (mins<10) break;
      const existing = rows.find(r=>r.subjectId===chosen.id);
      if (existing) existing.minutes+=Math.round(mins);
      else rows.push({subjectId:chosen.id,name:chosen.name,minutes:Math.round(mins),done:false});
      chosen.remaining-=mins; pool-=mins;
    }
    const date = new Date(dayCursor); date.setDate(date.getDate()+dayIndex);
    plan.push({date:date.toISOString().slice(0,10),dayNumber:dayIndex+1,items:rows});
  }
  lastSettings={dailyHours,days,studyDays,exam,examDays,totalMinutes,available};
  completed = new Set();
  renderPlan();
  save();
  $("results").classList.remove("hidden");
  $("results").scrollIntoView({behavior:"smooth",block:"start"});
}
function renderPlan() {
  const total = subjects.reduce((a,s)=>a+s.count*s.minutes,0);
  const scheduled = plan.reduce((a,d)=>a+d.items.reduce((b,x)=>b+x.minutes,0),0);
  const ratio = total ? Math.min(100,Math.round(scheduled/total*100)) : 0;
  const completedMinutes = plan.reduce((a,d,di)=>a+d.items.reduce((b,x,ii)=>b+(completed.has(di+"-"+ii)?x.minutes:0),0),0);
  const names = subjects.map(s=>({name:s.name,weight:s.count*s.minutes*(1+(s.difficulty-1)*.35)})).sort((a,b)=>b.weight-a.weight);
  $("planSummary").textContent = lastSettings ? `لديك ${fmt(subjects.reduce((a,s)=>a+s.count,0))} درسًا متراكمًا. الخطة تغطي ${fmt(scheduled/60)} من ${fmt(total/60)} ساعة مقدّرة خلال ${fmt(plan.length)} أيام مذاكرة.` : "خطة مذاكرة مقترحة حسب بياناتك.";
  $("analysisCards").innerHTML = [
    ["حجم التراكم",fmt(subjects.reduce((a,s)=>a+s.count,0)),"درس في "+fmt(subjects.length)+" مواد"],
    ["الوقت المطلوب",fmt(Math.round(total/60*10)/10),"ساعة تقديرية لإنهاء كل الدروس"],
    ["تغطية الخطة",fmt(ratio)+"%","من إجمالي وقت التراكم"]
  ].map(x=>`<div class="analysis-card"><span>${x[0]}</span><strong>${x[1]}</strong><small>${x[2]}</small></div>`).join("");
  const priorityEl=document.createElement("div"); priorityEl.className="priority-list";
  priorityEl.innerHTML='<b style="font-size:12px">ترتيب الأولويات المبدئي</b>'+names.map((s,i)=>`<div class="priority-row"><span>${esc(s.name)}</span><b>${i+1}</b><div class="bar"><i style="width:${Math.max(4,Math.round(s.weight/Math.max(...names.map(n=>n.weight))*100))}%"></i></div></div>`).join("");
  const container=$("planDaysList"); container.innerHTML=""; container.appendChild(priorityEl);
  plan.forEach((day,di)=>{
    const date=new Date(day.date+"T12:00:00");
    const card=document.createElement("div"); card.className="day-card";
    const totalDay=day.items.reduce((a,x)=>a+x.minutes,0);
    card.innerHTML=`<div class="day-title"><span>اليوم ${fmt(di+1)} · ${date.toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long"})}</span><small>${fmt(Math.round(totalDay/60*10)/10)} ساعة مذاكرة</small></div>`;
    day.items.forEach((item,ii)=>{
      const key=di+"-"+ii, isDone=completed.has(key);
      const row=document.createElement("div"); row.className="task"+(isDone?" done":"");
      const cb=document.createElement("input"); cb.type="checkbox"; cb.checked=isDone; cb.setAttribute("aria-label","تم إنجاز المهمة");
      cb.addEventListener("change",()=>{if(cb.checked)completed.add(key);else completed.delete(key);save();renderPlan();});
      const label=document.createElement("label"); label.textContent=item.name;
      const mins=document.createElement("small"); mins.textContent=fmt(item.minutes)+" دقيقة";
      row.append(cb,label,mins); card.appendChild(row);
    });
    container.appendChild(card);
  });
}
$("subjectForm").addEventListener("submit",addSubject);
$("subjectList").addEventListener("click",e=>{
  const b=e.target.closest("[data-remove]"); if(!b)return;
  const i=Number(b.dataset.remove); subjects.splice(i,1); plan=[]; completed.clear(); renderSubjects(); $("results").classList.add("hidden"); save();
});
$("dailyHours").addEventListener("input",()=>{$("hoursValue").textContent=$("dailyHours").value+" ساعات";renderSubjects();});
$("generate").addEventListener("click",buildPlan);
$("printPlan").addEventListener("click",()=>window.print());
$("resetProgress").addEventListener("click",()=>{if(confirm("هل تريد تصفير علامات الإنجاز في الخطة؟")){completed.clear();renderPlan();save();}});
load();
if(lastSettings){$("dailyHours").value=lastSettings.dailyHours;$("planDays").value=String(lastSettings.days);$("studyDays").value=String(lastSettings.studyDays);$("examDate").value=lastSettings.exam||"";$("hoursValue").textContent=lastSettings.dailyHours+" ساعات";}
renderSubjects();
if(plan.length){renderPlan();$("results").classList.remove("hidden");}
})();