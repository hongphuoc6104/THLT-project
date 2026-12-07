from core.grammar import Grammar, Rule
from core.step1_epsilon import eliminate_epsilon
from core.step2_unit import eliminate_unit
from core.step3_useless import eliminate_useless
from core.step4_terminals import isolate_terminals
from core.step5_binarize import binarize_long_rules


def classify_rule(grammar: Grammar, rule: Rule) -> str:
    n = len(rule.rhs)
    if n == 0:
        return "eps"
    if n == 1:
        return "unit" if grammar.is_var(rule.rhs[0]) else "ok"
    has_term = any(not grammar.is_var(sym) for sym in rule.rhs)
    if n == 2 and not has_term:
        return "ok"
    if has_term and n >= 3:
        return "termlong"
    return "term" if has_term else "long"


def is_cnf(grammar: Grammar) -> bool:
    return all(classify_rule(grammar, r) == "ok" for r in grammar.rules)


def convert_to_cnf(grammar: Grammar) -> Grammar:
    used = set(grammar.vars)
    for r in grammar.rules:
        used.update(r.rhs)
    g1 = eliminate_epsilon(grammar)
    g2 = eliminate_unit(g1)
    g3 = eliminate_useless(g2)
    g4 = isolate_terminals(g3, used=used)
    return binarize_long_rules(g4, used=used)
