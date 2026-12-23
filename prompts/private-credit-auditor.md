# Private credit and BDC audit

[Connect your client](https://beliefstate.ai/connect), replace the bracketed fields, and send this prompt. Use a UTC timestamp for a historical cutoff.

```text
Prepare an investment committee memo on [LENDER OR BORROWER] as of [CUTOFF].

1. Confirm the legal entity and whether the question concerns a borrower, lender or parent manager. Check available BeliefState tools. Explain the cost and ask before each metered call or page. Use only approved calls. Keep the same as_of cutoff on historical reads.
2. Use get_credit_marks with borrower or lender_ticker for a holding history. Check the borrower name and tranche on every match. Show reported amortized cost, fair value, fair value divided by cost, payment-in-kind status, non-accrual status and quarterly changes where available. Distinguish nulls from zeroes. Show the period end, filing date and SEC link.
3. For a cross-lender screen, use get_credit_dispersion. Cite private_issuer_evidence and lender_marks. Require linked SEC evidence of private ownership and same-period USD cost and fair value available by the cutoff. Lenders can hold different loans. Check seniority, maturity and collateral before interpreting a spread. Never use Form N-PORT principal as cost.
4. For a lender comparison, use get_lender_credibility with lender_ticker. Report the shared borrower count, median peer spread in basis points and filing periods. Lenders’ latest eligible filings can cover different periods. Do not infer intent or mispricing. For ranked holdings use get_credit_markdowns with the requested sort_by.
5. If relevant and authorized, use get_brief for the listed BDC or its verified manager. Attribute each investor view to its author, date and source. Separate published views from lender estimates and realized outcomes.

Lead with the material finding and include what could overturn it. Keep missing coverage, partial histories and unresolved identities explicit. Stop when the approved budget is exhausted.
```
