// src/PokerTrainerLite.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import OnlineRoom from "./OnlineRoom.jsx";

/* =========================
   CONFIG
========================= */
const DECISION_SECONDS = 15;   // เวลาต่อข้อ
const TOTAL_ROUNDS     = 15;   // จำนวนข้อต่อเซสชัน

/* =========================
   CARD / BOARD HELPERS
========================= */
const RANKS = ["A","K","Q","J","T","9","8","7","6","5","4","3","2"];
const SUITS = ["♠","♥","♦","♣"];
const RANK_VAL = {A:14,K:13,Q:12,J:11,T:10,9:9,8:8,7:7,6:6,5:5,4:4,3:3,2:2};
const rv = r => RANK_VAL[r] ?? 0;
const parse = c => ({ r: c?.[0], s: c?.[1] });

const makeDeck = ()=>{
  const d=[];
  for(const r of RANKS) for(const s of SUITS) d.push(r+s);
  return d;
};
function draw(deck, n){
  const pool=[...deck];
  const out=[];
  for(let i=0;i<n;i++){
    const idx = Math.floor(Math.random()*pool.length);
    out.push(pool[idx]);
    pool.splice(idx,1);
  }
  return { cards: out, deck: pool };
}

function boardTexture(cards){
  if(!cards || cards.length===0) return {mono:false,twoTone:false,connected:false,isPaired:false,label:"Dry"};
  const ps = cards.map(parse);
  const rs = ps.map(p=>p.r);
  const ss = ps.map(p=>p.s);
  const isPaired = new Set(rs).size < rs.length;
  const suitSet = new Set(ss);
  const mono = suitSet.size === 1;
  const twoTone = suitSet.size === 2;
  const vals = rs.map(rv).sort((a,b)=>b-a);
  const connected = vals.length>=2 ? vals[0]-vals[vals.length-1] <= 4 : false;
  let label = "Dry";
  if (mono) label = "Wet";
  else if (twoTone && connected) label = "Wet";
  else if (twoTone || isPaired) label = "Semi";
  return {mono,twoTone,connected,isPaired,label};
}

function simpleFeatures(hand, board){
  if(!hand?.length || !board?.length) return {pair:false,overcards:0,bdfd:false,gs:false,fd4:false};
  const [h1,h2] = hand.map(parse);
  const rsB = board.map(c=>c[0]);
  const ssB = board.map(c=>c[1]);
  const pair = rsB.includes(h1.r) || rsB.includes(h2.r);
  const bMax = Math.max(...rsB.map(rv));
  const overcards = [h1,h2].filter(h => !rsB.includes(h.r) && rv(h.r) > bMax).length;
  const same1 = ssB.filter(s=>s===h1.s).length;
  const same2 = ssB.filter(s=>s===h2.s).length;
  const fd4 = (same1>=2 && h1.s===h2.s) || same1>=3 || same2>=3;
  const bdfd = ssB.includes(h1.s) || ssB.includes(h2.s);
  const all = [...rsB, h1.r, h2.r].map(rv).filter(Boolean).sort((a,b)=>a-b);
  let streak=1, best=1;
  for(let i=1;i<all.length;i++){
    if(all[i]===all[i-1]+1){streak++; best=Math.max(best,streak);}
    else if(all[i]!==all[i-1]) streak=1;
  }
  const gs = best>=4;
  return {pair,overcards,bdfd,gs,fd4};
}

/* =========================
   FEEDBACK ENGINE (ย่อ)
   - ปรับด้วยโปรไฟล์คู่ต่อสู้เล็กน้อย
========================= */
const VILLAIN = {
  nit:   { name:"Nit",   aggro:-0.2 }, // ระวังมาก
  reg:   { name:"Reg",   aggro: 0.0 }, // ปกติ
  whale: { name:"Whale", aggro:+0.2 }, // คอล/หลวม
};

function feedbackFor(street, action, hand, board, villainKey="reg"){
  const tex = boardTexture(board);
  const f = simpleFeatures(hand, board);
  const vBias = VILLAIN[villainKey]?.aggro ?? 0;

  const isBet = action!=="check";
  const betPct = isBet ? parseInt(action.replace("bet",""),10)/100 : 0;

  let grade="Marginal", ev=0;

  if(street==="FLOP"){
    if(isBet){
      const small = betPct<=0.33, mid=betPct>0.33 && betPct<0.66, big=betPct>=0.66;
      if(tex.label==="Dry" && (f.overcards>=1 || f.pair || f.bdfd) && small){grade="Excellent"; ev=+0.9;}
      else if(tex.label==="Semi" && (f.pair || f.overcards>=1 || f.gs) && (small||mid)){grade="Good"; ev=+0.5;}
      else if(tex.label==="Wet" && big && (f.pair||f.gs||f.fd4)){grade="Good"; ev=+0.4;}
      else if(tex.label==="Wet" && !f.pair && !f.gs && !f.bdfd){grade="Bad"; ev=-0.6;}
      else { grade="Marginal"; ev=+0.1; }
    } else {
      if(tex.label==="Wet" && !f.pair && !f.gs){grade="Good"; ev=+0.3;}
      else if(f.pair){grade="Marginal"; ev=-0.05;}
      else { grade="Marginal"; ev=0; }
    }
  } else if(street==="TURN"){
    if(isBet){
      const big = betPct>=0.66;
      if((f.fd4||f.gs) && big){grade="Good"; ev=+0.4;}
      else if(f.pair && (betPct>=0.5)){grade="Marginal"; ev=+0.15;}
      else {grade="Marginal"; ev=0;}
    } else {
      if(tex.label==="Wet" && !f.pair){grade="Good"; ev=+0.2;}
      else {grade="Marginal"; ev=0;}
    }
  } else if(street==="RIVER"){
    if(isBet){
      if(f.pair){grade="Excellent"; ev=+0.6;} else {grade="Bad"; ev=-0.6;}
    } else {
      grade="Good"; ev=+0.2;
    }
  }

  // villain bias (เชิงนโยบายง่าย ๆ)
  ev += vBias * (isBet ? +0.1 : -0.05);

  return {grade, ev, tex, f};
}

/* =========================
   UI HELPERS
========================= */
const H = ({children}) => <div style={{fontSize:12,color:"#64748b",fontWeight:700,marginBottom:4}}>{children}</div>;
const Pill = ({children,soft}) => (
  <span style={{
    padding:"6px 10px", borderRadius:9999,
    background: soft ? "#eef2ff" : "#f8fafc", border:"1px solid #e5e7eb",
    fontSize:12, fontWeight:700
  }}>{children}</span>
);
const Card = ({c}) => (
  <div style={{
    width:56,height:78,borderRadius:12,display:"grid",placeItems:"center",
    background:"#fff", border:"1px solid #e5e7eb", boxShadow:"0 4px 16px rgba(0,0,0,.06)",
    fontWeight:900, fontSize:22
  }}>{c || ""}</div>
);

/* =========================
   MAIN COMPONENT
========================= */
export default function PokerTrainerLite(){
  /* ----- app stage ----- */
  const [stage, setStage] = useState("menu"); // menu | play | summary | online
  const [playerName, setPlayerName] = useState("");

  /* ----- options ----- */
  const [modeKey, setModeKey] = useState("basic"); // basic | gto | pro
  const [villainKey, setVillainKey] = useState("reg"); // nit | reg | whale

  const betSets = {
    basic: ["check","bet33"],
    gto:   ["check","bet25","bet33","bet66"],
    pro:   ["check","bet25","bet33","bet50","bet66","bet75","bet100"],
  };
  const actions = betSets[modeKey];

  /* ----- state for a session ----- */
  const [round, setRound] = useState(1);
  const [street, setStreet] = useState("FLOP"); // FLOP | TURN | RIVER
  const [deck, setDeck] = useState(()=>makeDeck());
  const [hero, setHero] = useState([]);
  const [allBoard, setAllBoard] = useState([]); // 5 ใบเต็ม
  const board = useMemo(()=>{
    if(street==="FLOP") return allBoard.slice(0,3);
    if(street==="TURN") return allBoard.slice(0,4);
    return allBoard.slice(0,5);
  }, [street, allBoard]);

  const [lastAction, setLastAction] = useState(null);
  const [counts, setCounts] = useState({Excellent:0,Good:0,Marginal:0,Bad:0,Timeout:0});
  const [timer, setTimer] = useState(DECISION_SECONDS);

  const timerRef = useRef(null);

  /* ----- start new spot/helpers ----- */
  const dealNew = ()=>{
    const d0 = makeDeck();
    const d1 = draw(d0, 2);
    const d2 = draw(d1.deck, 5);
    setDeck(d2.deck);
    setHero(d1.cards);
    setAllBoard(d2.cards);
    setStreet("FLOP");
    setLastAction(null);
    setTimer(DECISION_SECONDS);
  };

  const startSession = ()=>{
    setRound(1);
    setCounts({Excellent:0,Good:0,Marginal:0,Bad:0,Timeout:0});
    dealNew();
    setStage("play");
  };

  const nextStreetOrNextRound = ()=>{
    if(street==="FLOP")      setStreet("TURN");
    else if(street==="TURN") setStreet("RIVER");
    else {
      // จบรอบนี้ → ไปข้อถัดไป
      if(round >= TOTAL_ROUNDS){
        setStage("summary");
      }else{
        setRound(r=>r+1);
        dealNew();
      }
    }
    setTimer(DECISION_SECONDS);
    setLastAction(null);
  };

  /* ----- timer ----- */
  useEffect(()=>{
    if(stage!=="play") return;
    clearInterval(timerRef.current);
    timerRef.current = setInterval(()=> setTimer(t=>t-1), 1000);
    return ()=> clearInterval(timerRef.current);
  }, [stage, round, street]);

  useEffect(()=>{
    if(stage==="play" && timer<=0){
      // timeout = treat as check & count
      const fb = feedbackFor(street,"check",hero,board,villainKey);
      setCounts(c=>({...c, Timeout:c.Timeout+1, [fb.grade]: c[fb.grade]+1 }));
      setLastAction("timeout");
      setTimeout(nextStreetOrNextRound, 800);
    }
  }, [timer]); // eslint-disable-line

  /* ----- act ----- */
  const act = (a)=>{
    if(stage!=="play" || timer<=0) return;
    setLastAction(a);
    const fb = feedbackFor(street, a, hero, board, villainKey);
    setCounts(c=>({ ...c, [fb.grade]: c[fb.grade]+1 }));
    // ไปต่อหลังดีเลย์นิดหน่อย
    setTimeout(nextStreetOrNextRound, 650);
  };

  const progress = Math.round(((round-1)*3 + (street==="FLOP"?0:street==="TURN"?1:2)) / (TOTAL_ROUNDS*3) * 100);

  /* ----- renderers ----- */
  const renderMenu = ()=>(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <h2 style={{margin:0}}>Poker Trainer Lite</h2>
        <button
          onClick={()=>setStage("online")}
          style={{borderRadius:9999,padding:"10px 14px",background:"#111827",color:"#fff",border:"none",fontWeight:800}}
        >
          Online Room (Free)
        </button>
      </div>

      <div style={{marginTop:16,display:"grid",gap:12,maxWidth:520}}>
        <div>
          <H>ชื่อผู้เล่น</H>
          <input
            value={playerName}
            onChange={e=>setPlayerName(e.target.value.slice(0,24))}
            placeholder="ใส่ชื่อเรียก"
            style={{border:"1px solid #e5e7eb",borderRadius:10,padding:"10px 12px",width:"100%"}}
          />
        </div>

        <div>
          <H>โหมดการเล่น</H>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {["basic","gto","pro"].map(k=>(
              <button key={k}
                onClick={()=>setModeKey(k)}
                style={{
                  borderRadius:9999,padding:"8px 12px",fontWeight:800,
                  background: modeKey===k ? "#16a34a" : "#f1f5f9",
                  color: modeKey===k ? "#fff" : "#0f172a",
                  border:"1px solid #d1d5db"
                }}
              >
                {k.toUpperCase()}
              </button>
            ))}
          </div>
          <div style={{marginTop:6,color:"#64748b",fontSize:12}}>
            BASIC: Check/Bet 33% • GTO: เพิ่ม 25%/66% • PRO: เพิ่ม 50/75/100%
          </div>
        </div>

        <div>
          <H>โปรไฟล์คู่ต่อสู้</H>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {["nit","reg","whale"].map(k=>(
              <button key={k}
                onClick={()=>setVillainKey(k)}
                style={{
                  borderRadius:9999,padding:"8px 12px",fontWeight:800,
                  background: villainKey===k ? "#0ea5e9" : "#f1f5f9",
                  color: villainKey===k ? "#fff" : "#0f172a",
                  border:"1px solid #d1d5db"
                }}
              >
                {VILLAIN[k].name}
              </button>
            ))}
          </div>
        </div>

        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <button
            onClick={startSession}
            style={{borderRadius:12,padding:"10px 14px",background:"#16a34a",color:"#fff",border:"1px solid #15803d",fontWeight:900}}
          >
            เริ่มฝึก {TOTAL_ROUNDS} ข้อ
          </button>
          <Pill>เวลา/ข้อ: {DECISION_SECONDS}s</Pill>
        </div>
      </div>

      <div style={{marginTop:18}}>
        <H>คำอธิบายศัพท์เร็ว ๆ</H>
        <ul style={{marginTop:8,lineHeight:1.7}}>
          <li><b>Dry Board</b> (บอร์ดแห้ง): โอกาสเชื่อมต่อ/ฟลัชต่ำ → c-bet เล็กได้บ่อย</li>
          <li><b>Wet Board</b> (บอร์ดเปียก): มีดรอว์เยอะ → ระวัง โดน check-raise ง่าย</li>
          <li><b>Backdoor</b>: ดรอว์ 2 street (เช่น ต้องติดอีก 2 ใบถึงจะฟลัช)</li>
          <li><b>Overcard</b>: ไพ่บนมือสูงกว่าบอร์ด</li>
          <li><b>Street</b>: FLOP (3 ใบ) → TURN (เปิดใบที่ 4) → RIVER (ใบสุดท้าย)</li>
        </ul>
      </div>
    </div>
  );

  const renderPlay = ()=>(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
        <Pill>ผู้เล่น: <b>{playerName || "Player"}</b></Pill>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <Pill>รอบ {round}/{TOTAL_ROUNDS}</Pill>
          <Pill>Street: <b>{street}</b></Pill>
          <Pill soft>เวลา: <b>{timer}s</b></Pill>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{height:8,background:"#eef2ff",borderRadius:8,overflow:"hidden"}}>
        <div style={{height:"100%",width:`${progress}%`,background:"#16a34a"}}/>
      </div>

      {/* HERO & BOARD */}
      <div style={{marginTop:14,display:"grid",gap:16}}>
        <div>
          <H>HERO</H>
          <div style={{display:"flex",gap:10}}>
            <Card c={hero[0]} /><Card c={hero[1]} />
          </div>
        </div>
        <div>
          <H>BOARD</H>
          <div style={{display:"flex",gap:10}}>
            {board.map((c,i)=><Card key={i} c={c}/>)}
            {Array.from({length:5-board.length}).map((_,i)=>
              <div key={i} style={{width:56,height:78,borderRadius:12,border:"1px dashed #cbd5e1"}}/>
            )}
          </div>
        </div>
      </div>

      {/* ACTIONS */}
      <div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:16}}>
        {actions.map(a=>{
          const label = a==="check" ? "Check" : `Bet ${a.replace("bet","")}%`;
          const isBet = a!=="check";
        return (
          <button key={a} onClick={()=>act(a)}
            style={{
              borderRadius:9999,padding:"10px 14px",fontWeight:900,
              background: isBet ? "#16a34a" : "#f1f5f9",
              color: isBet ? "#fff" : "#0f172a",
              border:"1px solid #d1d5db", minWidth:110
            }}>
            {label}
          </button>
        )})}
      </div>

      {/* TIPS */}
      <div style={{marginTop:16,border:"1px solid #e5e7eb",borderRadius:14,padding:12,background:"#fff"}}>
        <H>ทิปไว</H>
        <ul style={{lineHeight:1.75,margin:0}}>
          <li><b>Dry</b> → c-bet เล็กบ่อย โดยเฉพาะมี overcard/backdoor</li>
          <li><b>Wet</b> → ระวังโดน check-raise ถ้าไม่มี equity</li>
          <li><b>Pair/Draw</b> → value บาง ๆ + protection</li>
          <li>อย่าลืม <b>Deny Equity</b> เมื่อบอร์ดเปิดดรอว์เยอะ</li>
        </ul>
      </div>
    </div>
  );

  const totalScore = counts.Excellent*3 + counts.Good*2 + counts.Marginal*1 + counts.Bad*0;

  const renderSummary = ()=>(
    <div>
      <h3>สรุปผล</h3>
      <div style={{display:"grid",gap:10,maxWidth:420}}>
        <Pill>Excellent: <b>{counts.Excellent}</b></Pill>
        <Pill>Good: <b>{counts.Good}</b></Pill>
        <Pill>Marginal: <b>{counts.Marginal}</b></Pill>
        <Pill>Bad: <b>{counts.Bad}</b></Pill>
        <Pill>Timeout: <b>{counts.Timeout}</b></Pill>
        <Pill soft>คะแนนรวม: <b>{totalScore}</b></Pill>
      </div>
      <div style={{marginTop:14,display:"flex",gap:8,flexWrap:"wrap"}}>
        <button onClick={startSession}
          style={{borderRadius:12,padding:"10px 14px",background:"#16a34a",color:"#fff",border:"1px solid #15803d",fontWeight:900}}>
          เล่นใหม่ {TOTAL_ROUNDS} ข้อ
        </button>
        <button onClick={()=>setStage("menu")}
          style={{borderRadius:12,padding:"10px 14px",background:"#f3f4f6",border:"1px solid #d1d5db",fontWeight:900}}>
          กลับเมนู
        </button>
      </div>
    </div>
  );

  /* ----- container ----- */
  return (
    <div style={{
      padding:18, maxWidth:980, margin:"0 auto",
      background:"linear-gradient(180deg,#eafaf1,#edf2f7)",
      border:"1px solid #e2e8f0", borderRadius:16
    }}>
      {stage==="menu"    && renderMenu()}
      {stage==="play"    && renderPlay()}
      {stage==="summary" && renderSummary()}
      {stage==="online"  && (
        <OnlineRoom
          onBack={()=>setStage("menu")}
          defaultName={playerName || "Player"}
          defaultVillain={villainKey}
          defaultMode={modeKey}
        />
      )}

      {/* footer */}
      <div style={{marginTop:24,textAlign:"center",fontSize:12,color:"#6b7280"}}>
        LEKCHINSOD STUDIO • โหมด {modeKey.toUpperCase()} • คู่ต่อสู้ {VILLAIN[villainKey].name}
      </div>
    </div>
  );
}
