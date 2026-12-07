from core.grammar import Grammar, Rule


def unique_var_name(base: str, used: set[str]) -> str:
    name = base
    while name in used:
        name += "'"
    used.add(name)
    return name


def isolate_terminals(grammar: Grammar, used: set[str] | None = None, on_event=None) -> Grammar:
    """Thay ký hiệu kết thúc trong luật dài >= 2 bằng biến phụ C_a (Định lý 5.5)."""
    g = grammar.clone()
    if used is None:
        used = set(g.vars)
        for r in g.rules:
            used.update(r.rhs)

    targets = [r for r in g.rules if len(r.rhs) >= 2 and any(not g.is_var(s) for s in r.rhs)]
    if not targets:
        if on_event is not None:
            on_event("term_skip", {"grammar": g})
        return g

    terms: list[str] = []
    for r in targets:
        for s in r.rhs:
            if not g.is_var(s) and s not in terms:
                terms.append(s)
    terms.sort()

    if on_event is not None:
        on_event("term_intro", {"grammar": g.clone(), "terms": terms, "targets": targets})

    for term in terms:
        prev_g = g.clone() if on_event is not None else None
        helper = unique_var_name(f"C_{term}", used)
        g.vars.append(helper)
        g.helpers.append(helper)
        helper_rule = Rule(helper, (term,))
        g.add_rule(helper_rule)
        if on_event is not None:
            on_event("term_create", {
                "prev": prev_g,
                "next": g.clone(),
                "term": term,
                "helper": helper,
                "helper_rule": helper_rule,
            })

        matching = [r for r in g.rules if r.lhs != helper and len(r.rhs) >= 2 and term in r.rhs]
        for idx, r in enumerate(matching):
            prev_g = g.clone() if on_event is not None else None
            new_rhs = tuple(helper if s == term else s for s in r.rhs)
            g.replace_rule(r, Rule(r.lhs, new_rhs))
            if on_event is not None:
                on_event("term_replace", {
                    "prev": prev_g,
                    "next": g.clone(),
                    "term": term,
                    "helper": helper,
                    "helper_rule": helper_rule,
                    "rule": r,
                    "after_rhs": new_rhs,
                    "index": idx,
                    "total": len(matching),
                })
    return g
