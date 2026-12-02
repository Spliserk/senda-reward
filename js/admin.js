// ============================================
// SENDA REWARD — Admin Logic
// ============================================

(function () {
  const loginSection = document.getElementById('loginSection');
  const dashboard = document.getElementById('adminDashboard');
  const logoutBtn = document.getElementById('logoutBtn');
  const demoBanner = document.getElementById('demoBanner');
  const loginError = document.getElementById('loginError');

  let currentSearchPhone = '';

  // --- Tabs ---
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('tab-' + tab.dataset.tab).classList.add('active');

      if (tab.dataset.tab === 'clients') loadClients();
      if (tab.dataset.tab === 'promos') loadPromotions();
      if (tab.dataset.tab === 'rewards') loadPendingRewards();
    });
  });

  document.getElementById('adminPhoneInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') adminSearchClient();
  });

  document.getElementById('passwordInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleLogin();
  });

  // --- Demo mode ---
  if (!IS_CONFIGURED) {
    demoBanner.classList.remove('hidden');
    loginSection.classList.add('hidden');
    dashboard.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    return;
  }

  // --- Auth state ---
  auth.onAuthStateChanged(async user => {
    if (user) {
      const isAdmin = await checkAdmin(user.uid);
      if (!isAdmin) {
        loginError.textContent = 'No tienes permisos de administrador.';
        loginError.classList.remove('hidden');
        auth.signOut();
        return;
      }
      loginError.classList.add('hidden');
      loginSection.classList.add('hidden');
      dashboard.classList.remove('hidden');
      logoutBtn.classList.remove('hidden');
      ensureDefaultPromotion();
    } else {
      loginSection.classList.remove('hidden');
      dashboard.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
  });

  async function checkAdmin(uid) {
    try {
      const doc = await db.collection('admins').doc(uid).get();
      return doc.exists;
    } catch (e) {
      return false;
    }
  }

  // --- Login / Logout ---
  window.handleLogin = async function () {
    const email = document.getElementById('emailInput').value.trim();
    const password = document.getElementById('passwordInput').value;

    if (!email || !password) {
      loginError.textContent = 'Completa todos los campos';
      loginError.classList.remove('hidden');
      return;
    }

    const btn = document.getElementById('loginBtn');
    btn.disabled = true;
    btn.textContent = 'Entrando...';
    loginError.classList.add('hidden');

    try {
      await auth.signInWithEmailAndPassword(email, password);
    } catch (err) {
      const messages = {
        'auth/user-not-found': 'Usuario no encontrado',
        'auth/wrong-password': 'Contraseña incorrecta',
        'auth/invalid-email': 'Correo inválido',
        'auth/invalid-credential': 'Credenciales inválidas',
        'auth/too-many-requests': 'Demasiados intentos. Espera un momento.'
      };
      loginError.textContent = messages[err.code] || 'Error al iniciar sesión';
      loginError.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Iniciar sesión';
    }
  };

  window.handleLogout = function () {
    auth.signOut();
  };

  // --- Default promotion ---
  async function ensureDefaultPromotion() {
    try {
      const snap = await db.collection('promotions').get();
      if (snap.empty) {
        await db.collection('promotions').add({
          name: 'Tarjeta de Batidos',
          description: 'Compra 10 batidos y recibe uno gratis',
          stampsRequired: 10,
          reward: 'Batido gratis',
          icon: '\u{1F964}',
          active: true,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
    } catch (e) {
      console.error('Error checking promotions:', e);
    }
  }

  // --- Search client ---
  window.adminSearchClient = async function () {
    const raw = document.getElementById('adminPhoneInput').value.trim();
    if (!raw) return;

    const phone = normalizePhone(raw);
    if (phone.length < 10) return showToast('Número inválido', 'error');

    currentSearchPhone = phone;
    const btn = document.getElementById('adminSearchBtn');
    btn.disabled = true;
    btn.textContent = 'Buscando...';

    try {
      const snap = await db.collection('clients').where('phone', '==', phone).get();

      if (snap.empty) {
        document.getElementById('searchResult').classList.add('hidden');
        document.getElementById('newClientSection').classList.remove('hidden');
        document.getElementById('newClientPhone').textContent = `Telefono: ${formatPhone(phone)}`;
        document.getElementById('newClientName').value = '';
        document.getElementById('newClientName').focus();
      } else {
        document.getElementById('newClientSection').classList.add('hidden');
        const client = { id: snap.docs[0].id, ...snap.docs[0].data() };
        await showClientStampView(client);
      }
    } catch (err) {
      console.error(err);
      showToast('Error de conexión', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Buscar';
    }
  };

  // --- Show client stamp view ---
  async function showClientStampView(client) {
    const container = document.getElementById('searchResult');

    const cardsSnap = await db.collection('cards')
      .where('clientId', '==', client.id)
      .where('status', '==', 'active')
      .get();

    let cardHTML = '';
    if (cardsSnap.empty) {
      cardHTML = '<p class="text-muted">Sin tarjeta activa</p>';
    } else {
      const card = { id: cardsSnap.docs[0].id, ...cardsSnap.docs[0].data() };
      cardHTML = renderAdminStampCard(card);
    }

    container.innerHTML = `
      <div class="search-result-card">
        <div class="search-result-header">
          <div class="client-avatar">${client.name.charAt(0).toUpperCase()}</div>
          <div class="client-info">
            <div class="client-name">${client.name}</div>
            <div class="client-phone">${formatPhone(client.phone)}</div>
          </div>
        </div>
        ${cardHTML}
      </div>`;

    container.classList.remove('hidden');
  }

  function renderAdminStampCard(card) {
    const stamps = card.stamps || 0;
    const max = card.stampsRequired || 10;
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
      } else {
        stampsHTML += `<div class="stamp empty"></div>`;
      }
    }

    const pct = Math.round((stamps / max) * 100);

    return `
      <div class="stamp-grid" style="margin:16px 0">${stampsHTML}</div>
      <div class="stamp-progress mb-8">
        <div class="stamp-progress-bar">
          <div class="stamp-progress-fill" style="width:${pct}%"></div>
        </div>
        <span class="stamp-progress-text">${stamps}/${max}</span>
      </div>
      ${isComplete
        ? `<div class="stamp-message reward-ready">🎁 Tarjeta completa</div>`
        : `<button class="add-stamp-btn" onclick="addStamp('${card.id}', '${card.clientId}')" title="Agregar sello">+</button>`
      }`;
  }

  // --- Add stamp ---
  window.addStamp = async function (cardId, clientId) {
    try {
      const cardRef = db.collection('cards').doc(cardId);

      const promoSnap = await db.collection('promotions')
        .where('active', '==', true)
        .limit(1)
        .get();

      await db.runTransaction(async tx => {
        const doc = await tx.get(cardRef);
        if (!doc.exists) throw new Error('Tarjeta no encontrada');

        const data = doc.data();
        const newStamps = (data.stamps || 0) + 1;
        const update = {
          stamps: newStamps,
          lastStampAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        if (newStamps >= data.stampsRequired) {
          update.status = 'completed';
          update.completedAt = firebase.firestore.FieldValue.serverTimestamp();
        }

        tx.update(cardRef, update);

        if (newStamps >= data.stampsRequired) {
          const rewardRef = db.collection('rewards').doc();
          tx.set(rewardRef, {
            clientId: clientId,
            cardId: cardId,
            promotionId: data.promotionId || '',
            reward: data.reward,
            icon: data.icon || '\u{1F381}',
            redeemed: false,
            earnedAt: firebase.firestore.FieldValue.serverTimestamp()
          });

          if (!promoSnap.empty) {
            const promo = promoSnap.docs[0].data();
            const newCardRef = db.collection('cards').doc();
            tx.set(newCardRef, {
              clientId: clientId,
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
      });

      showToast('¡Sello agregado!', 'success');

      const snap = await db.collection('clients').doc(clientId).get();
      if (snap.exists) {
        await showClientStampView({ id: snap.id, ...snap.data() });
      }
    } catch (err) {
      console.error(err);
      showToast('Error al agregar sello', 'error');
    }
  };

  // --- Register new client ---
  window.registerNewClient = async function () {
    const name = document.getElementById('newClientName').value.trim();
    if (!name) return showToast('Ingresa el nombre del cliente', 'error');

    try {
      const clientRef = await db.collection('clients').add({
        name: name,
        phone: currentSearchPhone,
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

      showToast('¡Cliente registrado!', 'success');
      document.getElementById('newClientSection').classList.add('hidden');

      const client = { id: clientRef.id, name, phone: currentSearchPhone };
      await showClientStampView(client);
    } catch (err) {
      console.error(err);
      showToast('Error al registrar cliente', 'error');
    }
  };

  // --- Load clients ---
  async function loadClients() {
    const container = document.getElementById('clientsList');
    container.innerHTML = '<p class="text-muted text-center">Cargando...</p>';

    try {
      const snap = await db.collection('clients').orderBy('createdAt', 'desc').get();
      if (snap.empty) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">👥</div>
            <p>No hay clientes registrados</p>
          </div>`;
        return;
      }

      const clients = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const cardsSnap = await db.collection('cards').where('status', '==', 'active').get();
      const cardsByClient = {};
      cardsSnap.docs.forEach(d => {
        const data = d.data();
        cardsByClient[data.clientId] = data;
      });

      container.innerHTML = clients.map(c => {
        const card = cardsByClient[c.id];
        const stampText = card ? `${card.stamps || 0}/${card.stampsRequired}` : '-';
        return `
          <div class="client-row">
            <div class="client-avatar">${c.name.charAt(0).toUpperCase()}</div>
            <div class="client-info">
              <div class="client-name">${c.name}</div>
              <div class="client-phone">${formatPhone(c.phone)}</div>
            </div>
            <div class="client-stamps">${stampText}</div>
          </div>`;
      }).join('');
    } catch (err) {
      console.error(err);
      container.innerHTML = '<p class="text-muted">Error al cargar clientes</p>';
    }
  }

  // --- Load promotions ---
  async function loadPromotions() {
    const container = document.getElementById('promosList');
    container.innerHTML = '<p class="text-muted text-center">Cargando...</p>';

    try {
      const snap = await db.collection('promotions').get();
      if (snap.empty) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">🎯</div>
            <p>No hay promociones</p>
          </div>`;
        return;
      }

      container.innerHTML = snap.docs.map(d => {
        const p = d.data();
        return `
          <div class="promo-card">
            <div class="promo-icon-big">${p.icon || '🎁'}</div>
            <div class="promo-info">
              <div class="promo-name">${p.name}</div>
              <div class="promo-desc">${p.stampsRequired} sellos → ${p.reward}</div>
            </div>
            <span class="promo-badge ${p.active ? '' : 'inactive'}">${p.active ? 'Activa' : 'Inactiva'}</span>
          </div>`;
      }).join('');
    } catch (err) {
      console.error(err);
      container.innerHTML = '<p class="text-muted">Error al cargar</p>';
    }
  }

  // --- Load pending rewards ---
  async function loadPendingRewards() {
    const container = document.getElementById('pendingRewardsList');
    container.innerHTML = '<p class="text-muted text-center">Cargando...</p>';

    try {
      const snap = await db.collection('rewards')
        .where('redeemed', '==', false)
        .get();

      if (snap.empty) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">✅</div>
            <p>No hay recompensas pendientes</p>
          </div>`;
        return;
      }

      const rewards = [];
      for (const doc of snap.docs) {
        const r = { id: doc.id, ...doc.data() };
        const clientSnap = await db.collection('clients').doc(r.clientId).get();
        r.clientName = clientSnap.exists ? clientSnap.data().name : 'Desconocido';
        r.clientPhone = clientSnap.exists ? clientSnap.data().phone : '';
        rewards.push(r);
      }

      container.innerHTML = rewards.map(r => `
        <div class="reward-card">
          <div class="reward-icon pending">${r.icon || '🎁'}</div>
          <div class="reward-info">
            <div class="reward-name">${r.reward}</div>
            <div class="reward-date">${r.clientName} · ${formatPhone(r.clientPhone)}</div>
          </div>
          <button class="btn btn-sm btn-success" onclick="redeemReward('${r.id}')">Canjear</button>
        </div>`).join('');
    } catch (err) {
      console.error(err);
      container.innerHTML = '<p class="text-muted">Error al cargar</p>';
    }
  }

  // --- Redeem reward ---
  window.redeemReward = async function (rewardId) {
    try {
      await db.collection('rewards').doc(rewardId).update({
        redeemed: true,
        redeemedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      showToast('¡Recompensa canjeada!', 'success');
      loadPendingRewards();
    } catch (err) {
      console.error(err);
      showToast('Error al canjear', 'error');
    }
  };

  // --- Create promotion ---
  window.createPromotion = async function () {
    const name = document.getElementById('promoName').value.trim();
    const stamps = parseInt(document.getElementById('promoStamps').value);
    const reward = document.getElementById('promoReward').value.trim();
    const icon = document.getElementById('promoIcon').value.trim() || '\u{1F381}';

    if (!name || !stamps || !reward) return showToast('Completa todos los campos', 'error');
    if (stamps < 1 || stamps > 50) return showToast('Sellos entre 1 y 50', 'error');

    try {
      await db.collection('promotions').add({
        name, stampsRequired: stamps, reward, icon,
        active: true,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      showToast('¡Promoción creada!', 'success');
      closePromoModal();
      loadPromotions();
    } catch (err) {
      console.error(err);
      showToast('Error al crear promoción', 'error');
    }
  };

  // --- Modal ---
  window.openPromoModal = function () {
    document.getElementById('promoModalOverlay').classList.add('active');
    document.getElementById('promoName').value = '';
    document.getElementById('promoStamps').value = '';
    document.getElementById('promoReward').value = '';
    document.getElementById('promoIcon').value = '';
  };

  window.closePromoModal = function () {
    document.getElementById('promoModalOverlay').classList.remove('active');
  };

  document.getElementById('promoModalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closePromoModal();
  });
})();
