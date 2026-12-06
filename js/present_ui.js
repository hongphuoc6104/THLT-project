/* =============================================================================
 * present_ui.js — Điều khiển trang trình chiếu CFG → CNF
 * Dữ liệu từng khung hình lấy từ CNFSteps.build(); file này lo hiển thị & chuyển động.
 * ========================================================================== */
(function () {
  'use strict';

  const C = window.CNFSteps;
  const $ = id => document.getElementById(id);

  const DEFAULT_GRAMMAR = 'S -> AbB | E | aF\nA -> aA | ε\nB -> b\nE -> B\nF -> aF\nG -> a';

  const TAG_LABEL = {
    eps: 'ε', unit: 'đơn vị', term: 'có kết thúc', long: 'dài ≥ 3', termlong: 'kết thúc + dài',
    ok: '✓', okBC: 'A → BC', okA: 'A → a', keep: 'giữ', startEps: 'giữ'
  };

  const SET_COL = {
    Nullable: 'Tập Nullable',
    lemma1: "Tập V'",
    lemma2: "Tập V'"
  };

  const SET_LABEL = {
    Nullable: 'Nullable',
    lemma1: "Bổ đề 1 · V'",
    lemma2: "Bổ đề 2 · V'"
  };

  const VAR_TAG_KEY = [
    ['nullable', 'Biến rỗng (Nullable)'],
    ['gen', "Dẫn ra T* (Bổ đề 1: ∈ V')"],
    ['reach', "Dẫn ra từ S (Bổ đề 2: ∈ V')"],
    ['dead', "Không dẫn ra T* (∉ V')"],
    ['unreach', "Không dẫn ra từ S (∉ V')"]
  ];

  const state = {
    text: DEFAULT_GRAMMAR,
    trace: null,
    idx: 0,
    prevIdx: -1,
    prevPanelKey: '',
    prevMarks: new Map(),
    prevVarTags: {},
    vars: new Set(),
    helpers: new Set(),
    baseLang: null,
    langCache: new Map(),
    cykWord: null,
    inputError: null
  };

  /* ---------------------------------------------------------------------------
   * Định dạng ký hiệu
   * ------------------------------------------------------------------------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function varInner(s) {
    const m = s.match(/^([A-Z])([0-9]*)('*)(?:_(.+))?$/);
    if (!m) return esc(s);
    return esc(m[1]) + (m[2] ? `<sub>${m[2]}</sub>` : '') + m[3] + (m[4] ? `<sub>${esc(m[4])}</sub>` : '');
  }

  function sym(s, vt, extraCls) {
    if (s === C.EPS) return `<span class="sym eps ${extraCls || ''}">ε</span>`;
    if (state.vars.has(s)) {
      const cls = ['sym', 'v'];
      if (state.helpers.has(s)) cls.push('h');
      if (vt && vt[s]) {
        cls.push('vt-' + vt[s]);
        if (state.prevVarTags[s] !== vt[s]) cls.push('anim-var-tag');
      }
      if (extraCls) cls.push(extraCls);
      return `<span class="${cls.join(' ')}">${varInner(s)}</span>`;
    }
    return `<span class="sym t ${extraCls || ''}">${esc(s)}</span>`;
  }

  function ex(s) {
    return /^[A-Z]/.test(s) ? `<span class="sym v">${varInner(s)}</span>` : `<span class="sym t">${esc(s)}</span>`;
  }
  const exRule = (lhs, rhs) => `<span class="frag">${ex(lhs)}<span class="op">→</span>${rhs.map(ex).join('')}</span>`;

  const rhsHTML = (rhs, vt) => (rhs.length ? rhs.map(s => sym(s, vt)).join('') : sym(C.EPS));
  const ruleHTML = (lhs, rhs, vt) => `<span class="frag">${sym(lhs, vt)}<span class="op">→</span>${rhsHTML(rhs, vt)}</span>`;
  const setHTML = (arr, vt, activeVar) => `<span class="frag"><span class="op">{</span>${arr.map(v => sym(v, vt, activeVar && v === activeVar ? 'anim-pop' : '')).join('<span class="op">,</span>')}<span class="op">}</span></span>`;

  const OPS = new Set(['→', '|', '{', '}', ',', '∅', '⇒', '⇒*']);
  function rich(text, vt) {
    return String(text).split(/(«[^»]*»)/).map(part => {
      if (part[0] === '«') {
        const toks = part.slice(1, -1).split(' ').filter(Boolean);
        return '<span class="frag">' + toks.map(t => (OPS.has(t) ? `<span class="op">${esc(t)}</span>` : sym(t, vt))).join('') + '</span>';
      }
      return esc(part)
        .replace(/Δ_([A-Z][0-9']*(?:_[A-Za-z0-9])?)/g, (_, v) => `Δ<sub>${varInner(v)}</sub>`)
        .replace(/\bC_([a-z0-9])\b/gi, 'C<sub>$1</sub>');
    }).join('');
  }

  /* ---------------------------------------------------------------------------
   * Dựng lại toàn bộ chuỗi khung hình
   * ------------------------------------------------------------------------- */
  function rebuild(text, goto) {
    const t = C.build(text);
    if (!t.ok) {
      if (!state.trace) return false;
      state.text = text;
      state.inputError = t.errors;
      state.idx = 0;
      render();
      return false;
    }
    state.text = text;
    state.inputError = null;
    state.trace = t;
    state.vars = new Set(t.allVars);
    state.helpers = new Set(t.helpers);
    state.langCache = new Map();
    state.baseLang = lang(t.original);
    state.cykWord = null;
    state.prevIdx = -1;
    state.prevPanelKey = '';
    state.prevMarks = new Map();
    state.prevVarTags = {};
    state.idx = Math.min(goto || 0, t.frames.length - 1);
    try { localStorage.setItem('cnf-present-grammar', text); } catch (e) { /* bỏ qua */ }
    render();
    return true;
  }

  function lang(g) {
    const key = JSON.stringify([g.start, g.rules]);
    if (!state.langCache.has(key)) state.langCache.set(key, C.sampleLanguage(g, state.trace.sampleLen));
    return state.langCache.get(key);
  }

  function go(i) {
    const n = state.trace.frames.length;
    const nextIdx = Math.max(0, Math.min(n - 1, i));
    if (nextIdx === state.idx) return;
    state.idx = nextIdx;
    try { history.replaceState(null, '', '#' + state.idx); } catch (e) { /* bỏ qua */ }
    render();
  }

  function panelGroupKey(f) {
    const p = f.panel;
    switch (p.type) {
      case 'rounds': return `rounds:${f.stage}:${p.setName}`;
      case 'combos': return `combos:${p.ruleId}`;
      case 'unitGraph': return `unitGraph:${f.stage}`;
      case 'copy': return `copy:${p.A}`;
      case 'term': return `term:${p.Ca}`;
      case 'bin': return `bin:${p.origLhs}:${(p.origRhs || []).join(' ')}`;
      default: return `${f.stage}:${p.type}:${state.idx}`;
    }
  }

  /* ---------------------------------------------------------------------------
   * Hiển thị văn phạm bên trái (có hiệu ứng xuất hiện / biến mất nhẹ nhàng)
   * ------------------------------------------------------------------------- */
  function buildGrammarHTML(f, prevFrame, steppingForward) {
    const curGroups = new Map();
    f.view.forEach(gr => curGroups.set(gr.lhs, gr));

    // Chèn các dòng/vế vừa bị xóa ở khung ngay trước để chạy hiệu ứng thu gọn mượt mà
    const renderList = f.view.map(gr => ({
      lhs: gr.lhs,
      mark: gr.mark,
      exitingProd: false,
      alts: gr.alts.slice()
    }));

    if (steppingForward && prevFrame) {
      prevFrame.view.forEach((pGr, pIdx) => {
        if (!curGroups.has(pGr.lhs)) {
          const ghostProd = {
            lhs: pGr.lhs,
            mark: 'del',
            exitingProd: true,
            alts: pGr.alts.map(a => ({ rhs: a.rhs, key: a.key, mark: 'del', exitingAlt: true }))
          };
          renderList.splice(Math.min(pIdx, renderList.length), 0, ghostProd);
        } else {
          const target = renderList.find(x => x.lhs === pGr.lhs);
          const curKeys = new Set(target.alts.map(a => a.key));
          pGr.alts.forEach((pAlt, aIdx) => {
            if (!curKeys.has(pAlt.key)) {
              const ghostAlt = { rhs: pAlt.rhs, key: pAlt.key, mark: 'del', exitingAlt: true };
              target.alts.splice(Math.min(aIdx, target.alts.length), 0, ghostAlt);
            }
          });
        }
      });
    }

    return renderList.map(gr => {
      const prodCls = ['prod'];
      if (gr.mark) prodCls.push(gr.mark);
      if (gr.exitingProd) prodCls.push('prod-exit');
      else if (gr.mark === 'new' && (!prevFrame || !prevFrame.view.some(x => x.lhs === gr.lhs))) {
        prodCls.push('prod-enter');
      }

      const firstKeepIdx = gr.alts.findIndex(x => !x.exitingAlt);
      const altsHTML = gr.alts.map((a, idx) => {
        const cls = ['alt'];
        if (a.mark) cls.push(a.mark);
        if (a.exitingAlt) {
          cls.push('alt-exit');
        } else if (a.mark === 'new' && state.prevMarks.get(a.key) !== 'new') {
          cls.push('anim-rule-in');
        } else if (a.mark === 'del' && state.prevMarks.get(a.key) !== 'del') {
          cls.push('anim-rule-del');
        } else if (a.mark === 'focus' && state.prevMarks.get(a.key) !== 'focus') {
          cls.push('anim-rule-focus');
        }
        const tagHTML = a.tag ? `<em class="tag tag-${a.tag}">${TAG_LABEL[a.tag] || a.tag}</em>` : '';
        const barCls = (a.exitingAlt || (firstKeepIdx > 0 && idx === firstKeepIdx)) ? 'bar bar-exit' : 'bar';
        const prefix = idx > 0 ? `<span class="${barCls}">|</span>` : '';
        return `${prefix}<span class="${cls.join(' ')}">${rhsHTML(a.rhs, f.varTags)}${tagHTML}</span>`;
      }).join('');

      return `<div class="${prodCls.join(' ')}">
        <span class="lhs">${sym(gr.lhs, f.varTags)}</span><span class="arrow">→</span>
        <div class="alts">${altsHTML}</div>
      </div>`;
    }).join('');
  }

  function buildGrammarKeyHTML(f) {
    let hasTerm = false;
    let hasHelper = false;
    const activeTags = new Set();
    const vt = f.varTags || {};
    const checkVar = v => {
      if (state.helpers.has(v)) hasHelper = true;
      if (vt[v]) activeTags.add(vt[v]);
    };
    f.view.forEach(gr => {
      checkVar(gr.lhs);
      gr.alts.forEach(a => a.rhs.forEach(s => {
        if (s === C.EPS) return;
        if (state.vars.has(s)) checkVar(s);
        else hasTerm = true;
      }));
    });

    const items = [];
    if (hasTerm) items.push(`<span class="gkey-item"><span class="sym t">a</span>Ký hiệu kết thúc</span>`);
    if (hasHelper) items.push(`<span class="gkey-item"><span class="sym v h">X<sub>1</sub></span>Biến phụ mới</span>`);
    VAR_TAG_KEY.forEach(([tag, label]) => {
      if (activeTags.has(tag)) {
        items.push(`<span class="gkey-item"><span class="sym v vt-${tag}">A</span>${esc(label)}</span>`);
      }
    });
    return items.join('');
  }

  /* ---------------------------------------------------------------------------
   * Hiển thị tổng thể
   * ------------------------------------------------------------------------- */
  function render() {
    const t = state.trace;
    const f = t.frames[state.idx];
    const prevFrame = state.prevIdx >= 0 && state.prevIdx < t.frames.length ? t.frames[state.prevIdx] : null;
    const steppingForward = state.idx === state.prevIdx + 1;
    const stage = C.STAGES[f.stage];

    renderStages(t, f);

    // Thẻ trái — văn phạm
    const grammarEl = $('grammar');
    grammarEl.innerHTML = buildGrammarHTML(f, prevFrame, steppingForward);
    grammarEl.querySelectorAll('.prod-exit, .alt-exit, .bar-exit').forEach(el => {
      el.addEventListener('animationend', () => el.remove(), { once: true });
    });
    $('gkey').innerHTML = buildGrammarKeyHTML(f);

    // Thẻ phải — bước đang làm
    $('eyebrow').innerHTML = `<span>Bước ${f.stage} · ${esc(stage.name)}</span>`;
    const titleEl = $('title');
    titleEl.innerHTML = rich(f.title);
    titleEl.classList.remove('anim-title');
    void titleEl.offsetWidth;
    titleEl.classList.add('anim-title');

    const panel = $('panel');
    const gKey = panelGroupKey(f);
    panel.className = 'panel panel-' + f.panel.type;
    panel.innerHTML = renderPanel(f);
    if (gKey !== state.prevPanelKey) {
      panel.classList.add('anim-panel');
    }
    bindPanel(f);

    // Cập nhật bộ nhớ trạng thái trước để so sánh chuyển động cho khung kế tiếp
    const nextMarks = new Map();
    f.view.forEach(gr => gr.alts.forEach(a => { if (a.mark) nextMarks.set(a.key, a.mark); }));
    state.prevMarks = nextMarks;
    state.prevVarTags = Object.assign({}, f.varTags);
    state.prevPanelKey = gKey;
    state.prevIdx = state.idx;

    // Thanh dưới
    const inStage = t.frames.filter(x => x.stage === f.stage);
    const pos = inStage.indexOf(f) + 1;
    $('counter').textContent = `Bước nhỏ ${pos}/${inStage.length}  ·  Tổng ${state.idx + 1}/${t.frames.length}`;
    $('prev').disabled = state.idx === 0;
    $('next').disabled = state.idx === t.frames.length - 1;
  }

  function renderStages(t, f) {
    $('stages').innerHTML = C.STAGES.map((s, k) => {
      const frames = t.frames.map((x, i) => ({ x, i })).filter(o => o.x.stage === k);
      const cls = k < f.stage ? 'past' : k === f.stage ? 'active' : '';
      let progressHTML = '';
      if (k === f.stage && frames.length > 1) {
        const curPos = frames.findIndex(o => o.i === state.idx) + 1;
        if (frames.length <= 9) {
          progressHTML = `<span class="dots">${frames.map(o => `<span class="dot ${o.i <= state.idx ? 'on' : ''} ${o.i === state.idx ? 'cur' : ''}"></span>`).join('')}</span>`;
        } else {
          progressHTML = `<span class="stage-frac">${curPos}/${frames.length}</span>`;
        }
      }
      return `<button class="stage-pill ${cls}" data-go="${frames[0].i}" title="${esc(s.name)} (phím ${k})">
        <span class="num">${k < f.stage ? '✓' : k}</span><span class="lbl">${esc(s.short)}</span>${progressHTML}</button>`;
    }).join('');
    $('stages').querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(+b.dataset.go)));
  }

  /* ---------------------------------------------------------------------------
   * Các loại panel
   * ------------------------------------------------------------------------- */
  function renderPanel(f) {
    const p = f.panel;
    switch (p.type) {
      case 'input': return panelInput();
      case 'diagnose': return panelDiagnose(p);
      case 'rounds': return panelRounds(p, f.varTags);
      case 'combos': return panelCombos(p, f.varTags);
      case 'ruleAction': return panelRuleAction(p, f.varTags);
      case 'varDelete': return panelVarDelete(p, f.varTags);
      case 'note': return panelNote(p);
      case 'skip': return `<div class="skip anim-pop"><b>✓</b><span>${rich(p.text)}</span></div>`;
      case 'unitGraph': return panelUnit(p);
      case 'copy': return panelCopy(p);
      case 'uselessIntro': return panelUselessIntro();
      case 'termIntro': return panelTermIntro(p);
      case 'term': return panelTerm(p);
      case 'binIntro': return panelBinIntro();
      case 'bin': return panelBin(p);
      case 'summary': return panelSummary(p);
      case 'cyk': return panelCyk();
      default: return '';
    }
  }

  function panelInput() {
    const err = state.inputError
      ? `<div class="err">${state.inputError.map(esc).join('<br>')}</div>` : '';
    return `<div class="input-wrap">
      <textarea id="gin" spellcheck="false" aria-label="Văn phạm">${esc(state.text)}</textarea>
      ${err}
      <div class="row">
        <button class="btn" id="btn-run">Phân tích từng bước ▶</button>
      </div>
    </div>`;
  }

  function panelDiagnose(p) {
    const c = p.counts;
    const issue = (tag, label, n, stage) => `<div class="issue ${n ? '' : 'zero'}">
      <span><em class="tag tag-${tag}">${TAG_LABEL[tag]}</em></span><span class="n">${n}</span><span>${label}</span>
      <span class="go">→ Bước ${stage}</span></div>`;
    return `
      <div class="cnf-def">
        <div>${exRule('A', ['B', 'C'])}<small>Đúng 2 biến</small></div>
        <div>${exRule('A', ['a'])}<small>Đúng 1 ký hiệu kết thúc</small></div>
      </div>
      <div class="issues">
        ${issue('eps', 'luật sinh ε (A → ε)', c.eps, 1)}
        ${issue('unit', 'luật đơn vị (A → B)', c.unit, 2)}
        <div class="issue"><span><em class="tag">vô ích</em></span><span class="n">?</span><span>ký hiệu vô ích</span><span class="go">→ Bước 3</span></div>
        ${issue('term', 'có ký hiệu kết thúc trong luật dài', c.term, 4)}
        ${issue('long', 'luật dài ≥ 3 ký hiệu', c.long, 5)}
      </div>
      <div class="gtuple">
        <span>V = ${setHTML(p.vars)}</span>
        <span>T = ${setHTML(p.terms)}</span>
      </div>`;
  }

  function panelRounds(p, vt) {
    const rows = p.rounds.map((r, i) => {
      const isLast = i === p.rounds.length - 1;
      const cls = [
        isLast ? (p.done ? 'current stop row-enter' : 'current') : '',
        isLast && r.added.length === 1 ? 'row-enter' : ''
      ].filter(Boolean).join(' ');

      const addedHTML = r.added.length
        ? r.added.map(v => `<span class="${isLast && v === p.activeVar ? 'anim-pop-inline' : ''}">${sym(v, vt)}</span>`).join(', ')
        : 'không thêm mới → dừng';

      const viaHTML = r.via.length
        ? r.via.map((x, vi) => `<span class="${isLast && vi === r.via.length - 1 && !p.done ? 'anim-pop-inline' : ''}">${ruleHTML(x.lhs, x.rhs)}</span>`).join('<br>')
        : (r.added.length ? '<span class="muted-tag">xuất phát</span>' : '—');

      return `<tr class="${cls}">
        <td class="c mono">${r.round || (i + 1)}</td>
        <td>${addedHTML}</td>
        <td>${viaHTML}</td>
        <td>${setHTML(r.set, vt, isLast ? p.activeVar : null)}</td></tr>`;
    }).join('');
    const final = p.rounds[p.rounds.length - 1].set;
    const setCol = SET_COL[p.setName] || ('Tập ' + p.setName);
    const setLabel = SET_LABEL[p.setName] || ('Tập ' + p.setName);
    const termsHTML = Array.isArray(p.termsSet)
      ? `<span class="name" style="margin-left:0.9rem">T' =</span>${setHTML(p.termsSet)}`
      : '';
    return `<table class="tbl">
        <thead><tr><th class="c">Vòng</th><th>Thêm biến</th><th>Từ luật</th><th>${esc(setCol)}</th></tr></thead>
        <tbody>${rows}</tbody></table>
      <div class="bigset"><span class="name">${esc(setLabel)} =</span>${setHTML(final, vt, p.activeVar)}${termsHTML}</div>`;
  }

  function panelCombos(p) {
    const active = p.activeRow >= 0 && p.rows[p.activeRow] ? p.rows[p.activeRow] : null;
    const posIndex = new Map();
    p.positions.forEach((pos, j) => posIndex.set(pos, j));

    // Thanh công thức trực quan ở trên: tô rõ biến nào đang giữ / đang bỏ ở bước nhỏ hiện tại
    const bigRhs = p.rhs.map((s, i) => {
      if (!posIndex.has(i)) return sym(s);
      const j = posIndex.get(i);
      if (!active || p.activeRow === 0) return `<span class="nl">${sym(s)}</span>`;
      const kept = active.keep[j];
      return kept
        ? `<span class="nl nl-keep">${sym(s)}<small>giữ</small></span>`
        : `<span class="nl nl-drop">${sym(s)}<small>= ε</small></span>`;
    }).join('');

    const previewResult = active && p.activeRow > 0
      ? `<span class="combo-arrow">⟶</span><span class="combo-res anim-pop-inline">${ruleHTML(p.lhs, active.rhs)}</span>`
      : '';

    const posCounts = new Map();
    p.positions.forEach(i => { const v = p.rhs[i]; posCounts.set(v, (posCounts.get(v) || 0) + 1); });
    const posSeen = new Map();
    const head = p.positions.map(i => {
      const v = p.rhs[i];
      const k = (posSeen.get(v) || 0) + 1;
      posSeen.set(v, k);
      return `<th class="c">${sym(v)}${posCounts.get(v) > 1 ? `<sub>(${k})</sub>` : ''}</th>`;
    }).join('');
    const ST = { orig: ['st-orig', 'luật gốc'], new: ['st-new', '+ luật mới'], exists: ['st-exists', 'đã có'], empty: ['st-empty', 'toàn ε → bỏ qua'] };
    const shown = p.rows.slice(0, 16);
    const rows = shown.map((r, idx) => {
      const isCur = idx === p.activeRow;
      return `<tr class="${isCur ? 'current row-enter' : ''}">
        ${r.keep.map((k, j) => k
          ? `<td class="c keep">${sym(p.rhs[p.positions[j]])}</td>`
          : `<td class="c drop"><span class="sym eps">ε</span></td>`).join('')}
        <td class="mono">${ruleHTML(p.lhs, r.rhs)}</td>
        <td class="r"><span class="st ${ST[r.status][0]}">${ST[r.status][1]}</span></td></tr>`;
    }).join('');

    return `<div class="bigrule-bar">
        <div class="bigrule">${sym(p.lhs)}<span class="op">→</span>${bigRhs}</div>
        ${previewResult}
      </div>
      <table class="tbl">
        <thead><tr>${head}<th>Luật tạo thành</th><th>Kết quả</th></tr></thead>
        <tbody>${rows}</tbody></table>`;
  }

  function panelRuleAction(p, vt) {
    const isDel = p.action === 'del';
    const isKeep = p.action === 'keep';
    const badgeCls = isDel ? 'act-del' : (isKeep ? 'act-keep' : 'act-new');
    const badgeTxt = isDel ? '✕ Loại bỏ luật' : (isKeep ? '✓ Giữ lại luật' : '+ Thêm luật mới');
    const prog = p.progress && p.progress[1] > 1 ? `<span class="act-prog">${p.progress[0]} / ${p.progress[1]}</span>` : '';
    const ruleCls = isDel ? 'act-rule is-del' : 'act-rule is-new';
    return `<div class="action-stage anim-pop">
      <div class="act-top"><span class="act-badge ${badgeCls}">${badgeTxt}</span>${prog}</div>
      <div class="${ruleCls}">${ruleHTML(p.rule.lhs, p.rule.rhs, vt)}</div>
      ${p.label ? `<div class="act-sub">${rich(p.label, vt)}</div>` : ''}
    </div>`;
  }

  function panelVarDelete(p, vt) {
    const title = p.kind === 'dead'
      ? "Bổ đề 1: Không dẫn ra chuỗi ký hiệu kết thúc (∉ V')"
      : "Bổ đề 2: Không dẫn ra từ ký hiệu bắt đầu S (∉ V')";
    const prog = p.progress && p.progress[1] > 1 ? `<span class="act-prog">${p.progress[0]} / ${p.progress[1]}</span>` : '';
    const rulesList = p.removed.length
      ? `<div class="removed-list">${p.removed.map(r => `<div class="removed-item anim-rule-del">${ruleHTML(r.lhs, r.rhs, vt)}</div>`).join('')}</div>`
      : '';
    return `<div class="action-stage anim-pop">
      <div class="act-top"><span class="act-badge act-del">✕ Loại bỏ biến</span>${prog}</div>
      <div class="act-var">${sym(p.v, vt)}</div>
      <div class="act-sub">${esc(title)}</div>
      ${rulesList}
    </div>`;
  }

  function panelNote(p) {
    return `<div class="note ${p.tone || ''} anim-pop"><h3>${esc(p.heading)}</h3>
      ${p.lines && p.lines.length ? `<ul>${p.lines.map(l => `<li>${rich(l)}</li>`).join('')}</ul>` : ''}</div>`;
  }

  function panelUnit(p) {
    const trivialRow = p.rows && p.trivialVars && p.trivialVars.length
      ? `<div class="delta-row">${p.trivialVars.map(v => `<span class="frag">Δ<sub>${varInner(v)}</sub> = {${varInner(v)}}</span>`).join('<span class="op">·</span>')}</div>`
      : '';
    const rows = p.rows
      ? `<div class="delta-list">${p.rows.map((r, idx) => {
          const isCur = idx === p.rows.length - 1;
          return `<div class="delta-row ${isCur ? 'is-active row-enter' : ''}">
            <span class="frag">Δ<sub>${varInner(r.A)}</sub> <span class="op">=</span></span>${setHTML(r.set)}
            ${r.paths.map(path => `<span class="path">${path.map(v => varInner(v)).join(' ⇒ ')}</span>`).join('')}
          </div>`;
        }).join('')}${trivialRow}</div>`
      : '';
    return `<div class="panel-hint">Đồ thị luật đơn vị · Δ<sub>A</sub>: các biến đi tới được từ A chỉ qua luật đơn vị</div><div class="figure">${unitGraphSVG(p.edges, p.activeVar, p.activeSet)}</div>${rows}`;
  }

  function svgLabel(s) {
    const m = s.match(/^([A-Z])([0-9]*)('*)(?:_(.+))?$/);
    if (!m || (!m[2] && !m[4])) return esc(s);
    return `${esc(m[1])}<tspan class="sub" dy="5">${esc(m[2] + m[3] + (m[4] || ''))}</tspan>`;
  }

  function unitGraphSVG(edges, activeVar, activeSet) {
    const nodes = [];
    edges.forEach(([a, b]) => { [a, b].forEach(v => { if (nodes.indexOf(v) === -1) nodes.push(v); }); });
    const W = 480, H = nodes.length <= 3 ? 170 : 260, R = 24;
    const pos = {};
    if (nodes.length <= 3) {
      nodes.forEach((v, i) => { pos[v] = { x: W / 2 + (i - (nodes.length - 1) / 2) * 160, y: H / 2 }; });
    } else {
      nodes.forEach((v, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / nodes.length;
        pos[v] = { x: W / 2 + Math.cos(a) * 160, y: H / 2 + Math.sin(a) * 96 };
      });
    }
    const inActive = new Set(activeSet || []);
    const hasFilter = inActive.size > 0;

    const lines = edges.filter(([a, b]) => a !== b).map(([a, b]) => {
      const p = pos[a], q = pos[b];
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      const bend = edges.some(([x, y]) => x === b && y === a) ? 18 : 0;
      const sx = p.x + ux * R, sy = p.y + uy * R, ex = q.x - ux * (R + 5), ey = q.y - uy * (R + 5);
      const mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend;
      const isEdgeActive = !hasFilter || (inActive.has(a) && inActive.has(b));
      const cls = ['svg-edge', isEdgeActive ? (hasFilter ? 'edge-hi' : '') : 'edge-dim'].filter(Boolean).join(' ');
      return `<path class="${cls}" d="M${sx},${sy} Q${mx},${my} ${ex},${ey}" marker-end="url(#${isEdgeActive && hasFilter ? 'arrow-hi' : 'arrow'})"/>`;
    }).join('');

    const circles = nodes.map(v => {
      const cls = ['svg-node'];
      if (state.helpers.has(v)) cls.push('h');
      if (hasFilter) {
        if (v === activeVar) cls.push('node-src');
        else if (inActive.has(v)) cls.push('node-reach');
        else cls.push('node-dim');
      }
      return `<g class="${cls.join(' ')}">
        <circle cx="${pos[v].x}" cy="${pos[v].y}" r="${R}"/>
        <text x="${pos[v].x}" y="${pos[v].y}">${svgLabel(v)}</text></g>`;
    }).join('');

    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="Đồ thị luật đơn vị">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#7aa6f5"/></marker>
        <marker id="arrow-hi" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#1f5edb"/></marker>
      </defs>${lines}${circles}</svg>`;
  }

  function panelCopy(p) {
    const cur = p.items[p.activeIdx] || p.items[p.items.length - 1];
    const pathChain = cur
      ? `<div class="unit-chain-banner">
          <span class="lbl">Chép luật không đơn vị lên ${sym(p.A)}:</span>
          <div class="chain-nodes">${cur.path.map(v => sym(v)).join('<span class="chain-arr">⇒</span>')}</div>
        </div>`
      : '';
    const rows = p.items.map((it, idx) => {
      const isCur = idx === p.activeIdx;
      return `<div class="copy-line ${isCur ? 'is-active row-enter' : ''}">
        <span class="path">${it.path.map(v => varInner(v)).join(' ⇒ ')}</span>
        ${ruleHTML(it.B, it.rhs)}
        <span class="op">⟶</span>
        ${ruleHTML(p.A, it.rhs)}
        <span class="st ${it.added ? 'st-new' : 'st-exists'}">${it.added ? '+ luật mới' : 'đã có'}</span>
      </div>`;
    }).join('');
    return `${pathChain}<div class="copy-block">${rows}</div>`;
  }

  function panelUselessIntro() {
    return `<div class="cnf-def two-step">
        <div><span class="step-num">1</span><b>Bổ đề 1: Biến dẫn ra chuỗi kết thúc (V')</b><small>Giữ A nếu A ⇒* w ∈ T*</small></div>
        <div><span class="step-num">2</span><b>Bổ đề 2: Ký hiệu dẫn ra từ S (V', T')</b><small>Giữ X nếu S ⇒* αXβ</small></div>
      </div>`;
  }

  function panelTermIntro(p) {
    return `<div class="cnf-def">
        <div>${exRule('A', ['a'])}<small>✓ Đứng một mình</small></div>
        <div><span class="frag">${ex('A')}<span class="op">→</span>${ex('a')}${ex('B')}</span><small>✕ Có ký hiệu kết thúc trong luật dài</small></div>
      </div>
      <div class="term-targets">
        ${p.terms.map(a => `<div class="term-chip anim-pop">${sym(a)} <span class="op">⟶</span> <span class="sym v h">C<sub>${esc(a)}</sub></span></div>`).join('')}
      </div>`;
  }

  function panelTerm(p) {
    const isJustCreated = p.activeIdx === -1;
    const rowsHTML = p.rows.length
      ? `<div class="ba-list">${p.rows.map((r, idx) => {
          const isCur = idx === p.activeIdx;
          return `<div class="ba-row ${isCur ? 'is-active row-enter' : ''}">
            ${ruleHTML(r.lhs, r.before)}
            <span class="arr">⟶</span>
            ${ruleHTML(r.lhs, r.after)}
          </div>`;
        }).join('')}</div>`
      : '';
    return `<div class="row">
        <div class="mapping ${isJustCreated ? 'anim-pop' : ''}">${sym(p.a)}<span class="arr">đặt thành</span>${sym(p.Ca)}</div>
        <div class="mapping add ${isJustCreated ? 'anim-pop' : ''}"><span class="arr">+</span>${ruleHTML(p.Ca, [p.a])}</div>
      </div>
      ${rowsHTML}`;
  }

  function panelBinIntro() {
    return `<div class="cnf-def">
        <div>${exRule('A', ['B', 'C'])}<small>✓ Đúng 2 biến</small></div>
        <div>${exRule('A', ['B', 'C', 'E'])}<small>✕ Dài ≥ 3 → tách thành luật 2 biến</small></div>
      </div>`;
  }

  function panelBin(p) {
    // Hiển thị nhóm [đầu] + [phần còn lại] khi đang chuẩn bị tách hoặc còn phần đuôi dài
    const previewHTML = p.pending
      ? `<div class="bin-split-box anim-pop">
          <span class="lhs-part">${sym(p.pending.lhs)} <span class="op">→</span></span>
          <span class="head-box" title="Giữ ký hiệu đầu">${sym(p.pending.rhs[0])}</span>
          <span class="tail-box" title="Gom vào biến phụ mới">${p.pending.rhs.slice(1).map(s => sym(s)).join('')}<small>gom thành 1 biến phụ</small></span>
        </div>`
      : `<div class="bigrule">${ruleHTML(p.origLhs, p.origRhs)}</div>`;

    const chainHTML = p.chain.length
      ? `<div class="bin-chain-list">${p.chain.map((c, idx) => {
          const isNewest = idx === p.chain.length - 1 || (p.activeD && c.lhs === p.activeD);
          return `<div class="bin-chain-item ${isNewest ? 'row-enter is-active' : ''}">${ruleHTML(c.lhs, c.rhs)}</div>`;
        }).join('')}</div>`
      : '';

    let treeHTML = '';
    if (p.chain.length) {
      const buildNode = i => {
        const r = p.chain[i];
        const left = { label: r.rhs[0], leaf: true };
        let right;
        if (i + 1 < p.chain.length && p.chain[i + 1].lhs === r.rhs[1]) {
          right = buildNode(i + 1);
        } else if (p.pending && p.pending.lhs === r.rhs[1]) {
          right = { label: r.rhs[1], children: p.pending.rhs.map(s => ({ label: s, leaf: true, ghost: true })) };
        } else {
          right = { label: r.rhs[1], leaf: true };
        }
        return { label: r.lhs, children: [left, right] };
      };
      treeHTML = `<div class="figure">${treeSVG(buildNode(0), p.activeD)}</div>`;
    }

    return `${previewHTML}${chainHTML}${treeHTML}`;
  }

  function treeSVG(root, activeD) {
    const STEP_X = 68, STEP_Y = 66, R = 21, PAD = 32;
    let leafX = 0, maxDepth = 0;
    const lay = (n, d) => {
      maxDepth = Math.max(maxDepth, d);
      n.y = PAD + d * STEP_Y;
      if (!n.children || !n.children.length) { n.x = PAD + leafX++ * STEP_X; return; }
      n.children.forEach(c => lay(c, d + 1));
      n.x = (n.children[0].x + n.children[n.children.length - 1].x) / 2;
    };
    lay(root, 0);
    const W = PAD * 2 + Math.max(0, leafX - 1) * STEP_X, H = PAD * 2 + maxDepth * STEP_Y;
    const edges = [], nodes = [];
    const walk = n => {
      (n.children || []).forEach(c => {
        const lineCls = c.ghost ? 'svg-line ghost-line' : 'svg-line';
        edges.push(`<line class="${lineCls}" x1="${n.x}" y1="${n.y}" x2="${c.x}" y2="${c.y}"/>`);
        walk(c);
      });
      const isTerm = n.term || (n.leaf && !state.vars.has(n.label));
      const cls = ['svg-node'];
      if (isTerm) cls.push('t');
      else if (state.helpers.has(n.label)) cls.push('h');
      if (n.ghost) cls.push('ghost-node');
      if (activeD && n.label === activeD) cls.push('node-pop');
      nodes.push(`<g class="${cls.join(' ')}">${isTerm ? '' : `<circle cx="${n.x}" cy="${n.y}" r="${R}"/>`}
        <text x="${n.x}" y="${n.y}">${isTerm ? esc(n.label) : svgLabel(n.label)}</text></g>`);
    };
    walk(root);
    return `<svg viewBox="0 0 ${W} ${H}" width="${Math.min(W, 540)}" role="img" aria-label="Cây nhị phân">${edges.join('')}${nodes.join('')}</svg>`;
  }

  function panelSummary(p) {
    const rows = p.snapshots.map(s => {
      const sy = C.usedSymbols(s.grammar);
      return `<tr><td>${s.stage}</td><td>${esc(s.label)}</td><td>${sy.vars.length ? setHTML(sy.vars) : '∅'}</td>
        <td class="c mono">${s.grammar.rules.length}</td></tr>`;
    }).join('');
    const ok = state.trace.isCNF;
    return `<table class="tbl">
        <thead><tr><th>#</th><th>Bước biến đổi</th><th>Tập biến V</th><th class="c">Số luật</th></tr></thead>
        <tbody>${rows}</tbody></table>
      <div class="note ${ok ? 'done' : 'warn'}"><h3>${ok ? '✓ Đạt dạng chuẩn Chomsky (CNF) — mọi luật có dạng A → BC hoặc A → a' : '✕ Chưa đạt CNF'}</h3></div>`;
  }

  function cykSamples() {
    const g = state.trace.final;
    const L = lang(g) || [];
    const yes = L.filter(w => w !== '').slice(-4);
    const terms = C.usedSymbols(g).terms;
    let no = null;
    const seen = new Set(L);
    for (let len = 1; len <= 4 && !no; len++) {
      const gen = (pre, k) => {
        if (no) return;
        if (!k) { if (!seen.has(pre)) no = pre; return; }
        terms.forEach(a => gen(pre + a, k - 1));
      };
      gen('', len);
    }
    return { yes, no };
  }

  function panelCyk() {
    const s = cykSamples();
    if (state.cykWord === null) {
      const pick = s.yes.filter(w => w.length <= 5);
      state.cykWord = pick.length ? pick[pick.length - 1] : (s.yes[0] || '');
    }
    const g = state.trace.final;
    const toks = C.tokenizeWord(state.cykWord, g).slice(0, 10);
    const r = C.cyk(g, toks);
    const n = r.n;
    let grid = '';
    if (n) {
      const used = new Set(r.used || []);
      const cells = [];
      for (let l = n; l >= 1; l--) {
        for (let i = 0; i + l <= n; i++) {
          const vs = r.table[l][i];
          const top = l === n && i === 0;
          const cls = ['cell', vs.length ? '' : 'empty', used.has(l + ':' + i) ? 'used' : '', top ? 'top ' + (r.accepted ? 'yes' : 'no') : ''].join(' ');
          cells.push(`<div class="${cls}" style="grid-column:${2 * i + l} / span 2;grid-row:${n - l + 1}">${vs.length ? vs.map(v => sym(v)).join(' ') : '∅'}</div>`);
        }
      }
      toks.forEach((tk, i) => cells.push(`<div class="tok" style="grid-column:${2 * i + 1} / span 2;grid-row:${n + 1}">${esc(tk)}</div>`));
      grid = `<div class="pyramid" style="grid-template-columns:repeat(${2 * n},minmax(0,1fr))">${cells.join('')}</div>`;
    }
    const verdict = r.accepted
      ? `<span class="verdict yes">✓ Thuộc ngôn ngữ L(G)</span>`
      : `<span class="verdict no">✕ Không thuộc ngôn ngữ L(G)</span>`;
    return `<div class="cyk-in">
        <input id="cyk-word" value="${esc(state.cykWord)}" aria-label="Chuỗi cần kiểm tra" />
        <button class="btn sec" id="btn-cyk">Kiểm tra</button>
        ${s.yes.map(w => `<button class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join('')}
        ${s.no ? `<button class="chip bad" data-w="${esc(s.no)}">${esc(s.no)} ✕</button>` : ''}
      </div>
      ${verdict}
      <div class="cyk-grid">${grid || '<div></div>'}
        <div class="figure">${r.tree ? treeSVG(r.tree) : ''}</div></div>`;
  }

  /* ---------------------------------------------------------------------------
   * Sự kiện
   * ------------------------------------------------------------------------- */
  function bindPanel(f) {
    if (f.panel.type === 'input') {
      const ta = $('gin');
      $('btn-run').addEventListener('click', () => { if (rebuild(ta.value, 1)) $('next').focus(); });
      ta.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (rebuild(ta.value, 1)) $('next').focus(); }
      });
    }
    if (f.panel.type === 'cyk') {
      const inp = $('cyk-word');
      const run = w => { state.cykWord = w; render(); };
      $('btn-cyk').addEventListener('click', () => run(inp.value));
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') run(inp.value); });
      document.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => run(b.dataset.w)));
    }
  }

  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['ArrowRight', 'Right', 'PageDown', ' '].indexOf(e.key) !== -1) { e.preventDefault(); go(state.idx + 1); }
    else if (['ArrowLeft', 'Left', 'PageUp'].indexOf(e.key) !== -1) { e.preventDefault(); go(state.idx - 1); }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(state.trace.frames.length - 1);
    else if (/^[0-6]$/.test(e.key)) {
      const i = state.trace.frames.findIndex(x => x.stage === +e.key);
      if (i !== -1) go(i);
    } else if (e.key === 'f' || e.key === 'F') toggleFull();
  });

  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  }

  $('prev').addEventListener('click', () => go(state.idx - 1));
  $('next').addEventListener('click', () => go(state.idx + 1));
  $('btn-full').addEventListener('click', toggleFull);

  let saved = null;
  try { saved = localStorage.getItem('cnf-present-grammar'); } catch (e) { /* bỏ qua */ }
  const startIdx = parseInt((location.hash || '').slice(1), 10) || 0;
  if (!(saved && rebuild(saved, startIdx))) rebuild(DEFAULT_GRAMMAR, startIdx);
})();
