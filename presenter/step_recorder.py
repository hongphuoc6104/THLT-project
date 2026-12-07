from core import (
    EPS,
    Grammar,
    Rule,
    binarize_long_rules,
    classify_rule,
    eliminate_epsilon,
    eliminate_unit,
    eliminate_useless,
    is_cnf,
    is_unit_rule,
    isolate_terminals,
    parse_grammar,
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


def _push_round_frames(
    rec: Recorder,
    stage: int,
    g: Grammar,
    set_name: str,
    prefix: str,
    tag_name: str,
    rounds: list[list[tuple[str, Rule]]],
    final_set: list[str],
    *,
    start_round: int = 1,
    initial_cur: list[str] | None = None,
    initial_completed: list[dict] | None = None,
    stop_extra_tags: dict[str, str] | None = None,
    term_snaps: list[list[str]] | None = None,
    final_terms: list[str] | None = None,
    dedup_via: bool = False,
) -> None:
    """Phát chuỗi khung hình bảng lặp (dùng chung cho Nullable, Bổ đề 1 và Bổ đề 2)."""
    cur = list(initial_cur or [])
    completed = list(initial_completed or [])

    for offset, found in enumerate(rounds):
        round_idx = start_round + offset
        cur_added: list[str] = []
        cur_via: list[dict] = []
        seen_via: set[str] = set()
        terms_snap = term_snaps[offset] if term_snaps is not None else None
        for idx, (var, via_rule) in enumerate(found, start=1):
            cur.append(var)
            cur_added.append(var)
            if not dedup_via or via_rule.key() not in seen_via:
                seen_via.add(via_rule.key())
                cur_via.append(via_rule.to_dict())
            vtags = {v: tag_name for v in cur}
            snap = completed + [{
                "round": round_idx,
                "added": list(cur_added),
                "via": list(cur_via),
                "set": list(cur),
            }]
            sub = f" ({idx}/{len(found)})" if len(found) > 1 else ""
            panel = {
                "type": "rounds",
                "setName": set_name,
                "rounds": snap,
                "done": False,
                "activeVar": var,
            }
            if terms_snap is not None:
                panel["termsSet"] = list(terms_snap)
            rec.push(
                stage,
                g,
                g,
                f"{prefix} · Vòng {round_idx}{sub}: thêm {fmt_sym(var)}",
                panel,
                focus=[via_rule.key()],
                var_tags=vtags,
            )
        completed.append({
            "round": round_idx,
            "added": list(cur_added),
            "via": list(cur_via),
            "set": list(cur),
        })

    stop_round = start_round + len(rounds)
    vtags = {v: tag_name for v in final_set}
    if stop_extra_tags:
        vtags.update(stop_extra_tags)
    stop_panel = {
        "type": "rounds",
        "setName": set_name,
        "rounds": completed + [{"round": stop_round, "added": [], "via": [], "set": list(final_set)}],
        "done": True,
        "activeVar": None,
    }
    if final_terms is not None:
        stop_panel["termsSet"] = list(final_terms)
    rec.push(
        stage,
        g,
        g,
        f"{prefix} · Vòng {stop_round}: không thêm được → dừng",
        stop_panel,
        var_tags=vtags,
    )


def _record_input(rec: Recorder, g: Grammar) -> None:
    rec.push(0, g, g, "Nhập văn phạm cần chuẩn hóa", {"type": "input"})

    tags: dict[str, str] = {}
    counts = {"eps": 0, "unit": 0, "term": 0, "long": 0, "ok": 0}
    for rule in g.rules:
        kind = classify_rule(g, rule)
        k = rule.key()
        tags[k] = kind
        if kind == "termlong":
            counts["term"] += 1
            counts["long"] += 1
        else:
            counts[kind] += 1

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
    vtags: dict[str, str] = {}
    combo_start_g: Grammar | None = None
    combo_rows: list[dict] = []

    def on_event(kind: str, ev: dict) -> None:
        nonlocal vtags, combo_start_g, combo_rows
        if kind == "eps_skip":
            g = ev["grammar"]
            rec.push(
                1,
                g,
                g,
                "Không có luật sinh ε (A → ε)",
                {"type": "skip", "text": "Không có luật sinh ε (A → ε) — bỏ qua bước này."},
            )
        elif kind == "eps_nullable":
            nullable_all = ev["nullable"]
            vtags = {v: "nullable" for v in nullable_all}
            _push_round_frames(
                rec,
                1,
                ev["grammar"],
                "Nullable",
                "Tìm tập biến rỗng Nullable",
                "nullable",
                ev["rounds"],
                nullable_all,
            )
        elif kind == "eps_combo_start":
            rule = ev["rule"]
            pos = ev["positions"]
            total = ev["total"]
            combo_start_g = ev["grammar"]
            combo_rows = [{"keep": [True] * len(pos), "rhs": list(rule.rhs), "status": "orig"}]
            if total <= 8:
                rec.push(
                    1,
                    combo_start_g,
                    combo_start_g,
                    f"Xét luật có biến rỗng: {fmt_rule(rule)}",
                    {
                        "type": "combos",
                        "ruleId": rule.key(),
                        "lhs": rule.lhs,
                        "rhs": list(rule.rhs),
                        "positions": pos,
                        "rows": list(combo_rows),
                        "totalRows": total,
                        "activeRow": 0,
                    },
                    focus=[rule.key()],
                    var_tags=vtags,
                )
        elif kind == "eps_combo_case":
            rule = ev["rule"]
            pos = ev["positions"]
            mask = ev["mask"]
            total = ev["total"]
            new_rhs = ev["new_rhs"]
            combo_rows.append({
                "keep": [not (mask & (1 << j)) for j in range(len(pos))],
                "rhs": list(new_rhs),
                "status": ev["status"],
            })
            if total <= 8:
                drop = ev["drop"]
                dropped_names = ", ".join(fmt_sym(rule.rhs[i]) for i in pos if i in drop)
                case_tag = f" (tổ hợp {mask}/{total - 1})" if total - 1 > 1 else ""
                rec.push(
                    1,
                    ev["prev"],
                    ev["next"],
                    f"Luật {fmt_rule(rule)}: thế {dropped_names} = ε{case_tag}",
                    {
                        "type": "combos",
                        "ruleId": rule.key(),
                        "lhs": rule.lhs,
                        "rhs": list(rule.rhs),
                        "positions": pos,
                        "rows": list(combo_rows),
                        "totalRows": total,
                        "activeRow": mask,
                    },
                    focus=[rule.key()],
                    var_tags=vtags,
                )
        elif kind == "eps_combo_end":
            total = ev["total"]
            if total > 8:
                rule = ev["rule"]
                rec.push(
                    1,
                    combo_start_g,
                    ev["grammar"],
                    f"Luật {fmt_rule(rule)}: sinh các trường hợp thế biến rỗng",
                    {
                        "type": "combos",
                        "ruleId": rule.key(),
                        "lhs": rule.lhs,
                        "rhs": list(rule.rhs),
                        "positions": ev["positions"],
                        "rows": list(combo_rows),
                        "totalRows": total,
                        "activeRow": -1,
                    },
                    focus=[rule.key()],
                    var_tags=vtags,
                )
        elif kind == "eps_remove":
            eps_rule = ev["rule"]
            idx, total = ev["index"], ev["total"]
            sub = f" ({idx}/{total})" if total > 1 else ""
            rec.push(
                1,
                ev["prev"],
                ev["next"],
                f"Xóa luật sinh ε{sub}: {fmt_rule(eps_rule)}",
                {
                    "type": "ruleAction",
                    "action": "del",
                    "rule": eps_rule.to_dict(),
                    "progress": [idx, total],
                },
            )

    return eliminate_epsilon(g0, on_event=on_event)


def _record_unit(rec: Recorder, g0: Grammar) -> Grammar:
    unit_tags: dict[str, str] = {}
    shown: list[dict] = []

    def on_event(kind: str, ev: dict) -> None:
        nonlocal unit_tags, shown
        if kind == "unit_skip":
            g = ev["grammar"]
            rec.push(
                2,
                g,
                g,
                "Không có luật đơn vị (A → B)",
                {"type": "skip", "text": "Không có luật đơn vị (A → B) — bỏ qua bước này."},
            )
        elif kind == "unit_closure":
            g = ev["grammar"]
            units = ev["units"]
            lhs_vars = ev["lhs_vars"]
            delta = ev["delta"]
            paths = ev["paths"]
            unit_tags = {r.key(): "unit" for r in units}
            unit_rules = [{"lhs": r.lhs, "rhs": list(r.rhs)} for r in units]
            rec.push(
                2,
                g,
                g,
                "Nhận diện các luật đơn vị (A → B)",
                {"type": "unitClosure", "units": unit_rules, "rows": None, "activeVar": None},
                focus=[r.key() for r in units],
                tags=unit_tags,
            )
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
                    f"Tìm Δ_{row['A']} (biến dẫn xuất được từ {fmt_sym(row['A'])} qua luật đơn vị){sub}",
                    {
                        "type": "unitClosure",
                        "units": unit_rules,
                        "rows": rows[:idx],
                        "trivialVars": trivial_vars,
                        "activeVar": row["A"],
                        "activeSet": active_set,
                    },
                    focus=focus_rules,
                    tags=unit_tags,
                )
        elif kind == "unit_copy_start":
            shown = []
        elif kind == "unit_copy_step":
            lhs = ev["lhs"]
            target = ev["target"]
            src_rule = ev["src_rule"]
            idx, total = ev["index"], ev["total"]
            shown.append({"B": target, "path": ev["path"], "rhs": list(src_rule.rhs), "added": ev["added"]})
            sub = f" ({idx + 1}/{total})" if total > 1 else ""
            rec.push(
                2,
                ev["prev"],
                ev["next"],
                f"Chép luật của {fmt_sym(target)} ∈ Δ_{lhs} lên {fmt_sym(lhs)}{sub}: {fmt_rule(src_rule)}",
                {"type": "copy", "A": lhs, "items": list(shown), "activeIdx": idx},
                focus=[src_rule.key()],
                tags=unit_tags,
            )
        elif kind == "unit_remove":
            u_rule = ev["rule"]
            next_g = ev["next"]
            idx, total = ev["index"], ev["total"]
            rem_tags = {r.key(): "unit" for r in next_g.rules if is_unit_rule(next_g, r)}
            rem_tags[u_rule.key()] = "unit"
            sub = f" ({idx}/{total})" if total > 1 else ""
            rec.push(
                2,
                ev["prev"],
                next_g,
                f"Xóa luật đơn vị{sub}: {fmt_rule(u_rule)}",
                {
                    "type": "ruleAction",
                    "action": "del",
                    "rule": u_rule.to_dict(),
                    "progress": [idx, total],
                },
                tags=rem_tags,
            )

    return eliminate_unit(g0, on_event=on_event)


def _record_useless(rec: Recorder, g0: Grammar) -> Grammar:
    def on_event(kind: str, ev: dict) -> None:
        if kind == "useless_intro":
            g = ev["grammar"]
            rec.push(3, g, g, "Loại bỏ ký hiệu vô ích (Bổ đề 1 → Bổ đề 2)", {"type": "uselessIntro"})
        elif kind == "useless_lemma1":
            dead_vars = ev["dead_vars"]
            _push_round_frames(
                rec,
                3,
                ev["grammar"],
                "lemma1",
                "Bổ đề 1 (dẫn ra chuỗi kết thúc)",
                "gen",
                ev["rounds"],
                ev["generating"],
                stop_extra_tags={v: "dead" for v in dead_vars},
            )
        elif kind == "useless_empty":
            rec.push(
                3,
                ev["prev"],
                ev["next"],
                f"{fmt_sym(ev['start'])} không dẫn ra chuỗi ký hiệu kết thúc nào",
                {
                    "type": "note",
                    "tone": "warn",
                    "heading": "L(G) \\ {ε} = ∅",
                    "lines": ["Không còn luật sinh nào."],
                },
            )
        elif kind == "useless_remove_dead":
            dead_var = ev["var"]
            idx, total = ev["index"], ev["total"]
            vtags = {v: "gen" for v in ev["generating"]}
            for v in ev["dead_vars"][idx:]:
                vtags[v] = "dead"
            sub = f" ({idx + 1}/{total})" if total > 1 else ""
            rec.push(
                3,
                ev["prev"],
                ev["next"],
                f"Bổ đề 1 · Loại biến {fmt_sym(dead_var)} (∉ V'){sub}",
                {
                    "type": "varDelete",
                    "kind": "dead",
                    "v": dead_var,
                    "removed": [r.to_dict() for r in ev["removed"]],
                    "progress": [idx + 1, total],
                },
                var_tags=vtags,
            )
        elif kind == "useless_lemma2":
            g = ev["grammar"]
            start = g.start
            completed2 = [{"round": 1, "added": [start], "via": [], "set": [start]}]
            rec.push(
                3,
                g,
                g,
                f"Bổ đề 2 (dẫn ra từ {fmt_sym(start)}) · Vòng 1: đặt V' = {{ {start} }}",
                {
                    "type": "rounds",
                    "setName": "lemma2",
                    "rounds": list(completed2),
                    "termsSet": [],
                    "done": False,
                    "activeVar": start,
                },
                var_tags={start: "reach"},
            )
            _push_round_frames(
                rec,
                3,
                g,
                "lemma2",
                f"Bổ đề 2 (dẫn ra từ {fmt_sym(start)})",
                "reach",
                ev["rounds"],
                ev["reachable"],
                start_round=2,
                initial_cur=[start],
                initial_completed=completed2,
                stop_extra_tags={v: "unreach" for v in ev["unreach_vars"]},
                term_snaps=ev["term_snaps"],
                final_terms=ev["terms"],
                dedup_via=True,
            )
        elif kind == "useless_remove_unreach":
            unreach_var = ev["var"]
            idx, total = ev["index"], ev["total"]
            vtags = {v: "reach" for v in ev["reachable"]}
            for v in ev["unreach_vars"][idx:]:
                vtags[v] = "unreach"
            sub = f" ({idx + 1}/{total})" if total > 1 else ""
            rec.push(
                3,
                ev["prev"],
                ev["next"],
                f"Bổ đề 2 · Loại biến {fmt_sym(unreach_var)} (∉ V'){sub}",
                {
                    "type": "varDelete",
                    "kind": "unreach",
                    "v": unreach_var,
                    "removed": [r.to_dict() for r in ev["removed"]],
                    "progress": [idx + 1, total],
                },
                var_tags=vtags,
            )

    return eliminate_useless(g0, on_event=on_event)


def _record_term(rec: Recorder, g0: Grammar, used: set[str]) -> Grammar:
    done_rows: list[dict] = []

    def on_event(kind: str, ev: dict) -> None:
        nonlocal done_rows
        if kind == "term_skip":
            g = ev["grammar"]
            rec.push(
                4,
                g,
                g,
                "Không có ký hiệu kết thúc trong luật dài (≥ 2)",
                {"type": "skip", "text": "Không cần tạo biến phụ C_a — bỏ qua bước này."},
            )
        elif kind == "term_intro":
            g = ev["grammar"]
            targets = ev["targets"]
            rec.push(
                4,
                g,
                g,
                "Nhận diện ký hiệu kết thúc trong luật dài (≥ 2)",
                {"type": "termIntro", "terms": ev["terms"], "count": len(targets)},
                focus=[r.key() for r in targets],
                tags={r.key(): "term" for r in targets},
            )
        elif kind == "term_create":
            done_rows = []
            helper_rule = ev["helper_rule"]
            rec.push(
                4,
                ev["prev"],
                ev["next"],
                f"Tạo biến phụ mới {fmt_rule(helper_rule)}",
                {"type": "term", "a": ev["term"], "Ca": ev["helper"], "rows": [], "activeIdx": -1},
            )
        elif kind == "term_replace":
            rule = ev["rule"]
            after_rhs = ev["after_rhs"]
            idx, total = ev["index"], ev["total"]
            done_rows.append({"lhs": rule.lhs, "before": list(rule.rhs), "after": list(after_rhs)})
            sub = f" ({idx + 1}/{total})" if total > 1 else ""
            rec.push(
                4,
                ev["prev"],
                ev["next"],
                f"Thay {fmt_sym(ev['term'])} → {fmt_sym(ev['helper'])}{sub} trong {fmt_rule(rule)}",
                {"type": "term", "a": ev["term"], "Ca": ev["helper"], "rows": list(done_rows), "activeIdx": idx},
                focus=[ev["helper_rule"].key()],
            )

    return isolate_terminals(g0, used=used, on_event=on_event)


def _record_bin(rec: Recorder, g0: Grammar, used: set[str]) -> Grammar:
    chain: list[dict] = []

    def on_event(kind: str, ev: dict) -> None:
        nonlocal chain
        if kind == "bin_skip":
            g = ev["grammar"]
            rec.push(
                5,
                g,
                g,
                "Không có luật dài (vế phải ≥ 3 ký hiệu)",
                {"type": "skip", "text": "Mọi vế phải đã dài tối đa 2 — bỏ qua bước này."},
            )
        elif kind == "bin_intro":
            g = ev["grammar"]
            long_rules = ev["long_rules"]
            rec.push(
                5,
                g,
                g,
                "Nhận diện các luật dài (vế phải ≥ 3 ký hiệu)",
                {"type": "binIntro", "count": len(long_rules)},
                focus=[r.key() for r in long_rules],
                tags={r.key(): "long" for r in long_rules},
            )
        elif kind == "bin_rule_start":
            chain = []
            rule = ev["rule"]
            g = ev["grammar"]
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
        elif kind == "bin_split":
            orig_rule = ev["orig_rule"]
            head_rule = ev["head_rule"]
            tail_rule = ev["tail_rule"]
            is_last = ev["is_last"]
            chain.append(head_rule.to_dict())
            shown_chain = chain + [tail_rule.to_dict()] if is_last else list(chain)
            pending = None if is_last else tail_rule.to_dict()
            step_num, total_splits = ev["step_num"], ev["total_splits"]
            sub = f" · Bước {step_num}/{total_splits}" if total_splits > 1 else ""
            rec.push(
                5,
                ev["prev"],
                ev["next"],
                f"Tách {fmt_rule(orig_rule)}{sub}: đặt {fmt_rule(tail_rule)}",
                {
                    "type": "bin",
                    "origLhs": orig_rule.lhs,
                    "origRhs": list(orig_rule.rhs),
                    "chain": shown_chain,
                    "pending": pending,
                    "activeD": ev["helper"],
                },
            )

    return binarize_long_rules(g0, used=used, on_event=on_event)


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
    """Phân tích văn phạm đầu vào và tạo chuỗi khung hình minh họa đủ 5 bước sang CNF."""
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
