# Equity investment committee memo

[Connect your client](https://beliefstate.ai/connect), replace the bracketed fields, and send this prompt.

```text
Prepare a cited investment committee memo on [TICKER] as of [CUTOFF].

1. Check available tools. Use free get_companies to resolve an ambiguous listing. For a current assessment, start with the free account get_company_snapshot and set check_counterevidence=true when supported. Verify leads against original sources. For historical research, preserve the UTC as_of cutoff and exclude evidence first observed later.
2. Ask before each metered call or page and state its cost. Choose get_brief for the main investor views or get_cases for a dated list. Use get_case with a returned belief_id for deeper evidence. Keep opposing views separate. Cite each author, publication date, observation date and source. Report risks, catalysts, stated targets and invalidation conditions only where supported.
3. For authored revisions, use get_changes with ticker, domain="author_view" and revision_only=true. Distinguish an earlier publication added to the library from a change by the author. For measured history, use get_investor_outcomes with a returned person_id and the ticker. Preserve losses, pending cases, sample size, benchmarks and methodology. Published outcomes cannot verify trades or account returns.
4. For a BDC, inspect credit_marks_summary if returned. Use get_credit_marks with a verified lender_ticker or borrower only if the question requires it. Cite SEC filings and distinguish lender estimates from investor views. Never infer exposure from a name match alone.

Lead with the strongest supported case and counterargument. State any evidence gaps and stop when the approved budget is exhausted.
```
