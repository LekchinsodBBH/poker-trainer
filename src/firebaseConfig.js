// src/firebaseConfig.js

// Import SDK หลักที่ต้องใช้
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

// 🔑 Config ของคุณ (ที่ได้จาก Firebase console)
const firebaseConfig = {
  apiKey: "AIzaSyCEFAwJKB5MGpHwiuWAdbvFMG2h4ymwTa4",
  authDomain: "poker-mother-facker.firebaseapp.com",
  databaseURL: "https://poker-mother-facker-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "poker-mother-facker",
  storageBucket: "poker-mother-facker.firebasestorage.app",
  messagingSenderId: "74940695991",
  appId: "1:74940695991:web:f09fd79f6c0deab4591432",
  measurementId: "G-5M5CRS1CB9"
};

// 🚀 initialize Firebase
const app = initializeApp(firebaseConfig);

// ✅ export database instance สำหรับใช้เรียกในไฟล์อื่น
export const db = getDatabase(app);
