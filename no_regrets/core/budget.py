"""
budget.py — [IMPLEMENTAT] Modelul de buget lunar pe categorii.

Bugetul discreționar lunar se împarte pe categorii. O achiziție se evaluează
în raport cu alocarea categoriei ei, cu venitul lunar și cu economiile/obiectivele.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class BudgetResult:
    budget_pressure: float    # P / buget_categorie (>1 ⇒ depășește alocarea lunară)
    price_to_income: float    # P / venit_lunar
    savings_hit: float        # cât din preț lovește economiile (peste cash disponibil)
    savings_hit_ratio: float  # savings_hit / P  ∈ [0,1]
    over_category_budget: bool


def evaluate(
    price: float,
    category_budget: float,
    monthly_income: float,
    fixed_expenses: float = 0.0,
) -> BudgetResult:
    """
    Args:
        price:           prețul obiectului.
        category_budget: bugetul lunar alocat categoriei respective.
        monthly_income:  venitul lunar net.
        fixed_expenses:  cheltuieli fixe lunare (chirie, rate, utilități...).

    Returns:
        BudgetResult cu indicatorii de presiune financiară.
    """
    price = max(float(price), 0.0)
    cat_budget = max(float(category_budget), 1e-9)
    income = max(float(monthly_income), 1e-9)

    disposable_cash = max(income - max(fixed_expenses, 0.0), 0.0)
    savings_hit = max(price - disposable_cash, 0.0)

    return BudgetResult(
        budget_pressure=round(price / cat_budget, 4),
        price_to_income=round(price / income, 4),
        savings_hit=round(savings_hit, 2),
        savings_hit_ratio=round(savings_hit / price, 4) if price > 0 else 0.0,
        over_category_budget=price > cat_budget,
    )


if __name__ == "__main__":
    # Telefon de 4000 lei, buget electronice 1500/lună, venit 6000, cheltuieli fixe 4500.
    print(evaluate(price=4000, category_budget=1500, monthly_income=6000, fixed_expenses=4500))
