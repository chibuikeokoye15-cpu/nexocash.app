// helpers.js
import { auth, db } from './firebase-init.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  doc, setDoc, getDoc, updateDoc, serverTimestamp,
  collection, query, where, getDocs, addDoc,
  runTransaction
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

export const COINS_PER_DOLLAR = 100;
export const SIGNUP_BONUS = 100;
export const MIN_WITHDRAW_COINS = 200 * COINS_PER_DOLLAR; // 200 dollars -> 20,000 coins

export function genReferralCode() {
  const prefix = 'NCX';
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${suffix}`;
}

export async function signupUser(email, password, username, refCode) {
  if (!email || !password) throw new Error('Email and password required');
  if (password.length < 8) throw new Error('Password must be at least 8 characters');

  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;

  const userRef = doc(db, 'users', uid);
  const referralCode = genReferralCode();

  const userDoc = {
    email,
    username: username || 'New User',
    avatar: `https://i.pravatar.cc/150?u=${encodeURIComponent(email)}`,
    coins: SIGNUP_BONUS,
    tasksCompleted: 0,
    referralCode,
    referralsCount: 0,
    createdAt: serverTimestamp(),
    role: 'user'
  };

  await setDoc(userRef, userDoc);

  if (refCode) {
    const q = query(collection(db, 'users'), where('referralCode', '==', refCode));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const inviterDoc = snap.docs[0];
      const inviterRef = inviterDoc.ref;
      await runTransaction(db, async (tx) => {
        const inviterSnap = await tx.get(inviterRef);
        if (!inviterSnap.exists()) return;
        const currentCoins = (inviterSnap.data().coins || 0) + 100;
        const newCount = (inviterSnap.data().referralsCount || 0) + 1;
        tx.update(inviterRef, { coins: currentCoins, referralsCount: newCount });
      });
      await addDoc(collection(db, 'referralRecords'), {
        inviter: inviterDoc.id,
        invitedUid: uid,
        createdAt: serverTimestamp()
      });
    }
  }

  return { uid, ...userDoc };
}

export async function loginUser(email, password) {
  if (!email || !password) throw new Error('Email and password required');
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logoutUser() {
  return signOut(auth);
}

export async function getUserDoc(uid) {
  if (!uid) return null;
  const d = await getDoc(doc(db, 'users', uid));
  return d.exists() ? { id: d.id, ...d.data() } : null;
}

export async function claimTaskWithCooldown(uid, taskKey, cooldownMs, reward) {
  if (!uid) throw new Error('Not authenticated');
  const userRef = doc(db, 'users', uid);
  const claimRef = doc(db, 'users', uid, 'claims', taskKey);

  return runTransaction(db, async (tx) => {
    const claimSnap = await tx.get(claimRef);
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists()) throw new Error('User not found');

    const now = Date.now();
    if (claimSnap.exists()) {
      const last = claimSnap.data().lastCompleted?.toMillis?.() || claimSnap.data().lastCompleted;
      if (last && (now - last) < cooldownMs) {
        const remaining = cooldownMs - (now - last);
        throw { code: 'cooldown', message: 'Task cooldown not finished', remaining };
      }
    }

    const newCoins = (userSnap.data().coins || 0) + reward;
    const newTasks = (userSnap.data().tasksCompleted || 0) + 1;

    tx.set(claimRef, { lastCompleted: serverTimestamp(), reward });
    tx.update(userRef, { coins: newCoins, tasksCompleted: newTasks });

    return { coins: newCoins, tasksCompleted: newTasks };
  });
}

export async function requestWithdrawal(uid, method, details) {
  if (!uid) throw new Error('Not authenticated');
  const userRef = doc(db, 'users', uid);
  return runTransaction(db, async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists()) throw new Error('User not found');
    const coins = userSnap.data().coins || 0;
    const referrals = userSnap.data().referralsCount || 0;
    if (coins < MIN_WITHDRAW_COINS) throw { code: 'insufficient', message: 'Not enough coins for withdrawal' };
    if (referrals < 23) throw { code: 'referrals', message: 'You need 23 referrals to withdraw' };

    const wRef = await addDoc(collection(db, 'withdrawals'), {
      userId: uid,
      method,
      details,
      coinsRequested: coins,
      dollarsRequested: coins / COINS_PER_DOLLAR,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    tx.update(userRef, { coins: 0 });
    return { id: wRef.id };
  });
}

export async function isAdmin(uid) {
  if (!uid) return false;
  const ud = await getDoc(doc(db, 'users', uid));
  return ud && ud.data()?.role === 'admin';
}

