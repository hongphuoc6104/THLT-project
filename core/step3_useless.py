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


def eliminate_useless(grammar: Grammar) -> Grammar:
    g = grammar.clone()
    generating, _ = lemma1_generating(g)
    if g.start not in generating:
        g.rules = []
        return g

    used_vars, _ = g.used_symbols()
    for var in [v for v in used_vars if v not in generating]:
        g.remove_rules(lambda r, target=var: r.lhs == target or target in r.rhs)

    reachable, _, _, _ = lemma2_reachable(g)
    used_vars, _ = g.used_symbols()
    for var in [v for v in used_vars if v not in reachable]:
        g.remove_rules(lambda r, target=var: r.lhs == target or target in r.rhs)
    return g
