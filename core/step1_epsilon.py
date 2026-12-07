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


def eliminate_epsilon(grammar: Grammar, on_event=None) -> Grammar:
    """Loại bỏ luật sinh ε (Định lý 5.3), tùy chọn phát sự kiện từng bước qua on_event."""
    g = grammar.clone()
    eps_rules = [r for r in g.rules if len(r.rhs) == 0]
    if not eps_rules:
        if on_event is not None:
            on_event("eps_skip", {"grammar": g})
        return g

    nullable, rounds = find_nullable(g)
    if on_event is not None:
        on_event("eps_nullable", {"grammar": g, "nullable": nullable, "rounds": rounds})

    for rule in list(g.rules):
        pos = nullable_positions(rule, nullable)
        if not pos:
            continue
        anchor = rule
        total = 1 << len(pos)
        if on_event is not None:
            on_event("eps_combo_start", {
                "grammar": g.clone(),
                "rule": rule,
                "positions": pos,
                "total": total,
            })
        for mask in range(1, total):
            prev_g = g.clone() if on_event is not None else None
            drop = {pos[j] for j in range(len(pos)) if mask & (1 << j)}
            new_rhs = tuple(sym for i, sym in enumerate(rule.rhs) if i not in drop)
            new_rule = Rule(rule.lhs, new_rhs)
            if not new_rhs:
                status = "empty"
            elif g.has_rule(new_rule):
                status = "exists"
            else:
                status = "new"
                if g.add_rule_after(anchor, new_rule):
                    anchor = new_rule
            if on_event is not None:
                on_event("eps_combo_case", {
                    "prev": prev_g,
                    "next": g.clone(),
                    "rule": rule,
                    "positions": pos,
                    "mask": mask,
                    "total": total,
                    "drop": drop,
                    "new_rhs": new_rhs,
                    "status": status,
                })
        if on_event is not None:
            on_event("eps_combo_end", {
                "grammar": g.clone(),
                "rule": rule,
                "positions": pos,
                "total": total,
            })

    if on_event is not None:
        to_remove = [r for r in g.rules if len(r.rhs) == 0]
        for idx, eps_rule in enumerate(to_remove, start=1):
            prev_g = g.clone()
            g.remove_rules(lambda r, target=eps_rule: r == target)
            on_event("eps_remove", {
                "prev": prev_g,
                "next": g.clone(),
                "rule": eps_rule,
                "index": idx,
                "total": len(to_remove),
            })
    else:
        g.remove_rules(lambda r: len(r.rhs) == 0)
    return g
