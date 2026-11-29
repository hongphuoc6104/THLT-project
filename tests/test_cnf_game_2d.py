import json
import os
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENGINE_JS = ROOT / "js" / "cnf_engine.js"
REACTOR_JS = ROOT / "js" / "cnf_reactor_canvas.js"
WORLDS_JS = ROOT / "js" / "cnf_worlds_2d.js"
APP_JS = ROOT / "js" / "app.js"
STYLES_CSS = ROOT / "styles.css"
INDEX_HTML = ROOT / "index.html"

BANNED_AI_HEX_CODES = [
    "#090d16",
    "#0f172a",
    "#6366f1",
    "#a855f7",
    "#06b6d4",
]


def run_node(js_code: str, timeout: int = 30) -> str:
    proc = subprocess.run(
        ["node", "-e", js_code],
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    if proc.returncode != 0:
        raise AssertionError(
            f"Node script failed (exit {proc.returncode}):\n"
            f"STDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
        )
    return proc.stdout.strip()


# Shared independent mathematical verifiers in JS (strict CNF checker,
# general tabular CYK/DP recognizer for arbitrary CFGs with ε & unit cycles,
# and parse-tree validator against original & CNF grammars).
JS_VERIFIER_HELPERS = r"""
function assertStrictCNF(conv, label) {
  if (!conv || typeof conv !== 'object') {
    throw new Error(`[${label}] convertToCNF returned invalid object`);
  }
  if (!conv.isCNF) {
    throw new Error(`[${label}] conv.isCNF is false; violations=${JSON.stringify(conv.violations)}`);
  }
  if (!Array.isArray(conv.violations) || conv.violations.length !== 0) {
    throw new Error(`[${label}] expected 0 violations, got ${JSON.stringify(conv.violations)}`);
  }
  if (!Array.isArray(conv.steps) || conv.steps.length < 6) {
    throw new Error(`[${label}] expected >= 6 steps, got ${conv.steps ? conv.steps.length : 'none'}`);
  }
  for (const st of conv.steps) {
    for (const k of ['index', 'key', 'badge', 'title', 'theoryRef', 'summary', 'grammar', 'beforeRules', 'afterRules', 'meta']) {
      if (!(k in st)) {
        throw new Error(`[${label}] step ${st.key || st.index} missing required property '${k}'`);
      }
    }
    for (const mk of ['nullable', 'unitPairs', 'generating', 'reachable', 'deadVars', 'unreachableVars', 'newHelpers']) {
      if (!Array.isArray(st.meta[mk])) {
        throw new Error(`[${label}] step ${st.key} meta.${mk} is not an Array`);
      }
    }
  }

  const g = conv.final;
  const EPS = E.EPSILON || 'ε';
  const varSet = new Set(g.variables);
  const termSet = new Set(g.terminals);

  for (const v of varSet) {
    if (termSet.has(v)) {
      throw new Error(`[${label}] disjointness violated: '${v}' is in both variables and terminals`);
    }
  }

  let hasStartEps = false;
  let startAppearsOnRhs = false;

  for (const p of g.productions) {
    if (!varSet.has(p.lhs)) {
      throw new Error(`[${label}] production LHS '${p.lhs}' not in final.variables`);
    }
    if (!Array.isArray(p.rhs) || p.rhs.length === 0 || p.rhs.length > 2) {
      throw new Error(`[${label}] invalid RHS length in ${p.lhs} -> ${JSON.stringify(p.rhs)}`);
    }
    if (p.rhs.includes(g.start)) {
      startAppearsOnRhs = true;
    }
    if (p.rhs.length === 1) {
      const sym = p.rhs[0];
      if (sym === EPS) {
        if (p.lhs !== g.start) {
          throw new Error(`[${label}] non-start ε-production ${p.lhs} -> ε in final CNF`);
        }
        hasStartEps = true;
      } else if (!termSet.has(sym) || varSet.has(sym)) {
        throw new Error(`[${label}] unary rule ${p.lhs} -> ${sym} is neither terminal nor start->ε`);
      }
    } else if (p.rhs.length === 2) {
      const [B, C] = p.rhs;
      if (!varSet.has(B) || !varSet.has(C) || B === EPS || C === EPS) {
        throw new Error(`[${label}] binary rule ${p.lhs} -> ${B} ${C} does not consist of 2 variables`);
      }
    }
  }

  if (hasStartEps && startAppearsOnRhs) {
    throw new Error(`[${label}] start symbol '${g.start}' has ε-rule AND appears on RHS!`);
  }

  // Verify no useless variables remain in final productions (unless L(G) = ∅)
  if (g.productions.length > 0) {
    const generating = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const p of g.productions) {
        if (generating.has(p.lhs)) continue;
        const ok = p.rhs.every(x => x === EPS || termSet.has(x) || generating.has(x));
        if (ok) {
          generating.add(p.lhs);
          changed = true;
        }
      }
    }
    const reachable = new Set([g.start]);
    changed = true;
    while (changed) {
      changed = false;
      for (const p of g.productions) {
        if (!reachable.has(p.lhs)) continue;
        for (const x of p.rhs) {
          if (varSet.has(x) && !reachable.has(x)) {
            reachable.add(x);
            changed = true;
          }
        }
      }
    }
    const usedVars = new Set();
    for (const p of g.productions) {
      usedVars.add(p.lhs);
      for (const x of p.rhs) if (varSet.has(x)) usedVars.add(x);
    }
    for (const v of usedVars) {
      if (!generating.has(v)) {
        throw new Error(`[${label}] dead (non-generating) variable '${v}' remained in final CNF!`);
      }
      if (!reachable.has(v)) {
        throw new Error(`[${label}] unreachable variable '${v}' remained in final CNF!`);
      }
    }
  }
}

// Independent general CFG membership oracle (handles arbitrary ε-rules, unit cycles, recursion, empty language)
function acceptsArbitraryCFG(grammar, tokens) {
  const EPS = E.EPSILON || 'ε';
  const varSet = new Set(grammar.variables);
  const prods = grammar.productions.map(p => ({
    lhs: p.lhs,
    rhs: (p.rhs.length === 1 && p.rhs[0] === EPS) ? [] : p.rhs.slice()
  }));

  const nullable = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of prods) {
      if (nullable.has(p.lhs)) continue;
      if (p.rhs.every(sym => nullable.has(sym))) {
        nullable.add(p.lhs);
        changed = true;
      }
    }
  }

  const n = tokens.length;
  if (n === 0) {
    return nullable.has(grammar.start);
  }

  // dp[i][j] = Set of variables deriving tokens.slice(i, j)
  const dp = Array.from({ length: n + 1 }, () =>
    Array.from({ length: n + 1 }, () => new Set())
  );
  for (let i = 0; i <= n; i++) {
    for (const v of nullable) dp[i][i].add(v);
  }

  function rhsMatches(rhs, idx, pos, end) {
    if (idx === rhs.length) return pos === end;
    const sym = rhs[idx];
    if (!varSet.has(sym)) {
      if (pos < end && tokens[pos] === sym) {
        return rhsMatches(rhs, idx + 1, pos + 1, end);
      }
      return false;
    }
    for (let nextPos = pos; nextPos <= end; nextPos++) {
      if (dp[pos][nextPos].has(sym) && rhsMatches(rhs, idx + 1, nextPos, end)) {
        return true;
      }
    }
    return false;
  }

  for (let len = 1; len <= n; len++) {
    for (let i = 0; i + len <= n; i++) {
      const j = i + len;
      let stepChanged = true;
      while (stepChanged) {
        stepChanged = false;
        for (const p of prods) {
          if (dp[i][j].has(p.lhs)) continue;
          if (rhsMatches(p.rhs, 0, i, j)) {
            dp[i][j].add(p.lhs);
            stepChanged = true;
          }
        }
      }
    }
  }
  return dp[0][n].has(grammar.start);
}

// Validate that a TreeNode is a genuine derivation tree of `grammar` yielding `expectedTokens`
function assertValidParseTree(grammar, tree, expectedTokens, label) {
  const EPS = E.EPSILON || 'ε';
  if (!tree || typeof tree !== 'object') {
    throw new Error(`[${label}] missing parse tree`);
  }
  if (tree.symbol !== grammar.start) {
    throw new Error(`[${label}] tree root '${tree.symbol}' !== grammar.start '${grammar.start}'`);
  }
  const prodSigs = new Set(
    grammar.productions.map(p => `${p.lhs} -> ${p.rhs.join(' ')}`)
  );
  const leaves = [];

  function walk(node) {
    if (!Array.isArray(node.children) || node.children.length === 0) {
      if (node.symbol !== EPS && !node.isEpsilon) {
        leaves.push(node.symbol);
      }
      return;
    }
    const rhs = node.children.map(ch => ch.symbol);
    const sig = `${node.symbol} -> ${rhs.join(' ')}`;
    if (!prodSigs.has(sig)) {
      throw new Error(`[${label}] invalid tree step '${sig}' not in grammar productions!`);
    }
    for (const ch of node.children) walk(ch);
  }

  walk(tree);
  if (leaves.length !== expectedTokens.length || leaves.some((t, i) => t !== expectedTokens[i])) {
    throw new Error(
      `[${label}] tree yield ${JSON.stringify(leaves)} !== expected ${JSON.stringify(expectedTokens)}`
    );
  }
}

function treeSignature(node) {
  if (!node.children || node.children.length === 0) return node.symbol;
  return `${node.symbol}(${node.children.map(treeSignature).join(',')})`;
}

function hasEpsilonLeaf(node) {
  if (!node) return false;
  if (node.symbol === 'ε' || node.isEpsilon) return true;
  return Array.isArray(node.children) && node.children.some(hasEpsilonLeaf);
}

function generateStringsUpTo(alphabet, maxLen) {
  const res = [[]];
  let frontier = [[]];
  for (let len = 1; len <= maxLen; len++) {
    const next = [];
    for (const prefix of frontier) {
      for (const sym of alphabet) {
        const s = prefix.concat([sym]);
        res.push(s);
        next.push(s);
      }
    }
    frontier = next;
  }
  return res;
}
"""


def test_js_syntax_exports_and_clean_workspace():
    for rel in [
        "js/cnf_engine.js",
        "js/cnf_reactor_canvas.js",
        "js/cnf_worlds_2d.js",
        "js/app.js",
    ]:
        target = ROOT / rel
        assert target.exists(), f"Missing required JS module: {target}"
        subprocess.run(["node", "--check", str(target)], check=True)

    for obsolete in [
        "js/automata_engine.js",
        "js/fsm_canvas.js",
        "js/worlds_2d.js",
        "tests/test_automata_sandbox.py",
    ]:
        assert not (ROOT / obsolete).exists(), f"Obsolete file still exists: {obsolete}"

    out = run_node(
        f"""
        const E = require({json.dumps(str(ENGINE_JS))});
        const R = require({json.dumps(str(REACTOR_JS))});
        const W = require({json.dumps(str(WORLDS_JS))});
        const A = require({json.dumps(str(APP_JS))});

        if (!E || typeof E.convertToCNF !== 'function') throw new Error('CNFEngine missing convertToCNF');
        if (!R || typeof R.createReactorCanvas !== 'function') throw new Error('CNFReactorCanvas missing createReactorCanvas');
        if (!W || typeof W.createCNFWorld2D !== 'function' || typeof W.renderDualTreesSVG !== 'function') {{
          throw new Error('CNFWorlds2D missing createCNFWorld2D or renderDualTreesSVG');
        }}
        if (!A || !A.LEVEL_CONFIGS || !A.WORLD_CONFIGS || !Array.isArray(A.LAB_PRESETS)) {{
          throw new Error('CNFApp missing LEVEL_CONFIGS, WORLD_CONFIGS, or LAB_PRESETS');
        }}
        console.log('EXPORTS_OK');
        """
    )
    assert out == "EXPORTS_OK"


def test_warm_editorial_palette_audit_no_ai_neon_hex_codes():
    checked_files = [
        STYLES_CSS,
        REACTOR_JS,
        WORLDS_JS,
        APP_JS,
        INDEX_HTML,
    ]
    for path in checked_files:
        assert path.exists(), f"Missing file for palette audit: {path}"
        lower_src = path.read_text(encoding="utf-8").lower()
        for banned in BANNED_AI_HEX_CODES:
            assert banned.lower() not in lower_src, (
                f"Banned AI neon hex code {banned} found in {path.relative_to(ROOT)}!"
            )


def test_cnf_engine_contract_and_parser_edge_cases():
    out = run_node(
        f"""
        const E = require({json.dumps(str(ENGINE_JS))});
        for (const fn of ['parseGrammar', 'convertToCNF', 'parseWithCYK', 'formatSymbol', 'formatGrammar', 'exportLatex', 'exportMarkdown']) {{
          if (typeof E[fn] !== 'function') throw new Error('Missing export: ' + fn);
        }}
        if (E.EPSILON !== 'ε') throw new Error('EPSILON must be ε, got ' + E.EPSILON);

        // 1. Reject Type-0 / Type-1 grammars (AB -> BA, aS -> a) with clear Vietnamese Error
        for (const bad of ['S -> AB\\nAB -> BA\\nA -> a\\nB -> b', 'S -> aS\\naS -> a']) {{
          let threw = false;
          try {{
            E.parseGrammar(bad);
          }} catch (err) {{
            threw = true;
            if (!err || !err.message || err.message.length < 5) {{
              throw new Error('Expected descriptive Vietnamese Type-2 error message');
            }}
          }}
          if (!threw) throw new Error('Type-0/Type-1 grammar was NOT rejected: ' + bad);
        }}

        // 2. Compact mode auto-detection: uppercase+lowercase RHS like Ba, Aa, Ia MUST NOT trigger wordMode
        const gCompact = E.parseGrammar('S -> Ba | Aa\\nA -> Ia | a\\nB -> b\\nI -> 0 | 1');
        if (gCompact.wordMode !== false) {{
          throw new Error('Compact grammar S -> Ba | Aa wrongly triggered wordMode=true');
        }}

        // 3. Compact mode A1B where A and B are LHS variables and A1 is NOT an LHS variable -> ['A', '1', 'B']
        const gA1B = E.parseGrammar('S -> A1B | 0\\nA -> a\\nB -> b');
        if (gA1B.wordMode !== false) throw new Error('gA1B should be compact mode');
        const rhsA1B = gA1B.productions.find(p => p.rhs.length === 3);
        if (!rhsA1B || rhsA1B.rhs.join(',') !== 'A,1,B') {{
          throw new Error('Expected A1B to tokenize as [A, 1, B], got ' + JSON.stringify(gA1B.productions));
        }}

        // 4. Quoted ";" and "|" terminals in wordMode must NOT split rules or alternatives
        const gQuoted = E.parseGrammar('Mode: word\\nLệnh -> Lệnh ";" Lệnh | Nhánh "|" Nhánh | "tiến"\\nNhánh -> "trái" | "phải"');
        if (gQuoted.wordMode !== true) throw new Error('gQuoted must have wordMode=true');
        if (!gQuoted.terminals.includes(';') || !gQuoted.terminals.includes('|')) {{
          throw new Error('Expected ";" and "|" in terminals, got ' + JSON.stringify(gQuoted.terminals));
        }}
        const convQ = E.convertToCNF(gQuoted);
        if (!E.parseWithCYK(convQ, 'tiến ; trái | phải').accepted) {{
          throw new Error('Quoted ; and | grammar failed to accept valid input');
        }}

        // 5. formatSymbol, exportLatex, exportMarkdown
        if (E.formatSymbol('C_lửa') !== 'C[lửa]') {{
          throw new Error('Expected C[lửa], got ' + E.formatSymbol('C_lửa'));
        }}
        if (E.formatSymbol('C_a') !== 'C_a') {{
          throw new Error('Expected C_a, got ' + E.formatSymbol('C_a'));
        }}
        const latex = E.exportLatex(convQ);
        const md = E.exportMarkdown(convQ);
        if (typeof latex !== 'string' || latex.length < 40) throw new Error('exportLatex too short');
        if (typeof md !== 'string' || md.length < 40) throw new Error('exportMarkdown too short');

        console.log('CONTRACT_OK');
        """
    )
    assert out == "CONTRACT_OK"


def test_slide15_useless_symbols_lemma1_before_lemma2():
    out = run_node(
        f"""
        const E = require({json.dumps(str(ENGINE_JS))});
        {JS_VERIFIER_HELPERS}

        // Slide 15 classic trap: B has no generating rules.
        // Lemma 1 (Generating) removes B and S -> AB FIRST, making A unreachable in Lemma 2!
        const src = 'S -> AB | a\\nA -> a';
        for (const mode of ['standard', 'slide_order']) {{
          const conv = E.convertToCNF(src, {{ orderMode: mode }});
          assertStrictCNF(conv, 'Slide15_' + mode);
          if (conv.final.variables.includes('A') || conv.final.variables.includes('B')) {{
            throw new Error(
              `[Slide15_${{mode}}] Lemma 1 before Lemma 2 violated! Expected only ['S'], got ${{JSON.stringify(conv.final.variables)}}`
            );
          }}
          if (conv.final.productions.length !== 1 || conv.final.productions[0].lhs !== 'S' || conv.final.productions[0].rhs.join('') !== 'a') {{
            throw new Error(`[Slide15_${{mode}}] Expected sole rule S -> a, got ${{JSON.stringify(conv.final.productions)}}`);
          }}
          if (!E.parseWithCYK(conv, 'a').accepted) throw new Error('Slide 15 should accept a');
          if (E.parseWithCYK(conv, 'aa').accepted) throw new Error('Slide 15 should reject aa');
        }}
        console.log('SLIDE15_OK');
        """
    )
    assert out == "SLIDE15_OK"


def test_textbook_grammars_cnf_validity_and_exhaustive_equivalence():
    out = run_node(
        f"""
        const E = require({json.dumps(str(ENGINE_JS))});
        {JS_VERIFIER_HELPERS}

        const CASES = [
          {{
            name: 'Slide15_Extended',
            src: 'S -> AB | CA\\nB -> BC | AB\\nA -> a\\nC -> aB | b',
            maxLen: 4,
          }},
          {{
            name: 'Slide17_Epsilon',
            src: 'S -> ABaC\\nA -> BC\\nB -> b | ε\\nC -> D | ε\\nD -> d',
            maxLen: 5,
          }},
          {{
            name: 'Slide17_StartOnRHS_Nullable',
            src: 'S -> aSb | ε',
            maxLen: 6,
          }},
          {{
            name: 'Slide19_Unit_Expressions',
            src: 'Start: E\\nE -> E + T | T\\nT -> T * F | F\\nF -> ( E ) | a',
            extraStrings: [
              ['a'],
              ['a', '+', 'a'],
              ['a', '+', 'a', '*', 'a'],
              ['(', 'a', '+', 'a', ')', '*', 'a'],
              ['a', '+'],
              ['(', 'a', '+'],
              ['*', 'a'],
            ],
            maxLen: 3,
          }},
          {{
            name: 'Slide19_UnitCycles_3Way',
            src: 'S -> A\\nA -> B\\nB -> C\\nC -> A | aB | b',
            maxLen: 5,
          }},
          {{
            name: 'Slide21_CNF',
            src: 'S -> bA | aB\\nA -> bAA | aS | a\\nB -> aBB | bS | b',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai4',
            src: 'S -> aAb | bBA\\nA -> abS | a | ε\\nB -> bB | ε',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai5a',
            src: 'S -> aA | aBB\\nA -> aaA | ε\\nB -> bB | bbC\\nC -> B',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai5b',
            src: 'S -> ABC | BaB\\nA -> aA | BaC | aaa\\nB -> bBb | a | D\\nC -> CA | AC\\nD -> ε',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai5c_Logic',
            src: 'S -> p | q | # S | [ S ⊃ S ]',
            extraStrings: [
              ['p'],
              ['#', 'p'],
              ['#', '#', 'q'],
              ['[', 'p', '⊃', 'q', ']'],
              ['#', '[', 'p', '⊃', 'q', ']'],
              ['[', '#', 'p', '⊃', '[', 'q', '⊃', 'p', ']', ']'],
              ['#'],
              ['[', 'p', 'q', ']'],
              ['p', '⊃', 'q'],
            ],
            maxLen: 3,
          }},
          {{
            name: 'BT5_Bai5d_UnitCycle_And_Eps',
            src: 'S -> A\\nA -> B | aA | ε\\nB -> C\\nC -> A | b',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai6a',
            src: 'S -> aSbS | bSaS | ε',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai6b',
            src: 'S -> AB\\nA -> aAA | ε\\nB -> bBB | ε',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai6c',
            src: 'S -> 0S1 | 01 | A\\nA -> 1A0\\nB -> 0B | 1',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai6d_Sipser',
            src: 'S -> ASA | aB\\nA -> B | S\\nB -> b | ε',
            maxLen: 5,
          }},
          {{
            name: 'BT5_Bai6e',
            src: 'S -> aB | bA\\nA -> a | aS | bAA\\nB -> b | bS | aBB',
            maxLen: 5,
          }},
        ];

        for (const tc of CASES) {{
          const gInit = E.parseGrammar(tc.src);
          const convStd = E.convertToCNF(tc.src, {{ orderMode: 'standard' }});
          const convSlide = E.convertToCNF(tc.src, {{ orderMode: 'slide_order' }});

          assertStrictCNF(convStd, tc.name + '_standard');
          assertStrictCNF(convSlide, tc.name + '_slide_order');

          const alpha = gInit.terminals.slice(0, 5);
          const candidates = generateStringsUpTo(alpha, tc.maxLen);
          if (tc.extraStrings) {{
            for (const es of tc.extraStrings) candidates.push(es);
          }}

          let checkedTrees = 0;
          for (const tokens of candidates) {{
            const exp = acceptsArbitraryCFG(gInit, tokens);
            const accStdOracle = acceptsArbitraryCFG(convStd.final, tokens);
            const accSlideOracle = acceptsArbitraryCFG(convSlide.final, tokens);

            if (accStdOracle !== exp) {{
              throw new Error(`[${{tc.name}}_standard] L(G) != L(G_CNF) on ${{JSON.stringify(tokens)}}: orig=${{exp}}, cnf=${{accStdOracle}}`);
            }}
            if (accSlideOracle !== exp) {{
              throw new Error(`[${{tc.name}}_slide_order] L(G) != L(G_CNF) on ${{JSON.stringify(tokens)}}: orig=${{exp}}, cnf=${{accSlideOracle}}`);
            }}

            const raw = tokens.length === 0 ? '' : tokens.join(' ');
            const cykStd = E.parseWithCYK(convStd, raw);
            const cykSlide = E.parseWithCYK(convSlide, raw);

            if (cykStd.accepted !== exp) {{
              throw new Error(`[${{tc.name}}_standard] CYK mismatch on '${{raw}}': expected ${{exp}}, got ${{cykStd.accepted}}`);
            }}
            if (cykSlide.accepted !== exp) {{
              throw new Error(`[${{tc.name}}_slide_order] CYK mismatch on '${{raw}}': expected ${{exp}}, got ${{cykSlide.accepted}}`);
            }}

            if (exp && checkedTrees < 12) {{
              checkedTrees++;
              if (!cykStd.cnfTrees.length || !cykStd.originalTrees.length) {{
                throw new Error(`[${{tc.name}}_standard] Missing trees on accepted '${{raw}}'`);
              }}
              for (const ct of cykStd.cnfTrees) {{
                assertValidParseTree(convStd.final, ct, tokens, `${{tc.name}}_std_cnfTree(${{raw}})`);
              }}
              for (const ot of cykStd.originalTrees) {{
                assertValidParseTree(convStd.initial, ot, tokens, `${{tc.name}}_std_origTree(${{raw}})`);
              }}
              for (const ot of cykSlide.originalTrees) {{
                assertValidParseTree(convSlide.initial, ot, tokens, `${{tc.name}}_slide_origTree(${{raw}})`);
              }}
            }}
          }}
        }}

        // Explicitly confirm # [ p ⊃ q ] is accepted on BT5_Bai5c_Logic
        const convLogic = E.convertToCNF('S -> p | q | # S | [ S ⊃ S ]');
        const resLogic = E.parseWithCYK(convLogic, '# [ p ⊃ q ]');
        if (!resLogic.accepted) throw new Error('# [ p ⊃ q ] must be accepted!');
        assertValidParseTree(convLogic.initial, resLogic.originalTrees[0], ['#', '[', 'p', '⊃', 'q', ']'], 'LogicTree');

        console.log('TEXTBOOK_EQUIV_OK');
        """,
        timeout=60,
    )
    assert out == "TEXTBOOK_EQUIV_OK"


def test_empty_and_epsilon_only_languages():
    out = run_node(
        f"""
        const E = require({json.dumps(str(ENGINE_JS))});
        {JS_VERIFIER_HELPERS}

        // 1. L(G) = ∅
        for (const emptySrc of ['S -> aS', 'S -> AB\\nA -> aA\\nB -> b']) {{
          for (const mode of ['standard', 'slide_order']) {{
            const conv = E.convertToCNF(emptySrc, {{ orderMode: mode }});
            assertStrictCNF(conv, 'Empty_' + mode);
            if (acceptsArbitraryCFG(conv.final, []) || acceptsArbitraryCFG(conv.final, ['a'])) {{
              throw new Error('Empty language CNF unexpectedly derives strings!');
            }}
            for (const w of ['', 'a', 'aa', 'ab']) {{
              if (E.parseWithCYK(conv, w).accepted) {{
                throw new Error(`Empty language accepted '${{w}}' in ${{mode}}`);
              }}
            }}
          }}
        }}

        // 2. L(G) = {{ε}}
        for (const epsOnlySrc of ['S -> A\\nA -> ε', 'S -> A B\\nA -> ε\\nB -> C\\nC -> ε']) {{
          for (const mode of ['standard', 'slide_order']) {{
            const conv = E.convertToCNF(epsOnlySrc, {{ orderMode: mode }});
            assertStrictCNF(conv, 'EpsOnly_' + mode);
            const cykEps = E.parseWithCYK(conv, '');
            if (!cykEps.accepted) {{
              throw new Error(`L(G)={{ε}} rejected empty string in ${{mode}}`);
            }}
            if (!cykEps.originalTrees.length || !cykEps.cnfTrees.length) {{
              throw new Error(`L(G)={{ε}} missing reconstructed parse trees in ${{mode}}`);
            }}
            assertValidParseTree(conv.initial, cykEps.originalTrees[0], [], 'EpsOnlyOrig_' + mode);
            assertValidParseTree(conv.final, cykEps.cnfTrees[0], [], 'EpsOnlyCNF_' + mode);

            for (const bad of ['a', 'ε_invalid']) {{
              if (E.parseWithCYK(conv, bad).accepted) {{
                throw new Error(`L(G)={{ε}} wrongly accepted '${{bad}}'`);
              }}
            }}
          }}
        }}

        console.log('EDGE_LANGUAGES_OK');
        """
    )
    assert out == "EDGE_LANGUAGES_OK"


def test_five_chomsky_valley_levels_and_seventeen_lab_presets():
    out = run_node(
        f"""
        const E = require({json.dumps(str(ENGINE_JS))});
        const App = require({json.dumps(str(APP_JS))});
        {JS_VERIFIER_HELPERS}

        if (!App || !App.LEVEL_CONFIGS || !App.WORLD_CONFIGS || !Array.isArray(App.LAB_PRESETS)) {{
          throw new Error('App must export LEVEL_CONFIGS, WORLD_CONFIGS, and LAB_PRESETS');
        }}
        const levelKeys = ['level_1', 'level_2', 'level_3', 'level_4', 'level_5'];
        for (const lk of levelKeys) {{
          if (!App.LEVEL_CONFIGS[lk] || !App.WORLD_CONFIGS[lk]) {{
            throw new Error(`Missing ${{lk}} in LEVEL_CONFIGS / WORLD_CONFIGS`);
          }}
        }}
        if (Object.keys(App.LEVEL_CONFIGS).length !== 5) {{
          throw new Error('Expected exactly 5 LEVEL_CONFIGS, got ' + Object.keys(App.LEVEL_CONFIGS).length);
        }}
        if (App.LAB_PRESETS.length !== 17) {{
          throw new Error('Expected exactly 17 LAB_PRESETS, got ' + App.LAB_PRESETS.length);
        }}

        // 1. Validate all 5 Chomsky Valley 2D levels in both standard & slide_order
        for (const lk of levelKeys) {{
          const lvl = App.LEVEL_CONFIGS[lk];
          const sample = lvl.sampleValid || lvl.defaultInput;
          if (!sample || typeof sample !== 'string') {{
            throw new Error(`Level ${{lk}} missing sampleValid/defaultInput`);
          }}

          for (const mode of ['standard', 'slide_order']) {{
            const conv = E.convertToCNF(lvl.grammar, {{ orderMode: mode }});
            assertStrictCNF(conv, `${{lk}}_${{mode}}`);
            if (!conv.initial.wordMode) {{
              throw new Error(`Level ${{lk}} must use wordMode=true`);
            }}

            const parsed = E.parseWithCYK(conv, sample);
            if (!parsed.accepted || !parsed.originalTrees.length || !parsed.cnfTrees.length) {{
              throw new Error(`Level ${{lk}} (${{mode}}) failed to accept sampleValid '${{sample}}'`);
            }}
            for (const ot of parsed.originalTrees) {{
              assertValidParseTree(conv.initial, ot, parsed.tokens, `${{lk}}_${{mode}}_origTree`);
            }}
            for (const ct of parsed.cnfTrees) {{
              assertValidParseTree(conv.final, ct, parsed.tokens, `${{lk}}_${{mode}}_cnfTree`);
            }}

            if (Array.isArray(lvl.samples)) {{
              for (const s of lvl.samples) {{
                const sr = E.parseWithCYK(conv, s.input);
                const exp = !s.invalid;
                if (sr.accepted !== exp) {{
                  throw new Error(`Level ${{lk}} (${{mode}}) sample '${{s.input}}' mismatch: expected ${{exp}}, got ${{sr.accepted}}`);
                }}
                if (sr.accepted) {{
                  assertValidParseTree(conv.initial, sr.originalTrees[0], sr.tokens, `${{lk}}_sample_orig`);
                }}
              }}
            }}
          }}
        }}

        // 2. Specific Topic 8 assertions on Levels 1, 2, 3, 4, 5:
        // Level 2 ("nhảy bước"): reconstructs ε leaf under ĐàGió -> ε, and also accepts "lướt nhảy bước"
        const convL2 = E.convertToCNF(App.LEVEL_CONFIGS.level_2.grammar);
        const resL2Eps = E.parseWithCYK(convL2, 'nhảy bước');
        if (!resL2Eps.accepted || !hasEpsilonLeaf(resL2Eps.originalTrees[0])) {{
          throw new Error('Level 2 "nhảy bước" must reconstruct an ε leaf in originalTrees[0]!');
        }}
        const resL2Full = E.parseWithCYK(convL2, 'lướt nhảy bước');
        if (!resL2Full.accepted || hasEpsilonLeaf(resL2Full.originalTrees[0])) {{
          throw new Error('Level 2 "lướt nhảy bước" must be accepted without ε leaf!');
        }}

        // Level 4 ("Phế Tích Vô Ích"): HốĐen (dead, Lemma 1) and CầuGãy (unreachable, Lemma 2) eliminated
        const convL4 = E.convertToCNF(App.LEVEL_CONFIGS.level_4.grammar);
        if (convL4.final.variables.includes('HốĐen') || convL4.final.variables.includes('CầuGãy')) {{
          throw new Error('Level 4 failed to eliminate HốĐen or CầuGãy: ' + JSON.stringify(convL4.final.variables));
        }}

        // Level 5 ("Đền Đa Nghĩa"): "bắc_cầu nối nhảy nối bắc_cầu" produces 2 distinct parse trees
        const convL5 = E.convertToCNF(App.LEVEL_CONFIGS.level_5.grammar);
        const resL5 = E.parseWithCYK(convL5, 'bắc_cầu nối nhảy nối bắc_cầu');
        if (!resL5.accepted || !resL5.isAmbiguous || resL5.originalTrees.length < 2 || resL5.cnfTrees.length < 2) {{
          throw new Error('Level 5 must detect ambiguity (>= 2 trees) on "bắc_cầu nối nhảy nối bắc_cầu", got ' + JSON.stringify({{
            accepted: resL5.accepted,
            isAmbiguous: resL5.isAmbiguous,
            origCount: resL5.originalTrees.length,
            cnfCount: resL5.cnfTrees.length,
          }}));
        }}
        const l5Sigs = new Set(resL5.originalTrees.map(treeSignature));
        if (l5Sigs.size < 2) {{
          throw new Error('Level 5 originalTrees are not structurally distinct: ' + JSON.stringify([...l5Sigs]));
        }}

        // 3. Validate all 17 Chapter 5 LAB_PRESETS and all their samples in both standard & slide_order
        for (const preset of App.LAB_PRESETS) {{
          const defaultStr = preset.defaultInput === 'ε' ? '' : preset.defaultInput;
          for (const mode of ['standard', 'slide_order']) {{
            const conv = E.convertToCNF(preset.grammar, {{ orderMode: mode }});
            assertStrictCNF(conv, `Preset_${{preset.id}}_${{mode}}`);

            const parsed = E.parseWithCYK(conv, defaultStr);
            if (!parsed.accepted || !parsed.originalTrees.length || !parsed.cnfTrees.length) {{
              throw new Error(`Preset ${{preset.id}} (${{mode}}) rejected defaultInput '${{preset.defaultInput}}'`);
            }}
            assertValidParseTree(conv.initial, parsed.originalTrees[0], parsed.tokens, `${{preset.id}}_origTree`);
            assertValidParseTree(conv.final, parsed.cnfTrees[0], parsed.tokens, `${{preset.id}}_cnfTree`);

            if (Array.isArray(preset.samples)) {{
              for (const s of preset.samples) {{
                const q = s.input === 'ε' ? '' : s.input;
                const sr = E.parseWithCYK(conv, q);
                const exp = !s.invalid;
                if (sr.accepted !== exp) {{
                  throw new Error(`Preset ${{preset.id}} (${{mode}}) sample '${{s.input}}' mismatch: expected ${{exp}}, got ${{sr.accepted}}`);
                }}
                if (sr.accepted) {{
                  assertValidParseTree(conv.initial, sr.originalTrees[0], sr.tokens, `${{preset.id}}_sample_orig`);
                }}
              }}
            }}
          }}
        }}

        // 4. Verify Slide 24 CYK 'baaba' triangular table & 2 derivations
        const pCyk = App.LAB_PRESETS.find(p => p.id === 'slide24_cyk');
        const cCyk = E.convertToCNF(pCyk.grammar);
        const rCyk = E.parseWithCYK(cCyk, 'baaba');
        if (!rCyk.accepted || !Array.isArray(rCyk.table) || rCyk.table.length !== 5) {{
          throw new Error('Slide 24 baaba CYK table missing or wrong dimension');
        }}
        if (rCyk.originalTrees.length < 2) {{
          throw new Error('baaba on Slide 24 CNF grammar must produce >= 2 derivations');
        }}

        console.log('ALL_5_LEVELS_AND_17_PRESETS_OK');
        """,
        timeout=60,
    )
    assert out == "ALL_5_LEVELS_AND_17_PRESETS_OK"


def _find_free_port(start_port: int = 8790, end_port: int = 8830) -> int:
    for port in range(start_port, end_port + 1):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("No free TCP port found for launcher smoke test")


def test_cross_platform_launcher_scripts():
    req_txt = ROOT / "requirements.txt"
    assert req_txt.exists() and "pytest" in req_txt.read_text(encoding="utf-8")

    # 1. Linux/macOS shell scripts: exist, executable bit, LF line endings only, bash -n clean
    for sh_name in ["setup.sh", "run.sh"]:
        sh_path = ROOT / sh_name
        assert sh_path.exists(), f"Missing {sh_name}"
        raw = sh_path.read_bytes()
        assert len(raw) > 50, f"{sh_name} is unexpectedly empty"
        assert b"\r" not in raw and b"\n" in raw, f"{sh_name} must use pure LF (\\n) line endings"
        assert os.access(sh_path, os.X_OK), f"{sh_name} must have executable (+x) permission"
        subprocess.run(["bash", "-n", str(sh_path)], check=True)

    # 2. Windows batch scripts: exist, non-empty, strict CRLF (\r\n) line endings for cmd.exe
    for bat_name in ["setup.bat", "run.bat"]:
        bat_path = ROOT / bat_name
        assert bat_path.exists(), f"Missing {bat_name}"
        raw = bat_path.read_bytes()
        assert len(raw) > 50, f"{bat_name} is unexpectedly empty"
        assert b"\r\n" in raw, f"{bat_name} must contain CRLF (\\r\\n) line endings"
        stripped = raw.replace(b"\r\n", b"")
        assert b"\n" not in stripped and b"\r" not in stripped, (
            f"{bat_name} contains bare LF or CR instead of strict CRLF (\\r\\n)"
        )

    # 3. Live HTTP smoke test of ./run.sh --no-open --port <port>
    port = _find_free_port()
    proc = subprocess.Popen(
        [str(ROOT / "run.sh"), "--no-open", "--port", str(port)],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        url = f"http://127.0.0.1:{port}/index.html"
        status = None
        cache_ctrl = ""
        body = ""
        deadline = time.time() + 5.0
        while time.time() < deadline:
            if proc.poll() is not None:
                out_b, err_b = proc.communicate(timeout=2)
                raise AssertionError(
                    f"run.sh exited prematurely ({proc.returncode}):\n"
                    f"{out_b.decode('utf-8', 'replace')}\n{err_b.decode('utf-8', 'replace')}"
                )
            try:
                with urllib.request.urlopen(url, timeout=0.5) as resp:
                    status = resp.status
                    cache_ctrl = resp.headers.get("Cache-Control", "")
                    body = resp.read().decode("utf-8", errors="replace")
                    break
            except Exception:
                time.sleep(0.1)

        assert status == 200, f"Expected HTTP 200 from run.sh on {url}, got {status}"
        assert "no-store" in cache_ctrl.lower(), f"Expected Cache-Control: no-store, got {cache_ctrl!r}"
        assert "Chomsky Valley" in body
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=3)
