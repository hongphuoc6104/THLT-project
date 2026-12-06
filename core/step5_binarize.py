from core.grammar import Grammar, Rule


def binarize_long_rules(grammar: Grammar, used: set[str] | None = None) -> Grammar:
    g = grammar.clone()
    if used is None:
        used = set(g.vars)
        for r in g.rules:
            used.update(r.rhs)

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

    for rule in [r for r in g.rules if len(r.rhs) >= 3]:
        cur_lhs = rule.lhs
        cur_rhs = rule.rhs
        while len(cur_rhs) > 2:
            head, tail = cur_rhs[0], cur_rhs[1:]
            if tail in suffix_helper:
                helper = suffix_helper[tail]
                g.replace_rule(Rule(cur_lhs, cur_rhs), Rule(cur_lhs, (head, helper)))
                break
            helper = next_helper()
            suffix_helper[tail] = helper
            g.vars.append(helper)
            g.helpers.append(helper)
            g.replace_rule(Rule(cur_lhs, cur_rhs), Rule(cur_lhs, (head, helper)))
            g.add_rule(Rule(helper, tail))
            cur_lhs = helper
            cur_rhs = tail
    return g
