(function () {
  'use strict';

  const EPS = 'ε';
  const $ = id => document.getElementById(id);

  const DEFAULT_GRAMMAR = 'S -> AbB | E | aF\nA -> aA | ε\nB -> b\nE -> B\nF -> aF\nG -> a';

  const PRESETS = [
    { label: 'Đa vi phạm (Mặc định)', text: DEFAULT_GRAMMAR },
    { label: 'Chu trình đơn vị', text: 'S -> A | B\nA -> C | D\nB -> D | E\nC -> S | a | ε\nD -> S | b' },
    { label: 'Biểu thức số học', text: 'E -> E + T | T\nT -> T * F | F\nF -> ( E ) | a' },
    { label: 'Nhiều biến rỗng', text: 'S -> AB\nA -> aA | ε\nB -> bB | ε' },
    { label: 'Suy biến rỗng', text: 'S -> aS\nA -> a' }
  ];

  const TAG_LABEL = {
    eps: 'ε', unit: 'đơn vị', term: 'có kết thúc', long: 'dài ≥ 3', termlong: 'kết thúc + dài',
    ok: '✓', okBC: 'A → BC', okA: 'A → a', keep: 'giữ'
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
    inputError: null,
    fileName: ''
  };

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function varInner(s) {
    const m = s.match(/^([A-Z])([0-9]*)('*)(?:_(.+))?$/);
    if (!m) return esc(s);
    return esc(m[1]) + (m[2] ? `<sub>${m[2]}</sub>` : '') + m[3] + (m[4] ? `<sub>${esc(m[4])}</sub>` : '');
  }

  function sym(s, vt, extraCls) {
    if (s === EPS) return `<span class="sym eps ${extraCls || ''}">ε</span>`;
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

  const rhsHTML = (rhs, vt) => (rhs.length ? rhs.map(s => sym(s, vt)).join('') : sym(EPS));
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

  async function rebuild(text, goto) {
    let data;
    try {
      const res = await fetch('/api/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data = await res.json();
    } catch (_) {
      state.inputError = ['Không kết nối được API Python (/api/build). Hãy tắt terminal cũ (Ctrl+C) và chạy lại ./run.sh'];
      if (state.trace) {
        state.idx = 0;
        render();
      } else {
        $('eyebrow').textContent = 'Lỗi kết nối';
        $('title').textContent = 'Chưa khởi động máy chủ Python';
        $('panel').innerHTML = `<div class="err">${esc(state.inputError[0])}</div>`;
      }
      return false;
    }

    if (!data.ok) {
      if (!state.trace) return false;
      state.text = text;
      state.inputError = data.errors;
      state.idx = 0;
      render();
      return false;
    }

    state.text = text;
    state.inputError = null;
    state.trace = data;
    state.vars = new Set(data.allVars);
    state.helpers = new Set(data.helpers);
    state.prevIdx = -1;
    state.prevPanelKey = '';
    state.prevMarks = new Map();
    state.prevVarTags = {};
    state.idx = Math.min(goto || 0, data.frames.length - 1);
    try { localStorage.setItem('cnf-present-grammar', text); } catch (_) {}
    render();
    return true;
  }

  function go(i) {
    if (!state.trace) return;
    const n = state.trace.frames.length;
    const nextIdx = Math.max(0, Math.min(n - 1, i));
    if (nextIdx === state.idx) return;
    state.idx = nextIdx;
    try { history.replaceState(null, '', '#' + state.idx); } catch (_) {}
    render();
  }

  function panelGroupKey(f) {
    const p = f.panel;
    switch (p.type) {
      case 'rounds': return `rounds:${f.stage}:${p.setName}`;
      case 'combos': return `combos:${p.ruleId}`;
      case 'unitClosure':
      case 'unitGraph': return `unitClosure:${f.stage}`;
      case 'copy': return `copy:${p.A}`;
      case 'term': return `term:${p.Ca}`;
      case 'bin': return `bin:${p.origLhs}:${(p.origRhs || []).join(' ')}`;
      default: return `${f.stage}:${p.type}:${state.idx}`;
    }
  }

  function buildGrammarHTML(f, prevFrame, steppingForward) {
    const curGroups = new Map();
    f.view.forEach(gr => curGroups.set(gr.lhs, gr));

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
        if (s === EPS) return;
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

  function render() {
    const t = state.trace;
    const f = t.frames[state.idx];
    const prevFrame = state.prevIdx >= 0 && state.prevIdx < t.frames.length ? t.frames[state.prevIdx] : null;
    const steppingForward = state.idx === state.prevIdx + 1;
    const stage = t.stages[f.stage];

    renderStages(t, f);

    const grammarEl = $('grammar');
    grammarEl.innerHTML = buildGrammarHTML(f, prevFrame, steppingForward);
    grammarEl.querySelectorAll('.prod-exit, .alt-exit, .bar-exit').forEach(el => {
      el.addEventListener('animationend', () => el.remove(), { once: true });
    });
    $('gkey').innerHTML = buildGrammarKeyHTML(f);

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

    const nextMarks = new Map();
    f.view.forEach(gr => gr.alts.forEach(a => { if (a.mark) nextMarks.set(a.key, a.mark); }));
    state.prevMarks = nextMarks;
    state.prevVarTags = Object.assign({}, f.varTags);
    state.prevPanelKey = gKey;
    state.prevIdx = state.idx;

    const inStage = t.frames.filter(x => x.stage === f.stage);
    const pos = inStage.indexOf(f) + 1;
    $('counter').textContent = `Bước nhỏ ${pos}/${inStage.length}  ·  Tổng ${state.idx + 1}/${t.frames.length}`;
    $('prev').disabled = state.idx === 0;
    $('next').disabled = state.idx === t.frames.length - 1;
  }

  function renderStages(t, f) {
    $('stages').innerHTML = t.stages.map((s, k) => {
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

  function renderPanel(f) {
    const p = f.panel;
    switch (p.type) {
      case 'input': return panelInput();
      case 'diagnose': return panelDiagnose(p);
      case 'rounds': return panelRounds(p, f.varTags);
      case 'combos': return panelCombos(p);
      case 'ruleAction': return panelRuleAction(p, f.varTags);
      case 'varDelete': return panelVarDelete(p, f.varTags);
      case 'note': return panelNote(p);
      case 'skip': return `<div class="skip anim-pop"><b>✓</b><span>${rich(p.text)}</span></div>`;
      case 'unitClosure':
      case 'unitGraph': return panelUnit(p);
      case 'copy': return panelCopy(p);
      case 'uselessIntro': return panelUselessIntro();
      case 'termIntro': return panelTermIntro(p);
      case 'term': return panelTerm(p);
      case 'binIntro': return panelBinIntro();
      case 'bin': return panelBin(p);
      case 'summary': return panelSummary(p);
      default: return '';
    }
  }

  function panelInput() {
    const err = state.inputError
      ? `<div class="err">${state.inputError.map(esc).join('<br>')}</div>` : '';
    const norm = state.text.trim();
    const presetsHTML = PRESETS.map((pr, idx) => {
      const isCur = norm === pr.text.trim();
      return `<button type="button" class="chip ${isCur ? 'is-cur' : ''}" data-preset="${idx}">${esc(pr.label)}</button>`;
    }).join('');
    const fileInfo = state.fileName ? `Đã mở: ${esc(state.fileName)}` : '';
    return `<div class="input-wrap">
      <div class="preset-bar"><span>Mẫu nhanh:</span>${presetsHTML}</div>
      <textarea id="gin" spellcheck="false" aria-label="Văn phạm">${esc(state.text)}</textarea>
      <div id="input-err">${err}</div>
      <div class="row">
        <button type="button" class="btn" id="btn-run">Phân tích từng bước ▶</button>
        <button type="button" class="btn sec" id="btn-file">Mở file .txt</button>
        <input type="file" id="file-in" class="file-input" accept=".txt,.cfg,.grammar,text/plain" hidden />
        <span id="file-info" class="file-info">${fileInfo}</span>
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
    const units = p.units || (p.edges || []).map(e => ({ lhs: e[0], rhs: [e[1]] }));
    const inActive = new Set(p.activeSet || []);
    const hasFilter = inActive.size > 0;
    const unitsHTML = units.map(u => {
      const isRel = !hasFilter || (inActive.has(u.lhs) && inActive.has(u.rhs[0]));
      const cls = ['unit-rule-chip', hasFilter ? (isRel ? 'is-active' : 'is-dim') : ''].filter(Boolean).join(' ');
      return `<span class="${cls}">${ruleHTML(u.lhs, u.rhs)}</span>`;
    }).join('');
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
    return `<div class="panel-hint">Tập Δ<sub>A</sub> = { B ∈ V | A ⇒<sup>*</sup> B chỉ qua luật đơn vị }</div><div class="unit-rules-list">${unitsHTML}</div>${rows}`;
  }

  function svgLabel(s) {
    const m = s.match(/^([A-Z])([0-9]*)('*)(?:_(.+))?$/);
    if (!m || (!m[2] && !m[4])) return esc(s);
    return `${esc(m[1])}<tspan class="sub" dy="5">${esc(m[2] + m[3] + (m[4] || ''))}</tspan>`;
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
    const rows = p.snapshots.map(s => `<tr><td>${s.stage}</td><td>${esc(s.label)}</td><td>${s.vars.length ? setHTML(s.vars) : '∅'}</td><td class="c mono">${s.ruleCount}</td></tr>`).join('');
    const ok = state.trace.isCNF;
    const isEmpty = p.snapshots.length > 0 && p.snapshots[p.snapshots.length - 1].ruleCount === 0;
    const banner = isEmpty
      ? `<div class="note warn"><h3>Ngôn ngữ khác rỗng là tập rỗng: L(G) \\ {ε} = ∅ (không còn luật sinh nào)</h3></div>`
      : `<div class="note ${ok ? 'done' : 'warn'}"><h3>${ok ? '✓ Đạt dạng chuẩn Chomsky (CNF) — mọi luật có dạng A → BC hoặc A → a' : '✕ Chưa đạt CNF'}</h3></div>`;
    return `<table class="tbl">
        <thead><tr><th>#</th><th>Bước biến đổi</th><th>Tập biến V</th><th class="c">Số luật</th></tr></thead>
        <tbody>${rows}</tbody></table>
      ${banner}`;
  }

  function bindPanel(f) {
    if (f.panel.type === 'input') {
      const ta = $('gin');
      const errEl = $('input-err');
      const fileInfoEl = $('file-info');
      const chips = document.querySelectorAll('[data-preset]');

      const setError = errs => {
        state.inputError = errs;
        if (errEl) errEl.innerHTML = errs ? `<div class="err">${errs.map(esc).join('<br>')}</div>` : '';
      };
      const setFileInfo = name => {
        state.fileName = name || '';
        if (fileInfoEl) fileInfoEl.textContent = name ? `Đã mở: ${name}` : '';
      };
      const syncChips = text => {
        const norm = text.trim();
        chips.forEach(b => {
          const pr = PRESETS[+b.dataset.preset];
          b.classList.toggle('is-cur', Boolean(pr && pr.text.trim() === norm));
        });
      };

      const submit = () => rebuild(ta.value, 1).then(ok => { if (ok) $('next').focus(); });
      $('btn-run').addEventListener('click', submit);
      ta.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
      });
      ta.addEventListener('input', () => {
        state.text = ta.value;
        setFileInfo('');
        syncChips(ta.value);
      });

      chips.forEach(btn => btn.addEventListener('click', () => {
        const pr = PRESETS[+btn.dataset.preset];
        if (!pr) return;
        ta.value = pr.text;
        state.text = pr.text;
        setFileInfo('');
        setError(null);
        try { localStorage.setItem('cnf-present-grammar', pr.text); } catch (_) {}
        chips.forEach(b => b.classList.toggle('is-cur', b === btn));
        ta.focus();
      }));

      const fileBtn = $('btn-file');
      const fileInput = $('file-in');
      if (fileBtn && fileInput) {
        fileBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          if (file.size > 512 * 1024) {
            fileInput.value = '';
            setFileInfo('');
            setError([`Tệp "${file.name}" quá lớn (tối đa 512 KB).`]);
            return;
          }
          if (typeof FileReader === 'undefined') {
            fileInput.value = '';
            setError(['Trình duyệt không hỗ trợ đọc tệp (FileReader).']);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const raw = typeof reader.result === 'string' ? reader.result : '';
            const content = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
            if (content.indexOf('\0') !== -1) {
              setFileInfo('');
              setError([`Tệp "${file.name}" không phải tệp văn bản UTF-8 hợp lệ.`]);
              return;
            }
            if (!content.trim()) {
              setFileInfo('');
              setError([`Tệp "${file.name}" trống (không có nội dung).`]);
              return;
            }
            ta.value = content;
            state.text = content;
            setFileInfo(file.name);
            setError(null);
            try { localStorage.setItem('cnf-present-grammar', content); } catch (_) {}
            syncChips(content);
            if ($('gin') === ta) ta.focus();
          };
          reader.onerror = () => {
            setFileInfo('');
            setError([`Không đọc được tệp "${file.name}".`]);
          };
          reader.readAsText(file, 'UTF-8');
          fileInput.value = '';
        });
      }
    }
  }

  document.addEventListener('keydown', e => {
    if (!state.trace) return;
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

  let urlGrammar = null;
  const rawSearch = (typeof location !== 'undefined' && location.search) ? location.search : '';
  if (rawSearch) {
    const m = rawSearch.match(/[?&]g=([^&]*)/);
    if (m) {
      try { urlGrammar = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (_) {}
    }
  }
  let saved = null;
  try { saved = localStorage.getItem('cnf-present-grammar'); } catch (_) {}
  const startIdx = parseInt((location.hash || '').slice(1), 10) || 0;
  (async () => {
    if (urlGrammar !== null && await rebuild(urlGrammar, startIdx)) return;
    if (!(saved && await rebuild(saved, startIdx))) {
      await rebuild(DEFAULT_GRAMMAR, startIdx);
    }
  })();
})();
