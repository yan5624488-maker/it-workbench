/* 五个页面 + 工具箱的渲染 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';
  const U = LSD.util;
  const E = U.esc;

  function statusChip(key) {
    const st = LSD.seed.STATUS.find((x) => x.key === key) || { name: key, color: '#6b7793' };
    return '<span class="tag" style="background:' + st.color + '22;color:' + st.color + ';border-color:' + st.color + '44">' + st.name + '</span>';
  }
  function priChip(p) {
    const cls = p === 'P0' ? 'tag-p0' : p === 'P1' ? 'tag-p1' : 'tag-p2';
    return '<span class="tag ' + cls + '">' + E(p) + '</span>';
  }
  function riskChip(r) {
    if (!r || r === 'low') return '';
    if (r === 'high') return '<span class="tag tag-risk">高风险</span>';
    return '<span class="tag tag-warn">中风险</span>';
  }
  function dueChip(due) {
    if (!due) return '<span class="tag">未排期</span>';
    const late = U.isOverdue(due);
    return '<span class="tag ' + (late ? 'tag-late' : 'tag-info') + '">' + U.dueLabel(due) + '</span>';
  }

  /* ============================ 今日 ============================ */
  function today() {
    const s = LSD.store.get();
    const todayKey = U.todayKey();
    const done = s.tasks.filter((t) => t.status === 'done');
    const pending = s.tasks.filter((t) => t.status !== 'done');
    const pct = s.tasks.length ? done.length / s.tasks.length : 0;
    const overdue = pending.filter((t) => t.due && U.isOverdue(t.due));
    const todayLogs = s.logs.filter((l) => l.date === todayKey);
    const focusMin = LSD.store.todayFocus();
    const ot = s.overtime[todayKey] || 0;
    const R = 38, C = 2 * Math.PI * R;
    const off = C * (1 - U.clamp(pct, 0, 1));

    let html = '<div class="hero">' +
      '<div class="hero-body">' +
      '<h1>' + U.greet() + ',' + E(s.profile.name) + '</h1>' +
      '<p>' + (pending.length
        ? '还有 <b>' + pending.length + '</b> 项需求未推进' + (overdue.length ? ',其中 <b style="color:#ff9d97">' + overdue.length + '</b> 项已逾期' : '')
        : '需求池已清空,今天可以喘口气') + '</p>' +
      '</div>' +
      '<div class="ring-wrap"><svg width="74" height="74" viewBox="0 0 74 74">' +
      '<circle class="ring-bg" cx="37" cy="37" r="' + R + '" fill="none" stroke-width="7"/>' +
      '<circle class="ring-fg" cx="37" cy="37" r="' + R + '" fill="none" stroke-width="7" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
      '</svg><div class="ring-label">' + Math.round(pct * 100) + '%<small>完成度</small></div></div>' +
      '</div>';

    html += '<div class="stat-grid">' +
      '<div class="stat"><b>' + todayLogs.length + '</b><span>今日流水</span></div>' +
      '<div class="stat"><b class="' + (focusMin >= 120 ? 'good' : '') + '">' + (focusMin / 60).toFixed(1) + 'h</b><span>今日专注</span></div>' +
      '<div class="stat"><b class="' + (ot > 120 ? 'bad' : ot > 0 ? 'warn' : '') + '">' + (ot / 60).toFixed(1) + 'h</b><span>今日加班</span></div>' +
      '<div class="stat"><b class="' + (overdue.length ? 'bad' : '') + '">' + overdue.length + '</b><span>逾期需求</span></div>' +
      '</div>';

    /* 计时器 */
    const t = LSD.app.timer;
    html += '<div class="panel"><div class="panel-head"><h2>⏱ 专注计时</h2><span class="hint">' +
      (t.running ? '专注中,别开小差' : t.remaining ? '已暂停' : '准备开始') + '</span></div>' +
      '<div class="timer-box">' +
      '<div class="timer-num ' + (t.running ? 'run' : t.remaining ? 'paused' : '') + '" id="timerNum">' + U.clock(t.remaining || t.length) + '</div>' +
      '<div class="btn-row">' +
      '<button class="btn" data-action="timer-toggle">' + (t.running ? '暂停' : t.remaining ? '继续' : '开始 25 分钟') + '</button>' +
      '<button class="btn btn-ghost" data-action="timer-reset">重置</button>' +
      '<button class="btn btn-green btn-sm" data-action="timer-save">记入专注</button>' +
      '</div></div>' +
      '<div class="section-note" style="margin:10px 0 0">累计专注 ' + U.minutesToHM(LSD.store.totalFocus()) + ' · 点击「记入专注」把本次时长存进统计</div>' +
      '</div>';

    /* 今日待办 */
    const todo = pending.filter((t2) => !t2.due || U.diffDays(t2.due, todayKey) <= 1).slice(0, 6);
    html += '<div class="panel"><div class="panel-head"><h2>▶ 今日待办</h2><span class="hint">' + todo.length + ' 项</span></div>';
    if (!todo.length) {
      html += '<div class="empty"><span class="ei">✓</span>今天没有到期的需求,可以去需求池看看中期任务</div>';
    } else {
      todo.forEach((t2) => {
        html += '<div class="log-item" data-action="open-task" data-id="' + t2.id + '" style="cursor:pointer">' +
          '<div style="flex:1"><div class="log-text">' + E(t2.title) + '</div>' +
          '<div class="log-meta">' + statusChip(t2.status) + priChip(t2.priority) + dueChip(t2.due) + riskChip(t2.risk) + '</div></div>' +
          '<button class="btn btn-green btn-sm" data-action="quick-done" data-id="' + t2.id + '">完成</button>' +
          '</div>';
      });
    }
    html += '</div>';

    /* 临时提问速记 */
    const openQa = s.qa.filter((x) => x.status !== 'done');
    html += '<div class="panel"><div class="panel-head"><h2>❓ 临时提问</h2><span class="hint">' +
      (openQa.length ? '有 <b style="color:#ffc46b">' + openQa.length + '</b> 条还没回' : '暂无待回复') + '</span></div>';
    if (openQa.length) {
      openQa.slice(0, 3).forEach((q) => {
        html += '<div class="log-item" data-action="open-qa" data-id="' + q.id + '" style="cursor:pointer">' +
          '<div style="flex:1"><div class="log-text">' + E(q.title) + '</div>' +
          '<div class="log-meta"><span class="tag tag-info">' + E(q.channel || '其他') + '</span>' +
          (q.asker ? '<span class="tag">' + E(q.asker) + '</span>' : '') +
          '<span class="tag">' + U.timeAgo(q.createdAt) + '</span></div></div>' +
          '<button class="btn btn-sm" data-action="gen-qa-answer" data-id="' + q.id + '">回一句</button>' +
          '</div>';
      });
    }
    html += '<div class="btn-row" style="margin-top:10px"><button class="btn" data-action="new-qa">⚡ 速记一条</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="goto-qa">看全部答疑 →</button></div>';
    html += '</div>';

    /* 今日流水 */
    html += '<div class="panel"><div class="panel-head"><h2>✎ 今日流水</h2><span class="hint">写周报的原料</span></div>' +
      '<div class="field"><textarea id="quickLog" class="textarea" rows="2" placeholder="一行一条,随手记。例如:修复了订单重复提交导致库存超卖的问题"></textarea></div>' +
      '<div class="btn-row"><button class="btn" data-action="add-log">记一条</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="new-answer-log">⚡ 记一条答复</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="goto-report">去生成周报 →</button></div>';
    if (todayLogs.length) {
      html += '<div style="margin-top:12px">';
      todayLogs.slice(0, 8).forEach((l) => {
        const isAnswer = l.kind === 'answer';
        html += '<div class="log-item' + (l.done ? ' done' : '') + '">' +
          '<button class="log-check" data-action="toggle-log" data-id="' + l.id + '">✓</button>' +
          '<div style="flex:1"><div class="log-text">' + E(l.text) + '</div>' +
          '<div class="log-meta">' + (isAnswer ? '<span class="tag tag-ok">答复</span>' : '') +
          (l.qaId ? '<span class="tag tag-info">已关联答疑</span>' : '') + '</div>' +
          (isAnswer && l.result ? '<div class="ed" style="font-size:12px;color:var(--ink2);margin-top:4px"><b style="color:var(--ink)">答复结果:</b>' + E(l.result) + '</div>' : '') +
          '</div>' +
          '<button class="icon-btn" data-action="edit-log" data-id="' + l.id + '" title="编辑">✎</button>' +
          '<button class="icon-btn" data-action="del-log" data-id="' + l.id + '" title="删除">✕</button></div>';
      });
      html += '</div>';
    }
    html += '</div>';

    return html;
  }

  /* ============================ 需求池 ============================ */
  function board() {
    const s = LSD.store.get();
    const filter = LSD.app.boardFilter || 'all';
    let tasks = s.tasks.slice();
    if (filter === 'p0') tasks = tasks.filter((t) => t.priority === 'P0');
    else if (filter === 'risk') tasks = tasks.filter((t) => t.risk === 'high');
    else if (filter === 'late') tasks = tasks.filter((t) => t.due && U.isOverdue(t.due) && t.status !== 'done');

    let html = '<div class="panel"><div class="panel-head"><h2>▤ 需求看板</h2><span class="hint">' + s.tasks.length + ' 项 · 本周流水 ' + s.logs.length + ' 条</span></div>' +
      '<div class="btn-row" style="margin-bottom:11px">' +
      '<button class="btn" data-action="new-task">＋ 新建需求</button>' +
      '<div class="seg" style="flex:1;margin:0">' +
      ['all', 'p0', 'risk', 'late'].map((f) => {
        const names = { all: '全部', p0: 'P0', risk: '高风险', late: '已逾期' };
        return '<button data-action="board-filter" data-filter="' + f + '" class="' + (filter === f ? 'on' : '') + '">' + names[f] + '</button>';
      }).join('') +
      '</div></div>';

    html += '<div class="board-scroll">';
    LSD.seed.STATUS.forEach((st) => {
      const items = tasks.filter((t) => t.status === st.key);
      html += '<div class="board-col"><h3><span style="color:' + st.color + '">' + st.name + '</span><span class="cnt">' + items.length + '</span></h3>';
      if (!items.length) {
        html += '<div style="font-size:11.5px;color:#4d566e;font-family:monospace;padding:6px 2px">— 空 —</div>';
      }
      items.forEach((t) => {
        const late = t.due && U.isOverdue(t.due) && t.status !== 'done';
        html += '<div class="kcard p' + (t.priority === 'P0' ? '0' : t.priority === 'P1' ? '1' : '2') +
          (t.status === 'done' ? ' done' : '') + (t.blocked ? ' blocked' : '') + '" data-action="open-task" data-id="' + t.id + '">' +
          '<div class="kt">' + E(t.title) + '</div>' +
          '<div class="kmeta">' + priChip(t.priority) + dueChip(t.due) + riskChip(t.risk) +
          (t.blocked ? '<span class="tag tag-risk">阻塞</span>' : '') + (late ? '<span class="tag tag-late">逾期</span>' : '') + '</div>' +
          '<div class="kmove">' +
          '<button data-action="move-task" data-id="' + t.id + '" data-dir="-1">◀</button>' +
          '<button data-action="move-task" data-id="' + t.id + '" data-dir="1">▶</button>' +
          '</div></div>';
      });
      html += '</div>';
    });
    html += '</div></div>';
    return html;
  }

  /* ============================ 周报工厂 ============================ */
  function report() {
    const s = LSD.store.get();
    const kind = LSD.app.reportKind || 'weekly';
    const out = LSD.app.reportOut || '';
    const range = LSD.aiLocal.weekRange();
    const inRange = s.logs.filter((l) => l.date >= range.start && l.date <= range.end);

    let html = '<div class="panel"><div class="panel-head"><h2>✎ 周报工厂</h2><span class="hint">' +
      (LSD.app.reportEngine || '本机小牛') + '</span></div>' +
      '<div class="seg">' +
      '<button data-action="report-kind" data-kind="weekly" class="' + (kind === 'weekly' ? 'on' : '') + '">本周周报</button>' +
      '<button data-action="report-kind" data-kind="daily" class="' + (kind === 'daily' ? 'on' : '') + '">今日日报</button>' +
      '</div>' +
      '<div class="report-layout">' +
      '<div>' +
      '<div class="field"><label>把本周做了什么写下来（一行一条）</label>' +
      '<textarea id="logInput" class="textarea" rows="9" placeholder="修复了订单重复提交导致库存超卖的问题&#10;优化了下单接口慢查询&#10;完成了支付回调幂等改造&#10;和测试联调了对账接口&#10;上线了用户中心改版"></textarea></div>' +
      '<div class="btn-row">' +
      '<button class="btn" data-action="gen-report">⚡ 生成' + (kind === 'weekly' ? '周报' : '日报') + '</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="fill-logs">导入本周已有流水</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="clear-logs">清空</button>' +
      '</div>' +
      '<div class="section-note" style="margin-top:10px">本周区间 ' + U.mdCN(range.start) + ' - ' + U.mdCN(range.end) +
      ' · 已有流水 ' + inRange.length + ' 条 · 小牛会识别每条属于修复/优化/交付/联调/上线哪类,再补上业务价值口径,并提示哪些条目缺量化指标。</div>' +
      '</div>' +
      '<div>' +
      '<div class="field"><label>生成结果</label><div class="report-out" id="reportOut">' + E(out) + '</div></div>' +
      '<div class="btn-row">' +
      '<button class="btn btn-green" data-action="copy-report">复制结果</button>' +
      '<button class="btn btn-ghost" data-action="save-report">存入存档</button>' +
      '</div>' +
      '</div></div></div>';

    html += '<div class="panel"><div class="panel-head"><h2>🗂 周报存档</h2><span class="hint">' + s.reports.length + ' 份</span></div>';
    if (!s.reports.length) {
      html += '<div class="empty"><span class="ei">▤</span>还没有存档,生成后点「存入存档」</div>';
    } else {
      s.reports.slice(0, 12).forEach((r) => {
        html += '<div class="hist-item" data-action="open-report" data-id="' + r.id + '">' +
          '<div class="ht">' + (r.kind === 'daily' ? '日报' : '周报') + ' · ' + E(r.period || '') + '</div>' +
          '<div class="hm">' + U.timeAgo(r.createdAt) + ' · ' + (r.content || '').length + ' 字</div></div>';
      });
    }
    html += '</div>';
    return html;
  }

  /* ============================ 台账 ============================ */
  function ledger() {
    const s = LSD.store.get();
    const sub = LSD.app.ledgerTab || 'ledger';
    const openQa = s.qa.filter((x) => x.status !== 'done').length;

    // 子标签栏始终渲染,否则进入「述职素材」后就切不回来了
    let html = '<div class="seg">' +
      '<button data-action="ledger-tab" data-sub="ledger" class="' + (sub === 'ledger' ? 'on' : '') + '">技术债与事故 ' + s.incidents.length + '</button>' +
      '<button data-action="ledger-tab" data-sub="promo" class="' + (sub === 'promo' ? 'on' : '') + '">述职素材 ' + s.promotion.length + '</button>' +
      '<button data-action="ledger-tab" data-sub="qa" class="' + (sub === 'qa' ? 'on' : '') + '">运维答疑 ' + openQa + '</button>' +
      '</div>';

    if (sub === 'promo') {
      html += '<div class="panel"><div class="panel-head"><h2>🏅 述职素材</h2><span class="hint">' + s.promotion.length + ' 条</span></div>' +
        '<div class="btn-row" style="margin-bottom:12px"><button class="btn" data-action="new-promo">＋ 沉淀一条</button></div>';
      if (!s.promotion.length) {
        html += '<div class="empty"><span class="ei">🏅</span>把季度做的事沉淀成素材,到述职时不用现想</div>';
      }
      s.promotion.forEach((p) => {
        html += '<div class="entry sev-low" data-action="open-promo" data-id="' + p.id + '">' +
          '<div class="et">' + E(p.title) + '</div>' +
          '<div class="em"><span class="tag">' + E(p.period || '') + '</span>' + (p.impact ? '<span class="tag tag-ok">' + E(p.impact) + '</span>' : '') + '</div>' +
          (p.content ? '<div class="ed">' + E(p.content) + '</div>' : '') +
          '</div>';
      });
      html += '</div>';
      return html;
    }

    if (sub === 'qa') {
      return html + qaView();
    }

    html += '<div class="panel"><div class="panel-head"><h2>⚑ 技术债与事故台账</h2><span class="hint">出问题不甩锅,是专业度</span></div>' +
      '<div class="btn-row" style="margin-bottom:12px">' +
      '<button class="btn" data-action="new-incident">＋ 记录一条</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="gen-talk">批量生成话术</button>' +
      '</div>';
    if (!s.incidents.length) {
      html += '<div class="empty"><span class="ei">⚑</span>还没有记录。技术债记下来才能排期,事故记下来才能复盘。</div>';
    }
    s.incidents.forEach((e) => {
      html += '<div class="entry sev-' + (e.severity || 'mid') + '" data-action="open-incident" data-id="' + e.id + '">' +
        '<div class="et">' + (e.kind === 'debt' ? '[技术债] ' : '[事故] ') + E(e.title) + '</div>' +
        '<div class="em"><span class="tag ' + (e.kind === 'debt' ? 'tag-warn' : 'tag-risk') + '">' + (e.kind === 'debt' ? '技术债' : '线上事故') + '</span>' +
        '<span class="tag">' + (e.severity === 'high' ? '高' : e.severity === 'low' ? '低' : '中') + '危</span>' +
        '<span class="tag ' + (e.status === 'closed' ? 'tag-ok' : 'tag-info') + '">' + (e.status === 'closed' ? '已闭环' : '待处理') + '</span></div>' +
        (e.impact ? '<div class="ed"><b>影响:</b>' + E(e.impact) + '</div>' : '') +
        (e.action ? '<div class="ed"><b>动作:</b>' + E(e.action) + '</div>' : '') +
        '</div>';
    });
    html += '</div>';
    return html;
  }

  /* ============================ 运维答疑 ============================ */
  const QA_CHANNEL = ['钉钉', '微信', '飞书', '群消息', '电话', '现场', '邮件'];
  const QA_URGENT = { high: '高优', mid: '普通', low: '低' };

  function qaView() {
    const s = LSD.store.get();
    const st = LSD.store.qaStats();
    const filter = LSD.app.qaFilter || 'all';
    let list = s.qa.slice();
    if (filter === 'open') list = list.filter((x) => x.status !== 'done');
    if (filter === 'doing') list = list.filter((x) => x.status === 'doing');
    if (filter === 'done') list = list.filter((x) => x.status === 'done');
    if (filter === 'high') list = list.filter((x) => x.urgent === 'high' && x.status !== 'done');
    // 待处理的排前面,其次按紧急度,最后按记录时间
    const order = { open: 0, doing: 1, done: 2 };
    const up = { high: 0, mid: 1, low: 2 };
    list.sort((a, b) => (order[a.status] - order[b.status]) || (up[a.urgent] - up[b.urgent]) || (b.createdAt - a.createdAt));

    let html = '<div class="panel"><div class="panel-head"><h2>❓ 运维答疑</h2><span class="hint">' +
      '别人问一句,记一条,马上回</span></div>' +
      '<div class="btn-row" style="margin-bottom:12px">' +
      '<button class="btn" data-action="new-qa">⚡ 速记一条</button>' +
      '<button class="btn btn-ghost btn-sm" style="margin-left:auto" data-action="goto-qa">全部记录 →</button>' +
      '</div>' +
      '<div class="seg">' +
      [['all', '全部'], ['open', '待处理'], ['doing', '处理中'], ['done', '已解决'], ['high', '高优']].map((x) =>
        '<button data-action="qa-filter" data-filter="' + x[0] + '" class="' + (filter === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') +
      '</div>';

    html += '<div class="stat-grid" style="margin-bottom:12px">' +
      '<div class="stat"><b>' + st.today + '</b><span>今日新增</span></div>' +
      '<div class="stat"><b>' + st.week + '</b><span>本周答疑</span></div>' +
      '<div class="stat"><b class="' + (st.open ? 'bad' : 'good') + '">' + st.open + '</b><span>待处理</span></div>' +
      '<div class="stat"><b class="' + (st.avgReplyMin && st.avgReplyMin > 30 ? 'warn' : '') + '">' +
      (st.avgReplyMin ? st.avgReplyMin + 'm' : '—') + '</b><span>平均首响</span></div>' +
      '</div>';

    if (!list.length) {
      html += '<div class="empty"><span class="ei">❓</span>还没有记录。有人来问问题,点上面的「速记一条」,记下问题就能生成回复。</div>';
    }
    list.forEach((q) => {
      const color = q.status === 'done' ? '#6ee7a8' : q.urgent === 'high' ? '#ff9d97' : '#ffc46b';
      html += '<div class="entry sev-' + (q.urgent === 'high' ? 'high' : 'mid') + '" data-action="open-qa" data-id="' + q.id + '"' +
        (q.status === 'done' ? ' style="opacity:.62"' : '') + '>' +
        '<div class="et">' + E(q.title) + '</div>' +
        '<div class="em">' +
        '<span class="tag tag-info">' + E(q.channel || '其他') + '</span>' +
        (q.asker ? '<span class="tag">' + E(q.asker) + '</span>' : '') +
        (q.urgent !== 'mid' ? '<span class="tag ' + (q.urgent === 'high' ? 'tag-risk' : 'tag-warn') + '">' + QA_URGENT[q.urgent] + '</span>' : '') +
        '<span class="tag" style="background:' + color + '22;color:' + color + ';border-color:' + color + '44">' + LSD.store.qaStatusName(q.status) + '</span>' +
        '<span class="tag">' + U.timeAgo(q.createdAt) + '</span>' +
        (q.minutes ? '<span class="tag tag-ok">用时 ' + q.minutes + ' 分钟</span>' : '') +
        '</div>' +
        (q.detail ? '<div class="ed">' + E(q.detail) + '</div>' : '') +
        (q.answer ? '<div class="ed"><b>我的回复:</b>' + E(q.answer) + '</div>' : '') +
        '<div class="kmove">' +
        '<button data-action="gen-qa-answer" data-id="' + q.id + '">生成回复</button>' +
        (q.status === 'open' ? '<button data-action="qa-status" data-id="' + q.id + '" data-status="doing">开始处理</button>' : '') +
        (q.status !== 'done' ? '<button data-action="qa-status" data-id="' + q.id + '" data-status="done">已解决</button>' : '') +
        '<button data-action="qa-to-log" data-id="' + q.id + '">记入流水</button>' +
        '<button data-action="del-qa" data-id="' + q.id + '">删除</button>' +
        '</div></div>';
    });
    html += '</div>';

    if (st.total) {
      const chans = Object.keys(st.byChannel).sort((a, b) => st.byChannel[b] - st.byChannel[a]);
      html += '<div class="panel"><div class="panel-head"><h2>📊 答疑统计</h2><span class="hint">累计 ' + st.total + ' 条</span></div>' +
        '<div class="section-note" style="margin:0 0 10px">累计处理 ' + st.total + ' 条提问,其中已解决 ' + st.doneCount + ' 条;平均首响 ' +
        (st.avgReplyMin ? st.avgReplyMin + ' 分钟' : '暂无数据') + ',平均处理耗时 ' +
        (st.avgDoneMin ? st.avgDoneMin + ' 分钟' : '暂无数据') + '。</div>';
      chans.forEach((c) => {
        const pct = Math.round(st.byChannel[c] / st.total * 100);
        html += '<div class="hbar"><span class="hbar-label">' + E(c) + '</span>' +
          '<span class="hbar-track"><span class="hbar-fill" style="width:' + pct + '%"></span></span>' +
          '<span class="hbar-num">' + st.byChannel[c] + ' 条 · ' + pct + '%</span></div>';
      });
      html += '</div>';
    }
    return html;
  }

  /* ============================ AI ============================ */
  function ai() {
    const s = LSD.store.get();
    const engine = LSD.aiRemote.configured() ? '云端模型已接入' : '本机引擎 · 无需联网';
    const engineTip = LSD.aiRemote.configured()
      ? '正在使用你配置的大模型;调用失败会自动切回本机引擎。'
      : '小牛跑在你自己的浏览器里,不需要联网、不上传任何内容。想更强可以到 ⚙️ 设置里接入任意 OpenAI 兼容接口。';
    let html = '<div class="panel" style="display:flex;flex-direction:column;height:calc(100vh - 168px);min-height:440px">' +
      '<div class="panel-head"><h2>◆ 小牛 AI</h2><span class="hint" title="' + E(engineTip) + '">' + engine + '</span></div>' +
      '<div class="ai-scroll" id="aiScroll">';
    if (!s.chat.length) {
      html += '<div class="bubble bubble-ai"><div class="who">小牛</div>' +
        '我能帮你把活儿干利索,也能帮你把话说圆。\n\n' +
        '· 写周报 —— 流水丢给我,我给你能直接发出去的版本\n' +
        '· 报错 —— 贴报错和堆栈,我给排查顺序\n' +
        '· 话术 —— 事故内部/向上/对外三档\n' +
        '· 选型 —— MySQL vs PG、Redis vs 本地缓存等\n' +
        '· 八股 —— 按岗位出题并给追问方向\n\n' +
        '也可以直接点下面的快捷指令。</div>';
    }
    s.chat.forEach((m) => {
      if (m.role === 'me') {
        html += '<div class="bubble bubble-me">' + E(m.text) + '</div>';
      } else if (m.role === 'sys') {
        html += '<div class="bubble bubble-sys">' + E(m.text) + '</div>';
      } else {
        html += '<div class="bubble bubble-ai"><div class="who">小牛</div>' + E(m.text);
        if (m.quiz) {
          // 题目如果已经在正文里出现过,就别再重复渲染一遍
          const qShown = m.text.indexOf(m.quiz.q) < 0
            ? '<div class="quiz-q" style="font-weight:700;font-size:13px;margin:8px 0 5px">' + E(m.quiz.q) + '</div>'
            : '';
          html += '<div class="quiz">' + qShown +
            '<button class="btn btn-ghost btn-sm" data-action="quiz-answer" data-msg="' + m.id + '">看参考答案要点</button></div>';
        }
        html += '</div>';
      }
    });
    html += '</div>';
    html += '<div class="chips">' + LSD.seed.AI_QUICK_ASKS.map((q) =>
      '<button class="chip-q" data-action="quick-ask" data-text="' + E(q) + '">' + E(q) + '</button>').join('') + '</div>';
    html += '<div class="composer"><textarea id="aiInput" rows="1" placeholder="问小牛,或者直接把报错、流水丢过来…"></textarea>' +
      '<button class="send-btn" data-action="send-ai" aria-label="发送">➤</button></div></div>';
    return html;
  }

  /* ============================ 工具箱 ============================ */
  function panel() {
    const s = LSD.store.get();
    const q = (LSD.app.snippetQuery || '').toLowerCase();
    let list = s.snippets;
    if (q) list = list.filter((x) => (x.title + x.code + (x.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0);

    let html = '<div class="panel"><div class="panel-head"><h2>📎 剪贴板收纳</h2><span class="hint">' + s.snippets.length + ' 条</span></div>' +
      '<div class="field"><input id="snippetSearch" class="input" placeholder="搜索标题 / 内容 / 标签" value="' + E(LSD.app.snippetQuery || '') + '"></div>' +
      '<div class="btn-row" style="margin-bottom:12px"><button class="btn" data-action="new-snippet">＋ 收藏一段</button>' +
      '<button class="btn btn-ghost btn-sm" style="margin-left:auto" data-action="open-settings">⚙ 设置</button></div>';
    if (!list.length) {
      html += '<div class="empty"><span class="ei">📎</span>把常用命令、报错解法存起来,下次直接抄</div>';
    }
    list.forEach((sn) => {
      html += '<div class="entry sev-low" style="border-left-color:#3fc7d4" data-action="copy-snippet" data-id="' + sn.id + '">' +
        '<div class="et">' + E(sn.title) + '</div>' +
        '<div class="em"><span class="tag tag-info">' + E(sn.lang || 'text') + '</span>' +
        (sn.tags || []).map((t) => '<span class="tag">' + E(t) + '</span>').join('') + '</div>' +
        '<div class="ed" style="white-space:pre-wrap;font-family:monospace;font-size:11.5px;max-height:96px;overflow:hidden">' + E(sn.code) + '</div>' +
        '<div class="kmove"><button data-action="copy-snippet" data-id="' + sn.id + '">复制</button>' +
        '<button data-action="del-snippet" data-id="' + sn.id + '">删除</button></div></div>';
    });
    html += '</div>';
    return html;
  }

  /* ============================ 设置 ============================ */
  function settings() {
    const s = LSD.store.get();
    const c = s.settings;
    return '<div class="field"><label>你的名字</label><input id="setName" value="' + E(s.profile.name) + '" maxlength="12"></div>' +
      '<div class="field"><label>岗位</label><input id="setRole" value="' + E(s.profile.role) + '" maxlength="16" placeholder="后端工程师"></div>' +
      '<div class="field"><label>公司（可选）</label><input id="setCompany" value="' + E(s.profile.company) + '" maxlength="24"></div>' +
      '<hr class="hr">' +
      '<div class="panel-head" style="margin-bottom:6px"><h2>🤖 接入云端大模型（可选）</h2></div>' +
      '<div class="section-note" style="margin:0 0 12px">不填也能用:内置「本机小牛」能识别作业类型、生成周报与话术、匹配常见报错,全部在本机完成。填入任意 OpenAI 兼容接口后,周报润色和报错分析会明显更强。接口地址和 Key 只存在本机。</div>' +
      '<div class="field"><label>接口地址 Base URL</label><input id="setBase" placeholder="https://api.openai.com/v1" value="' + E(c.apiBase || '') + '"></div>' +
      '<div class="field"><label>API Key</label><input id="setKey" type="password" placeholder="sk-..." value="' + E(c.apiKey || '') + '"></div>' +
      '<div class="field"><label>模型名称</label><input id="setModel" placeholder="gpt-4o-mini" value="' + E(c.model || '') + '"></div>' +
      '<div class="field"><label style="display:flex;align-items:center;gap:8px;font-family:inherit;font-size:13px;color:var(--ink)">' +
      '<input type="checkbox" id="setRemote" ' + (c.remote ? 'checked' : '') + ' style="width:16px;height:16px;accent-color:#4c8dff">启用云端模型</label></div>' +
      '<button class="btn btn-block" data-action="save-settings">保存设置</button>' +
      '<hr class="hr">' +
      '<div class="panel-head" style="margin-bottom:6px"><h2>📨 钉钉机器人（可选）</h2></div>' +
      '<div class="section-note" style="margin:0 0 12px">填了之后,「运维答疑」里生成的回答可以一键推到钉钉群。留空不影响其它功能。Webhook 只存在本机。</div>' +
      '<div class="field"><label>Webhook 地址</label><input id="setDingUrl" placeholder="https://oapi.dingtalk.com/robot/send?access_token=xxx" value="' + E(c.dingtalkUrl || '') + '"></div>' +
      '<div class="field"><label>加签密钥（选填）</label><input id="setDingSecret" type="password" placeholder="SEC 开头的加签密钥" value="' + E(c.dingtalkSecret || '') + '"></div>' +
      '<div class="section-note" style="margin:0 0 12px">在钉钉群里加「自定义机器人」时,把安全设置选成「加签」并把密钥填在这里;选「关键词」或「IP 白名单」的话密钥留空即可。</div>' +
      '<hr class="hr">' +
      '<div class="btn-row">' +
      '<button class="btn btn-ghost btn-sm" data-action="export-data">💾 导出数据</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="import-data">📂 导入数据</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="reset-data">🧹 重置演示数据</button>' +
      '</div>' +
      '<div class="section-note" style="margin-top:10px">所有数据只存在这台设备的浏览器 localStorage 里,不上传任何服务器。换设备请用导出/导入。' +
      '面试题库内置 ' + LSD.seed.QUESTIONS.length + ' 题,可在 ai-local.js 的 CHAT_BANK 或 seed.js 里扩充。</div>';
  }

  LSD.views = {
    today: today, board: board, report: report, ledger: ledger, ai: ai,
    panel: panel, settings: settings, qa: qaView,
    statusChip: statusChip, priChip: priChip, riskChip: riskChip, dueChip: dueChip
  };
})(window.LSD);
