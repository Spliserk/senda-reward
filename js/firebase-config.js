// ============================================
// SENDA REWARD — Firebase Configuration
// ============================================
// Reemplaza estos valores con los de tu proyecto Firebase.
// Consola: https://console.firebase.google.com

const firebaseConfig = {
  apiKey: "AIzaSyAHtuioTyvck2nB5EE_rs3tSV_erCPU4dM",
  authDomain: "senda-reward.firebaseapp.com",
  projectId: "senda-reward",
  storageBucket: "senda-reward.firebasestorage.app",
  messagingSenderId: "220257259066",
  appId: "1:220257259066:web:d1baf94c1769fba55daf03"
};

const IS_CONFIGURED = firebaseConfig.apiKey !== "TU_API_KEY";

let db = null;
let auth = null;

if (IS_CONFIGURED && typeof firebase !== 'undefined') {
  firebase.initializeApp(firebaseConfig);
  db = firebase.firestore();
  if (firebase.auth) {
    auth = firebase.auth();
  }
}

function normalizePhone(phone) {
  return phone.replace(/\D/g, '');
}

function formatPhone(phone) {
  const d = normalizePhone(phone);
  if (d.length === 11) return `${d.slice(0,4)}-${d.slice(4,7)}-${d.slice(7)}`;
  if (d.length === 10) return `0${d.slice(0,3)}-${d.slice(3,6)}-${d.slice(6)}`;
  return d;
}

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = 'toast show' + (type ? ' ' + type : '');
  setTimeout(() => { toast.className = 'toast'; }, 3000);
}

function formatDate(date) {
  if (!date) return '';
  const d = date.toDate ? date.toDate() : new Date(date);
  return d.toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Demo data
const DEMO = {
  client: { id: 'demo-1', name: 'Maria Garcia', phone: '04121234567' },
  promotions: [
    { id: 'promo-1', name: 'Tarjeta de Batidos', stampsRequired: 10, reward: 'Batido gratis', icon: '\u{1F964}', active: true }
  ],
  cards: [
    { id: 'card-1', clientId: 'demo-1', promotionId: 'promo-1', promotionName: 'Tarjeta de Batidos', stamps: 7, stampsRequired: 10, reward: 'Batido gratis', icon: '\u{1F964}', status: 'active' }
  ],
  rewards: [
    { id: 'rew-1', clientId: 'demo-1', reward: 'Batido gratis', icon: '\u{1F964}', earnedAt: new Date('2024-11-15'), redeemed: true, redeemedAt: new Date('2024-11-16') }
  ]
};
