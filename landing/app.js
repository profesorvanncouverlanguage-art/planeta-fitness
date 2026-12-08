(function(){
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const KEY = "pf-ibague-racha-v1";
  const BADGES = [
    {id:"primera", name:"Primera llama", desc:"Completa tu primer entreno", need:1, kind:"total"},
    {id:"tres", name:"Calentamiento", desc:"3 días de racha", need:3, kind:"streak"},
    {id:"semana", name:"Constancia", desc:"7 días de racha", need:7, kind:"streak"},
    {id:"hierro", name:"Hierro", desc:"14 días de racha", need:14, kind:"streak"},
    {id:"androide", name:"Androide", desc:"30 días de racha", need:30, kind:"streak"},
    {id:"elite", name:"Élite del templo", desc:"60 días de racha", need:60, kind:"streak"},
    {id:"leyenda", name:"Leyenda", desc:"100 días de racha", need:100, kind:"streak"},
    {id:"perfecta", name:"Semana perfecta", desc:"5 entrenos en una misma semana", need:1, kind:"perfectWeeks"}
  ];
  const DOW = ["L","M","X","J","V","S","D"];

  /* ---------- nav / ui ---------- */
  const nav = $(".nav");
  const toggle = $(".nav-toggle");
  toggle?.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open);
  });
  $$(".nav-links a").forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));
  const onScroll = () => nav.classList.toggle("solid", window.scrollY > 20);
  onScroll();
  window.addEventListener("scroll", onScroll, {passive:true});

  const io = new IntersectionObserver((entries)=>{
    entries.forEach(e => { if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } });
  }, {threshold:.12, rootMargin:"0px 0px -8% 0px"});
  $$(".reveal").forEach(el => io.observe(el));

  /* hero slideshow */
  const slides = $$(".hero-media img");
  let si = 0;
  if(slides.length > 1){
    setInterval(()=>{
      slides[si].classList.remove("is-on");
      si = (si+1) % slides.length;
      slides[si].classList.add("is-on");
    }, 6500);
  }

  /* day tabs */
  const tabs = $$(".day-tab");
  const panels = $$(".day-panel");
  const ROUTINE_KEY = "pf-ibague-rutina-v1";
  let currentDay = "lunes";
  function readRoutine(){
    try {
      const saved = localStorage.getItem(ROUTINE_KEY);
      if(saved === "hombre" || saved === "mujer") return saved;
    } catch(e) {}
    return "mujer";
  }
  let currentRoutine = readRoutine();
  function panelRoutine(p){ return p.dataset.routine || "mujer"; }
  function panelDay(p){
    if(p.dataset.day) return p.dataset.day;
    return (p.id || "").replace(/^dia-(hombre-)?/, "");
  }
  function showDay(id){
    currentDay = id;
    tabs.forEach(t => t.setAttribute("aria-selected", t.dataset.day===id ? "true" : "false"));
    panels.forEach(p => p.classList.toggle("active", panelRoutine(p)===currentRoutine && panelDay(p)===id));
  }
  function showRoutine(routine){
    currentRoutine = routine === "hombre" ? "hombre" : "mujer";
    try { localStorage.setItem(ROUTINE_KEY, currentRoutine); } catch(e) {}
    document.body.dataset.rutina = currentRoutine;
    $$(".routine-btn").forEach(b => b.setAttribute("aria-pressed", b.dataset.routine===currentRoutine ? "true" : "false"));
    showDay(currentDay);
    document.dispatchEvent(new CustomEvent("pf:rutina", { detail: { routine: currentRoutine } }));
  }
  tabs.forEach(t => t.addEventListener("click", () => showDay(t.dataset.day)));
  $$(".routine-btn").forEach(b => b.addEventListener("click", () => showRoutine(b.dataset.routine)));
  const mapDow = {1:"lunes",2:"martes",3:"miercoles",4:"jueves",5:"viernes",6:"sabado"};
  const todayDow = new Date().getDay();
  const hoyId = mapDow[todayDow];
  currentDay = (hoyId && document.getElementById("dia-"+hoyId)) ? hoyId : "lunes";
  showRoutine(currentRoutine);

  /* details */
  document.addEventListener("click", (e)=>{
    const btn = e.target.closest("[data-open]");
    if(!btn) return;
    const el = document.getElementById(btn.dataset.open);
    if(!el) return;
    const willOpen = !el.classList.contains("open");
    // close siblings in same exercise if any
    el.classList.toggle("open", willOpen);
    btn.setAttribute("aria-expanded", willOpen);
    if(willOpen){
      setTimeout(()=> el.scrollIntoView({behavior:"smooth", block:"nearest"}), 80);
    }
  });

  /* ---------- storage / streak ---------- */
  const pad = n => String(n).padStart(2,"0");
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const parse = s => { const [y,m,da]=s.split("-").map(Number); return new Date(y,m-1,da); };
  const isWeekday = d => d.getDay()>=1 && d.getDay()<=5;
  /* El sábado es opcional: si entrenas suma a la racha, si descansas no la rompe. */
  const isSabado = d => d.getDay()===6 && !!document.getElementById("dia-sabado");
  const isEntreno = d => isWeekday(d) || isSabado(d);

  function load(){
    try{ return JSON.parse(localStorage.getItem(KEY)) || {days:{}, badges:[]}; }
    catch{ return {days:{}, badges:[]}; }
  }
  function save(s){ localStorage.setItem(KEY, JSON.stringify(s)); }

  function currentStreak(days, today){
    let d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if(isWeekday(d) && !days[iso(d)]) d.setDate(d.getDate()-1);
    let n=0;
    for(let i=0;i<800;i++){
      if(isSabado(d) && days[iso(d)]){ n++; d.setDate(d.getDate()-1); continue; }
      if(!isWeekday(d)){ d.setDate(d.getDate()-1); continue; }
      if(days[iso(d)]){ n++; d.setDate(d.getDate()-1); }
      else break;
    }
    return n;
  }
  function weekKey(d){
    // ISO week start Monday
    const x=new Date(d); const day=(x.getDay()+6)%7; x.setDate(x.getDate()-day);
    return iso(x);
  }
  function daysThisWeek(days, today){
    const start=parse(weekKey(today));
    let n=0; const set={};
    for(let i=0;i<5;i++){
      const d=new Date(start); d.setDate(start.getDate()+i);
      const k=iso(d);
      if(days[k]){ n++; set[d.getDay()]=true; }
    }
    return {n,set};
  }
  function perfectWeeks(days, today){
    let c=0;
    const seen=new Set();
    Object.keys(days).forEach(k=>{
      const w=weekKey(parse(k));
      if(seen.has(w)) return;
      seen.add(w);
      const start=parse(w);
      let n=0;
      for(let i=0;i<5;i++){
        const d=new Date(start); d.setDate(start.getDate()+i);
        if(days[iso(d)]) n++;
      }
      if(n>=5) c++;
    });
    return c;
  }

  function toast(msg){
    const t=$("#toast"); if(!t) return;
    t.textContent=msg; t.classList.add("show");
    clearTimeout(toast._id); toast._id=setTimeout(()=>t.classList.remove("show"), 2600);
  }

  function confetti(){
    const c=$("#confetti"); if(!c) return;
    const ctx=c.getContext("2d");
    const W=c.width=innerWidth, H=c.height=innerHeight;
    const colors=["#e0b03a","#f3c95a","#fff6d8","#c4922a","#f6f1e6","#14110b"];
    const parts=Array.from({length:140},()=>({
      x:Math.random()*W, y:-20-Math.random()*H*0.2,
      r:3+Math.random()*5, vx:-3+Math.random()*6, vy:3+Math.random()*6,
      rot:Math.random()*Math.PI, vr:-.2+Math.random()*.4,
      col:colors[Math.floor(Math.random()*colors.length)]
    }));
    let frames=0;
    (function tick(){
      ctx.clearRect(0,0,W,H);
      parts.forEach(p=>{
        p.x+=p.vx; p.y+=p.vy; p.vy+=0.12; p.rot+=p.vr;
        ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot);
        ctx.fillStyle=p.col; ctx.fillRect(-p.r,-p.r/2,p.r*2,p.r);
        ctx.restore();
      });
      frames++;
      if(frames<90) requestAnimationFrame(tick);
      else ctx.clearRect(0,0,W,H);
    })();
  }

  function renderRacha(){
    const st=load();
    const today=new Date();
    const streak=currentStreak(st.days, today);
    const total=Object.keys(st.days).length;
    const wk=daysThisWeek(st.days, today);
    const pw=perfectWeeks(st.days, today);
    const longest=Math.max(streak, st.longest||0);
    if(streak> (st.longest||0)){ st.longest=streak; save(st); }

    const num=$("#streak-num"); if(num) num.textContent=String(streak);
    const lab=$("#streak-label");
    if(lab) lab.textContent = streak===1 ? "día de racha" : "días de racha";
    const flame=$("#flame");
    flame?.classList.toggle("cold", streak===0);
    const rec=$("#streak-record");
    if(rec) rec.textContent = `Récord: ${Math.max(longest,streak)} · Entrenamientos: ${total}`;

    $$(".week-pip").forEach((p,i)=>{
      // Mon=0
      const dow=i+1;
      p.classList.toggle("done", !!wk.set[dow]);
    });
    const wp=$("#week-progress");
    if(wp) wp.textContent = `${wk.n} de 5 esta semana`;

    const todayIso=iso(today);
    const mark=$("#mark-today");
    if(mark){
      const done=!!st.days[todayIso];
      const weekend=!isWeekday(today);
      mark.disabled=weekend && !done;
      mark.textContent = weekend
        ? "Hoy es descanso (no rompe la racha)"
        : done ? "Quitar el entreno de hoy" : "Marcar entreno de hoy";
      mark.classList.toggle("btn-ghost", done || weekend);
      mark.classList.toggle("btn-gold", !done && !weekend);
    }

    /* calendar current month */
    const cal=$("#cal");
    if(cal){
      cal.innerHTML="";
      DOW.forEach(d=>{
        const el=document.createElement("div"); el.className="dow"; el.textContent=d; cal.appendChild(el);
      });
      const y=today.getFullYear(), m=today.getMonth();
      const first=new Date(y,m,1);
      const start=(first.getDay()+6)%7; // mon=0
      const last=new Date(y,m+1,0).getDate();
      for(let i=0;i<start;i++){ const e=document.createElement("div"); cal.appendChild(e); }
      for(let day=1;day<=last;day++){
        const d=new Date(y,m,day);
        const k=iso(d);
        const cell=document.createElement("button");
        cell.type="button";
        cell.className="cell";
        cell.textContent=String(day);
        if(k===todayIso) cell.classList.add("today");
        if(!isEntreno(d)) cell.classList.add("rest");
        if(d>today) cell.classList.add("future");
        if(st.days[k]) cell.classList.add("done");
        if(isEntreno(d) && d<=today){
          cell.addEventListener("click", ()=>toggleDay(k, d.getDay()));
        }
        cal.appendChild(cell);
      }
    }

    /* badges */
    const earned=new Set(st.badges||[]);
    const metrics={total, streak, perfectWeeks:pw};
    BADGES.forEach(b=>{
      const val = b.kind==="total"? total : b.kind==="streak"? streak : pw;
      if(val>=b.need) earned.add(b.id);
    });
    const newly=[...earned].filter(id => !(st.badges||[]).includes(id));
    if(newly.length){ st.badges=[...earned]; save(st); }
    const box=$("#badges");
    if(box){
      box.innerHTML=BADGES.map(b=>{
        const on=earned.has(b.id);
        return `<div class="badge ${on?"on":""}"><div class="ico">${on?"✦":"·"}</div><div><strong>${b.name}</strong><span>${b.desc}</span></div></div>`;
      }).join("");
    }
    return {newly, streak, total};
  }

  function toggleDay(k, dow){
    const st=load();
    const names={1:"lunes",2:"martes",3:"miercoles",4:"jueves",5:"viernes",6:"sabado"};
    const adding=!st.days[k];
    if(adding) st.days[k]=names[dow]||"entreno";
    else delete st.days[k];
    save(st);
    const res=renderRacha();
    if(adding){
      confetti();
      if(res.newly.length){
        const b=BADGES.find(x=>x.id===res.newly[0]);
        toast(b? `Logro desbloqueado: ${b.name}` : "Entreno registrado");
      } else toast(res.streak>1 ? `Racha de ${res.streak} días. Sigue así.` : "Entreno registrado");
    }
  }

  $("#mark-today")?.addEventListener("click", ()=>{
    const t=new Date();
    if(!isWeekday(t) && !load().days[iso(t)]) return;
    toggleDay(iso(t), t.getDay());
  });

  $("#print-qr")?.addEventListener("click", ()=> window.print());

  renderRacha();

  window.PFRacha = {
    snapshot(){
      const st=load();
      const d=new Date();
      const setsAll=(()=>{ try{ return JSON.parse(localStorage.getItem("pf-ibague-series-v1"))||{}; }catch{ return {}; }})();
      return {
        days: st.days||{},
        badges: st.badges||[],
        longest: st.longest||0,
        streak: currentStreak(st.days, d),
        sets: setsAll.totalSets||0
      };
    },
    markTodayIfNeeded(){
      const t=new Date();
      if(!isEntreno(t)) return false;
      const k=iso(t);
      const st=load();
      if(st.days[k]) return false;
      toggleDay(k, t.getDay());
      document.dispatchEvent(new CustomEvent("pf:racha"));
      return true;
    },
    setSetsTotal(n){
      /* hook for cloud sync later */
      if(window.PFCloud && window.PFCloud.enabled){
        window.PFCloud.syncRacha().catch(()=>{});
      }
    },
    render: renderRacha
  };

  /* indicaciones: tarjetas cortas + versión completa plegada */
  const indBtn = $("#ind-toggle");
  const indFull = $("#indicaciones-completas");
  function showIndFull(on, scroll){
    if(!indFull || !indBtn) return;
    indFull.hidden = !on;
    indBtn.setAttribute("aria-expanded", String(!!on));
    indBtn.textContent = on ? "Ocultar" : "Ver todo";
    if(on && scroll){
      requestAnimationFrame(()=> indFull.scrollIntoView({behavior:"smooth", block:"start"}));
    }
  }
  indBtn?.addEventListener("click", ()=> showIndFull(indFull.hidden, true));
  $("#ind-open-all")?.addEventListener("click", ()=> $$("#indicaciones-completas details").forEach(d => d.open = true));
  $("#ind-close-all")?.addEventListener("click", ()=> $$("#indicaciones-completas details").forEach(d => d.open = false));

  /* deep links: open detail if hash is an exercise or machine */
  function applyHash(){
    const h=location.hash.slice(1);
    if(!h) return;
    if(/^maq-/.test(h) && window.PFOpenMaq && window.PFOpenMaq(h.slice(4))) return;
    if(h==="indicaciones-completas") showIndFull(true, false);
    const target=document.getElementById(h);
    if(!target) return;
    if(target.classList.contains("detail") || target.dataset.kind==="maq"){
      target.classList.add("open");
    }
    const det=document.getElementById("det-"+h.replace(/^maq-/,""));
    det?.classList.add("open");
    requestAnimationFrame(()=> target.scrollIntoView({behavior:"smooth", block:"start"}));
  }
  window.PFApplyHash = applyHash;
  window.addEventListener("hashchange", applyHash);
  window.addEventListener("load", ()=> setTimeout(applyHash, 80));
  applyHash();
})();
