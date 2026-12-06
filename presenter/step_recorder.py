from core import (
    EPS,
    Grammar,
    Rule,
    classify_rule,
    compute_unit_closure,
    find_nullable,
    is_cnf,
    is_unit_rule,
    lemma1_generating,
    lemma2_reachable,
    nullable_positions,
    parse_grammar,
    unique_var_name,
)

STAGES = [
    {"key": "input", "short": "Nhập", "name": "Nhập & kiểm tra"},
    {"key": "eps", "short": "Loại ε", "name": "Loại luật sinh ε (A → ε)"},
    {"key": "unit", "short": "Loại đơn vị", "name": "Loại luật đơn vị (A → B)"},
    {"key": "useless", "short": "Loại vô ích", "name": "Loại ký hiệu vô ích"},
    {"key": "term", "short": "Thay ký hiệu kết thúc", "name": "Thay ký hiệu kết thúc"},
    {"key": "bin", "short": "Tách luật dài", "name": "Tách luật dài (≥ 3)"},
    {"key": "done", "short": "Kết quả", "name": "Kết quả"},
]


def fmt_rule(rule: Rule) -> str:
    return f"«{rule.lhs} → {' '.join(rule.rhs) if rule.rhs else EPS}»"


def fmt_sym(sym: str) -> str:
    return f"«{sym}»"


def diff_view(
    prev_g: Grammar,
    next_g: Grammar,
    focus: list[str] | None = None,
    tags: dict[str, str] | None = None,
) -> list[dict]:
    focus_set = set(focus or [])
    tag_map = tags or {}
    prev_keys = {r.key() for r in prev_g.rules}
    next_keys = {r.key() for r in next_g.rules}

    order: list[str] = []
    groups: dict[str, list[dict]] = {}

    def ensure(lhs: str) -> None:
        if lhs not in groups:
            groups[lhs] = []
            order.append(lhs)

    if any(r.lhs == next_g.start for r in next_g.rules):
        ensure(next_g.start)
    for r in prev_g.rules:
        ensure(r.lhs)
    for r in next_g.rules:
        ensure(r.lhs)

    for lhs in order:
        alts = groups[lhs]
        for r in next_g.rules:
            if r.lhs != lhs:
                continue
            key = r.key()
            mark = "new" if key not in prev_keys else ("focus" if key in focus_set else None)
            alts.append({"rhs": list(r.rhs), "key": key, "mark": mark})

        prev_lhs = [r for r in prev_g.rules if r.lhs == lhs]
        for idx, r in enumerate(prev_lhs):
            key = r.key()
            if key in next_keys:
                continue
            del_item = {"rhs": list(r.rhs), "key": key, "mark": "del"}
            if idx == 0:
                alts.insert(0, del_item)
            else:
                anchor_key = prev_lhs[idx - 1].key()
                anchor_pos = next((i for i, x in enumerate(alts) if x["key"] == anchor_key), -1)
                if anchor_pos != -1:
                    alts.insert(anchor_pos + 1, del_item)
                else:
                    alts.append(del_item)

    result: list[dict] = []
    for lhs in order:
        alts = groups[lhs]
        if not alts:
            continue
        for alt in alts:
            if alt["key"] in tag_map:
                alt["tag"] = tag_map[alt["key"]]
        if all(a["mark"] == "del" for a in alts):
            lhs_mark = "del"
        elif all(a["mark"] == "new" for a in alts):
            lhs_mark = "new"
        else:
            lhs_mark = None
        result.append({"lhs": lhs, "mark": lhs_mark, "alts": alts})
    return result


class Recorder:
    def __init__(self) -> None:
        self.frames: list[dict] = []
        self.all_vars: list[str] = []
        self.helpers: list[str] = []

    def push(
        self,
        stage: int,
        prev_g: Grammar,
        next_g: Grammar,
        title: str,
        panel: dict,
        focus: list[str] | None = None,
        tags: dict[str, str] | None = None,
        var_tags: dict[str, str] | None = None,
    ) -> None:
        for v in next_g.vars:
            if v not in self.all_vars:
                self.all_vars.append(v)
        for h in next_g.helpers:
            if h not in self.helpers:
                self.helpers.append(h)
        self.frames.append({
            "stage": stage,
            "title": title,
            "panel": panel,
            "varTags": dict(var_tags or {}),
            "view": diff_view(prev_g, next_g, focus=focus, tags=tags),
        })


def _record_input(rec: Recorder, g: Grammar) -> None:
    rec.push(0, g, g, "Nhập văn phạm cần chuẩn hóa", {"type": "input"})

    tags: dict[str, str] = {}
    counts = {"eps": 0, "unit": 0, "term": 0, "long": 0, "ok": 0}
    for rule in g.rules:
        kind = classify_rule(g, rule)
        k = rule.key()
        if kind == "eps":
            tags[k] = "eps"
            counts["eps"] += 1
        elif kind == "unit":
            tags[k] = "unit"
            counts["unit"] += 1
        elif kind == "term":
            tags[k] = "term"
            counts["term"] += 1
        elif kind == "long":
            tags[k] = "long"
            counts["long"] += 1
        elif kind == "termlong":
            tags[k] = "termlong"
            counts["term"] += 1
            counts["long"] += 1
        else:
            tags[k] = "ok"
            counts["ok"] += 1

    used_vars, used_terms = g.used_symbols()
    rec.push(
        0,
        g,
        g,
        "Văn phạm này còn sai chuẩn ở đâu?",
        {
            "type": "diagnose",
            "counts": counts,
            "vars": used_vars,
            "terms": used_terms,
            "start": g.start,
            "total": len(g.rules),
        },
        tags=tags,
    )


def _record_epsilon(rec: Recorder, g0: Grammar) -> Grammar:
    g = g0.clone()
    eps_rules = [r for r in g.rules if len(r.rhs) == 0]
    if not eps_rules:
        rec.push(
            1,
            g,
            g,
            "Không có luật sinh ε (A → ε)",
            {"type": "skip", "text": "Không có luật sinh ε (A → ε) — bỏ qua bước này."},
        )
        return g

    nullable_all, rounds = find_nullable(g)
    nullable_cur: list[str] = []
    completed: list[dict] = []

    for round_idx, found in enumerate(rounds, start=1):
        cur_added: list[str] = []
        cur_via: list[dict] = []
        for idx, (var, via_rule) in enumerate(found, start=1):
            nullable_cur.append(var)
            cur_added.append(var)
            cur_via.append(via_rule.to_dict())
            vtags = {v: "nullable" for v in nullable_cur}
            snap = completed + [{
                "round": round_idx,
                "added": list(cur_added),
                "via": list(cur_via),
                "set": list(nullable_cur),
            }]
            sub = f" ({idx}/{len(found)})" if len(found) > 1 else ""
            rec.push(
                1,
                g,
                g,
                f"Tìm tập biến rỗng Nullable · Vòng {round_idx}{sub}: thêm {fmt_sym(var)}",
                {
                    "type": "rounds",
                    "setName": "Nullable",
                    "rounds": snap,
                    "done": False,
                    "activeVar": var,
                },
                focus=[via_rule.key()],
                var_tags=vtags,
            )
        completed.append({
            "round": round_idx,
            "added": list(cur_added),
            "via": list(cur_via),
            "set": list(nullable_cur),
        })

    stop_round = len(rounds) + 1
    vtags = {v: "nullable" for v in nullable_all}
    rec.push(
        1,
        g,
        g,
        f"Tìm tập biến rỗng Nullable · Vòng {stop_round}: không thêm được → dừng",
        {
            "type": "rounds",
            "setName": "Nullable",
            "rounds": completed + [{"round": stop_round, "added": [], "via": [], "set": list(nullable_all)}],
            "done": True,
            "activeVar": None,
        },
        var_tags=vtags,
    )

    for rule in list(g.rules):
        pos = nullable_positions(rule, nullable_all)
        if not pos:
            continue
        total = 1 << len(pos)
        anchor = rule
        if total <= 8:
            shown = [{"keep": [True] * len(pos), "rhs": list(rule.rhs), "status": "orig"}]
            rec.push(
                1,
                g,
                g,
                f"Xét luật có biến rỗng: {fmt_rule(rule)}",
                {
                    "type": "combos",
                    "ruleId": rule.key(),
                    "lhs": rule.lhs,
                    "rhs": list(rule.rhs),
                    "positions": pos,
                    "rows": list(shown),
                    "totalRows": total,
                    "activeRow": 0,
                },
                focus=[rule.key()],
                var_tags=vtags,
            )
            for mask in range(1, total):
                next_g = g.clone()
                drop = {pos[j] for j in range(len(pos)) if mask & (1 << j)}
                new_rhs = tuple(sym for i, sym in enumerate(rule.rhs) if i not in drop)
                new_rule = Rule(rule.lhs, new_rhs)
                if not new_rhs:
                    status = "empty"
                elif next_g.has_rule(new_rule):
                    status = "exists"
                else:
                    status = "new"
                    if next_g.add_rule_after(anchor, new_rule):
                        anchor = new_rule
                shown.append({
                    "keep": [not (mask & (1 << j)) for j in range(len(pos))],
                    "rhs": list(new_rhs),
                    "status": status,
                })
                dropped_names = ", ".join(fmt_sym(rule.rhs[i]) for i in pos if i in drop)
                case_tag = f" (tổ hợp {mask}/{total - 1})" if total - 1 > 1 else ""
                rec.push(
                    1,
                    g,
                    next_g,
                    f"Luật {fmt_rule(rule)}: thế {dropped_names} = ε{case_tag}",
                    {
                        "type": "combos",
                        "ruleId": rule.key(),
                        "lhs": rule.lhs,
                        "rhs": list(rule.rhs),
                        "positions": pos,
                        "rows": list(shown),
                        "totalRows": total,
                        "activeRow": mask,
                    },
                    focus=[rule.key()],
                    var_tags=vtags,
                )
                g = next_g
        else:
            next_g = g.clone()
            rows = []
            for mask in range(total):
                drop = {pos[j] for j in range(len(pos)) if mask & (1 << j)}
                new_rhs = tuple(sym for i, sym in enumerate(rule.rhs) if i not in drop)
                new_rule = Rule(rule.lhs, new_rhs)
                if mask == 0:
                    status = "orig"
                elif not new_rhs:
                    status = "empty"
                elif next_g.has_rule(new_rule):
                    status = "exists"
                else:
                    status = "new"
                    if next_g.add_rule_after(anchor, new_rule):
                        anchor = new_rule
                rows.append({
                    "keep": [not (mask & (1 << j)) for j in range(len(pos))],
                    "rhs": list(new_rhs),
                    "status": status,
                })
            rec.push(
                1,
                g,
                next_g,
                f"Luật {fmt_rule(rule)}: sinh các trường hợp thế biến rỗng",
                {
                    "type": "combos",
                    "ruleId": rule.key(),
                    "lhs": rule.lhs,
                    "rhs": list(rule.rhs),
                    "positions": pos,
                    "rows": rows,
                    "totalRows": total,
                    "activeRow": -1,
                },
                focus=[rule.key()],
                var_tags=vtags,
            )
            g = next_g

    to_remove = [r for r in g.rules if len(r.rhs) == 0]
    for idx, eps_rule in enumerate(to_remove, start=1):
        next_g = g.clone()
        next_g.remove_rules(lambda r, k=eps_rule.key(): r.key() == k)
        sub = f" ({idx}/{len(to_remove)})" if len(to_remove) > 1 else ""
        rec.push(
            1,
            g,
            next_g,
            f"Xóa luật sinh ε{sub}: {fmt_rule(eps_rule)}",
            {
                "type": "ruleAction",
                "action": "del",
                "rule": eps_rule.to_dict(),
                "progress": [idx, len(to_remove)],
            },
        )
        g = next_g
    return g


def _record_unit(rec: Recorder, g0: Grammar) -> Grammar:
    g = g0.clone()
    units = [r for r in g.rules if is_unit_rule(g, r)]
    if not units:
        rec.push(
            2,
            g,
            g,
            "Không có luật đơn vị (A → B)",
            {"type": "skip", "text": "Không có luật đơn vị (A → B) — bỏ qua bước này."},
        )
        return g

    unit_tags = {r.key(): "unit" for r in units}
    edges = [[r.lhs, r.rhs[0]] for r in units]
    rec.push(
        2,
        g,
        g,
        "Nhận diện các luật đơn vị (A → B)",
        {"type": "unitGraph", "edges": edges, "rows": None, "activeVar": None},
        focus=[r.key() for r in units],
        tags=unit_tags,
    )

    lhs_vars, delta, paths = compute_unit_closure(g)
    rows = [
        {"A": var, "set": delta[var], "paths": [paths[var][b] for b in delta[var][1:]]}
        for var in lhs_vars
        if len(delta[var]) > 1
    ]
    trivial_vars = [var for var in lhs_vars if len(delta[var]) == 1]

    for idx, row in enumerate(rows, start=1):
        sub = f" ({idx}/{len(rows)})" if len(rows) > 1 else ""
        active_set = row["set"]
        focus_rules = [r.key() for r in units if r.lhs in active_set and r.rhs[0] in active_set]
        rec.push(
            2,
            g,
            g,
            f"Tìm Δ_{row['A']} (biến đi tới được từ {fmt_sym(row['A'])} qua luật đơn vị){sub}",
            {
                "type": "unitGraph",
                "edges": edges,
                "rows": rows[:idx],
                "trivialVars": trivial_vars,
                "activeVar": row["A"],
                "activeSet": active_set,
            },
            focus=focus_rules,
            tags=unit_tags,
        )

    cur = g
    for row in rows:
        lhs = row["A"]
        tasks = [
            (target, paths[lhs][target], rule)
            for target in row["set"][1:]
            for rule in g0.rules_of(target)
            if not is_unit_rule(g0, rule)
        ]
        if not tasks:
            continue
        shown: list[dict] = []
        for idx, (target, path, src_rule) in enumerate(tasks):
            next_g = cur.clone()
            added = next_g.add_rule(Rule(lhs, src_rule.rhs))
            shown.append({"B": target, "path": path, "rhs": list(src_rule.rhs), "added": added})
            sub = f" ({idx + 1}/{len(tasks)})" if len(tasks) > 1 else ""
            rec.push(
                2,
                cur,
                next_g,
                f"Chép luật của {fmt_sym(target)} ∈ Δ_{lhs} lên {fmt_sym(lhs)}{sub}: {fmt_rule(src_rule)}",
                {"type": "copy", "A": lhs, "items": list(shown), "activeIdx": idx},
                focus=[src_rule.key()],
                tags=unit_tags,
            )
            cur = next_g

    for idx, u_rule in enumerate(units, start=1):
        next_g = cur.clone()
        next_g.remove_rules(lambda r, k=u_rule.key(): r.key() == k)
        rem_tags = {r.key(): "unit" for r in next_g.rules if is_unit_rule(next_g, r)}
        rem_tags[u_rule.key()] = "unit"
        sub = f" ({idx}/{len(units)})" if len(units) > 1 else ""
        rec.push(
            2,
            cur,
            next_g,
            f"Xóa luật đơn vị{sub}: {fmt_rule(u_rule)}",
            {
                "type": "ruleAction",
                "action": "del",
                "rule": u_rule.to_dict(),
                "progress": [idx, len(units)],
            },
            tags=rem_tags,
        )
        cur = next_g
    return cur


def _record_useless(rec: Recorder, g0: Grammar) -> Grammar:
    g = g0.clone()
    rec.push(3, g, g, "Loại bỏ ký hiệu vô ích (Bổ đề 1 → Bổ đề 2)", {"type": "uselessIntro"})

    gen_all, gen_rounds = lemma1_generating(g)
    gen_cur: list[str] = []
    completed1: list[dict] = []
    for round_idx, found in enumerate(gen_rounds, start=1):
        cur_added: list[str] = []
        cur_via: list[dict] = []
        for idx, (var, via_rule) in enumerate(found, start=1):
            gen_cur.append(var)
            cur_added.append(var)
            cur_via.append(via_rule.to_dict())
            vtags = {v: "gen" for v in gen_cur}
            snap = completed1 + [{
                "round": round_idx,
                "added": list(cur_added),
                "via": list(cur_via),
                "set": list(gen_cur),
            }]
            sub = f" ({idx}/{len(found)})" if len(found) > 1 else ""
            rec.push(
                3,
                g,
                g,
                f"Bổ đề 1 (dẫn ra chuỗi kết thúc) · Vòng {round_idx}{sub}: thêm {fmt_sym(var)}",
                {"type": "rounds", "setName": "lemma1", "rounds": snap, "done": False, "activeVar": var},
                focus=[via_rule.key()],
                var_tags=vtags,
            )
        completed1.append({
            "round": round_idx,
            "added": list(cur_added),
            "via": list(cur_via),
            "set": list(gen_cur),
        })

    stop1 = len(gen_rounds) + 1
    used_vars, _ = g.used_symbols()
    dead_vars = [v for v in used_vars if v not in gen_all]
    vtags1 = {v: "gen" for v in gen_all}
    for v in dead_vars:
        vtags1[v] = "dead"
    rec.push(
        3,
        g,
        g,
        f"Bổ đề 1 (dẫn ra chuỗi kết thúc) · Vòng {stop1}: không thêm được → dừng",
        {
            "type": "rounds",
            "setName": "lemma1",
            "rounds": completed1 + [{"round": stop1, "added": [], "via": [], "set": list(gen_all)}],
            "done": True,
            "activeVar": None,
        },
        var_tags=vtags1,
    )

    if g.start not in gen_all:
        next_g = g.clone()
        next_g.rules = []
        rec.push(
            3,
            g,
            next_g,
            f"{fmt_sym(g.start)} không dẫn ra chuỗi ký hiệu kết thúc nào",
            {
                "type": "note",
                "tone": "warn",
                "heading": "L(G) \\ {ε} = ∅",
                "lines": ["Không còn luật sinh nào."],
            },
        )
        return next_g

    for idx, dead_var in enumerate(dead_vars):
        next_g = g.clone()
        removed = [r.to_dict() for r in g.rules if r.lhs == dead_var or dead_var in r.rhs]
        next_g.remove_rules(lambda r, target=dead_var: r.lhs == target or target in r.rhs)
        vtags = {v: "gen" for v in gen_all}
        for v in dead_vars[idx:]:
            vtags[v] = "dead"
        sub = f" ({idx + 1}/{len(dead_vars)})" if len(dead_vars) > 1 else ""
        rec.push(
            3,
            g,
            next_g,
            f"Bổ đề 1 · Loại biến {fmt_sym(dead_var)} (∉ V'){sub}",
            {
                "type": "varDelete",
                "kind": "dead",
                "v": dead_var,
                "removed": removed,
                "progress": [idx + 1, len(dead_vars)],
            },
            var_tags=vtags,
        )
        g = next_g

    reach_all, terms_all, reach_rounds, term_snaps = lemma2_reachable(g)
    reach_cur = [g.start]
    completed2 = [{"round": 1, "added": [g.start], "via": [], "set": [g.start]}]
    rec.push(
        3,
        g,
        g,
        f"Bổ đề 2 (dẫn ra từ {fmt_sym(g.start)}) · Vòng 1: đặt V' = {{ {g.start} }}",
        {
            "type": "rounds",
            "setName": "lemma2",
            "rounds": list(completed2),
            "termsSet": [],
            "done": False,
            "activeVar": g.start,
        },
        var_tags={g.start: "reach"},
    )

    for round_idx, (found, terms_snap) in enumerate(zip(reach_rounds, term_snaps), start=2):
        cur_added: list[str] = []
        cur_via: list[dict] = []
        seen_via: set[str] = set()
        for idx, (var, via_rule) in enumerate(found, start=1):
            reach_cur.append(var)
            cur_added.append(var)
            if via_rule.key() not in seen_via:
                seen_via.add(via_rule.key())
                cur_via.append(via_rule.to_dict())
            vtags = {v: "reach" for v in reach_cur}
            snap = completed2 + [{
                "round": round_idx,
                "added": list(cur_added),
                "via": list(cur_via),
                "set": list(reach_cur),
            }]
            sub = f" ({idx}/{len(found)})" if len(found) > 1 else ""
            rec.push(
                3,
                g,
                g,
                f"Bổ đề 2 (dẫn ra từ {fmt_sym(g.start)}) · Vòng {round_idx}{sub}: thêm {fmt_sym(var)}",
                {
                    "type": "rounds",
                    "setName": "lemma2",
                    "rounds": snap,
                    "termsSet": list(terms_snap),
                    "done": False,
                    "activeVar": var,
                },
                focus=[via_rule.key()],
                var_tags=vtags,
            )
        completed2.append({
            "round": round_idx,
            "added": list(cur_added),
            "via": list(cur_via),
            "set": list(reach_cur),
        })

    stop2 = len(reach_rounds) + 2
    used_vars, _ = g.used_symbols()
    unreach_vars = [v for v in used_vars if v not in reach_all]
    vtags2 = {v: "reach" for v in reach_all}
    for v in unreach_vars:
        vtags2[v] = "unreach"
    rec.push(
        3,
        g,
        g,
        f"Bổ đề 2 (dẫn ra từ {fmt_sym(g.start)}) · Vòng {stop2}: không thêm được → dừng",
        {
            "type": "rounds",
            "setName": "lemma2",
            "rounds": completed2 + [{"round": stop2, "added": [], "via": [], "set": list(reach_all)}],
            "termsSet": list(terms_all),
            "done": True,
            "activeVar": None,
        },
        var_tags=vtags2,
    )

    for idx, unreach_var in enumerate(unreach_vars):
        next_g = g.clone()
        removed = [r.to_dict() for r in g.rules if r.lhs == unreach_var or unreach_var in r.rhs]
        next_g.remove_rules(lambda r, target=unreach_var: r.lhs == target or target in r.rhs)
        vtags = {v: "reach" for v in reach_all}
        for v in unreach_vars[idx:]:
            vtags[v] = "unreach"
        sub = f" ({idx + 1}/{len(unreach_vars)})" if len(unreach_vars) > 1 else ""
        rec.push(
            3,
            g,
            next_g,
            f"Bổ đề 2 · Loại biến {fmt_sym(unreach_var)} (∉ V'){sub}",
            {
                "type": "varDelete",
                "kind": "unreach",
                "v": unreach_var,
                "removed": removed,
                "progress": [idx + 1, len(unreach_vars)],
            },
            var_tags=vtags,
        )
        g = next_g
    return g


def _record_term(rec: Recorder, g0: Grammar, used: set[str]) -> Grammar:
    g = g0.clone()
    targets = [r for r in g.rules if len(r.rhs) >= 2 and any(not g.is_var(s) for s in r.rhs)]
    if not targets:
        rec.push(
            4,
            g,
            g,
            "Không có ký hiệu kết thúc trong luật dài (≥ 2)",
            {"type": "skip", "text": "Không cần tạo biến phụ C_a — bỏ qua bước này."},
        )
        return g

    terms: list[str] = []
    for r in targets:
        for s in r.rhs:
            if not g.is_var(s) and s not in terms:
                terms.append(s)
    terms.sort()

    rec.push(
        4,
        g,
        g,
        "Nhận diện ký hiệu kết thúc trong luật dài (≥ 2)",
        {"type": "termIntro", "terms": terms, "count": len(targets)},
        focus=[r.key() for r in targets],
        tags={r.key(): "term" for r in targets},
    )

    for term in terms:
        helper = unique_var_name(f"C_{term}", used)
        with_helper = g.clone()
        with_helper.vars.append(helper)
        with_helper.helpers.append(helper)
        helper_rule = Rule(helper, (term,))
        with_helper.add_rule(helper_rule)
        rec.push(
            4,
            g,
            with_helper,
            f"Tạo biến phụ mới {fmt_rule(helper_rule)}",
            {"type": "term", "a": term, "Ca": helper, "rows": [], "activeIdx": -1},
        )
        g = with_helper

        matching = [r for r in g.rules if r.lhs != helper and len(r.rhs) >= 2 and term in r.rhs]
        done_rows: list[dict] = []
        for idx, rule in enumerate(matching):
            next_g = g.clone()
            after_rhs = tuple(helper if s == term else s for s in rule.rhs)
            next_g.replace_rule(rule, Rule(rule.lhs, after_rhs))
            done_rows.append({"lhs": rule.lhs, "before": list(rule.rhs), "after": list(after_rhs)})
            sub = f" ({idx + 1}/{len(matching)})" if len(matching) > 1 else ""
            rec.push(
                4,
                g,
                next_g,
                f"Thay {fmt_sym(term)} → {fmt_sym(helper)}{sub} trong {fmt_rule(rule)}",
                {"type": "term", "a": term, "Ca": helper, "rows": list(done_rows), "activeIdx": idx},
                focus=[helper_rule.key()],
            )
            g = next_g
    return g


def _record_bin(rec: Recorder, g0: Grammar, used: set[str]) -> Grammar:
    g = g0.clone()
    long_rules = [r for r in g.rules if len(r.rhs) >= 3]
    if not long_rules:
        rec.push(
            5,
            g,
            g,
            "Không có luật dài (vế phải ≥ 3 ký hiệu)",
            {"type": "skip", "text": "Mọi vế phải đã dài tối đa 2 — bỏ qua bước này."},
        )
        return g

    rec.push(
        5,
        g,
        g,
        "Nhận diện các luật dài (vế phải ≥ 3 ký hiệu)",
        {"type": "binIntro", "count": len(long_rules)},
        focus=[r.key() for r in long_rules],
        tags={r.key(): "long" for r in long_rules},
    )

    suffix_helper: dict[tuple[str, ...], str] = {}
    counter = 1

    def next_helper() -> str:
        nonlocal counter
        while True:
            name = f"D{counter}"
            counter += 1
            if name not in used:
                used.add(name)
                return name

    for rule in long_rules:
        rec.push(
            5,
            g,
            g,
            f"Xét luật dài {fmt_rule(rule)}",
            {
                "type": "bin",
                "origLhs": rule.lhs,
                "origRhs": list(rule.rhs),
                "chain": [],
                "pending": rule.to_dict(),
                "activeD": None,
            },
            focus=[rule.key()],
        )

        chain: list[dict] = []
        cur_lhs = rule.lhs
        cur_rhs = rule.rhs
        step_num = 1
        total_splits = len(rule.rhs) - 2

        while len(cur_rhs) > 2:
            head, tail = cur_rhs[0], cur_rhs[1:]
            next_g = g.clone()
            sub = f" · Bước {step_num}/{total_splits}" if total_splits > 1 else ""

            if tail in suffix_helper:
                helper = suffix_helper[tail]
                new_rule = Rule(cur_lhs, (head, helper))
                next_g.replace_rule(Rule(cur_lhs, cur_rhs), new_rule)
                chain.append(new_rule.to_dict())
                rec.push(
                    5,
                    g,
                    next_g,
                    f"Tách {fmt_rule(rule)}{sub}: dùng lại {fmt_sym(helper)}",
                    {
                        "type": "bin",
                        "origLhs": rule.lhs,
                        "origRhs": list(rule.rhs),
                        "chain": list(chain),
                        "pending": None,
                        "activeD": helper,
                    },
                )
                g = next_g
                break

            helper = next_helper()
            suffix_helper[tail] = helper
            next_g.vars.append(helper)
            next_g.helpers.append(helper)
            head_rule = Rule(cur_lhs, (head, helper))
            tail_rule = Rule(helper, tail)
            next_g.replace_rule(Rule(cur_lhs, cur_rhs), head_rule)
            next_g.add_rule(tail_rule)
            chain.append(head_rule.to_dict())

            is_last = len(tail) == 2
            shown_chain = chain + [tail_rule.to_dict()] if is_last else list(chain)
            pending = None if is_last else tail_rule.to_dict()
            rec.push(
                5,
                g,
                next_g,
                f"Tách {fmt_rule(rule)}{sub}: đặt {fmt_rule(tail_rule)}",
                {
                    "type": "bin",
                    "origLhs": rule.lhs,
                    "origRhs": list(rule.rhs),
                    "chain": shown_chain,
                    "pending": pending,
                    "activeD": helper,
                },
            )
            g = next_g
            cur_lhs = helper
            cur_rhs = tail
            step_num += 1
    return g


def _record_done(rec: Recorder, g: Grammar, snapshots: list[dict]) -> None:
    rec.push(
        6,
        g,
        g,
        "Hoàn thành: văn phạm đã đạt chuẩn CNF" if g.rules else "Văn phạm rỗng (L(G) \\ {ε} = ∅)",
        {"type": "summary", "snapshots": snapshots},
    )


def _snapshot(stage: int, label: str, g: Grammar) -> dict:
    used_vars, _ = g.used_symbols()
    return {"stage": stage, "label": label, "vars": used_vars, "ruleCount": len(g.rules)}


def build_trace(text: str) -> dict:
    g0, errors = parse_grammar(text)
    if g0 is None:
        return {"ok": False, "errors": errors}

    used = set(g0.vars)
    for r in g0.rules:
        used.update(r.rhs)

    rec = Recorder()
    snapshots = [_snapshot(0, "Văn phạm gốc", g0)]

    _record_input(rec, g0)
    g1 = _record_epsilon(rec, g0)
    snapshots.append(_snapshot(1, "Sau loại luật sinh ε", g1))
    g2 = _record_unit(rec, g1)
    snapshots.append(_snapshot(2, "Sau loại luật đơn vị", g2))
    g3 = _record_useless(rec, g2)
    snapshots.append(_snapshot(3, "Sau loại ký hiệu vô ích", g3))
    g4 = _record_term(rec, g3, used)
    snapshots.append(_snapshot(4, "Sau thay ký hiệu kết thúc", g4))
    g5 = _record_bin(rec, g4, used)
    snapshots.append(_snapshot(5, "Sau tách luật dài", g5))
    _record_done(rec, g5, snapshots)

    return {
        "ok": True,
        "stages": STAGES,
        "isCNF": is_cnf(g5),
        "frames": rec.frames,
        "snapshots": snapshots,
        "allVars": rec.all_vars,
        "helpers": rec.helpers,
    }
