// ============================================
// SENDA REWARD — Admin Logic
// ============================================

(function () {
  const loginSection = document.getElementById('loginSection');
  const dashboard = document.getElementById('adminDashboard');
  const logoutBtn = document.getElementById('logoutBtn');
  const demoBanner = document.getElementById('demoBanner');
  const loginError = document.getElementById('loginError');

  let allClients = [];
  let searchDebounce = null;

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

  const searchInput = document.getElementById('adminSearchInput');
  const searchDropdown = document.getElementById('searchDropdown');

  searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => filterClients(searchInput.value.trim()), 200);
  });

  searchInput.addEventListener('focus', () => {
    if (searchInput.value.trim().length > 0) filterClients(searchInput.value.trim());
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.search-filter-wrap')) {
      searchDropdown.classList.add('hidden');
    }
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
      loadAllClients();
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

  // --- Load all clients for filtering ---
  async function loadAllClients() {
    try {
      const snap = await db.collection('clients').orderBy('name').get();
      allClients = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {
      console.error('Error loading clients:', e);
    }
  }

  // --- Filter clients by name ---
  function filterClients(query) {
    if (!query || query.length < 1) {
      searchDropdown.classList.add('hidden');
      return;
    }

    const q = query.toLowerCase();
    const matches = allClients.filter(c =>
      c.name && c.name.toLowerCase().includes(q)
    );

    if (matches.length === 0) {
      searchDropdown.innerHTML = '<div class="search-dropdown-empty">No se encontraron clientes</div>';
    } else {
      searchDropdown.innerHTML = matches.map(c => `
        <div class="search-dropdown-item" onclick="selectClient('${c.id}')">
          <div class="client-avatar">${c.name.charAt(0).toUpperCase()}</div>
          <div>
            <div class="client-name">${c.name}</div>
            <div class="client-phone">${formatPhone(c.phone)}</div>
          </div>
        </div>`).join('');
    }
    searchDropdown.classList.remove('hidden');
  }

  // --- Select client from dropdown ---
  window.selectClient = async function (clientId) {
    searchDropdown.classList.add('hidden');
    const client = allClients.find(c => c.id === clientId);
    if (!client) return;
    searchInput.value = client.name;
    await showClientStampView(client);
  };

  // --- Show client stamp view ---
  async function showClientStampView(client) {
    currentViewClient = client;
    const container = document.getElementById('searchResult');

    const cardsSnap = await db.collection('cards')
      .where('clientId', '==', client.id)
      .get();

    const cards = cardsSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(c => c.status === 'active' || c.status === 'completed');

    let cardHTML = '';
    if (cards.length === 0) {
      cardHTML = '<p class="text-muted">Sin tarjetas</p>';
    } else {
      cardHTML = cards.map(card => renderAdminStampCard(card)).join('');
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
        <button class="btn btn-sm btn-primary" onclick="assignCard('${client.id}')" style="margin-top:12px;width:100%">+ Dar tarjeta</button>
      </div>`;

    container.classList.remove('hidden');
  }

  let currentViewClient = null;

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
      <div style="border:1px solid var(--border);border-radius:12px;padding:12px;margin-top:12px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span style="font-size:1.3rem">${card.icon || '🎁'}</span>
          <span style="font-weight:600;font-size:0.95rem">${card.promotionName || 'Tarjeta'}</span>
          ${isComplete ? '<span class="promo-badge" style="margin-left:auto;background:var(--success);color:#fff;font-size:0.7rem">Canjeable</span>' : ''}
        </div>
        <div class="stamp-grid">${stampsHTML}</div>
        <div class="stamp-progress mb-8" style="margin-top:8px">
          <div class="stamp-progress-bar">
            <div class="stamp-progress-fill" style="width:${pct}%"></div>
          </div>
          <span class="stamp-progress-text">${stamps}/${max}</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-top:8px">
          ${isComplete
            ? `<div class="stamp-message reward-ready" style="margin:0">\u{1F381} Pendiente de canjear</div>`
            : `<button class="add-stamp-btn" onclick="addStamp('${card.id}', '${card.clientId}')" title="Agregar sello">+</button>`
          }
          <button class="promo-action-btn danger" onclick="confirmDeleteCard('${card.id}')" title="Eliminar tarjeta" style="flex-shrink:0">
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>`;
  }

  // --- Add stamp ---
  window.addStamp = async function (cardId, clientId) {
    try {
      const cardRef = db.collection('cards').doc(cardId);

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

      const cardsSnap = await db.collection('cards')
        .where('status', 'in', ['active', 'completed']).get();
      const cardsByClient = {};
      cardsSnap.docs.forEach(d => {
        const cid = d.data().clientId;
        if (!cardsByClient[cid]) cardsByClient[cid] = [];
        cardsByClient[cid].push({ id: d.id, ...d.data() });
      });

      container.innerHTML = clients.map(c => {
        const cards = cardsByClient[c.id] || [];
        const count = cards.length;
        const infoHTML = count > 0
          ? `<div class="client-stamps">${count} tarjeta${count > 1 ? 's' : ''}</div>`
          : '';
        return `
          <div class="client-row" onclick="goToClientStamp('${c.id}')" style="cursor:pointer">
            <div class="client-avatar">${c.name.charAt(0).toUpperCase()}</div>
            <div class="client-info">
              <div class="client-name">${c.name}</div>
              <div class="client-phone">${formatPhone(c.phone)}</div>
            </div>
            ${infoHTML}
            <button class="btn btn-sm btn-primary" onclick="event.stopPropagation();assignCard('${c.id}')" style="flex-shrink:0">+ Tarjeta</button>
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
        const toggleIcon = p.active
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>';
        const toggleTitle = p.active ? 'Desactivar' : 'Activar';
        return `
          <div class="promo-card">
            <div class="promo-icon-big">${p.icon || '🎁'}</div>
            <div class="promo-info">
              <div class="promo-name">${p.name}</div>
              <div class="promo-desc">${p.stampsRequired} sellos → ${p.reward}</div>
            </div>
            <span class="promo-badge ${p.active ? '' : 'inactive'}">${p.active ? 'Activa' : 'Inactiva'}</span>
            <div class="promo-actions">
              <button class="promo-action-btn" onclick="togglePromotion('${d.id}', ${p.active})" title="${toggleTitle}">${toggleIcon}</button>
              <button class="promo-action-btn danger" onclick="confirmDeletePromo('${d.id}', '${p.name.replace(/'/g, "\\'")}')" title="Eliminar">
                <svg viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>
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
      const rewardDoc = await db.collection('rewards').doc(rewardId).get();
      const rewardData = rewardDoc.data();

      await db.collection('rewards').doc(rewardId).update({
        redeemed: true,
        redeemedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      if (rewardData.cardId) {
        await db.collection('cards').doc(rewardData.cardId).update({
          status: 'redeemed',
          redeemedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }

      showToast('\u{00A1}Recompensa canjeada!', 'success');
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

  // --- Toggle promotion ---
  window.togglePromotion = async function (promoId, currentlyActive) {
    try {
      await db.collection('promotions').doc(promoId).update({
        active: !currentlyActive
      });
      showToast(currentlyActive ? 'Promoción desactivada' : 'Promoción activada', 'success');
      loadPromotions();
    } catch (err) {
      console.error(err);
      showToast('Error al actualizar', 'error');
    }
  };

  // --- Confirm modal ---
  let confirmCallback = null;

  window.confirmDeletePromo = function (promoId, promoName) {
    openConfirmModal(
      'Eliminar promoción',
      `¿Eliminar "${promoName}"? Las tarjetas activas de esta promoción no se eliminarán.`,
      'Eliminar',
      true,
      () => deletePromotion(promoId)
    );
  };

  window.confirmDeleteCard = function (cardId) {
    const name = currentViewClient ? currentViewClient.name : 'este cliente';
    openConfirmModal(
      'Eliminar tarjeta',
      `¿Eliminar la tarjeta activa de ${name}? Esta acción no se puede deshacer.`,
      'Eliminar',
      true,
      () => deleteCard(cardId)
    );
  };

  function openConfirmModal(title, message, btnText, isDanger, callback) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    const btn = document.getElementById('confirmBtn');
    btn.textContent = btnText;
    btn.className = `btn btn-block ${isDanger ? 'btn-danger' : 'btn-primary'}`;
    confirmCallback = callback;
    btn.onclick = async () => {
      btn.disabled = true;
      await confirmCallback();
      btn.disabled = false;
      closeConfirmModal();
    };
    document.getElementById('confirmModalOverlay').classList.add('active');
  }

  window.closeConfirmModal = function () {
    document.getElementById('confirmModalOverlay').classList.remove('active');
    confirmCallback = null;
  };

  document.getElementById('confirmModalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeConfirmModal();
  });

  // --- Delete promotion ---
  async function deletePromotion(promoId) {
    try {
      await db.collection('promotions').doc(promoId).delete();
      showToast('Promoción eliminada', 'success');
      loadPromotions();
    } catch (err) {
      console.error(err);
      showToast('Error al eliminar', 'error');
    }
  }

  // --- Navigate to stamp view for a client ---
  window.goToClientStamp = async function (clientId) {
    const client = allClients.find(c => c.id === clientId);
    if (!client) {
      const snap = await db.collection('clients').doc(clientId).get();
      if (!snap.exists) return;
      await showClientStampView({ id: snap.id, ...snap.data() });
    } else {
      await showClientStampView(client);
    }
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelector('[data-tab="stamp"]').classList.add('active');
    document.getElementById('tab-stamp').classList.add('active');
    searchInput.value = client ? client.name : '';
  };

  // --- Assign card to client ---
  window.assignCard = async function (clientId) {
    try {
      const [promoSnap, existingCards] = await Promise.all([
        db.collection('promotions').where('active', '==', true).get(),
        db.collection('cards').where('clientId', '==', clientId)
          .where('status', '==', 'active').get()
      ]);

      if (promoSnap.empty) {
        showToast('No hay promociones activas', 'error');
        return;
      }

      const existingPromoIds = new Set(existingCards.docs.map(d => d.data().promotionId));
      const available = promoSnap.docs.filter(d => !existingPromoIds.has(d.id));

      if (available.length === 0) {
        showToast('Ya tiene tarjeta de todas las promociones activas', 'info');
        return;
      }

      if (available.length === 1) {
        await createCardForClient(clientId, available[0].id, available[0].data());
        return;
      }

      const listHTML = available.map(d => {
        const p = d.data();
        return `<button class="promo-pick-item" onclick="pickPromoForCard('${clientId}','${d.id}')">
          <span style="font-size:1.3rem">${p.icon || '🎁'}</span>
          <div><div style="font-weight:600">${p.name}</div><div class="text-muted" style="font-size:0.8rem">${p.stampsRequired} sellos → ${p.reward}</div></div>
        </button>`;
      }).join('');

      openConfirmModal('Elegir promoción', '', '', false, null);
      document.getElementById('confirmMessage').innerHTML = `<div class="promo-pick-list">${listHTML}</div>`;
      document.getElementById('confirmBtn').classList.add('hidden');
    } catch (err) {
      console.error(err);
      showToast('Error al asignar tarjeta', 'error');
    }
  };

  window.pickPromoForCard = async function (clientId, promoId) {
    closeConfirmModal();
    document.getElementById('confirmBtn').classList.remove('hidden');
    try {
      const promoDoc = await db.collection('promotions').doc(promoId).get();
      if (!promoDoc.exists) return;
      await createCardForClient(clientId, promoId, promoDoc.data());
    } catch (err) {
      console.error(err);
      showToast('Error al asignar tarjeta', 'error');
    }
  };

  async function createCardForClient(clientId, promoId, promo) {
    await db.collection('cards').add({
      clientId: clientId,
      promotionId: promoId,
      promotionName: promo.name,
      stamps: 0,
      stampsRequired: promo.stampsRequired,
      reward: promo.reward,
      icon: promo.icon || '\u{1F964}',
      status: 'active',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    showToast('Tarjeta asignada', 'success');
    loadClients();
    if (currentViewClient && currentViewClient.id === clientId) {
      await showClientStampView(currentViewClient);
    }
  }

  // --- Delete card ---
  async function deleteCard(cardId) {
    try {
      await db.collection('cards').doc(cardId).delete();
      showToast('Tarjeta eliminada', 'success');
      if (currentViewClient) {
        await showClientStampView(currentViewClient);
      } else {
        document.getElementById('searchResult').classList.add('hidden');
      }
      const clientsTab = document.querySelector('[data-tab="clients"]');
      if (clientsTab && clientsTab.classList.contains('active')) loadClients();
    } catch (err) {
      console.error(err);
      showToast('Error al eliminar tarjeta', 'error');
    }
  }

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
