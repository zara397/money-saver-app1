(function () {
  const STORAGE_KEY = 'money_saver_app_state_v1';

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(dateStr, days) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function daysBetween(startStr, endStr) {
    const a = new Date(startStr + 'T00:00:00');
    const b = new Date(endStr + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function defaultState() {
    const today = todayStr();
    const g1 = uid('g');
    const g2 = uid('g');
    const g3 = uid('g');
    return {
      settings: {
        language: 'en',
        currency: 'INR',
        theme: 'light',
        quickAmounts: [50, 100, 200, 500],
        reminder: {
          enabled: false,
          time: '20:00',
          message: '',
          lastShownDate: ''
        },
        pin: {
          enabled: false,
          hash: '',
          salt: '',
          hint: '',
          autoLock: true
        }
      },
      goals: [
        {
          id: g1,
          name: 'Emergency Fund',
          emoji: '🛡️',
          color: '#0d9f6e',
          targetAmount: 30000,
          dailyAmount: 150,
          planMode: 'daily',
          frequency: 'daily',
          deadline: addDays(today, 180),
          note: 'Safety piggy bank for peace of mind',
          createdAt: addDays(today, -10)
        },
        {
          id: g2,
          name: 'New Smartphone',
          emoji: '📱',
          color: '#2563eb',
          targetAmount: 25000,
          dailyAmount: 200,
          planMode: 'daily',
          frequency: 'daily',
          deadline: addDays(today, 110),
          note: 'Saving daily without EMI',
          createdAt: addDays(today, -6)
        },
        {
          id: g3,
          name: 'Goa Trip',
          emoji: '🏖️',
          color: '#7c3aed',
          targetAmount: 15000,
          dailyAmount: 100,
          planMode: 'date',
          frequency: 'daily',
          deadline: addDays(today, 90),
          note: 'Weekend vacation with friends',
          createdAt: addDays(today, -4)
        }
      ],
      transactions: [
        { id: uid('tx'), goalId: g1, type: 'deposit', amount: 1500, date: addDays(today, -8), note: 'Opening piggy bank' },
        { id: uid('tx'), goalId: g1, type: 'deposit', amount: 150, date: addDays(today, -4), note: 'Daily saving' },
        { id: uid('tx'), goalId: g2, type: 'deposit', amount: 2000, date: addDays(today, -5), note: 'Initial deposit' },
        { id: uid('tx'), goalId: g1, type: 'deposit', amount: 150, date: addDays(today, -3), note: 'Daily saving' },
        { id: uid('tx'), goalId: g2, type: 'deposit', amount: 200, date: addDays(today, -2), note: 'Daily saving' },
        { id: uid('tx'), goalId: g3, type: 'deposit', amount: 500, date: addDays(today, -2), note: 'Weekend extra' },
        { id: uid('tx'), goalId: g1, type: 'deposit', amount: 150, date: addDays(today, -1), note: 'Daily saving' },
        { id: uid('tx'), goalId: g3, type: 'deposit', amount: 100, date: today, note: 'Morning saving' }
      ],
      autoSaveRules: [
        {
          id: uid('ar'),
          goalId: g1,
          amount: 150,
          frequency: 'daily',
          startDate: today,
          lastAppliedDate: today,
          note: 'Auto daily emergency saving',
          active: false
        }
      ],
      challenge: {
        days: 30,
        amount: 100,
        step: 10,
        cycleLength: 7,
        startDate: `${new Date().getFullYear()}-01-01`,
        mode: 'fixed',
        checked: [1, 2, 3, 4, 5],
        linkedGoalId: ''
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = defaultState();
        save(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      return normalizeState(parsed);
    } catch (e) {
      const fresh = defaultState();
      save(fresh);
      return fresh;
    }
  }

  function normalizeState(parsed) {
    const base = defaultState();
    const pr = (parsed && parsed.settings && parsed.settings.reminder) || {};
    const pp = (parsed && parsed.settings && parsed.settings.pin) || {};
    const state = {
      settings: {
        language: (parsed && parsed.settings && parsed.settings.language) || base.settings.language,
        currency: (parsed && parsed.settings && parsed.settings.currency) || base.settings.currency,
        theme: (parsed && parsed.settings && parsed.settings.theme) === 'dark' ? 'dark' : 'light',
        quickAmounts: Array.isArray(parsed && parsed.settings && parsed.settings.quickAmounts) && parsed.settings.quickAmounts.length
          ? parsed.settings.quickAmounts.map(Number).filter((n) => n > 0)
          : base.settings.quickAmounts,
        reminder: {
          enabled: Boolean(pr.enabled),
          time: /^\d{2}:\d{2}$/.test(pr.time || '') ? pr.time : '20:00',
          message: typeof pr.message === 'string' ? pr.message : '',
          lastShownDate: typeof pr.lastShownDate === 'string' ? pr.lastShownDate : ''
        },
        pin: {
          enabled: Boolean(pp.enabled && pp.hash),
          hash: typeof pp.hash === 'string' ? pp.hash : '',
          salt: typeof pp.salt === 'string' ? pp.salt : '',
          hint: typeof pp.hint === 'string' ? pp.hint : '',
          autoLock: pp.autoLock !== false
        }
      },
      goals: Array.isArray(parsed && parsed.goals) ? parsed.goals : [],
      transactions: Array.isArray(parsed && parsed.transactions) ? parsed.transactions : [],
      autoSaveRules: Array.isArray(parsed && parsed.autoSaveRules) ? parsed.autoSaveRules : [],
      challenge: (function () {
        const ch = (parsed && parsed.challenge) || {};
        const validModes = ['fixed', 'progressive', 'weekly-cycle', 'weekly-step', 'weekly-flat-step'];
        const mode = validModes.includes(ch.mode) ? ch.mode : 'fixed';
        const maxDays = mode === 'weekly-step' ? 104 : 366;
        const minDays = mode === 'weekly-step' ? 4 : 7;
        const defaultStart = `${new Date().getFullYear()}-01-01`;
        return {
          days: Math.min(maxDays, Math.max(minDays, Number(ch.days) || (mode === 'weekly-step' ? 52 : 30))),
          amount: Math.max(1, Number(ch.amount) || 100),
          step: Math.max(0, ch.step !== undefined ? Number(ch.step) : (Number(ch.amount) || 10)),
          cycleLength: Math.min(31, Math.max(2, Number(ch.cycleLength) || 7)),
          startDate: /^\d{4}-\d{2}-\d{2}$/.test(ch.startDate || '') ? ch.startDate : defaultStart,
          mode,
          checked: Array.isArray(ch.checked) ? ch.checked.map(Number).filter((n) => n >= 1 && n <= maxDays) : [],
          linkedGoalId: ch.linkedGoalId || ''
        };
      })()
    };
    return state;
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save state', e);
    }
  }

  function getGoalSaved(state, goalId) {
    return state.transactions.reduce((sum, tx) => {
      if (tx.goalId !== goalId) return sum;
      return sum + (tx.type === 'withdraw' ? -Number(tx.amount) : Number(tx.amount));
    }, 0);
  }

  function getGoalPlan(goal, saved) {
    const today = todayStr();
    const target = Number(goal.targetAmount) || 0;
    const remaining = Math.max(0, target - Math.max(0, saved));
    const percent = target > 0 ? Math.min(100, Math.max(0, (saved / target) * 100)) : 0;
    const completed = target > 0 && saved >= target;

    let daily = Number(goal.dailyAmount) || 0;
    let daysLeft = 0;
    let estDate = '';

    if (remaining === 0) {
      daysLeft = 0;
      estDate = today;
    } else if (goal.planMode === 'date' && goal.deadline) {
      const diff = daysBetween(today, goal.deadline);
      daysLeft = Math.max(1, diff);
      daily = remaining / daysLeft;
      estDate = goal.deadline;
    } else {
      if (daily <= 0) daily = Math.max(10, Math.round(remaining / 30));
      daysLeft = Math.ceil(remaining / daily);
      estDate = addDays(today, daysLeft);
    }

    const weekly = daily * 7;
    const monthly = daily * 30;

    return { target, saved: Math.max(0, saved), remaining, percent, completed, daily, weekly, monthly, daysLeft, estDate };
  }

  function getStreak(state) {
    const depositDates = new Set(
      state.transactions
        .filter((tx) => tx.type === 'deposit' && Number(tx.amount) > 0)
        .map((tx) => tx.date)
    );
    const today = todayStr();
    const yesterday = addDays(today, -1);
    let cursor = depositDates.has(today) ? today : (depositDates.has(yesterday) ? yesterday : null);
    if (!cursor) return 0;

    let streak = 0;
    while (depositDates.has(cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function getSavedOnDate(state, dateStr) {
    return state.transactions.reduce((sum, tx) => {
      if (tx.date !== dateStr) return sum;
      return sum + (tx.type === 'withdraw' ? -Number(tx.amount) : Number(tx.amount));
    }, 0);
  }

  function getSavedInMonth(state, year, monthIndex) {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    return state.transactions.reduce((sum, tx) => {
      if (!tx.date || !tx.date.startsWith(prefix)) return sum;
      return sum + (tx.type === 'withdraw' ? -Number(tx.amount) : Number(tx.amount));
    }, 0);
  }

  function challengeBoxAmount(challenge, idx) {
    const base = Math.max(1, Number(challenge.amount) || 10);
    const step = challenge.step !== undefined ? Math.max(0, Number(challenge.step)) : base;
    const cycle = Math.min(31, Math.max(2, Number(challenge.cycleLength) || 7));
    const mode = challenge.mode || 'fixed';

    if (mode === 'progressive') return base + (idx - 1) * step;
    if (mode === 'weekly-cycle') return base + ((idx - 1) % cycle) * step;
    if (mode === 'weekly-step') return base + (idx - 1) * step;
    if (mode === 'weekly-flat-step') return base + Math.floor((idx - 1) / cycle) * step;
    return base;
  }

  function challengeBoxDate(challenge, idx) {
    const start = /^\d{4}-\d{2}-\d{2}$/.test(challenge.startDate || '')
      ? challenge.startDate
      : `${new Date().getFullYear()}-01-01`;
    if (challenge.mode === 'weekly-step') {
      return addDays(start, (idx - 1) * 7);
    }
    return addDays(start, idx - 1);
  }

  function getChallengeStats(challenge) {
    let total = 0;
    let saved = 0;
    const checkedSet = new Set(challenge.checked || []);
    for (let i = 1; i <= challenge.days; i++) {
      const val = challengeBoxAmount(challenge, i);
      total += val;
      if (checkedSet.has(i)) saved += val;
    }
    return { total, saved, checkedCount: checkedSet.size, percent: total > 0 ? Math.min(100, (saved / total) * 100) : 0 };
  }

  function addMonths(dateStr, months) {
    const d = new Date(dateStr + 'T00:00:00');
    const day = d.getDate();
    d.setMonth(d.getMonth() + months);
    if (d.getDate() < day) d.setDate(0);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  function stepRuleDate(dateStr, frequency) {
    if (frequency === 'weekly') return addDays(dateStr, 7);
    if (frequency === 'monthly') return addMonths(dateStr, 1);
    return addDays(dateStr, 1);
  }

  function nextDueDate(rule) {
    if (!rule.lastAppliedDate) return rule.startDate || todayStr();
    return stepRuleDate(rule.lastAppliedDate, rule.frequency || 'daily');
  }

  function applyDueAutoSaves(state, forceUpToToday) {
    const today = todayStr();
    const goalIds = new Set(state.goals.map((g) => g.id));
    let count = 0;
    let totalAmount = 0;
    const MAX_CATCHUP = 90;

    (state.autoSaveRules || []).forEach((rule) => {
      if (!rule.active && !forceUpToToday) return;
      if (!goalIds.has(rule.goalId) || !(Number(rule.amount) > 0)) return;
      let due = nextDueDate(rule);
      let safety = 0;
      while (due <= today && safety < MAX_CATCHUP) {
        state.transactions.push({
          id: uid('tx'),
          goalId: rule.goalId,
          type: 'deposit',
          amount: Number(rule.amount),
          date: due,
          note: rule.note || `Auto-save (${rule.frequency || 'daily'})`,
          source: 'auto',
          ruleId: rule.id
        });
        rule.lastAppliedDate = due;
        count++;
        totalAmount += Number(rule.amount);
        due = stepRuleDate(due, rule.frequency || 'daily');
        safety++;
      }
    });

    return { count, totalAmount };
  }

  function makeSalt() {
    return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  async function hashPin(pin, salt) {
    const input = `${salt}::${pin}::money-saver`;
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      const data = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight fallback hash for non-HTTPS contexts where crypto.subtle is restricted
    let h1 = 0xdeadbeef ^ input.length;
    let h2 = 0x41c6ce57 ^ input.length;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function exportCSV(state) {
    const goalMap = new Map(state.goals.map((g) => [g.id, g.name]));
    const rows = [['Date', 'Goal', 'Type', 'Amount', 'Source', 'Note']];
    state.transactions
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .forEach((tx) => {
        const gName = (goalMap.get(tx.goalId) || 'Deleted Goal').replace(/"/g, '""');
        const note = (tx.note || '').replace(/"/g, '""');
        rows.push([tx.date, `"${gName}"`, tx.type, tx.amount, tx.source || 'manual', `"${note}"`]);
      });
    return rows.map((r) => r.join(',')).join('\n');
  }

  window.SaverStore = {
    STORAGE_KEY,
    todayStr,
    addDays,
    addMonths,
    daysBetween,
    uid,
    defaultState,
    load,
    normalizeState,
    save,
    getGoalSaved,
    getGoalPlan,
    getStreak,
    getSavedOnDate,
    getSavedInMonth,
    challengeBoxAmount,
    challengeBoxDate,
    getChallengeStats,
    nextDueDate,
    applyDueAutoSaves,
    makeSalt,
    hashPin,
    exportCSV
  };
})();
