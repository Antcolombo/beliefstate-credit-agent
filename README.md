# BeliefState private credit and equity research agent

Use the [MCP prompts](./prompts) in a connected AI client or the Node.js CLI to compare how business development companies (BDCs) value a borrower’s debt. Trace each mark to an SEC filing and compare it with dated investor research on a listed company.

[Credit explorer](https://beliefstate.ai/credit) · [Agent kits](https://beliefstate.ai/agent-kits) · [Tool catalog](https://docs.beliefstate.ai/tools) · [Pricing](https://beliefstate.ai/pricing)

## Read the evidence

- Public and non-traded BDCs report estimates of fair value in Form 10-Q and 10-K Schedules of Investments. Keep the reporting period, filing date and analysis cutoff (`as_of`) separate.
- Cross-lender borrower spreads require SEC evidence of private ownership and same-period USD cost and fair value for eligible debt holdings. The evidence must have been available by the cutoff. Different lenders can hold different loans to the same borrower. Compare tranche, seniority and maturity before interpreting a gap.
- Form N-PORT principal does not establish amortized cost. These funds have no comparable cost-based scores. A missing comparison does not prove that a lender had no exposure.
- Lender credibility uses each lender’s latest eligible filing. Check the periods and shared borrower count before comparing scores. Peer spreads alone cannot establish mispricing or lender intent.

## Connect an AI client

Follow [Connect](https://beliefstate.ai/connect) for your client. Cursor users can use the included [MCP configuration](./.cursor/mcp.json) for `https://beliefstate.ai/mcp` and sign in through the browser. Check the tools the client actually exposes. Use `get_account_status` to check available requests without spending a credit.

- [Private credit audit](./prompts/private-credit-auditor.md) covers marks, markdowns, spread comparisons and filing evidence.
- [Equity memo](./prompts/equity-ic-memo.md) covers published views, revisions, risks, catalysts and outcomes.

Ask before spending an allowance or credit. Each successful billable account read below uses one included request or $0.02 of enabled prepaid credit. Further calls and pages count separately.

| MCP tool                                                                           | Account HTTP GET         | Use                                                                                                          |
| ---------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| [get_credit_marks](https://docs.beliefstate.ai/tools/get-credit-marks)             | `/v1/credit/marks`       | Look up a borrower or lender. Defaults to eight quarters and supports up to 16.                              |
| [get_credit_dispersion](https://docs.beliefstate.ai/tools/get-credit-dispersion)   | `/v1/credit/dispersion`  | Rank verified private borrowers by the range of lenders’ fair-value-to-cost ratios.                          |
| [get_credit_markdowns](https://docs.beliefstate.ai/tools/get-credit-markdowns)     | `/v1/credit/markdowns`   | Rank holdings by dollar markdown, fair value relative to cost, quarterly change or payment-in-kind exposure. |
| [get_lender_credibility](https://docs.beliefstate.ai/tools/get-lender-credibility) | `/v1/credit/credibility` | Compare BDC marks with peer medians for shared borrowers.                                                    |
| [get_brief](https://docs.beliefstate.ai/tools/get-brief)                           | `/v1/brief`              | Inspect attributed theses, risks and catalysts for a ticker.                                                 |

## Run the CLI

Use Node.js 20+ or Bun. No dependency installation is required.

```bash
git clone https://github.com/Antcolombo/beliefstate-credit-agent.git
cd beliefstate-credit-agent
node src/credit-memo.mjs --help
```

For account access, load [an API key](https://beliefstate.ai/account?view=overview#api-keys) into `BELIEFSTATE_API_KEY` through your shell or secret manager. Keep credentials out of prompts, command history and source control. Check access with [GET /v1/status](https://docs.beliefstate.ai/api-reference/access/check-api-access-credit-balance-and-usage-metering).

Choose one command. Each example requests one report. Combining `--borrower` and `--ticker` with an API key requests **two** reports. If one succeeds or times out, check account usage before retrying. Rerunning a command creates a new request and can use another credit.

Keep `BELIEFSTATE_BASE_URL` unset for production. An override sends the key or payment signature to that host. Use only a trusted server and test credentials for local development.

```bash
node src/credit-memo.mjs --borrower "Pluralsight" --as-of 2026-11-01T00:00:00Z
node src/credit-memo.mjs --mode dispersion --limit 20
node src/credit-memo.mjs --mode markdowns --limit 20
node src/credit-memo.mjs --mode credibility --limit 25
node src/credit-memo.mjs --ticker ARCC
```

`--limit` caps the number of credit rows. For a historical read, set `--as-of` to a UTC timestamp. A historical filing can be unavailable if BeliefState first observed it later.

## Pay with x402

With no API key or signature, the CLI sends an unsigned JSON POST to `/v1/research/<tool_name>` for a quote. For example, `--mode dispersion` uses `POST /v1/research/get_credit_dispersion`. A 402 quote does not buy research. Wallet MCP clients can instead use `https://beliefstate.ai/v1/research/mcp`.

The [wallet catalog](https://beliefstate.ai/v1/research) lists the five tools above at 0.02 USDC per call on Base. Verify the live quote, including recipient, network, asset and amount, before authorizing a purchase. Use an x402 client to sign and save the exact request with its authorization. The CLI accepts one signed `PAYMENT-SIGNATURE` header through `BELIEFSTATE_X402_SIGNATURE`. Leave the API key unset and run the same command with identical arguments. Never send a signature to a different operation.

The CLI does not sign, verify settlement or automate recovery. Use the [x402 guide](https://docs.beliefstate.ai/guides/x402) and a compatible wallet client to verify receipts or recover a pending payment. Keep the original request and authorization for retries. Do not sign again while a payment is unresolved.

## License

[MIT](./LICENSE). BeliefState LLC’s [terms](https://beliefstate.ai/terms) apply to API data.
