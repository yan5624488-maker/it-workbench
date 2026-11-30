/* 应用主控：路由、事件、计时器、弹窗 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';
  const U = LSD.util;
  const E = U.esc;

  const app = {
    tab: 'today',
    openTaskId: null,
    boardFilter: 'all',
    reportKind: 'weekly',
    reportOut: '',
    reportEngine: '本机小牛',
    ledgerTab: 'ledger',
    qaFilter: 'all',
    snippetQuery: '',
    chatDraft: '',
    drafts: [],
    timer: { length: 25 * 60, remaining: 0, running: false, handle: null }
  };

  /* ---------------- 渲染 ---------------- */
  function render() {
    const view = U.$('#view');
    const s = LSD.store.get();
    let html = '';
    if (app.tab === 'today') html = LSD.views.today();
    else if (app.tab === 'board') html = LSD.views.board();
    else if (app.tab === 'report') html = LSD.views.report();
    else if (app.tab === 'ledger') html = LSD.views.ledger();
    else if (app.tab === 'ai') html = LSD.views.ai();

    const keep = view.scrollTop;
    view.innerHTML = html;

    U.$('#statLogs').textContent = s.logs.length;
    U.$('#brandSub').textContent = s.profile.role + ' · 本地运行';

    /* 速记悬浮按钮上的待处理角标 */
    const badge = U.$('#qaFabBadge');
    if (badge) {
      const open = s.qa.filter((x) => x.status !== 'done').length;
      badge.textContent = open;
      badge.hidden = open <= 0;
    }

    if (app.tab === 'ai') {
      const sc = U.$('#aiScroll');
      if (sc) sc.scrollTop = sc.scrollHeight;
      const inp = U.$('#aiInput');
      if (inp) { inp.value = app.chatDraft; autoGrow(inp); }
    } else {
      view.scrollTop = keep;
    }
  }

  /* 只在当前打开的弹窗里找元素,避免多个弹窗共用 id 时取值串台 */
  function fv(sel) {
    const vis = U.$$('.modal').find((m) => !m.hidden);
    if (vis) {
      const el = vis.querySelector(sel);
      if (el) return el;
    }
    return U.$(sel);
  }

  function openModal(id, html) {
    const body = U.$('#' + id + 'Body');
    if (!body) { console.warn('缺少弹窗容器:' + id + 'Body'); return; }
    // 同一时刻只留一个弹窗:否则新弹窗会被先开的那个盖住,按钮点不到
    U.$$('.modal').forEach((m) => { if (m.id !== id) m.hidden = true; });
    body.innerHTML = html;
    U.$('#' + id).hidden = false;
  }
  function closeModals() { U.$$('.modal').forEach((m) => { m.hidden = true; }); }

  /* ---------------- 提示 ---------------- */
  function toast(msg, kind) {
    const layer = U.$('#toastLayer');
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.textContent = msg;
    layer.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2400);
  }
  app.toast = toast;

  function showBadge(b) {
    openModal('badgeModal', '');
    U.$('#badgeModalBody').innerHTML =
      '<div style="font-size:52px;text-align:center">' + b.ico + '</div>' +
      '<h3 id="badgeModalTitle" style="text-align:center;font-size:18px;font-weight:800;margin:8px 0 4px">解锁新成就</h3>' +
      '<div style="text-align:center;color:var(--ink2);font-size:13px"><b style="color:var(--ink)">' + E(b.name) + '</b><br>' + E(b.desc) + '</div>' +
      '<button class="btn btn-block" style="margin-top:16px" data-action="close-modal">收下</button>';
    U.$('#badgeModal').hidden = false;
  }
  function checkBadges() {
    const newly = LSD.store.checkBadges();
    if (newly && newly.length) setTimeout(() => showBadge(newly[0]), 300);
  }

  /* ---------------- 计时器 ---------------- */
  function timerRender() {
    const el = U.$('#timerNum');
    if (!el) return;
    const t = app.timer;
    el.textContent = U.clock(t.running || t.remaining ? (t.remaining || t.length) : t.length);
    el.className = 'timer-num ' + (t.running ? 'run' : t.remaining ? 'paused' : '');
    const btn = U.$('[data-action="timer-toggle"]');
    if (btn) btn.textContent = t.running ? '暂停' : t.remaining ? '继续' : '开始 25 分钟';
  }
  function timerStart() {
    const t = app.timer;
    if (!t.remaining) t.remaining = t.length;
    t.running = true;
    clearInterval(t.handle);
    t.handle = setInterval(() => {
      t.remaining -= 1;
      if (t.remaining <= 0) {
        t.remaining = 0;
        timerStop();
        toast('一个番茄钟结束,起来走两步', 'ok');
        LSD.store.addFocus(t.length / 60);
        render();
        return;
      }
      timerRender();
    }, 1000);
    timerRender();
  }
  function timerStop() {
    const t = app.timer;
    t.running = false;
    clearInterval(t.handle);
    t.handle = null;
  }

  /* ---------------- 任务 ---------------- */
  function taskModal(id) {
    const s = LSD.store.get();
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return;
    const html =
      '<h3 id="taskModalTitle">编辑需求</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" value="' + E(t.title) + '"></div>' +
      '<div class="field"><label>描述</label><textarea id="fDesc" class="textarea" rows="3">' + E(t.desc || '') + '</textarea></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>状态</label><select id="fStatus">' +
      LSD.seed.STATUS.map((x) => '<option value="' + x.key + '"' + (x.key === t.status ? ' selected' : '') + '>' + x.name + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>优先级</label><select id="fPriority">' +
      ['P0', 'P1', 'P2'].map((x) => '<option' + (x === t.priority ? ' selected' : '') + '>' + x + '</option>').join('') +
      '</select></div>' +
      '</div>' +
      '<div class="grid2">' +
      '<div class="field"><label>风险</label><select id="fRisk">' +
      [['low', '低'], ['mid', '中'], ['high', '高']].map((x) => '<option value="' + x[0] + '"' + (x[0] === t.risk ? ' selected' : '') + '>' + x[1] + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>截止日期</label><input id="fDue" type="date" value="' + E(t.due || '') + '"></div>' +
      '</div>' +
      '<div class="field"><label>阻塞原因（写清楚,方便排期和甩锅预防）</label><input id="fBlocked" value="' + E(t.blocked || '') + '" placeholder="例如:等业务方确认规则口径"></div>' +
      '<div class="btn-row"><button class="btn" data-action="save-task" data-id="' + t.id + '">保存</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button>' +
      '<button class="btn btn-red btn-sm" style="margin-left:auto" data-action="delete-task" data-id="' + t.id + '">删除</button></div>';
    openModal('taskModal', html);
  }

  function newTaskModal() {
    const html =
      '<h3 id="taskModalTitle">新建需求</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" placeholder="例如:订单查询接口治理"></div>' +
      '<div class="field"><label>描述</label><textarea id="fDesc" class="textarea" rows="3" placeholder="背景、影响、验收标准"></textarea></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>优先级</label><select id="fPriority"><option>P0</option><option selected>P1</option><option>P2</option></select></div>' +
      '<div class="field"><label>截止日期</label><input id="fDue" type="date"></div>' +
      '</div>' +
      '<div class="field"><label>风险</label><select id="fRisk"><option value="low">低</option><option value="mid" selected>中</option><option value="high">高</option></select></div>' +
      '<div class="btn-row"><button class="btn" data-action="create-task">创建</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('taskModal', html);
  }

  /* ---------------- 台账 ---------------- */
  function incidentModal(id) {
    const s = LSD.store.get();
    const e = s.incidents.find((x) => x.id === id);
    if (!e) return;
    const html =
      '<h3 id="entryModalTitle">编辑记录</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" value="' + E(e.title) + '"></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>类型</label><select id="fKind">' +
      '<option value="incident"' + (e.kind === 'incident' ? ' selected' : '') + '>线上事故</option>' +
      '<option value="debt"' + (e.kind === 'debt' ? ' selected' : '') + '>技术债</option></select></div>' +
      '<div class="field"><label>严重程度</label><select id="fSev">' +
      [['high', '高'], ['mid', '中'], ['low', '低']].map((x) => '<option value="' + x[0] + '"' + (x[0] === e.severity ? ' selected' : '') + '>' + x[1] + '</option>').join('') +
      '</select></div>' +
      '</div>' +
      '<div class="field"><label>影响面</label><textarea id="fImpact" class="textarea" rows="2" placeholder="影响哪些用户、持续多久、量级多大">' + E(e.impact || '') + '</textarea></div>' +
      '<div class="field"><label>根因</label><textarea id="fRoot" class="textarea" rows="2">' + E(e.rootCause || '') + '</textarea></div>' +
      '<div class="field"><label>后续动作</label><textarea id="fAction" class="textarea" rows="2" placeholder="已做了什么 + 还要做什么">' + E(e.action || '') + '</textarea></div>' +
      '<div class="field"><label>状态</label><select id="fStatus">' +
      '<option value="open"' + (e.status === 'open' ? ' selected' : '') + '>待处理</option>' +
      '<option value="closed"' + (e.status === 'closed' ? ' selected' : '') + '>已闭环</option></select></div>' +
      '<div class="btn-row"><button class="btn" data-action="save-incident" data-id="' + e.id + '">保存</button>' +
      '<button class="btn btn-ghost" data-action="gen-one-talk" data-id="' + e.id + '">生成话术</button>' +
      '<button class="btn btn-red btn-sm" style="margin-left:auto" data-action="delete-incident" data-id="' + e.id + '">删除</button></div>';
    openModal('entryModal', html);
  }

  function newIncidentModal() {
    const html =
      '<h3 id="entryModalTitle">记录技术债 / 事故</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" placeholder="例如:订单重复提交导致库存超卖"></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>类型</label><select id="fKind"><option value="incident">线上事故</option><option value="debt">技术债</option></select></div>' +
      '<div class="field"><label>严重程度</label><select id="fSev"><option value="high">高</option><option value="mid" selected>中</option><option value="low">低</option></select></div>' +
      '</div>' +
      '<div class="field"><label>影响面</label><textarea id="fImpact" class="textarea" rows="2" placeholder="影响谁、持续多久、量级"></textarea></div>' +
      '<div class="field"><label>根因</label><textarea id="fRoot" class="textarea" rows="2"></textarea></div>' +
      '<div class="field"><label>后续动作</label><textarea id="fAction" class="textarea" rows="2"></textarea></div>' +
      '<div class="btn-row"><button class="btn" data-action="create-incident">保存</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('entryModal', html);
  }

  function promoModal(id) {
    const s = LSD.store.get();
    const p = s.promotion.find((x) => x.id === id);
    if (!p) return;
    const html =
      '<h3 id="entryModalTitle">编辑述职素材</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" value="' + E(p.title) + '"></div>' +
      '<div class="field"><label>周期</label><input id="fPeriod" value="' + E(p.period || '') + '" placeholder="本季度"></div>' +
      '<div class="field"><label>内容（做了什么、怎么做的）</label><textarea id="fContent" class="textarea" rows="3">' + E(p.content || '') + '</textarea></div>' +
      '<div class="field"><label>量化结果</label><input id="fImpact" value="' + E(p.impact || '') + '" placeholder="例如:核心接口 P99 由 1.8s 降至 300ms"></div>' +
      '<div class="btn-row"><button class="btn" data-action="save-promo" data-id="' + p.id + '">保存</button>' +
      '<button class="btn btn-red btn-sm" style="margin-left:auto" data-action="delete-promo" data-id="' + p.id + '">删除</button></div>';
    openModal('entryModal', html);
  }

  function newPromoModal() {
    const html =
      '<h3 id="entryModalTitle">沉淀述职素材</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" placeholder="例如:订单核心链路稳定性治理"></div>' +
      '<div class="field"><label>周期</label><input id="fPeriod" value="本季度"></div>' +
      '<div class="field"><label>内容</label><textarea id="fContent" class="textarea" rows="3" placeholder="做了什么、怎么做的、你的角色"></textarea></div>' +
      '<div class="field"><label>量化结果</label><input id="fImpact" placeholder="有数字就写数字"></div>' +
      '<div class="btn-row"><button class="btn" data-action="create-promo">保存</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('entryModal', html);
  }

  function snippetModal() {
    const html =
      '<h3 id="entryModalTitle">收藏一段</h3>' +
      '<div class="field"><label>标题</label><input id="fTitle" placeholder="例如:Java 线上排查三板斧"></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>类型</label><select id="fLang">' +
      ['shell', 'sql', 'java', 'go', 'python', 'js', 'yaml', 'text'].map((x) => '<option' + (x === 'shell' ? ' selected' : '') + '>' + x + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>标签（逗号分隔）</label><input id="fTags" placeholder="排障,java"></div>' +
      '</div>' +
      '<div class="field"><label>内容</label><textarea id="fCode" class="textarea" rows="7" placeholder="粘贴命令或代码"></textarea></div>' +
      '<div class="btn-row"><button class="btn" data-action="create-snippet">保存</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('entryModal', html);
  }

  /* ---------------- 流水与答疑 ---------------- */
  /* 记一条答复：写流水 + 同步在答疑台账里结单 */
  function answerLogModal() {
    const html =
      '<h3 id="entryModalTitle">记一条问题答复</h3>' +
      '<div class="section-note" style="margin:0 0 12px">答复完顺手记一笔:流水里会留一条带「答复」标记的记录,答复结果也存下来,周报里能直接用。</div>' +
      '<div class="field"><label>对方问的问题</label><textarea id="fTitle" class="textarea" rows="2" placeholder="例如:订单导出接口报 500,提示 NullPointerException"></textarea></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>谁问的</label><input id="fAsker" placeholder="运营-小林"></div>' +
      '<div class="field"><label>来源</label><select id="fChannel">' +
      QA_CHANNEL.map((c) => '<option' + (c === '钉钉' ? ' selected' : '') + '>' + c + '</option>').join('') +
      '</select></div>' +
      '</div>' +
      '<div class="field"><label>答复结果（结论一句话）</label><textarea id="fResult" class="textarea" rows="2" placeholder="例如:定位为热点 key 击穿,已加互斥锁重建并发布,已回复对方"></textarea></div>' +
      '<div class="field"><label>紧急度</label><select id="fUrgent"><option value="high">高优</option><option value="mid" selected>普通</option><option value="low">低</option></select></div>' +
      '<div class="btn-row"><button class="btn" data-action="create-answer-log">记下来</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('entryModal', html);
    const el = U.$('#entryModalBody #fTitle');
    if (el) setTimeout(() => el.focus(), 60);
  }

  /* 编辑流水：普通流水改文字,答复类还能改答复结果 */
  function logModal(id) {
    const s = LSD.store.get();
    const l = s.logs.find((x) => x.id === id);
    if (!l) return;
    const isAnswer = l.kind === 'answer';
    const html =
      '<h3 id="entryModalTitle">' + (isAnswer ? '编辑答复记录' : '编辑流水') + '</h3>' +
      '<div class="field"><label>内容</label><textarea id="fText" class="textarea" rows="3">' + E(l.text) + '</textarea></div>' +
      (isAnswer ? '<div class="field"><label>答复结果</label><textarea id="fResult" class="textarea" rows="3">' + E(l.result || '') + '</textarea>' +
        '<div class="section-note" style="margin:6px 0 0">改了这里,答疑台账里关联的那条也会同步更新。</div></div>' : '') +
      '<div class="btn-row"><button class="btn" data-action="save-log" data-id="' + l.id + '">保存</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('entryModal', html);
  }

  /* ---------------- 运维答疑 ---------------- */
  const QA_CHANNEL = ['钉钉', '微信', '飞书', '群消息', '电话', '现场', '邮件'];
  const QA_URGENT = [['high', '高优'], ['mid', '普通'], ['low', '低']];

  function qaModal(id) {
    const s = LSD.store.get();
    const q = s.qa.find((x) => x.id === id);
    if (!q) return;
    const html =
      '<h3 id="entryModalTitle">提问详情</h3>' +
      '<div class="field"><label>问题</label><input id="fTitle" value="' + E(q.title) + '"></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>谁问的</label><input id="fAsker" value="' + E(q.asker || '') + '" placeholder="例如:运营-小林"></div>' +
      '<div class="field"><label>来源</label><select id="fChannel">' +
      QA_CHANNEL.map((c) => '<option' + (c === q.channel ? ' selected' : '') + '>' + c + '</option>').join('') +
      '</select></div>' +
      '</div>' +
      '<div class="grid2">' +
      '<div class="field"><label>紧急度</label><select id="fUrgent">' +
      QA_URGENT.map((x) => '<option value="' + x[0] + '"' + (x[0] === q.urgent ? ' selected' : '') + '>' + x[1] + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>状态</label><select id="fQaStatus">' +
      LSD.store.qaStatusList().map((x) => '<option value="' + x.key + '"' + (x.key === q.status ? ' selected' : '') + '>' + x.name + '</option>').join('') +
      '</select></div>' +
      '</div>' +
      '<div class="field"><label>补充描述</label><textarea id="fDetail" class="textarea" rows="3" placeholder="复现步骤、报错、影响范围">' + E(q.detail || '') + '</textarea></div>' +
      '<div class="field"><label>我的回复（实际发给对方的）</label><textarea id="fAnswer" class="textarea" rows="3">' + E(q.answer || '') + '</textarea></div>' +
      '<div class="btn-row"><button class="btn" data-action="save-qa" data-id="' + q.id + '">保存</button>' +
      '<button class="btn btn-ghost" data-action="gen-qa-answer" data-id="' + q.id + '">生成回复</button>' +
      '<button class="btn btn-red btn-sm" style="margin-left:auto" data-action="delete-qa" data-id="' + q.id + '">删除</button></div>';
    openModal('entryModal', html);
  }

  /* 速记弹窗：尽可能少填,存完立刻能生成回复 */
  function newQaModal() {
    const html =
      '<h3 id="entryModalTitle">⚡ 速记一条提问</h3>' +
      '<div class="section-note" style="margin:0 0 12px">把钉钉/微信里被问的原话粘进来就行,存完可以直接生成回复。</div>' +
      '<div class="field"><label>问题</label><textarea id="fTitle" class="textarea" rows="2" placeholder="例如:订单导出接口报 500,提示 NullPointerException"></textarea></div>' +
      '<div class="grid2">' +
      '<div class="field"><label>谁问的（可空）</label><input id="fAsker" placeholder="运营-小林"></div>' +
      '<div class="field"><label>来源</label><select id="fChannel">' +
      QA_CHANNEL.map((c) => '<option' + (c === '钉钉' ? ' selected' : '') + '>' + c + '</option>').join('') +
      '</select></div>' +
      '</div>' +
      '<div class="grid2">' +
      '<div class="field"><label>紧急度</label><select id="fUrgent"><option value="high">高优</option><option value="mid" selected>普通</option><option value="low">低</option></select></div>' +
      '<div class="field"><label>补充（可空）</label><input id="fDetail" placeholder="复现步骤、报错"></div>' +
      '</div>' +
      '<div class="btn-row"><button class="btn" data-action="create-qa">记下来</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">取消</button></div>';
    openModal('entryModal', html);
    const el = U.$('#entryModalBody #fTitle');
    if (el) setTimeout(() => el.focus(), 60);
  }

  /* 生成回复：给出「一句话回复」和「完整回复」两档,可复制、可推到钉钉 */
  function showQaAnswer(q, answer) {
    const s = LSD.store.get();
    const hasDing = !!(s.settings.dingtalkUrl || '');
    openModal('entryModal', '<h3 id="entryModalTitle">回复草稿 · ' + E(q.title) + '</h3>' +
      '<div class="copy-box">' + E(answer) + '</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn" data-action="copy-qa-answer" data-id="' + q.id + '">复制全部</button>' +
      (hasDing ? '<button class="btn btn-green" data-action="push-dingtalk" data-id="' + q.id + '">推到钉钉群</button>' : '') +
      '<button class="btn btn-ghost" data-action="qa-status" data-id="' + q.id + '" data-status="doing">标记处理中</button>' +
      '<button class="btn btn-ghost" data-action="close-modal">关闭</button></div>' +
      '<div class="section-note" style="margin-top:10px">回复发出后,回来把「我的回复」粘进详情里,下次翻台账能直接复用。</div>');
  }

  async function pushDingTalk(text, qaId) {
    const s = LSD.store.get();
    const base = s.settings.dingtalkUrl;
    if (!base) { toast('还没配钉钉 webhook,到 ⚙️ 设置里填', 'bad'); return; }
    try {
      const url = await U.dingtalkUrl(base, s.settings.dingtalkSecret || '');
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgtype: 'text', text: { content: text } })
      });
      const data = await res.json().catch(() => null);
      if (data && data.errcode && data.errcode !== 0) {
        toast('钉钉拒绝了:' + (data.errmsg || data.errcode), 'bad');
        return;
      }
      toast('已推到钉钉群', 'ok');
      if (qaId) LSD.store.setQaStatus(qaId, 'doing');
      closeModals();
      render();
    } catch (e) {
      toast('推送失败(可能是浏览器跨域限制),用「复制」发出去', 'bad');
    }
  }

  /* ---------------- AI 对话 ---------------- */
  async function sendAI(text) {
    const msg = String(text || '').trim();
    if (!msg) return;
    LSD.store.pushChat('me', msg);
    app.chatDraft = '';
    render();

    const scroll = U.$('#aiScroll');
    const typing = document.createElement('div');
    typing.className = 'bubble bubble-ai';
    typing.id = 'typingBubble';
    typing.innerHTML = '<div class="who">小牛</div><span class="typing"><i></i><i></i><i></i></span>';
    if (scroll) { scroll.appendChild(typing); scroll.scrollTop = scroll.scrollHeight; }

    try {
      const r = await LSD.ai.chat(msg);
      const tb = U.$('#typingBubble');
      if (tb) tb.remove();
      LSD.store.pushChat('ai', r.text, r.quiz ? { quiz: r.quiz } : null);
      render();
    } catch (e) {
      const tb = U.$('#typingBubble');
      if (tb) tb.remove();
      LSD.store.pushChat('ai', '我这边有点卡,稍后再试一次。');
      render();
    }
  }

  /* ---------------- 周报 ---------------- */
  async function genReport() {
    const input = U.$('#logInput');
    const raw = input ? input.value : '';
    const s = LSD.store.get();
    let logs = [];
    if (raw.trim()) {
      const today = U.todayKey();
      // 按原文找回原始流水,答复类的 kind/result/qaId 才会带上
      const origin = new Map();
      s.logs.forEach((l) => { if (!origin.has(l.text)) origin.set(l.text, l); });
      raw.split(/\n+/).map((x) => x.trim()).filter(Boolean).forEach((line) => {
        const o = origin.get(line);
        logs.push({
          id: U.uid(), date: today, text: line, done: false, createdAt: Date.now(),
          kind: o ? (o.kind || 'work') : 'work',
          result: o ? (o.result || '') : '',
          qaId: o ? (o.qaId || '') : ''
        });
      });
      // 同步存进流水,之后周报页能直接复用
      // 注意去重:从流水导入的条目已经在库里了,再存一遍会让流水翻倍
      const seen = new Set(s.logs.map((l) => l.text));
      logs.forEach((l) => {
        if (seen.has(l.text)) return;
        seen.add(l.text);
        LSD.store.addLog(l.text, l.date);
      });
    } else {
      logs = s.logs.slice();
    }
    if (!logs.length) { toast('先写几条本周做了什么'); return; }

    const btn = U.$('[data-action="gen-report"]');
    if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
    try {
      let text;
      if (app.reportKind === 'daily') {
        text = LSD.aiLocal.genDaily(logs);
        app.reportEngine = '本机小牛';
      } else {
        const res = await LSD.ai.report(logs, s.tasks);
        text = res.text;
        app.reportEngine = res.engine;
      }
      app.reportOut = text;
      render();
      toast('周报已生成', 'ok');
    } catch (e) {
      toast('生成失败:' + e.message, 'bad');
      render();
    }
  }

  /* ---------------- 事件 ---------------- */
  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(120, el.scrollHeight) + 'px';
  }

  document.addEventListener('click', function (e) {
    // 主导航只认底部标签栏里的 [data-tab],避免和页面内子标签(ledger-tab 等)串台
    const tab = e.target.closest('#tabbar [data-tab]');
    if (tab) {
      app.tab = tab.getAttribute('data-tab');
      U.$$('.tab').forEach((t) => t.classList.toggle('is-active', t === tab));
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');

    switch (act) {
      /* 今日 */
      case 'add-log': {
        const el = U.$('#quickLog');
        const v = el ? el.value.trim() : '';
        if (!v) { toast('写点什么再记'); break; }
        v.split(/\n+/).map((x) => x.trim()).filter(Boolean).forEach((line) => LSD.store.addLog(line));
        toast('已记入流水', 'ok');
        render();
        break;
      }
      case 'toggle-log': LSD.store.toggleLog(id); render(); break;
      case 'del-log': LSD.store.deleteLog(id); render(); break;
      case 'goto-report': app.tab = 'report'; U.$$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === 'report')); render(); break;

      /* 计时器 */
      case 'timer-toggle': {
        const t = app.timer;
        if (t.running) { timerStop(); timerRender(); }
        else timerStart();
        break;
      }
      case 'timer-reset': timerStop(); app.timer.remaining = 0; timerRender(); break;
      case 'timer-save': {
        const t = app.timer;
        const used = t.length - (t.remaining || t.length);
        const min = Math.max(1, Math.round(used / 60));
        timerStop();
        t.remaining = 0;
        LSD.store.addFocus(min);
        toast('已记入专注 ' + min + ' 分钟', 'ok');
        render();
        checkBadges();
        break;
      }

      /* 需求 */
      case 'open-task': taskModal(id); break;
      case 'new-task': newTaskModal(); break;
      case 'create-task': {
        const title = (fv('#fTitle').value || '').trim();
        if (!title) { toast('标题不能为空'); break; }
        LSD.store.addTask({
          title: title,
          desc: (fv('#fDesc').value || '').trim(),
          status: 'todo',
          priority: fv('#fPriority').value,
          risk: fv('#fRisk').value,
          due: fv('#fDue').value || ''
        });
        closeModals();
        toast('需求已创建', 'ok');
        render();
        checkBadges();
        break;
      }
      case 'save-task': {
        LSD.store.updateTask(id, {
          title: (fv('#fTitle').value || '').trim(),
          desc: (fv('#fDesc').value || '').trim(),
          status: fv('#fStatus').value,
          priority: fv('#fPriority').value,
          risk: fv('#fRisk').value,
          due: fv('#fDue').value || '',
          blocked: (fv('#fBlocked').value || '').trim()
        });
        closeModals();
        toast('已保存', 'ok');
        render();
        break;
      }
      case 'delete-task': {
        if (confirm('确定删除这条需求?')) { LSD.store.deleteTask(id); closeModals(); render(); }
        break;
      }
      case 'move-task': {
        e.stopPropagation();
        LSD.store.moveTask(id, parseInt(btn.getAttribute('data-dir'), 10));
        render();
        break;
      }
      case 'quick-done': {
        e.stopPropagation();
        const s = LSD.store.get();
        const t = s.tasks.find((x) => x.id === id);
        if (!t) break;
        if (t.status !== 'done') {
          LSD.store.updateTask(id, { status: 'done', doneAt: Date.now() });
          toast('需求已完成 ✓', 'ok');
        } else {
          LSD.store.updateTask(id, { status: 'dev', doneAt: null });
        }
        render();
        checkBadges();
        break;
      }
      case 'board-filter': app.boardFilter = btn.getAttribute('data-filter'); render(); break;

      /* 周报 */
      case 'report-kind': app.reportKind = btn.getAttribute('data-kind'); render(); break;
      case 'gen-report': genReport(); break;
      case 'fill-logs': {
        const s = LSD.store.get();
        const range = LSD.aiLocal.weekRange();
        const list = s.logs.filter((l) => l.date >= range.start && l.date <= range.end);
        const el = U.$('#logInput');
        if (el) el.value = list.map((l) => l.text).join('\n');
        toast('已导入 ' + list.length + ' 条本周流水');
        break;
      }
      case 'clear-logs': { const el = U.$('#logInput'); if (el) el.value = ''; break; }
      case 'copy-report': {
        if (!app.reportOut) { toast('先生成内容'); break; }
        U.copy(app.reportOut).then(() => toast('已复制到剪贴板', 'ok'));
        break;
      }
      case 'save-report': {
        if (!app.reportOut) { toast('先生成内容'); break; }
        const range = LSD.aiLocal.weekRange();
        LSD.store.saveReport({
          kind: app.reportKind,
          period: app.reportKind === 'daily' ? U.mdCN(U.todayKey()) : (U.mdCN(range.start) + '-' + U.mdCN(range.end)),
          content: app.reportOut
        });
        toast('已存档', 'ok');
        render();
        checkBadges();
        break;
      }
      case 'open-report': {
        const s = LSD.store.get();
        const r = s.reports.find((x) => x.id === id);
        if (!r) break;
        openModal('entryModal', '<h3 id="entryModalTitle">' + (r.kind === 'daily' ? '日报' : '周报') + ' · ' + E(r.period) + '</h3>' +
          '<div class="copy-box">' + E(r.content) + '</div>' +
          '<div class="btn-row" style="margin-top:12px">' +
          '<button class="btn" data-action="copy-report-id" data-id="' + r.id + '">复制</button>' +
          '<button class="btn btn-red btn-sm" style="margin-left:auto" data-action="delete-report" data-id="' + r.id + '">删除</button></div>');
        break;
      }
      case 'copy-report-id': {
        const s = LSD.store.get();
        const r = s.reports.find((x) => x.id === id);
        if (r) U.copy(r.content).then(() => toast('已复制', 'ok'));
        break;
      }
      case 'delete-report': LSD.store.deleteReport(id); closeModals(); render(); break;

      /* 台账 */
      case 'ledger-tab': app.ledgerTab = btn.getAttribute('data-sub') || 'ledger'; render(); break;
      case 'new-incident': newIncidentModal(); break;
      case 'open-incident': incidentModal(id); break;
      case 'create-incident': {
        const title = (fv('#fTitle').value || '').trim();
        if (!title) { toast('标题不能为空'); break; }
        LSD.store.addIncident({
          title: title, kind: fv('#fKind').value, severity: fv('#fSev').value,
          impact: (fv('#fImpact').value || '').trim(),
          rootCause: (fv('#fRoot').value || '').trim(),
          action: (fv('#fAction').value || '').trim()
        });
        closeModals();
        toast('已记录', 'ok');
        render();
        checkBadges();
        break;
      }
      case 'save-incident': {
        LSD.store.updateIncident(id, {
          title: (fv('#fTitle').value || '').trim(),
          kind: fv('#fKind').value, severity: fv('#fSev').value,
          impact: (fv('#fImpact').value || '').trim(),
          rootCause: (fv('#fRoot').value || '').trim(),
          action: (fv('#fAction').value || '').trim(),
          status: fv('#fStatus').value
        });
        closeModals();
        toast('已保存', 'ok');
        render();
        break;
      }
      case 'delete-incident': {
        if (confirm('确定删除这条记录?')) { LSD.store.deleteIncident(id); closeModals(); render(); }
        break;
      }
      case 'gen-one-talk': {
        const s = LSD.store.get();
        const e = s.incidents.find((x) => x.id === id);
        if (!e) break;
        LSD.store.updateIncident(id, {
          impact: (fv('#fImpact').value || e.impact || '').trim(),
          rootCause: (fv('#fRoot').value || e.rootCause || '').trim(),
          action: (fv('#fAction').value || e.action || '').trim()
        });
        const ev = Object.assign({}, e, {
          impact: (fv('#fImpact').value || e.impact || '').trim(),
          rootCause: (fv('#fRoot').value || e.rootCause || '').trim(),
          action: (fv('#fAction').value || e.action || '').trim()
        });
        closeModals();
        openModal('entryModal', '<h3 id="entryModalTitle">话术 · ' + E(ev.title) + '</h3>' +
          '<div class="copy-box">' + E(ev.kind === 'debt' ? LSD.aiLocal.debtPlan(ev) : LSD.aiLocal.incidentTalk(ev)) + '</div>' +
          '<div class="btn-row" style="margin-top:12px"><button class="btn" data-action="copy-talk" data-id="' + ev.id + '">复制全部</button>' +
          '<button class="btn btn-ghost" data-action="close-modal">关闭</button></div>');
        break;
      }
      case 'gen-talk': {
        const s = LSD.store.get();
        if (!s.incidents.length) { toast('台账里还没有记录'); break; }
        let all = '';
        s.incidents.forEach((e) => {
          all += (e.kind === 'debt' ? LSD.aiLocal.debtPlan(e) : LSD.aiLocal.incidentTalk(e)) + '\n\n';
        });
        openModal('entryModal', '<h3 id="entryModalTitle">全部话术</h3><div class="copy-box">' + E(all) + '</div>' +
          '<div class="btn-row" style="margin-top:12px"><button class="btn" data-action="copy-all-talk">复制全部</button>' +
          '<button class="btn btn-ghost" data-action="close-modal">关闭</button></div>');
        break;
      }
      case 'copy-talk': {
        const s = LSD.store.get();
        const e = s.incidents.find((x) => x.id === id);
        if (e) U.copy(e.kind === 'debt' ? LSD.aiLocal.debtPlan(e) : LSD.aiLocal.incidentTalk(e)).then(() => toast('已复制', 'ok'));
        break;
      }
      case 'copy-all-talk': {
        const s = LSD.store.get();
        let all = '';
        s.incidents.forEach((e) => { all += (e.kind === 'debt' ? LSD.aiLocal.debtPlan(e) : LSD.aiLocal.incidentTalk(e)) + '\n\n'; });
        U.copy(all).then(() => toast('已复制', 'ok'));
        break;
      }
      case 'new-promo': newPromoModal(); break;
      case 'open-promo': promoModal(id); break;
      case 'create-promo': {
        const title = (fv('#fTitle').value || '').trim();
        if (!title) { toast('标题不能为空'); break; }
        LSD.store.addPromotion({
          title: title,
          period: (fv('#fPeriod').value || '本季度').trim(),
          content: (fv('#fContent').value || '').trim(),
          impact: (fv('#fImpact').value || '').trim()
        });
        closeModals();
        toast('已沉淀', 'ok');
        render();
        checkBadges();
        break;
      }
      case 'save-promo': {
        LSD.store.updatePromotion(id, {
          title: (fv('#fTitle').value || '').trim(),
          period: (fv('#fPeriod').value || '').trim(),
          content: (fv('#fContent').value || '').trim(),
          impact: (fv('#fImpact').value || '').trim()
        });
        closeModals();
        toast('已保存', 'ok');
        render();
        break;
      }
      case 'delete-promo': { LSD.store.deletePromotion(id); closeModals(); render(); break; }

      /* 流水 / 答复 */
      case 'new-answer-log': answerLogModal(); break;
      case 'edit-log': logModal(id); break;
      case 'save-log': {
        const text = (fv('#fText').value || '').trim();
        if (!text) { toast('内容不能为空'); break; }
        const patch = { text: text };
        const rEl = fv('#fResult');
        if (rEl) patch.result = (rEl.value || '').trim();
        LSD.store.updateLog(id, patch);
        closeModals();
        toast('已保存', 'ok');
        render();
        break;
      }
      case 'create-answer-log': {
        const title = (fv('#fTitle').value || '').trim();
        const result = (fv('#fResult').value || '').trim();
        if (!title) { toast('先把问题写一句'); break; }
        if (!result) { toast('答复结果也写一句,周报要用'); break; }
        const asker = (fv('#fAsker').value || '').trim();
        const channel = fv('#fChannel').value;
        const urgent = fv('#fUrgent').value;
        /* 答疑台账里落一条已解决 */
        const q = LSD.store.addQa({
          title: title, asker: asker, channel: channel, urgent: urgent,
          detail: '', answer: result, status: 'done',
          repliedAt: Date.now(), doneAt: Date.now(), minutes: 1
        });
        /* 流水里留一条带答复结果的记录 */
        const logText = '答复' + (asker ? asker : '对方') + '关于' + title + '的问题';
        LSD.store.addLog(logText, U.todayKey(), { kind: 'answer', result: result, qaId: q.id });
        closeModals();
        toast('已记入流水,周报里能看到', 'ok');
        render();
        break;
      }
      case 'qa-to-log': {
        const q = LSD.store.get().qa.find((x) => x.id === id);
        if (!q) break;
        const result = q.answer || '';
        const logText = '答复' + (q.asker ? q.asker : '对方') + '关于' + q.title + '的问题';
        const exist = LSD.store.get().logs.find((l) => l.qaId === q.id);
        if (exist) { toast('这条已经在流水里了'); break; }
        LSD.store.addLog(logText, U.todayKey(), { kind: 'answer', result: result, qaId: q.id });
        toast('已记入流水', 'ok');
        render();
        break;
      }

      /* 运维答疑 */
      case 'new-qa': newQaModal(); break;
      case 'open-qa': qaModal(id); break;
      case 'goto-qa':
        app.tab = 'ledger';
        app.ledgerTab = 'qa';
        U.$$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === 'ledger'));
        render();
        break;
      case 'qa-filter': app.qaFilter = btn.getAttribute('data-filter'); render(); break;
      case 'create-qa': {
        const title = (fv('#fTitle').value || '').trim();
        if (!title) { toast('先把问题写一句'); break; }
        const q = LSD.store.addQa({
          title: title,
          asker: (fv('#fAsker').value || '').trim(),
          channel: fv('#fChannel').value,
          urgent: fv('#fUrgent').value,
          detail: (fv('#fDetail').value || '').trim()
        });
        closeModals();
        toast('已记下,接着生成回复?', 'ok');
        render();
        checkBadges();
        showQaAnswer(q, LSD.aiLocal.answerQa(q));
        break;
      }
      case 'save-qa': {
        const patch = {
          title: (fv('#fTitle').value || '').trim(),
          asker: (fv('#fAsker').value || '').trim(),
          channel: fv('#fChannel').value,
          urgent: fv('#fUrgent').value,
          detail: (fv('#fDetail').value || '').trim(),
          answer: (fv('#fAnswer').value || '').trim()
        };
        if (!patch.title) { toast('问题不能为空'); break; }
        LSD.store.updateQa(id, patch);
        LSD.store.setQaStatus(id, fv('#fQaStatus').value);
        closeModals();
        toast('已保存', 'ok');
        render();
        break;
      }
      case 'delete-qa': {
        if (confirm('确定删除这条提问记录?')) { LSD.store.deleteQa(id); closeModals(); render(); }
        break;
      }
      case 'qa-status': {
        const st2 = btn.getAttribute('data-status');
        LSD.store.setQaStatus(id, st2);
        const q = LSD.store.get().qa.find((x) => x.id === id);
        closeModals();
        toast(st2 === 'done' ? '已结单,用时 ' + (q && q.minutes ? q.minutes : 1) + ' 分钟' : '已标记处理中', 'ok');
        render();
        break;
      }
      case 'gen-qa-answer': {
        const q = LSD.store.get().qa.find((x) => x.id === id);
        if (!q) break;
        showQaAnswer(q, LSD.aiLocal.answerQa(q));
        break;
      }
      case 'copy-qa-answer': {
        const q = LSD.store.get().qa.find((x) => x.id === id);
        if (!q) break;
        U.copy(LSD.aiLocal.answerQa(q)).then(() => toast('已复制,粘回钉钉就行', 'ok'));
        break;
      }
      case 'push-dingtalk': {
        const q = LSD.store.get().qa.find((x) => x.id === id);
        if (!q) break;
        pushDingTalk(LSD.aiLocal.answerQa(q), id);
        break;
      }

      /* AI */
      case 'quick-ask': sendAI(btn.getAttribute('data-text')); break;
      case 'send-ai': {
        const el = U.$('#aiInput');
        const v = el ? el.value : '';
        app.chatDraft = '';
        if (el) el.value = '';
        sendAI(v);
        break;
      }
      case 'quiz-answer': {
        const s = LSD.store.get();
        const m = s.chat.find((x) => x.id === btn.getAttribute('data-msg'));
        if (!m || !m.quiz) break;
        LSD.store.pushChat('ai', LSD.aiLocal.interviewAnswer(m.quiz));
        LSD.store.markQuiz(true);
        render();
        break;
      }

      /* 工具箱 */
      case 'open-panel': openModal('panelModal', LSD.views.panel()); break;
      case 'new-snippet': snippetModal(); break;
      case 'create-snippet': {
        const title = (fv('#fTitle').value || '').trim();
        const code = fv('#fCode').value || '';
        if (!title && !code) { toast('至少写点内容'); break; }
        const tags = (fv('#fTags').value || '').split(/[,，\s]+/).filter(Boolean);
        LSD.store.addSnippet({ title: title || '未命名', code: code, lang: fv('#fLang').value, tags: tags });
        closeModals();
        openModal('panelModal', LSD.views.panel());
        toast('已收藏', 'ok');
        checkBadges();
        break;
      }
      case 'copy-snippet': {
        e.stopPropagation();
        const s = LSD.store.get();
        const sn = s.snippets.find((x) => x.id === id);
        if (sn) U.copy(sn.code).then(() => toast('已复制「' + sn.title + '」', 'ok'));
        break;
      }
      case 'del-snippet': {
        e.stopPropagation();
        LSD.store.deleteSnippet(id);
        openModal('panelModal', LSD.views.panel());
        break;
      }

      /* 设置 */
      case 'open-settings': openModal('panelModal', LSD.views.settings()); break;
      case 'save-settings': {
        const s = LSD.store.get();
        s.profile.name = (fv('#setName').value || '牛马').trim().slice(0, 12);
        s.profile.role = (fv('#setRole').value || '').trim().slice(0, 16);
        s.profile.company = (fv('#setCompany').value || '').trim().slice(0, 24);
        s.settings.apiBase = (fv('#setBase').value || '').trim();
        s.settings.apiKey = (fv('#setKey').value || '').trim();
        s.settings.model = (fv('#setModel').value || '').trim();
        s.settings.remote = fv('#setRemote').checked;
        s.settings.dingtalkUrl = (fv('#setDingUrl').value || '').trim();
        s.settings.dingtalkSecret = (fv('#setDingSecret').value || '').trim();
        LSD.store.commit('settings');
        closeModals();
        toast('设置已保存', 'ok');
        render();
        break;
      }
      case 'export-data': {
        const blob = new Blob([LSD.store.exportJSON()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '牛马工作台-' + U.todayKey() + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast('数据已导出', 'ok');
        break;
      }
      case 'import-data': {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json';
        inp.style.display = 'none';
        // 必须挂到文档里再 click:游离元素的 click 不会弹出文件选择框
        document.body.appendChild(inp);
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          inp.remove();
          if (!f) return;
          const fr = new FileReader();
          fr.onload = () => {
            try { LSD.store.importJSON(fr.result); closeModals(); toast('导入成功', 'ok'); render(); }
            catch (e) { toast('导入失败:' + e.message, 'bad'); }
          };
          fr.readAsText(f);
        };
        inp.click();
        break;
      }
      case 'reset-data': {
        if (confirm('确定要重置所有数据吗?当前记录会被清空。')) {
          LSD.store.reset();
          app.reportOut = '';
          closeModals();
          toast('已重置为演示数据');
          render();
        }
        break;
      }

      case 'close-modal': closeModals(); break;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'aiInput') {
      e.preventDefault();
      const v = e.target.value;
      app.chatDraft = '';
      e.target.value = '';
      sendAI(v);
    }
    if (e.key === 'Escape') closeModals();
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'aiInput') { app.chatDraft = e.target.value; autoGrow(e.target); }
    if (e.target.id === 'snippetSearch') {
      app.snippetQuery = e.target.value;
      const body = U.$('#panelModalBody');
      const pos = e.target.selectionStart;
      body.innerHTML = LSD.views.panel();
      const again = U.$('#snippetSearch');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    }
  });

  window.addEventListener('beforeunload', function () { LSD.store.commit('bye'); });

  LSD.app = app;
  app.render = render;

  document.addEventListener('DOMContentLoaded', function () {
    render();
    const newly = LSD.store.checkBadges();
    if (newly && newly.length) setTimeout(() => showBadge(newly[0]), 900);
  });
})(window.LSD);
