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
        seen = [start_var]
        parent: dict[str, str] = {}
        queue = [start_var]
        while queue:
            cur = queue.pop(0)
            for u in units:
                if u.lhs == cur:
                    nxt = u.rhs[0]
                    if nxt not in seen:
                        seen.append(nxt)
                        parent[nxt] = cur
                        queue.append(nxt)
        delta[start_var] = seen
        paths[start_var] = {}
        for target in seen:
            path = [target]
            node = target
            while node != start_var:
                node = parent[node]
                path.insert(0, node)
            paths[start_var][target] = path
    return lhs_vars, delta, paths


def eliminate_unit(grammar: Grammar) -> Grammar:
    g = grammar.clone()
    lhs_vars, delta, _ = compute_unit_closure(grammar)
    for var in lhs_vars:
        for target in delta[var][1:]:
            for rule in grammar.rules_of(target):
                if not is_unit_rule(grammar, rule):
                    g.add_rule(Rule(var, rule.rhs))
    g.remove_rules(lambda r: is_unit_rule(g, r))
    return g
