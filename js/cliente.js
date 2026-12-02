// ============================================
// SENDA REWARD — Client Logic (Auth + Dashboard)
// ============================================

(function () {
  const authSection = document.getElementById('authSection');
  const dashboardSection = document.getElementById('dashboardSection');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const resetForm = document.getElementById('resetForm');
  const welcomeMsg = document.getElementById('welcomeMsg');
  const welcomeEmail = document.getElementById('welcomeEmail');
  const cardsContainer = document.getElementById('cardsContainer');
  const rewardsContainer = document.getElementById('rewardsContainer');
  const profileBtn = document.getElementById('profileBtn');
  const profileInitial = document.getElementById('profileInitial');
  const demoBanner = document.getElementById('demoBanner');

  let unsubscribeCards = null;
  let unsubscribeRewards = null;
  let currentClient = null;

  // --- Demo mode ---
  if (!IS_CONFIGURED) {
    demoBanner.classList.remove('hidden');
    authSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    profileBtn.classList.remove('hidden');
    profileInitial.textContent = 'M';
    welcomeMsg.textContent = 'Hola, Maria Garcia!';
    welcomeEmail.textContent = 'maria@ejemplo.com';
    renderCards(DEMO.cards);
    renderRewards(DEMO.rewards);
    return;
  }

  // --- Auth state listener ---
  auth.onAuthStateChanged(async user => {
    if (user) {
      await loadClientProfile(user);
    } else {
      showAuth();
    }
  });

  // --- Form navigation ---
  window.showLoginForm = function () {
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    resetForm.classList.add('hidden');
    clearErrors();
  };

  window.showRegisterForm = function () {
    loginForm.classList.add('hidden');
    registerForm.classList.remove('hidden');
    resetForm.classList.add('hidden');
    clearErrors();
  };

  window.showResetForm = function () {
    loginForm.classList.add('hidden');
    registerForm.classList.add('hidden');
    resetForm.classList.remove('hidden');
    clearErrors();
  };

  function clearErrors() {
    document.querySelectorAll('.error-msg, .success-msg').forEach(el => el.classList.add('hidden'));
  }

  // --- Login ---
  window.handleClientLogin = async function () {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errorEl = document.getElementById('loginError');

    if (!email || !password) return showError(errorEl, 'Completa todos los campos.');

    const btn = document.getElementById('loginBtn');
    btn.disabled = true;
    btn.textContent = 'Entrando...';
    errorEl.classList.add('hidden');

    try {
      await auth.signInWithEmailAndPassword(email, password);
    } catch (err) {
      showError(errorEl, getAuthError(err.code));
    } finally {
      btn.disabled = false;
      btn.textContent = 'Iniciar sesión';
    }
  };

  document.getElementById('loginPassword').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleClientLogin();
  });

  // --- Register ---
  window.handleClientRegister = async function () {
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const password = document.getElementById('regPassword').value;
    const errorEl = document.getElementById('registerError');

    if (!name || !email || !phone || !password) return showError(errorEl, 'Completa todos los campos.');
    if (password.length < 6) return showError(errorEl, 'La contraseña debe tener al menos 6 caracteres.');

    const normalizedPhone = normalizePhone(phone);
    if (normalizedPhone.length < 10) return showError(errorEl, 'Número de teléfono inválido.');

    errorEl.classList.add('hidden');

    try {
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      await cred.user.updateProfile({ displayName: name });

      const existingSnap = await db.collection('clients')
        .where('phone', '==', normalizedPhone)
        .get();

      if (!existingSnap.empty) {
        const docRef = existingSnap.docs[0].ref;
        await docRef.update({
          uid: cred.user.uid,
          email: email,
          name: name
        });
      } else {
        const clientRef = await db.collection('clients').add({
          uid: cred.user.uid,
          name: name,
          email: email,
          phone: normalizedPhone,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        const promoSnap = await db.collection('promotions')
          .where('active', '==', true)
          .limit(1)
          .get();

        if (!promoSnap.empty) {
          const promo = promoSnap.docs[0].data();
          await db.collection('cards').add({
            clientId: clientRef.id,
            promotionId: promoSnap.docs[0].id,
            promotionName: promo.name,
            stamps: 0,
            stampsRequired: promo.stampsRequired,
            reward: promo.reward,
            icon: promo.icon || '\u{1F964}',
            status: 'active',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });
        }
      }

      showToast('Cuenta creada exitosamente!', 'success');
    } catch (err) {
      showError(errorEl, getAuthError(err.code));
    }
  };

  // --- Password Reset ---
  window.handlePasswordReset = async function () {
    const email = document.getElementById('resetEmail').value.trim();
    const errorEl = document.getElementById('resetError');
    const successEl = document.getElementById('resetSuccess');

    if (!email) return showError(errorEl, 'Ingresa tu correo electrónico.');

    errorEl.classList.add('hidden');
    successEl.classList.add('hidden');

    try {
      await auth.sendPasswordResetEmail(email);
      successEl.textContent = 'Correo enviado! Revisa tu bandeja de entrada.';
      successEl.classList.remove('hidden');
    } catch (err) {
      showError(errorEl, getAuthError(err.code));
    }
  };

  // --- Logout ---
  window.handleClientLogout = function () {
    if (unsubscribeCards) unsubscribeCards();
    if (unsubscribeRewards) unsubscribeRewards();
    unsubscribeCards = null;
    unsubscribeRewards = null;
    currentClient = null;
    auth.signOut();
    toggleProfileMenu();
  };

  // --- Profile menu ---
  window.toggleProfileMenu = function () {
    const menu = document.getElementById('profileMenu');
    const overlay = document.getElementById('profileOverlay');
    const isOpen = !menu.classList.contains('hidden');
    menu.classList.toggle('hidden', isOpen);
    overlay.classList.toggle('hidden', isOpen);
  };

  // --- Load profile + dashboard ---
  async function loadClientProfile(user) {
    authSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    profileBtn.classList.remove('hidden');

    const displayName = user.displayName || 'Usuario';
    const initial = displayName.charAt(0).toUpperCase();

    profileInitial.textContent = initial;
    welcomeMsg.textContent = `Hola, ${displayName}!`;
    welcomeEmail.textContent = user.email;

    document.getElementById('menuAvatar').textContent = initial;
    document.getElementById('menuName').textContent = displayName;
    document.getElementById('menuEmail').textContent = user.email;

    let clientSnap = await db.collection('clients')
      .where('uid', '==', user.uid)
      .get();

    if (clientSnap.empty) {
      clientSnap = await db.collection('clients')
        .where('email', '==', user.email)
        .get();

      if (!clientSnap.empty) {
        await clientSnap.docs[0].ref.update({ uid: user.uid });
      }
    }

    if (clientSnap.empty) {
      cardsContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🎴</div>
          <p>Aún no tienes tarjeta. ¡Visita el negocio para que te registren!</p>
        </div>`;
      rewardsContainer.innerHTML = '';
      return;
    }

    currentClient = { id: clientSnap.docs[0].id, ...clientSnap.docs[0].data() };
    subscribeToCards(currentClient.id);
    subscribeToRewards(currentClient.id);
  }

  function subscribeToCards(clientId) {
    if (unsubscribeCards) unsubscribeCards();
    unsubscribeCards = db.collection('cards')
      .where('clientId', '==', clientId)
      .onSnapshot(snap => {
        const cards = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderCards(cards);
      });
  }

  function subscribeToRewards(clientId) {
    if (unsubscribeRewards) unsubscribeRewards();
    unsubscribeRewards = db.collection('rewards')
      .where('clientId', '==', clientId)
      .orderBy('earnedAt', 'desc')
      .onSnapshot(snap => {
        const rewards = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderRewards(rewards);
      });
  }

  // --- Show auth ---
  function showAuth() {
    authSection.classList.remove('hidden');
    dashboardSection.classList.add('hidden');
    profileBtn.classList.add('hidden');
    showLoginForm();
  }

  // --- Render cards ---
  function renderCards(cards) {
    const active = cards.filter(c => c.status === 'active' || c.status === 'completed');
    if (active.length === 0) {
      cardsContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🎴</div>
          <p>No tienes tarjetas activas</p>
        </div>`;
      return;
    }
    cardsContainer.innerHTML = active.map(card => renderStampCard(card)).join('');
  }

  function renderStampCard(card) {
    const stamps = card.stamps || 0;
    const max = card.stampsRequired || 10;
    const pct = Math.round((stamps / max) * 100);
    const remaining = max - stamps;
    const isComplete = stamps >= max;

    let stampsHTML = '';
    for (let i = 0; i < max; i++) {
      if (i < stamps) {
        stampsHTML += `
          <div class="stamp filled">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>`;
      } else if (i === stamps && !isComplete) {
        stampsHTML += `<div class="stamp empty next"></div>`;
      } else {
        stampsHTML += `<div class="stamp empty"></div>`;
      }
    }

    let messageHTML = '';
    if (isComplete) {
      messageHTML = `<div class="stamp-message reward-ready">🎁 Tarjeta completa — Reclama tu premio en el negocio</div>`;
    } else if (remaining <= 3) {
      messageHTML = `<div class="stamp-message">🔥 Te ${remaining === 1 ? 'falta solo 1 sello' : `faltan ${remaining} sellos`}!</div>`;
    }

    return `
      <div class="stamp-card">
        <div class="stamp-card-header">
          <span class="stamp-card-icon">${card.icon || '🥤'}</span>
          <div>
            <div class="stamp-card-title">${card.promotionName || 'Tarjeta de Sellos'}</div>
            <div class="stamp-card-subtitle">Premio: ${card.reward}</div>
          </div>
        </div>
        <div class="stamp-grid">${stampsHTML}</div>
        <div class="stamp-progress">
          <div class="stamp-progress-bar">
            <div class="stamp-progress-fill" style="width: ${pct}%"></div>
          </div>
          <span class="stamp-progress-text">${stamps}/${max}</span>
        </div>
        ${messageHTML}
      </div>`;
  }

  // --- Render rewards ---
  function renderRewards(rewards) {
    if (rewards.length === 0) {
      rewardsContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🎁</div>
          <p>Completa tu tarjeta para ganar recompensas</p>
        </div>`;
      return;
    }

    rewardsContainer.innerHTML = rewards.map(r => {
      const isRedeemed = r.redeemed;
      return `
        <div class="reward-card">
          <div class="reward-icon ${isRedeemed ? 'redeemed' : 'pending'}">
            ${r.icon || '🎁'}
          </div>
          <div class="reward-info">
            <div class="reward-name">${r.reward}</div>
            <div class="reward-date">${formatDate(r.earnedAt)}</div>
          </div>
          <span class="reward-badge ${isRedeemed ? 'redeemed' : 'pending'}">
            ${isRedeemed ? 'Canjeado' : 'Disponible'}
          </span>
        </div>`;
    }).join('');
  }

  // --- Helpers ---
  function showError(el, msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function getAuthError(code) {
    const errors = {
      'auth/user-not-found': 'No existe una cuenta con ese correo',
      'auth/wrong-password': 'Contraseña incorrecta',
      'auth/invalid-email': 'Correo electrónico inválido',
      'auth/invalid-credential': 'Credenciales inválidas',
      'auth/email-already-in-use': 'Ya existe una cuenta con ese correo',
      'auth/weak-password': 'La contraseña es muy débil',
      'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
      'auth/network-request-failed': 'Error de conexión. Verifica tu internet.'
    };
    return errors[code] || 'Error inesperado. Inténtalo de nuevo.';
  }
})();
