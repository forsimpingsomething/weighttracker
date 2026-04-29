import { useState, useEffect, useRef } from "react";

const STORAGE_KEY = "weight_tracker_v4";

// ─── Sleep helpers ─────────────────────────────────────────────────────────
function calcSleepDuration(bedtime, waketime) {
  if (!bedtime || !waketime) return null;
  const [bh,bm]=bedtime.split(":").map(Number);
  const [wh,wm]=waketime.split(":").map(Number);
  let mins=(wh*60+wm)-(bh*60+bm);
  if(mins<=0) mins+=1440;
  return mins;
}
function sleepQuality(durationMins, bedtime) {
  if (!durationMins) return null;
  const hrs=durationMins/60;
  let dScore=hrs>=7&&hrs<=9?60:hrs>=6&&hrs<7?45:hrs>9&&hrs<=10?45:hrs>=5&&hrs<6?28:hrs>10?28:10;
  let tScore=0;
  if(bedtime){const [bh]=bedtime.split(":").map(Number);tScore=bh>=21&&bh<=22?40:bh===23?32:bh===20?30:bh===0?18:bh>=1&&bh<=3?8:20;}
  return Math.min(100,dScore+tScore);
}
function recoveryScore(qualityPct,calories,water,exercised){
  const sleepS=qualityPct*0.50;
  const calS=(calories>=1800&&calories<=2400)?25:(calories>=1500&&calories<=2600)?18:10;
  const watS=water>=2?15:water>=1.5?10:5;
  const actS=exercised?10:0;
  return Math.min(100,Math.round(sleepS+calS+watS+actS));
}
function sleepLabel(q){
  if(q===null)return{label:"–",color:"#64748b"};
  if(q>=85)return{label:"Excellent 🌟",color:"#2ecc71"};
  if(q>=70)return{label:"Baik 👍",color:"#3a86ff"};
  if(q>=50)return{label:"Cukup 😐",color:"#f4c542"};
  return{label:"Kurang 😴",color:"#ff6b6b"};
}
function recoveryLabel(r){
  if(r===null)return{label:"–",color:"#64748b"};
  if(r>=85)return{label:"Peak Recovery 🚀",color:"#2ecc71"};
  if(r>=70)return{label:"Pulih Baik 💪",color:"#3a86ff"};
  if(r>=50)return{label:"Butuh Istirahat 🛌",color:"#f4c542"};
  return{label:"Kelelahan ⚠️",color:"#ff6b6b"};
}
function fmtDur(mins){if(!mins)return"–";const h=Math.floor(mins/60),m=mins%60;return`${h}j ${m}m`;}
function formatDate(d){return new Date(d).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"});}
function todayStr(){return new Date().toISOString().split("T")[0];}

// ─── Jogging Plan (8 weeks) ─────────────────────────────────────────────────
const JOGGING_PLAN = [
  // Week 1-2: Walk/Jog intervals for beginners
  { week:1, day:1, label:"Minggu 1 – Sesi 1", totalMins:20, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog pelan",dur:1,note:"Pace santai"},{act:"Jalan",dur:2,note:"Istirahat aktif"},{act:"Jog pelan",dur:1},{act:"Jalan",dur:2},{act:"Jog pelan",dur:1},{act:"Jalan",dur:2},{act:"Jog pelan",dur:1},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Fokus pada konsistensi nafas. Jika tidak bisa berbicara saat jogging, turunkan pace!" },
  { week:1, day:2, label:"Minggu 1 – Sesi 2", totalMins:20, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog pelan",dur:1.5},{act:"Jalan",dur:2},{act:"Jog pelan",dur:1.5},{act:"Jalan",dur:2},{act:"Jog pelan",dur:1.5},{act:"Jalan cepat",dur:4,note:"Pendinginan"}],
    tip:"Jaga ritme nafas: hirup 2 langkah, buang 2 langkah." },
  { week:1, day:3, label:"Minggu 1 – Sesi 3", totalMins:22, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog pelan",dur:2},{act:"Jalan",dur:2},{act:"Jog pelan",dur:2},{act:"Jalan",dur:2},{act:"Jog pelan",dur:2},{act:"Jalan",dur:2},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"3 sesi/minggu sudah cukup. Beri tubuh istirahat di antara sesi." },

  { week:2, day:1, label:"Minggu 2 – Sesi 1", totalMins:24, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:2},{act:"Jalan",dur:1.5},{act:"Jog",dur:2},{act:"Jalan",dur:1.5},{act:"Jog",dur:2},{act:"Jalan",dur:1.5},{act:"Jog",dur:2},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Jog interval makin panjang. Fokus pada postur: badan tegak, pandangan ke depan." },
  { week:2, day:2, label:"Minggu 2 – Sesi 2", totalMins:25, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:3},{act:"Jalan",dur:1.5},{act:"Jog",dur:3},{act:"Jalan",dur:1.5},{act:"Jog",dur:3},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Ayunkan lengan secara natural, jangan tegang." },
  { week:2, day:3, label:"Minggu 2 – Sesi 3", totalMins:26, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:3},{act:"Jalan",dur:1},{act:"Jog",dur:3},{act:"Jalan",dur:1},{act:"Jog",dur:3},{act:"Jalan",dur:1},{act:"Jog",dur:3},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Kamu sudah di minggu 2! Konsistensi lebih penting dari kecepatan." },

  // Week 3-4: Longer jog segments
  { week:3, day:1, label:"Minggu 3 – Sesi 1", totalMins:28, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:5},{act:"Jalan",dur:1.5},{act:"Jog",dur:5},{act:"Jalan",dur:1.5},{act:"Jog",dur:5},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Segmen jog makin panjang! Pace tetap santai — test bicara sambil jogging." },
  { week:3, day:2, label:"Minggu 3 – Sesi 2", totalMins:30, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:5},{act:"Jalan",dur:1},{act:"Jog",dur:5},{act:"Jalan",dur:1},{act:"Jog",dur:5},{act:"Jalan",dur:1},{act:"Jog",dur:2},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Latihan aerobik zona 2: nafas agak terengah tapi masih bisa ngobrol kalimat pendek." },
  { week:3, day:3, label:"Minggu 3 – Sesi 3", totalMins:30, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:7},{act:"Jalan",dur:1},{act:"Jog",dur:7},{act:"Jalan",dur:1},{act:"Jog",dur:4},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Memasuki fase lebih menantang. Jika lelah, kembali ke pace minggu 2." },

  { week:4, day:1, label:"Minggu 4 – Sesi 1", totalMins:32, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog steady",dur:8},{act:"Jalan",dur:1},{act:"Jog steady",dur:8},{act:"Jalan",dur:1},{act:"Jog steady",dur:4},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"\"Steady\" artinya pace konsisten. Boleh lambat, asal tidak berhenti." },
  { week:4, day:2, label:"Minggu 4 – Sesi 2", totalMins:35, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog",dur:10},{act:"Jalan",dur:1},{act:"Jog",dur:10},{act:"Jalan",dur:1},{act:"Jog",dur:4},{act:"Jalan cepat",dur:4,note:"Pendinginan"}],
    tip:"10 menit jogging non-stop! Ini milestone penting. Bangga dengan dirimu." },
  { week:4, day:3, label:"Minggu 4 – Sesi 3", totalMins:35, type:"interval",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog easy",dur:5,note:"Pace sangat santai"},{act:"Jog tempo",dur:8,note:"Agak lebih cepat"},{act:"Jog easy",dur:5},{act:"Jog tempo",dur:8},{act:"Jalan cepat",dur:4,note:"Pendinginan"}],
    tip:"Intro ke pace variation: easy vs tempo. Tempo = bisa ngomong 1 kata, bukan kalimat." },

  // Week 5-6: Building continuous jog
  { week:5, day:1, label:"Minggu 5 – Sesi 1", totalMins:35, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog kontinyu",dur:20,note:"Tanpa berhenti!"},{act:"Jalan cepat",dur:5,note:"Pendinginan jauh"}],
    tip:"Target pertama: 20 menit jog tanpa berhenti. Pace SANGAT santai jika perlu." },
  { week:5, day:2, label:"Minggu 5 – Sesi 2", totalMins:38, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog easy",dur:8},{act:"Jog tempo",dur:5,note:"Push pace sedikit"},{act:"Jog easy",dur:8},{act:"Jog tempo",dur:5},{act:"Jalan cepat",dur:7,note:"Pendinginan"}],
    tip:"Fartlek ringan: variasi tempo secara natural, tidak perlu presisi." },
  { week:5, day:3, label:"Minggu 5 – Sesi 3", totalMins:40, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog kontinyu",dur:25,note:"Pace sangat santai"},{act:"Jalan cepat",dur:10,note:"Pendinginan panjang"}],
    tip:"25 menit kontinyu! Ini fondasi fisik yang kuat untuk progress selanjutnya." },

  { week:6, day:1, label:"Minggu 6 – Sesi 1", totalMins:40, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog easy",dur:10},{act:"Jog tempo",dur:8},{act:"Jog easy",dur:8},{act:"Jog tempo",dur:5},{act:"Jalan cepat",dur:4,note:"Pendinginan"}],
    tip:"Interval tempo makin panjang. Jaga form: bahu rileks, kepala tegak." },
  { week:6, day:2, label:"Minggu 6 – Sesi 2", totalMins:40, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog kontinyu",dur:28},{act:"Jalan cepat",dur:7,note:"Pendinginan"}],
    tip:"28 menit tanpa berhenti. Fokus pada ritme nafas yang konsisten." },
  { week:6, day:3, label:"Minggu 6 – Sesi 3", totalMins:42, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog easy",dur:5},{act:"Jog tempo",dur:10,note:"Agak push!"},{act:"Jog easy",dur:10},{act:"Jog tempo",dur:7},{act:"Jalan cepat",dur:5,note:"Pendinginan"}],
    tip:"Tempo interval makin intens. Rest day sangat penting antara sesi." },

  // Week 7-8: Performance boost
  { week:7, day:1, label:"Minggu 7 – Sesi 1", totalMins:45, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog kontinyu",dur:30,note:"Milestone 30 menit!"},{act:"Jalan cepat",dur:10,note:"Pendinginan"}],
    tip:"30 MENIT JOGGING! Ini pencapaian besar. Tubuhmu sudah berubah sejak minggu 1." },
  { week:7, day:2, label:"Minggu 7 – Sesi 2", totalMins:45, type:"interval",
    intervals:[{act:"Pemanasan jog santai",dur:8},{act:"Sprint ringan",dur:0.5,note:"80% maks"},{act:"Jog pemulihan",dur:2},{act:"Sprint ringan",dur:0.5},{act:"Jog pemulihan",dur:2},{act:"Sprint ringan",dur:0.5},{act:"Jog pemulihan",dur:2},{act:"Sprint ringan",dur:0.5},{act:"Jog pemulihan",dur:2},{act:"Jog santai",dur:10},{act:"Pendinginan jalan",dur:7}],
    tip:"Intro ke sprint interval! Hati-hati, ini intens. Skip jika masih recover." },
  { week:7, day:3, label:"Minggu 7 – Sesi 3", totalMins:45, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog easy",dur:10},{act:"Jog tempo",dur:12,note:"Target pace terbaik"},{act:"Jog easy",dur:8},{act:"Jalan cepat",dur:10,note:"Pendinginan panjang"}],
    tip:"Sesi tempo terpanjang. Catat perasaanmu — ini data berharga untuk progress." },

  { week:8, day:1, label:"Minggu 8 – Sesi 1", totalMins:50, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog kontinyu",dur:35,note:"Kamu sudah bisa ini!"},{act:"Jalan cepat",dur:10,note:"Pendinginan"}],
    tip:"Minggu terakhir! 35 menit kontinyu — 8 minggu lalu kamu mulai dari 1 menit." },
  { week:8, day:2, label:"Minggu 8 – Sesi 2", totalMins:45, type:"interval",
    intervals:[{act:"Pemanasan jog santai",dur:8},{act:"Sprint ringan",dur:1,note:"80-85% maks"},{act:"Jog pemulihan",dur:2},{act:"Sprint ringan",dur:1},{act:"Jog pemulihan",dur:2},{act:"Sprint ringan",dur:1},{act:"Jog pemulihan",dur:2},{act:"Sprint ringan",dur:1},{act:"Jog pemulihan",dur:2},{act:"Jog santai",dur:8},{act:"Pendinginan jalan",dur:8}],
    tip:"Sprint makin kuat! Tubuhmu sudah jauh lebih kuat dari 8 minggu lalu." },
  { week:8, day:3, label:"Minggu 8 – Sesi 3 (Final!)", totalMins:50, type:"continuous",
    intervals:[{act:"Jalan cepat",dur:5,note:"Pemanasan"},{act:"Jog easy",dur:5},{act:"Jog tempo",dur:20,note:"Terbaik yang bisa kamu capai!"},{act:"Jog easy",dur:10},{act:"Jalan cepat",dur:10,note:"Pendinginan — SELAMAT!"}],
    tip:"🏆 SELESAI 8 MINGGU! Kamu sudah membangun fondasi jogging yang solid. Lanjutkan!" },
];

// ─── Home Workout Plan ──────────────────────────────────────────────────────
const HOME_WORKOUT = {
  warmup:[
    {name:"Arm Circles",reps:"10x masing-masing arah",icon:"🔄",note:"Putar lengan ke depan & belakang"},
    {name:"Hip Rotations",reps:"10x masing-masing sisi",icon:"🌀",note:"Tangan di pinggang, putar pinggul"},
    {name:"High Knees",reps:"20 langkah",icon:"🦵",note:"Angkat lutut setinggi pinggang, pelan"},
    {name:"Jumping Jacks",reps:"15 kali",icon:"⭐",note:"Pemanasan ringan seluruh tubuh"},
  ],
  exercises:[
    {id:"e1",name:"Squat",sets:3,reps:"12–15 reps",icon:"🦵",muscle:"Paha & Glutes",
     how:"Kaki selebar bahu, turun sampai paha sejajar lantai, punggung lurus.",
     progression:["Minggu 1–2: 3×10 BW","Minggu 3–4: 3×15 BW","Minggu 5–6: 3×12 Sumo Squat","Minggu 7–8: 3×15 Pulse Squat"]},
    {id:"e2",name:"Push-Up",sets:3,reps:"8–12 reps",icon:"💪",muscle:"Dada, Bahu & Trisep",
     how:"Bisa lutut atau full. Tangan selebar bahu, turunkan dada ke lantai, siku 45°.",
     progression:["Minggu 1–2: 3×5 Knee Push-Up","Minggu 3–4: 3×8 Knee Push-Up","Minggu 5–6: 3×5 Full Push-Up","Minggu 7–8: 3×10 Full Push-Up"]},
    {id:"e3",name:"Glute Bridge",sets:3,reps:"15 reps",icon:"🍑",muscle:"Glutes & Core",
     how:"Berbaring, lutut tekuk, angkat pinggul sampai lurus dari lutut ke bahu. Tahan 1 detik di atas.",
     progression:["Minggu 1–2: 3×12 dua kaki","Minggu 3–4: 3×15 dua kaki","Minggu 5–6: 3×10 single-leg","Minggu 7–8: 3×12 single-leg + pulse"]},
    {id:"e4",name:"Plank",sets:3,reps:"20–40 detik",icon:"🏋️",muscle:"Core & Perut",
     how:"Siku di lantai, tubuh lurus dari kepala ke tumit. Jangan angkat atau turunkan pinggul.",
     progression:["Minggu 1–2: 3×20 detik","Minggu 3–4: 3×30 detik","Minggu 5–6: 3×40 detik","Minggu 7–8: 3×45 detik Side Plank"]},
    {id:"e5",name:"Lunges",sets:3,reps:"10 reps/kaki",icon:"🚶",muscle:"Paha Depan & Glutes",
     how:"Langkah lebar ke depan, turunkan lutut belakang hampir ke lantai. Jaga lutut depan di atas kaki.",
     progression:["Minggu 1–2: 3×8 Static Lunge","Minggu 3–4: 3×10 Walking Lunge","Minggu 5–6: 3×12 Reverse Lunge","Minggu 7–8: 3×10 Curtsy Lunge"]},
    {id:"e6",name:"Superman",sets:3,reps:"12 reps",icon:"🦸",muscle:"Punggung Bawah & Glutes",
     how:"Telungkup, angkat tangan dan kaki bersamaan seperti terbang. Tahan 2 detik, turun pelan.",
     progression:["Minggu 1–2: 3×10 tahan 1 detik","Minggu 3–4: 3×12 tahan 2 detik","Minggu 5–6: 3×12 alternating arm/leg","Minggu 7–8: 3×15 full Superman"]},
    {id:"e7",name:"Mountain Climbers",sets:3,reps:"20 reps (10/kaki)",icon:"⛰️",muscle:"Core, Paha & Kardio",
     how:"Posisi push-up, bergantian tarik lutut ke dada secepat mungkin. Jaga pinggul tetap level.",
     progression:["Minggu 1–2: 3×10 pelan","Minggu 3–4: 3×16 sedang","Minggu 5–6: 3×20 cepat","Minggu 7–8: 3×20 + 30 detik non-stop"]},
    {id:"e8",name:"Tricep Dip (Kursi)",sets:3,reps:"10–12 reps",icon:"🪑",muscle:"Trisep & Bahu",
     how:"Tangan di pinggir kursi, turunkan tubuh dengan menekuk siku 90°, dorong balik ke atas.",
     progression:["Minggu 1–2: 3×8 lutut tekuk","Minggu 3–4: 3×10 kaki lurus","Minggu 5–6: 3×12 kaki lurus","Minggu 7–8: 3×10 dengan beban di paha"]},
  ],
  cooldown:[
    {name:"Child's Pose",dur:"30 detik",icon:"🧘",note:"Duduk berlutut, rentangkan tangan ke depan"},
    {name:"Quad Stretch",dur:"20 detik/kaki",icon:"🦵",note:"Berdiri, tarik tumit ke belakang"},
    {name:"Hamstring Stretch",dur:"20 detik/kaki",icon:"🏃",note:"Duduk, satu kaki lurus, raih ujung kaki"},
    {name:"Cat-Cow Stretch",dur:"8 repetisi",icon:"🐱",note:"Posisi merangkak, lengkungkan dan cekungkan punggung"},
  ],
};

// ─── Todos ─────────────────────────────────────────────────────────────────
const DEFAULT_TODOS=[
  {id:"t1",category:"pagi",text:"Timbang berat badan setelah bangun tidur",icon:"⚖️"},
  {id:"t2",category:"pagi",text:"Minum 1 gelas air putih (250ml) setelah bangun",icon:"💧"},
  {id:"t3",category:"pagi",text:"Sarapan bergizi (protein + karbohidrat kompleks)",icon:"🍳"},
  {id:"t4",category:"pagi",text:"Stretching / pemanasan 10 menit",icon:"🧘"},
  {id:"t5",category:"siang",text:"Makan siang porsi seimbang (sayur, protein, nasi)",icon:"🥗"},
  {id:"t6",category:"siang",text:"Minum air putih minimal 500ml",icon:"💧"},
  {id:"t7",category:"siang",text:"Jalan kaki minimal 10 menit setelah makan",icon:"🚶"},
  {id:"t8",category:"siang",text:"Hindari makanan gorengan / junk food",icon:"🚫"},
  {id:"t9",category:"olahraga",text:"Selesaikan sesi olahraga hari ini",icon:"🏃"},
  {id:"t10",category:"olahraga",text:"Lakukan pendinginan setelah olahraga",icon:"🧊"},
  {id:"t12",category:"malam",text:"Makan malam sebelum jam 20.00",icon:"🌙"},
  {id:"t13",category:"malam",text:"Tidak makan / ngemil setelah jam 21.00",icon:"⛔"},
  {id:"t14",category:"malam",text:"Total minum air putih ≥ 2 liter hari ini",icon:"💧"},
  {id:"t15",category:"malam",text:"Isi log harian (kalori, air, olahraga, berat)",icon:"✏️"},
  {id:"t16",category:"malam",text:"Tidur cukup 7–9 jam malam ini",icon:"😴"},
];
const CATEGORY_META={
  pagi:{label:"☀️ Pagi Hari",color:"#f4c542",bg:"rgba(244,197,66,0.08)"},
  siang:{label:"🌤️ Siang Hari",color:"#ff8c42",bg:"rgba(255,140,66,0.08)"},
  olahraga:{label:"🏋️ Olahraga",color:"#2ecc71",bg:"rgba(46,204,113,0.08)"},
  malam:{label:"🌙 Malam Hari",color:"#8b5cf6",bg:"rgba(139,92,246,0.08)"},
};

const BADGES=[
  {id:"first_log",icon:"🌱",name:"Langkah Pertama",desc:"Log pertama kali!",condition:(logs)=>logs.length>=1},
  {id:"week_streak",icon:"🔥",name:"Seminggu Konsisten",desc:"Log 7 hari berturut-turut",condition:(logs)=>checkStreak(logs,7)},
  {id:"hydration",icon:"💧",name:"Hydration Hero",desc:"Minum ≥2L selama 5 hari",condition:(logs)=>logs.filter(l=>l.water>=2).length>=5},
  {id:"active_week",icon:"🏃",name:"Aktif Bergerak",desc:"Olahraga 5x dalam seminggu",condition:(logs)=>checkActiveWeek(logs)},
  {id:"cal_master",icon:"🥗",name:"Calorie Master",desc:"Kalori ideal 3 hari berturut-turut",condition:(logs)=>checkCalorieStreak(logs,3)},
  {id:"halfway",icon:"⚡",name:"Halfway Hero",desc:"Capai 50% target berat",condition:(logs,cur,tgt,st)=>(cur-st)>=(tgt-st)*0.5},
  {id:"goal_reached",icon:"🏆",name:"Target Tercapai!",desc:"Berat badan target tercapai!",condition:(logs,cur,tgt)=>cur>=tgt},
  {id:"consistent",icon:"💪",name:"Super Konsisten",desc:"Log 10 hari berturut-turut",condition:(logs)=>checkStreak(logs,10)},
  {id:"todo_master",icon:"✅",name:"Todo Master",desc:"Selesaikan semua to-do dalam sehari",condition:(l,c,t,s,th)=>th&&th.some(d=>d.allDone)},
  {id:"sleep_pro",icon:"🌙",name:"Sleep Pro",desc:"Tidur berkualitas 5 hari berturut",condition:(logs)=>checkSleepStreak(logs,5)},
  {id:"recovery_ace",icon:"💎",name:"Recovery Ace",desc:"Recovery score ≥85% selama 3 hari",condition:(logs)=>checkRecoveryStreak(logs,3,85)},
  {id:"jogging_start",icon:"🏅",name:"Jogger Pemula",desc:"Selesaikan sesi jogging pertama",condition:(logs)=>logs.some(l=>l.exerciseType==="jogging")},
  {id:"home_start",icon:"🏠",name:"Home Warrior",desc:"Selesaikan sesi home workout pertama",condition:(logs)=>logs.some(l=>l.exerciseType==="home")},
  {id:"week4_jogger",icon:"🥈",name:"Jogging Week 4",desc:"Selesaikan sesi jogging minggu 4",condition:(logs)=>logs.some(l=>l.joggingWeek>=4)},
  {id:"week8_jogger",icon:"🥇",name:"8-Week Runner",desc:"Selesaikan program jogging 8 minggu!",condition:(logs)=>logs.some(l=>l.joggingWeek>=8)},
];

function checkStreak(logs,days){if(logs.length<days)return false;const s=[...logs].sort((a,b)=>new Date(b.date)-new Date(a.date));let c=1;for(let i=1;i<s.length;i++){const d=(new Date(s[i-1].date)-new Date(s[i].date))/86400000;if(d===1){c++;if(c>=days)return true;}else break;}return c>=days;}
function checkActiveWeek(logs){return logs.filter(l=>(new Date()-new Date(l.date))/86400000<=7&&(l.exerciseType==="jogging"||l.exerciseType==="home")).length>=5;}
function checkCalorieStreak(logs,days){const s=[...logs].sort((a,b)=>new Date(b.date)-new Date(a.date));let c=0;for(const l of s){if(l.calories>=1500&&l.calories<=2500)c++;else break;if(c>=days)return true;}return false;}
function checkSleepStreak(logs,days){const w=[...logs].filter(l=>l.sleepQuality>=70).sort((a,b)=>new Date(b.date)-new Date(a.date));if(w.length<days)return false;let c=1;for(let i=1;i<w.length;i++){const d=(new Date(w[i-1].date)-new Date(w[i].date))/86400000;if(d===1){c++;if(c>=days)return true;}else break;}return c>=days;}
function checkRecoveryStreak(logs,days,threshold){const s=[...logs].filter(l=>l.recovery!=null).sort((a,b)=>new Date(b.date)-new Date(a.date));let c=0;for(const l of s){if(l.recovery>=threshold)c++;else break;if(c>=days)return true;}return false;}

// Radial ring
function Ring({pct,size=80,stroke=7,color="#3a86ff",label,sublabel}){
  const r=(size-stroke)/2,circ=2*Math.PI*r,dash=(pct/100)*circ;
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
      <svg width={size} height={size} style={{transform:"rotate(-90deg)"}}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#0f1830" strokeWidth={stroke}/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{transition:"stroke-dasharray 0.6s ease"}}/>
      </svg>
      <div style={{marginTop:-size*0.72,display:"flex",flexDirection:"column",alignItems:"center",pointerEvents:"none"}}>
        <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:size*0.22,fontWeight:700,color}}>{pct}%</div>
      </div>
      {label&&<div style={{fontSize:12,fontWeight:600,color:"#e8eaf0",marginTop:size*0.72-14}}>{label}</div>}
      {sublabel&&<div style={{fontSize:11,color:"#64748b"}}>{sublabel}</div>}
    </div>
  );
}

// Timer component
function Timer({seconds,onDone}){
  const [left,setLeft]=useState(seconds);
  const [running,setRunning]=useState(false);
  const ref=useRef(null);
  useEffect(()=>{if(running&&left>0){ref.current=setTimeout(()=>setLeft(l=>l-1),1000);}else if(left===0&&running){setRunning(false);onDone&&onDone();}return()=>clearTimeout(ref.current);},[running,left]);
  const pct=Math.round((left/seconds)*100);
  const mins=Math.floor(left/60),secs=left%60;
  return(
    <div style={{display:"flex",alignItems:"center",gap:10}}>
      <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:18,fontWeight:700,color:left<30?"#ff6b6b":"#2ecc71",minWidth:52}}>{String(mins).padStart(2,"0")}:{String(secs).padStart(2,"0")}</div>
      <button onClick={()=>setRunning(r=>!r)} style={{padding:"5px 12px",background:running?"#ff6b6b":"#2ecc71",color:"#0f1117",border:"none",borderRadius:8,fontWeight:700,cursor:"pointer",fontSize:12}}>{running?"Pause":"Start"}</button>
      <button onClick={()=>{setLeft(seconds);setRunning(false);}} style={{padding:"5px 10px",background:"#1e293b",color:"#64748b",border:"none",borderRadius:8,cursor:"pointer",fontSize:12}}>↺</button>
    </div>
  );
}

export default function App(){
  const [tab,setTab]=useState("dashboard");
  const [logs,setLogs]=useState([]);
  const [currentWeight,setCurrentWeight]=useState(45);
  const [form,setForm]=useState({date:todayStr(),weight:"",calories:"",water:"",notes:"",bedtime:"",waketime:""});
  const [toast,setToast]=useState(null);
  const [newBadges,setNewBadges]=useState([]);
  const [todoChecked,setTodoChecked]=useState({});
  const [todoHistory,setTodoHistory]=useState([]);
  const [customTodos,setCustomTodos]=useState([]);
  const [newTodoText,setNewTodoText]=useState("");
  const [newTodoCat,setNewTodoCat]=useState("pagi");

  // Exercise state
  const [exType,setExType]=useState(null); // null | "jogging" | "home" | "both"
  const [joggingSession,setJoggingSession]=useState(null); // {week, day} index into JOGGING_PLAN
  const [homeChecked,setHomeChecked]=useState({}); // {exId: setsCompleted}
  const [exTime,setExTime]=useState(""); // single time field
  const [exNotes,setExNotes]=useState("");

  // Olahraga tab sub-view
  const [sportView,setSportView]=useState("menu"); // menu | jogging_plan | jogging_session | home_plan | home_session
  const [selectedJogIdx,setSelectedJogIdx]=useState(0);
  const [expandedEx,setExpandedEx]=useState(null);

  const START_WEIGHT=45,TARGET_WEIGHT=50;
  const TARGET_DATE=new Date("2025-09-30");
  const today=todayStr();

  useEffect(()=>{
    try{
      const local=localStorage.getItem(STORAGE_KEY);
      if(local){
        const data=JSON.parse(local);
        setLogs(data.logs||[]);
        setCurrentWeight(data.currentWeight||45);
        const raw=data.todoChecked||{};
        const parsed={};
        for(const k in raw)parsed[k]=new Set(raw[k]);
        setTodoChecked(parsed);
        setTodoHistory(data.todoHistory||[]);
        setCustomTodos(data.customTodos||[]);
        if(data.selectedJogIdx!=null)setSelectedJogIdx(data.selectedJogIdx);
      }
    }catch{}
  },[]);

  useEffect(()=>{
    try{
      const ser={};
      for(const k in todoChecked)ser[k]=[...todoChecked[k]];
      localStorage.setItem(STORAGE_KEY,JSON.stringify({logs,currentWeight,todoChecked:ser,todoHistory,customTodos,selectedJogIdx}));
    }catch{}
  },[logs,currentWeight,todoChecked,todoHistory,customTodos,selectedJogIdx]);

  const allTodos=[...DEFAULT_TODOS,...customTodos];
  const todayCheckedSet=todoChecked[today]||new Set();
  const todayDone=allTodos.filter(t=>todayCheckedSet.has(t.id)).length;
  const todayPct=Math.round((todayDone/allTodos.length)*100);

  const toggleTodo=(id)=>{
    const prev=todoChecked[today]?new Set(todoChecked[today]):new Set();
    if(prev.has(id))prev.delete(id);else prev.add(id);
    const updated={...todoChecked,[today]:prev};
    setTodoChecked(updated);
    if(allTodos.every(t=>prev.has(t.id))){
      if(!todoHistory.find(d=>d.date===today))setTodoHistory(h=>[...h,{date:today,allDone:true}]);
      showToast("🎉 Semua to-do selesai hari ini!");
    }
  };

  const addCustomTodo=()=>{
    if(!newTodoText.trim())return;
    setCustomTodos(p=>[...p,{id:`c_${Date.now()}`,category:newTodoCat,text:newTodoText.trim(),icon:"⭐"}]);
    setNewTodoText("");showToast("To-do ditambahkan!");
  };

  const unlockedBadges=BADGES.filter(b=>b.condition(logs,currentWeight,TARGET_WEIGHT,START_WEIGHT,todoHistory));
  const showToast=(msg,type="success")=>{setToast({msg,type});setTimeout(()=>setToast(null),3500);};

  const handleSubmit=()=>{
    if(!form.date)return showToast("Tanggal harus diisi!","error");
    const prevBadges=new Set(BADGES.filter(b=>b.condition(logs,currentWeight,TARGET_WEIGHT,START_WEIGHT,todoHistory)).map(b=>b.id));
    const durMins=calcSleepDuration(form.bedtime,form.waketime);
    const qual=sleepQuality(durMins,form.bedtime);
    const rec=qual!=null?recoveryScore(qual,parseInt(form.calories)||0,parseFloat(form.water)||0,!!(exType)):null;
    const jogSess=exType==="jogging"||exType==="both"?JOGGING_PLAN[selectedJogIdx]:null;
    const newLog={
      id:Date.now(),date:form.date,
      weight:parseFloat(form.weight)||currentWeight,
      calories:parseInt(form.calories)||0,
      water:parseFloat(form.water)||0,
      notes:form.notes||"",
      bedtime:form.bedtime||"",waketime:form.waketime||"",
      sleepDuration:durMins,sleepQuality:qual,recovery:rec,
      exerciseType:exType,exTime,exNotes,
      joggingWeek:jogSess?jogSess.week:null,
      joggingLabel:jogSess?jogSess.label:null,
      homeExercises:exType==="home"||exType==="both"?Object.keys(homeChecked).filter(k=>homeChecked[k]>0).length:null,
    };
    const updatedLogs=[...logs.filter(l=>l.date!==form.date),newLog];
    setLogs(updatedLogs);
    if(form.weight)setCurrentWeight(parseFloat(form.weight));
    // Advance jogging plan
    if(exType==="jogging"||exType==="both"){
      if(selectedJogIdx<JOGGING_PLAN.length-1)setSelectedJogIdx(i=>i+1);
    }
    const nu=BADGES.filter(b=>!prevBadges.has(b.id)&&b.condition(updatedLogs,parseFloat(form.weight)||currentWeight,TARGET_WEIGHT,START_WEIGHT,todoHistory));
    if(nu.length>0)setNewBadges(nu);
    setForm({date:todayStr(),weight:"",calories:"",water:"",notes:"",bedtime:"",waketime:""});
    setExType(null);setHomeChecked({});setExTime("");setExNotes("");
    showToast("✅ Log berhasil disimpan!");
  };

  const deleteLog=(id)=>{setLogs(logs.filter(l=>l.id!==id));showToast("Log dihapus","info");};

  const thisMonth=logs.filter(l=>{const d=new Date(l.date),n=new Date();return d.getMonth()===n.getMonth()&&d.getFullYear()===n.getFullYear();});
  const avgCal=thisMonth.length?Math.round(thisMonth.reduce((s,l)=>s+l.calories,0)/thisMonth.length):0;
  const avgWater=thisMonth.length?(thisMonth.reduce((s,l)=>s+l.water,0)/thisMonth.length).toFixed(1):0;
  const exDays=thisMonth.filter(l=>l.exerciseType).length;
  const healthDays=thisMonth.filter(l=>l.calories>=1500&&l.calories<=2500).length;
  const hydDays=thisMonth.filter(l=>l.water>=2).length;
  const sleepLogs=logs.filter(l=>l.sleepDuration!=null);
  const avgQuality=sleepLogs.length?Math.round(sleepLogs.reduce((s,l)=>s+(l.sleepQuality||0),0)/sleepLogs.length):null;
  const avgRecovery=sleepLogs.filter(l=>l.recovery!=null).length?Math.round(sleepLogs.filter(l=>l.recovery!=null).reduce((s,l)=>s+l.recovery,0)/sleepLogs.filter(l=>l.recovery!=null).length):null;
  const avgSleepMins=sleepLogs.length?Math.round(sleepLogs.reduce((s,l)=>s+l.sleepDuration,0)/sleepLogs.length):null;
  const goodSleepDays=sleepLogs.filter(l=>l.sleepQuality>=70).length;
  const lastSleepLog=sleepLogs.length?[...sleepLogs].sort((a,b)=>new Date(b.date)-new Date(a.date))[0]:null;
  const progress=Math.min(100,Math.max(0,((currentWeight-START_WEIGHT)/(TARGET_WEIGHT-START_WEIGHT))*100));
  const daysLeft=Math.max(0,Math.round((TARGET_DATE-new Date())/86400000));
  const wLeft=Math.max(0,TARGET_WEIGHT-currentWeight).toFixed(1);
  const sortedLogs=[...logs].sort((a,b)=>new Date(b.date)-new Date(a.date));
  const currentJogSess=JOGGING_PLAN[selectedJogIdx];

  const TABS=[["dashboard","📊","Dashboard"],["olahraga","🏃","Olahraga"],["sleep","🌙","Tidur"],["todo","✅","To-Do"],["log","✏️","Log"],["history","📅","Riwayat"],["progress","🏅","Progress"]];

  const S={
    card:{background:"#111827",border:"1px solid #1e293b",borderRadius:20,padding:20},
    input:{width:"100%",padding:"11px 14px",background:"#0f1830",border:"1px solid #1e293b",borderRadius:12,color:"#e8eaf0",fontSize:14,outline:"none",boxSizing:"border-box"},
    label:{fontSize:12,color:"#64748b",display:"block",marginBottom:6},
    sectionTitle:{fontFamily:"'Space Grotesk',sans-serif",fontSize:18,fontWeight:700,marginBottom:16},
  };

  // ── OLAHRAGA TAB VIEWS ──────────────────────────────────────────────────────

  const JoggingPlanView=()=>(
    <div>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
        <button onClick={()=>setSportView("menu")} style={{background:"#1e293b",border:"none",color:"#64748b",borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:13}}>← Kembali</button>
        <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:16,fontWeight:700}}>🏃 Jogging 8-Week Plan</div>
      </div>
      <div style={{...S.card,marginBottom:14,background:"linear-gradient(135deg,#0f1e14,#0d1a1a)"}}>
        <div style={{fontSize:12,color:"#2ecc71",letterSpacing:2,textTransform:"uppercase",marginBottom:8}}>Sesi Berikutnya</div>
        <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:16,fontWeight:700,marginBottom:4}}>{currentJogSess.label}</div>
        <div style={{fontSize:13,color:"#64748b",marginBottom:12}}>Durasi ~{currentJogSess.totalMins} menit • {currentJogSess.type==="interval"?"Interval":"Kontinyu"}</div>
        <button onClick={()=>setSportView("jogging_session")} style={{padding:"10px 20px",background:"linear-gradient(135deg,#2ecc71,#00d2ff)",color:"#0f1117",border:"none",borderRadius:12,fontWeight:700,cursor:"pointer",fontSize:14}}>Mulai Sesi Ini 🏃</button>
      </div>

      {/* Week overview */}
      {[1,2,3,4,5,6,7,8].map(wk=>{
        const wkSessions=JOGGING_PLAN.filter(s=>s.week===wk);
        const wkDone=logs.filter(l=>l.joggingWeek===wk).length;
        const isCurrent=wkSessions.some(s=>s===currentJogSess)||(wk===currentJogSess.week);
        return(
          <div key={wk} style={{...S.card,marginBottom:10,border:`1px solid ${isCurrent?"#2ecc71":"#1e293b"}`,background:isCurrent?"rgba(46,204,113,0.04)":"#111827"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
              <div style={{fontWeight:700,fontSize:14,color:isCurrent?"#2ecc71":"#e8eaf0"}}>
                {isCurrent?"▶ ":""}Minggu {wk}
                {wk===1||wk===2?" — Interval Dasar":wk===3||wk===4?" — Membangun Durasi":wk===5||wk===6?" — Jogging Kontinyu":wk===7?" — Peningkatan Performa":" — Puncak Program"}
              </div>
              <div style={{fontSize:12,color:"#64748b"}}>{wkDone}/{wkSessions.length} sesi</div>
            </div>
            <div style={{display:"flex",gap:8}}>
              {wkSessions.map((s,si)=>{
                const done=logs.some(l=>l.joggingWeek===wk&&l.joggingLabel===s.label);
                return(
                  <div key={si} onClick={()=>{setSelectedJogIdx(JOGGING_PLAN.indexOf(s));setSportView("jogging_session");}}
                    style={{flex:1,padding:"10px 8px",background:done?"rgba(46,204,113,0.15)":"#0f1830",border:`1px solid ${done?"#2ecc71":"#1e293b"}`,borderRadius:12,textAlign:"center",cursor:"pointer"}}>
                    <div style={{fontSize:18}}>{done?"✅":"🏃"}</div>
                    <div style={{fontSize:11,color:done?"#2ecc71":"#64748b",marginTop:4}}>Sesi {si+1}</div>
                    <div style={{fontSize:10,color:"#64748b"}}>{s.totalMins}m</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  const JoggingSessionView=()=>{
    const sess=JOGGING_PLAN[selectedJogIdx];
    const totalSec=sess.intervals.reduce((s,i)=>s+Math.round(i.dur*60),0);
    const [activeInt,setActiveInt]=useState(null);
    return(
      <div>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
          <button onClick={()=>setSportView("jogging_plan")} style={{background:"#1e293b",border:"none",color:"#64748b",borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:13}}>← Plan</button>
          <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:15,fontWeight:700}}>{sess.label}</div>
        </div>

        <div style={{...S.card,marginBottom:12,background:"linear-gradient(135deg,#0f1e14,#0d1a1a)",borderColor:"#2ecc7133"}}>
          <div style={{display:"flex",gap:16,marginBottom:10}}>
            <div><div style={{fontSize:11,color:"#64748b"}}>Total</div><div style={{fontWeight:700,color:"#2ecc71"}}>~{sess.totalMins} menit</div></div>
            <div><div style={{fontSize:11,color:"#64748b"}}>Tipe</div><div style={{fontWeight:700,color:"#2ecc71"}}>{sess.type==="interval"?"Interval":"Kontinyu"}</div></div>
            <div><div style={{fontSize:11,color:"#64748b"}}>Segmen</div><div style={{fontWeight:700,color:"#2ecc71"}}>{sess.intervals.length}</div></div>
          </div>
          <div style={{padding:"10px 14px",background:"rgba(46,204,113,0.08)",borderRadius:12,fontSize:13,color:"#9aa5b4",fontStyle:"italic"}}>💡 {sess.tip}</div>
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:16}}>
          {sess.intervals.map((intv,i)=>{
            const secDur=Math.round(intv.dur*60);
            const isJog=intv.act.toLowerCase().includes("jog")||intv.act.toLowerCase().includes("sprint")||intv.act.toLowerCase().includes("tempo");
            const isActive=activeInt===i;
            return(
              <div key={i} style={{...S.card,padding:"14px 16px",border:`1px solid ${isActive?"#3a86ff33":"#1e293b"}`,background:isActive?"rgba(58,134,255,0.05)":"#111827"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:isActive?10:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:10}}>
                    <div style={{width:28,height:28,borderRadius:8,background:isJog?"rgba(46,204,113,0.2)":"rgba(100,116,139,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>
                      {isJog?"🏃":"🚶"}
                    </div>
                    <div>
                      <div style={{fontWeight:600,fontSize:13,color:isJog?"#2ecc71":"#9aa5b4"}}>{intv.act}</div>
                      {intv.note&&<div style={{fontSize:11,color:"#64748b"}}>{intv.note}</div>}
                    </div>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <div style={{fontWeight:700,fontSize:13,color:"#e8eaf0"}}>{intv.dur<1?`${secDur}d`:`${intv.dur}m`}</div>
                    <button onClick={()=>setActiveInt(isActive?null:i)} style={{padding:"4px 10px",background:isActive?"#3a86ff":"#1e293b",color:isActive?"#fff":"#64748b",border:"none",borderRadius:8,cursor:"pointer",fontSize:11,fontWeight:600}}>
                      {isActive?"▼":"Timer"}
                    </button>
                  </div>
                </div>
                {isActive&&<Timer seconds={secDur} onDone={()=>setActiveInt(null)}/>}
              </div>
            );
          })}
        </div>

        <div style={{...S.card,background:"linear-gradient(135deg,#1a1f2e,#141028)"}}>
          <div style={{fontSize:13,color:"#64748b",marginBottom:8}}>✅ Tandai sesi ini selesai di Log Harian</div>
          <button onClick={()=>{setTab("log");setExType("jogging");setSportView("menu");}} style={{width:"100%",padding:"12px",background:"linear-gradient(135deg,#2ecc71,#00d2ff)",color:"#0f1117",border:"none",borderRadius:12,fontWeight:700,cursor:"pointer"}}>Isi Log Harian ✏️</button>
        </div>
      </div>
    );
  };

  const HomeWorkoutView=()=>{
    const [setsDone,setSetsDone]=useState({});
    const totalSets=HOME_WORKOUT.exercises.reduce((s,e)=>s+e.sets,0);
    const completedSets=Object.values(setsDone).reduce((s,v)=>s+v,0);
    const pct=Math.round((completedSets/totalSets)*100);
    const toggleSet=(id,maxSets)=>{
      setSetsDone(prev=>{const cur=prev[id]||0;return{...prev,[id]:cur>=maxSets?0:cur+1};});
    };
    return(
      <div>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
          <button onClick={()=>setSportView("menu")} style={{background:"#1e293b",border:"none",color:"#64748b",borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:13}}>← Kembali</button>
          <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:15,fontWeight:700}}>🏠 Home Workout</div>
        </div>

        {/* Overall progress */}
        <div style={{...S.card,marginBottom:14,background:"linear-gradient(135deg,#1a0d2e,#0f1a2e)"}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:8,fontSize:13}}>
            <span style={{fontWeight:600}}>Progress Workout</span>
            <span style={{color:pct===100?"#2ecc71":"#f4c542",fontWeight:700}}>{pct}%</span>
          </div>
          <div style={{height:8,background:"#0f1830",borderRadius:99,overflow:"hidden",marginBottom:8}}>
            <div style={{height:"100%",width:`${pct}%`,background:"linear-gradient(90deg,#8b5cf6,#3a86ff)",borderRadius:99,transition:"width 0.4s"}}/>
          </div>
          <div style={{fontSize:12,color:"#64748b"}}>{completedSets}/{totalSets} set selesai</div>
          {pct===100&&<div style={{marginTop:8,color:"#2ecc71",fontWeight:700,fontSize:14,textAlign:"center"}}>🎉 Workout selesai! Luar biasa!</div>}
        </div>

        {/* Warmup */}
        <div style={{fontWeight:700,fontSize:13,color:"#f4c542",marginBottom:8}}>🔥 Pemanasan (~5 menit)</div>
        <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:16}}>
          {HOME_WORKOUT.warmup.map((w,i)=>(
            <div key={i} style={{...S.card,padding:"12px 14px",display:"flex",alignItems:"center",gap:12}}>
              <span style={{fontSize:20}}>{w.icon}</span>
              <div style={{flex:1}}>
                <div style={{fontWeight:600,fontSize:13}}>{w.name}</div>
                <div style={{fontSize:11,color:"#64748b"}}>{w.reps} · {w.note}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Main exercises */}
        <div style={{fontWeight:700,fontSize:13,color:"#8b5cf6",marginBottom:8}}>💪 Latihan Utama</div>
        <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:16}}>
          {HOME_WORKOUT.exercises.map(ex=>{
            const done=setsDone[ex.id]||0;
            const isExpanded=expandedEx===ex.id;
            const weekIdx=Math.min(3,Math.floor(selectedJogIdx/6));
            return(
              <div key={ex.id} style={{...S.card,border:`1px solid ${done>=ex.sets?"#8b5cf633":"#1e293b"}`,background:done>=ex.sets?"rgba(139,92,246,0.05)":"#111827"}}>
                <div style={{display:"flex",alignItems:"center",gap:12,cursor:"pointer"}} onClick={()=>setExpandedEx(isExpanded?null:ex.id)}>
                  <span style={{fontSize:22}}>{ex.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,fontSize:14,color:done>=ex.sets?"#8b5cf6":"#e8eaf0"}}>{ex.name}</div>
                    <div style={{fontSize:11,color:"#64748b"}}>{ex.sets} set · {ex.reps} · {ex.muscle}</div>
                  </div>
                  <div style={{fontSize:12,color:"#64748b"}}>{isExpanded?"▲":"▼"}</div>
                </div>

                {/* Set tracker */}
                <div style={{display:"flex",gap:8,marginTop:12,alignItems:"center"}}>
                  {Array.from({length:ex.sets}).map((_,si)=>{
                    const filled=si<done;
                    return(
                      <button key={si} onClick={()=>toggleSet(ex.id,ex.sets)}
                        style={{flex:1,padding:"8px 4px",borderRadius:10,border:`2px solid ${filled?"#8b5cf6":"#2a3550"}`,background:filled?"rgba(139,92,246,0.2)":"transparent",color:filled?"#8b5cf6":"#64748b",fontWeight:700,fontSize:12,cursor:"pointer"}}>
                        {filled?"✓":`Set ${si+1}`}
                      </button>
                    );
                  })}
                  <button onClick={()=>setSetsDone(p=>({...p,[ex.id]:0}))}
                    style={{padding:"8px 8px",background:"#1e293b",border:"none",color:"#64748b",borderRadius:10,cursor:"pointer",fontSize:11}}>↺</button>
                </div>

                {/* Expanded info */}
                {isExpanded&&(
                  <div style={{marginTop:12,padding:"12px 14px",background:"#0f1830",borderRadius:12}}>
                    <div style={{fontSize:12,color:"#9aa5b4",marginBottom:8,lineHeight:1.6}}>📖 <b>Cara Melakukan:</b> {ex.how}</div>
                    <div style={{fontSize:11,color:"#8b5cf6",fontWeight:600,marginBottom:4}}>📈 Progressi (berdasarkan minggu program):</div>
                    <div style={{fontSize:11,color:"#64748b",lineHeight:1.8}}>
                      {ex.progression.map((p,i)=>(
                        <div key={i} style={{color:i===weekIdx?"#8b5cf6":"#64748b",fontWeight:i===weekIdx?700:400}}>
                          {i===weekIdx?"▶ ":""}{p}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Cooldown */}
        <div style={{fontWeight:700,fontSize:13,color:"#3a86ff",marginBottom:8}}>🧊 Pendinginan (~5 menit)</div>
        <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:16}}>
          {HOME_WORKOUT.cooldown.map((c,i)=>(
            <div key={i} style={{...S.card,padding:"12px 14px",display:"flex",alignItems:"center",gap:12}}>
              <span style={{fontSize:20}}>{c.icon}</span>
              <div style={{flex:1}}>
                <div style={{fontWeight:600,fontSize:13}}>{c.name}</div>
                <div style={{fontSize:11,color:"#64748b"}}>{c.dur} · {c.note}</div>
              </div>
            </div>
          ))}
        </div>

        <button onClick={()=>{setTab("log");setExType("home");setHomeChecked(setsDone);setSportView("menu");}} style={{width:"100%",padding:"12px",background:"linear-gradient(135deg,#8b5cf6,#3a86ff)",color:"#fff",border:"none",borderRadius:12,fontWeight:700,cursor:"pointer",fontSize:14}}>
          Isi Log Harian ✏️
        </button>
      </div>
    );
  };

  const SportMenu=()=>(
    <div>
      <div style={S.sectionTitle}>🏃 Pusat Olahraga</div>

      {/* Next session card */}
      <div style={{...S.card,marginBottom:16,background:"linear-gradient(135deg,#0f1a1a,#0f1520)"}}>
        <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:10}}>Sesi Jogging Berikutnya</div>
        <div style={{fontWeight:700,fontSize:15,marginBottom:4}}>{currentJogSess.label}</div>
        <div style={{fontSize:13,color:"#64748b",marginBottom:6}}>~{currentJogSess.totalMins} menit • Minggu {currentJogSess.week}</div>
        <div style={{height:6,background:"#0f1830",borderRadius:99,marginBottom:12}}>
          <div style={{height:"100%",width:`${Math.round((selectedJogIdx/JOGGING_PLAN.length)*100)}%`,background:"linear-gradient(90deg,#2ecc71,#00d2ff)",borderRadius:99}}/>
        </div>
        <div style={{fontSize:12,color:"#64748b"}}>{selectedJogIdx}/{JOGGING_PLAN.length} sesi selesai</div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:16}}>
        {/* Jogging card */}
        <div style={{...S.card,cursor:"pointer",background:"linear-gradient(135deg,#0f1e14,#0a1a10)",borderColor:"#2ecc7130"}} onClick={()=>setSportView("jogging_plan")}>
          <div style={{fontSize:36,marginBottom:8}}>🏃</div>
          <div style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:16,marginBottom:4,color:"#2ecc71"}}>Jogging</div>
          <div style={{fontSize:12,color:"#64748b",marginBottom:10}}>8-week progressive plan dengan interval timer</div>
          <div style={{padding:"5px 10px",background:"rgba(46,204,113,0.15)",borderRadius:20,fontSize:11,color:"#2ecc71",display:"inline-block"}}>
            Minggu {currentJogSess.week} Sesi {currentJogSess.day}
          </div>
        </div>
        {/* Home workout card */}
        <div style={{...S.card,cursor:"pointer",background:"linear-gradient(135deg,#1a0d2e,#100a20)",borderColor:"#8b5cf630"}} onClick={()=>setSportView("home_session")}>
          <div style={{fontSize:36,marginBottom:8}}>🏠</div>
          <div style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:16,marginBottom:4,color:"#8b5cf6"}}>Home Workout</div>
          <div style={{fontSize:12,color:"#64748b",marginBottom:10}}>8 gerakan lengkap + pemanasan & pendinginan</div>
          <div style={{padding:"5px 10px",background:"rgba(139,92,246,0.15)",borderRadius:20,fontSize:11,color:"#8b5cf6",display:"inline-block"}}>
            {HOME_WORKOUT.exercises.length} latihan • {HOME_WORKOUT.exercises.reduce((s,e)=>s+e.sets,0)} total set
          </div>
        </div>
      </div>

      {/* Recent exercise logs */}
      {logs.filter(l=>l.exerciseType).length>0&&(
        <div style={S.card}>
          <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:12}}>Riwayat Olahraga Terakhir</div>
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {logs.filter(l=>l.exerciseType).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,5).map(log=>(
              <div key={log.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 14px",background:"#0f1830",borderRadius:12}}>
                <div>
                  <div style={{fontSize:13,fontWeight:600,color:"#e8eaf0"}}>{formatDate(log.date)}</div>
                  <div style={{fontSize:11,color:"#64748b",marginTop:2}}>
                    {log.exerciseType==="jogging"?"🏃 "+log.joggingLabel:log.exerciseType==="home"?"🏠 Home Workout":"🏃🏠 Jogging + Home"}
                    {log.exTime&&` • ⏰ ${log.exTime}`}
                  </div>
                </div>
                <div style={{fontSize:20}}>{log.exerciseType==="jogging"?"🏃":log.exerciseType==="home"?"🏠":"💪"}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return(
    <div style={{minHeight:"100vh",background:"linear-gradient(135deg,#0f1117 0%,#1a1f2e 50%,#0d1520 100%)",fontFamily:"'DM Sans',sans-serif",color:"#e8eaf0"}}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;600;700&display=swap" rel="stylesheet"/>

      {toast&&<div style={{position:"fixed",top:24,right:24,zIndex:9999,padding:"14px 22px",borderRadius:14,background:toast.type==="error"?"#ff4757":toast.type==="info"?"#3a86ff":"#2ecc71",color:"#fff",fontWeight:600,fontSize:14,boxShadow:"0 8px 32px rgba(0,0,0,0.4)",animation:"fadeIn 0.3s ease",maxWidth:300}}>{toast.msg}</div>}

      {newBadges.length>0&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:9998,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={()=>setNewBadges([])}>
          <div style={{background:"linear-gradient(135deg,#1e2a3a,#2a1e3a)",border:"2px solid #f4c542",borderRadius:24,padding:"40px 48px",textAlign:"center",maxWidth:360}}>
            <div style={{fontSize:64}}>{newBadges[0].icon}</div>
            <div style={{fontSize:11,letterSpacing:3,color:"#f4c542",textTransform:"uppercase",marginTop:12}}>Achievement Unlocked!</div>
            <div style={{fontSize:24,fontWeight:700,marginTop:8,fontFamily:"'Space Grotesk',sans-serif"}}>{newBadges[0].name}</div>
            <div style={{color:"#9aa5b4",marginTop:8}}>{newBadges[0].desc}</div>
            <button onClick={()=>setNewBadges([])} style={{marginTop:24,padding:"10px 28px",background:"#f4c542",color:"#1a1f2e",border:"none",borderRadius:50,fontWeight:700,cursor:"pointer"}}>Yeay! 🎉</button>
          </div>
        </div>
      )}

      <div style={{padding:"28px 20px 0",maxWidth:780,margin:"0 auto"}}>
        <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:18}}>
          <div style={{width:44,height:44,borderRadius:14,background:"linear-gradient(135deg,#3a86ff,#8b5cf6)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>⚖️</div>
          <div>
            <div style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:22}}>WeightJourney</div>
            <div style={{fontSize:12,color:"#64748b"}}>Perjalanan menuju {TARGET_WEIGHT} kg</div>
          </div>
        </div>

        {/* Hero */}
        <div style={{background:"linear-gradient(135deg,#1e293b,#1a2540)",border:"1px solid #2a3550",borderRadius:24,padding:"20px 20px 16px",position:"relative",overflow:"hidden"}}>
          <div style={{position:"absolute",top:-30,right:-30,width:140,height:140,borderRadius:"50%",background:"radial-gradient(circle,rgba(58,134,255,0.12) 0%,transparent 70%)"}}/>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:12}}>
            <div>
              <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:3}}>Berat Saat Ini</div>
              <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:44,fontWeight:700,lineHeight:1}}>{currentWeight}<span style={{fontSize:17,color:"#64748b",fontWeight:400}}>kg</span></div>
              <div style={{display:"flex",gap:14,marginTop:8}}>
                <span style={{fontSize:12,color:"#9aa5b4"}}>Start <b>{START_WEIGHT}kg</b></span>
                <span style={{fontSize:12,color:"#3a86ff"}}>Target <b>{TARGET_WEIGHT}kg</b></span>
              </div>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontSize:11,color:"#64748b",marginBottom:3}}>Sisa</div>
              <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:28,fontWeight:700,color:"#f4c542"}}>+{wLeft}<span style={{fontSize:12,color:"#64748b"}}>kg</span></div>
              <div style={{fontSize:11,color:"#64748b",marginTop:3}}>{daysLeft} hari lagi</div>
            </div>
          </div>
          {[
            {label:"Progress Berat",pct:progress,color:"linear-gradient(90deg,#3a86ff,#8b5cf6)",h:8,val:`${progress.toFixed(0)}%`,vc:"#3a86ff"},
            {label:"To-Do Hari Ini",pct:todayPct,color:"linear-gradient(90deg,#2ecc71,#00d2ff)",h:5,val:`${todayDone}/${allTodos.length}`,vc:"#2ecc71"},
            {label:"Jogging Plan",pct:Math.round((selectedJogIdx/JOGGING_PLAN.length)*100),color:"linear-gradient(90deg,#2ecc71,#f4c542)",h:5,val:`Sesi ${selectedJogIdx+1}/${JOGGING_PLAN.length}`,vc:"#2ecc71"},
            ...(lastSleepLog?[{label:"Sleep Quality",pct:lastSleepLog.sleepQuality||0,color:`linear-gradient(90deg,${sleepLabel(lastSleepLog.sleepQuality).color},${sleepLabel(lastSleepLog.sleepQuality).color}99)`,h:5,val:sleepLabel(lastSleepLog.sleepQuality).label,vc:sleepLabel(lastSleepLog.sleepQuality).color}]:[]),
          ].map((bar,i)=>(
            <div key={i} style={{marginTop:i===0?14:8}}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"#64748b",marginBottom:4}}>
                <span>{bar.label}</span><span style={{color:bar.vc,fontWeight:600}}>{bar.val}</span>
              </div>
              <div style={{height:bar.h,background:"#0f1830",borderRadius:99,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${bar.pct}%`,background:bar.color,borderRadius:99,transition:"width 0.5s ease"}}/>
              </div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{display:"flex",gap:3,marginTop:16,background:"#111827",borderRadius:16,padding:4}}>
          {TABS.map(([key,icon,label])=>(
            <button key={key} onClick={()=>{setTab(key);if(key==="olahraga")setSportView("menu");}} style={{flex:1,padding:"8px 1px",borderRadius:11,border:"none",cursor:"pointer",transition:"all 0.2s",background:tab===key?"linear-gradient(135deg,#3a86ff,#8b5cf6)":"transparent",color:tab===key?"#fff":"#64748b"}}>
              <div style={{fontSize:14}}>{icon}</div>
              <div style={{fontSize:9,marginTop:1,fontWeight:600}}>{label}</div>
            </button>
          ))}
        </div>
      </div>

      <div style={{maxWidth:780,margin:"0 auto",padding:"16px 20px 80px"}}>

        {/* ── DASHBOARD ── */}
        {tab==="dashboard"&&(
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:12}}>
              {[
                {label:"Avg Kalori",value:avgCal,unit:"kal",icon:"🍽️",color:"#ff6b6b"},
                {label:"Avg Air",value:avgWater,unit:"L",icon:"💧",color:"#3a86ff"},
                {label:"Sesi Olahraga",value:exDays,unit:"sesi",icon:"🏃",color:"#2ecc71"},
              ].map((s,i)=>(
                <div key={i} style={{...S.card,padding:"14px 10px",textAlign:"center"}}>
                  <div style={{fontSize:20}}>{s.icon}</div>
                  <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:20,fontWeight:700,color:s.color,marginTop:4}}>{s.value}<span style={{fontSize:11,color:"#64748b"}}>{s.unit}</span></div>
                  <div style={{fontSize:10,color:"#64748b",marginTop:2}}>{s.label}</div>
                </div>
              ))}
            </div>
            {lastSleepLog&&(
              <div style={{...S.card,marginBottom:12,background:"linear-gradient(135deg,#141e2e,#1a1430)"}}>
                <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:12}}>Tidur Terakhir — {formatDate(lastSleepLog.date)}</div>
                <div style={{display:"flex",justifyContent:"space-around",alignItems:"center"}}>
                  <Ring pct={lastSleepLog.sleepQuality||0} size={80} color={sleepLabel(lastSleepLog.sleepQuality).color} label="Kualitas" sublabel={sleepLabel(lastSleepLog.sleepQuality).label}/>
                  <div style={{width:1,height:60,background:"#1e293b"}}/>
                  <Ring pct={lastSleepLog.recovery||0} size={80} color={recoveryLabel(lastSleepLog.recovery).color} label="Recovery" sublabel={recoveryLabel(lastSleepLog.recovery).label}/>
                  <div style={{width:1,height:60,background:"#1e293b"}}/>
                  <div style={{textAlign:"center"}}>
                    <div style={{fontSize:22}}>⏱️</div>
                    <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:16,fontWeight:700,marginTop:4}}>{fmtDur(lastSleepLog.sleepDuration)}</div>
                    <div style={{fontSize:10,color:"#64748b",marginTop:3}}>{lastSleepLog.bedtime} → {lastSleepLog.waketime}</div>
                  </div>
                </div>
              </div>
            )}
            {sortedLogs[0]&&(
              <div style={{...S.card,marginBottom:12}}>
                <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:12}}>Log Terakhir — {formatDate(sortedLogs[0].date)}</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                  {[["⚖️","Berat",`${sortedLogs[0].weight} kg`],["🍽️","Kalori",`${sortedLogs[0].calories} kal`],["💧","Air",`${sortedLogs[0].water} L`],["🏃","Olahraga",sortedLogs[0].exerciseType?`${sortedLogs[0].exerciseType==="jogging"?"Jogging":sortedLogs[0].exerciseType==="home"?"Home WO":"Keduanya"}`:"–"]].map(([ic,lb,vl],i)=>(
                    <div key={i} style={{background:"#0f1830",borderRadius:12,padding:"11px 12px",display:"flex",alignItems:"center",gap:10}}>
                      <span style={{fontSize:16}}>{ic}</span>
                      <div><div style={{fontSize:10,color:"#64748b"}}>{lb}</div><div style={{fontWeight:600,fontSize:12,marginTop:1}}>{vl}</div></div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{...S.card,marginBottom:12}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase"}}>To-Do Hari Ini</div>
                <button onClick={()=>setTab("todo")} style={{fontSize:12,color:"#3a86ff",background:"none",border:"none",cursor:"pointer",fontWeight:600}}>Lihat Semua →</button>
              </div>
              {["pagi","siang","olahraga","malam"].map(cat=>{
                const items=allTodos.filter(t=>t.category===cat);
                const done=items.filter(t=>todayCheckedSet.has(t.id)).length;
                const m=CATEGORY_META[cat];
                return(
                  <div key={cat} style={{display:"flex",alignItems:"center",gap:12,marginBottom:8}}>
                    <div style={{fontSize:12,color:m.color,minWidth:104}}>{m.label}</div>
                    <div style={{flex:1,height:5,background:"#0f1830",borderRadius:99}}>
                      <div style={{height:"100%",width:`${(done/items.length)*100}%`,background:m.color,borderRadius:99,transition:"width 0.4s"}}/>
                    </div>
                    <div style={{fontSize:11,color:"#64748b",minWidth:32,textAlign:"right"}}>{done}/{items.length}</div>
                  </div>
                );
              })}
            </div>
            {unlockedBadges.length>0&&(
              <div style={S.card}>
                <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:12}}>Badges Diraih 🏅</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  {unlockedBadges.map(b=>(
                    <div key={b.id} style={{background:"linear-gradient(135deg,#1e2a3a,#2a1e3a)",border:"1px solid #f4c542",borderRadius:12,padding:"6px 11px",display:"flex",alignItems:"center",gap:7,fontSize:13}}>
                      <span style={{fontSize:16}}>{b.icon}</span><span style={{fontWeight:600,color:"#f4c542",fontSize:12}}>{b.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── OLAHRAGA ── */}
        {tab==="olahraga"&&(()=>{
          if(sportView==="menu") return <SportMenu/>;
          if(sportView==="jogging_plan") return <JoggingPlanView/>;
          if(sportView==="jogging_session") return <JoggingSessionView/>;
          if(sportView==="home_session") return <HomeWorkoutView/>;
          return <SportMenu/>;
        })()}

        {/* ── SLEEP ── */}
        {tab==="sleep"&&(
          <div>
            <div style={S.sectionTitle}>🌙 Rekap Tidur</div>
            {sleepLogs.length>0?(
              <>
                <div style={{...S.card,marginBottom:14,background:"linear-gradient(135deg,#141e2e,#1a1430)"}}>
                  <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:16}}>Rata-rata Semua Waktu</div>
                  <div style={{display:"flex",justifyContent:"space-around",alignItems:"center",flexWrap:"wrap",gap:16}}>
                    <Ring pct={avgQuality||0} size={96} stroke={8} color={sleepLabel(avgQuality).color} label="Kualitas" sublabel={sleepLabel(avgQuality).label}/>
                    <Ring pct={avgRecovery||0} size={96} stroke={8} color={recoveryLabel(avgRecovery).color} label="Recovery" sublabel={recoveryLabel(avgRecovery).label}/>
                    <div style={{textAlign:"center"}}>
                      <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:26,fontWeight:700,color:"#8b5cf6"}}>{fmtDur(avgSleepMins)}</div>
                      <div style={{fontSize:11,color:"#64748b",marginTop:4}}>Rata-rata/malam</div>
                      <div style={{marginTop:8,padding:"5px 12px",background:"rgba(46,204,113,0.1)",border:"1px solid rgba(46,204,113,0.3)",borderRadius:20,fontSize:11,color:"#2ecc71"}}>{goodSleepDays} hari berkualitas</div>
                    </div>
                  </div>
                </div>
                <div style={{...S.card,marginBottom:14,borderLeft:`3px solid ${sleepLabel(avgQuality).color}`}}>
                  <div style={{fontSize:11,color:"#64748b",letterSpacing:1,textTransform:"uppercase",marginBottom:8}}>💡 Rekomendasi</div>
                  {avgQuality>=70?<p style={{margin:0,fontSize:13,color:"#9aa5b4",lineHeight:1.6}}>Pola tidurmu sudah bagus! Pertahankan jadwal tidur konsisten dan hindari layar 1 jam sebelum tidur untuk menjaga kualitas optimal.</p>:<p style={{margin:0,fontSize:13,color:"#9aa5b4",lineHeight:1.6}}>Kualitas tidurmu masih bisa ditingkatkan. Coba tidur sebelum jam 23.00, matikan gadget lebih awal, dan pastikan durasi 7–9 jam setiap malam.</p>}
                </div>
                <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:14,fontWeight:700,marginBottom:10}}>Riwayat Tidur</div>
                <div style={{display:"flex",flexDirection:"column",gap:10}}>
                  {[...sleepLogs].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(log=>{
                    const ql=sleepLabel(log.sleepQuality);const rl=recoveryLabel(log.recovery);
                    return(
                      <div key={log.id} style={{...S.card,borderLeft:`3px solid ${ql.color}`}}>
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                          <div style={{fontWeight:600,fontSize:13}}>{formatDate(log.date)}</div>
                          <div style={{fontSize:12,color:"#8b5cf6"}}>{log.bedtime} → {log.waketime}</div>
                        </div>
                        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                          {[["Durasi",fmtDur(log.sleepDuration),"#e8eaf0"],[`Kualitas`,`${log.sleepQuality}%`,ql.color],[`Recovery`,log.recovery!=null?`${log.recovery}%`:"–",rl.color]].map(([lb,vl,cl],i)=>(
                            <div key={i} style={{background:"#0f1830",borderRadius:10,padding:"9px",textAlign:"center"}}>
                              <div style={{fontSize:10,color:"#64748b",marginBottom:3}}>{lb}</div>
                              <div style={{fontWeight:700,fontSize:14,color:cl}}>{vl}</div>
                            </div>
                          ))}
                        </div>
                        <div style={{marginTop:10,display:"flex",flexDirection:"column",gap:5}}>
                          {[{label:"Kualitas",pct:log.sleepQuality||0,color:ql.color},{label:"Recovery",pct:log.recovery||0,color:rl.color}].map((bar,i)=>(
                            <div key={i}>
                              <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:"#64748b",marginBottom:2}}><span>{bar.label}</span><span style={{color:bar.color}}>{bar.pct}%</span></div>
                              <div style={{height:4,background:"#0f1830",borderRadius:99}}><div style={{height:"100%",width:`${bar.pct}%`,background:bar.color,borderRadius:99}}/></div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ):(
              <div style={{textAlign:"center",padding:48,color:"#64748b"}}>
                <div style={{fontSize:52}}>😴</div>
                <div style={{marginTop:12,fontSize:15}}>Belum ada data tidur.</div>
                <button onClick={()=>setTab("log")} style={{marginTop:16,padding:"10px 22px",background:"linear-gradient(135deg,#3a86ff,#8b5cf6)",color:"#fff",border:"none",borderRadius:50,fontWeight:600,cursor:"pointer"}}>Tambah Log ✏️</button>
              </div>
            )}
          </div>
        )}

        {/* ── TODO ── */}
        {tab==="todo"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
              <div style={S.sectionTitle}>✅ To-Do Harian</div>
              <div style={{fontSize:13,color:"#2ecc71",fontWeight:600,marginBottom:16}}>{todayDone}/{allTodos.length}</div>
            </div>
            <div style={{...S.card,marginBottom:14}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:8,fontSize:13,fontWeight:600}}><span>Progress</span><span style={{color:todayPct===100?"#2ecc71":"#f4c542"}}>{todayPct}%</span></div>
              <div style={{height:8,background:"#0f1830",borderRadius:99,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${todayPct}%`,background:todayPct===100?"linear-gradient(90deg,#2ecc71,#00d2ff)":"linear-gradient(90deg,#f4c542,#ff8c42)",borderRadius:99,transition:"width 0.4s"}}/>
              </div>
              {todayPct===100&&<div style={{marginTop:8,textAlign:"center",color:"#2ecc71",fontWeight:700,fontSize:14}}>🎉 Semua selesai!</div>}
            </div>
            {["pagi","siang","olahraga","malam"].map(cat=>{
              const items=allTodos.filter(t=>t.category===cat);
              const m=CATEGORY_META[cat];
              const doneCnt=items.filter(t=>todayCheckedSet.has(t.id)).length;
              return(
                <div key={cat} style={{marginBottom:14}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
                    <div style={{fontWeight:700,fontSize:13,color:m.color}}>{m.label}</div>
                    <div style={{fontSize:11,color:"#64748b",background:"#0f1830",padding:"2px 8px",borderRadius:20}}>{doneCnt}/{items.length}</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:6}}>
                    {items.map(todo=>{
                      const done=todayCheckedSet.has(todo.id);
                      const isCustom=customTodos.some(c=>c.id===todo.id);
                      return(
                        <div key={todo.id} onClick={()=>toggleTodo(todo.id)} style={{display:"flex",alignItems:"center",gap:10,background:done?m.bg:"#111827",border:`1px solid ${done?m.color+"50":"#1e293b"}`,borderRadius:12,padding:"11px 13px",cursor:"pointer",transition:"all 0.2s",userSelect:"none"}}>
                          <div style={{width:20,height:20,borderRadius:6,border:`2px solid ${done?m.color:"#2a3550"}`,background:done?m.color:"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                            {done&&<span style={{color:"#0f1117",fontSize:11,fontWeight:900}}>✓</span>}
                          </div>
                          <span style={{fontSize:16}}>{todo.icon}</span>
                          <span style={{fontSize:13,flex:1,color:done?"#64748b":"#e8eaf0",textDecoration:done?"line-through":"none"}}>{todo.text}</span>
                          {isCustom&&<button onClick={e=>{e.stopPropagation();setCustomTodos(p=>p.filter(t=>t.id!==todo.id));}} style={{background:"none",border:"none",color:"#64748b",cursor:"pointer",fontSize:13,padding:"2px 5px"}}>✕</button>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <div style={{...S.card}}>
              <div style={{fontWeight:600,fontSize:13,marginBottom:10,color:"#9aa5b4"}}>+ Tambah To-Do</div>
              <div style={{display:"flex",gap:6,marginBottom:10}}>
                {["pagi","siang","olahraga","malam"].map(cat=>(
                  <button key={cat} onClick={()=>setNewTodoCat(cat)} style={{flex:1,padding:"6px 3px",borderRadius:9,border:`1px solid ${newTodoCat===cat?CATEGORY_META[cat].color:"#1e293b"}`,background:newTodoCat===cat?CATEGORY_META[cat].bg:"transparent",color:newTodoCat===cat?CATEGORY_META[cat].color:"#64748b",fontSize:10,fontWeight:600,cursor:"pointer"}}>{cat}</button>
                ))}
              </div>
              <div style={{display:"flex",gap:8}}>
                <input value={newTodoText} onChange={e=>setNewTodoText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addCustomTodo()} placeholder="Tulis aktivitas kamu..." style={{flex:1,...S.input}}/>
                <button onClick={addCustomTodo} style={{padding:"11px 16px",background:"linear-gradient(135deg,#3a86ff,#8b5cf6)",color:"#fff",border:"none",borderRadius:12,fontWeight:700,cursor:"pointer",fontSize:18}}>+</button>
              </div>
            </div>
            {todoHistory.length>0&&(
              <div style={{...S.card,marginTop:12}}>
                <div style={{fontSize:11,color:"#64748b",letterSpacing:2,textTransform:"uppercase",marginBottom:10}}>Hari To-Do Selesai 100% 🏆</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
                  {todoHistory.filter(d=>d.allDone).map(d=>(
                    <div key={d.date} style={{padding:"4px 11px",background:"rgba(46,204,113,0.1)",border:"1px solid rgba(46,204,113,0.3)",borderRadius:50,fontSize:12,color:"#2ecc71"}}>✓ {formatDate(d.date)}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── LOG ── */}
        {tab==="log"&&(
          <div style={S.card}>
            <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:18,fontWeight:700,marginBottom:18}}>✏️ Tambah Log Harian</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              {[["📅 Tanggal","date","date"],["⚖️ Berat (kg)","weight","number"],["🍽️ Kalori (kal)","calories","number"],["💧 Air Minum (L)","water","number"]].map(([lb,k,tp])=>(
                <div key={k}>
                  <label style={S.label}>{lb}</label>
                  <input type={tp} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} placeholder={k==="weight"?`${currentWeight}`:k==="calories"?"misal: 2000":k==="water"?"misal: 2.5":""} style={S.input}/>
                </div>
              ))}
            </div>

            {/* Sleep */}
            <div style={{marginTop:16,padding:"14px",background:"linear-gradient(135deg,#0f1520,#141028)",border:"1px solid #2a1e4a",borderRadius:14}}>
              <div style={{fontSize:11,color:"#8b5cf6",letterSpacing:2,textTransform:"uppercase",marginBottom:12,fontWeight:600}}>🌙 Data Tidur</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <div><label style={{...S.label,color:"#8b5cf6"}}>😴 Jam Tidur</label><input type="time" value={form.bedtime} onChange={e=>setForm({...form,bedtime:e.target.value})} style={{...S.input,borderColor:"#2a1e4a"}}/></div>
                <div><label style={{...S.label,color:"#8b5cf6"}}>☀️ Jam Bangun</label><input type="time" value={form.waketime} onChange={e=>setForm({...form,waketime:e.target.value})} style={{...S.input,borderColor:"#2a1e4a"}}/></div>
              </div>
              {form.bedtime&&form.waketime&&(()=>{
                const dur=calcSleepDuration(form.bedtime,form.waketime);
                const qual=sleepQuality(dur,form.bedtime);
                const rec=recoveryScore(qual,parseInt(form.calories)||0,parseFloat(form.water)||0,!!exType);
                const ql=sleepLabel(qual);const rl=recoveryLabel(rec);
                return(
                  <div style={{marginTop:12,display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                    {[["Durasi",fmtDur(dur),"#8b5cf6"],[`Kualitas ${qual}%`,ql.label,ql.color],[`Recovery ${rec}%`,rl.label,rl.color]].map(([vl,lb,cl],i)=>(
                      <div key={i} style={{background:"#0f1830",borderRadius:10,padding:"9px",textAlign:"center"}}>
                        <div style={{fontWeight:700,fontSize:13,color:cl}}>{vl}</div>
                        <div style={{fontSize:10,color:cl,marginTop:2}}>{lb}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Exercise selection */}
            <div style={{marginTop:16,padding:"14px",background:"linear-gradient(135deg,#0f1e14,#0a1a10)",border:"1px solid #2ecc7130",borderRadius:14}}>
              <div style={{fontSize:11,color:"#2ecc71",letterSpacing:2,textTransform:"uppercase",marginBottom:12,fontWeight:600}}>🏃 Olahraga Hari Ini</div>
              <div style={{display:"flex",gap:8,marginBottom:12}}>
                {[["jogging","🏃 Jogging"],["home","🏠 Home WO"],["both","💪 Keduanya"],["none","❌ Tidak"]].map(([val,lbl])=>(
                  <button key={val} onClick={()=>setExType(val==="none"?null:val)} style={{flex:1,padding:"9px 4px",borderRadius:10,border:`1px solid ${exType===val||(val==="none"&&!exType)?"#2ecc71":"#1e293b"}`,background:exType===val||(val==="none"&&!exType)?"rgba(46,204,113,0.15)":"transparent",color:exType===val||(val==="none"&&!exType)?"#2ecc71":"#64748b",fontSize:11,fontWeight:600,cursor:"pointer"}}>{lbl}</button>
                ))}
              </div>
              {exType&&(
                <>
                  <div style={{marginBottom:10}}>
                    <label style={{...S.label,color:"#2ecc71"}}>⏰ Jam Olahraga</label>
                    <input type="time" value={exTime} onChange={e=>setExTime(e.target.value)} style={{...S.input,borderColor:"#2ecc7130"}}/>
                  </div>
                  {(exType==="jogging"||exType==="both")&&(
                    <div style={{padding:"10px 12px",background:"rgba(46,204,113,0.08)",borderRadius:10,marginBottom:8}}>
                      <div style={{fontSize:11,color:"#2ecc71",marginBottom:4,fontWeight:600}}>Sesi Jogging: {currentJogSess.label}</div>
                      <div style={{fontSize:11,color:"#64748b"}}>~{currentJogSess.totalMins} menit • Minggu {currentJogSess.week}</div>
                    </div>
                  )}
                  <div>
                    <label style={S.label}>📝 Catatan Olahraga</label>
                    <input value={exNotes} onChange={e=>setExNotes(e.target.value)} placeholder="Perasaan, PR, notes..." style={S.input}/>
                  </div>
                </>
              )}
            </div>

            <div style={{marginTop:12}}>
              <label style={S.label}>📝 Catatan Umum</label>
              <textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Mood hari ini, makanan spesial, dll..." rows={2} style={{...S.input,resize:"none"}}/>
            </div>
            <button onClick={handleSubmit} style={{marginTop:16,width:"100%",padding:"13px",background:"linear-gradient(135deg,#3a86ff,#8b5cf6)",color:"#fff",border:"none",borderRadius:14,fontWeight:700,fontSize:15,cursor:"pointer"}}>
              Simpan Log ✅
            </button>
          </div>
        )}

        {/* ── HISTORY ── */}
        {tab==="history"&&(
          <div>
            <div style={S.sectionTitle}>📅 Riwayat Log</div>
            {sortedLogs.length===0
              ?<div style={{textAlign:"center",padding:40,color:"#64748b"}}><div style={{fontSize:48}}>📭</div><div style={{marginTop:10}}>Belum ada riwayat</div></div>
              :<div style={{display:"flex",flexDirection:"column",gap:10}}>
                {sortedLogs.map(log=>(
                  <div key={log.id} style={S.card}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                      <div style={{fontWeight:600,color:"#3a86ff",fontSize:14}}>{formatDate(log.date)}</div>
                      <div style={{display:"flex",alignItems:"center",gap:10}}>
                        <span style={{fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:17}}>{log.weight} kg</span>
                        <button onClick={()=>deleteLog(log.id)} style={{background:"#1e293b",border:"none",color:"#64748b",width:25,height:25,borderRadius:7,cursor:"pointer",fontSize:11}}>✕</button>
                      </div>
                    </div>
                    <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                      <span style={{padding:"3px 9px",background:"#0f1830",borderRadius:8,fontSize:11}}>🍽️ {log.calories} kal</span>
                      <span style={{padding:"3px 9px",background:"#0f1830",borderRadius:8,fontSize:11}}>💧 {log.water}L</span>
                      {log.exerciseType&&<span style={{padding:"3px 9px",background:"rgba(46,204,113,0.1)",border:"1px solid rgba(46,204,113,0.2)",borderRadius:8,fontSize:11,color:"#2ecc71"}}>{log.exerciseType==="jogging"?"🏃 Jogging":log.exerciseType==="home"?"🏠 Home WO":"💪 Keduanya"}</span>}
                      {log.sleepDuration&&<span style={{padding:"3px 9px",background:"rgba(139,92,246,0.1)",border:"1px solid rgba(139,92,246,0.2)",borderRadius:8,fontSize:11,color:"#8b5cf6"}}>😴 {fmtDur(log.sleepDuration)}</span>}
                      {log.sleepQuality!=null&&<span style={{padding:"3px 9px",background:"rgba(139,92,246,0.1)",border:"1px solid rgba(139,92,246,0.2)",borderRadius:8,fontSize:11,color:sleepLabel(log.sleepQuality).color}}>💤 {log.sleepQuality}%</span>}
                    </div>
                    {log.notes&&<div style={{marginTop:8,fontSize:12,color:"#64748b",fontStyle:"italic"}}>📝 {log.notes}</div>}
                  </div>
                ))}
              </div>
            }
          </div>
        )}

        {/* ── PROGRESS ── */}
        {tab==="progress"&&(
          <div>
            <div style={S.sectionTitle}>📊 Progress Bulan Ini</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:18}}>
              {[
                {icon:"📅",label:"Total Log",val:thisMonth.length,unit:"hari",color:"#3a86ff"},
                {icon:"🥗",label:"Kalori Ideal",val:healthDays,unit:"hari",color:"#2ecc71"},
                {icon:"💧",label:"Hidrasi ≥2L",val:hydDays,unit:"hari",color:"#00d2ff"},
                {icon:"🏃",label:"Sesi Olahraga",val:exDays,unit:"sesi",color:"#f4c542"},
                {icon:"🌙",label:"Tidur Berkualitas",val:goodSleepDays,unit:"hari",color:"#8b5cf6"},
                {icon:"✅",label:"To-Do Selesai",val:todoHistory.filter(d=>d.allDone).length,unit:"hari",color:"#2ecc71"},
              ].map((s,i)=>(
                <div key={i} style={{...S.card,padding:"14px"}}>
                  <div style={{fontSize:18,marginBottom:5}}>{s.icon}</div>
                  <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:24,fontWeight:700,color:s.color}}>{s.val}<span style={{fontSize:11,color:"#64748b",fontWeight:400}}>{s.unit}</span></div>
                  <div style={{fontSize:11,color:"#64748b",marginTop:3}}>{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Space Grotesk',sans-serif",fontSize:15,fontWeight:700,marginBottom:10}}>🏅 Achievements</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {BADGES.map(badge=>{
                const unlocked=badge.condition(logs,currentWeight,TARGET_WEIGHT,START_WEIGHT,todoHistory);
                return(
                  <div key={badge.id} style={{background:unlocked?"linear-gradient(135deg,#1e2a3a,#2a1e3a)":"#111827",border:`1px solid ${unlocked?"#f4c542":"#1e293b"}`,borderRadius:14,padding:"12px",opacity:unlocked?1:0.5}}>
                    <div style={{fontSize:24,marginBottom:5}}>{unlocked?badge.icon:"🔒"}</div>
                    <div style={{fontWeight:700,fontSize:12,color:unlocked?"#f4c542":"#64748b",marginBottom:2}}>{badge.name}</div>
                    <div style={{fontSize:10,color:"#64748b"}}>{badge.desc}</div>
                    {unlocked&&<div style={{marginTop:5,fontSize:9,color:"#2ecc71",fontWeight:600}}>✓ UNLOCKED</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
        input[type=number]::-webkit-outer-spin-button,input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
        input[type=time]::-webkit-calendar-picker-indicator,input[type=date]::-webkit-calendar-picker-indicator{filter:invert(0.4)}
        *{-webkit-tap-highlight-color:transparent}
        ::-webkit-scrollbar{width:6px}::-webkit-scrollbar-track{background:#0f1117}::-webkit-scrollbar-thumb{background:#1e293b;border-radius:3px}
      `}</style>
    </div>
  );
}
