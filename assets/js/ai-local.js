/* =========================================================================
   小牛 · 本机 AI 引擎
   1) genReport()     把散乱流水生成「能发出去的」周报
   2) polishLine()    单句价值化改写（技术动作 → 业务价值）
   3) incidentTalk()  事故/技术债 三档对外话术
   4) explainError()  常见报错的方向性诊断
   5) techChoice()    技术选型对比表
   6) chat()          统一意图路由
   完全在本机运行、无需联网；配置云端模型后由 ai.js 优先走云端。
   ========================================================================= */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';
  const U = LSD.util;

  /* ============================ 分类体系 ============================ */
  const CATS = [
    { key: 'fix', label: '缺陷修复', verb: '修复',
      kw: ['修复', '解决', '排查', '定位', 'bug', 'BUG', 'Bug', '缺陷', '报错', '异常', '故障', 'hotfix', '线上问题', '兜底', '回滚', '救火', '复现', '根因', '漏数', '丢消息', '重复提交', '数据不一致', '止损'],
      value: '消除线上隐患,降低同类问题复发风险' },
    { key: 'opt', label: '性能优化', verb: '优化',
      kw: ['优化', '性能', '提速', '慢查询', '压测', '缓存', '重构', '降本', '提升', '降低耗时', '扩容', '索引', 'GC', '内存', '线程', '响应时间', 'qps', 'QPS', 'TPS', '超时', '卡顿', '调整', '阈值', '限流'],
      value: '提升系统稳定性与响应效率,降低长期维护成本' },
    { key: 'dev', label: '功能交付', verb: '完成',
      kw: ['开发', '实现', '新增', '完成', '交付', '搭建', '接入', '对接', '落地', '输出接口', '开发了'],
      value: '支撑业务需求落地,补齐产品能力' },
    { key: 'test', label: '测试联调', verb: '完成',
      kw: ['测试', '联调', '回归', '用例', '验证', '自测', '提测', '走查', 'UAT', '压测报告'],
      value: '打通上下游数据链路,提前暴露问题,降低上线风险' },
    { key: 'rel', label: '发布上线', verb: '发布上线',
      kw: ['上线', '发布', '部署', '发版', '灰度', '投产', '切流', '交付生产', '推生产'],
      value: '完成交付,业务能力正式生效' },
    { key: 'design', label: '方案设计', verb: '输出',
      kw: ['设计', '方案', '评审', '技术选型', '架构', '调研', '文档', '梳理', '技术方案', 'RFC', '设计稿'],
      value: '明确方案与边界,降低后续返工成本' },
    { key: 'meet', label: '沟通对齐', verb: '参与',
      kw: ['会议', '对齐', '沟通', '同步', '站会', '讨论', '拉通', '汇报', '需求会', '评审会'],
      value: '对齐信息与口径,明确责任人与时间节点' },
    { key: 'support', label: '支持保障', verb: '支撑',
      kw: ['支持', '支撑', '协助', '处理', '答疑', 'oncall', 'Oncall', '值班', '临时支持', '配合'],
      value: '保障业务连续性,响应及时到位' },
    { key: 'learn', label: '调研学习', verb: '开展',
      kw: ['学习', '研究', '调研', '看源码', '读书', '了解', '预研', '技术调研', '复盘'],
      value: '补齐技术认知,支撑后续方案设计' },
    { key: 'plan', label: '规划排期', verb: '制定',
      kw: ['计划', '规划', '排期', '拆解', '估时', '工作量', '梳理需求'],
      value: '明确目标与节奏,保障整体交付节奏' }
  ];

  const RISK_KW = ['卡住', '卡在', '卡了', '阻塞', '等待', '依赖', '未完成', '延期', '风险', '推不动', '没排期', '待确认', '不明确', '卡点', '超期', '还没', '没确定', '等对方', '等业务', '等排期'];
  const NEXT_KW = ['下周', '下个迭代', '接下来', '后续', '下一步'];

  /* 技术对象识别:优先带技术后缀的中文词组,其次英文标识符 */
  const OBJ_SUFFIX = '接口|服务|系统|模块|页面|功能|组件|表|库|缓存|队列|网关|中间件|平台|流程|报表|字段|索引|日志|监控|告警|任务|脚本|需求|后台|中心|框架|容器|镜像|集群|消息|订单|支付|结算|用户|权限|登录|搜索|推荐|风控|对账|账单|报表|限流|阈值|配置|工单|超时|并发|分页|鉴权|埋点|路由|连接池|线程池|事务|消息体|索引';
  const OBJ_RE = new RegExp('([一-龥A-Za-z0-9]{1,10}(?:' + OBJ_SUFFIX + '))', 'g');
  const EN_RE = /\b([a-z][a-zA-Z0-9]{2,})\b/g;

  const PROBLEM_KW = ['慢', '卡', '报错', '超时', '重复', '丢', '泄露', '失败', '不可用', '崩溃', '阻塞', '耗尽', '堆积', '不准', '延迟', '抖动'];

  /* ============================ 基础抽取 ============================ */
  function classify(text) {
    const t = String(text || '');
    let best = null, bestScore = 0;
    for (const c of CATS) {
      let score = 0;
      for (const k of c.kw) if (t.indexOf(k) >= 0) score += k.length >= 3 ? 2 : 1;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best || { key: 'dev', label: '工作项', verb: '推进', value: '按计划推进,保障既定节奏' };
  }

  /* 前导动词表：命中即确定分类与输出动词 */
  const LEAD_VERBS = [
    { re: /^(排查|定位|修复|解决|处理|修)(了|过|下|掉)?/, cat: 'fix', verb: '修复' },
    { re: /^(优化|改进|提升|降低|减少|调整)(了|过|下)?/, cat: 'opt', verb: '优化' },
    { re: /^(完成|实现|开发|新增|搭建|接入|交付)(了|过)?/, cat: 'dev', verb: '完成' },
    { re: /^(联调|测试|验证|回归)(了|过)?/, cat: 'test', verb: '完成' },
    { re: /^(上线|发布|部署|发版|投产)(了|过)?/, cat: 'rel', verb: '发布' },
    { re: /^(输出|设计|编写|梳理|制定)(了|过|出)?/, cat: 'design', verb: '', self: true },
    { re: /^(参加|参与|对齐|沟通|同步|拉通)(了|过)?/, cat: 'meet', verb: '参与' },
    { re: /^(支持|支撑|协助|配合)(了|过)?/, cat: 'support', verb: '支撑' },
    { re: /^(学习|研究|调研|预研)(了|过)?/, cat: 'learn', verb: '', self: true }
  ];

  const CAT_VERB = {
    fix: '修复', opt: '优化', dev: '完成', test: '完成', rel: '发布',
    design: '输出', meet: '参与', support: '支撑', learn: '开展'
  };

  /* 剥离开头的主语/助词:「和测试联调了X」「把网关调到了X」 */
  function stripLead(text) {
    let o = String(text || '');
    o = o.replace(/^(和|跟|与|同)\s*(测试|产品|设计|业务|前端|后端|QA|qa|同事|团队|小组|业务方|测试同学|研发|运营)\s*/, '');
    o = o.replace(/^[把将]/, '');
    return o;
  }

  function cleanTail(s) {
    let o = String(s || '');
    o = o.replace(/[。！!？?，,、;；\s]+$/, '');
    o = o.replace(/(的问题|这个问题|相关工作|相关工作|的开发|的实现|的工作|的内容|等方面|方面|的改造)$/, '');
    o = o.replace(/[的地得]+$/, '');
    o = o.replace(/\s+/g, '');
    return o.trim();
  }

  function extractObject(text) {
    const t = stripLead(String(text || '').trim());
    if (!t) return '';
    // ① 前导动词
    for (const lv of LEAD_VERBS) {
      const m = t.match(lv.re);
      if (m) {
        let rest = t.slice(m[0].length);
        rest = rest.replace(/^(了|过|一下|一个|一次|个)+/, '');
        return cleanTail(rest);
      }
    }
    // ② 文本中出现的动作关键词之后的部分
    let bestPos = -1, bestVerb = '';
    for (const c of CATS) {
      for (const k of c.kw) {
        const i = t.indexOf(k);
        if (i >= 0 && (bestPos < 0 || i < bestPos)) { bestPos = i; bestVerb = k; }
      }
    }
    if (bestPos >= 0) {
      let rest = t.slice(bestPos + bestVerb.length);
      rest = rest.replace(/^(了|过|一下|一个|一次|个)+/, '');
      if (rest.length < 4) {
        // 关键词是修饰语(如 限流/阈值),把前面的名词一起带上
        const head = t.slice(0, bestPos + bestVerb.length);
        const hm = head.match(new RegExp('([一-龥A-Za-z0-9]{0,4}(?:' + OBJ_SUFFIX + '))$'));
        if (hm) rest = hm[1] + rest;
      }
      if (rest.length >= 2) return cleanTail(rest);
    }
    // ③ 技术名词兜底（短前缀，避免贪婪吞字）
    const m = t.match(new RegExp('([一-龥A-Za-z0-9]{0,3}(?:' + OBJ_SUFFIX + '))'));
    if (m && m[1].length >= 2) return cleanTail(m[1]);
    // ④ 英文标识符
    const en = t.match(EN_RE);
    if (en && en[1].length >= 3) return en[1];
    return '';
  }

  const RANGE_RE = /从\s*(\d+)\s*([^0-9]{0,10})到\s*(\d+)\s*([a-zA-Z%]*)/;
  const RANGE_STRIP = /从\s*\d+\s*[^0-9]{0,10}到\s*\d+\s*[a-zA-Z%]*/;

  function extractMetric(text) {
    const t = String(text || '');
    const range = t.match(RANGE_RE);
    if (range) return '阈值 ' + range[1] + '→' + range[3];
    const pct = t.match(/(\d+(?:\.\d+)?)\s*%/);
    if (pct) return '指标 ' + pct[1] + '%';
    const dur = t.match(/(\d+(?:\.\d+)?)\s*(ms|毫秒|秒|分钟|小时|min|s)\b/);
    if (dur) return '耗时 ' + dur[1] + dur[2];
    const qty = t.match(/(\d+)\s*(个接口|个需求|条数据|次|个|条|单|笔|张|台|人|天|万|亿)/);
    if (qty) return '规模 ' + qty[1] + qty[2];
    return '';
  }

  /* 把「从X到Y」这类指标从句子里摘掉,剩下的才是真正的业务对象 */
  function stripMetricClause(text) {
    if (!RANGE_RE.test(text)) return text;
    return text.replace(RANGE_STRIP, '').replace(/(调整|调|改|提升|降|到|至)+$/, '').replace(/[\s,，]+$/, '');
  }

  function extractProblem(text) {
    const t = String(text || '');
    for (const k of PROBLEM_KW) {
      const i = t.indexOf(k);
      if (i >= 0) {
        const s = Math.max(0, i - 6);
        const frag = t.slice(s, i + k.length + 4).replace(/[的了和与及在把]/g, '');
        return frag.length <= 18 ? frag : '';
      }
    }
    return '';
  }

  function isRisk(text) {
    const t = String(text || '');
    for (const k of RISK_KW) if (t.indexOf(k) >= 0) return true;
    return false;
  }

  function isNextPlan(text) {
    const t = String(text || '');
    for (const k of NEXT_KW) if (t.indexOf(k) >= 0) return true;
    return false;
  }

  /* ============================ 价值化改写 ============================ */
  function polishLine(text) {
    const raw0 = stripLead(String(text || '').trim());
    const raw = raw0;
    if (!raw) return '';
    const cat = classify(raw);

    // 风险类保留原句,改写反而会失真
    if (isRisk(raw)) return cleanTail(raw);

    // 前导动词优先决定动词与分类
    let verb = CAT_VERB[cat.key] || '推进';
    let catKey = cat.key;
    let obj = '';
    for (const lv of LEAD_VERBS) {
      const m = raw.match(lv.re);
      if (m) {
        verb = lv.self ? m[1] : (lv.verb || '推进');
        catKey = lv.cat;
        let rest = raw.slice(m[0].length).replace(/^(了|过|一下|一个|一次|个)+/, '');
        obj = cleanTail(stripMetricClause(rest).split(/[,，;；]/)[0]);
        break;
      }
    }
    if (!obj) {
      obj = extractObject(stripMetricClause(raw));
      const hit = CATS.find((c) => c.key === catKey);
      if (hit) verb = CAT_VERB[catKey] || '推进';
    }

    const real = CATS.find((c) => c.key === catKey) || cat;
    let phrase;
    if (catKey === 'test') phrase = verb + obj + '联调验证';
    else if (catKey === 'design' && !/(方案|设计|流程|文档|机制|规范)/.test(obj)) phrase = verb + obj + '方案';
    else phrase = verb + obj;

    const metric = extractMetric(raw);
    let out = phrase;
    if (metric) {
      const num = (metric.match(/\d+/) || [''])[0];
      if (!num || obj.indexOf(num) < 0) out += '(' + metric + ')';
    }
    out += ',' + real.value;
    return out;
  }

  function polishBlock(text) {
    const lines = String(text || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
    const out = [];
    lines.forEach((l) => { out.push(polishLine(l)); });
    return out.join('\n');
  }

  /* ============================ 周报生成 ============================ */
  function weekRange(d) {
    const day = d || new Date();
    const dow = day.getDay(); // 0=周日
    const offset = dow === 0 ? -6 : 1 - dow; // 本周一
    const mon = U.addDays(U.dateKey(day), offset);
    return { start: mon, end: U.addDays(mon, 6) };
  }

  function genReport(logs, opts) {
    opts = opts || {};
    const range = opts.range || weekRange();
    const items = (logs || []).filter((l) => {
      if (!opts.scope) return true;
      return l.date >= range.start && l.date <= range.end;
    });

    const progress = [];
    const outputs = [];
    const risks = [];
    const plans = [];
    const used = new Set();

    const answerItems = [];
    items.forEach((l) => {
      const t = String(l.text || '').trim();
      if (!t) return;
      /* 答复类流水单独归到「日常支持」,不混进本周进展 */
      if (l.kind === 'answer') {
        answerItems.push({ text: t, result: String(l.result || '').trim() });
        return;
      }
      const line = polishLine(t);
      const cat = classify(t);
      if (isNextPlan(t)) {
        plans.push(line);
        return;
      }
      if (isRisk(t)) {
        risks.push(line);
        return;
      }
      progress.push(line);
      if ((cat.key === 'rel' || cat.key === 'dev') && !used.has(t)) {
        used.add(t);
        outputs.push(line);
      }
    });

    // 下周计划兜底:取任务池里下周到期且未完成的
    const upcoming = (opts.tasks || []).filter((t) => t.status !== 'done' && t.due && t.due >= U.addDays(range.end, 1) && t.due <= U.addDays(range.end, 14));
    upcoming.slice(0, 5).forEach((t) => {
      plans.push('推进' + t.title + (t.due ? '(计划 ' + U.mdCN(t.due) + ' 前完成)' : ''));
    });

    const period = U.mdCN(range.start) + ' 至 ' + U.mdCN(range.end);
    let out = '【本周工作小结】' + period + '\n\n';
    out += '一、本周进展\n';
    if (progress.length) {
      progress.forEach((p, i) => { out += (i + 1) + '. ' + p + '\n'; });
    } else {
      out += '1. 本周以存量问题跟进与日常支持为主,无新增交付项。\n';
    }
    out += '\n二、关键产出\n';
    if (outputs.length) {
      outputs.slice(0, 6).forEach((p) => { out += '- ' + p + '\n'; });
    } else {
      out += '- 本周工作以过程性推进为主,关键产出集中在问题闭环与方案对齐。\n';
    }
    out += '\n三、风险与阻塞\n';
    if (risks.length) {
      risks.forEach((r) => { out += '- ' + r + '\n'; });
    } else {
      out += '- 本周无重大风险,各项事项按计划推进。\n';
    }
    out += '\n四、下周计划\n';
    if (plans.length) {
      plans.slice(0, 6).forEach((p) => { out += '- ' + p + '\n'; });
    } else {
      out += '- 继续推进当前迭代需求,跟进待联调事项\n';
      out += '- 完成遗留技术债的排期与资源协调\n';
      out += '- 持续跟进核心链路稳定性与监控告警收敛\n';
    }

    // 答复类流水不参与「缺量化指标」的统计,它的结果另有出处
    const missing = items.filter((l) => l.kind !== 'answer' && !extractMetric(l.text || '')).length;
    if (missing > 0 && items.length > 0) {
      out += '\n【小牛提示】本周有 ' + missing + ' 条流水没有量化指标,建议补充数字（耗时/数量/提升幅度）,汇报时更有说服力。\n';
    }
    /* 运维答疑也算工作量,有数据就带上,领导问起来不慌 */
    let qa = opts.qaStats;
    if (!qa && LSD.store && typeof LSD.store.qaStats === 'function') {
      try { qa = LSD.store.qaStats(); } catch (e) { qa = null; }
    }
    const supportCount = Math.max(answerItems.length, qa ? qa.week : 0);
    if (supportCount > 0) {
      out += '\n五、日常支持\n';
      answerItems.slice(0, 6).forEach((a) => {
        out += '- ' + a.text.replace(/^答复/, '') + (a.result ? ':' + a.result : '') + '\n';
      });
      if (qa && qa.week > 0) {
        out += '- 本周共处理各类提问 ' + qa.week + ' 条,已解决 ' + (qa.doneCount || 0) + ' 条';
        if (qa.avgReplyMin) out += ',平均首响 ' + qa.avgReplyMin + ' 分钟';
        if (qa.avgDoneMin) out += ',平均处理耗时 ' + qa.avgDoneMin + ' 分钟';
        out += '\n';
      }
      if (qa && qa.open) out += '- 仍有 ' + qa.open + ' 条待回复,下周继续跟进\n';
    }
    return out;
  }

  function genDaily(logs) {
    const items = (logs || []).filter((l) => l.date === U.todayKey());
    if (!items.length) return '【今日工作小结】' + U.mdCN(U.todayKey()) + '\n\n今日暂无录入流水。';
    let out = '【今日工作小结】' + U.mdCN(U.todayKey()) + '\n\n';
    items.forEach((l, i) => { out += (i + 1) + '. ' + polishLine(l.text) + '\n'; });
    return out;
  }

  /* ============================ 事故话术 ============================ */
  function incidentTalk(entry) {
    const e = entry || {};
    const title = e.title || '本次问题';
    const impact = e.impact || '部分用户功能受影响';
    const root = e.rootCause || '根因待定位';
    const action = e.action || '已完成止损并推进根因排查与改进';
    const sev = e.severity || 'mid';
    const sevTxt = sev === 'high' ? 'P0 级重大故障' : sev === 'low' ? '一般问题' : '较重要问题';

    let out = '【三档话术 · ' + title + '】\n\n';
    out += '① 内部同步版(团队群)\n';
    out += '各位好,' + title + '已处理完成。影响面:' + impact + '。当前状态:服务已恢复正常,正在做根因复盘。\n';
    out += '后续动作:' + action + '。复盘结论会在本周内同步到文档。\n\n';

    out += '② 向上汇报版(周会/主管)\n';
    out += '结论:' + title + '已经恢复,业务影响已收敛。\n';
    out += '影响范围:' + impact + '。\n';
    out += '根因:' + root + '。\n';
    out += '已完成:' + action + '。\n';
    out += '需要支持:暂无,如需额外资源或跨团队配合请指派。\n\n';

    out += '③ 对外沟通版(客户/用户群)\n';
    out += '尊敬的用户,您好。关于' + title + ',我们已第一时间介入处理并完成修复,服务目前已恢复正常。\n';
    out += '本次影响:' + impact + '。我们已组织专项复盘,从监控、预案、流程三个层面落实改进措施,避免同类问题再次发生。\n';
    out += '给您带来的不便,我们深表歉意。感谢您的理解与支持。\n\n';

    out += '【小牛提示】对外版本不要出现内部模块名、责任归属和具体人名;向上版本先给结论再给过程;内部版本只讲事实与动作,不带情绪判断。\n';
    out += '严重程度:' + sevTxt + '。\n';
    return out;
  }

  function debtPlan(entry) {
    const e = entry || {};
    const title = e.title || '该技术债';
    const impact = e.impact || '暂无明确业务影响,存在潜在风险';
    const root = e.rootCause || '历史架构遗留,演进过程中未及时重构';
    const action = e.action || '需排期评估,制定改造方案并分阶段落地';
    let out = '【技术债处理建议 · ' + title + '】\n\n';
    out += '现状与影响\n' + impact + '\n\n';
    out += '形成原因\n' + root + '\n\n';
    out += '处理动作\n' + action + '\n\n';
    out += '推进口径(可直接用于周报/评审)\n';
    out += '针对' + title + ',已完成现状盘点与影响面评估,明确改造边界与分阶段方案,后续将按排期逐步推进替换,期间通过灰度与监控保障业务无损。\n\n';
    out += '【小牛提示】技术债对外沟通要三要素齐:不甩锅(不写是谁留下的)、有方案(不是只说要改)、有兜底(说明改造期间如何保障稳定)。\n';
    return out;
  }

  /* ============================ 报错诊断 ============================ */
  const ERR_PATTERNS = [
    { k: ['NullPointerException', '空指针', 'NPE'], name: '空指针异常',
      cause: '对象未初始化即被访问;Map 取值未判空;远程返回 null 直接解引用',
      steps: ['定位堆栈第一处自己的代码,看哪个对象可能为 null', '对 Map.get / RPC 返回值 / 配置项补判空与默认值', '开启 Arthas 的 watch 观察入参是否为空'] },
    { k: ['OutOfMemoryError', 'OOM', '内存溢出', 'java.lang.OutOfMemory'], name: '内存溢出',
      cause: '无界缓存/集合持续堆积;大对象一次性加载;线程数过多导致栈与元空间溢出',
      steps: ['导出 heap dump,用 MAT 找占比最高的对象和引用链', '检查所有无界 Map/List 与本地缓存是否有淘汰策略', '评估堆大小与对象生命周期,必要时分批处理'] },
    { k: ['slow query', '慢查询', 'SQLTimeoutException', 'Lock wait timeout', '间隙锁'], name: 'SQL 慢查询/锁等待',
      cause: '索引缺失或失效;深分页;分页排序未走索引;事务长事务持锁',
      steps: ['开慢查询日志或 APM 抓取执行计划,看是否全表扫描', '用 EXPLAIN 验证索引命中,补联合索引并遵循最左前缀', '把深分页改为游标方式(where id > last_id)'] },
    { k: ['HikariPool', '连接池', 'connection pool', 'too many connections', '连接数'], name: '数据库连接池耗尽',
      cause: '慢 SQL 长期占用连接;连接未归还;连接池上限远小于并发量',
      steps: ['看连接池活跃数/等待数指标,定位是慢还是泄漏', '排查事务内做 RPC/HTTP 调用导致连接长期占用', '按压测结果重设 maximumPoolSize,并加超时与泄漏检测'] },
    { k: ['ClassNotFound', 'NoClassDefFoundError', 'NoSuchMethodError'], name: '类加载/依赖冲突',
      cause: 'jar 包版本冲突;依赖未打进包;运行时 classpath 与编译期不一致',
      steps: ['mvn dependency:tree 看是否有同包多版本', '清理本地仓库与 target 后重新构建,排查依赖收敛', '确认容器镜像里实际打的包与依赖是否完整'] },
    { k: ['deadlock', '死锁', 'Deadlock found'], name: '数据库死锁',
      cause: '两个事务以相反顺序获取相同行锁;索引缺失导致锁范围扩大',
      steps: ['SHOW ENGINE INNODB STATUS 看最近死锁片段', '统一所有事务的加锁顺序,缩短事务持有时间', '补齐查询条件上的索引,减少扫描与加锁范围'] },
    { k: ['RejectedExecutionException', '线程池', '拒绝策略', 'thread pool'], name: '线程池耗尽/拒绝任务',
      cause: '核心线程数不足;任务执行过慢堆积;下游依赖超时拖垮线程池',
      steps: ['打印活跃线程数与队列长度,确认是排队还是拒绝', '给下游调用加超时与熔断,避免长任务占满线程', '分离核心链路与耗时任务,避免共用池'] },
    { k: ['lag', '消费积压', 'Kafka', 'RocketMQ', '积压'], name: '消息消费积压',
      cause: '消费逻辑变慢;单条处理耗时长;下游接口限流;分区数不足导致并行度低',
      steps: ['看消费组 lag 曲线,判断是突增还是持续积压', '排查消费端处理耗时与下游 RT,必要时扩消费线程', '紧急时先扩容消费者或转存后离线消费'] },
    { k: ['timeout', '超时', 'timed out', 'ReadTimeout'], name: '调用超时',
      cause: '下游 RT 变慢;网络抖动;连接池耗尽排队;超时配置过短',
      steps: ['分层确认是网络、应用还是下游:看链路追踪各 span 耗时', '区分连接超时与读取超时,后者多半是处理慢', '加熔断降级与重试退避,不要无限重试'] },
    { k: ['CORS', '跨域', 'Access-Control-Allow-Origin'], name: '跨域被拒',
      cause: '服务端未返回允许来源头;预检请求被拦;带凭证时不能配通配符',
      steps: ['浏览器 Network 看 OPTIONS 预检是否 200/403', '服务端显式回显允许的 Origin,并放行需要的 Header', '带 cookie 时 Access-Control-Allow-Origin 不能是 *'] },
    { k: ['404', 'Not Found', '接口不存在'], name: '接口 404',
      cause: '网关路由未配;版本路径变更;前端调用地址与后端不一致;容器未更新',
      steps: ['用 curl 直连网关与后端,确认是哪一跳断掉', '核对路由表、上下文路径与版本号', '确认发布时间与灰度规则是否一致'] },
    { k: ['500', 'Internal Server Error'], name: '服务端 500',
      cause: '未捕获异常;空指针;依赖异常未处理;序列化失败',
      steps: ['查应用日志中的第一个异常堆栈,不要看最后一个', '确认异常是否被全局处理器吞掉导致无堆栈', '补齐降级返回,避免异常直接透出给用户'] },
    { k: ['StackOverflow', '栈溢出'], name: '栈溢出',
      cause: '递归无终止条件;循环引用导致序列化栈溢出;正则回溯过深',
      steps: ['看堆栈是否出现同一方法重复出现', '为递归补终止条件与最大深度', '检查 JSON 序列化是否有双向引用'] },
    { k: ['GC', 'FullGC', '频繁GC', 'STW'], name: 'GC 频繁/停顿',
      cause: '大对象直接进老年代;缓存无上限;内存泄漏;堆设置不合理',
      steps: ['看 GC 日志确认是老年代增长还是晋升过快', '排查静态集合与缓存是否有清理逻辑', '调整堆与 GC 参数,但先解决代码层面的泄漏'] },
    { k: ['Redis', '缓存穿透', '缓存击穿', '缓存雪崩', '缓存击穿'], name: 'Redis 缓存三大问题',
      cause: '穿透=查不存在的key;击穿=热点key过期;雪崩=大量key同时过期或实例宕机',
      steps: ['穿透:空值缓存或布隆过滤器', '击穿:热点 key 加互斥锁/逻辑过期', '雪崩:过期时间加随机扰动,做多级缓存与集群高可用'] },
    { k: ['Cannot read properties of undefined', 'Cannot read property', 'undefined is not a function'], name: '前端 undefined 访问',
      cause: '接口字段缺失;异步数据未初始化就渲染;解构了可能为空的层级',
      steps: ['先打日志确认返回结构,别急着加可选链', '对返回体做默认值兜底与类型校验', '在数据加载前加骨架态,避免渲染未初始化状态'] },
    { k: ['KeyError', 'ModuleNotFoundError', 'IndentationError', 'TypeError'], name: 'Python 报错',
      cause: 'KeyError=字典键不存在;ModuleNotFound=环境缺依赖或解释器不一致;TypeError=类型不匹配',
      steps: ['KeyError 用 .get(key, default) 或先判断 key 是否存在', 'ModuleNotFound 核对虚拟环境与 requirements 版本', 'TypeError 在打印处确认实际类型,避免 None 参与运算'] },
    { k: ['nil pointer', 'nil map', 'goroutine', 'panic'], name: 'Go 报错',
      cause: 'nil 指针解引用;向 nil map 写入;goroutine 泄漏;panic 未 recover',
      steps: ['go vet 与 errcheck 静态扫描', '向 nil map 写入前先 make 初始化', '在 goroutine 入口统一 recover 并打日志'] },
    { k: ['no space left', 'OOM Killed', '磁盘', 'disk full'], name: '磁盘写满 / 容器被 OOM Kill',
      cause: '日志无限增长;容器 memory limit 超出被 kill;临时文件未清理',
      steps: ['df -h 与 du -sh 定位占用目录', '配置日志切割与保留策略,清理历史文件', '为容器设置合理 memory limit 与 JVM 容器感知参数'] }
  ];

  function explainError(text) {
    const t = String(text || '');
    if (!t) return '把报错信息贴进来(含关键堆栈),我帮你定位方向。';
    let hit = null;
    for (const p of ERR_PATTERNS) {
      for (const k of p.k) if (t.indexOf(k) >= 0) { hit = p; break; }
      if (hit) break;
    }
    let out = '';
    if (hit) {
      out += '【判断】大概率是:' + hit.name + '\n\n';
      out += '常见根因\n';
      hit.cause.split(';').forEach((c) => { out += '- ' + c.trim() + '\n'; });
      out += '\n建议排查顺序\n';
      hit.steps.forEach((s, i) => { out += (i + 1) + '. ' + s + '\n'; });
      out += '\n【小牛提示】贴完整堆栈第一行到"Caused by"那一层,信息量比只贴报错名大得多。接上云端模型后,还能帮你逐行读堆栈。\n';
    } else {
      out += '这段报错我没有内置的匹配规则,先给你一个通用定位路径:\n\n';
      out += '1. 先看堆栈最上面的业务代码行,而不是最底层的框架异常\n';
      out += '2. 确认是稳定必现还是偶发,偶发优先怀疑并发与时序\n';
      out += '3. 确认是本地复现还是线上才有,线上才有优先查配置与数据量\n';
      out += '4. 打日志与加监控,把猜测变成证据\n\n';
      out += '【小牛提示】在设置里接一个云端模型,我就能针对你的具体堆栈逐行分析了。\n';
    }
    return out;
  }

  /* ============================ 运维答疑 ============================ */
  /* 提问分类：不同类型的「问题」需要的排查动作和要问对方的信息完全不同 */
  const QA_TYPES = [
    { key: 'error', name: '报错异常',
      match: /(报错|异常|error|exception|失败|500|502|503|404|超时|timeout|空指针|null|oom|崩溃|挂了|不生效|报了个)/i,
      verdict: '这是报错类问题,先看服务端的报错日志,而不是先猜代码。',
      actions: ['让对方把完整报错和堆栈贴出来(含时间点)', '按报错关键字定位到具体代码路径', '确认是稳定必现还是偶发,偶发优先怀疑并发与时序'],
      asks: ['完整报错信息或截图', '报错发生的具体时间(精确到分钟)', '最近一次发版或配置变更'],
      est: 30 },
    { key: 'perm', name: '权限访问',
      match: /(权限|没权限|无权|登录不上|登不了|403|401|访问不了|看不到|授权|白名单|被拒)/i,
      verdict: '权限类问题九成是「账号没绑资源」或「授权层级不对」,先查授权再查代码。',
      actions: ['确认对方用的哪个账号、哪个角色', '确认目标资源有没有挂到这个角色下', '确认是不是走了另一套鉴权(网关/应用/数据权限)'],
      asks: ['使用的账号或用户 ID', '要访问的具体资源(接口/表/文件)路径', '是全部人访问不了还是只有他'],
      est: 20 },
    { key: 'config', name: '配置环境',
      match: /(配置|环境|地址|域名|端口|参数|开关|环境变量|哪个地址|填什么|key|token|白名单)/i,
      verdict: '配置类问题先对齐「哪个环境、哪份配置、是否生效」,再动代码。',
      actions: ['先确认是哪个环境(测试/预发/生产)', '确认配置项实际取值,别只看配置文件', '确认改完是否需要重启或刷新才生效'],
      asks: ['所在环境(测试/预发/生产)', '相关配置项或页面截图', '最近是否改过这块配置'],
      est: 15 },
    { key: 'data', name: '数据核对',
      match: /(数据|查不到|查不出|对不上|没有记录|少了|多了|重复|不一致|为空|null 了|没生成)/i,
      verdict: '数据类问题先确认查询条件和数据有没有真的落库,再怀疑展示逻辑。',
      actions: ['确认查询条件:主键、时间范围、过滤条件', '直接查库看数据到底在不在', '确认是写入丢数据还是查询过滤掉了'],
      asks: ['具体的数据标识(订单号/用户 ID 等)', '查询的大致时间范围', '期望结果和实际结果的截图'],
      est: 20 },
    { key: 'howto', name: '操作用法',
      match: /(怎么用|如何使用|怎么操作|怎么改|怎么弄|步骤|流程|在哪|入口|教程|文档)/i,
      verdict: '操作类问题直接给步骤,不用复现也不用排查。',
      actions: ['给出 3 步以内的操作路径', '把入口位置写清楚(页面/菜单/命令)', '补一句「做完还是不行就找我」兜底'],
      asks: ['你当前在哪个页面/想完成什么目标'],
      est: 5 },
    { key: 'perf', name: '性能延迟',
      match: /(慢|卡|延迟|耗时|timeout|超时|rt|qps|并发|压力大|打不开|转圈)/i,
      verdict: '性能类问题没有时间窗和指标就是空谈,先把数据拿到。',
      actions: ['确认慢的时间段和具体接口', '看 P99 / 慢查询 / 依赖耗时,定位瓶颈在哪一段', '区分是数据量涨上来的还是单次变慢'],
      asks: ['具体接口或页面', '慢下来的时间段', '是否有并发/批量操作'],
      est: 45 },
    { key: 'deploy', name: '发布部署',
      match: /(发布|部署|上线|回滚|版本|环境包|镜像|重启|扩容|没生效)/i,
      verdict: '部署类问题先确认「发没发、生效没生效、流量切没切」。',
      actions: ['确认目标版本是否已经发布成功', '确认配置和镜像是否是新版本', '确认流量是否已经切到新版本,必要时先回滚'],
      asks: ['发布时间和版本号', '是所有人都不生效还是部分', '期望在哪个环境验证'],
      est: 30 },
    { key: 'other', name: '待分类',
      match: null,
      verdict: '信息还不够,先补齐再动手 —— 但也别让对方等。',
      actions: ['先把问题复述一遍确认理解一致', '确认影响范围:一个人、一个模块还是全量', '给一个明确的时间点,别让它悬着'],
      asks: ['这个问题的具体表现是什么', '什么时候开始的、之前正常吗', '影响谁、影响多大'],
      est: 15 }
  ];

  function classifyQa(text) {
    const t = String(text || '');
    for (const q of QA_TYPES) {
      if (q.key !== 'other' && q.match.test(t)) return q;
    }
    return QA_TYPES[QA_TYPES.length - 1];
  }

  /* 从「钉钉有人问我这个怎么弄」这种句子里抠出问题本身 */
  function qaTitleFrom(text) {
    let t = String(text || '').trim();
    const m = t.match(/(?:有人问|问我|被问|来问|被咨询|咨询我)\s*[,:：]?\s*(.+)$/);
    if (m) t = m[1];
    t = t.replace(/^我\s*/, '').replace(/^(这个|那个|关于|我想问)\s*/g, '').replace(/^(问题|事情)\s*[:：]?\s*/, '');
    return t.trim() || '这个问题';
  }

  /* 给一条被问的问题,生成可以直接回过去的答复 */
  function answerQa(q) {
    const item = q || {};
    const title = String(item.title || '').trim() || '这个问题';
    const detail = String(item.detail || '').trim();
    const full = title + ' ' + detail;
    const type = classifyQa(full);
    const urgent = item.urgent === 'high';
    const who = String(item.asker || '').trim();
    const hi = who ? ('「' + title + '」') : ('这个「' + title + '」');

    /* 一句话回复：先接住,给预期,再要信息 */
    let brief = '收到,';
    if (urgent) brief += '这个我优先处理,';
    brief += hi + '我看下。';
    const needList = type.asks.slice(0, 2).join('、');
    brief += '方便的话把' + needList + '发我,预计 ' + type.est + ' 分钟内给你结论。';

    /* 完整回复：结论 → 动作 → 要什么 → 什么时候 */
    let fullOut = '【完整回复】\n\n';
    fullOut += '问题:' + title + (type.key !== 'other' ? '(' + type.name + ')' : '') + '\n\n';
    fullOut += '我的判断\n' + type.verdict + '\n\n';
    fullOut += '我会这么查\n';
    type.actions.forEach((a, i) => { fullOut += (i + 1) + '. ' + a + '\n'; });
    fullOut += '\n需要你提供\n';
    type.asks.forEach((a) => { fullOut += '- ' + a + '\n'; });
    fullOut += '\n预计时间:' + type.est + ' 分钟内给结论;如果定位比预期久,我会先同步进展再继续。';

    /* 如果是报错类,把排查顺序也带上 */
    if (type.key === 'error') {
      const ex = explainError(full);
      const m = ex.match(/建议排查顺序\n([\s\S]*?)(?:\n\n|$)/);
      if (m) fullOut += '\n\n排查顺序(可直接照着看)\n' + m[1].trim();
    }

    let out = '【一句话回复】(群里直接发这句)\n' + brief + '\n\n' + fullOut;
    out += '\n\n【小牛提示】别把回复写成「我看看」。接住 + 给预期 + 要信息,三件事齐了对方才不追着问。';
    return out;
  }

  /* ============================ 技术选型 ============================ */
  const CHOICES = {
    'mysql|postgres|postgresql': {
      title: 'MySQL vs PostgreSQL',
      rows: [
        ['复杂查询/窗口函数/CTE', 'MySQL 8.0 已支持但优化较弱', 'PostgreSQL 更强,复杂 SQL 表现好'],
        ['JSON 支持', 'JSON 类型能力有限', 'JSONB 索引与查询能力强得多'],
        ['地理空间', '一般', 'PostGIS 生态成熟'],
        ['分库分表生态', 'ShardingSphere/中间件成熟', 'Citus 等方案,但国内生态偏少'],
        ['写入并发', 'InnoDB 够用,生态工具多', 'MVCC 表现好'],
        ['国内运维与人才储备', '非常多', '相对少']
      ],
      verdict: '如果业务有复杂报表、地理空间、或者 SQL 能力是核心竞争力,选 PostgreSQL;否则国内团队默认 MySQL,生态和排障成本更低。'
    },
    'redis|caffeine|本地缓存': {
      title: 'Redis vs 本地缓存(Caffeine)',
      rows: [
        ['一致性', '集中存储,多实例共享', '各实例独立,存在不一致窗口'],
        ['延迟', '网络往返,约 0.5-2ms', '纳秒级,贴近 CPU'],
        ['容量', '受内存限制,可横向扩', '受单机堆内存限制'],
        ['适用场景', '分布式共享、计数、限流、跨服务', '热点数据读放大、本地高频读'],
        ['风险', '依赖 Redis 稳定性,需防雪崩击穿', '需处理数据失效与预热']
      ],
      verdict: '两者不是二选一。标准做法是两级缓存:本地缓存挡住读放大,Redis 做分布式一致与兜底。'
    },
    'kafka|rabbitmq|rocketmq': {
      title: 'Kafka vs RabbitMQ',
      rows: [
        ['模型', '分区日志,顺序写磁盘', '队列模型,内存优先'],
        ['吞吐', '极高,百万级 TPS', '较高,但受内存与路由开销影响'],
        ['延迟', '毫秒级', '微秒级'],
        ['消息路由', '以分区消费为主', '灵活:topic/exchange/路由键'],
        ['运维复杂度', '高(需自行管分区、副本、积压)', '较低'],
        ['典型场景', '日志、埋点、数据管道、流式计算', '业务解耦、任务分发、事务消息']
      ],
      verdict: '做数据管道与事件流选 Kafka;做业务解耦且需要灵活路由选 RabbitMQ。'
    },
    '微服务|单体|单體': {
      title: '单体 vs 微服务',
      rows: [
        ['启动与部署', '一次部署,快', '多服务编排,慢'],
        ['排障成本', '低,一次断点看全链路', '高,需链路追踪与日志聚合'],
        ['团队协作', '多人同时改一个工程易冲突', '边界清晰,冲突少'],
        ['扩展性', '整体扩容,浪费资源', '按热点服务独立扩容'],
        ['故障半径', '一个模块崩可能拖垮全站', '有隔离,但也可能雪崩'],
        ['当前环境建议', '业务未验证、团队小于 8 人时更稳', '需要独立扩缩容或多团队并行时']
      ],
      verdict: '先单体后拆分是更稳的路。微服务不是目标,解决的是团队并行与独立伸缩问题,解决不了组织问题。'
    },
    '分布式锁|redisson|zookeeper': {
      title: 'Redis 分布式锁 vs ZooKeeper',
      rows: [
        ['性能', '高,毫秒级', '较低,写操作需过半确认'],
        ['一致性模型', '最终一致,存在主从切换丢锁风险', 'ZAB 强一致'],
        ['运维', '简单,复用现有 Redis', '需独立集群,运维成本高'],
        ['适用场景', '一般业务防重、超时兜底', '强一致选主、协调场景'],
        ['风险', '必须处理续期与误删锁', '连接抖动影响业务']
      ],
      verdict: '性能优先选 Redisson,但务必加看门狗续期与唯一 value 校验;强一致场景再上 ZooKeeper。'
    },
    'grpc|http|restful': {
      title: 'gRPC vs HTTP/JSON',
      rows: [
        ['性能', 'Protobuf 二进制,更快', 'JSON 体积大,解析开销高'],
        ['可读性与调试', '需专用工具', 'curl 就能调,排查快'],
        ['跨语言', '需生成代码', '天然跨语言'],
        ['浏览器支持', '需网关代理', '原生支持'],
        ['适用场景', '内部高频服务调用', '对外开放接口、浏览器直连']
      ],
      verdict: '内部服务之间用 gRPC 换性能与契约约束;对外一律 HTTP,不要把 gRPC 直接暴露给前端。'
    },
    '分库分表|单表|分区表': {
      title: '分库分表 vs 单表',
      rows: [
        ['数据量', '单表千万级开始吃力', '可支撑更大规模'],
        ['查询复杂度', '跨库聚合与分页复杂度陡增', 'SQL 简单'],
        ['事务', '跨库事务成本高', '本地事务即可'],
        ['运维', '需中间件、扩容、数据迁移', '简单'],
        ['何时该上', '确认单表优化与归档已到瓶颈时', '默认从这里开始']
      ],
      verdict: '先做索引优化、分区归档、读写分离,这些成本低得多。分库分表是最后一步,不是第一步。'
    }
  };

  function techChoice(a, b) {
    const key = [String(a || '').toLowerCase(), String(b || '').toLowerCase()].sort().join('|');
    let found = null;
    for (const k of Object.keys(CHOICES)) {
      const parts = k.split('|');
      if (parts.some((p) => p && (key.indexOf(p) >= 0 || p.indexOf(key) >= 0))) { found = CHOICES[k]; break; }
    }
    if (!found) {
      return '我内置的选型库覆盖:MySQL/PG、Redis/本地缓存、Kafka/RabbitMQ、微服务/单体、分布式锁、gRPC/HTTP、分库分表。\n换一个说法问我试试,或者把具体场景告诉我,我按场景给判断。';
    }
    let out = '【' + found.title + '】\n\n';
    const labels = choiceLabels(found.title);
    found.rows.forEach((r) => {
      out += '▸ ' + r[0] + '\n';
      out += '   ' + labels[0] + ':' + stripLabel(r[1], labels[0]) + '\n';
      out += '   ' + labels[1] + ':' + stripLabel(r[2], labels[1]) + '\n\n';
    });
    out += '【结论】' + found.verdict + '\n';
    out += '\n【小牛提示】选型先问三句:数据量级多大、延迟要求多高、团队里有人能维护吗。多数错误选型败在第三句。\n';
    return out;
  }
  /* 从标题里取出对比双方的名字,例如 "MySQL vs PostgreSQL" -> ["MySQL","PostgreSQL"] */
  function choiceLabels(title) {
    const i = String(title || '').indexOf(' vs ');
    if (i < 0) return ['A', 'B'];
    return [title.slice(0, i).trim(), title.slice(i + 4).trim()];
  }
  /* 去掉描述里重复的开头产品名,避免出现 "MySQL:MySQL 8.0 ..." 这种废话 */
  function stripLabel(text, label) {
    const t = String(text || '');
    if (!label || t.indexOf(label) !== 0) return t;
    let rest = t.slice(label.length).replace(/^[\s:：·、,，\-]+/, '');
    rest = rest.replace(/^\d+(?:\.\d+)*\s*/, '');
    return rest || t;
  }

  /* ============================ 面试 ============================ */
  function pickQuestion(pool, exclude) {
    const avail = pool.filter((q) => !exclude || !exclude.includes(q.q));
    if (!avail.length) return null;
    const q = avail[Math.floor(Math.random() * avail.length)];
    return q;
  }

  function interviewAnswer(q) {
    return '【参考要点】' + q.a + '\n\n【追问方向】' + q.follow + '\n\n【小牛提示】先给结论再讲原理,最后落到项目里的实际取舍 —— 面试官要的是判断力,不是背诵。';
  }

  /* ============================ 意图路由 ============================ */
  function chat(input, ctx) {
    const text = String(input || '').trim();
    if (!text) return '想聊点什么?';
    ctx = ctx || {};
    const lower = text.toLowerCase();

    // 意图关键词先算好,后面分支共用,避免「事故话术」被润色分支截胡
    const hasIncident = /(事故|线上问题|故障复盘|复盘材料|对外怎么说|怎么说清楚)/.test(text);
    const hasTalk = /(话术|怎么说|对外|沟通|汇报|同步|复盘|怎么写)/.test(text);
    const hasPolish = /(润色|改写|体面|美化|措辞|翻译成人话)/.test(text);
    // 有事故关键词,要么明确要话术,要么压根没提润色 —— 才走事故分支
    const wantIncident = hasIncident && (hasTalk || !hasPolish);

    /* 答疑：有人来问问题 */
    if (/(有人问|问我|被问|来问|答疑|怎么回复|怎么答|回复一下|群里问|钉钉问|问我的|接了个问题)/.test(text)) {
      const pending = (ctx.qa || []).filter((q) => q.status !== 'done');
      if (pending.length) {
        let out = '当前有 ' + pending.length + ' 条待处理提问:\n\n';
        pending.slice(0, 6).forEach((q) => {
          out += '- ' + q.title + (q.asker ? '(' + q.asker + ')' : '') + ' · ' + (q.urgent === 'high' ? '高优' : '普通') + '\n';
        });
        out += '\n到「台账 → 运维答疑」可以一键生成回复、标记处理中或结单。\n';
        out += '想现在就把某条变成回复,直接说「有人问我:' + pending[0].title + '」,我给你写好。';
        return { text: out };
      }
      return { text: answerQa({ title: qaTitleFrom(text) }) + '\n\n(这是按问题类型给的应答框架。把具体信息补给我,或者到「台账 → 运维答疑」速记一条,生成的回复会更贴。)' };
    }
    /* 报错 */
    if (/(报错|异常|error|exception|堆栈|traceback|NullPointer|OOM|超时|timeout|死锁|崩溃|5\d\d|404)/i.test(text) && text.length > 8) {
      return { text: explainError(text) };
    }
    /* 周报 */
    if (/(周报|月报|日报|汇报材料|总结一下)/.test(text)) {
      const logs = ctx.logs || [];
      if (!logs.length) {
        return { text: '去「周报」页把本周做了什么一条条丢进流水框,我把散乱流水改写成能直接发出去的周报。\n\n关键是我不做无脑润色 —— 我会识别每条属于修复/优化/交付/联调/上线哪一类,再补上业务价值口径,并提示你哪些条目缺量化指标。' };
      }
      return { text: genReport(logs, { tasks: ctx.tasks }) };
    }
    /* 事故(排在话术改写前面,否则「生成事故对外话术」会被当成润色) */
    if (wantIncident) {
      const t = text.replace(/^(帮我|请|给我|帮忙)?\s*(生成|写|来|出|做|整)(一?[份个])?\s*/, '').replace(/(的话术|一份话术|话术)$/, '').trim();
      return { text: incidentTalk({ title: t || '本次线上问题' }) + '\n把影响面、根因、后续动作补给我,我能生成更贴合的三档话术。' };
    }
    /* 话术改写 */
    if (/(润色|改写|体面|美化|怎么写|话术|措辞|翻译成人话)/.test(text)) {
      return { text: polishBlock(text.replace(/^[^:：\n]*[:：]\s*/, '')) || '把要改写的句子直接发我,一行一句,我逐条改成业务价值口径。' };
    }
    /* 选型 */
    if (/(对比|选型|区别|差别|用哪个|怎么选|选哪个|还是用|优缺点|哪个好|相比|取舍|\bvs\b)/i.test(text)) {
      return { text: techChoice(text, '') };
    }
    /* 面试 */
    if (/(面试|八股|复习|出题|考考我|背题)/.test(text)) {
      const pool = ctx.questions || [];
      const q = pickQuestion(pool);
      if (!q) return { text: '题库是空的,去设置里导入一份八股题库,或者换个问法。' };
      return { text: '来一题(' + q.level + '):\n\n' + q.q, quiz: q };
    }
    /* 加班/情绪 */
    if (/(加班|好累|撑不住|不想干|想辞职|离职|内卷|35岁|年龄焦虑)/.test(text)) {
      return { text: '先说一句:你的价值不由工位上的小时数决定。\n\n真要动的时候,先把台账里的技术债和业绩素材补齐 —— 那些是你下一轮谈判的筹码,不是负担。\n\n要是只是今天累了,把手上的活按重要性砍到只剩一件必须今天做的,剩下的明早再说。这活儿我帮你排,你说要做哪几件。' };
    }
    /* 下班/摸鱼 */
    if (/(下班|摸鱼|休息|周末|放假|喝一杯|吃个饭)/.test(text)) {
      return { text: '关掉页面就是最优解。\n\n真要带点压力回去的话,看两集:B站的《人生七年》看看同龄人怎么过的,《最后的棒棒》看看最底层的人怎么不被时代甩下的。\n\n不过现在别看,先睡。' };
    }
    /* 需求 */
    if (/(需求|排期|延期|风险|阻塞|怎么排|优先级)/.test(text)) {
      const ts = ctx.tasks || [];
      const pend = ts.filter((t) => t.status !== 'done');
      const late = pend.filter((t) => t.due && U.diffDays(t.due, U.todayKey()) < 0);
      let out = '当前需求池里有 ' + pend.length + ' 项未完成。\n';
      if (late.length) {
        out += '其中 ' + late.length + ' 项已超期,先处理这些:\n';
        late.forEach((t) => { out += '- ' + t.title + '(原定 ' + U.mdCN(t.due) + ',当前状态 ' + t.status + ')\n'; });
      }
      const risky = pend.filter((t) => t.risk === 'high');
      if (risky.length) {
        out += '\n高风险 ' + risky.length + ' 项:\n';
        risky.forEach((t) => { out += '- ' + t.title + (t.blocked ? '(' + t.blocked + ')' : '') + '\n'; });
      }
      out += '\n【建议顺序】先超期、再高风险、最后按依赖关系排。延期这件事,越早说是成本最低的沟通。';
      return { text: out };
    }
    /* 摸底 */
    return {
      text: '我可以帮你干这些:\n\n' +
        '· 周报 —— 把流水改成能直接发的周报(去「周报」页录流水)\n' +
        '· 报错 —— 贴报错和堆栈,我给排查顺序\n' +
        '· 话术 —— 把一段话改成业务价值口径\n' +
        '· 事故 —— 生成内部/向上/对外三档话术\n' +
        '· 选型 —— MySQL vs PG、Redis vs 本地缓存、Kafka vs MQ 等\n' +
        '· 面试 —— 按岗位出八股题并给追问方向\n\n' +
        '现在最想处理哪一件?'
    };
  }

  LSD.aiLocal = {
    genReport: genReport,
    genDaily: genDaily,
    polishLine: polishLine,
    polishBlock: polishBlock,
    incidentTalk: incidentTalk,
    debtPlan: debtPlan,
    explainError: explainError,
    answerQa: answerQa,
    classifyQa: classifyQa,
    QA_TYPES: QA_TYPES,
    techChoice: techChoice,
    interviewAnswer: interviewAnswer,
    classify: classify,
    extractObject: extractObject,
    extractMetric: extractMetric,
    weekRange: weekRange,
    chat: chat,
    CATS: CATS
  };
})(window.LSD);
