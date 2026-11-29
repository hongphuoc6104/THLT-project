/**
 * Chomsky Valley 2D ("Thung Lũng Chomsky") & Warm Editorial Dual Parse Tree SVG Renderer
 * Topic 8 — CFG to Chomsky Normal Form Step-by-Step & 60FPS Hand-Crafted 2D Puzzle World
 *
 * Art Direction: Warm Editorial Indie Diorama (inspired by Alto's Odyssey, Monument Valley, Townscaper)
 * Pigments: Forest Pine (#2D6A4F), Warm Ochre (#D48C24), Terracotta (#C84B31), Slate Cobalt (#2B597A)
 *
 * Exact Export Contract (`window.CNFWorlds2D` + `module.exports`):
 *   createCNFWorld2D(canvasEl, callbacks = {}) -> {
 *     setWorld, setLevel, executeParseResult, previewTokens,
 *     triggerIdleDemo, renderDualTreesSVG, setTheme, setPaused, resize, destroy
 *   }
 *   renderDualTreesSVG(origSvgEl, cnfSvgEl, origTree, cnfTree, themeOverride)
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const EPSILON = 'ε';

  // Shared offscreen canvas for exact glyph width measurement even before DOM layout
  let sharedMeasureCtx = null;
  function getMeasureCtx() {
    if (sharedMeasureCtx) return sharedMeasureCtx;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      sharedMeasureCtx = c.getContext('2d');
    }
    return sharedMeasureCtx;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const u = 1 - clamp(t, 0, 1);
    return 1 - u * u * u;
  }

  function easeOutBack(t) {
    const x = clamp(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function easeInOutSine(t) {
    const x = clamp(t, 0, 1);
    return -(Math.cos(Math.PI * x) - 1) * 0.5;
  }

  function formatSym(sym) {
    if (sym === null || sym === undefined) return '';
    const s = String(sym);
    if (root && root.CNFEngine && typeof root.CNFEngine.formatSymbol === 'function') {
      try {
        return root.CNFEngine.formatSymbol(s);
      } catch (_) {
        // Fallback below
      }
    }
    if (/^C_.{2,}$/u.test(s)) {
      return `C[${s.slice(2)}]`;
    }
    return s;
  }

  function compactArchLabel(rawSym) {
    const formatted = formatSym(rawSym);
    if (formatted.length <= 10) return formatted;
    // Keep C[bắc_cầu] crisp on compact arch capitals while full SVG trees show complete label
    const mWrap = formatted.match(/^C\[(.+)\]$/u);
    if (mWrap && mWrap[1].length > 5) {
      const inner = mWrap[1].replace(/^bắc_/, '');
      return `C[${inner}]`;
    }
    return formatted;
  }

  function isHelperSymbol(rawSym, node) {
    if (node && node.isHelper) return true;
    const s = String(rawSym || '');
    return /^C(_|\[)/u.test(s) || /^D_?\d+$/u.test(s);
  }

  function isEpsilonNode(node) {
    if (!node) return false;
    const s = String(node.symbol ?? '');
    return Boolean(node.isEpsilon || s === EPSILON || s === 'epsilon' || s === 'λ' || s === 'ϵ');
  }

  function hasTreeEpsilon(node) {
    if (!node) return false;
    if (isEpsilonNode(node)) return true;
    if (Array.isArray(node.children)) {
      for (let i = 0; i < node.children.length; i++) {
        if (hasTreeEpsilon(node.children[i])) return true;
      }
    }
    return false;
  }

  /**
   * Walks original parse tree left-to-right to locate exact token boundaries where ε leaves occur.
   * Returns array of `{ beforeTokenIdx: number, parentSym: string }`.
   */
  function extractEpsilonSites(origTree) {
    const sites = [];
    if (!origTree) return sites;
    let termCounter = 0;

    function dfs(node, parentSym) {
      if (!node) return;
      const kids = Array.isArray(node.children) ? node.children : [];
      if (kids.length === 0) {
        if (isEpsilonNode(node)) {
          sites.push({
            beforeTokenIdx: termCounter,
            parentSym: formatSym(parentSym || node.symbol || EPSILON),
          });
        } else {
          termCounter += 1;
        }
        return;
      }
      for (let i = 0; i < kids.length; i++) {
        dfs(kids[i], node.symbol);
      }
    }

    dfs(origTree, null);
    return sites;
  }

  function measureLabelWidth(text, fontSpec = '600 12px "JetBrains Mono", monospace', charFactor = 7.6) {
    const str = String(text || '');
    const fallback = [...str].length * charFactor;
    const mctx = getMeasureCtx();
    if (!mctx) return fallback;
    mctx.font = fontSpec;
    return Math.max(mctx.measureText(str).width, fallback * 0.84);
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (w <= 0 || h <= 0) return;
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ============================================================================
  // 1. WARM EDITORIAL DUAL PARSE TREE SVG RENDERER (`#origTreeSvg`, `#cnfTreeSvg`)
  // ============================================================================

  const SVG_THEMES = {
    light: {
      bg: '#FAF7F0',
      frameStroke: '#E6DFD1',
      headerText: '#62665F',
      edgeStd: '#9C9486',
      edgeHelper: '#2B597A',
      edgeEps: '#D48C24',
      shadowFill: 'rgba(31, 36, 33, 0.08)',
      rootFill: '#E6F2EC',
      rootStroke: '#2D6A4F',
      rootText: '#1A402F',
      varFill: '#FFFFFF',
      varStroke: '#1F2421',
      varText: '#1F2421',
      helperFill: '#EBF2F7',
      helperStroke: '#2B597A',
      helperText: '#1D425C',
      termFill: '#E7F3ED',
      termStroke: '#2D6A4F',
      termText: '#1D4C37',
      epsFill: '#FDF5E4',
      epsStroke: '#D48C24',
      epsText: '#9A610E',
      emptyStroke: '#D8D0C0',
      emptyText: '#62665F',
    },
    dark: {
      bg: '#211F1C',
      frameStroke: '#35312B',
      headerText: '#A69F93',
      edgeStd: '#736C62',
      edgeHelper: '#5D92B8',
      edgeEps: '#E09F3E',
      shadowFill: 'rgba(0, 0, 0, 0.28)',
      rootFill: '#22382E',
      rootStroke: '#4A9B76',
      rootText: '#E6F3EC',
      varFill: '#2C2925',
      varStroke: '#CFC7B8',
      varText: '#F2ECE1',
      helperFill: '#22323D',
      helperStroke: '#5D92B8',
      helperText: '#DCEBF5',
      termFill: '#20352B',
      termStroke: '#45936F',
      termText: '#D5EFE2',
      epsFill: '#382E1E',
      epsStroke: '#D48C24',
      epsText: '#F7DFA8',
      emptyStroke: '#423D36',
      emptyText: '#A69F93',
    },
  };

  function normalizeTreeForSVG(rawNode, isCnfMode) {
    if (!rawNode) return null;
    const rawSym = String(rawNode.symbol ?? '?');
    const rawKids = Array.isArray(rawNode.children) ? rawNode.children : [];
    let children = rawKids.map((c) => normalizeTreeForSVG(c, isCnfMode)).filter(Boolean);

    if (
      children.length === 0 &&
      rawNode.terminal !== undefined &&
      rawNode.terminal !== null &&
      String(rawNode.terminal) !== rawSym
    ) {
      const termStr = String(rawNode.terminal);
      children = [
        {
          rawSym: termStr,
          label: termStr,
          kind: termStr === EPSILON ? 'epsilon' : 'terminal',
          children: [],
        },
      ];
    }

    const eps = isEpsilonNode(rawNode) && children.length === 0;
    const isTerm = !eps && children.length === 0 && rawNode.isTerminal !== false;

    let kind = 'variable';
    if (eps) {
      kind = 'epsilon';
    } else if (isTerm) {
      kind = 'terminal';
    } else if (isHelperSymbol(rawSym, rawNode) || (isCnfMode && rawSym === 'S0' && rawNode.isHelper)) {
      kind = 'helper';
    }

    let label = kind === 'terminal' ? rawSym : formatSym(rawSym);
    if (kind === 'epsilon') label = EPSILON;
    if (kind === 'terminal' && [...label].length > 1 && !/^["'[\]()]/.test(label)) {
      label = `"${label}"`;
    }

    return {
      rawSym,
      label,
      kind,
      children,
      pillW: 44,
      pillH: 28,
      subtreeW: 44,
      x: 0,
      y: 0,
      depth: 0,
    };
  }

  function layoutSVGTree(rootNode) {
    const H_GAP = 14;
    const LEVEL_H = 60;
    const PAD_X = 24;
    const PAD_TOP = 46;
    const PAD_BOTTOM = 24;

    let maxDepth = 0;
    let totalNodes = 0;

    function measurePass(u, depth) {
      u.depth = depth;
      maxDepth = Math.max(maxDepth, depth);
      totalNodes += 1;

      const textW = measureLabelWidth(u.label, '600 12px "JetBrains Mono", monospace', 7.6);
      u.pillH = u.kind === 'epsilon' ? 26 : 28;
      u.pillW = Math.max(u.kind === 'epsilon' ? 36 : 40, Math.ceil(textW) + 22);

      if (!u.children || u.children.length === 0) {
        u.subtreeW = u.pillW;
        return u.subtreeW;
      }

      let kidsSum = 0;
      for (let i = 0; i < u.children.length; i++) {
        kidsSum += measurePass(u.children[i], depth + 1);
      }
      kidsSum += H_GAP * (u.children.length - 1);
      u.subtreeW = Math.max(u.pillW, kidsSum);
      u.kidsSum = kidsSum;
      return u.subtreeW;
    }

    function positionPass(u, leftX) {
      u.y = PAD_TOP + u.depth * LEVEL_H;
      if (!u.children || u.children.length === 0) {
        u.x = leftX + u.subtreeW * 0.5;
        return;
      }
      let curX = leftX + (u.subtreeW - u.kidsSum) * 0.5;
      for (let i = 0; i < u.children.length; i++) {
        const c = u.children[i];
        positionPass(c, curX);
        curX += c.subtreeW + H_GAP;
      }
      const firstChild = u.children[0];
      const lastChild = u.children[u.children.length - 1];
      u.x = (firstChild.x + lastChild.x) * 0.5;
    }

    measurePass(rootNode, 0);
    positionPass(rootNode, PAD_X);

    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = 0;
    function boundsPass(u) {
      minX = Math.min(minX, u.x - u.pillW * 0.5);
      maxX = Math.max(maxX, u.x + u.pillW * 0.5);
      maxY = Math.max(maxY, u.y + u.pillH * 0.5);
      for (let i = 0; i < u.children.length; i++) boundsPass(u.children[i]);
    }
    boundsPass(rootNode);

    if (minX < PAD_X) {
      const shift = PAD_X - minX;
      const shiftPass = (u) => {
        u.x += shift;
        u.children.forEach(shiftPass);
      };
      shiftPass(rootNode);
      maxX += shift;
    }

    const viewW = Math.max(320, Math.ceil(maxX + PAD_X));
    const viewH = Math.max(186, Math.ceil(maxY + PAD_BOTTOM));
    return { viewW, viewH, maxDepth, totalNodes };
  }

  function svgEl(tag, attrs = {}, textContent = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) {
        el.setAttribute(k, String(v));
      }
    }
    if (textContent !== null) {
      el.textContent = textContent;
    }
    return el;
  }

  function renderSingleTreeSVG(svgTarget, rawTree, isCnfMode, themeMode) {
    if (!svgTarget || typeof document === 'undefined') return;
    while (svgTarget.firstChild) svgTarget.removeChild(svgTarget.firstChild);

    const palette = themeMode === 'dark' ? SVG_THEMES.dark : SVG_THEMES.light;
    const normRoot = normalizeTreeForSVG(rawTree, isCnfMode);

    if (!normRoot) {
      const emptyW = 400;
      const emptyH = 172;
      svgTarget.setAttribute('viewBox', `0 0 ${emptyW} ${emptyH}`);
      svgTarget.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      svgTarget.appendChild(
        svgEl('rect', {
          x: 2,
          y: 2,
          width: emptyW - 4,
          height: emptyH - 4,
          rx: 12,
          fill: palette.bg,
          stroke: palette.emptyStroke,
          'stroke-dasharray': '5 4',
        })
      );
      svgTarget.appendChild(
        svgEl(
          'text',
          {
            x: emptyW * 0.5,
            y: emptyH * 0.5 - 4,
            'text-anchor': 'middle',
            fill: palette.emptyText,
            'font-family': '"Be Vietnam Pro", "Plus Jakarta Sans", system-ui, sans-serif',
            'font-size': '12.5',
            'font-weight': '600',
          },
          'Chuỗi chưa thuộc ngôn ngữ L(G)'
        )
      );
      svgTarget.appendChild(
        svgEl(
          'text',
          {
            x: emptyW * 0.5,
            y: emptyH * 0.5 + 16,
            'text-anchor': 'middle',
            fill: palette.emptyText,
            opacity: '0.72',
            'font-family': '"JetBrains Mono", monospace',
            'font-size': '10.5',
          },
          isCnfMode ? 'Cây nhị phân CNF trống' : 'Cây dẫn xuất gốc trống'
        )
      );
      return;
    }

    const metrics = layoutSVGTree(normRoot);
    svgTarget.setAttribute('viewBox', `0 0 ${metrics.viewW} ${metrics.viewH}`);
    svgTarget.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    // Warm editorial paper backdrop inside SVG so exported/embedded SVGs never clip or turn stark
    svgTarget.appendChild(
      svgEl('rect', {
        x: 1,
        y: 1,
        width: metrics.viewW - 2,
        height: metrics.viewH - 2,
        rx: 10,
        fill: palette.bg,
        stroke: palette.frameStroke,
        'stroke-width': '1',
      })
    );

    const titleStr = isCnfMode
      ? `CNF Nhị Phân (A → BC | a) · ${metrics.totalNodes} nút`
      : `Văn Phạm Gốc G · ${metrics.totalNodes} nút`;
    svgTarget.appendChild(
      svgEl(
        'text',
        {
          x: 14,
          y: 20,
          fill: palette.headerText,
          'font-family': '"Be Vietnam Pro", "Plus Jakarta Sans", system-ui, sans-serif',
          'font-size': '11',
          'font-weight': '600',
        },
        titleStr
      )
    );

    const edgesGroup = svgEl('g', { class: 'tree-edges' });
    const nodesGroup = svgEl('g', { class: 'tree-nodes' });
    svgTarget.appendChild(edgesGroup);
    svgTarget.appendChild(nodesGroup);

    function drawSubtree(u, isRoot) {
      for (let i = 0; i < u.children.length; i++) {
        const c = u.children[i];
        const x1 = u.x;
        const y1 = u.y + u.pillH * 0.5;
        const x2 = c.x;
        const y2 = c.y - c.pillH * 0.5;
        const midY = (y1 + y2) * 0.5;
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

        let stroke = palette.edgeStd;
        let dash = null;
        if (c.kind === 'epsilon') {
          stroke = palette.edgeEps;
          dash = '4 3';
        } else if (c.kind === 'helper' || u.kind === 'helper') {
          stroke = palette.edgeHelper;
        }

        edgesGroup.appendChild(
          svgEl('path', {
            d,
            fill: 'none',
            stroke,
            'stroke-width': c.kind === 'helper' ? '1.85' : '1.6',
            'stroke-dasharray': dash,
            'stroke-linecap': 'round',
          })
        );
      }

      let fill = palette.varFill;
      let stroke = palette.varStroke;
      let textColor = palette.varText;
      let dash = null;

      if (u.kind === 'epsilon') {
        fill = palette.epsFill;
        stroke = palette.epsStroke;
        textColor = palette.epsText;
        dash = '4 3';
      } else if (u.kind === 'terminal') {
        fill = palette.termFill;
        stroke = palette.termStroke;
        textColor = palette.termText;
      } else if (u.kind === 'helper') {
        fill = palette.helperFill;
        stroke = palette.helperStroke;
        textColor = palette.helperText;
      } else if (isRoot) {
        fill = palette.rootFill;
        stroke = palette.rootStroke;
        textColor = palette.rootText;
      }

      const g = svgEl('g', {
        transform: `translate(${u.x.toFixed(1)}, ${u.y.toFixed(1)})`,
      });

      // Tactile editorial offset shadow (zero neon blur)
      g.appendChild(
        svgEl('rect', {
          x: (-u.pillW * 0.5).toFixed(1),
          y: (-u.pillH * 0.5 + 2).toFixed(1),
          width: u.pillW.toFixed(1),
          height: u.pillH.toFixed(1),
          rx: (u.pillH * 0.5).toFixed(1),
          fill: palette.shadowFill,
        })
      );

      g.appendChild(
        svgEl('rect', {
          x: (-u.pillW * 0.5).toFixed(1),
          y: (-u.pillH * 0.5).toFixed(1),
          width: u.pillW.toFixed(1),
          height: u.pillH.toFixed(1),
          rx: (u.pillH * 0.5).toFixed(1),
          fill,
          stroke,
          'stroke-width': isRoot ? '1.95' : u.kind === 'helper' ? '1.75' : '1.45',
          'stroke-dasharray': dash,
        })
      );

      g.appendChild(
        svgEl(
          'text',
          {
            x: 0,
            y: 0,
            dy: '0.35em',
            'text-anchor': 'middle',
            fill: textColor,
            'font-family': '"JetBrains Mono", ui-monospace, monospace',
            'font-size': u.kind === 'epsilon' ? '12.5' : '11.5',
            'font-weight': isRoot || u.kind === 'helper' || u.kind === 'epsilon' ? '700' : '600',
          },
          u.label
        )
      );

      nodesGroup.appendChild(g);

      for (let i = 0; i < u.children.length; i++) {
        drawSubtree(u.children[i], false);
      }
    }

    drawSubtree(normRoot, true);
  }

  function detectDocumentTheme() {
    if (typeof document !== 'undefined' && document.documentElement) {
      const attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'dark') return 'dark';
    }
    return 'light';
  }

  function renderDualTreesSVGStandalone(origSvgEl, cnfSvgEl, origTree, cnfTree, themeOverride) {
    const activeTheme =
      themeOverride === 'dark' || themeOverride === 'light'
        ? themeOverride
        : detectDocumentTheme();

    if (origSvgEl) renderSingleTreeSVG(origSvgEl, origTree, false, activeTheme);
    if (cnfSvgEl) renderSingleTreeSVG(cnfSvgEl, cnfTree, true, activeTheme);
  }

  // ============================================================================
  // 2. CHOMSKY VALLEY — 5 HAND-CRAFTED ATMOSPHERIC BIOME PALETTES
  // ============================================================================

  const BIOMES = {
    level_1: {
      id: 'level_1',
      numeral: 'I',
      name: 'Hẻm Núi Bình Minh',
      treeKind: 'pine',
      hasPulleys: false,
      hasRuins: false,
      hasTwinLake: false,
      hasWindRibbons: false,
      light: {
        skyTop: '#F6E7CB',
        skyMid: '#F1DCBA',
        skyBot: '#EBD2A9',
        sunCore: '#FFF8E6',
        sunHalo: 'rgba(255, 244, 214, 0.45)',
        cloud: 'rgba(255, 250, 240, 0.72)',
        hillFar: '#CBD5C2',
        hillMid: '#A9BAA1',
        hillNear: '#7F9577',
        foliageDark: '#2D6A4F',
        foliageLight: '#498467',
        cliffFace: '#C7AC8B',
        cliffShade: '#A28668',
        cliffDeep: '#7E644B',
        cliffTurf: '#4C7A5B',
        waterTop: '#4F7B8A',
        waterBot: '#395E6B',
        mist: 'rgba(246, 231, 203, 0.42)',
        archStone: '#8F7256',
        archHighlight: '#DFC9AA',
      },
      dark: {
        skyTop: '#24201B',
        skyMid: '#332A22',
        skyBot: '#4A392B',
        sunCore: '#F2C57C',
        sunHalo: 'rgba(212, 140, 36, 0.24)',
        cloud: 'rgba(242, 224, 198, 0.10)',
        hillFar: '#35342D',
        hillMid: '#2B2C25',
        hillNear: '#22241E',
        foliageDark: '#1F4735',
        foliageLight: '#2D6A4F',
        cliffFace: '#4A3F35',
        cliffShade: '#382F27',
        cliffDeep: '#29221C',
        cliffTurf: '#2D5942',
        waterTop: '#2B4854',
        waterBot: '#1E333C',
        mist: 'rgba(58, 46, 36, 0.36)',
        archStone: '#9C8267',
        archHighlight: '#C9B396',
      },
    },
    level_2: {
      id: 'level_2',
      numeral: 'II',
      name: 'Đồi Gió Ẩn ε',
      treeKind: 'cypress',
      hasPulleys: false,
      hasRuins: false,
      hasTwinLake: false,
      hasWindRibbons: true,
      light: {
        skyTop: '#EEF2E6',
        skyMid: '#E3ECD8',
        skyBot: '#D8E4CE',
        sunCore: '#FFFDF2',
        sunHalo: 'rgba(255, 250, 226, 0.52)',
        cloud: 'rgba(255, 255, 250, 0.78)',
        hillFar: '#C6D7B9',
        hillMid: '#A1BC94',
        hillNear: '#76966B',
        foliageDark: '#2D6A4F',
        foliageLight: '#568E6A',
        cliffFace: '#C4B79C',
        cliffShade: '#9F9176',
        cliffDeep: '#7B6F58',
        cliffTurf: '#588B5A',
        waterTop: '#56858E',
        waterBot: '#3E6870',
        mist: 'rgba(238, 242, 230, 0.45)',
        archStone: '#7D745F',
        archHighlight: '#E3DEC9',
      },
      dark: {
        skyTop: '#1E221D',
        skyMid: '#293027',
        skyBot: '#384234',
        sunCore: '#F0D399',
        sunHalo: 'rgba(212, 140, 36, 0.20)',
        cloud: 'rgba(230, 238, 222, 0.10)',
        hillFar: '#31392E',
        hillMid: '#272F25',
        hillNear: '#1E251D',
        foliageDark: '#214B38',
        foliageLight: '#356E52',
        cliffFace: '#45433A',
        cliffShade: '#34322B',
        cliffDeep: '#262520',
        cliffTurf: '#366343',
        waterTop: '#29484E',
        waterBot: '#1D3338',
        mist: 'rgba(46, 56, 44, 0.36)',
        archStone: '#8F8A78',
        archHighlight: '#C4BFA8',
      },
    },
    level_3: {
      id: 'level_3',
      numeral: 'III',
      name: 'Tháp Ròng Rọc Đơn Vị',
      treeKind: 'scrub',
      hasPulleys: true,
      hasRuins: false,
      hasTwinLake: false,
      hasWindRibbons: false,
      light: {
        skyTop: '#F4E3CE',
        skyMid: '#ECCFB2',
        skyBot: '#E2BEA0',
        sunCore: '#FFF5DF',
        sunHalo: 'rgba(248, 222, 182, 0.48)',
        cloud: 'rgba(255, 247, 236, 0.68)',
        hillFar: '#D6B493',
        hillMid: '#BC916B',
        hillNear: '#9D714E',
        foliageDark: '#47694E',
        foliageLight: '#688B67',
        cliffFace: '#C9966E',
        cliffShade: '#A4734E',
        cliffDeep: '#7D5436',
        cliffTurf: '#6A8355',
        waterTop: '#4A7484',
        waterBot: '#355866',
        mist: 'rgba(244, 227, 206, 0.38)',
        archStone: '#7A5438',
        archHighlight: '#E0C0A0',
      },
      dark: {
        skyTop: '#251E1A',
        skyMid: '#362922',
        skyBot: '#4D382C',
        sunCore: '#EDA95A',
        sunHalo: 'rgba(200, 75, 49, 0.22)',
        cloud: 'rgba(244, 220, 198, 0.09)',
        hillFar: '#3D3028',
        hillMid: '#31251E',
        hillNear: '#261C17',
        foliageDark: '#2A4432',
        foliageLight: '#3D6147',
        cliffFace: '#523D30',
        cliffShade: '#3E2D23',
        cliffDeep: '#2C2019',
        cliffTurf: '#3E5436',
        waterTop: '#28424D',
        waterBot: '#1B2E36',
        mist: 'rgba(64, 46, 36, 0.36)',
        archStone: '#A37A5B',
        archHighlight: '#CFB093',
      },
    },
    level_4: {
      id: 'level_4',
      numeral: 'IV',
      name: 'Phế Tích Đá Vụn',
      treeKind: 'autumn',
      hasPulleys: false,
      hasRuins: true,
      hasTwinLake: false,
      hasWindRibbons: false,
      light: {
        skyTop: '#F3DFCF',
        skyMid: '#EAC9B2',
        skyBot: '#DFAF93',
        sunCore: '#FFF3E2',
        sunHalo: 'rgba(242, 202, 172, 0.46)',
        cloud: 'rgba(255, 244, 235, 0.66)',
        hillFar: '#CFA38B',
        hillMid: '#B37F67',
        hillNear: '#8F5E49',
        foliageDark: '#B5482E',
        foliageLight: '#D48C24',
        cliffFace: '#BC8C72',
        cliffShade: '#966851',
        cliffDeep: '#704B39',
        cliffTurf: '#557654',
        waterTop: '#4A6E7D',
        waterBot: '#35525E',
        mist: 'rgba(243, 223, 207, 0.44)',
        archStone: '#7E5744',
        archHighlight: '#DFC2AE',
      },
      dark: {
        skyTop: '#241D1A',
        skyMid: '#352823',
        skyBot: '#4B352D',
        sunCore: '#E89B5E',
        sunHalo: 'rgba(200, 75, 49, 0.24)',
        cloud: 'rgba(242, 214, 198, 0.09)',
        hillFar: '#3B2D28',
        hillMid: '#2F231F',
        hillNear: '#241A17',
        foliageDark: '#8F3824',
        foliageLight: '#B8741E',
        cliffFace: '#4F3B33',
        cliffShade: '#3B2B25',
        cliffDeep: '#2A1E1A',
        cliffTurf: '#334F37',
        waterTop: '#273E47',
        waterBot: '#1B2B32',
        mist: 'rgba(62, 44, 38, 0.38)',
        archStone: '#9E7360',
        archHighlight: '#CCA996',
      },
    },
    level_5: {
      id: 'level_5',
      numeral: 'V',
      name: 'Đền Hai Tầng Đa Nghĩa',
      treeKind: 'pine',
      hasPulleys: false,
      hasRuins: false,
      hasTwinLake: true,
      hasWindRibbons: false,
      light: {
        skyTop: '#EFE4D2',
        skyMid: '#E3D4BC',
        skyBot: '#D5C3A8',
        sunCore: '#FFF7E3',
        sunHalo: 'rgba(245, 222, 176, 0.50)',
        cloud: 'rgba(255, 250, 240, 0.70)',
        hillFar: '#C4B69F',
        hillMid: '#A4957E',
        hillNear: '#837560',
        foliageDark: '#2D6A4F',
        foliageLight: '#4E8268',
        cliffFace: '#BFA98E',
        cliffShade: '#9A846A',
        cliffDeep: '#75624C',
        cliffTurf: '#497358',
        waterTop: '#35627F',
        waterBot: '#274B63',
        mist: 'rgba(239, 228, 210, 0.36)',
        archStone: '#6E5E4B',
        archHighlight: '#E6DAC6',
      },
      dark: {
        skyTop: '#1F1E1B',
        skyMid: '#2D2A24',
        skyBot: '#3F392F',
        sunCore: '#F2C97D',
        sunHalo: 'rgba(212, 140, 36, 0.25)',
        cloud: 'rgba(240, 230, 212, 0.10)',
        hillFar: '#34312B',
        hillMid: '#292621',
        hillNear: '#201E1A',
        foliageDark: '#1F4B38',
        foliageLight: '#316B51',
        cliffFace: '#474037',
        cliffShade: '#363029',
        cliffDeep: '#27231E',
        cliffTurf: '#2D543F',
        waterTop: '#264960',
        waterBot: '#1B3547',
        mist: 'rgba(48, 44, 38, 0.34)',
        archStone: '#968773',
        archHighlight: '#CFC2AE',
      },
    },
  };

  function normalizeLevelId(rawId) {
    if (!rawId) return 'level_1';
    const s = String(rawId).trim().toLowerCase();
    if (BIOMES[s]) return s;
    if (/^[1-5]$/.test(s)) return `level_${s}`;
    if (s === 'spell_rpg') return 'level_1';
    if (s === 'robot_maze') return 'level_3';
    if (s === 'castle_gen') return 'level_5';
    return 'level_1';
  }

  function classifyActionToken(rawTok) {
    const t = String(rawTok || '').trim().toLowerCase();
    if (t === 'bắc_cầu' || t === 'bac_cau' || t.includes('cầu') || t === 'bridge') {
      return 'plank';
    }
    if (t === 'nhảy' || t === 'nhay' || t === 'jump' || t === 'bật') {
      return 'spring';
    }
    if (t === 'lướt' || t === 'luot' || t === 'gió' || t === 'glide' || t === 'bay') {
      return 'wind';
    }
    if (t === 'nối' || t === 'noi' || t === '+' || t === '-' || t === '*' || t === '⊃') {
      return 'joint';
    }
    return 'pillar';
  }

  // ============================================================================
  // 3. ARCHITECTURAL BINARY ARCHWAY COMPILER (`A → B C`)
  // ============================================================================

  function compileArchTree(treeRoot, tokenCount) {
    if (!treeRoot) return null;
    const nodes = [];
    const arches = [];
    const leaves = [];

    function walk(raw) {
      const rawSym = String(raw.symbol ?? '?');
      const kids = Array.isArray(raw.children) ? raw.children : [];

      if (kids.length === 0) {
        const idx = leaves.length;
        const leafObj = {
          id: nodes.length,
          rawSym,
          label: isEpsilonNode(raw) ? EPSILON : compactArchLabel(rawSym),
          kind: isEpsilonNode(raw) ? 'epsilon' : 'terminal',
          level: 0,
          leafIdx: idx,
          uFrac: 0.5,
          childrenIds: [],
          activateAt: 0.02,
        };
        nodes.push(leafObj);
        leaves.push(leafObj);
        return leafObj;
      }

      if (kids.length === 1 && (!kids[0].children || kids[0].children.length === 0)) {
        const leafChild = walk(kids[0]);
        const preObj = {
          id: nodes.length,
          rawSym,
          label: compactArchLabel(rawSym),
          kind: isHelperSymbol(rawSym, raw) ? 'helper' : 'variable',
          level: 1,
          uFrac: leafChild.uFrac,
          childrenIds: [leafChild.id],
          activateAt: 0.12,
        };
        nodes.push(preObj);
        arches.push({
          type: 'pier',
          fromId: leafChild.id,
          toId: preObj.id,
          activateAt: 0.08,
        });
        return preObj;
      }

      const compiledKids = kids.map(walk);
      let maxKidLevel = 0;
      let sumU = 0;
      for (let i = 0; i < compiledKids.length; i++) {
        maxKidLevel = Math.max(maxKidLevel, compiledKids[i].level);
        sumU += compiledKids[i].uFrac;
      }

      const binObj = {
        id: nodes.length,
        rawSym,
        label: compactArchLabel(rawSym),
        kind: isHelperSymbol(rawSym, raw) ? 'helper' : 'variable',
        level: maxKidLevel + 1,
        uFrac: sumU / compiledKids.length,
        childrenIds: compiledKids.map((c) => c.id),
        activateAt: 0.28,
      };
      nodes.push(binObj);
      arches.push({
        type: 'binary_arch',
        childIds: compiledKids.map((c) => c.id),
        toId: binObj.id,
        activateAt: 0.25,
      });
      return binObj;
    }

    const rootObj = walk(treeRoot);
    rootObj.isRoot = true;

    const L = Math.max(1, leaves.length, tokenCount);
    for (let i = 0; i < leaves.length; i++) {
      leaves[i].uFrac = leaves.length === 1 ? 0.5 : (i + 0.5) / L;
    }

    // Recompute horizontal centers bottom-up from stone centers
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.childrenIds.length > 0) {
        let s = 0;
        for (let j = 0; j < n.childrenIds.length; j++) {
          s += nodes[n.childrenIds[j]].uFrac;
        }
        n.uFrac = s / n.childrenIds.length;
      }
    }

    const maxLevel = Math.max(1, rootObj.level);
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].vFrac = nodes[i].level / maxLevel;
    }

    // Stagger arch locking bottom-up
    const lockTargets = nodes
      .filter((n) => n.level >= 1)
      .sort((a, b) => a.level - b.level || a.uFrac - b.uFrac);

    const stepDt = Math.min(0.11, 0.52 / Math.max(1, lockTargets.length));
    for (let i = 0; i < lockTargets.length; i++) {
      lockTargets[i].activateAt = 0.08 + i * stepDt;
    }
    for (let i = 0; i < arches.length; i++) {
      const target = nodes[arches[i].toId];
      arches[i].activateAt = Math.max(0.04, target.activateAt - 0.14);
      arches[i].lockAt = target.activateAt;
    }

    const lockCompleteAt =
      lockTargets.length > 0 ? lockTargets[lockTargets.length - 1].activateAt + 0.12 : 0.35;

    return {
      nodes,
      arches,
      leaves,
      rootObj,
      maxLevel,
      lockCompleteAt,
    };
  }

  // ============================================================================
  // 4. MAIN 60FPS CHOMSKY VALLEY WORLD CONTROLLER
  // ============================================================================

  function createCNFWorld2D(canvasEl, callbacks = {}) {
    const hasCanvas = Boolean(canvasEl && typeof canvasEl.getContext === 'function');
    const ctx = hasCanvas ? canvasEl.getContext('2d') : null;

    let width = 880;
    let height = 560;
    let dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;

    let levelId = 'level_1';
    let theme = detectDocumentTheme();
    let paused = false;
    let destroyed = false;

    let clock = 0;
    let animId = null;
    let lastNow = typeof performance !== 'undefined' ? performance.now() : 0;
    let lastDualTreeArgs = null;

    // Pre-seeded deterministic ambient elements (zero per-frame allocation)
    const clouds = [
      { ux: 0.14, uy: 0.13, scale: 1.05, speed: 0.008 },
      { ux: 0.48, uy: 0.09, scale: 0.82, speed: 0.0055 },
      { ux: 0.81, uy: 0.16, scale: 0.94, speed: 0.0068 },
      { ux: 0.96, uy: 0.11, scale: 0.68, speed: 0.0048 },
    ];

    const cliffTreesLeft = [
      { dx: -118, scale: 1.12, phase: 0.2 },
      { dx: -82, scale: 0.86, phase: 1.4 },
      { dx: -52, scale: 0.98, phase: 2.5 },
    ];
    const cliffTreesRight = [
      { dx: 82, scale: 0.92, phase: 0.9 },
      { dx: 114, scale: 1.16, phase: 2.1 },
      { dx: 148, scale: 0.84, phase: 3.3 },
    ];

    const dandelions = Array.from({ length: 14 }, (_, i) => ({
      ux: (i * 0.073) % 1,
      uy: 0.16 + ((i * 0.19) % 0.46),
      speedX: 14 + (i % 4) * 5,
      ampY: 7 + (i % 3) * 4,
      phase: i * 1.17,
      size: 2.6 + (i % 3) * 0.9,
    }));

    // Dynamic FX pools
    const MAX_PARTICLES = 150;
    const particles = []; // dust, sparkles, fireflies, leaves, pebbles, water ripples
    const birds = []; // flock of tiny dark-ink V-wing birds launched on victory
    const rings = []; // subtle golden/pine shock rings on keystone lock & shrine ignition

    // Explorer + 8-segment Verlet Terracotta Scarf (#C84B31)
    const SCARF_SEGMENTS = 8;
    const SCARF_REST_LEN = 4.6;
    const explorer = {
      x: 120,
      y: 300,
      vx: 0,
      vy: 0,
      facing: 1,
      pose: 'idle', // 'idle' | 'run' | 'jump' | 'glide' | 'celebrate' | 'puzzled'
      stridePhase: 0,
      squashX: 1,
      squashY: 1,
      lean: 0,
      questionAlpha: 0,
      windSpiritBoost: 0,
      scarf: Array.from({ length: SCARF_SEGMENTS }, (_, i) => ({
        x: 120 - i * SCARF_REST_LEN,
        y: 282,
        px: 120 - i * SCARF_REST_LEN,
        py: 282,
      })),
    };

    // Active Canyon & CNF Gameplay State
    const stage = {
      mode: 'idle', // 'idle' | 'preview' | 'accepted' | 'rejected'
      startedAt: 0,
      routeVariant: 'high_arch', // 'high_arch' | 'low_viaduct'
      treeIdx: 0,
      isAmbiguous: false,
      tokens: [],
      stones: [], // physical or blueprint canyon structures
      epsSites: [], // { beforeTokenIdx, parentSym, x, y }
      hasEpsilon: false,
      primaryArch: null,
      ghostArch: null,
      rejectedRibs: [],
      pebblesSpawned: false,
      shrineLit: false,
      shrineGlow: 0,
      completionFired: false,
      pulleySpinBoost: 0,
      waypoints: [], // traversal keyframes
      runStartAt: 0,
      runEndAt: 0,
    };

    // --------------------------------------------------------------------------
    // SCENE GEOMETRY HELPERS (Keeps Explorer & Shrine well above bottom UI dock!)
    // --------------------------------------------------------------------------
    function getSceneLayout() {
      // Position cliff deck around ~56% height and always leave >= 182px at bottom for floating dock
      const cliffY = clamp(Math.round(height * 0.56), 196, Math.max(204, height - 182));
      const leftCliffX = Math.round(clamp(width * 0.18, 108, 210));
      const rightCliffX = Math.round(width - clamp(width * 0.19, 118, 224));
      const gapW = Math.max(140, rightCliffX - leftCliffX);
      const waterY = Math.min(height - 54, cliffY + Math.round(clamp(height * 0.17, 88, 128)));
      const archApexY = Math.max(46, Math.round(cliffY * 0.21));
      const archSpringY = Math.max(archApexY + 52, cliffY - 66);
      const shrineX = rightCliffX + Math.min(54, Math.max(36, Math.round((width - rightCliffX) * 0.36)));
      const startStandX = leftCliffX - 26;
      const edgeStandX = leftCliffX - 14;
      const goalStandX = shrineX - 26;

      return {
        cliffY,
        leftCliffX,
        rightCliffX,
        gapW,
        waterY,
        archApexY,
        archSpringY,
        shrineX,
        startStandX,
        edgeStandX,
        goalStandX,
      };
    }

    function computeStoneGeometry(tokens, routeVariant, layout) {
      const n = tokens.length;
      const stones = [];
      if (n === 0) return stones;

      const pad = Math.min(26, layout.gapW * 0.06);
      const spanTotal = Math.max(80, layout.gapW - pad * 2);
      const slotW = spanTotal / n;

      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0.5 : (i + 0.5) / n;
        const cx = layout.leftCliffX + pad + (i + 0.5) * slotW;
        // High arch cambers gently upward; Low Twin-Span Viaduct steps down onto lower lake arcade
        const archSin = Math.sin(u * Math.PI);
        let cy = layout.cliffY;
        if (routeVariant === 'low_viaduct') {
          cy = layout.cliffY + 32 + archSin * 6;
        } else {
          cy = layout.cliffY - archSin * (levelId === 'level_5' ? 20 : 10);
        }

        const kind = classifyActionToken(tokens[i]);
        const w =
          kind === 'plank'
            ? clamp(slotW * 0.84, 46, 118)
            : kind === 'wind'
            ? clamp(slotW * 0.72, 42, 92)
            : clamp(slotW * 0.62, 36, 76);

        stones.push({
          idx: i,
          token: tokens[i],
          kind,
          x: cx,
          y: cy,
          w,
          slotW,
          u,
          popAt: i * 0.055,
          stepFlex: 0,
        });
      }
      return stones;
    }

    function resetScarf(neckX, neckY) {
      for (let i = 0; i < SCARF_SEGMENTS; i++) {
        const sx = neckX - explorer.facing * i * SCARF_REST_LEN;
        const sy = neckY + i * 0.6;
        explorer.scarf[i].x = sx;
        explorer.scarf[i].y = sy;
        explorer.scarf[i].px = sx;
        explorer.scarf[i].py = sy;
      }
    }

    function placeExplorerAtStart() {
      const layout = getSceneLayout();
      explorer.x = layout.startStandX;
      explorer.y = layout.cliffY;
      explorer.vx = 0;
      explorer.vy = 0;
      explorer.facing = 1;
      explorer.pose = 'idle';
      explorer.squashX = 1;
      explorer.squashY = 1;
      explorer.lean = 0;
      explorer.questionAlpha = 0;
      explorer.windSpiritBoost = 0;
      resetScarf(explorer.x - 2, explorer.y - 22);
    }

    // --------------------------------------------------------------------------
    // FX SPAWNERS
    // --------------------------------------------------------------------------
    function pushParticle(p) {
      if (particles.length >= MAX_PARTICLES) {
        particles.shift();
      }
      particles.push(p);
    }

    function spawnDustBurst(x, y, count, color = 'rgba(216, 204, 184, 0.82)') {
      for (let i = 0; i < count; i++) {
        const ang = Math.PI + (Math.random() - 0.5) * Math.PI * 0.9;
        const spd = 18 + Math.random() * 38;
        pushParticle({
          kind: 'dust',
          x: x + (Math.random() - 0.5) * 10,
          y: y - 2,
          vx: Math.cos(ang) * spd,
          vy: -Math.abs(Math.sin(ang) * spd) - 8,
          gravity: 65,
          size: 2.2 + Math.random() * 2.8,
          color,
          life: 0.42 + Math.random() * 0.28,
          maxLife: 0.7,
        });
      }
    }

    function spawnWindSparkles(x, y, count) {
      for (let i = 0; i < count; i++) {
        pushParticle({
          kind: 'sparkle',
          x: x + (Math.random() - 0.5) * 18,
          y: y - 10 + (Math.random() - 0.5) * 18,
          vx: -24 - Math.random() * 34,
          vy: -12 + (Math.random() - 0.5) * 24,
          gravity: -6,
          size: 2 + Math.random() * 2.2,
          color: i % 2 === 0 ? '#D48C24' : '#F4D58D',
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
        });
      }
    }

    function spawnCrumblePebbles(ribs) {
      const colors = ['#C84B31', '#B08968', '#8F6A4E', '#D48C24'];
      for (let r = 0; r < ribs.length; r++) {
        const rib = ribs[r];
        for (let k = 0; k < 5; k++) {
          const t = 0.25 + k * 0.16;
          const px = lerp(rib.x1, rib.x2, t);
          const py = lerp(rib.y1, rib.y2, t);
          pushParticle({
            kind: 'pebble',
            x: px + (Math.random() - 0.5) * 8,
            y: py + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 52,
            vy: -18 - Math.random() * 28,
            gravity: 250,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 7,
            size: 3 + Math.random() * 3.2,
            color: colors[(r + k) % colors.length],
            life: 1.25 + Math.random() * 0.45,
            maxLife: 1.7,
          });
        }
      }
    }

    function launchVictoryCelebration(shrineX, cliffY) {
      rings.push({
        x: shrineX,
        y: cliffY - 36,
        r: 6,
        maxR: 74,
        color: '#D48C24',
        life: 0.75,
        maxLife: 0.75,
      });

      // Warm fireflies & autumn leaves around the Shrine Lantern
      for (let i = 0; i < 16; i++) {
        const isLeaf = i % 3 === 0;
        pushParticle({
          kind: isLeaf ? 'leaf' : 'firefly',
          x: shrineX + (Math.random() - 0.5) * 64,
          y: cliffY - 24 - Math.random() * 52,
          vx: (Math.random() - 0.5) * (isLeaf ? 28 : 18),
          vy: isLeaf ? 14 + Math.random() * 18 : -16 - Math.random() * 22,
          gravity: isLeaf ? 8 : -4,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 3,
          size: isLeaf ? 4.2 : 2.6 + Math.random() * 1.4,
          color: isLeaf ? (i % 2 === 0 ? '#C84B31' : '#D48C24') : '#F6C95E',
          life: 2.2 + Math.random() * 1.4,
          maxLife: 3.6,
        });
      }

      // Flock of dark-ink V-wing birds taking flight across Chomsky Valley
      birds.length = 0;
      const originX = shrineX + 18;
      const originY = cliffY - 68;
      for (let b = 0; b < 8; b++) {
        birds.push({
          x: originX + (b % 3) * 14 - 12,
          y: originY + Math.floor(b / 3) * 10,
          vx: -68 - Math.random() * 34,
          vy: -26 - Math.random() * 22,
          wingPhase: b * 0.85,
          scale: 0.78 + (b % 3) * 0.16,
          life: 6.5,
        });
      }
    }

    // --------------------------------------------------------------------------
    // PUBLIC GAMEPLAY METHODS (`previewTokens` & `executeParseResult`)
    // --------------------------------------------------------------------------
    function normalizeTokenList(rawTokens) {
      if (Array.isArray(rawTokens)) {
        return rawTokens.map((t) => String(t).trim()).filter(Boolean);
      }
      if (typeof rawTokens === 'string') {
        return rawTokens
          .trim()
          .split(/\s+/)
          .map((t) => t.replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
      return [];
    }

    function previewTokens(rawTokens) {
      const cleanTokens = normalizeTokenList(rawTokens);
      const prevLen = stage.mode === 'preview' ? stage.tokens.length : 0;

      stage.mode = cleanTokens.length > 0 ? 'preview' : 'idle';
      stage.startedAt = clock;
      stage.tokens = cleanTokens;
      stage.routeVariant = 'high_arch';
      stage.primaryArch = null;
      stage.ghostArch = null;
      stage.rejectedRibs = [];
      stage.epsSites = [];
      stage.hasEpsilon = false;
      stage.shrineLit = false;
      stage.shrineGlow = 0;
      stage.completionFired = false;

      const layout = getSceneLayout();
      stage.stones = computeStoneGeometry(cleanTokens, 'high_arch', layout);

      // Animate only newly added blueprint stones if player is clicking cards one by one
      for (let i = 0; i < stage.stones.length; i++) {
        stage.stones[i].popAt = i >= prevLen ? clock : clock - 1;
      }

      placeExplorerAtStart();
      if (cleanTokens.length > 0) {
        explorer.lean = 0.08;
      }
      render();
    }

    function buildTraversalWaypoints(stones, routeVariant, layout) {
      const pts = [];
      pts.push({
        x: layout.startStandX,
        y: layout.cliffY,
        t: 0,
        pose: 'idle',
        arcH: 0,
        stoneIdx: -1,
      });

      const startDelay = 0.42;
      pts.push({
        x: layout.edgeStandX,
        y: layout.cliffY,
        t: startDelay,
        pose: 'run',
        arcH: 0,
        stoneIdx: -1,
      });

      let curT = startDelay;

      if (stones.length === 0) {
        // Pure ε wind-bridge across the entire gorge
        curT += 0.72;
        pts.push({
          x: layout.rightCliffX + 14,
          y: layout.cliffY,
          t: curT,
          pose: 'glide',
          arcH: 38,
          stoneIdx: -1,
          epsBoost: true,
        });
      } else {
        for (let i = 0; i < stones.length; i++) {
          const st = stones[i];
          const hasEpsBefore = stage.epsSites.some((s) => s.beforeTokenIdx === i);
          let segDur = 0.25;
          let pose = 'run';
          let arcH = 20;

          if (st.kind === 'spring') {
            segDur = 0.30;
            pose = 'jump';
            arcH = 54;
          } else if (st.kind === 'wind') {
            segDur = 0.32;
            pose = 'glide';
            arcH = 34;
          } else if (st.kind === 'plank') {
            segDur = 0.26;
            pose = 'run';
            arcH = i === 0 && routeVariant === 'low_viaduct' ? 24 : 10;
          } else if (hasEpsBefore) {
            segDur = 0.30;
            pose = 'glide';
            arcH = 42;
          }

          curT += segDur;
          pts.push({
            x: st.x,
            y: st.y,
            t: curT,
            pose,
            arcH,
            stoneIdx: i,
            epsBoost: hasEpsBefore || st.kind === 'wind',
          });

          // If spring pad, add an energetic high launch onto the next target!
          if (st.kind === 'spring' && i === stones.length - 1) {
            curT += 0.32;
            pts.push({
              x: layout.rightCliffX + 14,
              y: layout.cliffY,
              t: curT,
              pose: 'jump',
              arcH: 58,
              stoneIdx: -1,
              epsBoost: hasEpsBefore,
            });
          }
        }

        const lastPt = pts[pts.length - 1];
        if (lastPt.x < layout.rightCliffX + 10) {
          const trailingEps = stage.epsSites.some((s) => s.beforeTokenIdx >= stones.length);
          const lastStone = stones[stones.length - 1];
          curT += lastStone.kind === 'wind' || trailingEps ? 0.30 : 0.24;
          pts.push({
            x: layout.rightCliffX + 14,
            y: layout.cliffY,
            t: curT,
            pose: lastStone.kind === 'wind' || trailingEps ? 'glide' : 'jump',
            arcH: lastStone.kind === 'spring' ? 54 : 26,
            stoneIdx: -1,
            epsBoost: trailingEps,
          });
        }
      }

      // Final trot up to the Shrine Lantern
      curT += 0.22;
      pts.push({
        x: layout.goalStandX,
        y: layout.cliffY,
        t: curT,
        pose: 'run',
        arcH: 0,
        stoneIdx: -1,
      });

      return pts;
    }

    function executeParseResult(parseRes, rawInput, treeIdx = 0) {
      if (!parseRes) return;

      const layout = getSceneLayout();
      const accepted = Boolean(parseRes.accepted);
      const tokens = Array.isArray(parseRes.tokens) ? parseRes.tokens.slice() : [];
      const unknownTokens = Array.isArray(parseRes.unknownTokens) ? parseRes.unknownTokens.slice() : [];

      stage.startedAt = clock;
      stage.isAmbiguous = Boolean(parseRes.isAmbiguous);
      stage.shrineLit = false;
      stage.shrineGlow = 0;
      stage.completionFired = false;
      stage.pebblesSpawned = false;
      birds.length = 0;

      placeExplorerAtStart();

      if (accepted && Array.isArray(parseRes.cnfTrees) && parseRes.cnfTrees.length > 0) {
        const safeIdx = clamp(Number(treeIdx) || 0, 0, parseRes.cnfTrees.length - 1);
        const origIdx =
          Array.isArray(parseRes.originalTrees) && parseRes.originalTrees.length > 0
            ? clamp(safeIdx, 0, parseRes.originalTrees.length - 1)
            : -1;

        const chosenCnf = parseRes.cnfTrees[safeIdx];
        const chosenOrig = origIdx >= 0 ? parseRes.originalTrees[origIdx] : null;

        stage.mode = 'accepted';
        stage.treeIdx = safeIdx;
        stage.tokens = tokens;
        stage.routeVariant = safeIdx % 2 === 1 ? 'low_viaduct' : 'high_arch';
        stage.stones = computeStoneGeometry(tokens, stage.routeVariant, layout);
        for (let i = 0; i < stage.stones.length; i++) {
          stage.stones[i].popAt = clock + i * 0.05;
        }

        stage.epsSites = extractEpsilonSites(chosenOrig);
        stage.hasEpsilon = stage.epsSites.length > 0 || hasTreeEpsilon(chosenOrig) || tokens.length === 0;
        stage.primaryArch = compileArchTree(chosenCnf, tokens.length);

        // If ambiguous, compile alternate arch in subtle blueprint chalk behind active stone arch
        if (stage.isAmbiguous && parseRes.cnfTrees.length > 1) {
          const altIdx = safeIdx === 0 ? 1 : 0;
          stage.ghostArch = compileArchTree(parseRes.cnfTrees[altIdx], tokens.length);
        } else {
          stage.ghostArch = null;
        }

        stage.waypoints = buildTraversalWaypoints(stage.stones, stage.routeVariant, layout);
        stage.runStartAt = clock;
        stage.runEndAt = clock + stage.waypoints[stage.waypoints.length - 1].t;
        stage.pulleySpinBoost = 1.0;

        if (typeof callbacks.onParseVisualized === 'function') {
          callbacks.onParseVisualized({ accepted: true, treeIdx: safeIdx, levelId });
        }
      } else {
        // Rejected sequence: incomplete binary arches fail to meet at keystone & crumble into pebbles
        stage.mode = 'rejected';
        stage.treeIdx = 0;
        const attempted =
          tokens.length > 0 || unknownTokens.length > 0
            ? tokens.concat(unknownTokens)
            : normalizeTokenList(rawInput);
        stage.tokens = attempted;
        stage.routeVariant = 'high_arch';
        stage.stones = computeStoneGeometry(attempted.slice(0, 8), 'high_arch', layout);
        stage.primaryArch = null;
        stage.ghostArch = null;
        stage.epsSites = [];
        stage.hasEpsilon = false;

        // Build incomplete ribs reaching halfway toward an unreached keystone
        const apexX = (layout.leftCliffX + layout.rightCliffX) * 0.5;
        const apexY = layout.archApexY + 18;
        stage.rejectedRibs = [];

        if (stage.stones.length === 0) {
          stage.rejectedRibs.push({
            x1: layout.leftCliffX + 18,
            y1: layout.cliffY - 12,
            x2: lerp(layout.leftCliffX + 18, apexX, 0.56),
            y2: lerp(layout.cliffY - 12, apexY, 0.58),
            label: EPSILON,
          });
          stage.rejectedRibs.push({
            x1: layout.rightCliffX - 18,
            y1: layout.cliffY - 12,
            x2: lerp(layout.rightCliffX - 18, apexX, 0.56),
            y2: lerp(layout.cliffY - 12, apexY, 0.58),
            label: '?',
          });
        } else {
          for (let i = 0; i < stage.stones.length; i++) {
            const st = stage.stones[i];
            stage.rejectedRibs.push({
              x1: st.x,
              y1: st.y - 12,
              x2: lerp(st.x, apexX, 0.52),
              y2: lerp(st.y - 12, apexY, 0.56),
              label: compactArchLabel(st.token),
            });
          }
        }

        if (typeof callbacks.onParseVisualized === 'function') {
          callbacks.onParseVisualized({ accepted: false, treeIdx: 0, levelId });
        }
      }

      render();
    }

    function triggerIdleDemo() {
      const layout = getSceneLayout();
      spawnWindSparkles((layout.leftCliffX + layout.rightCliffX) * 0.5, layout.cliffY - 30, 6);
    }

    // --------------------------------------------------------------------------
    // 60FPS PHYSICS & ANIMATION UPDATE
    // --------------------------------------------------------------------------
    function updateScarfPhysics(dt) {
      const neckX = explorer.x + explorer.facing * 2 + Math.sin(explorer.lean) * 14;
      const neckY = explorer.y - 22 * explorer.squashY;
      const scarf = explorer.scarf;

      scarf[0].x = neckX;
      scarf[0].y = neckY;
      scarf[0].px = neckX;
      scarf[0].py = neckY;

      const subSteps = 2;
      const subDt = dt / subSteps;
      const breezeBase = levelId === 'level_2' ? -52 : -32;
      const glideLift = explorer.pose === 'glide' || explorer.windSpiritBoost > 0.1 ? -24 : 36;

      for (let step = 0; step < subSteps; step++) {
        for (let i = 1; i < SCARF_SEGMENTS; i++) {
          const node = scarf[i];
          const vx = (node.x - node.px) * 0.88;
          const vy = (node.y - node.py) * 0.88;
          node.px = node.x;
          node.py = node.y;

          const wave = Math.sin(clock * 8.2 - i * 0.65) * (18 + explorer.windSpiritBoost * 22);
          const windX = breezeBase - explorer.vx * 0.22;
          const gravY = glideLift + wave;

          node.x += vx + windX * subDt * subDt * 18;
          node.y += vy + gravY * subDt * subDt * 18;
        }

        // 5 relaxation iterations for crisp inextensible cloth feel
        for (let iter = 0; iter < 5; iter++) {
          scarf[0].x = neckX;
          scarf[0].y = neckY;
          for (let i = 1; i < SCARF_SEGMENTS; i++) {
            const a = scarf[i - 1];
            const b = scarf[i];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.0001;
            const diff = (dist - SCARF_REST_LEN) / dist;
            if (i === 1) {
              b.x -= dx * diff;
              b.y -= dy * diff;
            } else {
              a.x += dx * diff * 0.35;
              a.y += dy * diff * 0.35;
              b.x -= dx * diff * 0.65;
              b.y -= dy * diff * 0.65;
            }
          }
        }
      }
    }

    function updateExplorer(dt, layout) {
      const prevX = explorer.x;
      const prevY = explorer.y;

      // Decay squash & boost smoothly
      explorer.squashX = lerp(explorer.squashX, 1, Math.min(1, dt * 12));
      explorer.squashY = lerp(explorer.squashY, 1, Math.min(1, dt * 12));
      explorer.windSpiritBoost = Math.max(0, explorer.windSpiritBoost - dt * 0.9);
      stage.pulleySpinBoost = Math.max(0, stage.pulleySpinBoost - dt * 0.35);

      for (let i = 0; i < stage.stones.length; i++) {
        stage.stones[i].stepFlex = lerp(stage.stones[i].stepFlex, 0, Math.min(1, dt * 10));
      }

      if (stage.mode === 'idle' || stage.mode === 'preview') {
        explorer.x = lerp(explorer.x, layout.startStandX, Math.min(1, dt * 10));
        explorer.y = layout.cliffY;
        explorer.pose = 'idle';
        explorer.lean = stage.mode === 'preview' ? 0.08 : 0.02;
        explorer.questionAlpha = lerp(explorer.questionAlpha, 0, Math.min(1, dt * 10));
      } else if (stage.mode === 'accepted') {
        const elapsed = clock - stage.runStartAt;
        const pts = stage.waypoints;

        if (pts.length >= 2 && elapsed < pts[pts.length - 1].t) {
          let segIdx = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            if (elapsed >= pts[i].t && elapsed <= pts[i + 1].t) {
              segIdx = i;
              break;
            }
          }
          const p0 = pts[segIdx];
          const p1 = pts[segIdx + 1];
          const dur = Math.max(0.001, p1.t - p0.t);
          const rawU = clamp((elapsed - p0.t) / dur, 0, 1);
          const u = p1.pose === 'run' && p1.arcH <= 12 ? easeInOutSine(rawU) : rawU;

          explorer.x = lerp(p0.x, p1.x, u);
          const baseLineY = lerp(p0.y, p1.y, u);
          const arcLift = Math.sin(rawU * Math.PI) * p1.arcH;
          explorer.y = baseLineY - arcLift;
          explorer.pose = p1.pose;
          explorer.facing = p1.x >= p0.x ? 1 : -1;

          if (p1.pose === 'glide') {
            explorer.lean = 0.26;
            explorer.windSpiritBoost = Math.max(explorer.windSpiritBoost, 0.85);
            if (Math.random() < 0.45) {
              spawnWindSparkles(explorer.x - 10, explorer.y - 16, 1);
            }
          } else if (p1.pose === 'jump') {
            explorer.lean = 0.16;
            if (rawU < 0.15) {
              explorer.squashX = 0.88;
              explorer.squashY = 1.14;
            } else if (rawU > 0.88) {
              explorer.squashX = 1.14;
              explorer.squashY = 0.88;
            }
            if (p1.epsBoost && Math.random() < 0.4) {
              spawnWindSparkles(explorer.x - 8, explorer.y - 14, 1);
            }
          } else {
            explorer.lean = 0.13;
          }

          // Flex wooden plank or spring pad when Explorer lands near a stone
          if (p1.stoneIdx >= 0 && stage.stones[p1.stoneIdx] && rawU > 0.72) {
            const st = stage.stones[p1.stoneIdx];
            st.stepFlex = Math.sin(((rawU - 0.72) / 0.28) * Math.PI) * 5.5;
          }
          if (p0.stoneIdx >= 0 && stage.stones[p0.stoneIdx] && rawU < 0.25) {
            const st = stage.stones[p0.stoneIdx];
            st.stepFlex = Math.sin((1 - rawU / 0.25) * Math.PI * 0.5) * 4.5;
          }
        } else {
          // Arrived at the Right Cliff Shrine!
          explorer.x = layout.goalStandX;
          const hopWave = Math.max(0, Math.sin((elapsed - (stage.runEndAt - stage.runStartAt)) * 5.2));
          const damp = Math.exp(-Math.max(0, elapsed - (stage.runEndAt - stage.runStartAt)) * 1.3);
          explorer.y = layout.cliffY - hopWave * 11 * damp;
          explorer.pose = 'celebrate';
          explorer.lean = -0.04;

          if (!stage.shrineLit) {
            stage.shrineLit = true;
            launchVictoryCelebration(layout.shrineX, layout.cliffY);
            spawnDustBurst(explorer.x, layout.cliffY, 6);
          }
          stage.shrineGlow = lerp(stage.shrineGlow, 1, Math.min(1, dt * 4.5));

          // Ambient Shrine fireflies & occasional falling autumn leaves while lit
          if (Math.random() < dt * 3.2) {
            const isLeaf = Math.random() < 0.35;
            pushParticle({
              kind: isLeaf ? 'leaf' : 'firefly',
              x: layout.shrineX + (Math.random() - 0.5) * 68,
              y: layout.cliffY - 18 - Math.random() * 58,
              vx: (Math.random() - 0.5) * 16 - (isLeaf ? 10 : 0),
              vy: isLeaf ? 14 + Math.random() * 14 : -12 - Math.random() * 14,
              gravity: isLeaf ? 5 : -2,
              phase: Math.random() * Math.PI * 2,
              rot: Math.random() * Math.PI,
              vRot: (Math.random() - 0.5) * 2.5,
              size: isLeaf ? 3.8 : 2.3,
              color: isLeaf ? '#C84B31' : '#F6C95E',
              life: 2.4,
              maxLife: 2.4,
            });
          }

          if (!stage.completionFired) {
            stage.completionFired = true;
            if (typeof callbacks.onLevelComplete === 'function') {
              callbacks.onLevelComplete({
                levelId,
                tokens: stage.tokens.slice(),
                treeIdx: stage.treeIdx,
                isAmbiguous: stage.isAmbiguous,
              });
            }
          }
        }
      } else if (stage.mode === 'rejected') {
        const elapsed = clock - stage.startedAt;
        if (elapsed < 0.48) {
          const u = easeOutCubic(elapsed / 0.48);
          explorer.x = lerp(layout.startStandX, layout.edgeStandX, u);
          explorer.y = layout.cliffY;
          explorer.pose = 'run';
          explorer.lean = 0.12;
        } else {
          explorer.x = layout.edgeStandX;
          explorer.y = layout.cliffY;
          explorer.pose = 'puzzled';
          explorer.lean = -0.05;
          explorer.questionAlpha = lerp(explorer.questionAlpha, 1, Math.min(1, dt * 7));

          if (!stage.pebblesSpawned && elapsed >= 0.54) {
            stage.pebblesSpawned = true;
            spawnCrumblePebbles(stage.rejectedRibs);
            spawnDustBurst(layout.edgeStandX + 10, layout.cliffY, 5);
          }
        }
      }

      explorer.vx = (explorer.x - prevX) / Math.max(0.001, dt);
      explorer.vy = (explorer.y - prevY) / Math.max(0.001, dt);
      if (explorer.pose === 'run') {
        explorer.stridePhase += dt * 16.5;
      } else {
        explorer.stridePhase += dt * 3.0;
      }

      updateScarfPhysics(dt);
    }

    function updateAmbientAndFX(dt, layout) {
      // Clouds drift lazily
      for (let i = 0; i < clouds.length; i++) {
        clouds[i].ux += clouds[i].speed * dt;
        if (clouds[i].ux > 1.18) clouds[i].ux = -0.18;
      }

      // Dandelions in Level 2 (and light breeze motes elsewhere)
      for (let i = 0; i < dandelions.length; i++) {
        const d = dandelions[i];
        d.ux += (d.speedX * dt) / Math.max(360, width);
        if (d.ux > 1.08) d.ux = -0.08;
      }

      // Rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          rings.splice(i, 1);
          continue;
        }
        const p = 1 - r.life / r.maxLife;
        r.r = lerp(6, r.maxR, easeOutCubic(p));
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += (p.gravity || 0) * dt;
        if (p.kind === 'firefly') {
          p.x += (p.vx + Math.sin(clock * 4 + (p.phase || 0)) * 14) * dt;
          p.y += p.vy * dt;
        } else if (p.kind === 'leaf') {
          p.x += (p.vx + Math.sin(clock * 3.2 + (p.phase || 0)) * 22) * dt;
          p.y += p.vy * dt;
          p.rot = (p.rot || 0) + (p.vRot || 1.5) * dt;
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.vRot) p.rot = (p.rot || 0) + p.vRot * dt;
        }

        // Splash pebble gently if hitting canyon water
        if (p.kind === 'pebble' && p.y >= layout.waterY) {
          rings.push({
            x: p.x,
            y: layout.waterY,
            r: 2,
            maxR: 18,
            color: 'rgba(250, 247, 240, 0.55)',
            life: 0.45,
            maxLife: 0.45,
          });
          particles.splice(i, 1);
        }
      }

      // Victory birds
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += (b.vy + Math.sin(clock * 3 + b.wingPhase) * 6) * dt;
        b.wingPhase += dt * 11.5;
        if (b.life <= 0 || b.x < -60 || b.y < -60) {
          birds.splice(i, 1);
        }
      }
    }

    function update(dt) {
      clock += dt;
      const layout = getSceneLayout();

      // Trigger golden key-lock ring when root keystone locks in accepted mode
      if (stage.mode === 'accepted' && stage.primaryArch && !stage.primaryArch._crownRingFired) {
        const elapsed = clock - stage.startedAt;
        if (elapsed >= stage.primaryArch.lockCompleteAt) {
          stage.primaryArch._crownRingFired = true;
          const rootNode = stage.primaryArch.rootObj;
          const rx = layout.leftCliffX + rootNode.uFrac * layout.gapW;
          const ry = layout.archApexY;
          rings.push({
            x: rx,
            y: ry,
            r: 8,
            maxR: 46,
            color: '#2D6A4F',
            life: 0.55,
            maxLife: 0.55,
          });
        }
      }

      updateExplorer(dt, layout);
      updateAmbientAndFX(dt, layout);
    }

    // --------------------------------------------------------------------------
    // HAND-CRAFTED 2D ILLUSTRATED DIORAMA RENDERING
    // --------------------------------------------------------------------------
    function getActiveBiomePalette() {
      const biome = BIOMES[levelId] || BIOMES.level_1;
      const pal = theme === 'dark' ? biome.dark : biome.light;
      return { biome, pal };
    }

    function drawSkyAndClouds(biome, pal, layout) {
      const grad = ctx.createLinearGradient(0, 0, 0, layout.waterY + 60);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.52, pal.skyMid);
      grad.addColorStop(1, pal.skyBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Sun / Warm Twilight Moon Disc with soft editorial halo
      const sunX = width * (biome.id === 'level_5' ? 0.5 : 0.74);
      const sunY = Math.max(66, layout.cliffY * 0.34);
      const sunR = clamp(width * 0.046, 28, 46);

      const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.8);
      halo.addColorStop(0, pal.sunHalo);
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sunCore;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Paper-cut layered clouds
      ctx.fillStyle = pal.cloud;
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const cx = c.ux * width;
        const cy = c.uy * layout.cliffY + 18;
        const s = c.scale;
        ctx.beginPath();
        ctx.arc(cx, cy, 18 * s, Math.PI, Math.PI * 2);
        ctx.arc(cx + 18 * s, cy - 6 * s, 22 * s, Math.PI, Math.PI * 2);
        ctx.arc(cx + 40 * s, cy + 1 * s, 15 * s, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawRidgePolygon(points, baseBottomY, fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      ctx.moveTo(0, baseBottomY);
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        if (i === 0) {
          ctx.lineTo(p[0] * width, p[1]);
        } else {
          const prev = points[i - 1];
          const midX = (prev[0] + p[0]) * 0.5 * width;
          const midY = (prev[1] + p[1]) * 0.5;
          ctx.quadraticCurveTo(prev[0] * width, prev[1], midX, midY);
        }
      }
      const last = points[points.length - 1];
      ctx.lineTo(last[0] * width, last[1]);
      ctx.lineTo(width, baseBottomY);
      ctx.closePath();
      ctx.fill();
    }

    function drawParallaxMountainsAndLandmarks(biome, pal, layout) {
      const baseH = layout.waterY + 30;
      const cY = layout.cliffY;

      // Layer 1: Far misty mountain range
      drawRidgePolygon(
        [
          [0.0, cY - 78],
          [0.18, cY - 142],
          [0.36, cY - 96],
          [0.54, cY - 154],
          [0.74, cY - 108],
          [0.9, cY - 148],
          [1.0, cY - 92],
        ],
        baseH,
        pal.hillFar
      );

      // Layer 2: Mid mountain ridge
      drawRidgePolygon(
        [
          [0.0, cY - 46],
          [0.14, cY - 94],
          [0.31, cY - 58],
          [0.49, cY - 88],
          [0.67, cY - 52],
          [0.84, cY - 98],
          [1.0, cY - 56],
        ],
        baseH,
        pal.hillMid
      );

      // Biome-specific mid-ground architectural silhouettes!
      if (biome.id === 'level_2') {
        // Gentle pastoral wooden windmill turning on the sunlit meadow ridge
        const wx = width * 0.82;
        const wy = cY - 86;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.fillStyle = pal.hillNear;
        ctx.beginPath();
        ctx.moveTo(-9, 34);
        ctx.lineTo(-5, 0);
        ctx.lineTo(5, 0);
        ctx.lineTo(9, 34);
        ctx.closePath();
        ctx.fill();

        ctx.translate(0, 3);
        ctx.rotate(clock * 0.65);
        ctx.strokeStyle = pal.hillNear;
        ctx.lineWidth = 2;
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -22);
          ctx.stroke();
          ctx.strokeRect(1, -20, 5, 13);
        }
        ctx.restore();
      } else if (biome.hasPulleys) {
        // Level 3: Stepped sandstone aqueduct arches in the mid-ground canyon
        ctx.save();
        ctx.fillStyle = pal.hillNear;
        const aqY = cY - 38;
        const startX = layout.leftCliffX - 20;
        const span = (layout.gapW + 40) / 5;
        for (let i = 0; i < 5; i++) {
          const ax = startX + i * span;
          ctx.fillRect(ax, aqY, 8, 90);
          ctx.beginPath();
          ctx.arc(ax + span * 0.5, aqY + 18, span * 0.42, Math.PI, 0, false);
          ctx.lineTo(ax + span, aqY);
          ctx.lineTo(ax, aqY);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Layer 3: Near valley foothills
      drawRidgePolygon(
        [
          [0.0, cY - 12],
          [0.22, cY - 42],
          [0.42, cY + 12],
          [0.6, cY + 8],
          [0.79, cY - 38],
          [1.0, cY - 14],
        ],
        baseH,
        pal.hillNear
      );

      // Soft valley mist band above water
      const mistGrad = ctx.createLinearGradient(0, cY - 24, 0, layout.waterY);
      mistGrad.addColorStop(0, 'rgba(255,255,255,0)');
      mistGrad.addColorStop(1, pal.mist);
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, cY - 24, width, layout.waterY - (cY - 24));

      // Level 4: Crumbling mossy ruins (useless symbols left isolated in the misty gorge!)
      if (biome.hasRuins) {
        ctx.save();
        const r1x = layout.leftCliffX + layout.gapW * 0.28;
        const r2x = layout.leftCliffX + layout.gapW * 0.72;
        const baseRuinY = layout.waterY + 4;

        // Dead broken pillar tilted in mist
        ctx.save();
        ctx.translate(r1x, baseRuinY);
        ctx.rotate(-0.11);
        ctx.fillStyle = pal.cliffShade;
        ctx.fillRect(-11, -56, 22, 56);
        // Jagged broken top
        ctx.beginPath();
        ctx.moveTo(-11, -56);
        ctx.lineTo(-4, -64);
        ctx.lineTo(3, -54);
        ctx.lineTo(11, -61);
        ctx.lineTo(11, -56);
        ctx.closePath();
        ctx.fill();
        // Moss cap
        ctx.fillStyle = pal.cliffTurf;
        ctx.fillRect(-11, -42, 9, 5);
        ctx.restore();

        // Disconnected unreachable half-arch fragment
        ctx.save();
        ctx.translate(r2x, baseRuinY);
        ctx.fillStyle = pal.cliffShade;
        ctx.fillRect(-10, -50, 20, 50);
        ctx.strokeStyle = pal.cliffShade;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(-26, -50, 26, 0, -Math.PI * 0.58, true);
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      }

      // Level 3: Ancient Timber Pulley Towers with rotating wooden counterweight wheels!
      if (biome.hasPulleys) {
        drawPulleyTower(layout.leftCliffX - 64, layout.cliffY, 1, pal);
        drawPulleyTower(layout.rightCliffX + 92, layout.cliffY, -1, pal);
      }
    }

    function drawPulleyTower(x, groundY, dir, pal) {
      ctx.save();
      ctx.translate(x, groundY);
      // Timber A-frame mast
      ctx.strokeStyle = theme === 'dark' ? '#6E503B' : '#6B4C35';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-4, -76);
      ctx.lineTo(6, -76);
      ctx.lineTo(14, 0);
      ctx.moveTo(-10, -34);
      ctx.lineTo(10, -34);
      ctx.moveTo(-4, -72);
      ctx.lineTo(dir * 24, -66);
      ctx.stroke();

      // Hanging rope & stone counterweight
      const ropeX = dir * 22;
      const bob = Math.sin(clock * (1.8 + stage.pulleySpinBoost * 4)) * 5;
      ctx.strokeStyle = '#8C6D53';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ropeX, -66);
      ctx.lineTo(ropeX, -26 + bob);
      ctx.stroke();
      ctx.fillStyle = pal.cliffShade;
      roundRect(ctx, ropeX - 6, -26 + bob, 12, 14, 2);
      ctx.fill();

      // Rotating spoked wooden pulley wheel
      ctx.translate(dir * 2, -74);
      ctx.rotate(clock * (0.9 + stage.pulleySpinBoost * 3.8) * dir);
      ctx.strokeStyle = '#5C3D28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 6; s++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -13);
        ctx.stroke();
      }
      ctx.fillStyle = '#D48C24';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawWaterAndReflections(biome, pal, layout) {
      const wY = layout.waterY;
      const waterH = height - wY;
      if (waterH <= 0) return;

      const wGrad = ctx.createLinearGradient(0, wY, 0, height);
      wGrad.addColorStop(0, pal.waterTop);
      wGrad.addColorStop(1, pal.waterBot);
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, wY, width, waterH);

      // Calm Lake Reflections (especially rich in Level 5 Twin-Tier Lake Sanctuary!)
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.leftCliffX - 10, wY, layout.gapW + 20, waterH);
      ctx.clip();

      const reflAlpha = biome.hasTwinLake ? 0.28 : 0.14;
      // Reflect stepping stones & Low Twin-Span Viaduct piers in the water
      if (stage.stones.length > 0 && stage.mode !== 'idle') {
        ctx.globalAlpha = reflAlpha;
        ctx.fillStyle = pal.archHighlight;
        for (let i = 0; i < stage.stones.length; i++) {
          const st = stage.stones[i];
          const distAbove = Math.max(4, wY - st.y);
          const ry = wY + distAbove * 0.42;
          const shimmer = Math.sin(clock * 3.2 + i) * 3;
          roundRect(ctx, st.x - st.w * 0.42 + shimmer, ry, st.w * 0.84, 7, 3);
          ctx.fill();
        }
      }

      // Reflect Explorer & Terracotta Scarf in Level 5 serene cobalt lake!
      if (biome.hasTwinLake) {
        const distExp = Math.max(2, wY - explorer.y);
        const reflY = wY + distExp * 0.44;
        if (reflY < height - 6) {
          ctx.globalAlpha = 0.26;
          ctx.fillStyle = '#F5EFE4';
          ctx.beginPath();
          ctx.ellipse(
            explorer.x + Math.sin(clock * 4) * 2,
            reflY + 8,
            7,
            11,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.fillStyle = '#C84B31';
          ctx.fillRect(explorer.x - 16, reflY + 4, 14, 4);
        }
      }

      // Reflect lit Shrine Lantern golden shimmer on right water edge
      if (stage.shrineLit) {
        ctx.globalAlpha = 0.34 * stage.shrineGlow;
        ctx.fillStyle = '#F6C95E';
        for (let k = 0; k < 5; k++) {
          const rw = 26 - k * 4;
          const rx = layout.rightCliffX - 18 + Math.sin(clock * 3.8 + k * 1.3) * 5;
          ctx.fillRect(rx - rw * 0.5, wY + 8 + k * 8, rw, 2.5);
        }
      }

      // Subtle sunlit horizontal water ripples
      ctx.globalAlpha = biome.hasTwinLake ? 0.24 : 0.18;
      ctx.strokeStyle = '#FAF7F0';
      ctx.lineWidth = 1.2;
      for (let r = 0; r < 9; r++) {
        const rx = layout.leftCliffX + ((r * 0.13 + clock * 0.02) % 0.88) * layout.gapW;
        const ry = wY + 10 + (r % 4) * 14;
        const len = 18 + (r % 3) * 12;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + len, ry);
        ctx.stroke();
      }
      ctx.restore();
    }

    // --------------------------------------------------------------------------
    // ARCHITECTURAL BINARY ARCHWAY (`B + C → A` locking into Keystone `S`)
    // --------------------------------------------------------------------------
    function getArchNodePos(node, archPlan, layout, isGhost) {
      const x =
        node.level === 0 && stage.stones[node.leafIdx]
          ? stage.stones[node.leafIdx].x
          : layout.leftCliffX + node.uFrac * layout.gapW;

      if (node.level === 0) {
        const baseStoneY = stage.stones[node.leafIdx]
          ? stage.stones[node.leafIdx].y
          : layout.cliffY;
        return { x, y: baseStoneY - 10 };
      }

      const topY = layout.archApexY + (isGhost ? 6 : 0);
      const lowY = layout.archSpringY;
      const frac =
        archPlan.maxLevel <= 1 ? 1 : (node.level - 1) / Math.max(1, archPlan.maxLevel - 1);
      let y = lerp(lowY, topY, frac);

      // Slight vertical stagger on level-1 colonnette caps if 4+ tokens to prevent pill touch
      if (node.level === 1 && stage.stones.length >= 4 && !node.isRoot) {
        const idx = node.childrenIds.length > 0 ? archPlan.nodes[node.childrenIds[0]].leafIdx : 0;
        if (idx % 2 === 1) y -= 13;
      }
      return { x, y };
    }

    function drawPointedArchRib(x1, y1, x2, y2, progress, strokeMain, strokeEdge, isDashed) {
      const p = clamp(progress, 0, 1);
      if (p <= 0.01) return;

      const ctrlX = lerp(x1, x2, 0.22);
      const ctrlY = lerp(y1, y2, 0.78) - 10;

      ctx.save();
      if (isDashed) {
        ctx.setLineDash([5, 4]);
      }

      // Sample partial quadratic curve smoothly up to `p`
      const steps = 16;
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const t = (s / steps) * p;
        const omt = 1 - t;
        const px = omt * omt * x1 + 2 * omt * t * ctrlX + t * t * x2;
        const py = omt * omt * y1 + 2 * omt * t * ctrlY + t * t * y2;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      if (!isDashed) {
        ctx.strokeStyle = strokeEdge;
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.strokeStyle = strokeMain;
      ctx.lineWidth = isDashed ? 1.8 : 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    function renderArchTree(archPlan, layout, pal, isGhost) {
      if (!archPlan) return;
      const elapsed = isGhost ? 99 : clock - stage.startedAt;
      const positions = archPlan.nodes.map((n) => getArchNodePos(n, archPlan, layout, isGhost));

      ctx.save();
      if (isGhost) {
        ctx.globalAlpha = theme === 'dark' ? 0.24 : 0.22;
      }

      const ribFill = isGhost
        ? '#2B597A'
        : theme === 'dark'
        ? '#C8B092'
        : '#D8C09E';
      const ribEdge = theme === 'dark' ? '#191715' : '#4A3B2C';

      // 1. Draw architectural colonnettes (A -> a) & pointed binary arches (A -> B C)
      for (let i = 0; i < archPlan.arches.length; i++) {
        const a = archPlan.arches[i];
        const dur = Math.max(0.08, a.lockAt - a.activateAt);
        const prog = isGhost ? 1 : easeOutCubic((elapsed - a.activateAt) / dur);
        if (prog <= 0.01) continue;

        const pTo = positions[a.toId];
        if (a.type === 'pier') {
          const pFrom = positions[a.fromId];
          const curY = lerp(pFrom.y, pTo.y, prog);
          ctx.save();
          if (isGhost) ctx.setLineDash([4, 4]);
          ctx.strokeStyle = isGhost ? '#2B597A' : 'rgba(110, 92, 73, 0.55)';
          ctx.lineWidth = isGhost ? 1.5 : 2.2;
          ctx.beginPath();
          ctx.moveTo(pFrom.x, pFrom.y);
          ctx.lineTo(pTo.x, curY);
          ctx.stroke();
          ctx.restore();
        } else if (a.type === 'binary_arch') {
          for (let k = 0; k < a.childIds.length; k++) {
            const pChild = positions[a.childIds[k]];
            drawPointedArchRib(
              pChild.x,
              pChild.y,
              pTo.x,
              pTo.y,
              prog,
              ribFill,
              ribEdge,
              isGhost
            );
          }
        }
      }

      // 2. Draw Keystone & Capital Medallions (zero wordy text — clean symbols only!)
      if (!isGhost) {
        for (let i = 0; i < archPlan.nodes.length; i++) {
          const n = archPlan.nodes[i];
          if (n.level === 0) continue;

          const appear = easeOutBack((elapsed - n.activateAt) / 0.18);
          if (appear <= 0.01) continue;

          const pos = positions[i];
          const isRoot = Boolean(n.isRoot);
          const isHelper = n.kind === 'helper';

          const fontSpec = isRoot
            ? '700 11.5px "JetBrains Mono", monospace'
            : '600 10px "JetBrains Mono", monospace';
          ctx.font = fontSpec;
          const tw = ctx.measureText(n.label).width;
          const pw = Math.max(isRoot ? 36 : 26, Math.ceil(tw) + (isRoot ? 18 : 12));
          const ph = isRoot ? 24 : 19;

          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.scale(appear, appear);

          // Tactile offset drop shadow
          ctx.fillStyle = 'rgba(31, 36, 33, 0.14)';
          roundRect(ctx, -pw * 0.5, -ph * 0.5 + 2, pw, ph, isRoot ? 6 : ph * 0.5);
          ctx.fill();

          // Keystone fill & pigment border
          if (isRoot) {
            ctx.fillStyle = theme === 'dark' ? '#243B30' : '#E7F3ED';
            ctx.strokeStyle = '#2D6A4F';
            ctx.lineWidth = 2.0;
          } else if (isHelper) {
            ctx.fillStyle = theme === 'dark' ? '#23323D' : '#EDF3F8';
            ctx.strokeStyle = '#2B597A';
            ctx.lineWidth = 1.5;
          } else {
            ctx.fillStyle = theme === 'dark' ? '#2D2A26' : '#FAF7F0';
            ctx.strokeStyle = theme === 'dark' ? '#D5CBB8' : '#1F2421';
            ctx.lineWidth = 1.5;
          }

          roundRect(ctx, -pw * 0.5, -ph * 0.5, pw, ph, isRoot ? 6 : ph * 0.5);
          ctx.fill();
          ctx.stroke();

          // Warm ochre keystone pin on root S
          if (isRoot) {
            ctx.fillStyle = '#D48C24';
            ctx.beginPath();
            ctx.arc(0, -ph * 0.5 - 3, 3, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = isRoot
            ? theme === 'dark'
              ? '#E8F5EE'
              : '#193F2E'
            : isHelper
            ? theme === 'dark'
              ? '#DCEBF5'
              : '#1D425C'
            : theme === 'dark'
            ? '#F2ECE1'
            : '#1F2421';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.label, 0, 0.5);
          ctx.restore();
        }
      }

      ctx.restore();
    }

    function renderRejectedArches(layout) {
      const elapsed = clock - stage.startedAt;
      const apexX = (layout.leftCliffX + layout.rightCliffX) * 0.5;
      const apexY = layout.archApexY + 18;

      ctx.save();
      // Ghostly unreached keystone S outline
      const ghostFade = elapsed < 0.54 ? 0.55 : Math.max(0, 0.55 - (elapsed - 0.54) * 0.6);
      if (ghostFade > 0.02) {
        ctx.globalAlpha = ghostFade;
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = '#C84B31';
        ctx.lineWidth = 1.6;
        roundRect(ctx, apexX - 20, apexY - 11, 40, 22, 6);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#C84B31';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('S', apexX, apexY + 0.5);
      }

      // Incomplete ribs rising then cracking at 0.54s
      if (elapsed < 0.56) {
        const grow = easeOutCubic(Math.min(1, elapsed / 0.38));
        const shake = elapsed > 0.36 ? Math.sin(clock * 55) * 2.5 : 0;
        ctx.globalAlpha = 0.88;
        for (let i = 0; i < stage.rejectedRibs.length; i++) {
          const r = stage.rejectedRibs[i];
          drawPointedArchRib(
            r.x1 + shake,
            r.y1,
            r.x2 + shake,
            r.y2,
            grow,
            '#C84B31',
            '#5C2A1E',
            false
          );
        }
      }
      ctx.restore();
    }

    // --------------------------------------------------------------------------
    // CLIFFS, TREES, SWAYING GRASS & FAR-CLIFF SHRINE LANTERN
    // --------------------------------------------------------------------------
    function drawProceduralTree(x, groundY, scale, kind, phase, pal) {
      const sway = Math.sin(clock * 1.9 + phase) * 3.2 * scale;
      ctx.save();
      ctx.translate(x, groundY);

      // Trunk
      ctx.strokeStyle = '#5B4030';
      ctx.lineWidth = Math.max(2, 3.2 * scale);
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(sway * 0.25, -18 * scale);
      ctx.stroke();

      if (kind === 'cypress') {
        // Tall Mediterranean / Alto cypress spire
        ctx.fillStyle = pal.foliageDark;
        ctx.beginPath();
        ctx.moveTo(-9 * scale, -12 * scale);
        ctx.quadraticCurveTo(-10 * scale + sway * 0.4, -36 * scale, sway, -64 * scale);
        ctx.quadraticCurveTo(10 * scale + sway * 0.4, -36 * scale, 9 * scale, -12 * scale);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = pal.foliageLight;
        ctx.beginPath();
        ctx.moveTo(-2 * scale, -12 * scale);
        ctx.quadraticCurveTo(sway * 0.5, -38 * scale, sway, -64 * scale);
        ctx.quadraticCurveTo(9 * scale + sway * 0.4, -36 * scale, 8 * scale, -12 * scale);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'autumn' || kind === 'scrub') {
        // Rounded layered canopy (autumn terracotta/ochre in level 4, desert olive in level 3)
        const h = kind === 'autumn' ? 40 * scale : 28 * scale;
        ctx.fillStyle = pal.foliageDark;
        ctx.beginPath();
        ctx.arc(-5 * scale + sway * 0.6, -h * 0.72, 12 * scale, 0, Math.PI * 2);
        ctx.arc(6 * scale + sway * 0.6, -h * 0.68, 11 * scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.foliageLight;
        ctx.beginPath();
        ctx.arc(1 * scale + sway * 0.85, -h * 0.92, 12.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Layered Alpine Pine (Levels 1 & 5)
        for (let tier = 0; tier < 3; tier++) {
          const ty = (-14 - tier * 13) * scale;
          const tw = (17 - tier * 3.5) * scale;
          const th = 20 * scale;
          const tierSway = sway * (0.35 + tier * 0.32);

          ctx.fillStyle = pal.foliageDark;
          ctx.beginPath();
          ctx.moveTo(-tw, ty);
          ctx.lineTo(tierSway, ty - th);
          ctx.lineTo(tw, ty);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = pal.foliageLight;
          ctx.beginPath();
          ctx.moveTo(0, ty);
          ctx.lineTo(tierSway, ty - th);
          ctx.lineTo(tw, ty);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawCliffsAndShrine(biome, pal, layout) {
      const cY = layout.cliffY;
      const lx = layout.leftCliffX;
      const rx = layout.rightCliffX;

      // Left Cliff Massif
      ctx.fillStyle = pal.cliffFace;
      ctx.beginPath();
      ctx.moveTo(0, cY);
      ctx.lineTo(lx, cY);
      ctx.lineTo(lx - 8, cY + 34);
      ctx.lineTo(lx - 18, cY + 95);
      ctx.lineTo(lx - 6, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Left Cliff Chiseled Facet Shade
      ctx.fillStyle = pal.cliffShade;
      ctx.beginPath();
      ctx.moveTo(lx, cY);
      ctx.lineTo(lx - 26, cY + 18);
      ctx.lineTo(lx - 38, height);
      ctx.lineTo(lx - 6, height);
      ctx.lineTo(lx - 18, cY + 95);
      ctx.lineTo(lx - 8, cY + 34);
      ctx.closePath();
      ctx.fill();

      // Right Cliff Massif
      ctx.fillStyle = pal.cliffFace;
      ctx.beginPath();
      ctx.moveTo(width, cY);
      ctx.lineTo(rx, cY);
      ctx.lineTo(rx + 8, cY + 34);
      ctx.lineTo(rx + 18, cY + 95);
      ctx.lineTo(rx + 6, height);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.cliffShade;
      ctx.beginPath();
      ctx.moveTo(rx, cY);
      ctx.lineTo(rx + 26, cY + 18);
      ctx.lineTo(rx + 38, height);
      ctx.lineTo(rx + 6, height);
      ctx.lineTo(rx + 18, cY + 95);
      ctx.lineTo(rx + 8, cY + 34);
      ctx.closePath();
      ctx.fill();

      // Stone Bridge Abutment Corbels at Cliff Edges (Twin Upper + Lower Corbels in Level 5!)
      ctx.fillStyle = pal.archHighlight;
      roundRect(ctx, lx - 18, cY - 2, 22, 11, 2);
      ctx.fill();
      roundRect(ctx, rx - 4, cY - 2, 22, 11, 2);
      ctx.fill();

      if (biome.hasTwinLake || stage.routeVariant === 'low_viaduct') {
        ctx.fillStyle = pal.archStone;
        roundRect(ctx, lx - 14, cY + 30, 20, 10, 2);
        ctx.fill();
        roundRect(ctx, rx - 6, cY + 30, 20, 10, 2);
        ctx.fill();
      }

      // Turf Top Lip along both cliffs
      ctx.fillStyle = pal.cliffTurf;
      roundRect(ctx, -6, cY - 4, lx - 10, 8, 4);
      ctx.fill();
      roundRect(ctx, rx + 14, cY - 4, width - rx, 8, 4);
      ctx.fill();

      // Swaying Trees on Left & Right Cliffs
      for (let i = 0; i < cliffTreesLeft.length; i++) {
        const t = cliffTreesLeft[i];
        const tx = lx + t.dx;
        if (tx > 12) drawProceduralTree(tx, cY - 2, t.scale, biome.treeKind, t.phase, pal);
      }
      for (let i = 0; i < cliffTreesRight.length; i++) {
        const t = cliffTreesRight[i];
        const tx = rx + t.dx;
        if (tx < width - 12) drawProceduralTree(tx, cY - 2, t.scale, biome.treeKind, t.phase, pal);
      }

      // Swaying Tall Grass Blades (extra lush in Level 2 Meadow!)
      const grassCount = biome.id === 'level_2' ? 14 : 7;
      ctx.strokeStyle = pal.cliffTurf;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let g = 0; g < grassCount; g++) {
        const gxL = lx - 24 - g * 11;
        if (gxL > 6) {
          const bend = Math.sin(clock * 3.1 + g * 0.7) * 4.5;
          ctx.beginPath();
          ctx.moveTo(gxL, cY - 2);
          ctx.quadraticCurveTo(gxL + bend * 0.5, cY - 9, gxL + bend, cY - 14 - (g % 3) * 3);
          ctx.stroke();
        }
        const gxR = rx + 22 + g * 12;
        if (gxR < width - 6) {
          const bend = Math.sin(clock * 3.1 + g * 0.9 + 1) * 4.5;
          ctx.beginPath();
          ctx.moveTo(gxR, cY - 2);
          ctx.quadraticCurveTo(gxR + bend * 0.5, cY - 9, gxR + bend, cY - 13 - (g % 3) * 3);
          ctx.stroke();
        }
      }

      // Far Cliff Goal: Warm-Ochre Stone Shrine Lantern (#D48C24)
      drawShrineLantern(layout.shrineX, cY, pal);
    }

    function drawShrineLantern(x, groundY, pal) {
      ctx.save();
      ctx.translate(x, groundY);

      // Warm golden radial aura when ignited!
      if (stage.shrineGlow > 0.01) {
        const pulse = 1 + Math.sin(clock * 4.2) * 0.08;
        const r = 56 * pulse * stage.shrineGlow;
        const aura = ctx.createRadialGradient(0, -34, 4, 0, -34, r);
        aura.addColorStop(0, `rgba(246, 201, 94, ${(0.58 * stage.shrineGlow).toFixed(2)})`);
        aura.addColorStop(0.55, `rgba(212, 140, 36, ${(0.22 * stage.shrineGlow).toFixed(2)})`);
        aura.addColorStop(1, 'rgba(212, 140, 36, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -34, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stepped stone pedestal
      ctx.fillStyle = pal.cliffDeep;
      roundRect(ctx, -16, -6, 32, 6, 2);
      ctx.fill();
      ctx.fillStyle = pal.archStone;
      roundRect(ctx, -11, -13, 22, 7, 2);
      ctx.fill();

      // Pillar shaft
      ctx.fillStyle = pal.archHighlight;
      ctx.fillRect(-5.5, -27, 11, 14);

      // Lantern stone fire-box shelf
      ctx.fillStyle = pal.archStone;
      roundRect(ctx, -10, -30, 20, 4, 1.5);
      ctx.fill();

      // Lantern window chamber
      ctx.fillStyle = stage.shrineLit ? '#FFF4D2' : theme === 'dark' ? '#2B2722' : '#E5DEC9';
      ctx.strokeStyle = pal.cliffDeep;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-7.5, -43, 15, 13);
      ctx.strokeRect(-7.5, -43, 15, 13);

      // Ignited Warm-Ochre Flame Core (#D48C24)
      if (stage.shrineLit) {
        const flicker = Math.sin(clock * 11) * 1.1;
        ctx.fillStyle = '#D48C24';
        ctx.beginPath();
        ctx.moveTo(0, -41 + flicker * 0.5);
        ctx.quadraticCurveTo(5, -36, 0, -31);
        ctx.quadraticCurveTo(-5, -36, 0, -41 + flicker * 0.5);
        ctx.fill();
      }

      // Curved pagoda stone cap & finial
      ctx.fillStyle = pal.cliffDeep;
      ctx.beginPath();
      ctx.moveTo(-15, -43);
      ctx.quadraticCurveTo(0, -54, 15, -43);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = stage.shrineLit ? '#D48C24' : pal.archStone;
      ctx.beginPath();
      ctx.arc(0, -53, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // --------------------------------------------------------------------------
    // CANYON STEPPING-STONES, TIMBER PLANKS, SPRING PADS & ε WIND SPIRITS
    // --------------------------------------------------------------------------
    function renderCanyonStructures(biome, pal, layout) {
      const isPreview = stage.mode === 'preview';
      const isRejected = stage.mode === 'rejected';
      const elapsed = clock - stage.startedAt;

      if (isRejected && elapsed > 0.56) {
        return; // Crumbled away into pebbles!
      }

      // Low Twin-Span Viaduct Arcade Substructure (Level 5 / `treeIdx = 1`)
      if (!isPreview && !isRejected && stage.routeVariant === 'low_viaduct' && stage.stones.length > 0) {
        ctx.save();
        const buildAlpha = clamp(elapsed / 0.35, 0, 1);
        ctx.globalAlpha = buildAlpha * 0.92;
        ctx.fillStyle = pal.archStone;
        const deckY = layout.cliffY + 34;

        // Continuous stone viaduct parapet & twin piers into the calm cobalt lake
        ctx.fillRect(layout.leftCliffX - 6, deckY, layout.gapW + 12, 7);
        const pierXs = [
          layout.leftCliffX + layout.gapW * 0.25,
          layout.leftCliffX + layout.gapW * 0.5,
          layout.leftCliffX + layout.gapW * 0.75,
        ];
        for (let p = 0; p < pierXs.length; p++) {
          ctx.fillRect(pierXs[p] - 6, deckY + 6, 12, Math.max(12, layout.waterY - deckY - 4));
        }
        ctx.restore();
      }

      // Pure ε Wind Bridge when empty string is accepted
      if (stage.mode === 'accepted' && stage.stones.length === 0) {
        drawGoldenWindBridge(layout.leftCliffX, layout.rightCliffX, layout.cliffY);
      }

      // Draw each token structure
      for (let i = 0; i < stage.stones.length; i++) {
        const st = stage.stones[i];
        const popScale = easeOutBack(clamp((clock - st.popAt) / 0.24, 0.05, 1));
        const flexY = st.stepFlex || 0;

        ctx.save();
        ctx.translate(st.x, st.y + flexY);
        ctx.scale(popScale, popScale);

        if (isPreview) {
          // Ghostly architectural blueprint stepping-stone
          ctx.fillStyle =
            theme === 'dark' ? 'rgba(43, 89, 122, 0.22)' : 'rgba(250, 247, 240, 0.72)';
          ctx.strokeStyle = st.kind === 'wind' ? '#D48C24' : '#2B597A';
          ctx.lineWidth = 1.75;
          ctx.setLineDash([5, 4]);
          roundRect(ctx, -st.w * 0.5, -2, st.w, 14, 5);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          drawSubtleStoneGlyph(st.kind, st.token, true);
        } else {
          // Solidified hand-crafted physical structure!
          if (st.kind === 'plank') {
            // Timber bridge span with rope bindings & subtle rail posts
            ctx.fillStyle = '#6E4B32';
            roundRect(ctx, -st.w * 0.5 - 3, 0, st.w + 6, 10, 3);
            ctx.fill();
            ctx.fillStyle = '#9C704C';
            roundRect(ctx, -st.w * 0.5 - 1, 0, st.w + 2, 5, 2);
            ctx.fill();
            // Rope lashings
            ctx.fillStyle = '#D48C24';
            ctx.fillRect(-st.w * 0.36, -1, 4, 11);
            ctx.fillRect(st.w * 0.36 - 4, -1, 4, 11);
          } else if (st.kind === 'spring') {
            // Carved stone base + coiled bronze-ochre spring pad
            ctx.fillStyle = pal.archStone;
            roundRect(ctx, -st.w * 0.44, 6, st.w * 0.88, 12, 3);
            ctx.fill();
            // Coiled bronze leaf spring
            ctx.strokeStyle = '#D48C24';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-10, 6);
            ctx.lineTo(10, 2);
            ctx.lineTo(-10, -1);
            ctx.stroke();
            // Terracotta launch cap
            ctx.fillStyle = '#C84B31';
            roundRect(ctx, -st.w * 0.46, -4, st.w * 0.92, 6, 3);
            ctx.fill();
          } else if (st.kind === 'wind') {
            // Swirling Golden-Sage Updraft Current
            for (let w = 0; w < 3; w++) {
              const wy = -6 + w * 7 + Math.sin(clock * 5 + w + i) * 2.5;
              const ww = st.w * (0.88 - w * 0.16);
              ctx.strokeStyle = w === 0 ? '#D48C24' : '#2D6A4F';
              ctx.globalAlpha = 0.78 - w * 0.18;
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.moveTo(-ww * 0.5, wy);
              ctx.quadraticCurveTo(0, wy - 6, ww * 0.5, wy);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          } else if (st.kind === 'joint') {
            // Octagonal Masonry Connector Pier ("nối") with brass keystone rivet
            ctx.fillStyle = pal.archStone;
            roundRect(ctx, -st.w * 0.45, 0, st.w * 0.9, 18, 4);
            ctx.fill();
            ctx.fillStyle = pal.archHighlight;
            roundRect(ctx, -st.w * 0.48, -2, st.w * 0.96, 7, 3);
            ctx.fill();
            ctx.fillStyle = '#D48C24';
            ctx.beginPath();
            ctx.arc(0, 8, 3.6, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Carved Stone Stepping Pillar ("bước" or custom terminal)
            ctx.fillStyle = pal.archStone;
            roundRect(ctx, -st.w * 0.44, 3, st.w * 0.88, 22, 4);
            ctx.fill();
            ctx.fillStyle = pal.archHighlight;
            roundRect(ctx, -st.w * 0.48, -1, st.w * 0.96, 8, 3);
            ctx.fill();
            ctx.fillStyle = pal.cliffTurf;
            roundRect(ctx, -st.w * 0.36, -2.5, st.w * 0.42, 3.5, 2);
            ctx.fill();
          }
        }

        ctx.restore();
      }

      // Render Golden `ε` Wind-Spirit Rings at exact nullable derivation sites!
      if (stage.mode === 'accepted' && stage.epsSites.length > 0) {
        for (let e = 0; e < stage.epsSites.length; e++) {
          const site = stage.epsSites[e];
          let ex = (layout.leftCliffX + layout.rightCliffX) * 0.5;
          let ey = layout.cliffY - 18;
          if (stage.stones.length > 0) {
            if (site.beforeTokenIdx <= 0) {
              ex = (layout.leftCliffX + stage.stones[0].x) * 0.5;
              ey = stage.stones[0].y - 18;
            } else if (site.beforeTokenIdx >= stage.stones.length) {
              ex = (stage.stones[stage.stones.length - 1].x + layout.rightCliffX) * 0.5;
              ey = stage.stones[stage.stones.length - 1].y - 18;
            } else {
              const sA = stage.stones[site.beforeTokenIdx - 1];
              const sB = stage.stones[site.beforeTokenIdx];
              ex = (sA.x + sB.x) * 0.5;
              ey = (sA.y + sB.y) * 0.5 - 18;
            }
          }
          drawEpsilonWindVortex(ex, ey);
        }
      }
    }

    function drawSubtleStoneGlyph(kind, token, isBlueprint) {
      ctx.save();
      ctx.strokeStyle = isBlueprint ? '#2B597A' : '#1F2421';
      ctx.fillStyle = isBlueprint ? '#2B597A' : '#1F2421';
      ctx.lineWidth = 1.5;
      if (kind === 'spring') {
        ctx.beginPath();
        ctx.moveTo(-5, 7);
        ctx.lineTo(0, 2);
        ctx.lineTo(5, 7);
        ctx.stroke();
      } else if (kind === 'wind') {
        ctx.strokeStyle = '#D48C24';
        ctx.beginPath();
        ctx.moveTo(-7, 5);
        ctx.quadraticCurveTo(0, 1, 7, 5);
        ctx.stroke();
      } else if (kind === 'plank') {
        ctx.beginPath();
        ctx.moveTo(-8, 5);
        ctx.lineTo(8, 5);
        ctx.stroke();
      } else if ([...token].length === 1) {
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(token, 0, 5.5);
      } else {
        ctx.beginPath();
        ctx.arc(0, 5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawEpsilonWindVortex(x, y) {
      ctx.save();
      ctx.translate(x, y + Math.sin(clock * 3.6) * 3.5);

      // Rotating dashed golden wind ring
      ctx.save();
      ctx.rotate(clock * 1.4);
      ctx.strokeStyle = '#D48C24';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Warm ivory/gold core badge with crisp `ε`
      ctx.fillStyle = theme === 'dark' ? 'rgba(56, 46, 30, 0.92)' : 'rgba(253, 245, 228, 0.92)';
      ctx.strokeStyle = '#D48C24';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillStyle = theme === 'dark' ? '#F7DFA8' : '#9A610E';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(EPSILON, 0, 0.5);

      // Trailing golden wind ribbon
      ctx.strokeStyle = 'rgba(212, 140, 36, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-28, 6);
      ctx.quadraticCurveTo(0, -12 + Math.sin(clock * 4) * 4, 28, 4);
      ctx.stroke();

      ctx.restore();
    }

    function drawGoldenWindBridge(x1, x2, y) {
      ctx.save();
      for (let r = 0; r < 3; r++) {
        ctx.strokeStyle = r === 0 ? '#D48C24' : 'rgba(212, 140, 36, 0.45)';
        ctx.lineWidth = r === 0 ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x1, y - 4 + r * 5);
        ctx.quadraticCurveTo(
          (x1 + x2) * 0.5,
          y - 24 + Math.sin(clock * 3.5 + r) * 5,
          x2,
          y - 4 + r * 5
        );
        ctx.stroke();
      }
      drawEpsilonWindVortex((x1 + x2) * 0.5, y - 18);
      ctx.restore();
    }

    // --------------------------------------------------------------------------
    // EXPRESSIVE 2D EXPLORER + 8-SEGMENT VERLET TERRACOTTA SCARF (#C84B31)
    // --------------------------------------------------------------------------
    function renderExplorer() {
      const scarf = explorer.scarf;

      // 1. Golden Wind-Spirit Trail if `originalTrees` used an `ε` derivation or `"lướt"`
      if (stage.hasEpsilon && stage.mode === 'accepted') {
        ctx.save();
        ctx.strokeStyle = 'rgba(212, 140, 36, 0.42)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < SCARF_SEGMENTS; i++) {
          const sx = scarf[i].x - i * 2.2;
          const sy = scarf[i].y + 4 + Math.sin(clock * 7 + i) * 2.5;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 2. 8-Segment Verlet-Physics Terracotta Scarf (#C84B31)
      ctx.save();
      const leftEdge = [];
      const rightEdge = [];
      for (let i = 0; i < SCARF_SEGMENTS; i++) {
        const curr = scarf[i];
        const next = scarf[Math.min(SCARF_SEGMENTS - 1, i + 1)];
        const prev = scarf[Math.max(0, i - 1)];
        const tx = next.x - prev.x;
        const ty = next.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        const halfW = lerp(3.1, 1.7, i / (SCARF_SEGMENTS - 1));
        leftEdge.push({ x: curr.x + nx * halfW, y: curr.y + ny * halfW });
        rightEdge.push({ x: curr.x - nx * halfW, y: curr.y - ny * halfW });
      }

      ctx.fillStyle = '#C84B31';
      ctx.beginPath();
      ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
      for (let i = 1; i < leftEdge.length; i++) {
        ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
      }
      for (let i = rightEdge.length - 1; i >= 0; i--) {
        ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
      }
      ctx.closePath();
      ctx.fill();

      // Sunlit terracotta top highlight thread
      ctx.strokeStyle = '#DF6D51';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < leftEdge.length; i++) {
        if (i === 0) ctx.moveTo(leftEdge[i].x, leftEdge[i].y);
        else ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
      }
      ctx.stroke();
      ctx.restore();

      // 3. Articulated Explorer Body, Legs & Hat
      const idleBob =
        explorer.pose === 'idle' || explorer.pose === 'puzzled'
          ? Math.sin(clock * 2.8) * 1.1
          : 0;

      ctx.save();
      ctx.translate(explorer.x, explorer.y);
      ctx.scale(explorer.facing * explorer.squashX, explorer.squashY);

      // Subtle ground contact shadow when near ground
      if (explorer.pose !== 'jump' && explorer.pose !== 'glide') {
        ctx.fillStyle = 'rgba(31, 36, 33, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 1, 9, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Articulated 2-bone legs (hip -> knee -> boot)
      const hipY = -12 + idleBob;
      drawExplorerLeg(hipY, 0, false); // Back leg
      drawExplorerLeg(hipY, Math.PI, true); // Front leg

      // Torso / Poncho Cloak with lean
      ctx.save();
      ctx.translate(0, hipY);
      ctx.rotate(explorer.lean);

      // Traveler wooden staff strapped across back
      ctx.strokeStyle = '#6E4B32';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 3);
      ctx.lineTo(9, -18);
      ctx.stroke();
      ctx.fillStyle = '#D48C24';
      ctx.beginPath();
      ctx.arc(9, -18, 2, 0, Math.PI * 2);
      ctx.fill();

      // Ivory traveler poncho (#F5EFE4) with Forest Pine (#2D6A4F) trim
      ctx.fillStyle = '#F5EFE4';
      ctx.strokeStyle = '#1F2421';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-8.5, 2);
      ctx.lineTo(-4.5, -13);
      ctx.lineTo(5, -13);
      ctx.lineTo(9, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Forest Pine hem stripe
      ctx.fillStyle = '#2D6A4F';
      ctx.beginPath();
      ctx.moveTo(-7.8, -1.5);
      ctx.lineTo(8.2, -1.5);
      ctx.lineTo(8.8, 2);
      ctx.lineTo(-8.4, 2);
      ctx.closePath();
      ctx.fill();

      // Terracotta scarf collar wrap
      ctx.fillStyle = '#C84B31';
      roundRect(ctx, -5.5, -14.5, 11, 4.5, 2);
      ctx.fill();

      // Head
      const headTilt = explorer.pose === 'puzzled' ? -0.14 : explorer.pose === 'celebrate' ? -0.08 : 0;
      ctx.save();
      ctx.translate(0.5, -18);
      ctx.rotate(headTilt);

      ctx.fillStyle = '#F2D6B8';
      ctx.strokeStyle = '#1F2421';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Expressive ink eye
      ctx.fillStyle = '#1F2421';
      ctx.beginPath();
      ctx.arc(2.4, -0.5, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Warm-Ochre Explorer Hat (#D48C24) with leather band
      ctx.fillStyle = '#D48C24';
      ctx.strokeStyle = '#1F2421';
      ctx.lineWidth = 1.3;
      // Crown
      ctx.beginPath();
      ctx.moveTo(-5.5, -3);
      ctx.quadraticCurveTo(-4, -10.5, 1, -10);
      ctx.quadraticCurveTo(5, -9.5, 6, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hat band
      ctx.fillStyle = '#7A4924';
      ctx.fillRect(-5.2, -4.8, 10.8, 2);

      // Wide Explorer Brim
      ctx.strokeStyle = '#1F2421';
      ctx.fillStyle = '#C47D1B';
      roundRect(ctx, -9.5, -3.5, 19.5, 2.8, 1.4);
      ctx.fill();
      ctx.stroke();

      ctx.restore(); // head
      ctx.restore(); // torso
      ctx.restore(); // explorer root

      // 4. Clean `?` Thought Bubble on Rejected Parse (zero noisy text banners!)
      if (explorer.questionAlpha > 0.02) {
        const bx = explorer.x + 12;
        const by = explorer.y - 46 + Math.sin(clock * 4.2) * 2.2;
        ctx.save();
        ctx.globalAlpha = explorer.questionAlpha;
        ctx.translate(bx, by);

        // Two tiny thought dots
        ctx.fillStyle = '#FAF7F0';
        ctx.strokeStyle = '#C84B31';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(-7, 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-4, 7, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp `?` pill
        ctx.fillStyle = '#FAF7F0';
        ctx.strokeStyle = '#C84B31';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(2, -3, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 13px "Plus Jakarta Sans", "Be Vietnam Pro", sans-serif';
        ctx.fillStyle = '#C84B31';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 2, -2.5);
        ctx.restore();
      }
    }

    function drawExplorerLeg(hipY, phaseOffset, isFront) {
      let kneeX = 0;
      let kneeY = hipY + 6;
      let footX = 0;
      let footY = 0;

      if (explorer.pose === 'run') {
        const ph = explorer.stridePhase + phaseOffset;
        const swing = Math.sin(ph);
        const lift = Math.max(0, -Math.cos(ph));
        kneeX = swing * 4.5 + 1.5;
        kneeY = hipY + 5.5 - lift * 2.5;
        footX = swing * 7.5;
        footY = -lift * 5.5;
      } else if (explorer.pose === 'jump') {
        if (isFront) {
          kneeX = 5.5;
          kneeY = hipY + 3.5;
          footX = 3.0;
          footY = -4.5;
        } else {
          kneeX = -3.5;
          kneeY = hipY + 6.5;
          footX = -6.5;
          footY = -1.5;
        }
      } else if (explorer.pose === 'glide') {
        kneeX = isFront ? 2.5 : -3.5;
        kneeY = hipY + 5.5;
        footX = isFront ? -1.5 : -6.5;
        footY = -3.0;
      } else {
        footX = isFront ? 2.5 : -2.5;
        kneeX = footX * 0.6;
        kneeY = hipY + 6;
        footY = 0;
      }

      ctx.strokeStyle = isFront ? '#1F2421' : '#3A3D39';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Little leather boot
      ctx.fillStyle = '#5C3D2E';
      roundRect(ctx, footX - 1.5, footY - 2.2, 5.2, 2.8, 1.2);
      ctx.fill();
    }

    // --------------------------------------------------------------------------
    // AMBIENT WIND RIBBONS, DANDELIONS, BIRDS & FOREGROUND PARTICLES
    // --------------------------------------------------------------------------
    function renderWindAndBirds(biome, layout) {
      // Breezy Wind Ribbons & Floating Dandelion Seeds in Level 2 (and subtle wind on glide)
      if (biome.hasWindRibbons || explorer.windSpiritBoost > 0.15) {
        ctx.save();
        const ribbonAlpha = biome.hasWindRibbons ? 0.34 : explorer.windSpiritBoost * 0.28;
        ctx.strokeStyle = theme === 'dark' ? '#D48C24' : '#FAF7F0';
        ctx.globalAlpha = ribbonAlpha;
        ctx.lineWidth = 1.6;

        for (let r = 0; r < 3; r++) {
          const baseX = (((clock * (48 + r * 14) + r * 260) % (width + 240)) - 120);
          const baseY = layout.cliffY * (0.34 + r * 0.2);
          ctx.beginPath();
          ctx.moveTo(baseX, baseY);
          ctx.bezierCurveTo(
            baseX + 45,
            baseY - 14,
            baseX + 95,
            baseY + 14,
            baseX + 145,
            baseY - 4
          );
          ctx.stroke();
        }
        ctx.restore();
      }

      if (biome.id === 'level_2') {
        ctx.save();
        for (let i = 0; i < dandelions.length; i++) {
          const d = dandelions[i];
          const dx = d.ux * width;
          const dy = d.uy * layout.cliffY + Math.sin(clock * 2.1 + d.phase) * d.ampY;
          ctx.strokeStyle = theme === 'dark' ? 'rgba(242, 236, 225, 0.45)' : 'rgba(255, 255, 255, 0.78)';
          ctx.fillStyle = theme === 'dark' ? '#E8DEC8' : '#FFFFFF';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(dx, dy + 4);
          ctx.lineTo(dx + 1.5, dy);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(dx + 1.5, dy - 1, d.size, Math.PI, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Flock of dark-ink V-wing birds taking flight
      if (birds.length > 0) {
        ctx.save();
        ctx.strokeStyle = theme === 'dark' ? '#F2ECE1' : '#1F2421';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (let i = 0; i < birds.length; i++) {
          const b = birds[i];
          const flap = Math.sin(b.wingPhase) * 4.5 * b.scale;
          const w = 6.5 * b.scale;
          ctx.beginPath();
          ctx.moveTo(b.x - w, b.y - flap);
          ctx.quadraticCurveTo(b.x - w * 0.4, b.y - 3, b.x, b.y);
          ctx.quadraticCurveTo(b.x + w * 0.4, b.y - 3, b.x + w, b.y - flap);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function renderForegroundFX() {
      // Shock / Aura Rings
      ctx.save();
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        const a = clamp(r.life / r.maxLife, 0, 1);
        ctx.globalAlpha = a * 0.68;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.0 * a + 0.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Particles (dust, sparkles, fireflies, autumn leaves, pebbles)
      ctx.save();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.rot) ctx.rotate(p.rot);

        if (p.kind === 'leaf') {
          ctx.globalAlpha = a * 0.92;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'pebble') {
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          roundRect(ctx, -p.size * 0.5, -p.size * 0.4, p.size, p.size * 0.8, 1.5);
          ctx.fill();
        } else if (p.kind === 'firefly') {
          const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(clock * 7 + (p.phase || 0)));
          ctx.globalAlpha = a * twinkle;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = a * 0.85;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (0.45 + 0.55 * a), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function render() {
      if (!ctx || destroyed) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const { biome, pal } = getActiveBiomePalette();
      const layout = getSceneLayout();

      // 1. Sky gradient, warm sun disc & drifting clouds
      drawSkyAndClouds(biome, pal, layout);

      // 2. Parallax hills & biome landmarks (windmill, aqueducts, pulley towers, mossy ruins)
      drawParallaxMountainsAndLandmarks(biome, pal, layout);

      // 3. Canyon river / serene cobalt lake & live reflections
      drawWaterAndReflections(biome, pal, layout);

      // 4. Architectural Binary Archway (`A → B C`) rising behind the foreground bridge
      if (stage.mode === 'accepted') {
        if (stage.ghostArch) {
          renderArchTree(stage.ghostArch, layout, pal, true);
        }
        if (stage.primaryArch) {
          renderArchTree(stage.primaryArch, layout, pal, false);
        }
      } else if (stage.mode === 'rejected') {
        renderRejectedArches(layout);
      }

      // 5. Foreground Left & Right Cliffs, Swaying Pines/Cypresses/Grass & Shrine Lantern
      drawCliffsAndShrine(biome, pal, layout);

      // 6. Physical Canyon Stepping-Stones, Planks, Spring Pads, Wind Drafts & ε Vortex
      renderCanyonStructures(biome, pal, layout);

      // 7. Expressive 2D Explorer + 8-Segment Verlet Terracotta Scarf
      renderExplorer();

      // 8. Wind ribbons, dandelion seeds, victory bird flock & foreground particles
      renderWindAndBirds(biome, layout);
      renderForegroundFX();

      ctx.restore();
    }

    // --------------------------------------------------------------------------
    // LIFECYCLE & RESIZE
    // --------------------------------------------------------------------------
    function resize() {
      if (!hasCanvas) return;
      const parent = canvasEl.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : canvasEl.getBoundingClientRect();
      width = Math.max(320, Math.floor((rect && rect.width) || 880));
      height = Math.max(320, Math.floor((rect && rect.height) || 560));
      dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      canvasEl.width = Math.floor(width * dpr);
      canvasEl.height = Math.floor(height * dpr);
      canvasEl.style.width = `${width}px`;
      canvasEl.style.height = `${height}px`;

      // Recompute canyon geometry cleanly on window resize
      const layout = getSceneLayout();
      if (stage.tokens.length > 0) {
        stage.stones = computeStoneGeometry(stage.tokens, stage.routeVariant, layout);
        if (stage.mode === 'accepted') {
          stage.waypoints = buildTraversalWaypoints(stage.stones, stage.routeVariant, layout);
        }
      }
      if (stage.mode === 'idle' || stage.mode === 'preview') {
        placeExplorerAtStart();
      } else if (stage.mode === 'accepted' && stage.shrineLit) {
        explorer.x = layout.goalStandX;
        explorer.y = layout.cliffY;
        resetScarf(explorer.x - 2, explorer.y - 22);
      }
      render();
    }

    const ro =
      hasCanvas && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (ro && canvasEl.parentElement) {
      ro.observe(canvasEl.parentElement);
    }
    if (hasCanvas && typeof window !== 'undefined') {
      window.addEventListener('resize', resize);
    }

    function frame(now) {
      if (destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;
      if (!paused) {
        update(dt);
        render();
      }
      if (typeof requestAnimationFrame === 'function') {
        animId = requestAnimationFrame(frame);
      }
    }

    if (hasCanvas) {
      placeExplorerAtStart();
      resize();
      if (typeof requestAnimationFrame === 'function') {
        animId = requestAnimationFrame(frame);
      }
    }

    function setLevel(nextId) {
      if (!nextId || nextId === 'lab_ch5') return;
      const normalized = normalizeLevelId(nextId);
      if (levelId !== normalized) {
        levelId = normalized;
      }
      stage.mode = 'idle';
      stage.tokens = [];
      stage.stones = [];
      stage.primaryArch = null;
      stage.ghostArch = null;
      stage.rejectedRibs = [];
      stage.epsSites = [];
      stage.hasEpsilon = false;
      stage.shrineLit = false;
      stage.shrineGlow = 0;
      stage.completionFired = false;
      particles.length = 0;
      birds.length = 0;
      rings.length = 0;
      placeExplorerAtStart();
      render();
    }

    // Keep setWorld(id) as a seamless alias of setLevel(id)
    const setWorld = setLevel;

    function setTheme(nextTheme) {
      theme = nextTheme === 'dark' ? 'dark' : 'light';
      if (lastDualTreeArgs) {
        renderDualTreesSVGStandalone(
          lastDualTreeArgs.origSvgEl,
          lastDualTreeArgs.cnfSvgEl,
          lastDualTreeArgs.origTree,
          lastDualTreeArgs.cnfTree,
          theme
        );
      }
      render();
    }

    function setPaused(flag) {
      paused = Boolean(flag);
      if (!paused) {
        lastNow = typeof performance !== 'undefined' ? performance.now() : 0;
      }
    }

    function renderDualTreesSVG(origSvgEl, cnfSvgEl, origTree, cnfTree) {
      lastDualTreeArgs = { origSvgEl, cnfSvgEl, origTree, cnfTree };
      renderDualTreesSVGStandalone(origSvgEl, cnfSvgEl, origTree, cnfTree, theme);
    }

    function destroy() {
      destroyed = true;
      if (animId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(animId);
      }
      if (ro) ro.disconnect();
      if (hasCanvas && typeof window !== 'undefined') {
        window.removeEventListener('resize', resize);
      }
    }

    return {
      setWorld,
      setLevel,
      executeParseResult,
      previewTokens,
      triggerIdleDemo,
      renderDualTreesSVG,
      setTheme,
      setPaused,
      resize,
      destroy,
    };
  }

  const api = {
    createCNFWorld2D,
    renderDualTreesSVG: renderDualTreesSVGStandalone,
  };

  if (root) {
    root.CNFWorlds2D = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
