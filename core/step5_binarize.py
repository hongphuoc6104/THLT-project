from core.grammar import Grammar, Rule


def binarize_long_rules(grammar: Grammar, used: set[str] | None = None, on_event=None) -> Grammar:
    """Tách tuần tự các luật có vế phải >= 3 biến bằng biến phụ D1, D2, ... (Định lý 5.5)."""
    g = grammar.clone()
    if used is None:
        used = set(g.vars)
        for r in g.rules:
            used.update(r.rhs)

    long_rules = [r for r in g.rules if len(r.rhs) >= 3]
    if not long_rules:
        if on_event is not None:
            on_event("bin_skip", {"grammar": g})
        return g

    if on_event is not None:
        on_event("bin_intro", {"grammar": g.clone(), "long_rules": long_rules})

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
        if on_event is not None:
            on_event("bin_rule_start", {"grammar": g.clone(), "rule": rule})
        cur_lhs = rule.lhs
        cur_rhs = rule.rhs
        step_num = 1
        total_splits = len(rule.rhs) - 2
        while len(cur_rhs) > 2:
            prev_g = g.clone() if on_event is not None else None
            head, tail = cur_rhs[0], cur_rhs[1:]
            helper = next_helper()
            g.vars.append(helper)
            g.helpers.append(helper)
            head_rule = Rule(cur_lhs, (head, helper))
            tail_rule = Rule(helper, tail)
            g.replace_rule(Rule(cur_lhs, cur_rhs), head_rule)
            g.add_rule(tail_rule)
            if on_event is not None:
                on_event("bin_split", {
                    "prev": prev_g,
                    "next": g.clone(),
                    "orig_rule": rule,
                    "head_rule": head_rule,
                    "tail_rule": tail_rule,
                    "helper": helper,
                    "step_num": step_num,
                    "total_splits": total_splits,
                    "is_last": len(tail) == 2,
                })
            cur_lhs = helper
            cur_rhs = tail
            step_num += 1
    return g
