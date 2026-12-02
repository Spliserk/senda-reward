// ============================================
// SENDA REWARD — Client Logic
// ============================================

(function () {
  const phoneInput = document.getElementById('phoneInput');
  const lookupBtn = document.getElementById('lookupBtn');
  const lookupError = document.getElementById('lookupError');
  const lookupSection = document.getElementById('lookupSection');
  const dashboardSection = document.getElementById('dashboardSection');
  const welcomeMsg = document.getElementById('welcomeMsg');
  const cardsContainer = document.getElementById('cardsContainer');
  const rewardsContainer = document.getElementById('rewardsContainer');
  const demoBanner = document.getElementById('demoBanner');

  let unsubscribeCards = null;
  let unsubscribeRewards = null;

  if (!IS_CONFIGURED) {
    demoBanner.classList.remove('hidden');
  }

  lookupBtn.addEventListener('click', handleLookup);
  phoneInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleLookup(); });

  async function handleLookup() {
    const raw = phoneInput.value.trim();
    if (!raw) return showError('Ingresa tu numero de telefono');

    const phone = normalizePhone(raw);
    if (phone.length < 10) return showError('Numero invalido');

    hideError();
    lookupBtn.disabled = true;
    lookupBtn.textContent = 'Buscando...';

    try {
      if (!IS_CONFIGURED) {
        showDashboard(DEMO.client, DEMO.cards, DEMO.rewards);
        return;
      }

      const snap = await db.collection('clients').where('phone', '==', phone).get();
      if (snap.empty) {
        showError('No encontramos una tarjeta con ese numero. Pide al negocio que te registre.');
        return;
      }

      const clientDoc = snap.docs[0];
      const client = { id: clientDoc.id, ...clientDoc.data() };
      await loadDashboard(client);
    } catch (err) {
      console.error(err);
      showError('Error de conexion. Intenta de nuevo.');
    } finally {
      lookupBtn.disabled = false;
      lookupBtn.textContent = 'Buscar';
    }
  }

  async function loadDashboard(client) {
    if (unsubscribeCards) unsubscribeCards();
    if (unsubscribeRewards) unsubscribeRewards();

    welcomeMsg.textContent = `Hola, ${client.name}!`;
    lookupSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');

    unsubscribeCards = db.collection('cards')
      .where('clientId', '==', client.id)
      .onSnapshot(snap => {
        const cards = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderCards(cards);
      });

    unsubscribeRewards = db.collection('rewards')
      .where('clientId', '==', client.id)
      .orderBy('earnedAt', 'desc')
      .onSnapshot(snap => {
        const rewards = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderRewards(rewards);
      });
  }

  function showDashboard(client, cards, rewards) {
    welcomeMsg.textContent = `Hola, ${client.name}!`;
    lookupSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    renderCards(cards);
    renderRewards(rewards);
  }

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

  function showError(msg) {
    lookupError.textContent = msg;
    lookupError.classList.remove('hidden');
  }

  function hideError() {
    lookupError.classList.add('hidden');
  }
})();
