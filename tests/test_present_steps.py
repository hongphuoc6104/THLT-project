"""Kiểm thử chế độ trình chiếu (js/cnf_steps.js).

Với mọi bài mẫu trong giáo trình:
  * văn phạm cuối đạt CNF;
  * MỌI khung hình trung gian sinh ra đúng cùng tập chuỗi ngắn với văn phạm gốc
    (ngôn ngữ được bảo toàn qua từng bước nhỏ);
  * kết quả khớp với engine gốc js/cnf_engine.js.
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SAMPLES = {
    "running": "S -> AbB | E | aF\nA -> aA | ε\nB -> b\nE -> B\nF -> aF\nG -> a",
    "slide15": "S -> AB | a\nA -> a",
    "slide17": "S -> AB\nA -> aA | ε\nB -> bB | ε",
    "slide19": "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | a",
    "slide21": "S -> A | ABA\nA -> aA | a | B\nB -> bB | b",
    "bt4": "S -> AB | CA\nA -> a\nB -> BC | AB\nC -> aB | b",
    "bt5a": "S -> aSbS | bSaS | ε",
    "bt5b": "S -> A | B\nA -> aB | bS | b\nB -> AB | Ba\nC -> AS | b",
    "bt5c": "S -> ABC\nA -> BB | ε\nB -> CC | a\nC -> AA | b",
    "bt5d": "S -> A | B\nA -> C | D\nB -> D | E\nC -> S | a | ε\nD -> S | b",
    "bt6a": "S -> bA | aB\nA -> bAA | aS | a\nB -> aBB | bS | b",
    "bt6b": "S -> aAB | BA\nA -> BBB | a\nB -> AS | b",
    "bt6c": "S -> adAda | aSa | aca\nA -> bAb | bdSdb",
    "bt6d": "S -> 0S1 | 01",
    "bt6e": "S -> # S | [ S ⊃ S ] | p | q",
    "ambig": "E -> E + E | E * E | ( E ) | a",
    "empty": "S -> aS\nA -> a",
    "user_case": "S -> AbB | E | aF\nA -> aA | ε\nB -> b\nE -> B | Ee | aA | ε\nF -> aF\nG -> Aa",
    "eps_only": "S -> A\nA -> ε",
}

JS = r"""
const S = require(process.argv[1] + '/js/cnf_steps.js');
const E = require(process.argv[1] + '/js/cnf_engine.js');
const samples = JSON.parse(process.argv[2]);
const out = {};
for (const [name, text] of Object.entries(samples)) {
  const t = S.build(text);
  if (!t.ok) { out[name] = { ok: false, errors: t.errors }; continue; }
  const L = t.sampleLen;
  const nonEmpty = a => JSON.stringify((a || []).filter(w => w !== ''));
  const baseNonEmpty = nonEmpty(S.sampleLanguage(t.original, L));
  const badFrames = t.frames
    .filter(f => nonEmpty(S.sampleLanguage(f.grammar, L)) !== baseNonEmpty)
    .map(f => f.stage + ':' + f.title);
  const epsViolations = t.frames
    .filter(f => f.stage >= 2 && f.grammar.rules.some(r => r.rhs.length === 0))
    .map(f => f.stage + ':' + f.title);
  const finalHasEmptyStr = (S.sampleLanguage(t.final, L) || []).includes('');
  const sameStart = t.final.start === t.original.start;
  let oldSame = null;
  if (t.final.rules.length) {
    const conv = E.convertToCNF(text);
    const og = { start: conv.final.start, vars: conv.final.variables, helpers: [],
      rules: conv.final.productions.map(p => ({ lhs: p.lhs, rhs: p.rhs.filter(x => x !== 'ε') })) };
    oldSame = nonEmpty(S.sampleLanguage(og, L)) === baseNonEmpty;
  }
  const word = (S.sampleLanguage(t.final, L) || []).filter(w => w).pop();
  const cyk = word ? S.cyk(t.final, S.tokenizeWord(word, t.final)).accepted : null;
  out[name] = { ok: true, isCNF: t.isCNF, frames: t.frames.length, stages: [...new Set(t.frames.map(f => f.stage))],
    badFrames, epsViolations, finalHasEmptyStr, sameStart, oldSame, cyk, finalRules: t.final.rules.length };
}
console.log(JSON.stringify(out));
"""


def run():
    proc = subprocess.run(
        ["node", "-e", JS, str(ROOT), json.dumps(SAMPLES, ensure_ascii=False)],
        capture_output=True, text=True, timeout=60,
    )
    assert proc.returncode == 0, proc.stderr
    return json.loads(proc.stdout)


RESULTS = None


def results():
    global RESULTS
    if RESULTS is None:
        RESULTS = run()
    return RESULTS


def test_all_samples_reach_cnf_and_keep_language():
    for name, r in results().items():
        assert r["ok"], f"{name}: {r.get('errors')}"
        assert r["isCNF"], f"{name}: kết quả chưa đạt CNF"
        assert r["badFrames"] == [], f"{name}: khung làm đổi L(G)-{{ε}} {r['badFrames']}"
        assert r["epsViolations"] == [], f"{name}: còn luật ε từ bước 2 {r['epsViolations']}"
        assert not r["finalHasEmptyStr"], f"{name}: kết quả CNF không được sinh ε"
        assert r["sameStart"], f"{name}: tự tạo biến bắt đầu phụ không đúng slide"
        assert r["stages"] == [0, 1, 2, 3, 4, 5, 6], f"{name}: thiếu giai đoạn {r['stages']}"


def test_matches_reference_engine():
    for name, r in results().items():
        if r["oldSame"] is not None:
            assert r["oldSame"], f"{name}: khác kết quả cnf_engine.js"


def test_cyk_accepts_generated_word():
    for name, r in results().items():
        if r["cyk"] is not None:
            assert r["cyk"], f"{name}: CYK từ chối chuỗi sinh được"


def test_empty_language_is_reported():
    assert results()["empty"]["finalRules"] == 0
    assert results()["eps_only"]["finalRules"] == 0


def test_parse_errors():
    js = r"""
    const S = require(process.argv[1] + '/js/cnf_steps.js');
    console.log(JSON.stringify([S.parse('AB -> a'), S.parse('S aSb'), S.parse('')].map(x => x.ok)));
    """
    proc = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=30)
    assert proc.returncode == 0, proc.stderr
    assert json.loads(proc.stdout) == [False, False, False]


def test_digit_terminals_after_variable():
    js = r"""
    const S = require(process.argv[1] + '/js/cnf_steps.js');
    const p = S.parse('S -> 0S1 | 01');
    console.log(JSON.stringify(p.grammar.rules.map(r => r.rhs)));
    """
    proc = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=30)
    assert json.loads(proc.stdout) == [["0", "S", "1"], ["0", "1"]]
