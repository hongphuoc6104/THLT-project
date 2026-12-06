from core.grammar import Grammar, Rule


def find_nullable(grammar: Grammar) -> tuple[list[str], list[list[tuple[str, Rule]]]]:
    nullable: list[str] = []
    rounds: list[list[tuple[str, Rule]]] = []
    while True:
        found: list[tuple[str, Rule]] = []
        for rule in grammar.rules:
            if rule.lhs in nullable or any(v == rule.lhs for v, _ in found):
                continue
            if all(sym in nullable for sym in rule.rhs):
                found.append((rule.lhs, rule))
        if not found:
            break
        for var, _ in found:
            nullable.append(var)
        rounds.append(found)
    return nullable, rounds


def nullable_positions(rule: Rule, nullable: list[str]) -> list[int]:
    return [i for i, sym in enumerate(rule.rhs) if sym in nullable]


def eliminate_epsilon(grammar: Grammar) -> Grammar:
    g = grammar.clone()
    nullable, _ = find_nullable(g)
    if nullable:
        for rule in list(g.rules):
            pos = nullable_positions(rule, nullable)
            if not pos:
                continue
            anchor = rule
            for mask in range(1, 1 << len(pos)):
                drop = {pos[j] for j in range(len(pos)) if mask & (1 << j)}
                new_rhs = tuple(sym for i, sym in enumerate(rule.rhs) if i not in drop)
                if not new_rhs:
                    continue
                new_rule = Rule(rule.lhs, new_rhs)
                if g.add_rule_after(anchor, new_rule):
                    anchor = new_rule
    g.remove_rules(lambda r: len(r.rhs) == 0)
    return g
