from core.grammar import Grammar, Rule


def is_unit_rule(grammar: Grammar, rule: Rule) -> bool:
    return len(rule.rhs) == 1 and grammar.is_var(rule.rhs[0])


def compute_unit_closure(
    grammar: Grammar,
) -> tuple[list[str], dict[str, list[str]], dict[str, dict[str, list[str]]]]:
    units = [r for r in grammar.rules if is_unit_rule(grammar, r)]
    lhs_vars: list[str] = []
    for r in grammar.rules:
        if r.lhs not in lhs_vars:
            lhs_vars.append(r.lhs)

    delta: dict[str, list[str]] = {}
    paths: dict[str, dict[str, list[str]]] = {}
    for start_var in lhs_vars:
        closure = [start_var]
        chains: dict[str, list[str]] = {start_var: [start_var]}
        changed = True
        while changed:
            changed = False
            added_in_round: list[str] = []
            for var_b in closure:
                for u in units:
                    if u.lhs == var_b:
                        var_c = u.rhs[0]
                        if var_c not in closure and var_c not in added_in_round:
                            added_in_round.append(var_c)
                            chains[var_c] = chains[var_b] + [var_c]
                            changed = True
            closure.extend(added_in_round)
        delta[start_var] = closure
        paths[start_var] = chains
    return lhs_vars, delta, paths


def eliminate_unit(grammar: Grammar, on_event=None) -> Grammar:
    """Loại bỏ luật sinh đơn vị (Định lý 5.4), tùy chọn phát sự kiện từng bước qua on_event."""
    g = grammar.clone()
    units = [r for r in g.rules if is_unit_rule(g, r)]
    if not units:
        if on_event is not None:
            on_event("unit_skip", {"grammar": g})
        return g

    lhs_vars, delta, paths = compute_unit_closure(grammar)
    if on_event is not None:
        on_event("unit_closure", {
            "grammar": g.clone(),
            "units": units,
            "lhs_vars": lhs_vars,
            "delta": delta,
            "paths": paths,
        })

    for var in lhs_vars:
        tasks = [
            (target, paths[var][target], rule)
            for target in delta[var][1:]
            for rule in grammar.rules_of(target)
            if not is_unit_rule(grammar, rule)
        ]
        if not tasks:
            continue
        if on_event is not None:
            on_event("unit_copy_start", {"lhs": var, "total": len(tasks)})
        for idx, (target, path, src_rule) in enumerate(tasks):
            prev_g = g.clone() if on_event is not None else None
            added = g.add_rule(Rule(var, src_rule.rhs))
            if on_event is not None:
                on_event("unit_copy_step", {
                    "prev": prev_g,
                    "next": g.clone(),
                    "lhs": var,
                    "target": target,
                    "path": path,
                    "src_rule": src_rule,
                    "added": added,
                    "index": idx,
                    "total": len(tasks),
                })

    if on_event is not None:
        for idx, u_rule in enumerate(units, start=1):
            prev_g = g.clone()
            g.remove_rules(lambda r, target=u_rule: r == target)
            on_event("unit_remove", {
                "prev": prev_g,
                "next": g.clone(),
                "rule": u_rule,
                "index": idx,
                "total": len(units),
            })
    else:
        g.remove_rules(lambda r: is_unit_rule(g, r))
    return g
