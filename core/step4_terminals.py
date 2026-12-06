from core.grammar import Grammar, Rule


def unique_var_name(base: str, used: set[str]) -> str:
    name = base
    while name in used:
        name += "'"
    used.add(name)
    return name


def isolate_terminals(grammar: Grammar, used: set[str] | None = None) -> Grammar:
    g = grammar.clone()
    if used is None:
        used = set(g.vars)
        for r in g.rules:
            used.update(r.rhs)

    targets = [r for r in g.rules if len(r.rhs) >= 2 and any(not g.is_var(s) for s in r.rhs)]
    terms: list[str] = []
    for r in targets:
        for s in r.rhs:
            if not g.is_var(s) and s not in terms:
                terms.append(s)
    terms.sort()

    for term in terms:
        helper = unique_var_name(f"C_{term}", used)
        g.vars.append(helper)
        g.helpers.append(helper)
        g.add_rule(Rule(helper, (term,)))
        for r in [x for x in g.rules if x.lhs != helper and len(x.rhs) >= 2 and term in x.rhs]:
            new_rhs = tuple(helper if s == term else s for s in r.rhs)
            g.replace_rule(r, Rule(r.lhs, new_rhs))
    return g
