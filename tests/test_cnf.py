import http.server
import json
from pathlib import Path
import shutil
import subprocess
import threading
import unittest.mock
import urllib.error
import urllib.request

from app import AppHandler
from core import (
    Grammar,
    Rule,
    compute_unit_closure,
    convert_to_cnf,
    find_nullable,
    is_cnf,
    lemma1_generating,
    lemma2_reachable,
    parse_grammar,
)
from presenter import build_trace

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


def sample_nonempty_language(grammar: Grammar, max_len: int = 5, cap: int = 5000) -> list[str] | None:
    multi_term = any(not grammar.is_var(s) and len(s) > 1 for r in grammar.rules for s in r.rhs)
    sep = " " if multi_term else ""

    def join_words(a: str, b: str) -> str:
        if not a:
            return b
        if not b:
            return a
        return a + sep + b

    sets: dict[str, dict[str, int]] = {v: {} for v in grammar.vars}
    total = 0
    changed = True
    guard = 0
    while changed and guard < 400:
        changed = False
        guard += 1
        for rule in grammar.rules:
            acc: dict[str, int] = {"": 0}
            for sym in rule.rhs:
                if grammar.is_var(sym):
                    part = sets.get(sym, {})
                    if not part:
                        acc = {}
                        break
                    nxt: dict[str, int] = {}
                    for left, l_left in acc.items():
                        for right, l_right in part.items():
                            if l_left + l_right <= max_len:
                                word = join_words(left, right)
                                if word not in nxt:
                                    nxt[word] = l_left + l_right
                    acc = nxt
                else:
                    nxt = {}
                    for left, l_left in acc.items():
                        if l_left + 1 <= max_len:
                            nxt[join_words(left, sym)] = l_left + 1
                    acc = nxt
                if not acc:
                    break

            target = sets.setdefault(rule.lhs, {})
            for word, length in acc.items():
                if word not in target:
                    target[word] = length
                    total += 1
                    changed = True
                    if total > cap:
                        return None

    return sorted(w for w in sets.get(grammar.start, {}) if w != "")


def pick_sample_len(grammar: Grammar) -> int:
    for max_len in (6, 5, 4, 3):
        if sample_nonempty_language(grammar, max_len) is not None:
            return max_len
    return 2


def grammar_from_view(frame: dict, base_vars: list[str]) -> Grammar:
    rules = [
        Rule(group["lhs"], tuple(alt["rhs"]))
        for group in frame["view"]
        for alt in group["alts"]
        if alt["mark"] != "del"
    ]
    start = rules[0].lhs if rules else base_vars[0]
    if base_vars[0] in [r.lhs for r in rules]:
        start = base_vars[0]
    vars_list = list(base_vars)
    for r in rules:
        if r.lhs not in vars_list:
            vars_list.append(r.lhs)
    return Grammar(start=start, vars=vars_list, rules=rules)


def test_core_and_all_samples_preserve_nonempty_language():
    for name, text in SAMPLES.items():
        g0, errors = parse_grammar(text)
        assert g0 is not None and not errors, f"{name}: {errors}"

        cnf = convert_to_cnf(g0)
        assert is_cnf(cnf), f"{name}: convert_to_cnf did not produce valid CNF"
        assert cnf.start == g0.start, f"{name}: unexpected start change"

        max_len = pick_sample_len(g0)
        expected = sample_nonempty_language(g0, max_len)
        assert sample_nonempty_language(cnf, max_len) == expected, f"{name}: language mismatch"

        trace = build_trace(text)
        assert trace["ok"] and trace["isCNF"], f"{name}: build_trace failed"
        assert sorted({f["stage"] for f in trace["frames"]}) == [0, 1, 2, 3, 4, 5, 6]

        all_vars = trace["allVars"]
        for frame in trace["frames"]:
            fg = grammar_from_view(frame, all_vars)
            assert sample_nonempty_language(fg, max_len) == expected, f"{name}: bad frame {frame['title']}"
            if frame["stage"] >= 2:
                assert all(len(r.rhs) > 0 for r in fg.rules), f"{name}: eps rule after stage 1"

        final_g = grammar_from_view(trace["frames"][-1], all_vars)
        assert [r.key() for r in final_g.rules] == [r.key() for r in cnf.rules], (
            f"{name}: build_trace final frame mismatch against convert_to_cnf"
        )


def test_empty_languages():
    assert len(convert_to_cnf(parse_grammar(SAMPLES["empty"])[0]).rules) == 0
    assert len(convert_to_cnf(parse_grammar(SAMPLES["eps_only"])[0]).rules) == 0


def test_core_slide_algorithms_explicitly():
    g_null, _ = parse_grammar(SAMPLES["slide17"])
    nullable, _ = find_nullable(g_null)
    assert nullable == ["A", "B", "S"]

    g_unit, _ = parse_grammar(SAMPLES["slide19"])
    _, delta, _ = compute_unit_closure(g_unit)
    assert delta["E"] == ["E", "T", "F"]
    assert delta["T"] == ["T", "F"]
    assert delta["F"] == ["F"]

    g_useless, _ = parse_grammar(SAMPLES["slide15"])
    v_gen, _ = lemma1_generating(g_useless)
    assert v_gen == ["S", "A"]

    g_user, _ = parse_grammar(SAMPLES["user_case"])
    cnf_user = convert_to_cnf(g_user)
    assert is_cnf(cnf_user)
    assert len(cnf_user.rules) == 19
    assert not any(len(r.rhs) == 0 for r in cnf_user.rules)

    v_reach, t_reach, _, _ = lemma2_reachable(cnf_user)
    assert set(t_reach) == {"a", "b", "e"}
    assert "F" not in v_reach and "G" not in v_reach

    cnf_expr = convert_to_cnf(g_unit)
    assert is_cnf(cnf_expr)
    assert cnf_expr.helpers[-6:] == ["D1", "D2", "D3", "D4", "D5", "D6"]
    assert len(cnf_expr.rules) == 19


def test_parse_errors_and_digit_terminals():
    assert parse_grammar("AB -> a")[0] is None
    assert parse_grammar("S aSb")[0] is None
    assert parse_grammar("")[0] is None

    g, errs = parse_grammar("S -> 0S1 | 01")
    assert not errs and g is not None
    assert [list(r.rhs) for r in g.rules] == [["0", "S", "1"], ["0", "1"]]


def test_http_server_routes_and_api():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), AppHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        for path in ("/", "/present.css", "/present_ui.js"):
            with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as res:
                assert res.status == 200
                assert len(res.read()) > 100

        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/present.html", timeout=5)
            raise AssertionError("/present.html should have been removed")
        except urllib.error.HTTPError as exc:
            assert exc.code == 404

        for bad_body in (b"{not-json", b"[1, 2]", b'{"text": 123}', b"\xff\xfe"):
            bad_req = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/build",
                data=bad_body,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                urllib.request.urlopen(bad_req, timeout=5)
                raise AssertionError(f"Expected HTTP 400 for {bad_body!r}")
            except urllib.error.HTTPError as exc:
                assert exc.code == 400
                err_data = json.loads(exc.read().decode("utf-8"))
                assert err_data["ok"] is False and err_data["errors"]

        with unittest.mock.patch("app.build_trace", side_effect=RuntimeError("boom")):
            err_req = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/build",
                data=json.dumps({"text": "S -> a"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                urllib.request.urlopen(err_req, timeout=5)
                raise AssertionError("Expected HTTP 500 on internal error")
            except urllib.error.HTTPError as exc:
                assert exc.code == 500
                err_data = json.loads(exc.read().decode("utf-8"))
                assert err_data["ok"] is False and err_data["errors"]

        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/build",
            data=json.dumps({"text": SAMPLES["user_case"]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as res:
            assert res.status == 200
            data = json.loads(res.read().decode("utf-8"))
            assert data["ok"] and data["isCNF"] and len(data["frames"]) == 60
    finally:
        server.shutdown()
        server.server_close()


def test_web_js_syntax_and_dom_simulation():
    if shutil.which("node") is None:
        return
    check = subprocess.run(["node", "--check", str(ROOT / "web" / "present_ui.js")], capture_output=True, text=True)
    assert check.returncode == 0, check.stderr

    trace = build_trace(SAMPLES["user_case"])
    js = r"""
    const fs = require("fs");
    const vm = require("vm");
    const trace = JSON.parse(fs.readFileSync(0, "utf8"));
    const listeners = {};
    function makeEl(id) {
      return {
        id, innerHTML: "", value: "", className: "", style: {}, disabled: false, textContent: "",
        classList: { _s: new Set(), add(...a){a.forEach(x=>this._s.add(x))}, remove(...a){a.forEach(x=>this._s.delete(x))}, toggle(){}, has(x){return this._s.has(x)} },
        addEventListener(ev, fn){ (listeners[id] = listeners[id] || {})[ev] = fn; },
        remove(){}, querySelectorAll(){ return []; }, get offsetWidth(){ return 100; }
      };
    }
    const ids = ["stages","grammar","gkey","eyebrow","title","panel","prev","next","counter","btn-full","gin","btn-run"];
    const els = Object.fromEntries(ids.map(id => [id, makeEl(id)]));
    const doc = {
      getElementById: id => els[id] || null,
      querySelectorAll: () => [],
      documentElement: { requestFullscreen: async()=>{}, classList: makeEl("doc").classList },
      fullscreenElement: null,
      exitFullscreen: async()=>{},
      addEventListener(){}
    };
    const ctx = vm.createContext({
      window: { addEventListener(){} },
      document: doc,
      fetch: async () => ({ ok: true, json: async () => trace }),
      localStorage: { getItem: ()=>null, setItem: ()=>{} },
      history: { replaceState: ()=>{} },
      location: { hash: "#0" },
      Map, Set, Array, JSON, Math, Object, String
    });
    ctx.window.window = ctx.window;
    vm.runInContext(fs.readFileSync(process.argv[1] + "/web/present_ui.js", "utf8"), ctx);
    setTimeout(() => {
      for (let i = 0; i < trace.frames.length; i++) {
        if (i > 0) listeners.next.click();
        if (!els.panel.innerHTML) throw new Error("Empty panel at frame " + i);
      }
      console.log("OK:" + trace.frames.length);
    }, 20);
    """
    proc = subprocess.run(
        ["node", "-e", js, str(ROOT)],
        input=json.dumps(trace),
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert proc.returncode == 0, proc.stderr
    assert "OK:60" in proc.stdout
