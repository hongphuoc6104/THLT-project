from core.grammar import EPS, Rule, Grammar
from core.parser import tokenize_rhs, parse_grammar
from core.step1_epsilon import find_nullable, nullable_positions, eliminate_epsilon
from core.step2_unit import is_unit_rule, compute_unit_closure, eliminate_unit
from core.step3_useless import lemma1_generating, lemma2_reachable, eliminate_useless
from core.step4_terminals import unique_var_name, isolate_terminals
from core.step5_binarize import binarize_long_rules
from core.cnf import classify_rule, is_cnf, convert_to_cnf
