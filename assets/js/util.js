/* 通用工具：日期 / DOM / 小函数 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';

  const U = {};

  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  U.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.pad = (n) => String(n).padStart(2, '0');
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---- 日期 ---- */
  U.dateKey = function (d) {
    const t = d || new Date();
    return t.getFullYear() + '-' + U.pad(t.getMonth() + 1) + '-' + U.pad(t.getDate());
  };
  U.todayKey = () => U.dateKey(new Date());
  U.parseKey = function (key) {
    const p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  };
  U.addDays = function (key, n) {
    const d = U.parseKey(key);
    d.setDate(d.getDate() + n);
    return U.dateKey(d);
  };
  U.diffDays = function (a, b) {
    return Math.round((U.parseKey(a) - U.parseKey(b)) / 86400000);
  };
  U.weekdayCN = (d) => '日一二三四五六'[(d || new Date()).getDay()];
  U.mdCN = function (key) {
    const d = U.parseKey(key);
    return (d.getMonth() + 1) + '/' + d.getDate();
  };
  U.dueLabel = function (key) {
    if (!key) return '未排期';
    const n = U.diffDays(key, U.todayKey());
    if (n === 0) return '今天';
    if (n === 1) return '明天';
    if (n === 2) return '后天';
    if (n === -1) return '昨天';
    if (n < 0) return '逾期 ' + Math.abs(n) + ' 天';
    if (n <= 7) return '周' + U.weekdayCN(U.parseKey(key));
    return U.mdCN(key);
  };
  U.isOverdue = (key) => !!key && U.diffDays(key, U.todayKey()) < 0;

  U.last7 = function () {
    const out = [];
    const t = U.todayKey();
    for (let i = 6; i >= 0; i--) out.push(U.addDays(t, -i));
    return out;
  };

  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  U.minutesToHM = function (min) {
    const h = Math.floor(min / 60), m = min % 60;
    return (h ? h + '小时' : '') + (m || !h ? m + '分钟' : '');
  };

  U.clock = function (sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return U.pad(m) + ':' + U.pad(s);
  };

  U.greet = function () {
    const h = new Date().getHours();
    if (h < 6) return '凌晨好';
    if (h < 9) return '早上好';
    if (h < 12) return '上午好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    if (h < 22) return '晚上好';
    return '夜深了';
  };

  U.timeAgo = function (ts) {
    const d = Date.now() - ts;
    if (d < 60000) return '刚刚';
    if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
    if (d < 86400000) return Math.floor(d / 3600000) + ' 小时前';
    return U.mdCN(U.dateKey(new Date(ts))) + ' ' + U.pad(new Date(ts).getHours()) + ':' + U.pad(new Date(ts).getMinutes());
  };

  U.copy = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
    return Promise.resolve();
  };

  /* 钉钉机器人加签：HMAC-SHA256(secret, timestamp + '\n' + secret)，结果 base64 */
  U.dingtalkSign = async function (secret, timestamp) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(timestamp + '\n' + secret));
    const bytes = new Uint8Array(sig);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  };
  /* 拼出可直接 POST 的钉钉 webhook 地址（带密钥才加签） */
  U.dingtalkUrl = async function (baseUrl, secret) {
    if (!secret) return baseUrl;
    const ts = String(Date.now());
    const sign = await U.dingtalkSign(secret, ts);
    return baseUrl + (baseUrl.indexOf('?') >= 0 ? '&' : '?') +
      'timestamp=' + ts + '&sign=' + encodeURIComponent(sign);
  };

  LSD.util = U;
})(window.LSD);
