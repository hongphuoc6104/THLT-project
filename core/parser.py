import re

from core.grammar import Grammar, Rule

ARROW_RE = re.compile(r"->|→|::=|=>")
LHS_VAR_RE = re.compile(r"^([A-Z][0-9']*(?:_[A-Za-z0-9])?)\s*(?:->|→|::=|=>)")
START_RE = re.compile(r"^start\s*[:=]\s*(\S+)\s*$", re.IGNORECASE)


def tokenize_rhs(text: str, known_vars: set[str] | None = None) -> list[tuple[str, str]]:
    tokens: list[tuple[str, str]] = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch.isspace():
            i += 1
            continue
        if ch in ("ε", "λ"):
            tokens.append(("e", ch))
            i += 1
            continue
        if ch in ('"', "'"):
            j = text.find(ch, i + 1)
            if j > i + 1:
                tokens.append(("t", text[i + 1 : j]))
                i = j + 1
                continue
        if "A" <= ch <= "Z":
            j = i + 1
            while j < n and (text[j].isdigit() or text[j] == "'"):
                j += 1
            if j + 1 < n and text[j] == "_" and text[j + 1].isalnum():
                j += 2
            name = text[i:j]
            if known_vars is not None and name not in known_vars:
                k = len(name) - 1
                while k > 1 and name[:k] not in known_vars:
                    k -= 1
                if k > 1:
                    name = name[:k]
                else:
                    primes = re.match(r"'*", text[i + 1 :]).group(0)
                    name = ch + primes
            tokens.append(("v", name))
            i += len(name)
            continue
        tokens.append(("t", ch))
        i += 1
    return tokens


def parse_grammar(text: str) -> tuple[Grammar | None, list[str]]:
    errors: list[str] = []
    parsed_rules: list[Rule] = []
    lhs_order: list[str] = []
    rhs_vars: list[str] = []
    start: str | None = None

    lines = str(text or "").splitlines()
    known_vars: set[str] = set()
    for raw in lines:
        clean = re.sub(r"//.*$", "", raw).strip()
        m = LHS_VAR_RE.match(clean)
        if m:
            known_vars.add(m.group(1))

    for idx, raw in enumerate(lines, start=1):
        line = re.sub(r"//.*$", "", raw).strip()
        if not line or line.startswith("#"):
            continue
        sm = START_RE.match(line)
        if sm:
            start = sm.group(1)
            continue

        am = ARROW_RE.search(line)
        if not am:
            errors.append(f'Dòng {idx}: thiếu mũi tên "->" (ví dụ: S -> aSb | ε).')
            continue

        lhs_str = line[: am.start()].strip()
        lhs_tokens = tokenize_rhs(lhs_str)
        if len(lhs_tokens) != 1 or lhs_tokens[0][0] != "v":
            if len(lhs_tokens) > 1:
                errors.append(f'Dòng {idx}: vế trái "{lhs_str}" có {len(lhs_tokens)} ký hiệu — CFG chỉ cho phép đúng 1 biến.')
            else:
                errors.append(f'Dòng {idx}: vế trái "{lhs_str}" phải là một biến (chữ HOA).')
            continue

        lhs = lhs_tokens[0][1]
        if lhs not in lhs_order:
            lhs_order.append(lhs)

        for alt in line[am.end() :].split("|"):
            alt_str = alt.strip()
            if alt_str in ("eps", "epsilon"):
                parsed_rules.append(Rule(lhs, ()))
                continue
            rhs: list[str] = []
            for kind, sym in tokenize_rhs(alt_str, known_vars):
                if kind == "e":
                    continue
                rhs.append(sym)
                if kind == "v" and sym not in rhs_vars:
                    rhs_vars.append(sym)
            parsed_rules.append(Rule(lhs, tuple(rhs)))

    if not errors and not parsed_rules:
        errors.append("Chưa có luật sinh nào. Ví dụ: S -> aSb | ε")
    if start is None and lhs_order:
        start = lhs_order[0]
    if not errors and start not in lhs_order:
        errors.append(f'Ký hiệu bắt đầu "{start}" không có luật sinh nào.')
    if errors:
        return None, errors

    variables = list(lhs_order)
    for v in rhs_vars:
        if v not in variables:
            variables.append(v)
    variables.remove(start)
    variables.insert(0, start)

    grammar = Grammar(start=start, vars=variables, rules=[])
    for rule in parsed_rules:
        grammar.add_rule(rule)
    return grammar, []
