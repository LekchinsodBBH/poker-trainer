import React, { useState, useEffect } from "react";
import { db } from "./firebaseConfig";
import { ref, set, onValue, push } from "firebase/database";

export default function OnlineRoom({ onBack }) {
  const [roomCode, setRoomCode] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [isHost, setIsHost] = useState(false);

  // เข้าร่วมห้อง
  const joinRoom = () => {
    if (!roomCode || !playerName) return;
    const playersRef = ref(db, `rooms/${roomCode}/players`);
    const newPlayerRef = push(playersRef);
    set(newPlayerRef, { name: playerName, score: 0 });
  };

  // สร้างห้องใหม่
  const createRoom = () => {
    const newRoom = Math.random().toString(36).substring(2, 7).toUpperCase();
    set(ref(db, `rooms/${newRoom}`), {
      createdAt: Date.now(),
      players: {},
    });
    setRoomCode(newRoom);
    setIsHost(true);
  };

  // ฟังการเปลี่ยนแปลงของห้อง
  useEffect(() => {
    if (!roomCode) return;
    const roomRef = ref(db, `rooms/${roomCode}`);
    const unsub = onValue(roomRef, (snap) => {
      setRoomData(snap.val());
    });
    return () => unsub();
  }, [roomCode]);

  return (
    <div style={{ padding: 20 }}>
      <h2>🎲 Online Poker Room</h2>

      {!roomCode && (
        <div>
          <input
            placeholder="ชื่อผู้เล่น"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
          />
          <br />
          <button onClick={createRoom}>สร้างห้องใหม่</button>
          <br />
          <input
            placeholder="ใส่ Room Code"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          />
          <button onClick={joinRoom}>เข้าร่วมห้อง</button>
        </div>
      )}

      {roomCode && (
        <div>
          <h3>Room: {roomCode}</h3>
          <button onClick={onBack}>ออก</button>
          <h4>Players:</h4>
          <ul>
            {roomData?.players &&
              Object.values(roomData.players).map((p, i) => (
                <li key={i}>
                  {p.name} - {p.score} คะแนน
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
