/* 状态管理：本地存储 + 业务动作 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';
  const U = LSD.util;
  const KEY = 'lsd.workbench.v1';

  const listeners = [];
  let state = null;

  /* 运维答疑的问题状态 */
  const QA_STATUS = [
    { key: 'open', name: '待处理', color: '#ff9d97' },
    { key: 'doing', name: '处理中', color: '#ffc46b' },
    { key: 'done', name: '已解决', color: '#6ee7a8' }
  ];

  const BADGES = [
    { id: 'first_report', ico: '📄', name: '第一份周报', desc: '生成并保存第一份周报', check: (c) => c.reports >= 1 },
    { id: 'report_10', ico: '🗂', name: '周报流水线', desc: '累计生成 10 份周报', check: (c) => c.reports >= 10 },
    { id: 'task_10', ico: '✅', name: '需求终结者', desc: '累计完成 10 个需求', check: (c) => c.doneTasks >= 10 },
    { id: 'debt_first', ico: '⚑', name: '记账人', desc: '记录第一条技术债或事故', check: (c) => c.ledger >= 1 },
    { id: 'quiz_20', ico: '🎓', name: '八股战士', desc: '累计练习 20 道面试题', check: (c) => c.quizAsked >= 20 },
    { id: 'focus_5h', ico: '⏱', name: '专注五小时', desc: '累计专注时长满 5 小时', check: (c) => c.focusMin >= 300 },
    { id: 'focus_20h', ico: '🔥', name: '专注二十小时', desc: '累计专注时长满 20 小时', check: (c) => c.focusMin >= 1200 },
    { id: 'streak_7', ico: '📈', name: '连续七天', desc: '连续 7 天都有工作记录', check: (c) => c.streak >= 7 },
    { id: 'snippet_10', ico: '📎', name: '收藏家', desc: '收藏 10 个命令片段', check: (c) => c.snippets >= 10 },
    { id: 'promo_first', ico: '🏅', name: '有素材了', desc: '沉淀第一条述职素材', check: (c) => c.promotion >= 1 }
  ];

  function defaults() {
    return {
      version: 1,
      profile: { name: '牛马', role: '后端工程师', company: '' },
      settings: { apiBase: '', apiKey: '', model: '', remote: false, dingtalkUrl: '', dingtalkSecret: '' },
      tasks: [],
      logs: [],
      reports: [],
      incidents: [],
      promotion: [],
      snippets: [],
      quiz: { asked: 0, right: 0, seen: [] },
      chat: [],
      focus: { sessions: [] },
      overtime: {},
      badges: [],
      timeline: [],
      qa: []
    };
  }

  function seedState(st) {
    const today = U.todayKey();
    st.tasks = LSD.seed.DEMO_TASKS.map((t) => Object.assign({
      id: U.uid(), createdAt: Date.now(), doneAt: t.status === 'done' ? Date.now() : null, blocked: '', risk: 'low'
    }, t, { risk: t.risk || 'low', blocked: t.blocked || '' }));
    st.logs = LSD.seed.DEMO_LOGS.map((l) => ({
      id: U.uid(), date: U.addDays(today, -l.d), text: l.text, done: false, createdAt: Date.now()
    }));
    st.snippets = LSD.seed.DEMO_SNIPPETS.map((s) => Object.assign({ id: U.uid(), createdAt: Date.now() }, s));
    st.promotion = LSD.seed.DEMO_PROMOTION.map((p) => Object.assign({ id: U.uid(), createdAt: Date.now() }, p));
    st.incidents = [
      { id: U.uid(), title: '订单重复提交导致库存超卖', kind: 'incident', severity: 'high',
        impact: '下单接口重复提交,造成 37 笔订单库存超卖,涉及金额约 8200 元',
        rootCause: '客户端重试与网关未做幂等,扣减库存缺少唯一约束校验',
        action: '补充业务流水号幂等校验并加库存回滚补偿,已全量发布',
        status: 'closed', createdAt: Date.now() },
      { id: U.uid(), title: '订单查询接口慢查询', kind: 'debt', severity: 'mid',
        impact: '订单列表页 P99 超过 3 秒,高峰期数据库 CPU 打到 85%',
        rootCause: '历史查询未走联合索引,深分页导致全表扫描',
        action: '补充 (user_id, created_at) 联合索引并改游标分页,待排期改造',
        status: 'open', createdAt: Date.now() }
    ];
    st.qa = [
      { id: U.uid(), title: '订单导出接口报 500,提示 NullPointerException', asker: '运营-小林', channel: '钉钉',
        urgent: 'high', status: 'doing', detail: '在钉钉群里问的,说导出 Excel 一直失败',
        answer: '', createdAt: Date.now() - 36 * 60000, repliedAt: Date.now() - 28 * 60000, doneAt: null, minutes: null },
      { id: U.uid(), title: '测试环境的支付回调地址配的是哪个域名', asker: '测试-小王', channel: '钉钉',
        urgent: 'mid', status: 'open', detail: '',
        answer: '', createdAt: Date.now() - 8 * 60000, repliedAt: null, doneAt: null, minutes: null }
    ];
    st.timeline = [{ id: U.uid(), ico: '👋', text: '工作台已就绪,示例数据已载入', ts: Date.now() }];
  }

  /* 依据一份状态快照计算成就判定所需的上下文 */
  function badgeContextOf(st) {
    let streak = 0;
    let d = U.todayKey();
    const days = new Set(st.logs.map((l) => l.date));
    if (!days.has(d)) d = U.addDays(d, -1);
    while (days.has(d)) { streak += 1; d = U.addDays(d, -1); }
    return {
      reports: st.reports.length,
      doneTasks: st.tasks.filter((t) => t.status === 'done').length,
      ledger: st.incidents.length,
      quizAsked: st.quiz.asked,
      focusMin: st.focus.sessions.reduce((a, b) => a + b.minutes, 0),
      snippets: st.snippets.length,
      promotion: st.promotion.length,
      streak: streak
    };
  }

  /* 首次载入示例数据时静默解锁已达成的成就,避免开屏就弹窗打断使用 */
  function unlockSeedBadges(st) {
    const ctx = badgeContextOf(st);
    BADGES.forEach((b) => {
      if (st.badges.indexOf(b.id) >= 0) return;
      let hit = false;
      try { hit = b.check(ctx); } catch (e) { hit = false; }
      if (hit) st.badges.push(b.id);
    });
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) { const d = defaults(); seedState(d); unlockSeedBadges(d); return d; }
      const parsed = JSON.parse(raw);
      const d = defaults();
      const merged = Object.assign({}, d, parsed);
      merged.profile = Object.assign({}, d.profile, parsed.profile || {});
      merged.settings = Object.assign({}, d.settings, parsed.settings || {});
      merged.quiz = Object.assign({}, d.quiz, parsed.quiz || {});
      merged.focus = Object.assign({}, d.focus, parsed.focus || {});
      merged.overtime = parsed.overtime || {};
      merged.badges = parsed.badges || [];
      merged.timeline = parsed.timeline || [];
      merged.chat = parsed.chat || [];
      merged.tasks = parsed.tasks || [];
      merged.logs = parsed.logs || [];
      merged.reports = parsed.reports || [];
      merged.incidents = parsed.incidents || [];
      merged.promotion = parsed.promotion || [];
      merged.snippets = parsed.snippets || [];
      merged.qa = parsed.qa || [];
      return merged;
    } catch (e) {
      console.warn('读取本地数据失败,使用默认数据', e);
      const d = defaults();
      seedState(d);
      return d;
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式忽略 */ }
  }

  function commit(reason) {
    save();
    listeners.forEach((fn) => { try { fn(reason, state); } catch (e) { console.error(e); } });
  }

  const api = {
    get() { if (!state) state = load(); return state; },
    subscribe(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    commit,

    log(ico, text) {
      const s = api.get();
      s.timeline.unshift({ id: U.uid(), ico: ico, text: text, ts: Date.now() });
      if (s.timeline.length > 150) s.timeline.length = 150;
    },

    /* ---- 需求 ---- */
    addTask(t) {
      const s = api.get();
      const task = Object.assign({
        id: U.uid(), title: '未命名需求', desc: '', status: 'todo', priority: 'P1',
        risk: 'low', due: '', blocked: '', createdAt: Date.now(), doneAt: null
      }, t);
      s.tasks.unshift(task);
      api.log('＋', '新建需求:' + task.title);
      api.checkBadges();
      commit('tasks');
      return task;
    },
    updateTask(id, patch) {
      const s = api.get();
      const t = s.tasks.find((x) => x.id === id);
      if (!t) return null;
      Object.assign(t, patch);
      commit('tasks');
      return t;
    },
    moveTask(id, dir) {
      const s = api.get();
      const t = s.tasks.find((x) => x.id === id);
      if (!t) return;
      const list = LSD.seed.STATUS.map((x) => x.key);
      const i = list.indexOf(t.status);
      const n = U.clamp(i + dir, 0, list.length - 1);
      if (n === i) return;
      const prev = t.status;
      t.status = list[n];
      if (t.status === 'done') t.doneAt = Date.now();
      else t.doneAt = null;
      api.log(t.status === 'done' ? '✅' : '→', '需求「' + t.title + '」状态:' + api.statusName(prev) + ' → ' + api.statusName(t.status));
      api.checkBadges();
      commit('tasks');
    },
    deleteTask(id) {
      const s = api.get();
      const i = s.tasks.findIndex((x) => x.id === id);
      if (i >= 0) { api.log('🗑', '删除需求:' + s.tasks[i].title); s.tasks.splice(i, 1); commit('tasks'); }
    },

    /* ---- 流水 ---- */
    addLog(text, date, extra) {
      const s = api.get();
      const log = Object.assign({
        id: U.uid(), date: date || U.todayKey(), text: String(text || '').trim(),
        done: false, kind: 'work', result: '', qaId: '', createdAt: Date.now()
      }, extra || {});
      if (!log.text) return null;
      s.logs.unshift(log);
      api.checkBadges();
      commit('logs');
      return log;
    },
    /* 改流水。答复结果改了,关联的答疑也一起同步 */
    updateLog(id, patch) {
      const s = api.get();
      const l = s.logs.find((x) => x.id === id);
      if (!l) return null;
      Object.assign(l, patch);
      if (l.qaId) {
        const q = s.qa.find((x) => x.id === l.qaId);
        if (q && patch.result !== undefined) {
          q.answer = patch.result;
          commit('logs');
          commit('qa');
          return l;
        }
      }
      commit('logs');
      return l;
    },
    toggleLog(id) {
      const s = api.get();
      const l = s.logs.find((x) => x.id === id);
      if (!l) return;
      l.done = !l.done;
      commit('logs');
    },
    deleteLog(id) {
      const s = api.get();
      const i = s.logs.findIndex((x) => x.id === id);
      if (i >= 0) { s.logs.splice(i, 1); commit('logs'); }
    },

    /* ---- 周报 ---- */
    saveReport(rep) {
      const s = api.get();
      const r = Object.assign({ id: U.uid(), kind: 'weekly', period: '', content: '', createdAt: Date.now() }, rep);
      s.reports.unshift(r);
      api.log('📄', '生成周报:' + (r.period || ''));
      api.checkBadges();
      commit('reports');
      return r;
    },
    deleteReport(id) {
      const s = api.get();
      const i = s.reports.findIndex((x) => x.id === id);
      if (i >= 0) { s.reports.splice(i, 1); commit('reports'); }
    },

    /* ---- 台账 ---- */
    addIncident(e) {
      const s = api.get();
      const item = Object.assign({
        id: U.uid(), title: '未命名', kind: 'incident', severity: 'mid',
        impact: '', rootCause: '', action: '', status: 'open', createdAt: Date.now()
      }, e);
      s.incidents.unshift(item);
      api.log('⚑', '记录' + (item.kind === 'debt' ? '技术债:' : '事故:') + item.title);
      api.checkBadges();
      commit('incidents');
      return item;
    },
    updateIncident(id, patch) {
      const s = api.get();
      const it = s.incidents.find((x) => x.id === id);
      if (!it) return null;
      Object.assign(it, patch);
      commit('incidents');
      return it;
    },
    deleteIncident(id) {
      const s = api.get();
      const i = s.incidents.findIndex((x) => x.id === id);
      if (i >= 0) { s.incidents.splice(i, 1); commit('incidents'); }
    },

    /* ---- 述职 ---- */
    addPromotion(p) {
      const s = api.get();
      const item = Object.assign({ id: U.uid(), period: '本季度', title: '', content: '', impact: '', createdAt: Date.now() }, p);
      s.promotion.unshift(item);
      api.log('🏅', '沉淀述职素材:' + item.title);
      api.checkBadges();
      commit('promotion');
      return item;
    },
    deletePromotion(id) {
      const s = api.get();
      const i = s.promotion.findIndex((x) => x.id === id);
      if (i >= 0) { s.promotion.splice(i, 1); commit('promotion'); }
    },

    /* ---- 片段 ---- */
    addSnippet(sn) {
      const s = api.get();
      const item = Object.assign({ id: U.uid(), title: '未命名', code: '', lang: 'text', tags: [], createdAt: Date.now() }, sn);
      s.snippets.unshift(item);
      api.checkBadges();
      commit('snippets');
      return item;
    },
    deleteSnippet(id) {
      const s = api.get();
      const i = s.snippets.findIndex((x) => x.id === id);
      if (i >= 0) { s.snippets.splice(i, 1); commit('snippets'); }
    },

    /* ---- 述职素材更新 ---- */
    updatePromotion(id, patch) {
      const s = api.get();
      const p = s.promotion.find((x) => x.id === id);
      if (!p) return null;
      Object.assign(p, patch);
      commit('promotion');
      return p;
    },

    /* ---- 对话 ---- */
    pushChat(role, text, extra) {
      const s = api.get();
      const c = Object.assign({ id: U.uid(), role: role, text: text, ts: Date.now() }, extra || {});
      s.chat.push(c);
      if (s.chat.length > 200) s.chat.splice(0, s.chat.length - 200);
      commit('chat');
      return c;
    },

    /* ---- 专注 / 加班 ---- */
    addFocus(minutes) {
      const s = api.get();
      s.focus.sessions.push({ id: U.uid(), date: U.todayKey(), minutes: minutes });
      api.log('⏱', '专注 ' + minutes + ' 分钟');
      api.checkBadges();
      commit('focus');
    },
    setOvertime(date, minutes) {
      const s = api.get();
      s.overtime[date] = minutes;
      commit('overtime');
    },
    todayFocus() {
      const s = api.get();
      const k = U.todayKey();
      return s.focus.sessions.filter((x) => x.date === k).reduce((a, b) => a + b.minutes, 0);
    },
    totalFocus() {
      const s = api.get();
      return s.focus.sessions.reduce((a, b) => a + b.minutes, 0);
    },

    /* ---- 运维答疑 ---- */
    addQa(q) {
      const s = api.get();
      const item = Object.assign({
        id: U.uid(), title: '未命名问题', asker: '', channel: '钉钉', urgent: 'mid',
        status: 'open', detail: '', answer: '', createdAt: Date.now(),
        repliedAt: null, doneAt: null, minutes: null
      }, q);
      s.qa.unshift(item);
      api.log('❓', '记录提问:' + item.title);
      api.checkBadges();
      commit('qa');
      return item;
    },
    updateQa(id, patch) {
      const s = api.get();
      const it = s.qa.find((x) => x.id === id);
      if (!it) return null;
      Object.assign(it, patch);
      commit('qa');
      return it;
    },
    deleteQa(id) {
      const s = api.get();
      const i = s.qa.findIndex((x) => x.id === id);
      if (i >= 0) { api.log('🗑', '删除提问:' + s.qa[i].title); s.qa.splice(i, 1); commit('qa'); }
    },
    /* 状态流转：待处理 → 处理中 → 已解决，同时记首响与解决耗时 */
    setQaStatus(id, status) {
      const s = api.get();
      const it = s.qa.find((x) => x.id === id);
      if (!it) return null;
      const prev = it.status;
      it.status = status;
      const now = Date.now();
      if (status !== 'open' && !it.repliedAt) it.repliedAt = now;
      if (status === 'done') {
        if (!it.repliedAt) it.repliedAt = now;
        it.doneAt = now;
        it.minutes = Math.max(1, Math.round((now - it.createdAt) / 60000));
      } else {
        it.doneAt = null;
        it.minutes = null;
      }
      api.log(status === 'done' ? '✅' : '→', '答疑「' + it.title + '」:' +
        api.qaStatusName(prev) + ' → ' + api.qaStatusName(status));
      commit('qa');
      return it;
    },
    qaStatusName(key) {
      const st = QA_STATUS.find((x) => x.key === key);
      return st ? st.name : key;
    },
    qaStatusList() { return QA_STATUS; },
    /* 答疑统计：量、待处理、响应时长、来源分布 */
    qaStats() {
      const s = api.get();
      const tk = U.todayKey();
      const range = LSD.aiLocal.weekRange();
      const dayOf = (ts) => U.dateKey(new Date(ts));
      const inWeek = s.qa.filter((q) => dayOf(q.createdAt) >= range.start && dayOf(q.createdAt) <= range.end);
      const replied = s.qa.filter((q) => q.repliedAt);
      const done = s.qa.filter((q) => q.status === 'done' && q.minutes);
      const byChannel = {};
      s.qa.forEach((q) => { const c = q.channel || '其他'; byChannel[c] = (byChannel[c] || 0) + 1; });
      const topChannel = Object.keys(byChannel).sort((a, b) => byChannel[b] - byChannel[a])[0] || '';
      return {
        total: s.qa.length,
        today: s.qa.filter((q) => dayOf(q.createdAt) === tk).length,
        week: inWeek.length,
        open: s.qa.filter((q) => q.status !== 'done').length,
        urgentOpen: s.qa.filter((q) => q.status !== 'done' && q.urgent === 'high').length,
        avgReplyMin: replied.length ? Math.max(1, Math.round(replied.reduce((a, q) => a + (q.repliedAt - q.createdAt), 0) / replied.length / 60000)) : 0,
        avgDoneMin: done.length ? Math.round(done.reduce((a, q) => a + q.minutes, 0) / done.length) : 0,
        doneCount: done.length,
        byChannel: byChannel,
        topChannel: topChannel
      };
    },

    /* ---- 面试练习 ---- */
    markQuiz(ok) {
      const s = api.get();
      s.quiz.asked += 1;
      if (ok) s.quiz.right += 1;
      api.checkBadges();
      commit('quiz');
    },

    /* ---- 徽章 ---- */
    badgeContext() {
      return badgeContextOf(api.get());
    },
    checkBadges() {
      const s = api.get();
      const ctx = api.badgeContext();
      const newly = [];
      BADGES.forEach((b) => {
        if (s.badges.indexOf(b.id) >= 0) return;
        let ok = false;
        try { ok = b.check(ctx); } catch (e) { ok = false; }
        if (ok) { s.badges.push(b.id); newly.push(b); }
      });
      if (newly.length) newly.forEach((b) => api.log('🏅', '解锁成就:' + b.name));
      return newly;
    },

    /* ---- 数据 ---- */
    reset() {
      state = defaults();
      seedState(state);
      unlockSeedBadges(state);
      save();
      commit('reset');
    },
    exportJSON() { return JSON.stringify(api.get(), null, 2); },
    importJSON(text) {
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object') throw new Error('数据格式不正确');
      state = Object.assign(defaults(), data);
      save();
      commit('import');
    }
  };

  api.BADGES = BADGES;
  api.statusName = function (key) {
    const s = LSD.seed.STATUS.find((x) => x.key === key);
    return s ? s.name : key;
  };

  state = load();
  save();

  LSD.store = api;
})(window.LSD);
