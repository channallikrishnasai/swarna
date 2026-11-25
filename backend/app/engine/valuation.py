"""Deterministic valuation engine.

Decimal only: no floats touch money or weight. No AI model may influence any
figure produced here. Pure functions: same inputs and rules version always give
the same output.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_EVEN, Decimal

WEIGHT_Q = Decimal("0.001")  # grams, 3 dp
MONEY_Q = Decimal("0.01")  # rupees, 2 dp


@dataclass(frozen=True)
class RuleSet:
    version: str
    weight_quantum: Decimal
    money_quantum: Decimal
    rounding: str


RULE_SETS: dict[str, RuleSet] = {
    "v1": RuleSet(version="v1", weight_quantum=WEIGHT_Q, money_quantum=MONEY_Q, rounding=ROUND_HALF_EVEN),
}
DEFAULT_RULES = "v1"


@dataclass(frozen=True)
class PostedCharge:
    code: str
    amount: Decimal
    posted_at: str  # ISO-8601 UTC, from the event log
    rule: str  # rule reference that justifies the charge


@dataclass(frozen=True)
class EnteredDeduction:
    code: str
    amount: Decimal
    entered_at: str


@dataclass(frozen=True)
class ValuationInputs:
    gross_weight_g: Decimal  # scale reading
    non_gold_weight_g: Decimal  # entered by hand
    fineness: Decimal  # hallmark information, 0 < fineness <= 1
    reference_rate_per_g_fine: Decimal  # illustrative rate, rupees per gram of fine gold
    posted_charges: tuple[PostedCharge, ...] = ()
    deductions: tuple[EnteredDeduction, ...] = ()


@dataclass(frozen=True)
class DeductionFlag:
    code: str
    entered_amount: Decimal
    posted_amount: Decimal | None
    excess: Decimal
    posted_at: str | None
    rule: str | None
    reason: str


@dataclass(frozen=True)
class Valuation:
    rules_version: str
    net_weight_g: Decimal
    fine_weight_g: Decimal
    gross_value: Decimal
    total_deductions: Decimal
    offer: Decimal
    flags: tuple[DeductionFlag, ...]


def _require_decimal(name: str, value: object) -> Decimal:
    if not isinstance(value, Decimal):
        raise TypeError(f"{name} must be Decimal, got {type(value).__name__}")
    if not value.is_finite():
        raise ValueError(f"{name} must be finite")
    return value


def flag_deductions(
    deductions: tuple[EnteredDeduction, ...], charges: tuple[PostedCharge, ...]
) -> tuple[DeductionFlag, ...]:
    """Flag every deduction that exceeds the posted charge with the same code.

    An entered amount exactly equal to the posted charge is not flagged.
    A deduction with no posted charge is flagged (posted amount is treated as zero).
    """
    flags: list[DeductionFlag] = []
    for ded in deductions:
        matches = [c for c in charges if c.code == ded.code]
        if not matches:
            flags.append(
                DeductionFlag(ded.code, ded.amount, None, ded.amount, None, None, "no posted charge")
            )
            continue
        posted = max(matches, key=lambda c: c.posted_at)  # latest posting wins
        if ded.amount > posted.amount:
            flags.append(
                DeductionFlag(
                    ded.code,
                    ded.amount,
                    posted.amount,
                    ded.amount - posted.amount,
                    posted.posted_at,
                    posted.rule,
                    "above posted charge",
                )
            )
    return tuple(flags)


def value(inputs: ValuationInputs, rules_version: str = DEFAULT_RULES) -> Valuation:
    """Compute the offer for one transaction. Raises ValueError on impossible inputs."""
    rules = RULE_SETS[rules_version]
    gross = _require_decimal("gross_weight_g", inputs.gross_weight_g)
    non_gold = _require_decimal("non_gold_weight_g", inputs.non_gold_weight_g)
    fineness = _require_decimal("fineness", inputs.fineness)
    rate = _require_decimal("reference_rate_per_g_fine", inputs.reference_rate_per_g_fine)

    if gross < 0:
        raise ValueError("gross weight cannot be negative")
    if non_gold < 0 or non_gold > gross:
        raise ValueError("non-gold weight must be between 0 and gross weight")
    if not (Decimal("0") < fineness <= Decimal("1")):
        raise ValueError("fineness must be greater than 0 and at most 1")
    if rate < 0:
        raise ValueError("reference rate cannot be negative")
    for ded in inputs.deductions:
        _require_decimal("deduction amount", ded.amount)
        if ded.amount < 0:
            raise ValueError("deduction cannot be negative")
    for chg in inputs.posted_charges:
        _require_decimal("posted charge amount", chg.amount)
        if chg.amount < 0:
            raise ValueError("posted charge cannot be negative")

    net = (gross - non_gold).quantize(rules.weight_quantum, rounding=rules.rounding)
    fine = (net * fineness).quantize(rules.weight_quantum, rounding=rules.rounding)
    gross_value = (fine * rate).quantize(rules.money_quantum, rounding=rules.rounding)

    total_deductions = sum((d.amount for d in inputs.deductions), Decimal("0")).quantize(
        rules.money_quantum, rounding=rules.rounding
    )
    if total_deductions > gross_value:
        raise ValueError("deductions exceed the gross value of the gold")
    offer = gross_value - total_deductions

    return Valuation(
        rules_version=rules.version,
        net_weight_g=net,
        fine_weight_g=fine,
        gross_value=gross_value,
        total_deductions=total_deductions,
        offer=offer,
        flags=flag_deductions(inputs.deductions, inputs.posted_charges),
    )
