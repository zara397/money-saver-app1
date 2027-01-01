(function () {
  const S = window.SaverStore;
  const ICONS = window.ICONS;

  let state = S.load();
  let currentView = 'home';
  let activeGoalId = null;
  let goalsFilter = 'all';
  let historyFilter = 'all';
  let historyQuery = '';
  let calOffset = 0; // months offset from current month in goal detail
  let quickSelectedAmount = null;
  let quickSelectedGoalId = null;
  let challengeMonthFilter = 'all';
  let reminderBannerForced = false;
  let reminderDismissed = false;
  let pinSession = null; // { mode, buffer, firstPin, resolve }
  let isAppLocked = false;

  // Helpers
  function t(key) {
    const lang = state.settings.language || 'en';
    const dict = window.I18N_MESSAGES[lang] || window.I18N_MESSAGES.en;
    return dict[key] || window.I18N_MESSAGES.en[key] || key;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function currencyMeta() {
    return window.CURRENCIES.find((c) => c.code === state.settings.currency) || window.CURRENCIES[0];
  }

  function money(value, compact) {
    const num = Number(value) || 0;
    const { code, symbol } = currencyMeta();
    const abs = Math.abs(num);
    if (compact) {
      if (code === 'INR') {
        if (abs >= 10000000) return `${num < 0 ? '-' : ''}${symbol}${(abs / 10000000).toFixed(1)}Cr`;
        if (abs >= 100000) return `${num < 0 ? '-' : ''}${symbol}${(abs / 100000).toFixed(1)}L`;
        if (abs >= 1000) return `${num < 0 ? '-' : ''}${symbol}${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
      } else {
        if (abs >= 1000000) return `${num < 0 ? '-' : ''}${symbol}${(abs / 1000000).toFixed(1)}M`;
        if (abs >= 1000) return `${num < 0 ? '-' : ''}${symbol}${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
      }
    }
    const locale = code === 'INR' ? 'en-IN' : undefined;
    const formatted = Math.round(abs).toLocaleString(locale);
    return `${num < 0 ? '-' : ''}${symbol}${formatted}`;
  }

  function fmtDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtShortDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function persist() {
    S.save(state);
  }

  function toast(msg) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2400);
  }

  function fireConfetti() {
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const colors = ['#10b981', '#f59e0b', '#3b82f6', '#ec4899', '#8b5cf6', '#fde047'];
    const particles = Array.from({ length: 110 }, () => ({
      x: Math.random() * w,
      y: -20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 6,
      vy: 3 + Math.random() * 5,
      size: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));
    let frames = 0;
    function tick() {
      ctx.clearRect(0, 0, w, h);
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      frames++;
      if (frames < 150) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    }
    requestAnimationFrame(tick);
  }

  function applyTheme() {
    const theme = state.settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b1120' : '#0d9f6e');
  }

  function applyStaticIconsAndI18n() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      const name = el.getAttribute('data-icon');
      if (ICONS[name]) el.innerHTML = ICONS[name];
    });
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.documentElement.lang = state.settings.language || 'en';
  }

  function updateHeader() {
    const streak = S.getStreak(state);
    const countEl = document.getElementById('headerStreakCount');
    if (countEl) countEl.textContent = streak;

    const lockBtn = document.getElementById('headerLockBtn');
    if (lockBtn) lockBtn.hidden = !(state.settings.pin && state.settings.pin.enabled);

    const titleEl = document.getElementById('pageTitle');
    const subEl = document.getElementById('pageSubtitle');
    if (currentView === 'home') {
      titleEl.textContent = t('appName');
      subEl.textContent = t('offlinePrivate');
    } else if (currentView === 'goals') {
      titleEl.textContent = t('navGoals');
      subEl.textContent = `${state.goals.length} ${t('navGoals').toLowerCase()}`;
    } else if (currentView === 'goal-detail') {
      const g = state.goals.find((x) => x.id === activeGoalId);
      titleEl.textContent = g ? `${g.emoji} ${g.name}` : t('navGoals');
      subEl.textContent = g ? `${t('targetAmount')}: ${money(g.targetAmount)}` : '';
    } else if (currentView === 'challenge') {
      titleEl.textContent = t('challengeTitle');
      subEl.textContent = t('challengeSub');
    } else if (currentView === 'history') {
      titleEl.textContent = t('navHistory');
      subEl.textContent = `${state.transactions.length} ${t('transactionLog').toLowerCase()}`;
    } else if (currentView === 'settings') {
      titleEl.textContent = t('navSettings');
      subEl.textContent = t('offlinePrivate');
    }
  }

  function switchView(view, goalId) {
    currentView = view;
    if (goalId !== undefined) {
      activeGoalId = goalId;
      calOffset = 0;
    }

    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    const target = document.getElementById(`view-${view}`);
    if (target) target.classList.add('active');

    const navView = view === 'goal-detail' ? 'goals' : view;
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === navView);
    });

    updateHeader();
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCurrentView() {
    updateHeader();
    if (currentView === 'home') renderHome();
    else if (currentView === 'goals') renderGoals();
    else if (currentView === 'goal-detail') renderGoalDetail();
    else if (currentView === 'challenge') renderChallenge();
    else if (currentView === 'history') renderHistory();
    else if (currentView === 'settings') renderSettings();
  }

  function computeSummary() {
    let totalTarget = 0;
    let totalSaved = 0;
    let totalDailyTarget = 0;
    let completedCount = 0;

    state.goals.forEach((g) => {
      const saved = S.getGoalSaved(state, g.id);
      const plan = S.getGoalPlan(g, saved);
      totalTarget += plan.target;
      totalSaved += plan.saved;
      if (plan.completed) completedCount++;
      else totalDailyTarget += plan.daily;
    });

    const today = S.todayStr();
    const now = new Date();
    const savedToday = S.getSavedOnDate(state, today);
    const savedMonth = S.getSavedInMonth(state, now.getFullYear(), now.getMonth());
    const streak = S.getStreak(state);
    const percent = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;

    return {
      totalTarget,
      totalSaved,
      totalRemaining: Math.max(0, totalTarget - totalSaved),
      totalDailyTarget,
      completedCount,
      activeCount: state.goals.length - completedCount,
      savedToday,
      savedMonth,
      streak,
      percent
    };
  }

  function renderGoalCard(goal) {
    const saved = S.getGoalSaved(state, goal.id);
    const plan = S.getGoalPlan(goal, saved);
    const pctRounded = Math.round(plan.percent);
    const quickAmt = Math.max(10, Math.round(plan.daily) || state.settings.quickAmounts[0] || 100);
    const tint = goal.color + '20';

    return `
      <article class="goal-card" data-open-goal="${esc(goal.id)}">
        <div class="goal-card-top">
          <div class="goal-emoji-badge" style="background:${tint}">${esc(goal.emoji)}</div>
          <div class="goal-card-meta">
            <h3 class="goal-card-title">${esc(goal.name)}</h3>
            <p class="goal-card-sub">
              ${plan.completed
                ? `<span class="status-pill done">✓ ${esc(t('goalCompleted'))}</span>`
                : `<span class="status-pill daily">${money(plan.daily)}${esc(t('perDay'))}</span><span>${esc(t('estCompletion'))}: ${esc(fmtShortDate(plan.estDate))}</span>`}
            </p>
          </div>
          <strong style="font-size:15px;color:${esc(goal.color)}">${pctRounded}%</strong>
        </div>

        <div class="goal-progress-row">
          <strong>${money(plan.saved)}</strong>
          <span>${esc(t('ofTarget'))} ${money(plan.target)}</span>
        </div>

        <div class="progress-track">
          <div class="progress-fill" style="width:${plan.percent.toFixed(1)}%;background:${esc(goal.color)}"></div>
        </div>

        <div class="goal-card-footer">
          <span class="goal-daily-hint">
            ${plan.completed
              ? esc(t('completed'))
              : `${esc(t('remaining'))}: ${money(plan.remaining)} · ${plan.daysLeft} ${esc(t('days'))}`}
          </span>
          ${plan.completed ? '' : `<button type="button" class="goal-quick-btn" data-quick-goal="${esc(goal.id)}" data-quick-amt="${quickAmt}">+${money(quickAmt)}</button>`}
        </div>
      </article>
    `;
  }

  function renderTxItem(tx, showGoalName) {
    const g = state.goals.find((x) => x.id === tx.goalId);
    const isWithdraw = tx.type === 'withdraw';
    const title = showGoalName ? (g ? `${g.emoji} ${g.name}` : 'Deleted Goal') : (tx.note || (isWithdraw ? t('withdraw') : t('deposit')));
    const sub = showGoalName
      ? `${fmtDate(tx.date)}${tx.note ? ' · ' + tx.note : ''}`
      : fmtDate(tx.date);

    return `
      <div class="tx-item">
        <div class="tx-icon ${isWithdraw ? 'withdraw' : 'deposit'}">${isWithdraw ? '↓' : '↑'}</div>
        <div class="tx-info">
          <strong>${esc(title)}${tx.source === 'auto' ? `<span class="auto-badge">${esc(t('autoBadge'))}</span>` : ''}</strong>
          <span>${esc(sub)}</span>
        </div>
        <div class="tx-amount ${isWithdraw ? 'withdraw' : 'deposit'}">${isWithdraw ? '-' : '+'}${money(tx.amount)}</div>
        <div class="tx-actions">
          <button type="button" class="tx-del-btn" data-edit-tx="${esc(tx.id)}" aria-label="${esc(t('edit'))}" title="${esc(t('edit'))}">${ICONS.edit}</button>
          <button type="button" class="tx-del-btn" data-del-tx="${esc(tx.id)}" aria-label="${esc(t('delete'))}" title="${esc(t('delete'))}">${ICONS.trash}</button>
        </div>
      </div>
    `;
  }

  // ---- HOME VIEW ----
  function renderHome() {
    const el = document.getElementById('view-home');
    const sum = computeSummary();
    const radius = 38;
    const circ = 2 * Math.PI * radius;
    const dashOffset = circ - (sum.percent / 100) * circ;

    if (!quickSelectedGoalId || !state.goals.some((g) => g.id === quickSelectedGoalId)) {
      const firstActive = state.goals.find((g) => !S.getGoalPlan(g, S.getGoalSaved(state, g.id)).completed);
      quickSelectedGoalId = (firstActive && firstActive.id) || (state.goals[0] && state.goals[0].id) || '';
    }
    const quickChips = state.settings.quickAmounts;
    if (!quickSelectedAmount) quickSelectedAmount = quickChips[1] || quickChips[0] || 100;

    const recentTx = state.transactions
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id))
      .slice(0, 5);

    const previewGoals = state.goals.slice(0, 4);
    const showReminderBanner = shouldShowReminderBanner(sum.savedToday);
    const remMsg = (state.settings.reminder && state.settings.reminder.message) || t('reminderDefaultMsg');

    el.innerHTML = `
      ${showReminderBanner ? `
      <div class="reminder-banner" id="reminderBanner">
        <div class="reminder-banner-body">
          <span style="font-size:24px">🔔</span>
          <div>
            <strong>${esc(t('reminderBannerTitle'))}</strong>
            <span>${esc(remMsg)}</span>
          </div>
        </div>
        <div class="flex-gap">
          <button type="button" class="btn btn-primary btn-sm" id="remSaveNowBtn">${esc(t('saveNow'))}</button>
          <button type="button" class="btn btn-secondary btn-sm" id="remDismissBtn">${esc(t('dismiss'))}</button>
        </div>
      </div>
      ` : ''}
      <div class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-label">🐷 ${esc(t('totalSaved'))}</div>
            <div class="hero-amount">${money(sum.totalSaved)}</div>
            <div class="hero-sub">${esc(t('ofTarget'))} ${money(sum.totalTarget)} · ${esc(t('remaining'))}: ${money(sum.totalRemaining)}</div>
          </div>
          <div class="hero-ring">
            <svg viewBox="0 0 92 92">
              <circle cx="46" cy="46" r="${radius}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="8"/>
              <circle cx="46" cy="46" r="${radius}" fill="none" stroke="#ffffff" stroke-width="8"
                stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"
                style="transition: stroke-dashoffset 0.6s ease"/>
            </svg>
            <div class="hero-ring-label">
              ${Math.round(sum.percent)}%
              <small>${esc(t('done'))}</small>
            </div>
          </div>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <span>${esc(t('activeGoals'))}</span>
            <strong>${sum.activeCount}</strong>
          </div>
          <div class="hero-stat">
            <span>${esc(t('completed'))}</span>
            <strong>${sum.completedCount}</strong>
          </div>
          <div class="hero-stat">
            <span>${esc(t('dailyTarget'))}</span>
            <strong>${money(sum.totalDailyTarget)}</strong>
          </div>
        </div>
      </div>

      ${state.goals.length ? `
      <div class="card quick-save-card">
        <div class="quick-save-head">
          <div>
            <h3>⚡ ${esc(t('quickDailySave'))}</h3>
            <span>${esc(t('quickDailySub'))}</span>
          </div>
          <button type="button" class="link-btn" id="customizeQuickBtn">${esc(t('navSettings'))}</button>
        </div>
        <div class="quick-save-controls">
          ${quickChips.map((amt) => `
            <button type="button" class="chip ${Number(quickSelectedAmount) === Number(amt) ? 'active' : ''}" data-pick-amt="${amt}">
              +${money(amt)}
            </button>
          `).join('')}
        </div>
        <form class="quick-custom-row" id="quickSaveForm">
          <select class="form-select" id="quickGoalSelect" aria-label="${esc(t('chooseGoal'))}">
            ${state.goals.map((g) => `<option value="${esc(g.id)}" ${g.id === quickSelectedGoalId ? 'selected' : ''}>${esc(g.emoji)} ${esc(g.name)}</option>`).join('')}
          </select>
          <input class="form-input" id="quickAmountInput" type="number" min="1" step="any" value="${esc(quickSelectedAmount)}" placeholder="${esc(t('customAmount'))}" style="max-width:130px" required />
          <button class="btn btn-primary" type="submit" style="white-space:nowrap">${esc(t('addToday'))}</button>
        </form>
      </div>
      ` : ''}

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon-row"><span>${esc(t('savedToday'))}</span><span>📅</span></div>
          <strong>${money(sum.savedToday)}</strong>
          <small>${esc(t('dailyTarget'))}: ${money(sum.totalDailyTarget)}</small>
        </div>
        <div class="stat-card">
          <div class="stat-icon-row"><span>${esc(t('thisMonth'))}</span><span>📈</span></div>
          <strong>${money(sum.savedMonth)}</strong>
          <small>${new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</small>
        </div>
        <div class="stat-card">
          <div class="stat-icon-row"><span>${esc(t('streak'))}</span><span>🔥</span></div>
          <strong>${sum.streak} ${esc(t('days'))}</strong>
          <small>${sum.streak > 0 ? 'Keep going!' : t('addToday')}</small>
        </div>
        <div class="stat-card" id="openChallengeStat" style="cursor:pointer">
          <div class="stat-icon-row"><span>${esc(t('navChallenge'))}</span><span>🧩</span></div>
          <strong>${S.getChallengeStats(state.challenge).checkedCount}/${state.challenge.days}</strong>
          <small>${money(S.getChallengeStats(state.challenge).saved)}</small>
        </div>
      </div>

      <div class="section-head">
        <h2>${esc(t('yourGoals'))}</h2>
        <div class="flex-gap">
          <button type="button" class="link-btn" id="homeNewGoalBtn">+ ${esc(t('newGoal'))}</button>
          ${state.goals.length > 4 ? `<button type="button" class="link-btn" id="homeSeeAllGoals">${esc(t('seeAll'))}</button>` : ''}
        </div>
      </div>

      ${previewGoals.length
        ? `<div class="goals-grid">${previewGoals.map(renderGoalCard).join('')}</div>`
        : `<div class="card empty-state">
            <div class="empty-emoji">🐷</div>
            <h3>${esc(t('noGoalsTitle'))}</h3>
            <p>${esc(t('noGoalsSub'))}</p>
            <button type="button" class="btn btn-primary" id="emptyCreateGoalBtn">+ ${esc(t('newGoal'))}</button>
          </div>`}

      <div class="section-head">
        <h2>${esc(t('recentActivity'))}</h2>
        ${state.transactions.length ? `<button type="button" class="link-btn" id="homeSeeHistory">${esc(t('seeAll'))}</button>` : ''}
      </div>

      ${recentTx.length
        ? `<div class="tx-list">${recentTx.map((tx) => renderTxItem(tx, true)).join('')}</div>`
        : `<div class="card empty-state" style="padding:24px"><p style="margin:0">${esc(t('noTxSub'))}</p></div>`}
    `;

    bindCommonEvents(el);
    el.querySelectorAll('[data-pick-amt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        quickSelectedAmount = Number(btn.getAttribute('data-pick-amt'));
        const inp = document.getElementById('quickAmountInput');
        if (inp) inp.value = quickSelectedAmount;
        el.querySelectorAll('[data-pick-amt]').forEach((c) => c.classList.toggle('active', c === btn));
      });
    });

    const quickGoalSel = document.getElementById('quickGoalSelect');
    if (quickGoalSel) {
      quickGoalSel.addEventListener('change', () => {
        quickSelectedGoalId = quickGoalSel.value;
      });
    }

    const quickForm = document.getElementById('quickSaveForm');
    if (quickForm) {
      quickForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const gid = document.getElementById('quickGoalSelect').value;
        const amt = Number(document.getElementById('quickAmountInput').value);
        if (!gid || !(amt > 0)) return;
        addTransaction(gid, 'deposit', amt, S.todayStr(), t('quickDailySave'));
      });
    }

    const bind = (id, fn) => {
      const node = document.getElementById(id);
      if (node) node.addEventListener('click', fn);
    };
    bind('homeNewGoalBtn', () => openGoalModal());
    bind('emptyCreateGoalBtn', () => openGoalModal());
    bind('homeSeeAllGoals', () => switchView('goals'));
    bind('homeSeeHistory', () => switchView('history'));
    bind('customizeQuickBtn', () => switchView('settings'));
    bind('openChallengeStat', () => switchView('challenge'));
    bind('remSaveNowBtn', () => {
      reminderDismissed = true;
      reminderBannerForced = false;
      const inp = document.getElementById('quickAmountInput');
      if (inp) {
        inp.focus();
        inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (state.goals.length) {
        openTxModal(state.goals[0].id, 'deposit');
      } else {
        openGoalModal();
      }
    });
    bind('remDismissBtn', () => {
      reminderDismissed = true;
      reminderBannerForced = false;
      renderHome();
    });
  }

  // ---- GOALS VIEW ----
  function renderGoals() {
    const el = document.getElementById('view-goals');
    const filtered = state.goals.filter((g) => {
      const done = S.getGoalPlan(g, S.getGoalSaved(state, g.id)).completed;
      if (goalsFilter === 'active') return !done;
      if (goalsFilter === 'done') return done;
      return true;
    });

    el.innerHTML = `
      <div class="flex-between mb-12" style="flex-wrap:wrap">
        <div class="filter-bar" style="margin:0">
          <button type="button" class="chip ${goalsFilter === 'all' ? 'active' : ''}" data-gfilter="all">${esc(t('all'))} (${state.goals.length})</button>
          <button type="button" class="chip ${goalsFilter === 'active' ? 'active' : ''}" data-gfilter="active">${esc(t('active'))}</button>
          <button type="button" class="chip ${goalsFilter === 'done' ? 'active' : ''}" data-gfilter="done">${esc(t('done'))}</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="goalsNewBtn">${ICONS.plus} ${esc(t('newGoal'))}</button>
      </div>

      ${filtered.length
        ? `<div class="goals-grid">${filtered.map(renderGoalCard).join('')}</div>`
        : `<div class="card empty-state">
            <div class="empty-emoji">🎯</div>
            <h3>${esc(t('noGoalsTitle'))}</h3>
            <p>${esc(t('noGoalsSub'))}</p>
            <button type="button" class="btn btn-primary" id="goalsEmptyNewBtn">+ ${esc(t('newGoal'))}</button>
          </div>`}

      ${renderAutoSaveSectionHtml()}
    `;

    bindCommonEvents(el);
    bindAutoSaveEvents(el);
    el.querySelectorAll('[data-gfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        goalsFilter = btn.getAttribute('data-gfilter');
        renderGoals();
      });
    });
    const nb = document.getElementById('goalsNewBtn');
    if (nb) nb.addEventListener('click', () => openGoalModal());
    const enb = document.getElementById('goalsEmptyNewBtn');
    if (enb) enb.addEventListener('click', () => openGoalModal());
  }

  // ---- GOAL DETAIL VIEW ----
  function renderGoalDetail() {
    const el = document.getElementById('view-goal-detail');
    const goal = state.goals.find((g) => g.id === activeGoalId);
    if (!goal) {
      switchView('goals');
      return;
    }

    const saved = S.getGoalSaved(state, goal.id);
    const plan = S.getGoalPlan(goal, saved);
    const txs = state.transactions
      .filter((tx) => tx.goalId === goal.id)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));

    // Calendar month
    const now = new Date();
    const calDate = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
    const year = calDate.getFullYear();
    const month = calDate.getMonth();
    const firstDow = calDate.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthLabel = calDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const dayTotals = {};
    txs.forEach((tx) => {
      if (!tx.date) return;
      const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
      if (tx.date.startsWith(prefix)) {
        const d = parseInt(tx.date.slice(8, 10), 10);
        dayTotals[d] = (dayTotals[d] || 0) + (tx.type === 'withdraw' ? -Number(tx.amount) : Number(tx.amount));
      }
    });
    const todayIso = S.todayStr();
    const dows = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    let calCells = dows.map((d) => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < firstDow; i++) calCells += `<div class="cal-day empty"></div>`;
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const val = dayTotals[day] || 0;
      const cls = ['cal-day'];
      if (iso === todayIso) cls.push('today');
      if (val > 0) cls.push('saved');
      else if (val < 0) cls.push('withdrawn');
      calCells += `<div class="${cls.join(' ')}" title="${iso}: ${money(val)}">${day}${val !== 0 ? `<small>${money(Math.abs(val), true)}</small>` : ''}</div>`;
    }

    const milestones = [25, 50, 75, 100];

    el.innerHTML = `
      <div class="detail-back-row">
        <button type="button" class="btn btn-secondary btn-sm" id="detailBackBtn">${ICONS.arrowLeft} ${esc(t('back'))}</button>
        <div class="flex-gap">
          <button type="button" class="icon-btn" id="detailEditBtn" title="${esc(t('editGoal'))}">${ICONS.edit}</button>
          <button type="button" class="icon-btn" id="detailDeleteBtn" title="${esc(t('deleteGoal'))}">${ICONS.trash}</button>
        </div>
      </div>

      <div class="detail-hero" style="background:linear-gradient(135deg, ${esc(goal.color)} 0%, ${esc(goal.color)}cc 100%)">
        <div class="detail-hero-top">
          <div class="detail-emoji">${esc(goal.emoji)}</div>
          <div style="flex:1;min-width:0">
            <h2 class="detail-title">${esc(goal.name)}</h2>
            <div class="detail-amount">${money(plan.saved)} <span style="font-size:15px;opacity:0.85;font-weight:600">/ ${money(plan.target)}</span></div>
            <div style="font-size:13px;opacity:0.9;margin-top:4px">${Math.round(plan.percent)}% · ${esc(t('remaining'))}: ${money(plan.remaining)}</div>
          </div>
        </div>
        <div class="progress-track" style="margin-top:16px;background:rgba(255,255,255,0.28);height:11px">
          <div class="progress-fill" style="width:${plan.percent.toFixed(1)}%;background:#ffffff"></div>
        </div>
        ${goal.note ? `<p style="margin:12px 0 0;font-size:13px;opacity:0.9">${esc(goal.note)}</p>` : ''}
      </div>

      <div class="detail-actions">
        <button type="button" class="btn btn-primary" id="detailDepositBtn">${ICONS.plus} ${esc(t('deposit'))}</button>
        <button type="button" class="btn btn-danger" id="detailWithdrawBtn">${ICONS.minus} ${esc(t('withdraw'))}</button>
      </div>

      <div class="card mt-12">
        <div class="flex-between">
          <h3 style="margin:0;font-size:15px">${esc(t('dailyPlanMode'))}</h3>
          <button type="button" class="link-btn" id="detailAdjustDailyBtn">${esc(t('editGoal'))}</button>
        </div>
        <div class="detail-plan-grid">
          <div class="plan-box">
            <span>${esc(t('dailyNeeded'))}</span>
            <strong>${money(plan.daily)}</strong>
          </div>
          <div class="plan-box">
            <span>${esc(t('weeklyNeeded'))}</span>
            <strong>${money(plan.weekly)}</strong>
          </div>
          <div class="plan-box">
            <span>${esc(t('monthlyNeeded'))}</span>
            <strong>${money(plan.monthly)}</strong>
          </div>
          <div class="plan-box">
            <span>${esc(t('estCompletion'))}</span>
            <strong>${plan.completed ? '✓' : esc(fmtShortDate(plan.estDate))}</strong>
          </div>
        </div>
      </div>

      <div class="card mt-12">
        <h3 style="margin:0;font-size:15px">${esc(t('milestones'))}</h3>
        <div class="milestones-row">
          ${milestones.map((m) => `
            <div class="milestone-badge ${plan.percent >= m ? 'reached' : ''}">
              ${plan.percent >= m ? '🏆 ' : ''}${m}%
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card mt-12">
        <div class="calendar-header">
          <h3 style="margin:0;font-size:15px">${esc(t('monthlyCalendar'))}</h3>
          <div class="flex-gap">
            <button type="button" class="icon-btn" id="calPrevBtn" style="width:32px;height:32px">${ICONS.chevronLeft}</button>
            <span style="font-size:13px;font-weight:700;min-width:110px;text-align:center">${esc(monthLabel)}</span>
            <button type="button" class="icon-btn" id="calNextBtn" style="width:32px;height:32px">${ICONS.chevronRight}</button>
          </div>
        </div>
        <div class="calendar-grid">${calCells}</div>
      </div>

      <div class="section-head">
        <h2>${esc(t('transactionLog'))} (${txs.length})</h2>
      </div>
      ${txs.length
        ? `<div class="tx-list">${txs.map((tx) => renderTxItem(tx, false)).join('')}</div>`
        : `<div class="card empty-state" style="padding:24px"><p style="margin:0">${esc(t('noTxSub'))}</p></div>`}
    `;

    bindCommonEvents(el);
    document.getElementById('detailBackBtn').addEventListener('click', () => switchView('goals'));
    document.getElementById('detailEditBtn').addEventListener('click', () => openGoalModal(goal));
    document.getElementById('detailAdjustDailyBtn').addEventListener('click', () => openGoalModal(goal));
    document.getElementById('detailDeleteBtn').addEventListener('click', () => {
      if (!confirm(t('confirmDeleteGoal'))) return;
      state.goals = state.goals.filter((g) => g.id !== goal.id);
      state.transactions = state.transactions.filter((tx) => tx.goalId !== goal.id);
      state.autoSaveRules = (state.autoSaveRules || []).filter((r) => r.goalId !== goal.id);
      if (state.challenge.linkedGoalId === goal.id) state.challenge.linkedGoalId = '';
      persist();
      toast(t('deletedToast'));
      switchView('goals');
    });
    document.getElementById('detailDepositBtn').addEventListener('click', () => openTxModal(goal.id, 'deposit'));
    document.getElementById('detailWithdrawBtn').addEventListener('click', () => openTxModal(goal.id, 'withdraw'));
    document.getElementById('calPrevBtn').addEventListener('click', () => { calOffset--; renderGoalDetail(); });
    document.getElementById('calNextBtn').addEventListener('click', () => { calOffset++; renderGoalDetail(); });
  }

  // ---- DAILY GRID CHALLENGE VIEW ----
  // ---- DAILY GRID & YEAR-PLAN CHALLENGE VIEW ----
  function renderChallenge() {
    const el = document.getElementById('view-challenge');
    const ch = state.challenge;
    const stats = S.getChallengeStats(ch);
    const checkedSet = new Set(ch.checked || []);
    const todayIso = S.todayStr();
    const isWeeklyStep = ch.mode === 'weekly-step';
    const isWeeklyGrouped = ch.mode === 'weekly-cycle' || ch.mode === 'weekly-flat-step';
    const cycleLen = Math.min(31, Math.max(2, Number(ch.cycleLength) || 7));
    const curYear = new Date().getFullYear();

    // Collect distinct months spanned by the plan
    const monthSet = [];
    const seenMonths = new Set();
    for (let i = 1; i <= ch.days; i++) {
      const dt = S.challengeBoxDate(ch, i);
      const ym = dt.slice(0, 7);
      if (!seenMonths.has(ym)) {
        seenMonths.add(ym);
        const dObj = new Date(ym + '-01T00:00:00');
        monthSet.push({
          key: ym,
          label: dObj.toLocaleDateString(undefined, { month: 'short' })
        });
      }
    }
    if (challengeMonthFilter !== 'all' && !seenMonths.has(challengeMonthFilter)) {
      challengeMonthFilter = 'all';
    }

    const fmtDayShort = (iso) => {
      const d = new Date(iso + 'T00:00:00');
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    };

    const presets = [
      {
        id: 'weekly-cycle-year',
        label: t('chPresetReset'),
        emoji: '🔄',
        cfg: { mode: 'weekly-cycle', days: 365, amount: 10, step: 10, cycleLength: 7, startDate: `${curYear}-01-01` }
      },
      {
        id: 'weekly-step-52',
        label: t('chPreset52Week'),
        emoji: '📈',
        cfg: { mode: 'weekly-step', days: 52, amount: 10, step: 10, cycleLength: 7, startDate: `${curYear}-01-01` }
      },
      {
        id: 'weekly-flat-year',
        label: t('chPresetWeekFlat'),
        emoji: '🗓️',
        cfg: { mode: 'weekly-flat-step', days: 365, amount: 10, step: 10, cycleLength: 7, startDate: `${curYear}-01-01` }
      },
      {
        id: 'fixed-30',
        label: t('chPreset30Fixed'),
        emoji: '🐷',
        cfg: { mode: 'fixed', days: 30, amount: 100, step: 0, cycleLength: 7, startDate: todayIso }
      }
    ];

    const renderBoxBtn = (idx) => {
      const amt = S.challengeBoxAmount(ch, idx);
      const dt = S.challengeBoxDate(ch, idx);
      const endDt = isWeeklyStep ? S.addDays(dt, 6) : dt;
      const checked = checkedSet.has(idx);
      const isToday = isWeeklyStep ? (todayIso >= dt && todayIso <= endDt) : (dt === todayIso);
      const tag = isWeeklyStep ? `W${idx}` : `D${idx}`;
      const dateLbl = isWeeklyStep ? `${fmtDayShort(dt)}–${fmtDayShort(endDt)}` : fmtDayShort(dt);
      return `
        <button type="button" class="challenge-box ${checked ? 'checked' : ''} ${isToday ? 'is-today' : ''}" data-ch-day="${idx}" title="${tag} (${dt}): ${money(amt)}">
          <span>${tag}${isToday ? ` · ${esc(t('chTodayTag'))}` : ''}</span>
          <strong>${checked ? '✓ ' : ''}${money(amt, amt >= 10000)}</strong>
          <span class="ch-date">${esc(dateLbl)}</span>
        </button>
      `;
    };

    let gridHtml = '';
    if (isWeeklyGrouped) {
      const totalWeeks = Math.ceil(ch.days / cycleLen);
      let weekCards = '';
      for (let w = 0; w < totalWeeks; w++) {
        const startIdx = w * cycleLen + 1;
        const endIdx = Math.min(ch.days, (w + 1) * cycleLen);
        const startDt = S.challengeBoxDate(ch, startIdx);
        const endDt = S.challengeBoxDate(ch, endIdx);
        // Filter by month if selected (show week if any day falls in selected month)
        if (challengeMonthFilter !== 'all') {
          let matches = false;
          for (let i = startIdx; i <= endIdx; i++) {
            if (S.challengeBoxDate(ch, i).startsWith(challengeMonthFilter)) {
              matches = true;
              break;
            }
          }
          if (!matches) continue;
        }
        let weekTotal = 0;
        let weekSaved = 0;
        let weekDone = 0;
        let dayBtns = '';
        for (let i = startIdx; i <= endIdx; i++) {
          const val = S.challengeBoxAmount(ch, i);
          weekTotal += val;
          if (checkedSet.has(i)) {
            weekSaved += val;
            weekDone++;
          }
          dayBtns += renderBoxBtn(i);
        }
        const weekCount = endIdx - startIdx + 1;
        const allWeekDone = weekDone === weekCount;
        weekCards += `
          <div class="week-group-card">
            <div class="week-group-head">
              <div>
                <strong>${esc(t('chWeekLabel'))} ${w + 1} · ${esc(fmtDayShort(startDt))} – ${esc(fmtDayShort(endDt))}</strong>
                <span style="display:block;margin-top:2px">${weekDone}/${weekCount} · ${money(weekSaved)} / ${money(weekTotal)}</span>
              </div>
              <button type="button" class="btn ${allWeekDone ? 'btn-secondary' : 'btn-primary'} btn-sm" data-mark-week="${startIdx}-${endIdx}">
                ${allWeekDone ? '✓ Done' : esc(t('chMarkWeek'))}
              </button>
            </div>
            <div class="week-days-row">${dayBtns}</div>
          </div>
        `;
      }
      gridHtml = `<div class="week-group-list">${weekCards}</div>`;
    } else {
      let boxesHtml = '';
      for (let i = 1; i <= ch.days; i++) {
        const dt = S.challengeBoxDate(ch, i);
        if (challengeMonthFilter !== 'all' && !dt.startsWith(challengeMonthFilter)) continue;
        boxesHtml += renderBoxBtn(i);
      }
      gridHtml = `<div class="challenge-grid ${isWeeklyStep ? 'weekly-step-grid' : ''}">${boxesHtml}</div>`;
    }

    const modePreview = () => {
      const m = ch.mode;
      const b = ch.amount;
      const s = ch.step !== undefined ? ch.step : b;
      const c = cycleLen;
      if (m === 'weekly-cycle') {
        const w1 = [];
        for (let k = 0; k < Math.min(c, 4); k++) w1.push(money(b + k * s));
        return `Day 1–${c}: ${w1.join(', ')} … ${money(b + (c - 1) * s)} → Day ${c + 1} resets to ${money(b)}!`;
      }
      if (m === 'weekly-step') {
        return `W1: ${money(b)} · W2: ${money(b + s)} · W3: ${money(b + 2 * s)} … W${ch.days}: ${money(b + (ch.days - 1) * s)}`;
      }
      if (m === 'weekly-flat-step') {
        return `W1: ${money(b)}/day · W2: ${money(b + s)}/day · W3: ${money(b + 2 * s)}/day …`;
      }
      if (m === 'progressive') {
        return `D1: ${money(b)} · D2: ${money(b + s)} · D3: ${money(b + 2 * s)} …`;
      }
      return `${ch.days} × ${money(b)} = ${money(stats.total)}`;
    };

    const showStepInput = ch.mode !== 'fixed';
    const showCycleInput = ch.mode === 'weekly-cycle' || ch.mode === 'weekly-flat-step';

    el.innerHTML = `
      <div class="hero-card" style="background:linear-gradient(135deg,#2563eb 0%,#4f46e5 100%);box-shadow:0 12px 30px rgba(37,99,235,0.28)">
        <div class="flex-between">
          <div>
            <div class="hero-label">🧩 ${esc(t('challengeTitle'))}</div>
            <div class="hero-amount">${money(stats.saved)}</div>
            <div class="hero-sub">${esc(t('ofTarget'))} ${money(stats.total)} · ${stats.checkedCount}/${ch.days} ${isWeeklyStep ? 'weeks' : esc(t('challengeChecked'))}</div>
          </div>
          <div style="font-size:28px;font-weight:800">${Math.round(stats.percent)}%</div>
        </div>
        <div class="progress-track" style="margin-top:16px;background:rgba(255,255,255,0.24);height:10px">
          <div class="progress-fill" style="width:${stats.percent.toFixed(1)}%;background:#ffffff"></div>
        </div>
      </div>

      <div class="ch-presets">
        ${presets.map((p) => `
          <button type="button" class="ch-preset-btn ${ch.mode === p.cfg.mode && ch.days === p.cfg.days && ch.amount === p.cfg.amount ? 'active' : ''}" data-preset-id="${p.id}">
            <span>${p.emoji}</span>
            <span>${esc(p.label)}</span>
          </button>
        `).join('')}
      </div>

      <div class="card mt-12">
        <form id="challengeConfigForm">
          <div class="form-group">
            <label class="form-label" for="chModeSelect">${esc(t('challengeMode'))}</label>
            <select class="form-select" id="chModeSelect">
              <option value="weekly-cycle" ${ch.mode === 'weekly-cycle' ? 'selected' : ''}>🔄 ${esc(t('chModeWeeklyCycle'))}</option>
              <option value="weekly-step" ${ch.mode === 'weekly-step' ? 'selected' : ''}>📈 ${esc(t('chModeWeeklyStep'))}</option>
              <option value="weekly-flat-step" ${ch.mode === 'weekly-flat-step' ? 'selected' : ''}>🗓️ ${esc(t('chModeWeeklyFlat'))}</option>
              <option value="fixed" ${ch.mode === 'fixed' ? 'selected' : ''}>🐷 ${esc(t('challengeFixed'))}</option>
              <option value="progressive" ${ch.mode === 'progressive' ? 'selected' : ''}>⬆️ ${esc(t('challengeProgressive'))}</option>
            </select>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="chStartDateInput">${esc(t('chStartDate'))}</label>
              <input class="form-input" id="chStartDateInput" type="date" value="${esc(ch.startDate || `${curYear}-01-01`)}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="chDaysInput" id="chDaysLabel">${isWeeklyStep ? esc(t('chWeeksCount')) : esc(t('challengeBoxes'))}</label>
              <input class="form-input" id="chDaysInput" type="number" min="${isWeeklyStep ? 4 : 7}" max="${isWeeklyStep ? 104 : 366}" value="${ch.days}" required />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="chAmountInput">${esc(t('chBaseAmount'))}</label>
              <input class="form-input" id="chAmountInput" type="number" min="1" step="any" value="${ch.amount}" required />
            </div>
            <div class="form-group" id="chStepGroup" ${showStepInput ? '' : 'hidden'}>
              <label class="form-label" for="chStepInput">${esc(t('chStepAmount'))}</label>
              <input class="form-input" id="chStepInput" type="number" min="0" step="any" value="${ch.step !== undefined ? ch.step : ch.amount}" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group" id="chCycleGroup" ${showCycleInput ? '' : 'hidden'}>
              <label class="form-label" for="chCycleInput">${esc(t('chCycleLength'))}</label>
              <input class="form-input" id="chCycleInput" type="number" min="2" max="31" value="${cycleLen}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="chLinkGoalSelect">${esc(t('chooseGoal'))} (Optional)</label>
              <select class="form-select" id="chLinkGoalSelect">
                <option value="">— None —</option>
                ${state.goals.map((g) => `<option value="${esc(g.id)}" ${ch.linkedGoalId === g.id ? 'selected' : ''}>${esc(g.emoji)} ${esc(g.name)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="calc-preview" id="chLivePreview">
            ✨ ${esc(modePreview())}<br/>
            <strong>${esc(t('chPlanTotal'))}: ${money(stats.total)}</strong>
          </div>

          <div class="flex-between" style="flex-wrap:wrap">
            <span class="text-sm text-muted">${esc(t('challengeProgressNote'))}</span>
            <button type="submit" class="btn btn-primary btn-sm">${esc(t('applyChallenge'))}</button>
          </div>
        </form>
      </div>

      ${monthSet.length > 1 ? `
      <div class="month-filter-row">
        <button type="button" class="chip ${challengeMonthFilter === 'all' ? 'active' : ''}" data-ch-month="all">${esc(t('chAllMonths'))}</button>
        ${monthSet.map((m) => `
          <button type="button" class="chip ${challengeMonthFilter === m.key ? 'active' : ''}" data-ch-month="${m.key}">${esc(m.label)}</button>
        `).join('')}
      </div>
      ` : ''}

      ${gridHtml}
    `;

    // Presets click
    el.querySelectorAll('[data-preset-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presets.find((x) => x.id === btn.getAttribute('data-preset-id'));
        if (!p) return;
        state.challenge = {
          ...p.cfg,
          checked: [],
          linkedGoalId: state.challenge.linkedGoalId || ''
        };
        challengeMonthFilter = 'all';
        persist();
        toast(`${p.emoji} ${p.label}`);
        renderChallenge();
      });
    });

    // Dynamic form visibility & live preview
    const modeSel = document.getElementById('chModeSelect');
    const updateChallengePreview = () => {
      const m = modeSel.value;
      const isWS = m === 'weekly-step';
      const isCyc = m === 'weekly-cycle' || m === 'weekly-flat-step';
      document.getElementById('chStepGroup').hidden = m === 'fixed';
      document.getElementById('chCycleGroup').hidden = !isCyc;
      document.getElementById('chDaysLabel').textContent = isWS ? t('chWeeksCount') : t('challengeBoxes');
      const dInp = document.getElementById('chDaysInput');
      dInp.min = isWS ? '4' : '7';
      dInp.max = isWS ? '104' : '366';

      const tempCh = {
        mode: m,
        days: Math.min(isWS ? 104 : 366, Math.max(isWS ? 4 : 7, parseInt(dInp.value, 10) || (isWS ? 52 : 30))),
        amount: Math.max(1, Number(document.getElementById('chAmountInput').value) || 10),
        step: Math.max(0, Number(document.getElementById('chStepInput').value) || 0),
        cycleLength: Math.min(31, Math.max(2, parseInt(document.getElementById('chCycleInput').value, 10) || 7))
      };
      const st = S.getChallengeStats(tempCh);
      const b = tempCh.amount;
      const s = tempCh.step;
      const c = tempCh.cycleLength;
      let line = '';
      if (m === 'weekly-cycle') line = `Day 1–${c}: ${money(b)}, ${money(b + s)} … ${money(b + (c - 1) * s)} → resets to ${money(b)}!`;
      else if (m === 'weekly-step') line = `W1: ${money(b)} · W2: ${money(b + s)} · W3: ${money(b + 2 * s)} … W${tempCh.days}: ${money(b + (tempCh.days - 1) * s)}`;
      else if (m === 'weekly-flat-step') line = `W1: ${money(b)}/day · W2: ${money(b + s)}/day · W3: ${money(b + 2 * s)}/day …`;
      else if (m === 'progressive') line = `D1: ${money(b)} · D2: ${money(b + s)} · D3: ${money(b + 2 * s)} …`;
      else line = `${tempCh.days} × ${money(b)} = ${money(st.total)}`;
      document.getElementById('chLivePreview').innerHTML = `✨ ${esc(line)}<br/><strong>${esc(t('chPlanTotal'))}: ${money(st.total)}</strong>`;
    };
    modeSel.addEventListener('change', () => {
      const m = modeSel.value;
      const dInp = document.getElementById('chDaysInput');
      if (m === 'weekly-step' && Number(dInp.value) > 104) dInp.value = 52;
      else if ((m === 'weekly-cycle' || m === 'weekly-flat-step') && Number(dInp.value) < 60) dInp.value = 365;
      updateChallengePreview();
    });
    ['chDaysInput', 'chAmountInput', 'chStepInput', 'chCycleInput'].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) inp.addEventListener('input', updateChallengePreview);
    });

    // Month filter pills
    el.querySelectorAll('[data-ch-month]').forEach((btn) => {
      btn.addEventListener('click', () => {
        challengeMonthFilter = btn.getAttribute('data-ch-month');
        renderChallenge();
      });
    });

    // Toggle individual box
    const toggleBox = (idx, checkedTargetSet, silent) => {
      const amt = S.challengeBoxAmount(state.challenge, idx);
      const dt = S.challengeBoxDate(state.challenge, idx);
      const linked = state.goals.find((g) => g.id === state.challenge.linkedGoalId);
      const tag = `ch:${state.challenge.mode}:${idx}`;
      if (checkedTargetSet.has(idx)) {
        checkedTargetSet.delete(idx);
        if (linked) {
          const prevLen = state.transactions.length;
          state.transactions = state.transactions.filter((tx) => tx.challengeKey !== tag);
          if (!silent && state.transactions.length < prevLen) toast(t('chUnlinkUndo'));
        }
      } else {
        checkedTargetSet.add(idx);
        if (linked) {
          state.transactions.push({
            id: S.uid('tx'),
            goalId: linked.id,
            type: 'deposit',
            amount: amt,
            date: dt,
            note: `${isWeeklyStep ? 'Week' : 'Day'} ${idx} (${fmtDayShort(dt)})`,
            challengeKey: tag
          });
          if (!silent) toast(`${t('addedToast')} ${linked.name} (+${money(amt)})`);
        }
      }
    };

    el.querySelectorAll('[data-ch-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const day = Number(btn.getAttribute('data-ch-day'));
        const set = new Set(state.challenge.checked || []);
        toggleBox(day, set, false);
        if (set.size === state.challenge.days) {
          fireConfetti();
          toast(`🎉 ${t('challengeTitle')} ${t('completed')}!`);
        }
        state.challenge.checked = Array.from(set).sort((a, b) => a - b);
        persist();
        renderChallenge();
        updateHeader();
      });
    });

    // One-tap Mark Week
    el.querySelectorAll('[data-mark-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [startStr, endStr] = btn.getAttribute('data-mark-week').split('-');
        const startIdx = Number(startStr);
        const endIdx = Number(endStr);
        const set = new Set(state.challenge.checked || []);
        let allDone = true;
        for (let i = startIdx; i <= endIdx; i++) {
          if (!set.has(i)) { allDone = false; break; }
        }
        let deltaCount = 0;
        let deltaAmt = 0;
        for (let i = startIdx; i <= endIdx; i++) {
          if (allDone && set.has(i)) {
            toggleBox(i, set, true);
            deltaCount++;
          } else if (!allDone && !set.has(i)) {
            toggleBox(i, set, true);
            deltaCount++;
            deltaAmt += S.challengeBoxAmount(state.challenge, i);
          }
        }
        state.challenge.checked = Array.from(set).sort((a, b) => a - b);
        persist();
        if (!allDone && deltaCount > 0) {
          toast(`✓ Marked ${deltaCount} days (+${money(deltaAmt)})`);
          if (set.size === state.challenge.days) fireConfetti();
        }
        renderChallenge();
        updateHeader();
      });
    });

    document.getElementById('challengeConfigForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const newMode = document.getElementById('chModeSelect').value;
      const isWS = newMode === 'weekly-step';
      const newDays = Math.min(isWS ? 104 : 366, Math.max(isWS ? 4 : 7, parseInt(document.getElementById('chDaysInput').value, 10) || (isWS ? 52 : 30)));
      const newAmount = Math.max(1, Number(document.getElementById('chAmountInput').value) || 10);
      const newStep = Math.max(0, Number(document.getElementById('chStepInput').value) || 0);
      const newCycle = Math.min(31, Math.max(2, parseInt(document.getElementById('chCycleInput').value, 10) || 7));
      const newStart = document.getElementById('chStartDateInput').value || `${curYear}-01-01`;
      const newLink = document.getElementById('chLinkGoalSelect').value || '';

      const settingsChanged =
        newDays !== ch.days ||
        newAmount !== ch.amount ||
        newStep !== ch.step ||
        newCycle !== ch.cycleLength ||
        newStart !== ch.startDate ||
        newMode !== ch.mode;

      state.challenge = {
        days: newDays,
        amount: newAmount,
        step: newStep,
        cycleLength: newCycle,
        startDate: newStart,
        mode: newMode,
        checked: settingsChanged ? [] : ch.checked,
        linkedGoalId: newLink
      };
      challengeMonthFilter = 'all';
      persist();
      toast(t('savedToast'));
      renderChallenge();
    });
  }

  // ---- HISTORY VIEW ----
  function renderHistory() {
    const el = document.getElementById('view-history');

    // Last 6 months chart
    const now = new Date();
    const months = [];
    let maxVal = 100;
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const val = Math.max(0, S.getSavedInMonth(state, d.getFullYear(), d.getMonth()));
      if (val > maxVal) maxVal = val;
      months.push({ label: d.toLocaleDateString(undefined, { month: 'short' }), value: val });
    }

    const q = historyQuery.trim().toLowerCase();
    const goalMap = new Map(state.goals.map((g) => [g.id, g.name]));
    const filtered = state.transactions
      .filter((tx) => {
        if (historyFilter !== 'all' && tx.type !== historyFilter) return false;
        if (!q) return true;
        const gName = (goalMap.get(tx.goalId) || '').toLowerCase();
        const note = (tx.note || '').toLowerCase();
        return gName.includes(q) || note.includes(q) || (tx.date || '').includes(q);
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));

    el.innerHTML = `
      <div class="card">
        <h3 style="margin:0;font-size:15px">${esc(t('historyChartTitle'))}</h3>
        <div class="chart-bars">
          ${months.map((m) => `
            <div class="chart-col">
              <span class="chart-val">${m.value > 0 ? money(m.value, true) : ''}</span>
              <div class="chart-bar-wrap">
                <div class="chart-bar" style="height:${Math.max(4, (m.value / maxVal) * 100).toFixed(1)}%"></div>
              </div>
              <span class="chart-lbl">${esc(m.label)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card mt-12">
        <div class="flex-between" style="flex-wrap:wrap;gap:10px">
          <div class="filter-bar" style="margin:0">
            <button type="button" class="chip ${historyFilter === 'all' ? 'active' : ''}" data-hfilter="all">${esc(t('all'))}</button>
            <button type="button" class="chip ${historyFilter === 'deposit' ? 'active' : ''}" data-hfilter="deposit">${esc(t('deposit'))}</button>
            <button type="button" class="chip ${historyFilter === 'withdraw' ? 'active' : ''}" data-hfilter="withdraw">${esc(t('withdraw'))}</button>
          </div>
          <input class="form-input" id="historySearchInput" type="search" value="${esc(historyQuery)}" placeholder="${esc(t('searchPlaceholder'))}" style="max-width:240px" />
        </div>
      </div>

      <div class="section-head">
        <h2>${esc(t('transactionLog'))} (${filtered.length})</h2>
        <button type="button" class="link-btn" id="histExportCsvBtn">${esc(t('exportCsv'))}</button>
      </div>

      ${filtered.length
        ? `<div class="tx-list">${filtered.map((tx) => renderTxItem(tx, true)).join('')}</div>`
        : `<div class="card empty-state">
            <div class="empty-emoji">🧾</div>
            <h3>${esc(t('noTxTitle'))}</h3>
            <p>${esc(t('noTxSub'))}</p>
          </div>`}
    `;

    bindCommonEvents(el);
    el.querySelectorAll('[data-hfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        historyFilter = btn.getAttribute('data-hfilter');
        renderHistory();
      });
    });
    const search = document.getElementById('historySearchInput');
    if (search) {
      search.addEventListener('input', () => {
        historyQuery = search.value;
        const pos = search.selectionStart;
        renderHistory();
        const s2 = document.getElementById('historySearchInput');
        if (s2) {
          s2.focus();
          try { s2.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }
    const csvBtn = document.getElementById('histExportCsvBtn');
    if (csvBtn) csvBtn.addEventListener('click', downloadCSV);
  }

  // ---- SETTINGS VIEW ----
  function renderSettings() {
    const el = document.getElementById('view-settings');
    el.innerHTML = `
      <div class="settings-group">
        <div class="settings-group-title">${esc(t('settingsPreferences'))}</div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('language'))}</strong>
          </div>
          <select class="form-select" id="setLangSelect" style="max-width:190px">
            ${window.LANGUAGES.map((l) => `<option value="${l.code}" ${state.settings.language === l.code ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}
          </select>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('currency'))}</strong>
          </div>
          <select class="form-select" id="setCurrencySelect" style="max-width:190px">
            ${window.CURRENCIES.map((c) => `<option value="${c.code}" ${state.settings.currency === c.code ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
          </select>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('theme'))}</strong>
          </div>
          <div class="flex-gap">
            <button type="button" class="chip ${state.settings.theme === 'light' ? 'active' : ''}" data-set-theme="light">${esc(t('themeLight'))}</button>
            <button type="button" class="chip ${state.settings.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">${esc(t('themeDark'))}</button>
          </div>
        </div>

        <div class="settings-row" style="flex-direction:column;align-items:stretch">
          <div class="settings-row-info">
            <strong>${esc(t('defaultDaily'))}</strong>
            <span>${esc(t('defaultDailyDesc'))}</span>
          </div>
          <div class="flex-gap">
            <input class="form-input" id="setQuickAmountsInput" type="text" value="${esc(state.settings.quickAmounts.join(', '))}" />
            <button type="button" class="btn btn-primary btn-sm" id="saveQuickAmountsBtn">${esc(t('updateAmount'))}</button>
          </div>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">🔔 ${esc(t('dailyReminder'))}</div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('dailyReminder'))}</strong>
            <span>${esc(getNotificationStatusText())}</span>
          </div>
          <label class="switch" aria-label="${esc(t('dailyReminder'))}">
            <input type="checkbox" id="setRemEnabled" ${state.settings.reminder.enabled ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('reminderTime'))}</strong>
          </div>
          <div class="flex-gap">
            <input class="form-input" id="setRemTime" type="time" value="${esc(state.settings.reminder.time || '20:00')}" style="width:130px" />
            <button type="button" class="btn btn-secondary btn-sm" id="btnTestReminder">${esc(t('testReminder'))}</button>
          </div>
        </div>

        <div class="settings-row" style="flex-direction:column;align-items:stretch">
          <div class="settings-row-info">
            <strong>${esc(t('reminderMessage'))}</strong>
          </div>
          <div class="flex-gap">
            <input class="form-input" id="setRemMsg" type="text" value="${esc(state.settings.reminder.message || '')}" placeholder="${esc(t('reminderDefaultMsg'))}" />
            <button type="button" class="btn btn-primary btn-sm" id="btnSaveRemMsg">${esc(t('save'))}</button>
          </div>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">🔒 ${esc(t('pinLock'))}</div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('pinLock'))} · ${state.settings.pin.enabled ? esc(t('pinEnabled')) : esc(t('pinDisabled'))}</strong>
            <span>${esc(t('pinLockDesc'))}</span>
          </div>
          <div class="flex-gap">
            ${state.settings.pin.enabled
              ? `<button type="button" class="btn btn-secondary btn-sm" id="btnLockNow">${ICONS.lock} ${esc(t('lockApp'))}</button>
                 <button type="button" class="btn btn-secondary btn-sm" id="btnChangePin">${esc(t('changePin'))}</button>
                 <button type="button" class="btn btn-danger btn-sm" id="btnDisablePin">${esc(t('disablePin'))}</button>`
              : `<button type="button" class="btn btn-primary btn-sm" id="btnSetPin">${ICONS.lock} ${esc(t('setPin'))}</button>`}
          </div>
        </div>

        ${state.settings.pin.enabled ? `
        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('autoLockOnReturn'))}</strong>
          </div>
          <label class="switch" aria-label="${esc(t('autoLockOnReturn'))}">
            <input type="checkbox" id="setPinAutoLock" ${state.settings.pin.autoLock ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>
        ` : ''}
      </div>

      <div class="settings-group">
        <div class="settings-group-title">🔁 ${esc(t('autoSaveRules'))}</div>
        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${(state.autoSaveRules || []).length} ${esc(t('autoSaveRules'))}</strong>
            <span>${esc(t('autoSaveDesc'))}</span>
          </div>
          <div class="flex-gap">
            <button type="button" class="btn btn-secondary btn-sm" id="btnSettingsRunAuto">${esc(t('runDueNow'))}</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnSettingsAddAuto">+ ${esc(t('newAutoSave'))}</button>
          </div>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">📱 ${esc(t('androidApkTitle'))}</div>
        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('androidApkTitle'))} (Capacitor)</strong>
            <span>${esc(t('androidApkDesc'))}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnAndroidGuide">${ICONS.smartphone} ${esc(t('viewBuildSteps'))}</button>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">${esc(t('settingsData'))}</div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('exportJson'))}</strong>
            <span>${esc(t('exportJsonDesc'))}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportJson">${ICONS.download} JSON</button>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('importJson'))}</strong>
            <span>${esc(t('importJsonDesc'))}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnImportJson">${ICONS.upload} JSON</button>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('exportCsv'))}</strong>
            <span>${esc(t('exportCsvDesc'))}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportCsv">${ICONS.download} CSV</button>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('resetDemo'))}</strong>
            <span>${esc(t('resetDemoDesc'))}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnResetDemo">${esc(t('load'))}</button>
        </div>

        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('clearAll'))}</strong>
            <span>${esc(t('clearAllDesc'))}</span>
          </div>
          <button type="button" class="btn btn-danger btn-sm" id="btnClearAll">${esc(t('clearAll'))}</button>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">${esc(t('settingsAbout'))}</div>
        <div class="settings-row">
          <div class="settings-row-info">
            <strong>${esc(t('appName'))} — ${esc(t('appTagline'))}</strong>
            <span>${esc(t('privacyNote'))}</span>
          </div>
        </div>
      </div>
    `;

    document.getElementById('setLangSelect').addEventListener('change', (e) => {
      state.settings.language = e.target.value;
      persist();
      applyStaticIconsAndI18n();
      renderCurrentView();
      toast(t('savedToast'));
    });

    document.getElementById('setCurrencySelect').addEventListener('change', (e) => {
      state.settings.currency = e.target.value;
      persist();
      renderCurrentView();
      toast(t('savedToast'));
    });

    el.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settings.theme = btn.getAttribute('data-set-theme');
        persist();
        applyTheme();
        renderSettings();
      });
    });

    document.getElementById('saveQuickAmountsBtn').addEventListener('click', () => {
      const raw = document.getElementById('setQuickAmountsInput').value;
      const parsed = raw.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0).slice(0, 6);
      if (!parsed.length) return;
      state.settings.quickAmounts = parsed;
      quickSelectedAmount = parsed[0];
      persist();
      toast(t('savedToast'));
      renderSettings();
    });

    document.getElementById('btnExportJson').addEventListener('click', () => {
      downloadFile(`money-saver-backup-${S.todayStr()}.json`, JSON.stringify(state, null, 2), 'application/json');
      toast(t('savedToast'));
    });
    document.getElementById('btnImportJson').addEventListener('click', () => {
      document.getElementById('importFileInput').click();
    });
    document.getElementById('btnExportCsv').addEventListener('click', downloadCSV);
    document.getElementById('btnResetDemo').addEventListener('click', () => {
      const demo = S.defaultState();
      state.goals = demo.goals;
      state.transactions = demo.transactions;
      state.challenge = demo.challenge;
      persist();
      toast(t('savedToast'));
      switchView('home');
    });
    document.getElementById('btnClearAll').addEventListener('click', () => {
      if (!confirm(t('confirmClearAll'))) return;
      state.goals = [];
      state.transactions = [];
      state.autoSaveRules = [];
      state.challenge.checked = [];
      state.challenge.linkedGoalId = '';
      persist();
      toast(t('deletedToast'));
      switchView('home');
    });

    // Reminder controls
    const remEnabled = document.getElementById('setRemEnabled');
    if (remEnabled) {
      remEnabled.addEventListener('change', async () => {
        state.settings.reminder.enabled = remEnabled.checked;
        if (remEnabled.checked && 'Notification' in window && Notification.permission === 'default') {
          try { await Notification.requestPermission(); } catch (_) {}
        }
        persist();
        syncNativeReminder();
        renderSettings();
        toast(t('savedToast'));
      });
    }
    const remTime = document.getElementById('setRemTime');
    if (remTime) {
      remTime.addEventListener('change', () => {
        state.settings.reminder.time = remTime.value || '20:00';
        state.settings.reminder.lastShownDate = '';
        persist();
        syncNativeReminder();
        toast(t('savedToast'));
      });
    }
    const btnSaveRemMsg = document.getElementById('btnSaveRemMsg');
    if (btnSaveRemMsg) {
      btnSaveRemMsg.addEventListener('click', () => {
        state.settings.reminder.message = document.getElementById('setRemMsg').value.trim();
        persist();
        syncNativeReminder();
        toast(t('savedToast'));
      });
    }
    const btnTestRem = document.getElementById('btnTestReminder');
    if (btnTestRem) {
      btnTestRem.addEventListener('click', () => {
        reminderDismissed = false;
        reminderBannerForced = true;
        triggerReminderNotification(true);
        toast(`🔔 ${state.settings.reminder.message || t('reminderDefaultMsg')}`);
      });
    }

    // PIN Lock controls
    const btnSetPin = document.getElementById('btnSetPin');
    if (btnSetPin) btnSetPin.addEventListener('click', startSetupPinFlow);
    const btnLockNow = document.getElementById('btnLockNow');
    if (btnLockNow) btnLockNow.addEventListener('click', lockAppNow);
    const btnChangePin = document.getElementById('btnChangePin');
    if (btnChangePin) btnChangePin.addEventListener('click', startChangePinFlow);
    const btnDisablePin = document.getElementById('btnDisablePin');
    if (btnDisablePin) btnDisablePin.addEventListener('click', startDisablePinFlow);
    const setPinAutoLock = document.getElementById('setPinAutoLock');
    if (setPinAutoLock) {
      setPinAutoLock.addEventListener('change', () => {
        state.settings.pin.autoLock = setPinAutoLock.checked;
        persist();
        toast(t('savedToast'));
      });
    }

    // Auto-Save shortcuts in Settings
    const btnSetAddAuto = document.getElementById('btnSettingsAddAuto');
    if (btnSetAddAuto) btnSetAddAuto.addEventListener('click', () => openAutoSaveModal());
    const btnSetRunAuto = document.getElementById('btnSettingsRunAuto');
    if (btnSetRunAuto) btnSetRunAuto.addEventListener('click', () => runAutoSaves(true));

    // Android APK guide modal
    const btnAndroidGuide = document.getElementById('btnAndroidGuide');
    if (btnAndroidGuide) btnAndroidGuide.addEventListener('click', openAndroidGuideModal);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadCSV() {
    downloadFile(`money-saver-history-${S.todayStr()}.csv`, S.exportCSV(state), 'text/csv;charset=utf-8');
    toast(t('savedToast'));
  }

  // ---- COMMON CARD/TX EVENTS ----
  function bindCommonEvents(root) {
    root.querySelectorAll('[data-quick-goal]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const gid = btn.getAttribute('data-quick-goal');
        const amt = Number(btn.getAttribute('data-quick-amt'));
        addTransaction(gid, 'deposit', amt, S.todayStr(), 'Daily saving');
      });
    });

    root.querySelectorAll('[data-open-goal]').forEach((card) => {
      card.addEventListener('click', () => {
        switchView('goal-detail', card.getAttribute('data-open-goal'));
      });
    });

    root.querySelectorAll('[data-del-tx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-del-tx');
        state.transactions = state.transactions.filter((tx) => tx.id !== id);
        persist();
        toast(t('deletedToast'));
        renderCurrentView();
      });
    });

    root.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-edit-tx');
        const tx = state.transactions.find((x) => x.id === id);
        if (tx) openTxModal(tx.goalId, tx.type, tx);
      });
    });
  }

  function addTransaction(goalId, type, amount, date, note) {
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal || !(amount > 0)) return;

    const beforeSaved = S.getGoalSaved(state, goalId);
    const wasCompleted = beforeSaved >= goal.targetAmount;

    state.transactions.push({
      id: S.uid('tx'),
      goalId,
      type,
      amount: Number(amount),
      date: date || S.todayStr(),
      note: (note || '').trim()
    });
    persist();

    const afterSaved = S.getGoalSaved(state, goalId);
    if (type === 'deposit' && !wasCompleted && afterSaved >= goal.targetAmount) {
      fireConfetti();
      toast(`🎉 ${t('goalCompleted')} — ${goal.name}!`);
    } else if (type === 'deposit') {
      toast(`${t('addedToast')} ${goal.name} (+${money(amount)})`);
    } else {
      toast(`${t('withdrawnToast')} ${goal.name} (-${money(amount)})`);
    }
    renderCurrentView();
  }

  // ---- MODAL HELPERS ----
  function openModal(title, html) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modalBackdrop').hidden = false;
  }

  function closeModal() {
    document.getElementById('modalBackdrop').hidden = true;
    document.getElementById('modalBody').innerHTML = '';
  }

  function openQuickActionModal() {
    openModal(t('quickActionTitle'), `
      <div style="display:flex;flex-direction:column;gap:10px">
        ${state.goals.length ? `
        <button type="button" class="btn btn-primary btn-block" id="qaDepositBtn">
          ${ICONS.plus} ${esc(t('addDepositAction'))}
        </button>` : ''}
        <button type="button" class="btn btn-secondary btn-block" id="qaNewGoalBtn">
          ${ICONS.target} ${esc(t('createGoalAction'))}
        </button>
      </div>
    `);
    const db = document.getElementById('qaDepositBtn');
    if (db) db.addEventListener('click', () => openTxModal(state.goals[0].id, 'deposit'));
    document.getElementById('qaNewGoalBtn').addEventListener('click', () => openGoalModal());
  }

  function openGoalModal(existing) {
    const isEdit = Boolean(existing);
    let selectedEmoji = isEdit ? existing.emoji : '🐷';
    let selectedColor = isEdit ? existing.color : window.GOAL_COLORS[0];
    let planMode = isEdit ? (existing.planMode || 'daily') : 'daily';

    const defaultDeadline = isEdit && existing.deadline ? existing.deadline : S.addDays(S.todayStr(), 100);

    openModal(isEdit ? t('editGoal') : t('newGoal'), `
      ${!isEdit ? `
      <div class="text-sm text-muted" style="font-weight:700;margin-bottom:6px">${esc(t('quickTemplates'))}</div>
      <div class="templates-scroll">
        ${window.GOAL_TEMPLATES.map((tpl, idx) => `
          <button type="button" class="template-pill" data-tpl-idx="${idx}">${tpl.emoji} ${esc(tpl.name)}</button>
        `).join('')}
      </div>
      ` : ''}

      <form id="goalForm">
        <div class="form-group">
          <label class="form-label" for="gfName">${esc(t('goalName'))}</label>
          <input class="form-input" id="gfName" type="text" value="${isEdit ? esc(existing.name) : ''}" placeholder="e.g. Emergency Fund, iPhone, Trip" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="gfTarget">${esc(t('targetAmount'))}</label>
            <input class="form-input" id="gfTarget" type="number" min="1" step="any" value="${isEdit ? esc(existing.targetAmount) : '10000'}" required />
          </div>
          ${!isEdit ? `
          <div class="form-group">
            <label class="form-label" for="gfInitial">${esc(t('initialSaved'))}</label>
            <input class="form-input" id="gfInitial" type="number" min="0" step="any" value="0" />
          </div>
          ` : `
          <div class="form-group">
            <label class="form-label" for="gfFreq">${esc(t('frequency'))}</label>
            <select class="form-select" id="gfFreq">
              <option value="daily" ${existing.frequency === 'daily' ? 'selected' : ''}>${esc(t('freqDaily'))}</option>
              <option value="weekly" ${existing.frequency === 'weekly' ? 'selected' : ''}>${esc(t('freqWeekly'))}</option>
              <option value="monthly" ${existing.frequency === 'monthly' ? 'selected' : ''}>${esc(t('freqMonthly'))}</option>
            </select>
          </div>
          `}
        </div>

        <label class="form-label">${esc(t('dailyPlanMode'))}</label>
        <div class="segmented">
          <button type="button" class="${planMode === 'daily' ? 'active' : ''}" data-plan-mode="daily">${esc(t('modeByDaily'))}</button>
          <button type="button" class="${planMode === 'date' ? 'active' : ''}" data-plan-mode="date">${esc(t('modeByDate'))}</button>
        </div>

        <div class="form-group" id="gfDailyGroup" ${planMode === 'daily' ? '' : 'hidden'}>
          <label class="form-label" for="gfDaily">${esc(t('customDailyAmount'))}</label>
          <input class="form-input" id="gfDaily" type="number" min="1" step="any" value="${isEdit ? esc(existing.dailyAmount || 100) : '100'}" />
        </div>

        <div class="form-group" id="gfDateGroup" ${planMode === 'date' ? '' : 'hidden'}>
          <label class="form-label" for="gfDeadline">${esc(t('deadline'))}</label>
          <input class="form-input" id="gfDeadline" type="date" value="${esc(defaultDeadline)}" min="${S.todayStr()}" />
        </div>

        <div class="calc-preview" id="gfCalcPreview"></div>

        <div class="form-group">
          <label class="form-label">${esc(t('chooseEmoji'))}</label>
          <div class="emoji-picker">
            ${window.GOAL_EMOJIS.map((em) => `<button type="button" class="emoji-option ${em === selectedEmoji ? 'active' : ''}" data-emoji="${em}">${em}</button>`).join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">${esc(t('chooseColor'))}</label>
          <div class="color-picker">
            ${window.GOAL_COLORS.map((c) => `<button type="button" class="color-option ${c === selectedColor ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="gfNote">${esc(t('note'))}</label>
          <input class="form-input" id="gfNote" type="text" value="${isEdit ? esc(existing.note || '') : ''}" placeholder="Short motivation..." />
        </div>

        <div class="flex-gap">
          <button type="button" class="btn btn-secondary" id="gfCancelBtn" style="flex:1">${esc(t('cancel'))}</button>
          <button type="submit" class="btn btn-primary" style="flex:2">${esc(t('saveGoal'))}</button>
        </div>
      </form>
    `);

    const updatePreview = () => {
      const target = Number(document.getElementById('gfTarget').value) || 0;
      const saved = isEdit ? S.getGoalSaved(state, existing.id) : (Number(document.getElementById('gfInitial')?.value) || 0);
      const rem = Math.max(0, target - saved);
      const previewEl = document.getElementById('gfCalcPreview');
      if (target <= 0) {
        previewEl.textContent = '';
        return;
      }
      if (planMode === 'daily') {
        const daily = Math.max(1, Number(document.getElementById('gfDaily').value) || 100);
        const days = Math.ceil(rem / daily);
        const fin = S.addDays(S.todayStr(), days);
        previewEl.innerHTML = `✨ Saving <strong>${money(daily)}${esc(t('perDay'))}</strong> (${money(daily * 7)}${esc(t('perWeek'))} · ${money(daily * 30)}${esc(t('perMonth'))}) → finishes in <strong>${days} ${esc(t('days'))}</strong> (${esc(fmtDate(fin))}).`;
      } else {
        const dl = document.getElementById('gfDeadline').value || S.addDays(S.todayStr(), 90);
        const days = Math.max(1, S.daysBetween(S.todayStr(), dl));
        const daily = rem / days;
        previewEl.innerHTML = `🎯 To reach by <strong>${esc(fmtDate(dl))}</strong> (${days} ${esc(t('days'))}) → save <strong>${money(daily)}${esc(t('perDay'))}</strong> (${money(daily * 7)}${esc(t('perWeek'))} · ${money(daily * 30)}${esc(t('perMonth'))}).`;
      }
    };

    const modalBody = document.getElementById('modalBody');
    modalBody.querySelectorAll('[data-tpl-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = window.GOAL_TEMPLATES[Number(btn.getAttribute('data-tpl-idx'))];
        document.getElementById('gfName').value = tpl.name;
        document.getElementById('gfTarget').value = tpl.target;
        document.getElementById('gfDaily').value = tpl.daily;
        selectedEmoji = tpl.emoji;
        selectedColor = tpl.color;
        modalBody.querySelectorAll('[data-emoji]').forEach((x) => x.classList.toggle('active', x.getAttribute('data-emoji') === selectedEmoji));
        modalBody.querySelectorAll('[data-color]').forEach((x) => x.classList.toggle('active', x.getAttribute('data-color') === selectedColor));
        updatePreview();
      });
    });

    modalBody.querySelectorAll('[data-plan-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        planMode = btn.getAttribute('data-plan-mode');
        modalBody.querySelectorAll('[data-plan-mode]').forEach((x) => x.classList.toggle('active', x === btn));
        document.getElementById('gfDailyGroup').hidden = planMode !== 'daily';
        document.getElementById('gfDateGroup').hidden = planMode !== 'date';
        updatePreview();
      });
    });

    modalBody.querySelectorAll('[data-emoji]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedEmoji = btn.getAttribute('data-emoji');
        modalBody.querySelectorAll('[data-emoji]').forEach((x) => x.classList.toggle('active', x === btn));
      });
    });

    modalBody.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedColor = btn.getAttribute('data-color');
        modalBody.querySelectorAll('[data-color]').forEach((x) => x.classList.toggle('active', x === btn));
      });
    });

    ['gfTarget', 'gfInitial', 'gfDaily', 'gfDeadline'].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) inp.addEventListener('input', updatePreview);
    });
    updatePreview();

    document.getElementById('gfCancelBtn').addEventListener('click', closeModal);
    document.getElementById('goalForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('gfName').value.trim();
      const targetAmount = Number(document.getElementById('gfTarget').value);
      if (!name || !(targetAmount > 0)) return;

      const dailyInput = Number(document.getElementById('gfDaily').value) || 100;
      const deadlineInput = document.getElementById('gfDeadline').value || S.addDays(S.todayStr(), 100);
      const note = document.getElementById('gfNote').value.trim();
      const initialSaved = !isEdit ? (Number(document.getElementById('gfInitial').value) || 0) : 0;

      const rem = Math.max(0, targetAmount - (isEdit ? S.getGoalSaved(state, existing.id) : initialSaved));
      const computedDaily = planMode === 'date'
        ? Math.max(1, Math.ceil(rem / Math.max(1, S.daysBetween(S.todayStr(), deadlineInput))))
        : dailyInput;
      const computedDeadline = planMode === 'daily'
        ? S.addDays(S.todayStr(), Math.ceil(rem / Math.max(1, dailyInput)))
        : deadlineInput;

      if (isEdit) {
        existing.name = name;
        existing.emoji = selectedEmoji;
        existing.color = selectedColor;
        existing.targetAmount = targetAmount;
        existing.planMode = planMode;
        existing.dailyAmount = computedDaily;
        existing.deadline = computedDeadline;
        existing.frequency = document.getElementById('gfFreq').value || 'daily';
        existing.note = note;
      } else {
        const newId = S.uid('g');
        state.goals.push({
          id: newId,
          name,
          emoji: selectedEmoji,
          color: selectedColor,
          targetAmount,
          planMode,
          dailyAmount: computedDaily,
          deadline: computedDeadline,
          frequency: 'daily',
          note,
          createdAt: S.todayStr()
        });
        if (initialSaved > 0) {
          state.transactions.push({
            id: S.uid('tx'),
            goalId: newId,
            type: 'deposit',
            amount: initialSaved,
            date: S.todayStr(),
            note: 'Initial deposit'
          });
        }
      }

      persist();
      closeModal();
      toast(t('savedToast'));
      renderCurrentView();
    });
  }

  function openTxModal(defaultGoalId, defaultType, existingTx) {
    const isEdit = Boolean(existingTx);
    let txType = isEdit ? existingTx.type : (defaultType || 'deposit');
    const goalId = isEdit ? existingTx.goalId : (defaultGoalId || (state.goals[0] && state.goals[0].id));
    const goal = state.goals.find((g) => g.id === goalId);
    const defaultAmt = isEdit ? existingTx.amount : (goal ? Math.max(10, Math.round(goal.dailyAmount || 100)) : 100);

    openModal(isEdit ? t('edit') : (txType === 'withdraw' ? t('withdraw') : t('deposit')), `
      <form id="txForm">
        <div class="segmented">
          <button type="button" class="${txType === 'deposit' ? 'active' : ''}" data-tx-type="deposit">↑ ${esc(t('deposit'))}</button>
          <button type="button" class="${txType === 'withdraw' ? 'active' : ''}" data-tx-type="withdraw">↓ ${esc(t('withdraw'))}</button>
        </div>

        <div class="form-group">
          <label class="form-label" for="tfGoal">${esc(t('chooseGoal'))}</label>
          <select class="form-select" id="tfGoal">
            ${state.goals.map((g) => `<option value="${esc(g.id)}" ${g.id === goalId ? 'selected' : ''}>${esc(g.emoji)} ${esc(g.name)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="tfAmount">${esc(t('amount'))}</label>
          <input class="form-input" id="tfAmount" type="number" min="1" step="any" value="${esc(defaultAmt)}" required />
          <div class="quick-save-controls mt-12">
            ${state.settings.quickAmounts.map((amt) => `<button type="button" class="chip" data-tx-chip="${amt}">${money(amt)}</button>`).join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="tfDate">${esc(t('date'))}</label>
          <input class="form-input" id="tfDate" type="date" value="${isEdit ? esc(existingTx.date) : S.todayStr()}" required />
        </div>

        <div class="form-group">
          <label class="form-label" for="tfNote">${esc(t('note'))}</label>
          <input class="form-input" id="tfNote" type="text" value="${isEdit ? esc(existingTx.note || '') : ''}" placeholder="Daily saving, bonus, etc." />
        </div>

        <div class="flex-gap">
          <button type="button" class="btn btn-secondary" id="tfCancelBtn" style="flex:1">${esc(t('cancel'))}</button>
          <button type="submit" class="btn btn-primary" style="flex:2">${esc(t('save'))}</button>
        </div>
      </form>
    `);

    const modalBody = document.getElementById('modalBody');
    modalBody.querySelectorAll('[data-tx-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        txType = btn.getAttribute('data-tx-type');
        modalBody.querySelectorAll('[data-tx-type]').forEach((x) => x.classList.toggle('active', x === btn));
      });
    });
    modalBody.querySelectorAll('[data-tx-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('tfAmount').value = btn.getAttribute('data-tx-chip');
      });
    });
    document.getElementById('tfCancelBtn').addEventListener('click', closeModal);
    document.getElementById('txForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const gId = document.getElementById('tfGoal').value;
      const amt = Number(document.getElementById('tfAmount').value);
      const dt = document.getElementById('tfDate').value || S.todayStr();
      const nt = document.getElementById('tfNote').value.trim();
      if (!gId || !(amt > 0)) return;

      closeModal();
      if (isEdit) {
        existingTx.goalId = gId;
        existingTx.type = txType;
        existingTx.amount = amt;
        existingTx.date = dt;
        existingTx.note = nt;
        persist();
        toast(t('savedToast'));
        renderCurrentView();
      } else {
        addTransaction(gId, txType, amt, dt, nt);
      }
    });
  }

  // ---- RECURRING AUTO-SAVE RULES ----
  function renderAutoSaveSectionHtml() {
    const rules = state.autoSaveRules || [];
    const goalMap = new Map(state.goals.map((g) => [g.id, g]));
    return `
      <div class="section-head">
        <h2>🔁 ${esc(t('autoSaveRules'))}</h2>
        <div class="flex-gap">
          ${rules.length ? `<button type="button" class="link-btn" id="autoSaveRunBtn">${esc(t('runDueNow'))}</button>` : ''}
          <button type="button" class="link-btn" id="autoSaveAddBtn">+ ${esc(t('newAutoSave'))}</button>
        </div>
      </div>
      ${rules.length
        ? `<div class="rule-list">
            ${rules.map((rule) => {
              const g = goalMap.get(rule.goalId);
              const nextDue = S.nextDueDate(rule);
              const freqLabel = rule.frequency === 'weekly' ? t('freqWeekly') : rule.frequency === 'monthly' ? t('freqMonthly') : t('freqDaily');
              return `
                <div class="rule-item ${rule.active ? '' : 'paused'}">
                  <div class="tx-icon deposit" style="font-size:20px">${g ? esc(g.emoji) : '🔁'}</div>
                  <div class="rule-info">
                    <strong>${g ? esc(g.name) : 'Deleted Goal'} · ${money(rule.amount)}</strong>
                    <span>${esc(freqLabel)} · ${rule.active ? `${esc(t('nextDue'))}: ${esc(fmtShortDate(nextDue))}` : esc(t('rulePaused'))}${rule.note ? ' · ' + esc(rule.note) : ''}</span>
                  </div>
                  <div class="tx-actions">
                    <button type="button" class="tx-del-btn" data-toggle-rule="${esc(rule.id)}" aria-label="${rule.active ? 'Pause rule' : 'Resume rule'}" title="${rule.active ? 'Pause rule' : 'Resume rule'}">${rule.active ? ICONS.pause : ICONS.play}</button>
                    <button type="button" class="tx-del-btn" data-edit-rule="${esc(rule.id)}" title="${esc(t('edit'))}">${ICONS.edit}</button>
                    <button type="button" class="tx-del-btn" data-del-rule="${esc(rule.id)}" title="${esc(t('delete'))}">${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`
        : `<div class="card empty-state" style="padding:20px">
            <p style="margin:0 0 12px">${esc(t('noAutoSave'))}</p>
            <button type="button" class="btn btn-secondary btn-sm" id="autoSaveEmptyAddBtn">+ ${esc(t('newAutoSave'))}</button>
          </div>`}
    `;
  }

  function bindAutoSaveEvents(root) {
    const addBtn = root.querySelector('#autoSaveAddBtn');
    if (addBtn) addBtn.addEventListener('click', () => openAutoSaveModal());
    const emptyAdd = root.querySelector('#autoSaveEmptyAddBtn');
    if (emptyAdd) emptyAdd.addEventListener('click', () => openAutoSaveModal());
    const runBtn = root.querySelector('#autoSaveRunBtn');
    if (runBtn) runBtn.addEventListener('click', () => runAutoSaves(true));

    root.querySelectorAll('[data-toggle-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rule = (state.autoSaveRules || []).find((r) => r.id === btn.getAttribute('data-toggle-rule'));
        if (!rule) return;
        rule.active = !rule.active;
        persist();
        toast(rule.active ? t('ruleActive') : t('rulePaused'));
        renderCurrentView();
      });
    });

    root.querySelectorAll('[data-edit-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rule = (state.autoSaveRules || []).find((r) => r.id === btn.getAttribute('data-edit-rule'));
        if (rule) openAutoSaveModal(rule);
      });
    });

    root.querySelectorAll('[data-del-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-rule');
        state.autoSaveRules = (state.autoSaveRules || []).filter((r) => r.id !== id);
        persist();
        toast(t('deletedToast'));
        renderCurrentView();
      });
    });
  }

  function openAutoSaveModal(existing) {
    if (!state.goals.length) {
      toast(t('noGoalsTitle'));
      openGoalModal();
      return;
    }
    const isEdit = Boolean(existing);
    const goalId = isEdit ? existing.goalId : state.goals[0].id;
    const freq = isEdit ? (existing.frequency || 'daily') : 'daily';
    const startDate = isEdit ? (existing.startDate || S.todayStr()) : S.todayStr();

    openModal(isEdit ? t('editAutoSave') : t('newAutoSave'), `
      <form id="autoRuleForm">
        <div class="form-group">
          <label class="form-label" for="arGoal">${esc(t('chooseGoal'))}</label>
          <select class="form-select" id="arGoal">
            ${state.goals.map((g) => `<option value="${esc(g.id)}" ${g.id === goalId ? 'selected' : ''}>${esc(g.emoji)} ${esc(g.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="arAmount">${esc(t('amount'))}</label>
            <input class="form-input" id="arAmount" type="number" min="1" step="any" value="${isEdit ? esc(existing.amount) : '100'}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="arFreq">${esc(t('frequency'))}</label>
            <select class="form-select" id="arFreq">
              <option value="daily" ${freq === 'daily' ? 'selected' : ''}>${esc(t('freqDaily'))}</option>
              <option value="weekly" ${freq === 'weekly' ? 'selected' : ''}>${esc(t('freqWeekly'))}</option>
              <option value="monthly" ${freq === 'monthly' ? 'selected' : ''}>${esc(t('freqMonthly'))}</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="arStart">${esc(t('startDate'))}</label>
          <input class="form-input" id="arStart" type="date" value="${esc(startDate)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="arNote">${esc(t('note'))}</label>
          <input class="form-input" id="arNote" type="text" value="${isEdit ? esc(existing.note || '') : ''}" placeholder="Daily auto saving" />
        </div>
        <div class="flex-gap">
          <button type="button" class="btn btn-secondary" id="arCancelBtn" style="flex:1">${esc(t('cancel'))}</button>
          <button type="submit" class="btn btn-primary" style="flex:2">${esc(t('save'))}</button>
        </div>
      </form>
    `);

    document.getElementById('arCancelBtn').addEventListener('click', closeModal);
    document.getElementById('autoRuleForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const gId = document.getElementById('arGoal').value;
      const amt = Number(document.getElementById('arAmount').value);
      const fq = document.getElementById('arFreq').value || 'daily';
      const st = document.getElementById('arStart').value || S.todayStr();
      const nt = document.getElementById('arNote').value.trim();
      if (!gId || !(amt > 0)) return;

      if (isEdit) {
        existing.goalId = gId;
        existing.amount = amt;
        existing.frequency = fq;
        existing.startDate = st;
        existing.note = nt;
      } else {
        if (!Array.isArray(state.autoSaveRules)) state.autoSaveRules = [];
        state.autoSaveRules.push({
          id: S.uid('ar'),
          goalId: gId,
          amount: amt,
          frequency: fq,
          startDate: st,
          lastAppliedDate: '', // allows immediate catch-up from startDate
          note: nt,
          active: true
        });
      }
      persist();
      closeModal();
      const res = S.applyDueAutoSaves(state, false);
      if (res.count > 0) {
        persist();
        toast(`🔁 ${t('autoAppliedToast')} ${money(res.totalAmount)} (${res.count})`);
      } else {
        toast(t('savedToast'));
      }
      renderCurrentView();
    });
  }

  function runAutoSaves(notifyAlways) {
    const res = S.applyDueAutoSaves(state, false);
    if (res.count > 0) {
      persist();
      toast(`🔁 ${t('autoAppliedToast')} ${money(res.totalAmount)} (${res.count})`);
      renderCurrentView();
    } else if (notifyAlways) {
      toast('All active auto-save rules are up to date');
    }
  }

  // ---- DAILY REMINDER NOTIFICATIONS ----
  function getNotificationStatusText() {
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      return 'Native Android local notification ready';
    }
    if (!('Notification' in window)) return t('notifBlocked');
    if (Notification.permission === 'granted') return t('notifGranted');
    if (Notification.permission === 'denied') return t('notifBlocked');
    return t('notifDefault');
  }

  function isReminderTimeReached(timeStr) {
    const [hh, mm] = (timeStr || '20:00').split(':').map(Number);
    const now = new Date();
    const targetMins = (hh || 20) * 60 + (mm || 0);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    return nowMins >= targetMins;
  }

  function shouldShowReminderBanner(savedToday) {
    if (reminderBannerForced) return true;
    if (reminderDismissed) return false;
    const rem = state.settings.reminder;
    if (!rem || !rem.enabled) return false;
    if (savedToday > 0) return false;
    return isReminderTimeReached(rem.time);
  }

  function triggerReminderNotification(isTest) {
    const msg = (state.settings.reminder && state.settings.reminder.message) || t('reminderDefaultMsg');
    if ('Notification' in window && Notification.permission === 'granted') {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(t('reminderBannerTitle'), {
            body: msg,
            icon: './icon.svg',
            badge: './icon.svg',
            tag: isTest ? 'money-saver-test' : 'money-saver-daily'
          }))
          .catch(() => {
            try { new Notification(t('reminderBannerTitle'), { body: msg, icon: './icon.svg' }); } catch (_) {}
          });
      } else {
        try { new Notification(t('reminderBannerTitle'), { body: msg, icon: './icon.svg' }); } catch (_) {}
      }
    }
    if (currentView === 'home') renderHome();
  }

  function checkScheduledReminder() {
    const rem = state.settings.reminder;
    if (!rem || !rem.enabled) return;
    const today = S.todayStr();
    if (rem.lastShownDate === today) return;
    if (S.getSavedOnDate(state, today) > 0) return;
    if (!isReminderTimeReached(rem.time)) return;
    rem.lastShownDate = today;
    persist();
    triggerReminderNotification(false);
  }

  async function syncNativeReminder() {
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (!plugin) return;
    try {
      await plugin.cancel({ notifications: [{ id: 1001 }] });
      if (!state.settings.reminder.enabled) return;
      const perm = await plugin.requestPermissions();
      if (perm.display !== 'granted') return;
      const [hour, minute] = (state.settings.reminder.time || '20:00').split(':').map(Number);
      await plugin.schedule({
        notifications: [{
          id: 1001,
          title: t('reminderBannerTitle'),
          body: state.settings.reminder.message || t('reminderDefaultMsg'),
          schedule: { on: { hour: hour || 20, minute: minute || 0 }, repeats: true, allowWhileIdle: true },
          smallIcon: 'ic_stat_icon_config_sample'
        }]
      });
    } catch (e) {
      console.warn('Native notification schedule skipped', e);
    }
  }

  // ---- PIN LOCK SYSTEM ----
  function updatePinDots(len, shake) {
    const dotsWrap = document.getElementById('pinDots');
    if (!dotsWrap) return;
    dotsWrap.querySelectorAll('.pin-dot').forEach((d, idx) => d.classList.toggle('filled', idx < len));
    if (shake) {
      dotsWrap.classList.remove('shake');
      void dotsWrap.offsetWidth;
      dotsWrap.classList.add('shake');
    }
  }

  function openPinOverlay({ mode, title, subtitle, cancelable }) {
    const overlay = document.getElementById('pinLockOverlay');
    document.getElementById('pinLockTitle').textContent = title;
    document.getElementById('pinLockSubtitle').textContent = subtitle || '';
    document.getElementById('pinError').textContent = '';
    document.getElementById('pinCancelBtn').style.visibility = cancelable ? 'visible' : 'hidden';
    const hintBtn = document.getElementById('pinHintBtn');
    hintBtn.hidden = !(mode === 'unlock' && state.settings.pin.hint);
    pinSession = { mode, buffer: '', firstPin: '', cancelable };
    updatePinDots(0, false);
    overlay.hidden = false;
  }

  function closePinOverlay() {
    document.getElementById('pinLockOverlay').hidden = true;
    pinSession = null;
  }

  function lockAppNow() {
    if (!state.settings.pin.enabled) return;
    isAppLocked = true;
    closeModal();
    openPinOverlay({
      mode: 'unlock',
      title: t('enterPin'),
      subtitle: t('appName'),
      cancelable: false
    });
  }

  function startSetupPinFlow() {
    openPinOverlay({
      mode: 'setup-1',
      title: t('enterNewPin'),
      subtitle: t('pinLockDesc'),
      cancelable: true
    });
  }

  function startChangePinFlow() {
    openPinOverlay({
      mode: 'change-verify',
      title: t('enterCurrentPin'),
      subtitle: '',
      cancelable: true
    });
  }

  function startDisablePinFlow() {
    openPinOverlay({
      mode: 'disable-verify',
      title: t('enterCurrentPin'),
      subtitle: t('disablePin'),
      cancelable: true
    });
  }

  async function handlePinComplete() {
    if (!pinSession) return;
    const entered = pinSession.buffer;
    const errEl = document.getElementById('pinError');

    if (pinSession.mode === 'unlock') {
      const hash = await S.hashPin(entered, state.settings.pin.salt);
      if (hash === state.settings.pin.hash) {
        isAppLocked = false;
        closePinOverlay();
      } else {
        pinSession.buffer = '';
        errEl.textContent = t('wrongPin');
        updatePinDots(0, true);
      }
      return;
    }

    if (pinSession.mode === 'change-verify' || pinSession.mode === 'disable-verify') {
      const hash = await S.hashPin(entered, state.settings.pin.salt);
      if (hash !== state.settings.pin.hash) {
        pinSession.buffer = '';
        errEl.textContent = t('wrongPin');
        updatePinDots(0, true);
        return;
      }
      if (pinSession.mode === 'disable-verify') {
        state.settings.pin = { enabled: false, hash: '', salt: '', hint: '', autoLock: true };
        persist();
        closePinOverlay();
        updateHeader();
        renderCurrentView();
        toast(t('pinDisabledToast'));
      } else {
        pinSession.mode = 'setup-1';
        pinSession.buffer = '';
        document.getElementById('pinLockTitle').textContent = t('enterNewPin');
        errEl.textContent = '';
        updatePinDots(0, false);
      }
      return;
    }

    if (pinSession.mode === 'setup-1') {
      pinSession.firstPin = entered;
      pinSession.buffer = '';
      pinSession.mode = 'setup-2';
      document.getElementById('pinLockTitle').textContent = t('confirmNewPin');
      errEl.textContent = '';
      updatePinDots(0, false);
      return;
    }

    if (pinSession.mode === 'setup-2') {
      if (entered !== pinSession.firstPin) {
        pinSession.buffer = '';
        pinSession.firstPin = '';
        pinSession.mode = 'setup-1';
        document.getElementById('pinLockTitle').textContent = t('enterNewPin');
        errEl.textContent = t('pinMismatch');
        updatePinDots(0, true);
        return;
      }
      const salt = S.makeSalt();
      const hash = await S.hashPin(entered, salt);
      closePinOverlay();
      openModal(t('setPin'), `
        <form id="pinHintForm">
          <div class="form-group">
            <label class="form-label" for="pinHintInput">${esc(t('pinHintLabel'))}</label>
            <input class="form-input" id="pinHintInput" type="text" placeholder="e.g. Birth year" />
          </div>
          <p class="text-sm text-muted" style="margin:0 0 14px">${esc(t('privacyNote'))}</p>
          <button type="submit" class="btn btn-primary btn-block">${esc(t('save'))}</button>
        </form>
      `);
      document.getElementById('pinHintForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const hint = document.getElementById('pinHintInput').value.trim();
        state.settings.pin = { enabled: true, hash, salt, hint, autoLock: true };
        persist();
        closeModal();
        updateHeader();
        renderCurrentView();
        toast(`🔒 ${t('pinSetToast')}`);
      });
    }
  }

  function pushPinDigit(digit) {
    if (!pinSession || pinSession.buffer.length >= 4) return;
    pinSession.buffer += digit;
    document.getElementById('pinError').textContent = '';
    updatePinDots(pinSession.buffer.length, false);
    if (pinSession.buffer.length === 4) {
      setTimeout(handlePinComplete, 120);
    }
  }

  function openAndroidGuideModal() {
    openModal(t('androidApkTitle'), `
      <div style="font-size:13px;line-height:1.55">
        <p style="margin-top:0">${esc(t('androidApkDesc'))}</p>
        <p><strong>Option 1 — GitHub Actions (No Android Studio needed):</strong></p>
        <ol style="padding-left:18px;margin:6px 0 14px">
          <li>Push this folder to a GitHub repo.</li>
          <li>Open the <strong>Actions</strong> tab → run <strong>Build Android APK</strong>.</li>
          <li>Download the generated <code>MoneySaver-debug.apk</code> artifact and install on your phone!</li>
        </ol>
        <p><strong>Option 2 — Local Capacitor CLI:</strong></p>
        <pre style="background:var(--bg-subtle);padding:12px;border-radius:12px;overflow-x:auto;font-size:12px">npm install
node scripts/prepare-www.mjs
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug</pre>
        <p class="text-muted text-sm" style="margin-bottom:0">Full instructions saved in <code>ANDROID_BUILD_GUIDE.md</code>.</p>
      </div>
    `);
  }

  // ---- BOOTSTRAP ----
  function init() {
    applyTheme();
    applyStaticIconsAndI18n();

    // Auto-run due recurring auto-save rules
    const autoRes = S.applyDueAutoSaves(state, false);
    if (autoRes.count > 0) persist();

    // Navigation buttons
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });

    document.getElementById('sidebarNewGoalBtn').addEventListener('click', () => openGoalModal());
    document.getElementById('mobileFabBtn').addEventListener('click', openQuickActionModal);
    document.getElementById('headerStreakPill').addEventListener('click', () => switchView('history'));
    document.getElementById('headerLockBtn').addEventListener('click', lockAppNow);
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      persist();
      applyTheme();
      if (currentView === 'settings') renderSettings();
    });

    // PIN Keypad wiring
    document.querySelectorAll('[data-pin-digit]').forEach((btn) => {
      btn.addEventListener('click', () => pushPinDigit(btn.getAttribute('data-pin-digit')));
    });
    document.getElementById('pinBackspaceBtn').addEventListener('click', () => {
      if (!pinSession || !pinSession.buffer.length) return;
      pinSession.buffer = pinSession.buffer.slice(0, -1);
      updatePinDots(pinSession.buffer.length, false);
    });
    document.getElementById('pinCancelBtn').addEventListener('click', () => {
      if (pinSession && pinSession.cancelable) closePinOverlay();
    });
    document.getElementById('pinHintBtn').addEventListener('click', () => {
      if (state.settings.pin.hint) {
        document.getElementById('pinLockSubtitle').textContent = `Hint: ${state.settings.pin.hint}`;
      }
    });

    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (pinSession) {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          pushPinDigit(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          if (pinSession.buffer.length) {
            pinSession.buffer = pinSession.buffer.slice(0, -1);
            updatePinDots(pinSession.buffer.length, false);
          }
        } else if (e.key === 'Escape' && pinSession.cancelable) {
          closePinOverlay();
        }
        return;
      }
      if (e.key === 'Escape' && !document.getElementById('modalBackdrop').hidden) closeModal();
    });

    document.getElementById('importFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          state = S.normalizeState(parsed);
          persist();
          applyTheme();
          applyStaticIconsAndI18n();
          renderCurrentView();
          toast(t('savedToast'));
        } catch (err) {
          toast('Invalid backup file');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Lock / auto-save catch-up on tab return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        runAutoSaves(false);
        checkScheduledReminder();
        if (state.settings.pin.enabled && state.settings.pin.autoLock && !isAppLocked && !pinSession) {
          lockAppNow();
        }
      }
    });

    // Periodic reminder check every 30s while open
    setInterval(checkScheduledReminder, 30000);
    syncNativeReminder();

    // Register service worker for offline PWA install
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    renderCurrentView();

    if (autoRes.count > 0) {
      toast(`🔁 ${t('autoAppliedToast')} ${money(autoRes.totalAmount)} (${autoRes.count})`);
    }
    checkScheduledReminder();

    // Initial PIN lock screen when reopening app
    if (state.settings.pin.enabled && state.settings.pin.autoLock) {
      lockAppNow();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
