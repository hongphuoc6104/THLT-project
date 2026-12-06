from dataclasses import dataclass, field

EPS = "ε"


@dataclass(frozen=True)
class Rule:
    lhs: str
    rhs: tuple[str, ...] = ()

    def key(self) -> str:
        body = " ".join(self.rhs) if self.rhs else EPS
        return f"{self.lhs} → {body}"

    def to_dict(self) -> dict:
        return {"lhs": self.lhs, "rhs": list(self.rhs)}


@dataclass
class Grammar:
    start: str
    vars: list[str]
    rules: list[Rule]
    helpers: list[str] = field(default_factory=list)

    def clone(self) -> "Grammar":
        return Grammar(
            start=self.start,
            vars=list(self.vars),
            rules=list(self.rules),
            helpers=list(self.helpers),
        )

    def is_var(self, sym: str) -> bool:
        return sym in self.vars

    def has_rule(self, rule: Rule) -> bool:
        target = rule.key()
        return any(r.key() == target for r in self.rules)

    def add_rule(self, rule: Rule) -> bool:
        if self.has_rule(rule):
            return False
        last_idx = -1
        for i, r in enumerate(self.rules):
            if r.lhs == rule.lhs:
                last_idx = i
        if last_idx == -1:
            self.rules.append(rule)
        else:
            self.rules.insert(last_idx + 1, rule)
        return True

    def add_rule_after(self, anchor: Rule, new_rule: Rule) -> bool:
        if self.has_rule(new_rule):
            return False
        anchor_key = anchor.key()
        for i, r in enumerate(self.rules):
            if r.key() == anchor_key:
                self.rules.insert(i + 1, new_rule)
                return True
        return self.add_rule(new_rule)

    def replace_rule(self, old_rule: Rule, new_rule: Rule) -> bool:
        old_key = old_rule.key()
        if old_key == new_rule.key():
            return False
        idx = next((i for i, r in enumerate(self.rules) if r.key() == old_key), -1)
        if idx == -1:
            return self.add_rule(new_rule)
        if self.has_rule(new_rule):
            self.rules.pop(idx)
            return False
        self.rules[idx] = new_rule
        return True

    def remove_rules(self, predicate) -> None:
        self.rules = [r for r in self.rules if not predicate(r)]

    def rules_of(self, lhs: str) -> list[Rule]:
        return [r for r in self.rules if r.lhs == lhs]

    def used_symbols(self) -> tuple[list[str], list[str]]:
        used_vars: list[str] = []
        used_terms: list[str] = []

        def push_var(v: str) -> None:
            if v not in used_vars:
                used_vars.append(v)

        if self.rules:
            push_var(self.start)
        for r in self.rules:
            push_var(r.lhs)
        for r in self.rules:
            for sym in r.rhs:
                if self.is_var(sym):
                    push_var(sym)
                elif sym not in used_terms:
                    used_terms.append(sym)
        return used_vars, used_terms

    def to_dict(self) -> dict:
        return {
            "start": self.start,
            "vars": list(self.vars),
            "helpers": list(self.helpers),
            "rules": [r.to_dict() for r in self.rules],
        }
