from core.grammar import Grammar, Rule


def lemma1_generating(grammar: Grammar) -> tuple[list[str], list[list[tuple[str, Rule]]]]:
    generating: list[str] = []
    rounds: list[list[tuple[str, Rule]]] = []
    while True:
        found: list[tuple[str, Rule]] = []
        for rule in grammar.rules:
            if rule.lhs in generating or any(v == rule.lhs for v, _ in found):
                continue
            if all(not grammar.is_var(sym) or sym in generating for sym in rule.rhs):
                found.append((rule.lhs, rule))
        if not found:
            break
        for var, _ in found:
            generating.append(var)
        rounds.append(found)
    return generating, rounds


def lemma2_reachable(
    grammar: Grammar,
) -> tuple[list[str], list[str], list[list[tuple[str, Rule]]], list[list[str]]]:
    reachable = [grammar.start]
    reachable_terms: list[str] = []
    var_rounds: list[list[tuple[str, Rule]]] = []
    term_snapshots: list[list[str]] = []
    frontier = [grammar.start]

    while True:
        found: list[tuple[str, Rule]] = []
        for var in frontier:
            for rule in grammar.rules_of(var):
                for sym in rule.rhs:
                    if grammar.is_var(sym):
                        if sym not in reachable and not any(v == sym for v, _ in found):
                            found.append((sym, rule))
                    elif sym not in reachable_terms:
                        reachable_terms.append(sym)
        if not found:
            break
        for var, _ in found:
            reachable.append(var)
        var_rounds.append(found)
        term_snapshots.append(list(reachable_terms))
        frontier = [v for v, _ in found]

    return reachable, reachable_terms, var_rounds, term_snapshots


def eliminate_useless(grammar: Grammar, on_event=None) -> Grammar:
    """Loại bỏ ký hiệu vô ích theo thứ tự Bổ đề 1 rồi Bổ đề 2 (Định lý 5.2)."""
    g = grammar.clone()
    if on_event is not None:
        on_event("useless_intro", {"grammar": g.clone()})

    generating, gen_rounds = lemma1_generating(g)
    used_vars, _ = g.used_symbols()
    dead_vars = [v for v in used_vars if v not in generating]
    if on_event is not None:
        on_event("useless_lemma1", {
            "grammar": g.clone(),
            "generating": generating,
            "rounds": gen_rounds,
            "dead_vars": dead_vars,
        })

    if g.start not in generating:
        prev_g = g.clone() if on_event is not None else None
        g.rules = []
        if on_event is not None:
            on_event("useless_empty", {"prev": prev_g, "next": g.clone(), "start": g.start})
        return g

    for idx, dead_var in enumerate(dead_vars):
        prev_g = g.clone() if on_event is not None else None
        removed = [r for r in g.rules if r.lhs == dead_var or dead_var in r.rhs] if on_event is not None else []
        g.remove_rules(lambda r, target=dead_var: r.lhs == target or target in r.rhs)
        if on_event is not None:
            on_event("useless_remove_dead", {
                "prev": prev_g,
                "next": g.clone(),
                "var": dead_var,
                "removed": removed,
                "index": idx,
                "total": len(dead_vars),
                "generating": generating,
                "dead_vars": dead_vars,
            })

    reachable, terms_all, reach_rounds, term_snaps = lemma2_reachable(g)
    used_vars, _ = g.used_symbols()
    unreach_vars = [v for v in used_vars if v not in reachable]
    if on_event is not None:
        on_event("useless_lemma2", {
            "grammar": g.clone(),
            "reachable": reachable,
            "terms": terms_all,
            "rounds": reach_rounds,
            "term_snaps": term_snaps,
            "unreach_vars": unreach_vars,
        })

    for idx, unreach_var in enumerate(unreach_vars):
        prev_g = g.clone() if on_event is not None else None
        removed = [r for r in g.rules if r.lhs == unreach_var or unreach_var in r.rhs] if on_event is not None else []
        g.remove_rules(lambda r, target=unreach_var: r.lhs == target or target in r.rhs)
        if on_event is not None:
            on_event("useless_remove_unreach", {
                "prev": prev_g,
                "next": g.clone(),
                "var": unreach_var,
                "removed": removed,
                "index": idx,
                "total": len(unreach_vars),
                "reachable": reachable,
                "unreach_vars": unreach_vars,
            })
    return g
