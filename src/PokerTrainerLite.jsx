import React, { useEffect, useState } from "react";

const RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
const SUITS = ["♠", "♥", "♦", "♣"];
const RANK_VAL = { A: 14, K: 13, Q: 12, J: 11, T: 10, 9: 9, 8: 8, 7: 7, 6: 6, 5: 5, 4: 4, 3: 3, 2: 2 };

function makeDeck() {
    const d = []; for (const r of RANKS) { for (const s of SUITS) { d.push(r + s); } }
    return d;
}
function draw(deck, n) {
    const out = []; const pool = [...deck];
    for (let i = 0; i < n; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        out.push(pool[idx]); pool.splice(idx, 1);
    }
    return { cards: out, deck: pool };
}
function parse(c) { return { r: c[0], s: c[1] }; }
const rv = r => RANK_VAL[r];

function boardTexture(flops) {
    const ps = flops.map(parse);
    const ranks = ps.map(p => p.r);
    const suits = ps.map(p => p.s);
    const isPaired = new Set(ranks).size < ranks.length;
    const suitSet = new Set(suits);
    const mono = suitSet.size === 1;
    const twoTone = suitSet.size === 2;
    const sorted = ranks.map(rv).sort((a, b) => b - a);
    const connected = (sorted[0] - sorted[2] <= 4);

    let label = "Dry";
    if (mono) label = "Wet";
    else if (twoTone && connected) label = "Wet";
    else if (twoTone || isPaired) label = "Semi";
    return { mono, twoTone, connected, isPaired, label };
}

function simpleFeatures(hand, flops) {
    const [h1, h2] = hand.map(parse);
    const ps = flops.map(parse);
    const ranksOnBoard = ps.map(p => p.r);
    const suitsOnBoard = ps.map(p => p.s);

    const pair = ranksOnBoard.includes(h1.r) || ranksOnBoard.includes(h2.r);
    const overcards = [h1, h2].filter(h => !ranksOnBoard.includes(h.r) && rv(h.r) > Math.max(...ranksOnBoard.map(rv))).length;
    const bdfd = suitsOnBoard.includes(h1.s) || suitsOnBoard.includes(h2.s);

    const gsOrBDSD = (() => {
        const all = [...ranksOnBoard, h1.r, h2.r].map(rv).sort((a, b) => a - b);
        let streak = 1, best = 1;
        for (let i = 1; i < all.length; i++) {
            if (all[i] === all[i - 1] + 1) { streak++; best = Math.max(best, streak); }
            else if (all[i] !== all[i - 1]) { streak = 1; }
        }
        return best >= 4;
    })();

    return { pair, overcards, bdfd, gsOrBDSD };
}

function feedbackFor(action, hand, flops) {
    const tex = boardTexture(flops);
    const f = simpleFeatures(hand, flops);

    const notes = [];
    let grade = "Marginal";
    let evHint = 0;

    if (action === "bet") {
        if (tex.label === "Dry" && (f.overcards >= 1 || f.pair || f.bdfd)) { grade = "Excellent"; evHint = +0.8; }
        else if (tex.label === "Semi" && (f.pair || f.overcards >= 1 || f.gsOrBDSD)) { grade = "Good"; evHint = +0.4; }
        else if (tex.label === "Wet" && !f.pair && !f.gsOrBDSD && !f.bdfd) { grade = "Bad"; evHint = -0.6; }
        else { grade = "Marginal"; evHint = +0.1; }

        notes.push("C-bet 33% ใช้ได้ดีบนบอร์ดแห้ง โดยเฉพาะมี overcard/backdoor");
        if (tex.mono) notes.push("บอร์ดสีเดียว → ระวังโดน check-raise");
        if (f.pair) notes.push("ติดคู่ → value บาง ๆ + deny equity ได้");
        if (f.overcards >= 1 && !f.pair) notes.push("ไม่มีคู่แต่มี overcard → บลัฟเล็กพอได้");
    }
    if (action === "check") {
        if (tex.label === "Wet" && !f.pair && !f.gsOrBDSD) { grade = "Good"; evHint = +0.3; notes.push("บอร์ดลื่นไหล → check back เพื่อ realize equity"); }
        else if (f.pair) { grade = "Marginal"; evHint = -0.1; notes.push("มีคู่ต่ำ/กลาง อาจ bet เล็กเพื่อ protection ก็ได้"); }
        else { grade = "Marginal"; evHint = 0; notes.push("ขึ้นกับคู่ต่อสู้ ถ้าโดน bet เล็กอาจ call ได้ถ้ามี backdoor"); }
    }

    const t = [];
    if (tex.mono) t.push("Mono-suit"); else if (tex.twoTone) t.push("Two-tone"); else t.push("Rainbow");
    if (tex.connected) t.push("Connected"); if (tex.isPaired) t.push("Paired");

    return {
        grade,
        evHint,
        rationale: [
            `Board: ${t.join(" • ")} (${tex.label})`,
            ...notes
        ]
    };
}

function SuitIcon({ s, size = 18 }) {
    const isRed = s === "♥" || s === "♦";
    return (
        <span style={{ fontSize: size, lineHeight: 1, color: isRed ? "#dc2626" : "#111827" }}>
            {s}
        </span>
    );
}
function CardView({ c }) {
    if (!c) return null;
    const r = c[0];
    const s = c[1];
    const isRed = s === "♥" || s === "♦";

    return (
        <div
            style={{
                width: 70, height: 100, borderRadius: 12,
                background: "linear-gradient(180deg,#fff, #f4f4f5)",
                boxShadow: "0 6px 16px rgba(0,0,0,.12)",
                border: "1px solid #e5e7eb",
                display: "flex", position: "relative", overflow: "hidden",
            }}
            title={c}
        >
            <div style={{ padding: 8, color: isRed ? "#dc2626" : "#111827" }}>
                <div style={{ fontWeight: 800, fontSize: 18 }}>{r}</div>
                <SuitIcon s={s} size={16} />
            </div>
            <div style={{ position: "absolute", right: 6, bottom: 6, opacity: .15 }}>
                <SuitIcon s={s} size={48} />
            </div>
        </div>
    );
}

function Pill({ children }) {
    return (
        <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: .4, textTransform: "uppercase", color: "#475569" }}>
            {children}
        </div>
    );
}

export default function PokerTrainerLite() {
    const [hero, setHero] = useState([]);
    const [flop, setFlop] = useState([]);
    const [fb, setFb] = useState(null);
    const [started, setStarted] = useState(false);

    const startSpot = () => {
        const deck = makeDeck();
        const d1 = draw(deck, 2);
        const d2 = draw(d1.deck, 3);
        setHero(d1.cards); setFlop(d2.cards); setFb(null); setStarted(true);
    };

    const onAct = (act) => {
        if (hero.length < 2 || flop.length < 3) return;
        const res = feedbackFor(act, hero, flop);
        setFb(res);
    };

    useEffect(() => { startSpot(); }, []);

    return (
        <div
            style={{
                minHeight: "100vh",
                background: "radial-gradient(circle at 50% -10%, #2ecc71 0%, #137a3d 60%, #0f5132 100%)",
                padding: "32px"
            }}
        >
            <div
                style={{
                    maxWidth: 920, margin: "0 auto", padding: "24px 24px 28px",
                    borderRadius: 24,
                    background: "linear-gradient(180deg, rgba(255,255,255,.9), rgba(255,255,255,.85))",
                    boxShadow: "0 18px 50px rgba(0,0,0,.25), inset 0 0 0 2px rgba(255,255,255,.35)"
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
                    <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: .2, color: "#1e293b" }}>
                        Poker Trainer Lite
                    </h1>
                    <button
                        onClick={startSpot}
                        style={{
                            borderRadius: 9999, padding: "10px 14px", fontWeight: 700,
                            background: "#111827", color: "#fff", boxShadow: "0 8px 20px rgba(0,0,0,.25)",
                            border: "none", cursor: "pointer"
                        }}
                    >
                        {started ? "สปอตใหม่" : "เริ่มฝึก"}
                    </button>
                </div>

                {/* Cards */}
                <div style={{ display: "grid", gap: 18, marginTop: 16 }}>
                    <div>
                        <Pill>Hero</Pill>
                        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                            {hero.map((c, i) => (<CardView key={i} c={c} />))}
                        </div>
                    </div>

                    <div>
                        <Pill>Flop</Pill>
                        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                            {flop.map((c, i) => (<CardView key={i} c={c} />))}
                        </div>
                    </div>
                </div>

                {/* Actions */}
                <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 18 }}>
                    <button
                        onClick={() => onAct("check")}
                        style={{
                            borderRadius: 9999,
                            padding: "10px 18px",
                            fontWeight: 700,
                            background: "#f3f4f6",       // เทาอ่อนแทนขาว
                            color: "#111827",            // ตัวหนังสือเข้ม
                            border: "1px solid #d1d5db", // ขอบเข้มขึ้น
                            boxShadow: "0 6px 18px rgba(0,0,0,.08)",
                            cursor: "pointer"
                        }}
                    >
                        Check
                    </button>

                    <button
                        onClick={() => onAct("bet")}
                        style={{
                            borderRadius: 9999, padding: "10px 18px", fontWeight: 800,
                            background: "#16a34a", color: "#fff", border: "1px solid #15803d",
                            boxShadow: "0 10px 24px rgba(22,163,74,.35)", cursor: "pointer"
                        }}
                    >
                        Bet 33%
                    </button>
                </div>

                {/* Feedback */}
                {fb && (
                    <div
                        style={{
                            marginTop: 18,
                            borderRadius: 18,
                            background: "#f9fafb",
                            border: "1px solid #d1d5db",
                            padding: "16px",
                            boxShadow: "0 10px 28px rgba(0,0,0,.08)"
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 14, color: "#111827", fontWeight: 600 }}>Feedback</span>
                            <span
                                style={{
                                    fontSize: 12, padding: "4px 8px", borderRadius: 9999, border: "1px solid",
                                    background:
                                        fb.grade === 'Excellent' ? '#dcfce7' :
                                            fb.grade === 'Good' ? '#e7f8ee' :
                                                fb.grade === 'Marginal' ? '#fff7ed' : '#fee2e2',
                                    borderColor:
                                        fb.grade === 'Excellent' ? '#86efac' :
                                            fb.grade === 'Good' ? '#86efac' :
                                                fb.grade === 'Marginal' ? '#fdba74' : '#fca5a5',
                                    color:
                                        fb.grade === 'Excellent' ? '#065f46' :
                                            fb.grade === 'Good' ? '#065f46' :
                                                fb.grade === 'Marginal' ? '#9a3412' : '#991b1b',
                                    fontWeight: 700
                                }}
                            >
                                {fb.grade}
                            </span>
                            <span style={{ marginLeft: "auto", fontSize: 12, color: "#111827" }}>
                                EV hint: {fb.evHint > 0 ? `+${fb.evHint.toFixed(1)}` : fb.evHint.toFixed(1)} bb
                            </span>
                        </div>
                        <ul style={{ marginTop: 8, paddingLeft: 20, lineHeight: 1.75, fontSize: 14, color: "#111827" }}>
                            {fb.rationale.map((t, i) => (<li key={i}>{t}</li>))}
                        </ul>
                        <div style={{ marginTop: 10 }}>
                            <button
                                onClick={startSpot}
                                style={{
                                    borderRadius: 12, padding: "8px 12px",
                                    background: "#111827", color: "#fff", border: "none",
                                    fontSize: 13, fontWeight: 700, cursor: "pointer",
                                    boxShadow: "0 8px 18px rgba(0,0,0,.2)"
                                }}
                            >
                                สปอตถัดไป →
                            </button>
                        </div>
                    </div>
                )}

                {/* Quick tips */}
                <div
                    style={{
                        marginTop: 14, borderRadius: 16, background: "#ffffff",
                        border: "1px solid #e5e7eb", padding: "14px"
                    }}
                >
                    <div style={{ fontWeight: 700, marginBottom: 6, color: "#374151" }}>ทิปส์เร็ว</div>
                    <ul style={{ paddingLeft: 20, lineHeight: 1.8, color: "#374151" }}>
                        <li><b>Dry (Rainbow / ไม่ลื่น)</b> → c-bet เล็ก ๆ บ่อยขึ้น โดยเฉพาะมี overcard/backdoor</li>
                        <li><b>Wet (Mono/Two-tone & ลื่น)</b> → ระวังโดน check-raise, ถ้าไม่มี equity มากให้เช็ค</li>
                        <li><b>มี Pair บนบอร์ด</b> → value บาง ๆ + protection</li>
                        <li><b>ไม่มีคู่แต่มี Overcard</b> → บลัฟเล็กได้ถ้าบอร์ดแห้ง</li>
                    </ul>
                    <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                        * โปรโตไทป์เพื่อการฝึกพื้นฐานเท่านั้น — ไม่ใช่คำแนะนำการเดิมพันจริง
                    </div>
                </div>

                {/* Footer watermark */}
                <div style={{
                    marginTop: 24,
                    textAlign: "center",
                    fontSize: 12,
                    color: "#6b7280",
                    fontWeight: 600,
                    letterSpacing: 1
                }}>
                    LEKCHINSOD STUDIO
                </div>
            </div>
        </div>
    );
}
