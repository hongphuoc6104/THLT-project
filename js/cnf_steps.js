/* =============================================================================
 * cnf_steps.js — Sinh chuỗi "khung hình" trình chiếu cho bài toán CFG → CNF
 *
 * Mỗi giai đoạn (loại ε, loại đơn vị, loại vô ích, thay kết thúc, tách nhị phân)
 * được tách thành nhiều khung nhỏ: mỗi vòng lặp của tập Nullable / V1 / V2,
 * mỗi luật được mở rộng, mỗi biến được chép luật… để người xem theo kịp.
 *
 * Quy ước ký hiệu: chữ HOA (kèm số, dấu ', hoặc _x) là biến; ký tự khác là
 * ký hiệu kết thúc; ε / λ / eps là chuỗi rỗng. Văn phạm: { start, vars, rules }
 * với rule = { lhs, rhs: [ký hiệu…] } và rhs = [] nghĩa là A → ε.
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CNFSteps = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EPS = 'ε';

  const STAGES = [
    {
      key: 'input', short: 'Nhập', name: 'Nhập & kiểm tra',
      theorem: 'Văn phạm phi ngữ cảnh G = (V, T, P, S)',
      rule: 'Biến (V) viết HOA, ký hiệu kết thúc (T) viết thường. Đích: A → BC hoặc A → a.'
    },
    {
      key: 'eps', short: 'Loại ε', name: 'Loại luật sinh ε (A → ε)',
      theorem: 'Loại bỏ chuỗi rỗng ε',
      rule: 'Tìm biến sinh được ε (Nullable), thêm các luật thế ε rồi xóa A → ε.'
    },
    {
      key: 'unit', short: 'Loại đơn vị', name: 'Loại luật đơn vị (A → B)',
      theorem: 'Thay thế dẫn xuất 1 biến',
      rule: 'Δ_A: các biến đi tới được từ A chỉ qua luật đơn vị. Chép luật từ B ∈ Δ_A lên A, rồi xóa A → B.'
    },
    {
      key: 'useless', short: 'Loại vô ích', name: 'Loại ký hiệu vô ích',
      theorem: 'Giữ ký hiệu có ích (Bổ đề 1 → Bổ đề 2)',
      rule: 'Bổ đề 1: giữ biến dẫn ra chuỗi kết thúc (V\'). Bổ đề 2: giữ ký hiệu dẫn ra từ S (V\', T\').'
    },
    {
      key: 'term', short: 'Thay ký hiệu kết thúc', name: 'Thay ký hiệu kết thúc',
      theorem: 'Tách ký hiệu kết thúc khỏi luật dài',
      rule: 'Trong luật có vế phải dài ≥ 2, thay ký hiệu kết thúc a bằng biến mới C_a → a.'
    },
    {
      key: 'bin', short: 'Tách luật dài', name: 'Tách luật dài (≥ 3)',
      theorem: 'Rút gọn vế phải về độ dài 2',
      rule: 'A → B1 B2 … Bk (k ≥ 3) tách thành A → B1 D1, D1 → B2 D2, … cho tới khi dài đúng 2.'
    },
    {
      key: 'done', short: 'Kết quả', name: 'Kết quả',
      theorem: 'Dạng chuẩn Chomsky (CNF)',
      rule: 'Mọi luật có dạng A → BC hoặc A → a (không có ký hiệu vô ích, luật ε hay luật đơn vị).'
    }
  ];

  /* ---------------------------------------------------------------------------
   * 1. Tiện ích văn phạm
   * ------------------------------------------------------------------------- */
  function ruleKey(r) { return r.lhs + ' → ' + (r.rhs.length ? r.rhs.join(' ') : EPS); }

  function clone(g) {
    return {
      start: g.start,
      vars: g.vars.slice(),
      helpers: g.helpers.slice(),
      rules: g.rules.map(r => ({ lhs: r.lhs, rhs: r.rhs.slice() }))
    };
  }

  function isVar(g, s) { return g.vars.indexOf(s) !== -1; }

  function hasRule(g, r) {
    const k = ruleKey(r);
    return g.rules.some(x => ruleKey(x) === k);
  }

  // Thêm luật ngay sau luật cuối cùng cùng vế trái, để các luật luôn đứng theo nhóm.
  function addRule(g, r) {
    if (hasRule(g, r)) return false;
    let at = -1;
    g.rules.forEach((x, i) => { if (x.lhs === r.lhs) at = i; });
    if (at === -1) g.rules.push(r); else g.rules.splice(at + 1, 0, r);
    return true;
  }

  // Chèn luật mới ngay sau một luật neo (giữ đúng thứ tự giải tay sau luật gốc).
  function addRuleAfter(g, anchorR, newR) {
    if (hasRule(g, newR)) return false;
    const ak = ruleKey(anchorR);
    const idx = g.rules.findIndex(x => ruleKey(x) === ak);
    if (idx !== -1) {
      g.rules.splice(idx + 1, 0, newR);
      return true;
    }
    return addRule(g, newR);
  }

  // Thay thế một luật ngay tại vị trí cũ (không đẩy xuống cuối nhóm).
  function replaceRule(g, oldR, newR) {
    const ok = ruleKey(oldR);
    const nk = ruleKey(newR);
    if (ok === nk) return false;
    const idx = g.rules.findIndex(x => ruleKey(x) === ok);
    if (idx === -1) return addRule(g, newR);
    if (hasRule(g, newR)) {
      g.rules.splice(idx, 1);
      return false;
    }
    g.rules[idx] = newR;
    return true;
  }

  function removeRules(g, pred) { g.rules = g.rules.filter(r => !pred(r)); }

  // Các biến / ký hiệu kết thúc thực sự còn xuất hiện trong văn phạm.
  function usedSymbols(g) {
    const vars = [], terms = [];
    const addV = v => { if (vars.indexOf(v) === -1) vars.push(v); };
    if (g.rules.length) addV(g.start);
    g.rules.forEach(r => addV(r.lhs));
    g.rules.forEach(r => r.rhs.forEach(s => {
      if (isVar(g, s)) addV(s);
      else if (terms.indexOf(s) === -1) terms.push(s);
    }));
    return { vars, terms };
  }

  function rulesOf(g, A) { return g.rules.filter(r => r.lhs === A); }

  function isUnit(g, r) { return r.rhs.length === 1 && isVar(g, r.rhs[0]); }

  // Phân loại một luật theo chuẩn CNF (Định lý 5.5: A → BC hoặc A → a).
  function classify(g, r) {
    if (r.rhs.length === 0) return 'eps';
    if (r.rhs.length === 1) return isVar(g, r.rhs[0]) ? 'unit' : 'ok';
    const hasTerm = r.rhs.some(s => !isVar(g, s));
    if (r.rhs.length === 2 && !hasTerm) return 'ok';
    if (hasTerm && r.rhs.length >= 3) return 'termlong';
    return hasTerm ? 'term' : 'long';
  }

  function isCNF(g) {
    return g.rules.every(r => classify(g, r) === 'ok');
  }

  /* ---------------------------------------------------------------------------
   * 2. Đọc văn phạm
   * ------------------------------------------------------------------------- */
  function tokenize(str, known) {
    const out = [];
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === 'ε' || ch === 'λ') { out.push({ k: 'e' }); i++; continue; }
      if (ch === '"' || ch === "'") {
        const j = str.indexOf(ch, i + 1);
        if (j > i + 1) { out.push({ k: 't', s: str.slice(i + 1, j) }); i = j + 1; continue; }
      }
      if (/[A-Z]/.test(ch)) {
        // Tên biến dài nhất có thể: chữ HOA + số/dấu ' + (_x). Chữ số chỉ thuộc
        // tên biến khi tên đó có luật sinh riêng (để S -> 0S1 vẫn đọc đúng).
        let j = i + 1;
        while (j < str.length && /[0-9']/.test(str[j])) j++;
        if (str[j] === '_' && j + 1 < str.length && /[A-Za-z0-9]/.test(str[j + 1])) j += 2;
        let name = str.slice(i, j);
        if (known && !known.has(name)) {
          let k = name.length - 1;
          while (k > 1 && !known.has(name.slice(0, k))) k--;
          name = k > 1 ? name.slice(0, k) : ch + (str.slice(i + 1).match(/^'*/)[0]);
        }
        out.push({ k: 'v', s: name });
        i += name.length;
        continue;
      }
      out.push({ k: 't', s: ch });
      i++;
    }
    return out;
  }

  function parse(text) {
    const errors = [];
    const rules = [];
    const lhsOrder = [];
    const rhsVars = [];
    let start = null;

    const lines = String(text || '').split(/\r?\n/);
    const known = new Set();
    lines.forEach(raw => {
      const m = raw.replace(/\/\/.*$/, '').trim().match(/^([A-Z][0-9']*(?:_[A-Za-z0-9])?)\s*(->|→|::=|=>)/);
      if (m) known.add(m[1]);
    });

    lines.forEach((raw, idx) => {
      const line = raw.replace(/\/\/.*$/, '').trim();
      if (!line || line[0] === '#') return;
      const sm = line.match(/^start\s*[:=]\s*(\S+)\s*$/i);
      if (sm) { start = sm[1]; return; }
      if (/^mode\s*:/i.test(line)) return;

      const am = line.match(/->|→|::=|=>/);
      if (!am) { errors.push(`Dòng ${idx + 1}: thiếu mũi tên "->" (ví dụ: S -> aSb | ε).`); return; }
      const lhsStr = line.slice(0, am.index).trim();
      const lt = tokenize(lhsStr);
      if (lt.length !== 1 || lt[0].k !== 'v') {
        errors.push(lt.length > 1
          ? `Dòng ${idx + 1}: vế trái "${lhsStr}" có ${lt.length} ký hiệu — văn phạm phi ngữ cảnh chỉ cho phép đúng 1 biến.`
          : `Dòng ${idx + 1}: vế trái "${lhsStr}" phải là một biến (chữ HOA).`);
        return;
      }
      const lhs = lt[0].s;
      if (lhsOrder.indexOf(lhs) === -1) lhsOrder.push(lhs);

      line.slice(am.index + am[0].length).split('|').forEach(alt => {
        const a = alt.trim();
        if (a === 'eps' || a === 'epsilon') { rules.push({ lhs, rhs: [] }); return; }
        const rhs = [];
        tokenize(a, known).forEach(t => {
          if (t.k === 'e') return;
          rhs.push(t.s);
          if (t.k === 'v' && rhsVars.indexOf(t.s) === -1) rhsVars.push(t.s);
        });
        rules.push({ lhs, rhs });
      });
    });

    if (!errors.length && !rules.length) errors.push('Chưa có luật sinh nào. Ví dụ: S -> aSb | ε');
    if (start === null) start = lhsOrder[0];
    if (!errors.length && lhsOrder.indexOf(start) === -1) {
      errors.push(`Ký hiệu bắt đầu "${start}" không có luật sinh nào.`);
    }
    if (errors.length) return { ok: false, errors };

    const vars = lhsOrder.slice();
    rhsVars.forEach(v => { if (vars.indexOf(v) === -1) vars.push(v); });
    vars.splice(vars.indexOf(start), 1);
    vars.unshift(start);
    const g = { start, vars, helpers: [], rules: [] };
    rules.forEach(r => addRule(g, r));
    return { ok: true, grammar: g };
  }

  /* ---------------------------------------------------------------------------
   * 3. Khung hình
   * ------------------------------------------------------------------------- */
  // Ghép văn phạm trước/sau theo thứ tự tự nhiên của next.rules, giữ luật bị xóa đúng vị trí cũ.
  function diffView(prev, next, opts) {
    const focus = new Set(opts.focus || []);
    const tags = opts.tags || {};
    const prevKeys = new Set(prev.rules.map(ruleKey));
    const nextKeys = new Set(next.rules.map(ruleKey));
    const order = [];
    const groups = new Map();
    const ensure = lhs => {
      if (!groups.has(lhs)) { groups.set(lhs, []); order.push(lhs); }
      return groups.get(lhs);
    };
    if (next.rules.some(r => r.lhs === next.start)) ensure(next.start);
    prev.rules.forEach(r => ensure(r.lhs));
    next.rules.forEach(r => ensure(r.lhs));

    order.forEach(lhs => {
      const list = groups.get(lhs);
      next.rules.filter(r => r.lhs === lhs).forEach(r => {
        const key = ruleKey(r);
        list.push({
          rhs: r.rhs,
          key,
          mark: !prevKeys.has(key) ? 'new' : (focus.has(key) ? 'focus' : null)
        });
      });
      const prevLhs = prev.rules.filter(r => r.lhs === lhs);
      prevLhs.forEach((r, i) => {
        const key = ruleKey(r);
        if (nextKeys.has(key)) return;
        const delItem = { rhs: r.rhs, key, mark: 'del' };
        if (i === 0) {
          list.unshift(delItem);
        } else {
          const anchorKey = ruleKey(prevLhs[i - 1]);
          const anchorIdx = list.findIndex(x => x.key === anchorKey);
          if (anchorIdx !== -1) list.splice(anchorIdx + 1, 0, delItem);
          else list.push(delItem);
        }
      });
    });

    return order.filter(l => groups.get(l).length).map(lhs => {
      const alts = groups.get(lhs);
      alts.forEach(a => { if (tags[a.key]) a.tag = tags[a.key]; });
      let mark = null;
      if (alts.every(a => a.mark === 'del')) mark = 'del';
      else if (alts.every(a => a.mark === 'new')) mark = 'new';
      return { lhs, mark, alts };
    });
  }

  // Định dạng đoạn ký hiệu trong lời thuyết minh: «…» được giao diện tô màu.
  const R = (lhs, rhs) => `«${lhs} → ${rhs.length ? rhs.join(' ') : EPS}»`;
  const RR = r => R(r.lhs, r.rhs);
  const SET = arr => arr.length ? `«{ ${arr.join(' , ')} }»` : '«∅»';
  const SYM = s => `«${s}»`;
  const LIST = arr => arr.map(SYM).join(', ');

  function Recorder() {
    this.frames = [];
  }
  Recorder.prototype.push = function (stage, prev, next, o) {
    this.frames.push({
      stage,
      title: o.title,
      caption: o.caption,
      panel: o.panel || { type: 'none' },
      varTags: o.varTags || {},
      view: diffView(prev, next, o),
      grammar: clone(next)
    });
  };

  /* ---------------------------------------------------------------------------
   * 4. Các giai đoạn
   * ------------------------------------------------------------------------- */
  function stageInput(rec, g) {
    rec.push(0, g, g, {
      title: 'Nhập văn phạm cần chuẩn hóa',
      caption: 'Chữ HOA là biến (V), chữ thường là ký hiệu kết thúc (T), ε là chuỗi rỗng.',
      panel: { type: 'input' }
    });

    const tags = {};
    const counts = { eps: 0, unit: 0, term: 0, long: 0, ok: 0 };
    g.rules.forEach(r => {
      const c = classify(g, r);
      const k = ruleKey(r);
      if (c === 'eps') { tags[k] = 'eps'; counts.eps++; }
      else if (c === 'unit') { tags[k] = 'unit'; counts.unit++; }
      else if (c === 'term') { tags[k] = 'term'; counts.term++; }
      else if (c === 'long') { tags[k] = 'long'; counts.long++; }
      else if (c === 'termlong') { tags[k] = 'termlong'; counts.term++; counts.long++; }
      else { tags[k] = 'ok'; counts.ok++; }
    });
    const bad = g.rules.length - counts.ok;
    const sym = usedSymbols(g);
    rec.push(0, g, g, {
      title: 'Văn phạm này còn sai chuẩn ở đâu?',
      caption: bad
        ? `${bad}/${g.rules.length} luật chưa đạt CNF — sẽ sửa qua từng bước.`
        : 'Mọi luật đã đạt dạng CNF — chỉ cần kiểm tra biến vô ích.',
      tags,
      panel: { type: 'diagnose', counts, vars: sym.vars, terms: sym.terms, start: g.start, total: g.rules.length }
    });
  }

  function stageEps(rec, g0) {
    let g = clone(g0);
    const epsRules = g.rules.filter(r => r.rhs.length === 0);
    if (!epsRules.length) {
      rec.push(1, g, g, {
        title: 'Không có luật sinh ε (A → ε)',
        caption: '',
        panel: { type: 'skip', text: 'Không có luật sinh ε (A → ε) — bỏ qua bước này.' }
      });
      return { g, nullable: [] };
    }

    // 4.1 Xác định tập biến rỗng Nullable theo từng vòng, từng biến
    const nullable = [];
    const completedRounds = [];
    let round = 1;
    for (;;) {
      const found = [];
      g.rules.forEach(r => {
        if (nullable.indexOf(r.lhs) !== -1 || found.some(x => x.v === r.lhs)) return;
        if (r.rhs.every(s => nullable.indexOf(s) !== -1)) found.push({ v: r.lhs, via: r });
      });

      if (!found.length) {
        const roundsSnap = completedRounds.concat([{ round, added: [], via: [], set: nullable.slice() }]);
        const tagsN = {};
        nullable.forEach(v => { tagsN[v] = 'nullable'; });
        rec.push(1, g, g, {
          title: `Tìm tập biến rỗng Nullable · Vòng ${round}: không thêm được → dừng`,
          caption: '',
          varTags: tagsN,
          panel: { type: 'rounds', setName: 'Nullable', rounds: roundsSnap, done: true, activeVar: null }
        });
        break;
      }

      const curAdded = [];
      const curVia = [];
      found.forEach((item, idx) => {
        nullable.push(item.v);
        curAdded.push(item.v);
        curVia.push({ lhs: item.via.lhs, rhs: item.via.rhs });
        const tagsN = {};
        nullable.forEach(v => { tagsN[v] = 'nullable'; });
        const roundsSnap = completedRounds.concat([{
          round,
          added: curAdded.slice(),
          via: curVia.slice(),
          set: nullable.slice()
        }]);
        const sub = found.length > 1 ? ` (${idx + 1}/${found.length})` : '';
        rec.push(1, g, g, {
          title: `Tìm tập biến rỗng Nullable · Vòng ${round}${sub}: thêm ${SYM(item.v)}`,
          caption: '',
          focus: [ruleKey(item.via)],
          varTags: tagsN,
          panel: { type: 'rounds', setName: 'Nullable', rounds: roundsSnap, done: false, activeVar: item.v, activeVia: item.via }
        });
      });
      completedRounds.push({ round, added: curAdded.slice(), via: curVia.slice(), set: nullable.slice() });
      round++;
    }

    const tagsN = {};
    nullable.forEach(v => { tagsN[v] = 'nullable'; });

    // 4.2 Xây dựng tập luật sinh P': thử từng tổ hợp giữ / bỏ, chèn ngay sau luật gốc
    const base = clone(g);
    base.rules.forEach(r => {
      const pos = [];
      r.rhs.forEach((s, i) => { if (nullable.indexOf(s) !== -1) pos.push(i); });
      if (!pos.length) return;
      const total = 1 << pos.length;
      let anchor = r;

      if (total <= 8) {
        const shownRows = [{ keep: pos.map(() => true), rhs: r.rhs.slice(), status: 'orig' }];
        rec.push(1, g, g, {
          title: `Xét luật có biến rỗng: ${RR(r)}`,
          caption: '',
          focus: [ruleKey(r)],
          varTags: tagsN,
          panel: { type: 'combos', ruleId: ruleKey(r), lhs: r.lhs, rhs: r.rhs, positions: pos, rows: shownRows.slice(), totalRows: total, activeRow: 0 }
        });

        for (let mask = 1; mask < total; mask++) {
          const next = clone(g);
          const dropIdx = pos.filter((_, j) => mask & (1 << j));
          const dropSet = new Set(dropIdx);
          const rhs = r.rhs.filter((_, i) => !dropSet.has(i));
          const newRule = { lhs: r.lhs, rhs };
          let status;
          if (!rhs.length) status = 'empty';
          else if (hasRule(next, newRule)) status = 'exists';
          else { status = 'new'; if (addRuleAfter(next, anchor, newRule)) anchor = newRule; }
          shownRows.push({ keep: pos.map((_, j) => !(mask & (1 << j))), rhs, status });
          const droppedNames = dropIdx.map(i => SYM(r.rhs[i])).join(', ');
          const caseTag = total - 1 > 1 ? ` (tổ hợp ${mask}/${total - 1})` : '';
          rec.push(1, g, next, {
            title: `Luật ${RR(r)}: thế ${droppedNames} = ε${caseTag}`,
            caption: '',
            focus: [ruleKey(r)],
            varTags: tagsN,
            panel: { type: 'combos', ruleId: ruleKey(r), lhs: r.lhs, rhs: r.rhs, positions: pos, rows: shownRows.slice(), totalRows: total, activeRow: mask }
          });
          g = next;
        }
      } else {
        const next = clone(g);
        const rows = [];
        for (let mask = 0; mask < total; mask++) {
          const drop = new Set(pos.filter((_, j) => mask & (1 << j)));
          const rhs = r.rhs.filter((_, i) => !drop.has(i));
          const newRule = { lhs: r.lhs, rhs };
          let status;
          if (mask === 0) status = 'orig';
          else if (!rhs.length) status = 'empty';
          else if (hasRule(next, newRule)) status = 'exists';
          else { status = 'new'; if (addRuleAfter(next, anchor, newRule)) anchor = newRule; }
          rows.push({ keep: pos.map((_, j) => !(mask & (1 << j))), rhs, status });
        }
        rec.push(1, g, next, {
          title: `Luật ${RR(r)}: sinh các trường hợp thế biến rỗng`,
          caption: '',
          focus: [ruleKey(r)],
          varTags: tagsN,
          panel: { type: 'combos', ruleId: ruleKey(r), lhs: r.lhs, rhs: r.rhs, positions: pos, rows, totalRows: total, activeRow: -1 }
        });
        g = next;
      }
    });

    // 4.3 Xóa từng luật sinh A → ε (Slide 16: Định lý 5.3 sinh L - {ε}, không giữ S → ε)
    const toRemove = g.rules.filter(x => x.rhs.length === 0);
    toRemove.forEach((er, idx) => {
      const next = clone(g);
      removeRules(next, x => ruleKey(x) === ruleKey(er));
      const sub = toRemove.length > 1 ? ` (${idx + 1}/${toRemove.length})` : '';
      rec.push(1, g, next, {
        title: `Xóa luật sinh ε${sub}: ${RR(er)}`,
        caption: '',
        panel: { type: 'ruleAction', action: 'del', rule: er, progress: [idx + 1, toRemove.length] }
      });
      g = next;
    });
    return { g, nullable };
  }

  function stageUnit(rec, g0) {
    const g = clone(g0);
    const units = g.rules.filter(r => isUnit(g, r));
    if (!units.length) {
      rec.push(2, g, g, {
        title: 'Không có luật đơn vị (A → B)',
        caption: '',
        panel: { type: 'skip', text: 'Không có luật đơn vị (A → B) — bỏ qua bước này.' }
      });
      return g;
    }

    const unitTags = {};
    units.forEach(r => { unitTags[ruleKey(r)] = 'unit'; });
    const allEdges = units.map(r => [r.lhs, r.rhs[0]]);
    rec.push(2, g, g, {
      title: 'Nhận diện các luật đơn vị (A → B)',
      caption: '',
      focus: units.map(ruleKey),
      tags: unitTags,
      panel: { type: 'unitGraph', edges: allEdges, rows: null, activeVar: null }
    });

    // Bao đóng Δ_A bằng BFS trên đồ thị luật đơn vị, ghi lại đường đi.
    const lhsVars = [];
    g.rules.forEach(r => { if (lhsVars.indexOf(r.lhs) === -1) lhsVars.push(r.lhs); });
    const delta = {};
    const paths = {};
    lhsVars.forEach(A => {
      const seen = [A];
      const parent = {};
      const queue = [A];
      while (queue.length) {
        const X = queue.shift();
        units.filter(r => r.lhs === X).forEach(r => {
          const Y = r.rhs[0];
          if (seen.indexOf(Y) === -1) { seen.push(Y); parent[Y] = X; queue.push(Y); }
        });
      }
      delta[A] = seen;
      paths[A] = {};
      seen.forEach(B => {
        const p = [B];
        let cur = B;
        while (cur !== A) { cur = parent[cur]; p.unshift(cur); }
        paths[A][B] = p;
      });
    });

    const rows = lhsVars.filter(A => delta[A].length > 1).map(A => ({
      A,
      set: delta[A],
      paths: delta[A].slice(1).map(B => paths[A][B])
    }));
    const trivialVars = lhsVars.filter(A => delta[A].length === 1);

    // Tách nhỏ: tính Δ_A cho từng biến A
    rows.forEach((row, idx) => {
      const sub = rows.length > 1 ? ` (${idx + 1}/${rows.length})` : '';
      const activeNodes = row.set;
      const focusRules = units.filter(r => activeNodes.indexOf(r.lhs) !== -1 && activeNodes.indexOf(r.rhs[0]) !== -1).map(ruleKey);
      rec.push(2, g, g, {
        title: `Tìm Δ_${row.A} (biến đi tới được từ ${SYM(row.A)} qua luật đơn vị)${sub}`,
        caption: '',
        focus: focusRules,
        tags: unitTags,
        panel: { type: 'unitGraph', edges: allEdges, rows: rows.slice(0, idx + 1), trivialVars, activeVar: row.A, activeSet: row.set }
      });
    });

    // Chép từng luật không đơn vị của B ∈ Δ_A lên A
    let cur = g;
    rows.forEach(({ A, set }) => {
      const copyTasks = [];
      set.slice(1).forEach(B => {
        rulesOf(g0, B).filter(r => !isUnit(g0, r)).forEach(r => {
          copyTasks.push({ B, path: paths[A][B], srcRule: r });
        });
      });
      if (!copyTasks.length) return;

      const shownItems = [];
      copyTasks.forEach((task, idx) => {
        const next = clone(cur);
        const added = addRule(next, { lhs: A, rhs: task.srcRule.rhs.slice() });
        shownItems.push({ B: task.B, path: task.path, rhs: task.srcRule.rhs, added });
        const sub = copyTasks.length > 1 ? ` (${idx + 1}/${copyTasks.length})` : '';
        rec.push(2, cur, next, {
          title: `Chép luật của ${SYM(task.B)} ∈ Δ_${A} lên ${SYM(A)}${sub}: ${RR(task.srcRule)}`,
          caption: '',
          focus: [ruleKey(task.srcRule)],
          tags: unitTags,
          panel: { type: 'copy', A, items: shownItems.slice(), activeIdx: idx }
        });
        cur = next;
      });
    });

    // Xóa từng luật đơn vị một
    units.forEach((ur, idx) => {
      const next = clone(cur);
      removeRules(next, r => ruleKey(r) === ruleKey(ur));
      const remUnitTags = {};
      next.rules.filter(r => isUnit(next, r)).forEach(r => { remUnitTags[ruleKey(r)] = 'unit'; });
      remUnitTags[ruleKey(ur)] = 'unit';
      const sub = units.length > 1 ? ` (${idx + 1}/${units.length})` : '';
      rec.push(2, cur, next, {
        title: `Xóa luật đơn vị${sub}: ${RR(ur)}`,
        caption: '',
        tags: remUnitTags,
        panel: { type: 'ruleAction', action: 'del', rule: ur, progress: [idx + 1, units.length] }
      });
      cur = next;
    });
    return cur;
  }

  function uselessSets(g) {
    const sym = usedSymbols(g);
    const gen = [];
    let changed = true;
    while (changed) {
      changed = false;
      g.rules.forEach(r => {
        if (gen.indexOf(r.lhs) === -1 && r.rhs.every(s => !isVar(g, s) || gen.indexOf(s) !== -1)) { gen.push(r.lhs); changed = true; }
      });
    }
    const reach = [g.start];
    for (let i = 0; i < reach.length; i++) {
      rulesOf(g, reach[i]).forEach(r => {
        if (r.rhs.every(s => !isVar(g, s) || gen.indexOf(s) !== -1)) {
          r.rhs.forEach(s => { if (isVar(g, s) && reach.indexOf(s) === -1) reach.push(s); });
        }
      });
    }
    return sym.vars.filter(v => gen.indexOf(v) === -1 || reach.indexOf(v) === -1);
  }

  function stageUseless(rec, g0) {
    let g = clone(g0);
    rec.push(3, g, g, {
      title: 'Loại bỏ ký hiệu vô ích (Bổ đề 1 → Bổ đề 2)',
      caption: '',
      panel: { type: 'uselessIntro' }
    });

    // Bổ đề 1 — tìm tập V' gồm các biến dẫn ra chuỗi ký hiệu kết thúc
    const V1 = [];
    const completed1 = [];
    let round = 1;
    for (;;) {
      const found = [];
      g.rules.forEach(r => {
        if (V1.indexOf(r.lhs) !== -1 || found.some(x => x.v === r.lhs)) return;
        if (r.rhs.every(s => !isVar(g, s) || V1.indexOf(s) !== -1)) found.push({ v: r.lhs, via: r });
      });

      if (!found.length) {
        const vt = {};
        V1.forEach(v => { vt[v] = 'gen'; });
        const dead = usedSymbols(g).vars.filter(v => V1.indexOf(v) === -1);
        dead.forEach(v => { vt[v] = 'dead'; });
        const snap = completed1.concat([{ round, added: [], via: [], set: V1.slice() }]);
        rec.push(3, g, g, {
          title: `Bổ đề 1 (dẫn ra chuỗi kết thúc) · Vòng ${round}: không thêm được → dừng`,
          caption: '',
          varTags: vt,
          panel: { type: 'rounds', setName: 'lemma1', rounds: snap, done: true, activeVar: null }
        });
        break;
      }

      const curAdded = [];
      const curVia = [];
      found.forEach((item, idx) => {
        V1.push(item.v);
        curAdded.push(item.v);
        curVia.push({ lhs: item.via.lhs, rhs: item.via.rhs });
        const vt = {};
        V1.forEach(v => { vt[v] = 'gen'; });
        const snap = completed1.concat([{ round, added: curAdded.slice(), via: curVia.slice(), set: V1.slice() }]);
        const sub = found.length > 1 ? ` (${idx + 1}/${found.length})` : '';
        rec.push(3, g, g, {
          title: `Bổ đề 1 (dẫn ra chuỗi kết thúc) · Vòng ${round}${sub}: thêm ${SYM(item.v)}`,
          caption: '',
          focus: [ruleKey(item.via)],
          varTags: vt,
          panel: { type: 'rounds', setName: 'lemma1', rounds: snap, done: false, activeVar: item.v }
        });
      });
      completed1.push({ round, added: curAdded.slice(), via: curVia.slice(), set: V1.slice() });
      round++;
    }

    const dead = usedSymbols(g).vars.filter(v => V1.indexOf(v) === -1);
    if (V1.indexOf(g.start) === -1) {
      const next = clone(g);
      next.rules = [];
      rec.push(3, g, next, {
        title: `${SYM(g.start)} không dẫn ra chuỗi ký hiệu kết thúc nào`,
        caption: '',
        panel: { type: 'note', tone: 'warn', heading: 'L(G) \\ {ε} = ∅', lines: ['Không còn luật sinh nào.'] }
      });
      return { g: next, empty: true };
    }
    if (dead.length) {
      dead.forEach((dVar, idx) => {
        const next = clone(g);
        const removed = g.rules.filter(r => r.lhs === dVar || r.rhs.indexOf(dVar) !== -1);
        removeRules(next, r => r.lhs === dVar || r.rhs.indexOf(dVar) !== -1);
        const vt = {};
        V1.forEach(v => { vt[v] = 'gen'; });
        dead.slice(idx).forEach(v => { vt[v] = 'dead'; });
        const sub = dead.length > 1 ? ` (${idx + 1}/${dead.length})` : '';
        rec.push(3, g, next, {
          title: `Bổ đề 1 · Loại biến ${SYM(dVar)} (∉ V')${sub}`,
          caption: '',
          varTags: vt,
          panel: { type: 'varDelete', kind: 'dead', v: dVar, removed, progress: [idx + 1, dead.length] }
        });
        g = next;
      });
    }

    // Bổ đề 2 — tìm tập (V', T') gồm các ký hiệu dẫn ra từ S
    const V2 = [g.start];
    const T2 = [];
    const completed2 = [{ round: 1, added: [g.start], via: [], set: [g.start] }];
    let frontier = [g.start];
    round = 1;
    const vt0 = {};
    vt0[g.start] = 'reach';
    rec.push(3, g, g, {
      title: `Bổ đề 2 (dẫn ra từ ${SYM(g.start)}) · Vòng 1: đặt V' = { ${g.start} }`,
      caption: '',
      varTags: vt0,
      panel: { type: 'rounds', setName: 'lemma2', rounds: completed2.slice(), termsSet: T2.slice(), done: false, activeVar: g.start }
    });

    for (;;) {
      round++;
      const found = [];
      frontier.forEach(X => rulesOf(g, X).forEach(r => {
        r.rhs.forEach(s => {
          if (isVar(g, s)) {
            if (V2.indexOf(s) === -1 && !found.some(x => x.v === s)) found.push({ v: s, via: r });
          } else if (T2.indexOf(s) === -1) {
            T2.push(s);
          }
        });
      }));

      if (!found.length) {
        const vt = {};
        V2.forEach(v => { vt[v] = 'reach'; });
        const unreach = usedSymbols(g).vars.filter(v => V2.indexOf(v) === -1);
        unreach.forEach(v => { vt[v] = 'unreach'; });
        const snap = completed2.concat([{ round, added: [], via: [], set: V2.slice() }]);
        rec.push(3, g, g, {
          title: `Bổ đề 2 (dẫn ra từ ${SYM(g.start)}) · Vòng ${round}: không thêm được → dừng`,
          caption: '',
          varTags: vt,
          panel: { type: 'rounds', setName: 'lemma2', rounds: snap, termsSet: T2.slice(), done: true, activeVar: null }
        });
        break;
      }

      const curAdded = [];
      const curVia = [];
      found.forEach((item, idx) => {
        V2.push(item.v);
        curAdded.push(item.v);
        if (!curVia.some(v => ruleKey(v) === ruleKey(item.via))) {
          curVia.push({ lhs: item.via.lhs, rhs: item.via.rhs });
        }
        const vt = {};
        V2.forEach(v => { vt[v] = 'reach'; });
        const snap = completed2.concat([{ round, added: curAdded.slice(), via: curVia.slice(), set: V2.slice() }]);
        const sub = found.length > 1 ? ` (${idx + 1}/${found.length})` : '';
        rec.push(3, g, g, {
          title: `Bổ đề 2 (dẫn ra từ ${SYM(g.start)}) · Vòng ${round}${sub}: thêm ${SYM(item.v)}`,
          caption: '',
          focus: [ruleKey(item.via)],
          varTags: vt,
          panel: { type: 'rounds', setName: 'lemma2', rounds: snap, termsSet: T2.slice(), done: false, activeVar: item.v }
        });
      });
      completed2.push({ round, added: curAdded.slice(), via: curVia.slice(), set: V2.slice() });
      frontier = curAdded.slice();
    }

    const unreach = usedSymbols(g).vars.filter(v => V2.indexOf(v) === -1);
    if (unreach.length) {
      unreach.forEach((uVar, idx) => {
        const next = clone(g);
        const removed = g.rules.filter(r => r.lhs === uVar || r.rhs.indexOf(uVar) !== -1);
        removeRules(next, r => r.lhs === uVar || r.rhs.indexOf(uVar) !== -1);
        const vt = {};
        V2.forEach(v => { vt[v] = 'reach'; });
        unreach.slice(idx).forEach(v => { vt[v] = 'unreach'; });
        const sub = unreach.length > 1 ? ` (${idx + 1}/${unreach.length})` : '';
        rec.push(3, g, next, {
          title: `Bổ đề 2 · Loại biến ${SYM(uVar)} (∉ V')${sub}`,
          caption: '',
          varTags: vt,
          panel: { type: 'varDelete', kind: 'unreach', v: uVar, removed, progress: [idx + 1, unreach.length] }
        });
        g = next;
      });
    }
    return { g, empty: false };
  }

  function stageTerm(rec, g0, used) {
    let g = clone(g0);
    const targets = g.rules.filter(r => r.rhs.length >= 2 && r.rhs.some(s => !isVar(g, s)));
    if (!targets.length) {
      rec.push(4, g, g, {
        title: 'Không có ký hiệu kết thúc trong luật dài (≥ 2)',
        caption: '',
        panel: { type: 'skip', text: 'Không cần tạo biến phụ C_a — bỏ qua bước này.' }
      });
      return g;
    }
    const tags = {};
    targets.forEach(r => { tags[ruleKey(r)] = 'term'; });
    const terms = [];
    targets.forEach(r => r.rhs.forEach(s => { if (!isVar(g, s) && terms.indexOf(s) === -1) terms.push(s); }));
    terms.sort();
    rec.push(4, g, g, {
      title: 'Nhận diện ký hiệu kết thúc trong luật dài (≥ 2)',
      caption: '',
      focus: targets.map(ruleKey),
      tags,
      panel: { type: 'termIntro', terms, count: targets.length }
    });

    terms.forEach(a => {
      const Ca = uniqueName('C_' + a, used);
      // Bước nhỏ 1: Tạo biến phụ C_a → a
      const withHelper = clone(g);
      withHelper.vars.push(Ca);
      withHelper.helpers.push(Ca);
      addRule(withHelper, { lhs: Ca, rhs: [a] });
      rec.push(4, g, withHelper, {
        title: `Tạo biến phụ mới ${R(Ca, [a])}`,
        caption: '',
        panel: { type: 'term', a, Ca, rows: [], activeIdx: -1 }
      });
      g = withHelper;

      // Bước nhỏ 2: Thay thế trong từng luật dài một
      const matching = g.rules.filter(r => r.lhs !== Ca && r.rhs.length >= 2 && r.rhs.indexOf(a) !== -1);
      const doneRows = [];
      matching.forEach((r, idx) => {
        const next = clone(g);
        const afterRhs = r.rhs.map(s => (s === a ? Ca : s));
        next.rules = next.rules.map(x => (ruleKey(x) === ruleKey(r) ? { lhs: r.lhs, rhs: afterRhs } : x));
        // Khử trùng nếu có
        const dedup = [];
        next.rules.forEach(x => { if (!dedup.some(y => ruleKey(y) === ruleKey(x))) dedup.push(x); });
        next.rules = dedup;
        doneRows.push({ lhs: r.lhs, before: r.rhs, after: afterRhs });
        const sub = matching.length > 1 ? ` (${idx + 1}/${matching.length})` : '';
        rec.push(4, g, next, {
          title: `Thay ${SYM(a)} → ${SYM(Ca)}${sub} trong ${RR(r)}`,
          caption: '',
          focus: [ruleKey({ lhs: Ca, rhs: [a] })],
          panel: { type: 'term', a, Ca, rows: doneRows.slice(), activeIdx: idx }
        });
        g = next;
      });
    });
    return g;
  }

  function stageBin(rec, g0, used) {
    let g = clone(g0);
    const longRules = g.rules.filter(r => r.rhs.length >= 3);
    if (!longRules.length) {
      rec.push(5, g, g, {
        title: 'Không có luật dài (vế phải ≥ 3 ký hiệu)',
        caption: '',
        panel: { type: 'skip', text: 'Mọi vế phải đã dài tối đa 2 — bỏ qua bước này.' }
      });
      return g;
    }
    const tags = {};
    longRules.forEach(r => { tags[ruleKey(r)] = 'long'; });
    rec.push(5, g, g, {
      title: 'Nhận diện các luật dài (vế phải ≥ 3 ký hiệu)',
      caption: '',
      focus: longRules.map(ruleKey),
      tags,
      panel: { type: 'binIntro', count: longRules.length }
    });

    const suffixHelper = {};
    let counter = 1;
    const nextD = () => {
      let n;
      do { n = 'D' + counter++; } while (used.has(n));
      used.add(n);
      return n;
    };

    longRules.forEach(r => {
      // Khung xem trước luật chuẩn bị tách
      rec.push(5, g, g, {
        title: `Xét luật dài ${RR(r)}`,
        caption: '',
        focus: [ruleKey(r)],
        panel: { type: 'bin', origLhs: r.lhs, origRhs: r.rhs, chain: [], pending: { lhs: r.lhs, rhs: r.rhs }, activeD: null }
      });

      const chain = [];
      let curLhs = r.lhs;
      let curRhs = r.rhs.slice();
      let stepNum = 1;
      const totalSplits = r.rhs.length - 2;

      while (curRhs.length > 2) {
        const head = curRhs[0];
        const tail = curRhs.slice(1);
        const key = tail.join(' ');
        const next = clone(g);
        let D = suffixHelper[key];
        const sub = totalSplits > 1 ? ` · Bước ${stepNum}/${totalSplits}` : '';
        if (D) {
          replaceRule(next, { lhs: curLhs, rhs: curRhs }, { lhs: curLhs, rhs: [head, D] });
          chain.push({ lhs: curLhs, rhs: [head, D] });
          rec.push(5, g, next, {
            title: `Tách ${RR(r)}${sub}: dùng lại ${SYM(D)}`,
            caption: '',
            panel: { type: 'bin', origLhs: r.lhs, origRhs: r.rhs, chain: chain.slice(), pending: null, activeD: D }
          });
          g = next;
          curLhs = null;
          break;
        }

        D = nextD();
        suffixHelper[key] = D;
        next.vars.push(D);
        next.helpers.push(D);
        replaceRule(next, { lhs: curLhs, rhs: curRhs }, { lhs: curLhs, rhs: [head, D] });
        addRule(next, { lhs: D, rhs: tail });
        chain.push({ lhs: curLhs, rhs: [head, D] });

        const isLast = tail.length === 2;
        const shownChain = isLast ? chain.concat([{ lhs: D, rhs: tail }]) : chain.slice();
        const pending = isLast ? null : { lhs: D, rhs: tail };

        rec.push(5, g, next, {
          title: `Tách ${RR(r)}${sub}: đặt ${R(D, tail)}`,
          caption: '',
          panel: { type: 'bin', origLhs: r.lhs, origRhs: r.rhs, chain: shownChain, pending, activeD: D }
        });
        g = next;
        curLhs = D;
        curRhs = tail;
        stepNum++;
      }
    });
    return g;
  }

  function stageDone(rec, g, snapshots) {
    rec.push(6, g, g, {
      title: g.rules.length ? 'Hoàn thành: văn phạm đã đạt chuẩn CNF' : 'Văn phạm rỗng (L(G) \\ {ε} = ∅)',
      caption: g.rules.length
        ? `${g.rules.length} luật đạt dạng A → BC hoặc A → a.`
        : 'Không còn luật sinh nào.',
      panel: { type: 'summary', snapshots }
    });
  }

  function uniqueName(base, used) {
    let n = base;
    while (used.has(n)) n += "'";
    used.add(n);
    return n;
  }

  /* ---------------------------------------------------------------------------
   * 5. Toàn bộ quy trình
   * ------------------------------------------------------------------------- */
  function build(text) {
    const p = parse(text);
    if (!p.ok) return p;
    const g0 = p.grammar;
    const used = new Set(g0.vars);
    g0.rules.forEach(r => r.rhs.forEach(s => used.add(s)));

    const rec = new Recorder();
    const snapshots = [{ stage: 0, label: 'Văn phạm gốc', grammar: clone(g0) }];

    stageInput(rec, g0);
    const e = stageEps(rec, g0);
    snapshots.push({ stage: 1, label: 'Sau loại luật sinh ε', grammar: clone(e.g) });
    const gu = stageUnit(rec, e.g);
    snapshots.push({ stage: 2, label: 'Sau loại luật đơn vị', grammar: clone(gu) });
    const us = stageUseless(rec, gu, g0);
    snapshots.push({ stage: 3, label: 'Sau loại ký hiệu vô ích', grammar: clone(us.g) });
    const gt = stageTerm(rec, us.g, used);
    snapshots.push({ stage: 4, label: 'Sau thay ký hiệu kết thúc', grammar: clone(gt) });
    const gb = stageBin(rec, gt, used);
    snapshots.push({ stage: 5, label: 'Sau tách luật dài', grammar: clone(gb) });
    stageDone(rec, gb, snapshots);

    const allVars = new Set();
    const helpers = new Set();
    rec.frames.forEach(f => {
      f.grammar.vars.forEach(v => allVars.add(v));
      f.grammar.helpers.forEach(v => helpers.add(v));
    });

    return {
      ok: true,
      original: g0,
      final: gb,
      isCNF: isCNF(gb),
      frames: rec.frames,
      snapshots,
      allVars: Array.from(allVars),
      helpers: Array.from(helpers),
      sampleLen: pickSampleLength(g0)
    };
  }

  /* ---------------------------------------------------------------------------
   * 6. Kiểm chứng: liệt kê chuỗi ngắn & CYK
   * ------------------------------------------------------------------------- */
  // Mọi chuỗi kết thúc độ dài ≤ maxLen sinh được từ ký hiệu bắt đầu (điểm bất động).
  // Trả về null nếu vượt ngân sách (văn phạm quá "rộng" ở độ dài này).
  function sampleLanguage(g, maxLen, cap) {
    cap = cap || 6000;
    const sep = g.rules.some(r => r.rhs.some(s => !isVar(g, s) && s.length > 1)) ? ' ' : '';
    const join = (a, b) => (a === '' ? b : b === '' ? a : a + sep + b);
    const sets = new Map();
    g.vars.forEach(v => sets.set(v, new Map()));
    let total = 0;
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 500) {
      changed = false;
      for (const r of g.rules) {
        let acc = new Map([['', 0]]);
        for (const X of r.rhs) {
          const nxt = new Map();
          if (isVar(g, X)) {
            const S = sets.get(X);
            for (const [a, la] of acc) for (const [b, lb] of S) if (la + lb <= maxLen) nxt.set(join(a, b), la + lb);
          } else {
            for (const [a, la] of acc) if (la + 1 <= maxLen) nxt.set(join(a, X), la + 1);
          }
          acc = nxt;
          if (!acc.size) break;
          if (acc.size > cap) return null;
        }
        const S = sets.get(r.lhs);
        for (const [s, l] of acc) {
          if (!S.has(s)) {
            S.set(s, l);
            changed = true;
            if (++total > cap) return null;
          }
        }
      }
    }
    const res = Array.from((sets.get(g.start) || new Map()).entries());
    res.sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    return res.map(x => x[0]);
  }

  function pickSampleLength(g) {
    for (let L = 6; L >= 2; L--) {
      const s = sampleLanguage(g, L);
      if (s && s.length <= 40) return L;
    }
    return 2;
  }

  function tokenizeWord(str, g) {
    const s = String(str || '').trim();
    if (s === '' || s === 'ε') return [];
    if (/\s/.test(s)) return s.split(/\s+/);
    const terms = usedSymbols(g).terms.slice().sort((a, b) => b.length - a.length);
    const out = [];
    let i = 0;
    while (i < s.length) {
      const t = terms.find(x => s.startsWith(x, i));
      if (t) { out.push(t); i += t.length; } else { out.push(s[i]); i++; }
    }
    return out;
  }

  function cyk(g, tokens) {
    const n = tokens.length;
    if (!n) return { n: 0, accepted: g.rules.some(r => r.lhs === g.start && !r.rhs.length), table: [], tree: null };
    const T = [];
    for (let l = 1; l <= n; l++) {
      T[l] = [];
      for (let i = 0; i + l <= n; i++) T[l][i] = new Map();
    }
    for (let i = 0; i < n; i++) {
      g.rules.forEach(r => {
        if (r.rhs.length === 1 && r.rhs[0] === tokens[i] && !T[1][i].has(r.lhs)) T[1][i].set(r.lhs, { leaf: tokens[i] });
      });
    }
    for (let l = 2; l <= n; l++) {
      for (let i = 0; i + l <= n; i++) {
        for (let s = 1; s < l; s++) {
          g.rules.forEach(r => {
            if (r.rhs.length !== 2 || T[l][i].has(r.lhs)) return;
            if (T[s][i].has(r.rhs[0]) && T[l - s][i + s].has(r.rhs[1])) T[l][i].set(r.lhs, { split: s, B: r.rhs[0], C: r.rhs[1] });
          });
        }
      }
    }
    const accepted = T[n][0].has(g.start);
    const used = [];
    const mk = (A, l, i) => {
      used.push(l + ':' + i);
      const b = T[l][i].get(A);
      if (b.leaf !== undefined) return { label: A, children: [{ label: b.leaf, term: true }] };
      return { label: A, children: [mk(b.B, b.split, i), mk(b.C, l - b.split, i + b.split)] };
    };
    const tree = accepted ? mk(g.start, n, 0) : null;
    const table = [];
    for (let l = 1; l <= n; l++) table[l] = T[l].map(m => Array.from(m.keys()));
    return { n, accepted, table, tree, used };
  }

  return {
    EPS, STAGES,
    parse, build, ruleKey, classify, isCNF, usedSymbols,
    sampleLanguage, tokenizeWord, cyk
  };
});
