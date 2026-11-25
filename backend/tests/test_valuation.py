from decimal import Decimal as D

import pytest

from app.engine.valuation import (
    EnteredDeduction,
    PostedCharge,
    ValuationInputs,
    flag_deductions,
    value,
)

T0 = "2026-12-01T10:00:00Z"
T1 = "2026-12-01T10:05:00Z"


def base(**kw) -> ValuationInputs:
    args = dict(
        gross_weight_g=D("10.000"),
        non_gold_weight_g=D("0.000"),
        fineness=D("0.916"),
        reference_rate_per_g_fine=D("7000.00"),
    )
    args.update(kw)
    return ValuationInputs(**args)


def test_basic_value_is_exact_decimal():
    v = value(base())
    assert v.net_weight_g == D("10.000")
    assert v.fine_weight_g == D("9.160")
    assert v.gross_value == D("64120.00")
    assert v.offer == D("64120.00")
    assert v.flags == ()


def test_zero_weight_gives_zero_value():
    v = value(base(gross_weight_g=D("0"), non_gold_weight_g=D("0")))
    assert v.fine_weight_g == D("0.000")
    assert v.gross_value == D("0.00")
    assert v.offer == D("0.00")


def test_zero_weight_with_deduction_is_rejected_when_it_exceeds_value():
    with pytest.raises(ValueError):
        value(base(gross_weight_g=D("0"), deductions=(EnteredDeduction("ASSAY", D("1"), T0),)))


def test_100_percent_fineness_keeps_full_net_weight():
    v = value(base(fineness=D("1"), gross_weight_g=D("5.000")))
    assert v.fine_weight_g == D("5.000")
    assert v.gross_value == D("35000.00")


def test_fineness_above_one_or_zero_is_rejected():
    for bad in (D("0"), D("-0.1"), D("1.0001")):
        with pytest.raises(ValueError):
            value(base(fineness=bad))


def test_non_gold_weight_is_subtracted_and_cannot_exceed_gross():
    v = value(base(gross_weight_g=D("10.000"), non_gold_weight_g=D("2.500"), fineness=D("1")))
    assert v.net_weight_g == D("7.500")
    with pytest.raises(ValueError):
        value(base(gross_weight_g=D("1"), non_gold_weight_g=D("1.5")))


def test_rounding_is_half_even_on_money():
    # 0.001 g * 1 rupee/g fine rate -> 0.001 rupees -> rounds to 0.00 (half-even on exact .005 cases)
    v = value(base(gross_weight_g=D("0.005"), fineness=D("1"), reference_rate_per_g_fine=D("1")))
    assert v.gross_value == D("0.00")  # 0.005 -> 0.00 under half-even
    v2 = value(base(gross_weight_g=D("0.015"), fineness=D("1"), reference_rate_per_g_fine=D("1")))
    assert v2.gross_value == D("0.02")  # 0.015 -> 0.02 (2 is even)


def test_deduction_exactly_at_posted_charge_is_not_flagged():
    charges = (PostedCharge("ASSAY", D("150.00"), T0, "CHG-ASSAY-V1"),)
    v = value(base(posted_charges=charges, deductions=(EnteredDeduction("ASSAY", D("150.00"), T1),)))
    assert v.flags == ()
    assert v.offer == D("64120.00") - D("150.00")


def test_deduction_above_posted_charge_is_flagged_with_evidence():
    charges = (PostedCharge("ASSAY", D("150.00"), T0, "CHG-ASSAY-V1"),)
    v = value(base(posted_charges=charges, deductions=(EnteredDeduction("ASSAY", D("200.00"), T1),)))
    assert len(v.flags) == 1
    f = v.flags[0]
    assert f.entered_amount == D("200.00")
    assert f.posted_amount == D("150.00")
    assert f.excess == D("50.00")
    assert f.posted_at == T0
    assert f.rule == "CHG-ASSAY-V1"
    assert f.reason == "above posted charge"


def test_deduction_without_any_posted_charge_is_flagged():
    flags = flag_deductions((EnteredDeduction("HANDLING", D("10.00"), T1),), ())
    assert len(flags) == 1
    assert flags[0].posted_amount is None
    assert flags[0].reason == "no posted charge"


def test_latest_posting_of_a_charge_wins():
    charges = (
        PostedCharge("ASSAY", D("100.00"), T0, "CHG-ASSAY-V1"),
        PostedCharge("ASSAY", D("120.00"), T1, "CHG-ASSAY-V1"),
    )
    assert flag_deductions((EnteredDeduction("ASSAY", D("120.00"), T1),), charges) == ()


def test_deductions_exceeding_value_are_rejected():
    with pytest.raises(ValueError):
        value(base(gross_weight_g=D("1"), deductions=(EnteredDeduction("X", D("999999"), T0),)))


def test_floats_are_rejected():
    with pytest.raises(TypeError):
        value(base(reference_rate_per_g_fine=7000.0))  # type: ignore[arg-type]


def test_unknown_rules_version_is_rejected():
    with pytest.raises(KeyError):
        value(base(), rules_version="v999")
