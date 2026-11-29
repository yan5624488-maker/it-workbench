/* AI 路由：优先云端大模型，出问题自动回退离线小牛 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';
  const U = LSD.util;

  function ctx() {
    const s = LSD.store.get();
    const pending = s.tasks.filter((t) => t.status !== 'done');
    const logs = s.logs.filter((l) => l.date >= U.addDays(U.todayKey(), -6));
    return {
      tasks: pending,
      allTasks: s.tasks,
      logs: logs,
      ledger: s.incidents.length,
      questions: LSD.seed.QUESTIONS,
      habits: [],
      stars: 0,
      taskListText: pending.map((t) => '- ' + t.title + '(' + t.status + ')').join('\n') || '(今天没有待办需求)'
    };
  }

  LSD.ai = {
    ctx: ctx,

    /** 生成周报 */
    async report(logs, tasks) {
      const scope = logs.filter((l) => l.date >= U.addDays(U.todayKey(), -6));
      const use = scope.length ? scope : logs;
      if (LSD.aiRemote.configured()) {
        try {
          const text = await LSD.aiRemote.report(use, tasks);
          if (text) return { text: text, engine: '云端模型', remote: true };
        } catch (e) {
          console.warn('云端生成周报失败,回退离线引擎', e);
          if (LSD.app && LSD.app.toast) LSD.app.toast('云端模型暂时用不了,已用离线小牛生成');
        }
      }
      return { text: LSD.aiLocal.genReport(use, { tasks: tasks }), engine: '离线小牛', remote: false };
    },

    /** 事故三档话术 */
    async incidentTalk(entry) {
      if (LSD.aiRemote.configured()) {
        try {
          const text = await LSD.aiRemote.incidentTalk(entry);
          if (text) return { text: text, engine: '云端模型', remote: true };
        } catch (e) {
          console.warn('云端生成话术失败,回退离线引擎', e);
          if (LSD.app && LSD.app.toast) LSD.app.toast('云端模型暂时用不了,已用离线模板生成');
        }
      }
      const text = entry.kind === 'debt' ? LSD.aiLocal.debtPlan(entry) : LSD.aiLocal.incidentTalk(entry);
      return { text: text, engine: '离线模板', remote: false };
    },

    /** 报错诊断 */
    async explainError(text) {
      if (LSD.aiRemote.configured()) {
        try {
          const out = await LSD.aiRemote.explainError(text);
          if (out) return { text: out, engine: '云端模型', remote: true };
        } catch (e) {
          console.warn('云端分析失败,回退离线引擎', e);
          if (LSD.app && LSD.app.toast) LSD.app.toast('云端模型暂时用不了,已用离线知识库分析');
        }
      }
      return { text: LSD.aiLocal.explainError(text), engine: '离线知识库', remote: false };
    },

    /** 闲聊 / 指令 */
    async chat(text) {
      const c = ctx();
      if (LSD.aiRemote.configured()) {
        try {
          const r = await LSD.aiRemote.chat(text, c);
          if (r && r.text) return r;
        } catch (e) {
          console.warn('云端对话失败,回退离线引擎', e);
          if (LSD.app && LSD.app.toast) LSD.app.toast('云端模型暂时用不了,先用离线小牛聊');
        }
      }
      return LSD.aiLocal.chat(text, c);
    }
  };
})(window.LSD);
