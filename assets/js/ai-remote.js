/* 云端大模型适配器（可选）
   家长/自己在"设置"里填入任意 OpenAI 兼容接口的 Base URL / API Key / 模型名后启用。
   未配置或调用失败时，ai.js 会自动回退到离线引擎，功能不中断。 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';

  function cfg() { return LSD.store.get().settings || {}; }

  function endpoint() {
    const c = cfg();
    let base = (c.apiBase || '').trim().replace(/\/+$/, '');
    if (!base) return '';
    if (/\/chat\/completions$/.test(base)) return base;
    return base + '/chat/completions';
  }

  async function callChat(messages, temperature) {
    const c = cfg();
    const url = endpoint();
    if (!url || !c.apiKey) throw new Error('未配置云端模型');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey },
        body: JSON.stringify({
          model: c.model || 'gpt-4o-mini',
          messages: messages,
          temperature: temperature == null ? 0.6 : temperature,
          stream: false
        }),
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error('接口返回 ' + res.status);
      const data = await res.json();
      const content = data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content : '';
      if (!content) throw new Error('接口没有返回内容');
      return String(content);
    } finally {
      clearTimeout(timer);
    }
  }

  const SYSTEM =
    '你是一位资深的技术负责人,正在帮一位中国互联网公司的后端工程师处理日常工作。规则：\n' +
    '1. 用简洁、专业的中文回答,可以直接给出结论和可执行步骤；\n' +
    '2. 写周报时,把技术动作翻译成业务价值(排版清晰,分"本周进展/关键产出/风险与阻塞/下周计划"四段)；\n' +
    '3. 不编造没提供的数据,没有指标时用【待补充指标】明确标出；\n' +
    '4. 分析报错时按"判断/常见根因/排查顺序"三段给；\n' +
    '5. 使用纯文本与换行,不要使用 Markdown 语法、不要用代码块包住整段话。';

  const R = {
    configured() {
      const c = cfg();
      return !!(c.remote && c.apiBase && c.apiKey);
    },

    async chat(text, ctx) {
      const s = LSD.store.get();
      const history = (s.chat || []).slice(-12).map((m) => ({
        role: m.role === 'me' ? 'user' : 'assistant',
        content: m.text
      }));
      const ctxLine =
        '当前上下文:未完成需求 ' + (ctx.tasks || []).length + ' 项；本周流水 ' + (ctx.logs || []).length + ' 条；' +
        '台账记录 ' + (ctx.ledger || 0) + ' 条。';
      const messages = [
        { role: 'system', content: SYSTEM + '\n' + ctxLine },
        { role: 'system', content: '待办清单:\n' + (ctx.taskListText || '(无)') }
      ].concat(history, [{ role: 'user', content: text }]);
      const out = await callChat(messages, 0.7);
      return { text: out.trim(), quiz: null };
    },

    async report(logs, tasks) {
      const lines = (logs || []).map((l) => '- ' + l.text).join('\n') || '(无流水)';
      const tlist = (tasks || []).map((t) => '- ' + t.title + '(' + t.status + ')').join('\n') || '(无)';
      const messages = [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: '请把下面这些工作流水整理成一份可以直接发给上级的周报。每条都要体现业务价值,没有数字的地方标注【待补充指标】。\n\n工作流水:\n' + lines + '\n\n相关需求:\n' + tlist }
      ];
      const out = await callChat(messages, 0.5);
      return out.trim();
    },

    async incidentTalk(entry) {
      const e = entry || {};
      const messages = [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: '针对下面这个问题,生成三段话术：内部同步版(团队群)、向上汇报版(周会/主管)、对外沟通版(客户/用户群)。每段都要能直接复制使用。\n\n标题:' + (e.title || '') + '\n影响面:' + (e.impact || '') + '\n根因:' + (e.rootCause || '') + '\n后续动作:' + (e.action || '') }
      ];
      const out = await callChat(messages, 0.5);
      return out.trim();
    },

    async explainError(text) {
      const messages = [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: '分析这段报错,给出判断、常见根因和排查顺序:\n\n' + text }
      ];
      const out = await callChat(messages, 0.3);
      return out.trim();
    }
  };

  LSD.aiRemote = R;
})(window.LSD);
