/**
 * CNFReactorCanvas — Bản Vẽ Kiến Trúc Văn Phạm CFG -> CNF (Chomsky Valley Edition)
 * Phong cách đồ họa: Warm Editorial Architectural Blueprint (Mini Metro / Monument Valley).
 * Bảng màu tự nhiên ấm áp, tối giản chữ trên màn hình, chuyển động vật lý xúc giác 60fps.
 */
(function (root) {
  'use strict';

  const NODE_FONT = '700 13px "Plus Jakarta Sans", "Be Vietnam Pro", system-ui, sans-serif';
  const TOOLTIP_HEADER_FONT = '700 11px "Plus Jakarta Sans", "Be Vietnam Pro", system-ui, sans-serif';
  const TOOLTIP_RULE_FONT = '600 11px "JetBrains Mono", "Be Vietnam Pro", monospace';
  const BRIEF_PILL_FONT = '600 10px "Plus Jakarta Sans", "Be Vietnam Pro", system-ui, sans-serif';
  const MOTE_FONT = '700 11.5px "JetBrains Mono", "Plus Jakarta Sans", serif';

  // 4 Natural Architectural Pigments ONLY
  const PIGMENTS = {
    pine: '#2D6A4F',       // Start variable & valid CNF keystones
    ochre: '#D48C24',      // Nullable (ε) variables & golden wind rings
    terracotta: '#C84B31', // Dead/unreachable useless stone blocks & active warmth
    cobalt: '#2B597A',     // Helper capsules (C[...], D1, D2) & unit bridges
  };

  // Warm Editorial Themes (Light default: Warm Sunlit Blueprint; Dark: Warm Charcoal Dusk)
  const THEMES = {
    light: {
      paper: '#FAF7F0',
      paperWash: '#F4EFE4',
      grid: '#E6DFD1',
      gridMajor: '#DDD4C3',
      ink: '#1F2421',
      muted: '#686B65',
      card: '#FFFFFF',
      cardHelper: '#FBF9F5',
      cardUseless: '#FDF3F0',
      cardNullable: '#FEFBF3',
      cardShadow: 'rgba(31, 36, 33, 0.10)',
      cardLiftShadow: 'rgba(31, 36, 33, 0.16)',
      tooltipBg: 'rgba(255, 255, 255, 0.98)',
      tooltipShadow: 'rgba(31, 36, 33, 0.12)',
      orbitGuide: 'rgba(104, 107, 101, 0.14)',
      edgeBase: 'rgba(31, 36, 33, 0.44)',
      edgeHelper: 'rgba(43, 89, 122, 0.52)',
      edgeUnit: 'rgba(43, 89, 122, 0.72)',
      edgeKeystone: 'rgba(45, 106, 79, 0.56)',
      dustFill: 'rgba(196, 185, 168, 0.48)',
      stoneTones: ['#C84B31', '#D87D66', '#AD3E27', '#DED5C6'],
    },
    dark: {
      paper: '#211F1C',
      paperWash: '#1C1A17',
      grid: '#302D28',
      gridMajor: '#38342E',
      ink: '#F2ECE1',
      muted: '#9E978B',
      card: '#2C2925',
      cardHelper: '#282B2E',
      cardUseless: '#342724',
      cardNullable: '#332E24',
      cardShadow: 'rgba(0, 0, 0, 0.32)',
      cardLiftShadow: 'rgba(0, 0, 0, 0.46)',
      tooltipBg: 'rgba(44, 41, 37, 0.98)',
      tooltipShadow: 'rgba(0, 0, 0, 0.42)',
      orbitGuide: 'rgba(242, 236, 225, 0.08)',
      edgeBase: 'rgba(242, 236, 225, 0.40)',
      edgeHelper: 'rgba(43, 89, 122, 0.76)',
      edgeUnit: 'rgba(43, 89, 122, 0.90)',
      edgeKeystone: 'rgba(45, 106, 79, 0.78)',
      dustFill: 'rgba(148, 138, 124, 0.34)',
      stoneTones: ['#C84B31', '#A83E28', '#D48C24', '#575047'],
    },
  };

  /**
   * Formats a CFG variable symbol for crisp architectural display.
   * Converts `C_xxx` (where suffix has >1 Unicode char) into `C[xxx]`,
   * while preserving single-character suffixes like `C_a`.
   */
  function formatVarLabel(sym) {
    if (sym === null || sym === undefined) return '';
    const raw = String(sym);
    if (raw.startsWith('C_')) {
      let suffix = raw.slice(2);
      if (
        (suffix.startsWith('"') && suffix.endsWith('"') && suffix.length >= 2) ||
        (suffix.startsWith("'") && suffix.endsWith("'") && suffix.length >= 2)
      ) {
        suffix = suffix.slice(1, -1);
      }
      const chars = Array.from(suffix);
      if (chars.length > 1) {
        return `C[${suffix}]`;
      }
      return `C_${suffix}`;
    }
    return raw;
  }

  function isTermHelperVar(sym) {
    return /^C_/.test(String(sym || ''));
  }

  function isBinHelperVar(sym) {
    return /^D_?\d+$/.test(String(sym || ''));
  }

  function isHelperVar(sym) {
    return isTermHelperVar(sym) || isBinHelperVar(sym);
  }

  function stripQuotesClean(tok) {
    const s = String(tok || '');
    if (
      (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
      (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
    ) {
      const inner = s.slice(1, -1);
      if (inner.length > 0 && !/\s/.test(inner)) return inner;
    }
    return s;
  }

  function truncateStr(str, maxChars) {
    const arr = Array.from(String(str || ''));
    if (arr.length <= maxChars) return str;
    return arr.slice(0, Math.max(1, maxChars - 1)).join('') + '…';
  }

  /**
   * Tactile cubic-bezier overshoot spring curve (`0 -> 1.14 -> 0.98 -> 1.0`).
   */
  function springOvershoot(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function easeOutCubic(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 - Math.pow(1 - t, 3);
  }

  function createReactorCanvas(canvasEl, callbacks = {}) {
    if (!canvasEl || typeof canvasEl.getContext !== 'function') {
      return {
        setStep() {},
        highlightDerivation() {},
        setTheme() {},
        resetLayout() {},
        resize() {},
        destroy() {},
      };
    }

    const ctx = canvasEl.getContext('2d');
    let width = 480;
    let height = 420;
    let hasMeasuredRealBox = false;
    let dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;

    // Default theme is 'light' (Warm Sunlit Blueprint), respecting document attribute if already set to dark
    let theme =
      typeof document !== 'undefined' &&
      document.documentElement &&
      document.documentElement.getAttribute('data-theme') === 'dark'
        ? 'dark'
        : 'light';

    // Current step & graph state
    let currentStep = null;
    let nodes = [];
    let nodeMap = new Map();
    let posCache = new Map(); // id -> { x, y, tx, ty, pinned }
    let edges = [];
    let pairSet = new Set();

    // Pointer interaction state
    let hoveredVar = null;
    let selectedVar = null;
    let draggingNode = null;
    let dragOffset = { x: 0, y: 0 };
    let pointerDownPt = { x: 0, y: 0 };
    let dragMoved = false;

    // Tactile 60fps Blueprint Animation Collections
    const ambientBeads = [];       // Calm Mini-Metro ink beads gliding along edges
    const derivationPulses = [];   // Warm terracotta/pine ink pulses for parse tree & step flows
    const ochreRipples = [];       // Concentric warm-ochre / cobalt / pine compass rings
    const epsMotes = [];           // Rising golden ε wind motes dissolving gently
    const unitBridges = [];        // Slate-cobalt arc bridges sliding along stepObj.meta.unitPairs
    const fractureBlocks = [];     // Cracking terracotta stone capsules before tumbling
    const stonePebbles = [];       // Bevelled stone fragments tumbling downward with gravity
    const dustPuffs = [];          // Matte sandstone dust clouds on useless stone crumble
    const crumbleStamps = [];      // Minimal fading '✕ Var' architectural stamp on elimination
    const edgeBriefPills = new Map(); // edgeKey -> { text, startMs, endMs, color }
    const nodeSprings = new Map(); // varId -> { startMs, duration, mode: 'spawn' | 'bounce' }
    const activeNodeAccents = new Map(); // varId -> { startMs, endMs, color }
    const activeEdgeAccents = new Map(); // edgeKey -> { startMs, endMs, color }

    let lastBeadSpawnMs = 0;
    let lastAmbientEpsMs = 0;
    let lastUnitBeadMs = 0;
    let animFrameId = null;
    let destroyed = false;
    let clock = 0;

    function nowMs() {
      return typeof performance !== 'undefined' ? performance.now() : Date.now();
    }

    function drawRoundRect(x, y, w, h, r) {
      const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    /**
     * Exact label measurement via `ctx.measureText`:
     * - Crisp circles (`r = 23`) for 1-2 char symbols
     * - Rounded architectural capsules (`h = 36, rx = 18`) for multi-char / Vietnamese words
     */
    function getNodeMetrics(node) {
      ctx.font = NODE_FONT;
      const label = node.label;
      const textW = ctx.measureText(label).width;
      const charCount = Array.from(label).length;

      if (charCount <= 2 && textW <= 25) {
        const r = 23;
        return {
          shape: 'circle',
          w: r * 2,
          h: r * 2,
          hw: r,
          hh: r,
          r,
        };
      }

      const h = 36;
      const r = 18;
      const w = Math.max(54, Math.ceil(textW + 26));
      return {
        shape: 'capsule',
        w,
        h,
        hw: w * 0.5,
        hh: h * 0.5,
        r,
      };
    }

    /**
     * Exact ray-to-capsule / circle border intersection from center (cx, cy)
     * toward target point (tx, ty), offset outward by `gap` px.
     */
    function intersectCapsule(cx, cy, tx, ty, m, gap = 4) {
      const dx = tx - cx;
      const dy = ty - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-4) return { x: cx + (m.hw + gap), y: cy };
      const ux = dx / dist;
      const uy = dy / dist;

      if (m.shape === 'circle') {
        const rad = m.r + gap;
        return { x: cx + ux * rad, y: cy + uy * rad };
      }

      const R = m.hh + gap;
      const fx = Math.max(0, m.hw - m.hh);
      const ax = Math.abs(ux);
      const ay = Math.abs(uy);
      let s;
      if (ay > 1e-6) {
        const sFlat = R / ay;
        if (sFlat * ax <= fx) {
          s = sFlat;
        } else {
          const disc = Math.max(0, R * R - fx * fx * uy * uy);
          s = ax * fx + Math.sqrt(disc);
        }
      } else {
        s = fx + R;
      }
      return { x: cx + ux * s, y: cy + uy * s };
    }

    function clearTransientFX() {
      ambientBeads.length = 0;
      derivationPulses.length = 0;
      ochreRipples.length = 0;
      epsMotes.length = 0;
      unitBridges.length = 0;
      fractureBlocks.length = 0;
      stonePebbles.length = 0;
      dustPuffs.length = 0;
      crumbleStamps.length = 0;
      edgeBriefPills.clear();
      nodeSprings.clear();
      activeNodeAccents.clear();
      activeEdgeAccents.clear();
    }

    function spawnRipple(x, y, color, startR = 16, maxR = 54, delayMs = 0, duration = 760) {
      ochreRipples.push({
        x,
        y,
        color,
        startR,
        maxR,
        startMs: nowMs() + delayMs,
        duration,
      });
    }

    function spawnEpsMote(x, y, delayMs = 0) {
      epsMotes.push({
        x: x + (Math.random() - 0.5) * 22,
        y: y - 8 + (Math.random() - 0.5) * 6,
        vy: -(0.45 + Math.random() * 0.38),
        swayAmp: 5 + Math.random() * 6,
        phase: Math.random() * Math.PI * 2,
        startMs: nowMs() + delayMs,
        duration: 1150 + Math.random() * 350,
      });
    }

    function spawnDustPuffs(x, y, count = 9, delayMs = 0) {
      const t0 = nowMs() + delayMs;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const spd = 0.55 + Math.random() * 1.35;
        dustPuffs.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.65 - 0.25,
          r0: 5 + Math.random() * 4,
          rMax: 14 + Math.random() * 10,
          startMs: t0 + Math.random() * 70,
          duration: 620 + Math.random() * 260,
        });
      }
    }

    /**
     * Tactile Terracotta Stone Cracking & Gravity Crumble for eliminated useless symbols!
     */
    function spawnTerracottaStoneCrumble(x, y, label, m, delayMs = 0) {
      const t0 = nowMs() + delayMs;
      const crackDuration = 230;
      const pal = THEMES[theme] || THEMES.light;
      const tones = pal.stoneTones;

      // Pre-build 3 jagged fracture lines across the capsule face
      const cracks = [];
      for (let c = 0; c < 3; c++) {
        const sx = (c - 1) * (m.hw * 0.48);
        const sy = -m.hh * 0.85;
        const pts = [{ x: sx, y: sy }];
        const segs = 4;
        for (let k = 1; k <= segs; k++) {
          const u = k / segs;
          pts.push({
            x: sx + (Math.random() - 0.5) * 14,
            y: sy + u * (m.h * 0.88),
          });
        }
        cracks.push(pts);
      }

      fractureBlocks.push({
        x,
        y,
        label,
        m,
        cracks,
        startMs: t0,
        duration: crackDuration,
      });

      spawnDustPuffs(x, y, 10, delayMs + crackDuration - 40);

      // Spawn 13 chunky bevelled stone pebbles that tumble downward under gravity
      const pebbleCount = 13;
      const releaseMs = t0 + crackDuration - 20;
      for (let i = 0; i < pebbleCount; i++) {
        const spreadX = ((i / (pebbleCount - 1)) - 0.5) * (m.w * 0.78);
        const spreadY = (Math.random() - 0.5) * (m.h * 0.55);
        const poly = [];
        const sides = 5 + (i % 2);
        const baseR = 4.2 + Math.random() * 4.6;
        for (let s = 0; s < sides; s++) {
          const a = (Math.PI * 2 * s) / sides + (Math.random() - 0.5) * 0.28;
          const rad = baseR * (0.72 + Math.random() * 0.38);
          poly.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
        }

        stonePebbles.push({
          x: x + spreadX,
          y: y + spreadY,
          vx: spreadX * 0.045 + (Math.random() - 0.5) * 1.9,
          vy: -(0.8 + Math.random() * 1.7),
          gravity: 0.24 + Math.random() * 0.06,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.16,
          poly,
          color: tones[i % tones.length],
          startMs: releaseMs + Math.random() * 45,
          life: 1,
          decay: 0.015 + Math.random() * 0.008,
          bounced: false,
        });
      }

      crumbleStamps.push({
        x,
        y: y - m.hh - 8,
        vy: -0.28,
        text: `✕ ${label}`,
        startMs: t0 + 60,
        duration: 1050,
      });
    }

    function scheduleInkPulse(from, to, color = PIGMENTS.pine, delayMs = 0, speed = 0.028, radius = 4.6) {
      const tStart = nowMs() + delayMs;
      derivationPulses.push({
        from,
        to,
        color,
        startMs: tStart,
        progress: 0,
        speed,
        radius,
      });
      activeEdgeAccents.set(`${from}->${to}`, {
        startMs: tStart,
        endMs: tStart + Math.round((1 / speed) * 17) + 420,
        color,
      });
    }

    function formatRhsCompact(rhs, varSet) {
      if (!rhs || rhs.length === 0 || (rhs.length === 1 && rhs[0] === 'ε')) {
        return 'ε';
      }
      const mapped = rhs.map((sym) => {
        if (varSet.has(sym)) return formatVarLabel(sym);
        return stripQuotesClean(sym);
      });
      const needsSpace = mapped.some((tok) => Array.from(tok).length > 1);
      return mapped.join(needsSpace ? ' ' : '');
    }

    function formatRhsFull(rhs, varSet) {
      if (!rhs || rhs.length === 0 || (rhs.length === 1 && rhs[0] === 'ε')) {
        return 'ε';
      }
      const mapped = rhs.map((sym) => (varSet.has(sym) ? formatVarLabel(sym) : String(sym)));
      return mapped.join(' ');
    }

    /**
     * Checks whether all productions of `lhs` already conform to CNF (`A -> B C`, `A -> a`, or `S0 -> ε`).
     */
    function isVarProductionsCNF(lhs, rhsList, varSet, startSym) {
      if (!rhsList || rhsList.length === 0) return false;
      for (let i = 0; i < rhsList.length; i++) {
        const rhs = rhsList[i];
        if (rhs.length === 1) {
          const tok = rhs[0];
          if (tok === 'ε') {
            if (lhs !== startSym) return false;
          } else if (varSet.has(tok)) {
            return false; // unit rule
          }
        } else if (rhs.length === 2) {
          if (!varSet.has(rhs[0]) || !varSet.has(rhs[1])) return false;
        } else {
          return false;
        }
      }
      return true;
    }

    /**
     * Builds variable nodes and grouped directed production edges from `stepObj`.
     */
    function buildGraphFromStep(stepObj) {
      const grammar = (stepObj && stepObj.grammar) || {
        start: '',
        variables: [],
        terminals: [],
        productions: [],
      };
      const meta = (stepObj && stepObj.meta) || {};
      const vars = Array.isArray(grammar.variables) ? grammar.variables : [];
      const prods = Array.isArray(grammar.productions) ? grammar.productions : [];
      const varSet = new Set(vars);

      const nullableSet = new Set(meta.nullable || []);
      const deadSet = new Set(meta.deadVars || []);
      const unreachSet = new Set(meta.unreachableVars || []);
      const newHelperSet = new Set(meta.newHelpers || []);

      const prodsByLhs = new Map();
      vars.forEach((v) => prodsByLhs.set(v, []));
      prods.forEach((p) => {
        if (!p || !varSet.has(p.lhs)) return;
        const rhs = Array.isArray(p.rhs) ? p.rhs : [];
        prodsByLhs.get(p.lhs).push(rhs);
      });

      const edgeMap = new Map();
      const selfLoopSet = new Set();
      const termTokensByVar = new Map();
      const parentVarsOf = new Map();

      vars.forEach((lhs) => {
        const rhsList = prodsByLhs.get(lhs) || [];
        const termOnlyLabels = [];

        rhsList.forEach((rhs) => {
          const isEps = rhs.length === 0 || (rhs.length === 1 && rhs[0] === 'ε');
          const varsInRhs = rhs.filter((sym) => varSet.has(sym));

          if (isEps) {
            if (!termOnlyLabels.includes('ε')) termOnlyLabels.push('ε');
            return;
          }

          if (varsInRhs.length === 0) {
            const tStr = rhs.map(stripQuotesClean).join(' ');
            if (tStr && !termOnlyLabels.includes(tStr)) termOnlyLabels.push(tStr);
            return;
          }

          const isUnit = rhs.length === 1 && varsInRhs.length === 1;
          const isBinary = rhs.length === 2 && varsInRhs.length === 2;
          const compactRhs = formatRhsCompact(rhs, varSet);

          const seenTargets = new Set();
          varsInRhs.forEach((targetVar) => {
            if (seenTargets.has(targetVar)) return;
            seenTargets.add(targetVar);

            if (lhs === targetVar) selfLoopSet.add(lhs);
            if (lhs !== targetVar) {
              if (!parentVarsOf.has(targetVar)) parentVarsOf.set(targetVar, new Set());
              parentVarsOf.get(targetVar).add(lhs);
            }

            const eKey = `${lhs}->${targetVar}`;
            let entry = edgeMap.get(eKey);
            if (!entry) {
              entry = {
                key: eKey,
                from: lhs,
                to: targetVar,
                isLoop: lhs === targetVar,
                hasUnit: false,
                hasBinary: false,
                rhsLabels: [],
              };
              edgeMap.set(eKey, entry);
            }
            if (isUnit) entry.hasUnit = true;
            if (isBinary) entry.hasBinary = true;
            if (!entry.rhsLabels.includes(compactRhs)) entry.rhsLabels.push(compactRhs);
          });
        });

        termTokensByVar.set(lhs, termOnlyLabels);
      });

      const nextEdges = Array.from(edgeMap.values()).map((e) => ({
        ...e,
        shortLabel: truncateStr(e.rhsLabels[0] || formatVarLabel(e.to), 14),
      }));

      const nextNodes = vars.map((v) => {
        const rhsList = prodsByLhs.get(v) || [];
        const termList = termTokensByVar.get(v) || [];
        const hasEpsRule = termList.includes('ε');
        const nonEpsTermCount = termList.filter((t) => t !== 'ε').length;
        const cnfValid = isVarProductionsCNF(v, rhsList, varSet, grammar.start);

        // Clean formatted rule lines for node hover tooltip
        const formattedAlts = rhsList.map((rhs) => formatRhsFull(rhs, varSet));
        const ruleSummaryLines = [];
        if (formattedAlts.length === 0) {
          ruleSummaryLines.push(`${formatVarLabel(v)} → ∅`);
        } else {
          let curLine = `${formatVarLabel(v)} → ${formattedAlts[0]}`;
          for (let i = 1; i < formattedAlts.length; i++) {
            const alt = formattedAlts[i];
            if (curLine.length + alt.length + 3 <= 44) {
              curLine += ` | ${alt}`;
            } else {
              ruleSummaryLines.push(curLine);
              curLine = `   | ${alt}`;
            }
          }
          ruleSummaryLines.push(curLine);
        }

        const cached = posCache.get(v);
        return {
          id: v,
          label: formatVarLabel(v),
          isStart: v === grammar.start,
          isNullable: nullableSet.has(v) || hasEpsRule,
          hasEpsRule,
          nonEpsTermCount,
          isCNFValid: cnfValid,
          isDead: deadSet.has(v),
          isUnreachable: unreachSet.has(v),
          isTermHelper: isTermHelperVar(v),
          isBinHelper: isBinHelperVar(v),
          isHelper: isHelperVar(v),
          isNewHelper: newHelperSet.has(v),
          hasSelfLoop: selfLoopSet.has(v),
          termTokens: termList,
          ruleLines: ruleSummaryLines.slice(0, 5),
          parents: Array.from(parentVarsOf.get(v) || []),
          x: cached ? cached.x : width * 0.5,
          y: cached ? cached.y : height * 0.5,
          tx: cached ? cached.tx : width * 0.5,
          ty: cached ? cached.ty : height * 0.5,
          pinned: cached ? Boolean(cached.pinned) : false,
          hadPrevPos: Boolean(cached),
        };
      });

      return { nextNodes, nextEdges };
    }

    /**
     * Two-Ring Architectural Blueprint Layout (Core inner ring + Helper outer ring)
     * followed by 50 passes of collision-free capsule repulsion clamped inside canvas padding.
     */
    function computeLayout(forceReset = false) {
      if (nodes.length === 0) return;

      const padLeft = 36;
      const padRight = 32;
      const padTop = 34;
      const padBottom = 32;

      const safeW = Math.max(160, width - padLeft - padRight);
      const safeH = Math.max(160, height - padTop - padBottom);
      const cx = padLeft + safeW * 0.5;
      const cy = padTop + safeH * 0.51;

      const metricsByNode = new Map();
      nodes.forEach((nd) => {
        metricsByNode.set(nd.id, getNodeMetrics(nd));
        if (forceReset) nd.pinned = false;
      });

      const coreNodes = nodes.filter((n) => !n.isHelper);
      const helperNodes = nodes.filter((n) => n.isHelper);

      // Anchor Start keystone at top (-PI/2) for clear top-down architectural reading
      coreNodes.sort((a, b) => {
        if (a.isStart !== b.isStart) return a.isStart ? -1 : 1;
        return 0;
      });

      const hasHelpers = helperNodes.length > 0;
      const coreAngleMap = new Map();

      if (coreNodes.length === 1 && !hasHelpers) {
        const single = coreNodes[0];
        coreAngleMap.set(single.id, -Math.PI * 0.5);
        if (!single.pinned) {
          single.tx = cx;
          single.ty = cy + (single.hasSelfLoop ? 14 : 0);
        }
      } else if (coreNodes.length > 0) {
        const rxInner = hasHelpers
          ? Math.min(safeW * 0.24, 138)
          : Math.min(safeW * 0.32, 185);
        const ryInner = hasHelpers
          ? Math.min(safeH * 0.23, 128)
          : Math.min(safeH * 0.31, 165);

        const startAngle = -Math.PI * 0.5;
        coreNodes.forEach((nd, idx) => {
          const ang =
            coreNodes.length === 1
              ? startAngle
              : startAngle + (Math.PI * 2 * idx) / coreNodes.length;
          coreAngleMap.set(nd.id, ang);
          if (!nd.pinned) {
            nd.tx = coreNodes.length === 1 ? cx : cx + Math.cos(ang) * rxInner;
            nd.ty = coreNodes.length === 1 ? cy : cy + Math.sin(ang) * ryInner;
          }
        });
      }

      if (hasHelpers) {
        const rxOuter = Math.min(safeW * 0.41, 236);
        const ryOuter = Math.min(safeH * 0.39, 212);

        const helperDesiredAng = new Map();
        helperNodes.forEach((hn, i) => {
          let sumSin = 0;
          let sumCos = 0;
          let found = 0;
          hn.parents.forEach((pid) => {
            if (coreAngleMap.has(pid)) {
              const pa = coreAngleMap.get(pid);
              sumCos += Math.cos(pa);
              sumSin += Math.sin(pa);
              found++;
            } else {
              const pNode = nodeMap.get(pid);
              if (pNode) {
                const pa = Math.atan2(pNode.ty - cy, pNode.tx - cx);
                sumCos += Math.cos(pa);
                sumSin += Math.sin(pa);
                found++;
              }
            }
          });
          const baseAng =
            found > 0
              ? Math.atan2(sumSin, sumCos)
              : -Math.PI * 0.5 + (Math.PI * 2 * i) / helperNodes.length;
          helperDesiredAng.set(hn.id, baseAng + i * 0.001);
        });

        const sortedHelpers = helperNodes
          .slice()
          .sort((a, b) => helperDesiredAng.get(a.id) - helperDesiredAng.get(b.id));

        const baseOffset =
          sortedHelpers.length > 0 ? helperDesiredAng.get(sortedHelpers[0].id) : -Math.PI * 0.5;

        sortedHelpers.forEach((hn, idx) => {
          const evenAng = baseOffset + (Math.PI * 2 * idx) / sortedHelpers.length;
          const desired = helperDesiredAng.get(hn.id);
          const ang = Math.atan2(
            Math.sin(evenAng) * 0.72 + Math.sin(desired) * 0.28,
            Math.cos(evenAng) * 0.72 + Math.cos(desired) * 0.28
          );
          if (!hn.pinned) {
            hn.tx = cx + Math.cos(ang) * rxOuter;
            hn.ty = cy + Math.sin(ang) * ryOuter;
          }
        });
      }

      function clampTarget(nd) {
        const m = metricsByNode.get(nd.id);
        const startExtraLeft = nd.isStart ? 20 : 0;
        const leftBound = padLeft + startExtraLeft + m.hw;
        const rightBound = width - padRight - m.hw;
        const topLoopExtra = nd.hasSelfLoop ? 42 : 0;
        const topBound = padTop + topLoopExtra + m.hh;
        const bottomBound = height - padBottom - m.hh;

        if (leftBound <= rightBound) {
          nd.tx = Math.max(leftBound, Math.min(rightBound, nd.tx));
        } else {
          nd.tx = width * 0.5;
        }
        if (topBound <= bottomBound) {
          nd.ty = Math.max(topBound, Math.min(bottomBound, nd.ty));
        } else {
          nd.ty = height * 0.5;
        }
      }

      nodes.forEach(clampTarget);

      // 50-pass collision-free capsule bounding-box repulsion
      const PASSES = 50;
      const gapX = nodes.length > 10 ? 16 : 24;
      const gapY = nodes.length > 10 ? 16 : 22;

      for (let pass = 0; pass < PASSES; pass++) {
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            const ma = metricsByNode.get(a.id);
            const mb = metricsByNode.get(b.id);

            const minDX = ma.hw + mb.hw + gapX;
            const minDY = ma.hh + mb.hh + gapY;

            let dx = b.tx - a.tx;
            let dy = b.ty - a.ty;
            if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
              const jitterAng = ((i * 7 + j * 13) % 12) * ((Math.PI * 2) / 12);
              dx = Math.cos(jitterAng);
              dy = Math.sin(jitterAng);
            }

            const overlapX = minDX - Math.abs(dx);
            const overlapY = minDY - Math.abs(dy);

            if (overlapX > 0 && overlapY > 0) {
              let pushX = 0;
              let pushY = 0;
              if (overlapX / minDX < overlapY / minDY) {
                pushX = (dx >= 0 ? 1 : -1) * overlapX * 0.62;
                pushY = (dy >= 0 ? 1 : -1) * overlapY * 0.18;
              } else {
                pushX = (dx >= 0 ? 1 : -1) * overlapX * 0.18;
                pushY = (dy >= 0 ? 1 : -1) * overlapY * 0.62;
              }

              if (a.pinned && !b.pinned) {
                b.tx += pushX * 1.45;
                b.ty += pushY * 1.45;
              } else if (!a.pinned && b.pinned) {
                a.tx -= pushX * 1.45;
                a.ty -= pushY * 1.45;
              } else if (!a.pinned && !b.pinned) {
                a.tx -= pushX * 0.55;
                a.ty -= pushY * 0.55;
                b.tx += pushX * 0.55;
                b.ty += pushY * 0.55;
              }
            }
          }
        }
        nodes.forEach((nd) => {
          if (!nd.pinned) clampTarget(nd);
        });
      }

      nodes.forEach((nd) => {
        if (!nd.hadPrevPos || forceReset) {
          if (!forceReset && nd.isNewHelper && nd.parents.length > 0) {
            const p0 = posCache.get(nd.parents[0]) || nodeMap.get(nd.parents[0]);
            if (p0) {
              nd.x = p0.x * 0.35 + nd.tx * 0.65;
              nd.y = p0.y * 0.35 + nd.ty * 0.65;
            } else {
              nd.x = nd.tx;
              nd.y = nd.ty;
            }
          } else {
            nd.x = nd.tx;
            nd.y = nd.ty;
          }
          nd.hadPrevPos = true;
        }
        posCache.set(nd.id, {
          x: nd.x,
          y: nd.y,
          tx: nd.tx,
          ty: nd.ty,
          pinned: nd.pinned,
        });
      });
    }

    /**
     * Triggers tactile 60fps step transition animations comparing `prevStepObj` -> `stepObj`.
     */
    function triggerStepAnimations(stepObj, prevStepObj, prevPosSnapshot) {
      if (!stepObj) return;
      const key = String(stepObj.key || '');
      const meta = stepObj.meta || {};
      const t0 = nowMs();

      // Highlight newly transformed edges briefly (max 3 crisp pills fading cleanly)
      if (prevStepObj && prevStepObj.grammar) {
        const prevVars = new Set(prevStepObj.grammar.variables || []);
        const prevEdgeKeys = new Set();
        (prevStepObj.grammar.productions || []).forEach((p) => {
          if (!p || !prevVars.has(p.lhs) || !Array.isArray(p.rhs)) return;
          p.rhs.forEach((sym) => {
            if (prevVars.has(sym)) prevEdgeKeys.add(`${p.lhs}->${sym}`);
          });
        });

        let briefCount = 0;
        edges.forEach((ed) => {
          if (!prevEdgeKeys.has(ed.key) && briefCount < 3) {
            briefCount++;
            const accentCol = isHelperVar(ed.to)
              ? PIGMENTS.cobalt
              : key.startsWith('eps')
                ? PIGMENTS.ochre
                : PIGMENTS.pine;
            edgeBriefPills.set(ed.key, {
              text: ed.shortLabel,
              startMs: t0 + briefCount * 60,
              endMs: t0 + 1480 + briefCount * 60,
              color: accentCol,
            });
            activeEdgeAccents.set(ed.key, {
              startMs: t0,
              endMs: t0 + 1600,
              color: accentCol,
            });
          }
        });
      }

      // 1. EPSILON ELIMINATION: warm ochre concentric ripples + rising ε motes dissolving gently
      if (key === 'epsilon' || key.startsWith('eps')) {
        const nullables = Array.isArray(meta.nullable) ? meta.nullable : [];
        nullables.forEach((v, idx) => {
          const nd = nodeMap.get(v);
          if (!nd) return;
          const delay = idx * 80;
          spawnRipple(nd.tx, nd.ty, PIGMENTS.ochre, 18, 56, delay, 820);
          spawnRipple(nd.tx, nd.ty, PIGMENTS.ochre, 14, 42, delay + 180, 760);
          for (let k = 0; k < 4; k++) {
            spawnEpsMote(nd.tx, nd.ty, delay + k * 145);
          }
          activeNodeAccents.set(v, {
            startMs: t0 + delay,
            endMs: t0 + delay + 2100,
            color: PIGMENTS.ochre,
          });
        });
      }

      // 2. UNIT RULE ELIMINATION: slate-cobalt arc bridges sliding smoothly along unitPairs
      if (key === 'unit' || key.startsWith('unit')) {
        const rawPairs = Array.isArray(meta.unitPairs) ? meta.unitPairs : [];
        const nonTrivial = rawPairs.filter(
          (pair) => Array.isArray(pair) && pair.length >= 2 && pair[0] !== pair[1]
        );
        if (nonTrivial.length === 0 && prevStepObj && prevStepObj.grammar) {
          const pvSet = new Set(prevStepObj.grammar.variables || []);
          (prevStepObj.grammar.productions || []).forEach((p) => {
            if (p && Array.isArray(p.rhs) && p.rhs.length === 1 && pvSet.has(p.rhs[0]) && p.lhs !== p.rhs[0]) {
              nonTrivial.push([p.lhs, p.rhs[0]]);
            }
          });
        }

        nonTrivial.forEach(([fromVar, toVar], idx) => {
          const nFrom = nodeMap.get(fromVar);
          const nTo = nodeMap.get(toVar);
          if (!nFrom || !nTo) return;
          const delay = idx * 95;
          unitBridges.push({
            from: fromVar,
            to: toVar,
            startMs: t0 + delay,
            slideDuration: 540,
            holdDuration: 2200,
          });
          spawnRipple(nFrom.tx, nFrom.ty, PIGMENTS.cobalt, 16, 46, delay, 680);
          scheduleInkPulse(toVar, fromVar, PIGMENTS.cobalt, delay + 260, 0.026, 4.4);
          activeNodeAccents.set(fromVar, {
            startMs: t0 + delay,
            endMs: t0 + delay + 2000,
            color: PIGMENTS.cobalt,
          });
        });
      }

      // 3. USELESS SYMBOL ELIMINATION: terracotta stone blocks crack & tumble with gravity + dust puffs
      if (key === 'useless' || key.startsWith('useless')) {
        const currSet = new Set((stepObj.grammar && stepObj.grammar.variables) || []);
        const prevVars = (prevStepObj && prevStepObj.grammar && prevStepObj.grammar.variables) || [];
        const eliminated = [];
        const addElim = (v) => {
          if (v && !currSet.has(v) && !eliminated.includes(v)) eliminated.push(v);
        };
        prevVars.forEach(addElim);
        (meta.deadVars || []).forEach(addElim);
        (meta.unreachableVars || []).forEach(addElim);

        eliminated.forEach((v, idx) => {
          const snap = prevPosSnapshot && prevPosSnapshot.get(v);
          let vx;
          let vy;
          if (snap) {
            vx = snap.x;
            vy = snap.y;
          } else {
            const ang = -Math.PI * 0.25 + idx * 0.72;
            vx = width * 0.5 + Math.cos(ang) * Math.min(width * 0.3, 150);
            vy = height * 0.48 + Math.sin(ang) * Math.min(height * 0.28, 110);
          }
          const label = formatVarLabel(v);
          const fakeMetrics = getNodeMetrics({ label });
          spawnTerracottaStoneCrumble(vx, vy, label, fakeMetrics, idx * 75);
        });
      }

      // 4. TERMINAL WRAPPING / BINARY SPLIT / S0 WRAP: crisp cubic-bezier spring scale-in
      if (
        key === 'term' ||
        key === 'bin' ||
        key === 'start' ||
        key.startsWith('term') ||
        key.startsWith('bin')
      ) {
        const prevSet = new Set(
          (prevStepObj && prevStepObj.grammar && prevStepObj.grammar.variables) || []
        );
        const spawned = new Set(meta.newHelpers || []);
        if (prevStepObj) {
          nodes.forEach((nd) => {
            if (!prevSet.has(nd.id)) spawned.add(nd.id);
          });
        }

        let idx = 0;
        spawned.forEach((hVar) => {
          const nd = nodeMap.get(hVar);
          if (!nd) return;
          const delay = Math.min(520, idx * 55);
          const pigment = nd.isStart ? PIGMENTS.pine : PIGMENTS.cobalt;

          nodeSprings.set(hVar, {
            startMs: t0 + delay,
            duration: 520,
            mode: 'spawn',
          });
          spawnRipple(nd.tx, nd.ty, pigment, 14, 46, delay + 70, 640);
          activeNodeAccents.set(hVar, {
            startMs: t0 + delay,
            endMs: t0 + delay + 1850,
            color: pigment,
          });

          if (nd.parents.length > 0) {
            nd.parents.forEach((pVar) => {
              scheduleInkPulse(pVar, hVar, pigment, delay + 40, 0.032, 4.2);
            });
          } else {
            edges.forEach((ed) => {
              if (ed.from === hVar) {
                scheduleInkPulse(hVar, ed.to, PIGMENTS.pine, delay + 40, 0.032, 4.4);
              }
            });
          }
          idx++;
        });
      }
    }

    /**
     * Computes Bezier curve geometry and midpoint coordinates for directed edge `ed`.
     */
    function getEdgeGeometry(ed, metricsMap) {
      const s1 = nodeMap.get(ed.from);
      const s2 = nodeMap.get(ed.to);
      if (!s1 || !s2) return null;
      const m1 = metricsMap.get(s1.id);
      const m2 = metricsMap.get(s2.id);

      if (ed.isLoop) {
        const sx = s1.x - 11;
        const sy = s1.y - m1.hh - 2;
        const ex = s1.x + 11;
        const ey = s1.y - m1.hh - 4;
        const cy = s1.y - m1.hh - 40;
        const cx1 = s1.x - 28;
        const cx2 = s1.x + 28;
        return {
          isLoop: true,
          sx,
          sy,
          cx1,
          cy1: cy,
          cx2,
          cy2: cy,
          ex,
          ey,
          pillX: s1.x,
          pillY: cy + 8,
          endAngle: Math.atan2(ey - cy, ex - cx2),
          sample(u) {
            const v = 1 - u;
            return {
              x:
                v * v * v * sx +
                3 * v * v * u * cx1 +
                3 * v * u * u * cx2 +
                u * u * u * ex,
              y:
                v * v * v * sy +
                3 * v * v * u * cy +
                3 * v * u * u * cy +
                u * u * u * ey,
            };
          },
        };
      }

      const hasReverse = pairSet.has(`${ed.to}->${ed.from}`);
      const dx = s2.x - s1.x;
      const dy = s2.y - s1.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const curveOffset = hasReverse ? 28 : dist > 190 ? 18 : 10;
      const ctrlX = (s1.x + s2.x) * 0.5 + nx * curveOffset;
      const ctrlY = (s1.y + s2.y) * 0.5 + ny * curveOffset;

      const startPt = intersectCapsule(s1.x, s1.y, ctrlX, ctrlY, m1, 3);
      const endPt = intersectCapsule(s2.x, s2.y, ctrlX, ctrlY, m2, 6);

      const uPill = 0.42;
      const vPill = 1 - uPill;
      const px =
        vPill * vPill * startPt.x + 2 * vPill * uPill * ctrlX + uPill * uPill * endPt.x;
      const py =
        vPill * vPill * startPt.y + 2 * vPill * uPill * ctrlY + uPill * uPill * endPt.y;
      const endAngle = Math.atan2(endPt.y - ctrlY, endPt.x - ctrlX);

      return {
        isLoop: false,
        sx: startPt.x,
        sy: startPt.y,
        cx: ctrlX,
        cy: ctrlY,
        ex: endPt.x,
        ey: endPt.y,
        pillX: px,
        pillY: py,
        endAngle,
        sample(u) {
          const v = 1 - u;
          return {
            x: v * v * startPt.x + 2 * v * u * ctrlX + u * u * endPt.x,
            y: v * v * startPt.y + 2 * v * u * ctrlY + u * u * endPt.y,
          };
        },
      };
    }

    function drawArrowHead(x, y, angle, color, size = 7.6) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(1.5, 0);
      ctx.lineTo(-size, -size * 0.52);
      ctx.lineTo(-size * 0.72, 0);
      ctx.lineTo(-size, size * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /**
     * Resolves each node's Warm Editorial border pigment & card fill.
     */
    function getNodeVisualStyle(nd, pal) {
      if (nd.isDead || nd.isUnreachable) {
        return {
          border: PIGMENTS.terracotta,
          fill: pal.cardUseless,
          roleLabel: nd.isDead ? 'Vô sinh' : 'Bất khả đạt',
          dashed: nd.isUnreachable,
        };
      }
      const stepKey = String((currentStep && currentStep.key) || '');
      if (nd.isNullable && (stepKey === 'epsilon' || stepKey.startsWith('eps') || nd.hasEpsRule)) {
        return {
          border: PIGMENTS.ochre,
          fill: pal.cardNullable,
          roleLabel: 'Nullable ε',
          dashed: false,
        };
      }
      if (nd.isStart) {
        return {
          border: PIGMENTS.pine,
          fill: pal.card,
          roleLabel: 'Khởi đầu',
          dashed: false,
        };
      }
      if (nd.isHelper) {
        return {
          border: PIGMENTS.cobalt,
          fill: pal.cardHelper,
          roleLabel: nd.isTermHelper ? 'Biến phụ kết thúc' : 'Biến phụ nhị phân',
          dashed: false,
        };
      }
      if (stepKey === 'bin' || nd.isCNFValid) {
        return {
          border: PIGMENTS.pine,
          fill: pal.card,
          roleLabel: 'Đạt chuẩn CNF',
          dashed: false,
        };
      }
      return {
        border: pal.ink,
        fill: pal.card,
        roleLabel: 'Biến ngữ pháp',
        dashed: false,
      };
    }

    /**
     * Renders the clean Warm Editorial floating rule tooltip ONLY when hovering/selecting a node.
     */
    function renderNodeTooltip(focusNode, metricsMap, pal) {
      if (!focusNode) return;
      const m = metricsMap.get(focusNode.id);
      const style = getNodeVisualStyle(focusNode, pal);
      const headerText = `${focusNode.label} · ${style.roleLabel}`;
      const lines = focusNode.ruleLines || [];

      ctx.font = TOOLTIP_HEADER_FONT;
      let maxW = ctx.measureText(headerText).width;
      ctx.font = TOOLTIP_RULE_FONT;
      lines.forEach((ln) => {
        maxW = Math.max(maxW, ctx.measureText(truncateStr(ln, 48)).width);
      });

      const padX = 12;
      const padY = 9;
      const lineH = 16;
      const boxW = Math.min(width - 20, Math.ceil(maxW + padX * 2 + 4));
      const boxH = padY * 2 + 18 + lines.length * lineH;

      let bx = focusNode.x - boxW * 0.5;
      let by =
        focusNode.y > height * 0.48
          ? focusNode.y - m.hh - boxH - (focusNode.hasSelfLoop ? 48 : 12)
          : focusNode.y + m.hh + 12;

      bx = Math.max(10, Math.min(width - boxW - 10, bx));
      by = Math.max(10, Math.min(height - boxH - 10, by));

      ctx.save();
      // Tactile offset drop shadow (zero blur!)
      ctx.fillStyle = pal.tooltipShadow;
      drawRoundRect(bx, by + 3, boxW, boxH, 10);
      ctx.fill();

      ctx.fillStyle = pal.tooltipBg;
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.75;
      drawRoundRect(bx, by, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = TOOLTIP_HEADER_FONT;
      ctx.fillStyle = style.border;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(headerText, bx + padX, by + padY);

      ctx.font = TOOLTIP_RULE_FONT;
      ctx.fillStyle = pal.ink;
      lines.forEach((ln, idx) => {
        ctx.fillText(truncateStr(ln, 48), bx + padX, by + padY + 18 + idx * lineH);
      });
      ctx.restore();
    }

    /**
     * Draws architectural blueprint background: warm paper + 24px dot/hairline grid.
     */
    function renderBlueprintPaper(pal) {
      ctx.fillStyle = pal.paper;
      ctx.fillRect(0, 0, width, height);

      const step = 24;
      const majorEvery = 4; // 96px architectural drafting squares

      // Subtle major 96px hairlines
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      for (let gx = step * 2; gx < width; gx += step * majorEvery) {
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, height);
      }
      for (let gy = step * 2; gy < height; gy += step * majorEvery) {
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(width, gy + 0.5);
      }
      ctx.stroke();

      // Crisp 24px architectural dot grid
      ctx.fillStyle = pal.gridMajor;
      for (let gx = step; gx < width; gx += step) {
        for (let gy = step; gy < height; gy += step) {
          ctx.fillRect(gx - 0.75, gy - 0.75, 1.5, 1.5);
        }
      }

      // Delicate inner blueprint border hairline with corner ticks
      const inset = 10.5;
      if (width > 120 && height > 120) {
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
      }
    }

    function getNodeSpringScale(nd, now) {
      const sp = nodeSprings.get(nd.id);
      if (!sp) return 1;
      const age = now - sp.startMs;
      if (age < 0) return sp.mode === 'spawn' ? 0.01 : 1;
      if (age >= sp.duration) {
        nodeSprings.delete(nd.id);
        return 1;
      }
      const u = age / sp.duration;
      if (sp.mode === 'spawn') {
        return Math.max(0.01, springOvershoot(u));
      }
      // Subtle tactile derivation bounce: 1 -> 1.08 -> 1
      return 1 + Math.sin(u * Math.PI) * 0.085;
    }

    function renderFrame(ts) {
      if (destroyed) return;
      const now = ts || nowMs();
      clock = now * 0.001;
      const pal = THEMES[theme] || THEMES.light;
      const stepKey = String((currentStep && currentStep.key) || '');

      // Smoothly interpolate node positions toward target layout coordinates
      nodes.forEach((nd) => {
        if (draggingNode !== nd) {
          const dx = nd.tx - nd.x;
          const dy = nd.ty - nd.y;
          if (Math.abs(dx) > 0.12 || Math.abs(dy) > 0.12) {
            nd.x += dx * 0.18;
            nd.y += dy * 0.18;
          } else {
            nd.x = nd.tx;
            nd.y = nd.ty;
          }
          const c = posCache.get(nd.id);
          if (c) {
            c.x = nd.x;
            c.y = nd.y;
          }
        }
      });

      // Calm ambient flowing ink beads along edges (Mini-Metro cadence)
      if (edges.length > 0 && now - lastBeadSpawnMs > 620 && ambientBeads.length < 8) {
        lastBeadSpawnMs = now;
        const pick = edges[Math.floor(Math.random() * edges.length)];
        let beadColor = pal.muted;
        if (pick.hasUnit || isHelperVar(pick.to) || isHelperVar(pick.from)) {
          beadColor = PIGMENTS.cobalt;
        } else if (stepKey === 'bin') {
          beadColor = PIGMENTS.pine;
        }
        ambientBeads.push({
          edgeKey: pick.key,
          progress: 0,
          speed: 0.0046 + Math.random() * 0.0028,
          color: beadColor,
        });
      }

      // Calm ambient rising ε wind motes when viewing 'epsilon' step
      if (
        (stepKey === 'epsilon' || stepKey.startsWith('eps')) &&
        now - lastAmbientEpsMs > 1050 &&
        epsMotes.length < 8
      ) {
        lastAmbientEpsMs = now;
        const nullables = (currentStep && currentStep.meta && currentStep.meta.nullable) || [];
        if (nullables.length > 0) {
          const pickVar = nullables[Math.floor(Math.random() * nullables.length)];
          const nd = nodeMap.get(pickVar);
          if (nd) spawnEpsMote(nd.x, nd.y, 0);
        }
      }

      // Gentle cobalt ink bead sliding across active unit bridges
      if (
        (stepKey === 'unit' || stepKey.startsWith('unit')) &&
        unitBridges.length > 0 &&
        now - lastUnitBeadMs > 780
      ) {
        lastUnitBeadMs = now;
        const ub = unitBridges[Math.floor(Math.random() * unitBridges.length)];
        if (ub) {
          scheduleInkPulse(ub.to, ub.from, PIGMENTS.cobalt, 0, 0.022, 3.6);
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 0. WARM ARCHITECTURAL BLUEPRINT PAPER & 24PX GRID
      renderBlueprintPaper(pal);

      // Faint drafted compass orbit guide rings
      const hasHelpersNow = nodes.some((n) => n.isHelper);
      if (nodes.length > 1) {
        ctx.save();
        ctx.strokeStyle = pal.orbitGuide;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.ellipse(
          width * 0.5,
          height * 0.51,
          Math.min(width * (hasHelpersNow ? 0.22 : 0.30), 175),
          Math.min(height * (hasHelpersNow ? 0.22 : 0.29), 155),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        if (hasHelpersNow) {
          ctx.beginPath();
          ctx.ellipse(
            width * 0.5,
            height * 0.51,
            Math.min(width * 0.38, 228),
            Math.min(height * 0.37, 205),
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      const metricsMap = new Map();
      nodes.forEach((nd) => metricsMap.set(nd.id, getNodeMetrics(nd)));

      const edgeGeomMap = new Map();
      edges.forEach((ed) => {
        const g = getEdgeGeometry(ed, metricsMap);
        if (g) edgeGeomMap.set(ed.key, g);
      });

      const focusVar = hoveredVar || selectedVar;

      // 1. SLATE COBALT UNIT ARC BRIDGES (`unit` step)
      for (let i = unitBridges.length - 1; i >= 0; i--) {
        const ub = unitBridges[i];
        const age = now - ub.startMs;
        if (age < 0) continue;
        const nFrom = nodeMap.get(ub.from);
        const nTo = nodeMap.get(ub.to);
        if (!nFrom || !nTo) {
          unitBridges.splice(i, 1);
          continue;
        }

        const slideU = easeOutCubic(Math.min(1, age / ub.slideDuration));
        const settleAlpha =
          age <= ub.holdDuration
            ? 0.78
            : Math.max(0.24, 0.78 - ((age - ub.holdDuration) / 900) * 0.54);

        const dx = nTo.x - nFrom.x;
        const dy = nTo.y - nFrom.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const ctrlX = (nFrom.x + nTo.x) * 0.5 + nx * 30;
        const ctrlY = (nFrom.y + nTo.y) * 0.5 + ny * 30;

        ctx.save();
        ctx.globalAlpha = settleAlpha * (focusVar ? 0.35 : 1);
        ctx.strokeStyle = PIGMENTS.cobalt;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        const samples = 24;
        const maxStep = Math.max(1, Math.round(samples * slideU));
        for (let s = 0; s <= maxStep; s++) {
          const u = s / samples;
          const v = 1 - u;
          const px = v * v * nFrom.x + 2 * v * u * ctrlX + u * u * nTo.x;
          const py = v * v * nFrom.y + 2 * v * u * ctrlY + u * u * nTo.y;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Tiny bridge keystone midpoint tick
        if (slideU > 0.55) {
          const mx = 0.25 * nFrom.x + 0.5 * ctrlX + 0.25 * nTo.x;
          const my = 0.25 * nFrom.y + 0.5 * ctrlY + 0.25 * nTo.y;
          ctx.fillStyle = pal.card;
          ctx.strokeStyle = PIGMENTS.cobalt;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mx, my, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. CLEAN CURVED ARCHITECTURAL INK ARROWS (1.75px, NO edge text clutter!)
      edges.forEach((ed) => {
        const geom = edgeGeomMap.get(ed.key);
        if (!geom) return;

        const isOutFocus = Boolean(focusVar && ed.from === focusVar);
        const isInFocus = Boolean(focusVar && ed.to === focusVar);
        const isHighlighted = isOutFocus || isInFocus;
        const isDimmed = Boolean(focusVar && !isHighlighted);

        let edgeAccent = null;
        const acc = activeEdgeAccents.get(ed.key);
        if (acc) {
          if (now > acc.endMs) {
            activeEdgeAccents.delete(ed.key);
          } else if (now >= acc.startMs) {
            edgeAccent = acc.color;
          }
        }

        let strokeCol = pal.edgeBase;
        if (isOutFocus) {
          strokeCol = PIGMENTS.terracotta;
        } else if (isInFocus) {
          strokeCol = PIGMENTS.cobalt;
        } else if (edgeAccent) {
          strokeCol = edgeAccent;
        } else if (ed.hasUnit && !ed.hasBinary) {
          strokeCol = pal.edgeUnit;
        } else if (isHelperVar(ed.to) || isHelperVar(ed.from)) {
          strokeCol = pal.edgeHelper;
        } else if (stepKey === 'bin') {
          strokeCol = pal.edgeKeystone;
        }

        ctx.save();
        ctx.globalAlpha = isDimmed ? 0.16 : 1;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = isHighlighted || edgeAccent ? 2.35 : 1.75;
        if (ed.hasUnit && !ed.hasBinary) {
          ctx.setLineDash([5, 4]);
        }

        ctx.beginPath();
        if (geom.isLoop) {
          ctx.moveTo(geom.sx, geom.sy);
          ctx.bezierCurveTo(geom.cx1, geom.cy1, geom.cx2, geom.cy2, geom.ex, geom.ey);
        } else {
          ctx.moveTo(geom.sx, geom.sy);
          ctx.quadraticCurveTo(geom.cx, geom.cy, geom.ex, geom.ey);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        drawArrowHead(
          geom.ex,
          geom.ey,
          geom.endAngle,
          strokeCol,
          isHighlighted || edgeAccent ? 8.4 : 7.4
        );
        ctx.restore();

        // Brief pill ONLY on newly transformed edges (fades cleanly to zero!)
        const brief = edgeBriefPills.get(ed.key);
        if (brief && !focusVar) {
          if (now > brief.endMs) {
            edgeBriefPills.delete(ed.key);
          } else if (now >= brief.startMs) {
            const u = (now - brief.startMs) / (brief.endMs - brief.startMs);
            const alpha = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha * 0.94);
            ctx.font = BRIEF_PILL_FONT;
            const tw = ctx.measureText(brief.text).width;
            const bw = Math.ceil(tw + 12);
            const bh = 18;
            const bx = geom.pillX - bw * 0.5;
            const by = geom.pillY - bh * 0.5;

            ctx.fillStyle = pal.card;
            ctx.strokeStyle = brief.color;
            ctx.lineWidth = 1.25;
            drawRoundRect(bx, by, bw, bh, 9);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = brief.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(brief.text, geom.pillX, geom.pillY + 0.5);
            ctx.restore();
          }
        }
      });

      // 3. SUBTLE FLOWING INK BEADS (Zero blur!)
      for (let i = ambientBeads.length - 1; i >= 0; i--) {
        const b = ambientBeads[i];
        b.progress += b.speed;
        if (b.progress >= 1) {
          ambientBeads.splice(i, 1);
          continue;
        }
        const geom = edgeGeomMap.get(b.edgeKey);
        if (!geom) {
          ambientBeads.splice(i, 1);
          continue;
        }
        const pt = geom.sample(b.progress);
        const fade = Math.sin(b.progress * Math.PI);
        ctx.save();
        ctx.globalAlpha = fade * (focusVar ? 0.2 : 0.78);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. WARM TERRACOTTA / PINE DERIVATION INK PULSES
      for (let i = derivationPulses.length - 1; i >= 0; i--) {
        const p = derivationPulses[i];
        if (now < p.startMs) continue;
        p.progress += p.speed;
        if (p.progress >= 1) {
          const dst = nodeMap.get(p.to);
          if (dst) {
            spawnRipple(dst.x, dst.y, p.color, 15, 38, 0, 520);
          }
          derivationPulses.splice(i, 1);
          continue;
        }

        const geom = edgeGeomMap.get(`${p.from}->${p.to}`);
        let sampleFn = geom ? geom.sample : null;
        if (!sampleFn) {
          const s1 = nodeMap.get(p.from) || posCache.get(p.from);
          const s2 = nodeMap.get(p.to) || posCache.get(p.to);
          if (!s1 || !s2) {
            derivationPulses.splice(i, 1);
            continue;
          }
          sampleFn = (u) => ({
            x: s1.x + (s2.x - s1.x) * u,
            y: s1.y + (s2.y - s1.y) * u - Math.sin(u * Math.PI) * 18,
          });
        }

        // Tactile calligraphic ink droplet trail (zero neon shadowBlur!)
        for (let tail = 4; tail >= 0; tail--) {
          const u = Math.max(0, p.progress - tail * 0.036);
          const pt = sampleFn(u);
          ctx.save();
          ctx.globalAlpha = tail === 0 ? 1 : 0.42 / tail;
          const r = tail === 0 ? p.radius : Math.max(1.6, p.radius - tail * 0.75);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();

          if (tail === 0) {
            ctx.fillStyle = pal.card;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 5. CONCENTRIC COMPASS / WIND RIPPLES
      for (let i = ochreRipples.length - 1; i >= 0; i--) {
        const rp = ochreRipples[i];
        const age = now - rp.startMs;
        if (age < 0) continue;
        if (age >= rp.duration) {
          ochreRipples.splice(i, 1);
          continue;
        }
        const t = age / rp.duration;
        const rad = rp.startR + (rp.maxR - rp.startR) * easeOutCubic(t);
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.75;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = 1.8 * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 6. ARCHITECTURAL VARIABLE CARDS & CIRCLES
      nodes.forEach((nd) => {
        const m = metricsMap.get(nd.id);
        const style = getNodeVisualStyle(nd, pal);
        const isHovered = hoveredVar === nd.id;
        const isSelected = selectedVar === nd.id;
        const isDragged = draggingNode === nd;

        let accentCol = null;
        const acc = activeNodeAccents.get(nd.id);
        if (acc) {
          if (now > acc.endMs) {
            activeNodeAccents.delete(nd.id);
          } else if (now >= acc.startMs) {
            accentCol = acc.color;
          }
        }

        const isConnectedToFocus =
          focusVar &&
          (nd.id === focusVar ||
            pairSet.has(`${focusVar}->${nd.id}`) ||
            pairSet.has(`${nd.id}->${focusVar}`));
        const dimNode = Boolean(focusVar && !isConnectedToFocus);

        const scale = getNodeSpringScale(nd, now);
        const liftY = isDragged ? -2 : isHovered ? -1 : 0;
        const shadowOffsetY = isDragged ? 5 : 3;

        ctx.save();
        ctx.globalAlpha = dimNode ? 0.3 : 1;
        ctx.translate(nd.x, nd.y + liftY);
        if (scale !== 1) ctx.scale(scale, scale);

        // Minimalist geometric entry pointer for Start variable (no text!)
        if (nd.isStart) {
          const sx = -m.hw - 19;
          const ex = -m.hw - 5;
          ctx.save();
          ctx.strokeStyle = PIGMENTS.pine;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(ex, 0);
          ctx.stroke();
          drawArrowHead(ex, 0, 0, PIGMENTS.pine, 7.2);
          ctx.restore();
        }

        // Golden dashed wind ring around Nullable variables
        if (
          nd.isNullable &&
          (stepKey === 'epsilon' || stepKey.startsWith('eps') || nd.hasEpsRule)
        ) {
          const expand = 5 + Math.sin(clock * 2.8) * 1.8;
          ctx.save();
          ctx.strokeStyle = PIGMENTS.ochre;
          ctx.lineWidth = 1.35;
          ctx.globalAlpha = (dimNode ? 0.25 : 0.75) * (0.78 + Math.sin(clock * 2.8) * 0.2);
          ctx.setLineDash([5, 4]);
          ctx.lineDashOffset = -clock * 14;
          if (m.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, m.r + expand, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            drawRoundRect(
              -m.hw - expand,
              -m.hh - expand,
              m.w + expand * 2,
              m.h + expand * 2,
              m.r + expand
            );
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Tactile architectural offset shadow: 0 3px 0 rgba(31,36,33,0.10) — ZERO neon blur!
        ctx.fillStyle = isDragged ? pal.cardLiftShadow : pal.cardShadow;
        if (m.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, shadowOffsetY, m.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          drawRoundRect(-m.hw, -m.hh + shadowOffsetY, m.w, m.h, m.r);
          ctx.fill();
        }

        // Crisp ivory / charcoal card body + 2px ink/pigment border
        const borderColor =
          isHovered || isSelected
            ? PIGMENTS.terracotta
            : accentCol || style.border;

        ctx.fillStyle = style.fill;
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = isHovered || isSelected || accentCol ? 2.4 : 2;
        if (style.dashed && !isHovered && !isSelected) {
          ctx.setLineDash([5, 3]);
        }

        if (m.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          drawRoundRect(-m.hw, -m.hh, m.w, m.h, m.r);
          ctx.fill();
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Architectural double-hairline keystone inset on Start symbol
        if (nd.isStart) {
          ctx.strokeStyle = PIGMENTS.pine;
          ctx.globalAlpha = (dimNode ? 0.3 : 1) * 0.34;
          ctx.lineWidth = 1;
          const inset = 3.5;
          if (m.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, m.r - inset, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            drawRoundRect(
              -m.hw + inset,
              -m.hh + inset,
              m.w - inset * 2,
              m.h - inset * 2,
              Math.max(4, m.r - inset)
            );
            ctx.stroke();
          }
          ctx.globalAlpha = dimNode ? 0.3 : 1;
        }

        // Subtle hairline crack indicator on doomed useless nodes before Step 4
        if (nd.isDead || nd.isUnreachable) {
          ctx.strokeStyle = PIGMENTS.terracotta;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(m.hw * 0.45, -m.hh + 1);
          ctx.lineTo(m.hw * 0.32, -m.hh + 7);
          ctx.lineTo(m.hw * 0.48, -m.hh + 12);
          ctx.stroke();
        }

        // Tiny pin dot if dragged & pinned by user
        if (nd.pinned) {
          ctx.fillStyle = PIGMENTS.terracotta;
          ctx.beginPath();
          ctx.arc(m.hw - 7, -m.hh + 7, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Variable Label
        ctx.font = NODE_FONT;
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(nd.label, 0, 0.5);

        // Minimalist iconic seal for direct ε rule (tiny 15px ochre disc on rim)
        if (nd.hasEpsRule) {
          const sx = m.hw - 5;
          const sy = m.hh - 3;
          ctx.fillStyle = pal.card;
          ctx.strokeStyle = PIGMENTS.ochre;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(sx, sy, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.font = '700 9.5px "JetBrains Mono", serif';
          ctx.fillStyle = PIGMENTS.ochre;
          ctx.fillText('ε', sx, sy + 0.5);
        } else if (nd.nonEpsTermCount > 0 && !nd.isTermHelper) {
          // Tiny minimal Forest Pine ground-anchor dots on bottom rim (zero text!)
          const dots = Math.min(3, nd.nonEpsTermCount);
          const spacing = 6;
          const startX = -((dots - 1) * spacing) * 0.5;
          for (let d = 0; d < dots; d++) {
            ctx.fillStyle = PIGMENTS.pine;
            ctx.beginPath();
            ctx.arc(startX + d * spacing, m.hh + 4.5, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      });

      // 7. TERRACOTTA STONE FRACTURE, SANDSTONE DUST PUFFS & GRAVITY PEBBLES (`useless` step)
      for (let i = dustPuffs.length - 1; i >= 0; i--) {
        const dp = dustPuffs[i];
        const age = now - dp.startMs;
        if (age < 0) continue;
        if (age >= dp.duration) {
          dustPuffs.splice(i, 1);
          continue;
        }
        const t = age / dp.duration;
        dp.x += dp.vx;
        dp.y += dp.vy;
        dp.vx *= 0.96;
        const rad = dp.r0 + (dp.rMax - dp.r0) * easeOutCubic(t);
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.72;
        ctx.fillStyle = pal.dustFill;
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = fractureBlocks.length - 1; i >= 0; i--) {
        const fb = fractureBlocks[i];
        const age = now - fb.startMs;
        if (age < 0) continue;
        if (age >= fb.duration) {
          fractureBlocks.splice(i, 1);
          continue;
        }
        const t = age / fb.duration;
        const judderX = Math.sin(t * Math.PI * 10) * 2.4 * (1 - t * 0.3);

        ctx.save();
        ctx.translate(fb.x + judderX, fb.y);
        ctx.fillStyle = pal.cardUseless;
        ctx.strokeStyle = PIGMENTS.terracotta;
        ctx.lineWidth = 2.2;
        if (fb.m.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, fb.m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          drawRoundRect(-fb.m.hw, -fb.m.hh, fb.m.w, fb.m.h, fb.m.r);
          ctx.fill();
          ctx.stroke();
        }

        // Spreading dark/terracotta fracture lines
        ctx.strokeStyle = PIGMENTS.terracotta;
        ctx.lineWidth = 1.6;
        fb.cracks.forEach((pts) => {
          const lim = Math.max(2, Math.ceil(pts.length * Math.min(1, t * 1.4)));
          ctx.beginPath();
          for (let k = 0; k < lim; k++) {
            if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
            else ctx.lineTo(pts[k].x, pts[k].y);
          }
          ctx.stroke();
        });
        ctx.restore();
      }

      const floorY = height - 14;
      for (let i = stonePebbles.length - 1; i >= 0; i--) {
        const pb = stonePebbles[i];
        if (now < pb.startMs) continue;
        pb.x += pb.vx;
        pb.y += pb.vy;
        pb.vy += pb.gravity; // Downward stone gravity
        pb.vx *= 0.985;
        pb.rot += pb.vrot;

        if (!pb.bounced && pb.y >= floorY) {
          pb.y = floorY;
          pb.vy = -Math.abs(pb.vy) * 0.32;
          pb.vx *= 0.72;
          pb.bounced = true;
        }

        pb.life -= pb.decay;
        if (pb.life <= 0 || pb.y > height + 24) {
          stonePebbles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.min(1, pb.life * 1.15);
        ctx.translate(pb.x, pb.y);
        ctx.rotate(pb.rot);
        ctx.fillStyle = pb.color;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        pb.poly.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (let i = crumbleStamps.length - 1; i >= 0; i--) {
        const cs = crumbleStamps[i];
        const age = now - cs.startMs;
        if (age < 0) continue;
        if (age >= cs.duration) {
          crumbleStamps.splice(i, 1);
          continue;
        }
        const t = age / cs.duration;
        cs.y += cs.vy;
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha * 0.92);
        ctx.font = BRIEF_PILL_FONT;
        const tw = ctx.measureText(cs.text).width;
        const bw = tw + 14;
        const bh = 20;
        const bx = Math.max(8, Math.min(width - bw - 8, cs.x - bw * 0.5));
        const by = Math.max(8, cs.y - bh * 0.5);

        ctx.fillStyle = pal.card;
        ctx.strokeStyle = PIGMENTS.terracotta;
        ctx.lineWidth = 1.35;
        drawRoundRect(bx, by, bw, bh, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PIGMENTS.terracotta;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cs.text, bx + bw * 0.5, by + bh * 0.5 + 0.5);
        ctx.restore();
      }

      // 8. RISING GOLDEN `ε` WIND MOTES DISSOLVING GENTLY
      for (let i = epsMotes.length - 1; i >= 0; i--) {
        const em = epsMotes[i];
        const age = now - em.startMs;
        if (age < 0) continue;
        if (age >= em.duration) {
          epsMotes.splice(i, 1);
          continue;
        }
        const t = age / em.duration;
        em.y += em.vy;
        const mx = em.x + Math.sin(em.phase + age * 0.0048) * em.swayAmp;
        const alpha = t < 0.2 ? t / 0.2 : Math.pow(1 - (t - 0.2) / 0.8, 1.3);
        const rad = 9.5 + t * 2.5;

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha * 0.9);
        ctx.fillStyle = pal.cardNullable;
        ctx.strokeStyle = PIGMENTS.ochre;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.arc(mx, em.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = MOTE_FONT;
        ctx.fillStyle = PIGMENTS.ochre;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ε', mx, em.y + 0.5);
        ctx.restore();
      }

      // 9. EMPTY GRAMMAR L(G) = ∅ ARCHITECTURAL STAMP
      if (nodes.length === 0 && fractureBlocks.length === 0) {
        ctx.save();
        const msg = currentStep ? 'L(G) = ∅' : '…';
        const sub = currentStep ? 'Không còn ký hiệu sinh được chuỗi' : '';
        const bw = sub ? 236 : 96;
        const bh = sub ? 52 : 36;
        const bx = (width - bw) * 0.5;
        const by = (height - bh) * 0.5;

        ctx.fillStyle = pal.cardShadow;
        drawRoundRect(bx, by + 3, bw, bh, 12);
        ctx.fill();

        ctx.fillStyle = pal.card;
        ctx.strokeStyle = currentStep ? PIGMENTS.terracotta : pal.gridMajor;
        ctx.lineWidth = 1.75;
        drawRoundRect(bx, by, bw, bh, 12);
        ctx.fill();
        ctx.stroke();

        ctx.font = NODE_FONT;
        ctx.fillStyle = currentStep ? PIGMENTS.terracotta : pal.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(msg, width * 0.5, by + (sub ? 19 : 18));
        if (sub) {
          ctx.font = BRIEF_PILL_FONT;
          ctx.fillStyle = pal.muted;
          ctx.fillText(sub, width * 0.5, by + 37);
        }
        ctx.restore();
      }

      // 10. FLOATING ARCHITECTURAL RULE TOOLTIP (ONLY on hover/selection!)
      if (focusVar && nodeMap.has(focusVar) && !draggingNode) {
        renderNodeTooltip(nodeMap.get(focusVar), metricsMap, pal);
      }

      ctx.restore();
      animFrameId = requestAnimationFrame(renderFrame);
    }

    // === POINTER INTERACTION & DRAG-TO-PIN ===
    function getLocalPt(ev) {
      const rect = canvasEl.getBoundingClientRect();
      return {
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
      };
    }

    function hitTestNode(pt) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const nd = nodes[i];
        const m = getNodeMetrics(nd);
        if (m.shape === 'circle') {
          if (Math.hypot(pt.x - nd.x, pt.y - nd.y) <= m.r + 4) return nd;
        } else if (
          pt.x >= nd.x - m.hw - 4 &&
          pt.x <= nd.x + m.hw + 4 &&
          pt.y >= nd.y - m.hh - 4 &&
          pt.y <= nd.y + m.hh + 4
        ) {
          return nd;
        }
      }
      return null;
    }

    function updateHoveredVar(nextVar) {
      if (hoveredVar === nextVar) return;
      hoveredVar = nextVar;
      if (typeof callbacks.onHoverVar === 'function') {
        callbacks.onHoverVar(hoveredVar);
      }
    }

    function onPointerDown(ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      const pt = getLocalPt(ev);
      pointerDownPt = pt;
      dragMoved = false;

      const nd = hitTestNode(pt);
      if (nd) {
        draggingNode = nd;
        dragOffset = { x: pt.x - nd.x, y: pt.y - nd.y };
        if (canvasEl.style) canvasEl.style.cursor = 'grabbing';
        if (typeof canvasEl.setPointerCapture === 'function') {
          try {
            canvasEl.setPointerCapture(ev.pointerId);
          } catch (_) {
            // ignore synthetic events
          }
        }
      }
    }

    function onPointerMove(ev) {
      const pt = getLocalPt(ev);

      if (draggingNode) {
        if (Math.hypot(pt.x - pointerDownPt.x, pt.y - pointerDownPt.y) > 3.5) {
          dragMoved = true;
          draggingNode.pinned = true;
        }
        const m = getNodeMetrics(draggingNode);
        const nx = Math.max(m.hw + 14, Math.min(width - m.hw - 14, pt.x - dragOffset.x));
        const ny = Math.max(
          m.hh + (draggingNode.hasSelfLoop ? 44 : 14),
          Math.min(height - m.hh - 14, pt.y - dragOffset.y)
        );
        draggingNode.x = nx;
        draggingNode.y = ny;
        draggingNode.tx = nx;
        draggingNode.ty = ny;
        posCache.set(draggingNode.id, {
          x: nx,
          y: ny,
          tx: nx,
          ty: ny,
          pinned: draggingNode.pinned,
        });
        return;
      }

      const nd = hitTestNode(pt);
      updateHoveredVar(nd ? nd.id : null);
      if (canvasEl.style) canvasEl.style.cursor = nd ? 'grab' : 'default';
    }

    function onPointerUp() {
      const wasDragging = draggingNode;
      draggingNode = null;

      if (wasDragging) {
        if (canvasEl.style) canvasEl.style.cursor = 'grab';
        if (!dragMoved) {
          selectedVar = selectedVar === wasDragging.id ? null : wasDragging.id;
          nodeSprings.set(wasDragging.id, {
            startMs: nowMs(),
            duration: 320,
            mode: 'bounce',
          });
          if (typeof callbacks.onSelectVar === 'function') {
            callbacks.onSelectVar(wasDragging.id);
          }
        }
        return;
      }

      selectedVar = null;
    }

    function onPointerLeave() {
      if (!draggingNode) {
        updateHoveredVar(null);
      }
    }

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerUp);
    canvasEl.addEventListener('pointerleave', onPointerLeave);

    // === RESIZE & HIGH-DPI HANDLING ===
    function resize() {
      const selfRect = canvasEl.getBoundingClientRect
        ? canvasEl.getBoundingClientRect()
        : { width: 0, height: 0 };
      const parent = canvasEl.parentElement;
      const parentRect =
        parent && parent.getBoundingClientRect
          ? parent.getBoundingClientRect()
          : { width: 0, height: 0 };

      const rawW = Math.floor(
        (selfRect.width >= 60 ? selfRect.width : 0) ||
          (parentRect.width >= 60 ? parentRect.width : 0) ||
          canvasEl.clientWidth ||
          0
      );
      const rawH = Math.floor(
        (selfRect.height >= 60 ? selfRect.height : 0) ||
          (parentRect.height >= 60 ? parentRect.height : 0) ||
          canvasEl.clientHeight ||
          0
      );

      // Ignore transient 0x0 measurements when hidden inside a closed tab/drawer
      if (rawW < 60 && rawH < 60 && hasMeasuredRealBox) return;

      const nextW = rawW >= 60 ? rawW : Math.max(300, canvasEl.width || 460);
      const nextH = rawH >= 60 ? rawH : Math.max(300, canvasEl.height || 420);
      if (rawW >= 60 && rawH >= 60) hasMeasuredRealBox = true;

      const nextDpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      const sizeChanged = nextW !== width || nextH !== height;

      width = nextW;
      height = nextH;
      dpr = nextDpr;

      canvasEl.width = Math.round(width * dpr);
      canvasEl.height = Math.round(height * dpr);

      if (sizeChanged && nodes.length > 0) {
        computeLayout(false);
      }
    }

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (ro) {
      ro.observe(canvasEl);
      if (canvasEl.parentElement) ro.observe(canvasEl.parentElement);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', resize);
    }
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready
        .then(() => {
          if (!destroyed && nodes.length > 0) computeLayout(false);
        })
        .catch(() => {});
    }

    // === SHORTEST HELPER PATH FINDER FOR CROSS-STEP DERIVATION PULSES ===
    function findPathBetweenVars(srcVar, dstVar) {
      if (pairSet.has(`${srcVar}->${dstVar}`)) return [srcVar, dstVar];
      const q = [[srcVar]];
      const visited = new Set([srcVar]);
      while (q.length > 0) {
        const path = q.shift();
        if (path.length > 7) continue;
        const last = path[path.length - 1];
        for (let i = 0; i < edges.length; i++) {
          const ed = edges[i];
          if (ed.from !== last || visited.has(ed.to)) continue;
          const nextPath = path.concat(ed.to);
          if (ed.to === dstVar) return nextPath;
          if (isHelperVar(ed.to) || ed.to === 'S0') {
            visited.add(ed.to);
            q.push(nextPath);
          }
        }
      }
      return null;
    }

    // === PUBLIC API ===
    function setStep(stepObj, prevStepObj) {
      const prevPosSnapshot = prevStepObj ? new Map(posCache) : null;
      if (!prevStepObj) {
        posCache.clear();
      }
      clearTransientFX();

      currentStep = stepObj || null;
      const { nextNodes, nextEdges } = buildGraphFromStep(stepObj);
      nodes = nextNodes;
      nodeMap = new Map(nodes.map((n) => [n.id, n]));
      edges = nextEdges;
      pairSet = new Set(edges.map((e) => e.key));

      if (selectedVar && !nodeMap.has(selectedVar)) selectedVar = null;
      if (hoveredVar && !nodeMap.has(hoveredVar)) updateHoveredVar(null);

      computeLayout(false);
      triggerStepAnimations(stepObj, prevStepObj, prevPosSnapshot);
    }

    /**
     * Sends warm Terracotta (`#C84B31`) & Forest Pine (`#2D6A4F`) ink pulses
     * down the grammar edges traversed by `treeInput`.
     */
    function highlightDerivation(treeInput) {
      derivationPulses.length = 0;

      let rootNode = treeInput;
      if (Array.isArray(rootNode)) rootNode = rootNode[0];
      if (rootNode && !rootNode.symbol && (rootNode.cnfTree || rootNode.originalTree)) {
        rootNode = rootNode.cnfTree || rootNode.originalTree;
      }
      if (!rootNode || typeof rootNode !== 'object') return;

      const t0 = nowMs();

      function walk(tNode, visibleAncestor, depth) {
        if (!tNode) return;
        const sym = String(tNode.symbol ?? '');
        const inGraph = nodeMap.has(sym);
        const children = Array.isArray(tNode.children) ? tNode.children : [];

        if (inGraph) {
          const delay = depth * 95;
          const accent = depth === 0 ? PIGMENTS.pine : PIGMENTS.terracotta;
          activeNodeAccents.set(sym, {
            startMs: t0 + delay,
            endMs: t0 + delay + 1750,
            color: accent,
          });
          nodeSprings.set(sym, {
            startMs: t0 + delay,
            duration: 360,
            mode: 'bounce',
          });

          if (visibleAncestor && visibleAncestor !== sym) {
            const path = findPathBetweenVars(visibleAncestor, sym);
            if (path && path.length >= 2) {
              for (let k = 0; k < path.length - 1; k++) {
                const hopDelay = Math.max(0, (depth - 1) * 95 + k * 55);
                const pulseCol = k === 0 ? PIGMENTS.pine : PIGMENTS.terracotta;
                scheduleInkPulse(path[k], path[k + 1], pulseCol, hopDelay, 0.03, 4.6);
                activeNodeAccents.set(path[k + 1], {
                  startMs: t0 + hopDelay + 40,
                  endMs: t0 + hopDelay + 1650,
                  color: pulseCol,
                });
              }
            } else {
              scheduleInkPulse(
                visibleAncestor,
                sym,
                PIGMENTS.terracotta,
                Math.max(0, (depth - 1) * 95),
                0.03,
                4.6
              );
            }
          } else if (visibleAncestor && visibleAncestor === sym) {
            scheduleInkPulse(
              sym,
              sym,
              PIGMENTS.terracotta,
              Math.max(0, (depth - 1) * 95),
              0.028,
              4.5
            );
          }

          children.forEach((ch) => walk(ch, sym, depth + 1));
        } else if (children.length > 0) {
          children.forEach((ch) => walk(ch, visibleAncestor, depth));
        } else if (visibleAncestor && nodeMap.has(visibleAncestor)) {
          const cleanTok = stripQuotesClean(sym);
          let emitNode = nodeMap.get(visibleAncestor);

          edges.forEach((ed) => {
            if (ed.from === visibleAncestor && isTermHelperVar(ed.to)) {
              const helperNd = nodeMap.get(ed.to);
              if (
                helperNd &&
                helperNd.termTokens.some((tt) => stripQuotesClean(tt) === cleanTok)
              ) {
                scheduleInkPulse(
                  visibleAncestor,
                  ed.to,
                  PIGMENTS.cobalt,
                  depth * 90,
                  0.034,
                  4.3
                );
                emitNode = helperNd;
              }
            }
          });

          if (emitNode) {
            const leafDelay = depth * 95 + 75;
            if (cleanTok === 'ε' || tNode.isEpsilon) {
              spawnRipple(emitNode.x, emitNode.y, PIGMENTS.ochre, 14, 42, leafDelay, 680);
              spawnEpsMote(emitNode.x, emitNode.y, leafDelay);
            } else {
              spawnRipple(emitNode.x, emitNode.y, PIGMENTS.pine, 14, 38, leafDelay, 580);
            }
          }
        }
      }

      walk(rootNode, null, 0);
    }

    function setTheme(nextTheme) {
      theme = nextTheme === 'dark' ? 'dark' : 'light';
    }

    function resetLayout() {
      posCache.clear();
      nodes.forEach((nd) => {
        nd.pinned = false;
        nd.hadPrevPos = false;
      });
      computeLayout(true);
      const t0 = nowMs();
      nodes.forEach((nd, idx) => {
        nodeSprings.set(nd.id, {
          startMs: t0 + idx * 25,
          duration: 380,
          mode: 'bounce',
        });
      });
    }

    function destroy() {
      destroyed = true;
      if (animFrameId) cancelAnimationFrame(animFrameId);
      if (ro) ro.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', resize);
      }
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointercancel', onPointerUp);
      canvasEl.removeEventListener('pointerleave', onPointerLeave);
    }

    resize();
    animFrameId = requestAnimationFrame(renderFrame);

    return {
      setStep,
      highlightDerivation,
      setTheme,
      resetLayout,
      resize,
      destroy,
    };
  }

  const api = {
    createReactorCanvas,
    formatVarLabel,
  };

  if (root && typeof root === 'object') {
    root.CNFReactorCanvas = api;
  }
  if (typeof window !== 'undefined') {
    window.CNFReactorCanvas = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof self !== 'undefined'
      ? self
      : this
);
