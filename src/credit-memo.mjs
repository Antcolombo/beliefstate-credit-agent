#!/usr/bin/env node
/**
 * beliefstate-credit-agent
 *
 * Zero-dependency CLI starter that queries live BeliefState SEC private-credit
 * and equity thesis endpoints to generate a cited Markdown IC Memo.
 *
 * Authentication modes:
 *   1. API key (account / prepaid credits):
 *        export BELIEFSTATE_API_KEY="bsk_..."
 *   2. Accountless x402 ($0.02 USDC on Base per standard call):
 *        Pass a signed PAYMENT-SIGNATURE header via BELIEFSTATE_X402_SIGNATURE,
 *        or run without a key to inspect the live x402 challenge / MCP endpoint.
 *
 * Usage:
 *   node src/credit-memo.mjs --borrower "Pluralsight"
 *   node src/credit-memo.mjs --ticker ARCC
 *   node src/credit-memo.mjs --mode credibility
 *   node src/credit-memo.mjs --mode dispersion --limit 15
 */

const BASE_URL = (
  process.env.BELIEFSTATE_BASE_URL || "https://beliefstate.ai"
).replace(/\/$/, "");
const API_KEY = process.env.BELIEFSTATE_API_KEY?.trim() || "";
const X402_SIG = process.env.BELIEFSTATE_X402_SIGNATURE?.trim() || "";

function parseArgs(argv) {
  const args = {
    mode: "memo",
    ticker: "",
    borrower: "",
    limit: 15,
    asOf: "",
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--mode" && next) {
      args.mode = next;
      i++;
    } else if (flag === "--ticker" && next) {
      args.ticker = next.toUpperCase();
      i++;
    } else if (flag === "--borrower" && next) {
      args.borrower = next;
      i++;
    } else if (flag === "--limit" && next) {
      args.limit = Math.max(1, Math.min(50, Number(next) || 15));
      i++;
    } else if (flag === "--as-of" && next) {
      args.asOf = next;
      i++;
    } else if (flag === "--help" || flag === "-h") {
      printUsage();
      process.exit(0);
    }
  }
  return args;
}

function printUsage() {
  console.log(`BeliefState Private-Credit & Equity IC Memo Starter

Usage:
  node src/credit-memo.mjs --borrower "Pluralsight"
  node src/credit-memo.mjs --ticker ARCC
  node src/credit-memo.mjs --mode credibility [--limit 20]
  node src/credit-memo.mjs --mode dispersion [--limit 15]
  node src/credit-memo.mjs --mode markdowns [--limit 15]

Environment:
  BELIEFSTATE_API_KEY          Bearer token from https://beliefstate.ai/connect
  BELIEFSTATE_X402_SIGNATURE   Optional x402 PAYMENT-SIGNATURE header ($0.02 USDC on Base)
  BELIEFSTATE_BASE_URL         Defaults to https://beliefstate.ai
`);
}

function fmtUsd(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "—";
  }
  const n = Number(value);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function fmtPct(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(Number(ratio))) {
    return "—";
  }
  return `${(Number(ratio) * 100).toFixed(1)}%`;
}

async function callBeliefState(path, params = {}) {
  const url = new URL(path, BASE_URL);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).length > 0) {
      url.searchParams.set(k, String(v));
    }
  }

  const headers = {
    Accept: "application/json",
    "User-Agent": "beliefstate-credit-agent/1.0.0",
  };
  if (API_KEY) {
    headers.Authorization = `Bearer ${API_KEY}`;
  }
  if (X402_SIG) {
    headers["PAYMENT-SIGNATURE"] = X402_SIG;
  }

  const response = await fetch(url, { headers });
  const costCents = response.headers.get("x-beliefstate-request-cost-cents");
  const failureChargeable = response.headers.get(
    "x-beliefstate-failure-chargeable",
  );

  if (response.status === 401 || response.status === 402) {
    const body = await response.text();
    const paymentRequired = response.headers.get("payment-required");
    console.error(`\nEndpoint: ${url.toString()}`);
    console.error(
      `HTTP ${response.status} — Authentication or x402 payment required.`,
    );
    if (costCents) {
      console.error(
        `Transparent price: $${(Number(costCents) / 100).toFixed(2)} / call (failure chargeable: ${failureChargeable ?? "false"})`,
      );
    }
    if (paymentRequired) {
      console.error(`x402 PAYMENT-REQUIRED header detected (Base USDC).`);
    }
    console.error(`\nHow to authenticate in 30 seconds:`);
    console.error(
      `  1. Account / API Key: https://beliefstate.ai/connect -> export BELIEFSTATE_API_KEY="bsk_..."`,
    );
    console.error(
      `  2. Accountless x402:  https://beliefstate.ai/agent-kits (Base USDC, $0.02/call)`,
    );
    console.error(
      `  3. One-click MCP:     https://beliefstate.ai/mcp (ChatGPT, Claude, Cursor, Codex, Gemini)`,
    );
    if (body) {
      console.error(`\nServer response:\n${body.slice(0, 600)}`);
    }
    process.exit(1);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `HTTP ${response.status} from ${url.toString()}: ${text.slice(0, 400)}`,
    );
  }

  return response.json();
}

function renderCredibility(data) {
  const lines = [
    `# BeliefState Lender Credibility Scorecard`,
    ``,
    `> Source: SEC Form 10-Q/10-K Schedules of Investments & Form N-PORT filings via BeliefState (\`/v1/credit/credibility\`)`,
    ``,
    `| Lender | Vehicle Type | Shared Borrowers | Avg Spread vs. Peer Median | Conservative / Aggressive |`,
    `| --- | --- | ---: | ---: | --- |`,
  ];
  for (const row of data.lenders ?? data.items ?? []) {
    const spread =
      row.avg_spread_vs_peer_median_bps ?? row.mean_spread_bps ?? null;
    const spreadStr =
      spread !== null
        ? `${Number(spread) >= 0 ? "+" : ""}${Math.round(Number(spread))} bps`
        : "—";
    lines.push(
      `| **${row.lender_ticker ?? row.ticker ?? "—"}** (${row.lender_name ?? row.legal_name ?? ""}) | ${row.vehicle_type ?? row.exchange ?? "—"} | ${row.shared_borrower_count ?? row.shared_borrowers ?? "—"} | ${spreadStr} | ${row.credibility_stance ?? row.bias_label ?? "—"} |`,
    );
  }
  return lines.join("\n");
}

function renderDispersion(data) {
  const lines = [
    `# Cross-Lender Private-Credit Mark Dispersion`,
    ``,
    `> Borrowers held simultaneously by >= 2 covered SEC-reporting lenders (\`/v1/credit/dispersion\`)`,
    ``,
    `| Borrower | Lenders | Min FV/Cost | Max FV/Cost | Spread (bps) | Total Cost |`,
    `| --- | ---: | ---: | ---: | ---: | ---: |`,
  ];
  for (const row of data.items ?? data.borrowers ?? []) {
    lines.push(
      `| **${row.borrower_name}** | ${row.lender_count} | ${fmtPct(row.min_fv_to_cost)} | ${fmtPct(row.max_fv_to_cost)} | ${row.dispersion_bps ?? "—"} bps | ${fmtUsd(row.total_amortized_cost_usd)} |`,
    );
  }
  return lines.join("\n");
}

function renderMarkdowns(data) {
  const lines = [
    `# Largest Private-Credit & BDC Loan Markdowns`,
    ``,
    `> Ranked deterministically from latest admitted SEC filings (\`/v1/credit/markdowns\`)`,
    ``,
    `| Borrower | Lender | Period | Cost / Par | Fair Value | FV / Cost | Dollar Markdown |`,
    `| --- | --- | --- | ---: | ---: | ---: | ---: |`,
  ];
  for (const row of data.items ?? data.markdowns ?? []) {
    lines.push(
      `| **${row.borrower_name}** | ${row.lender_ticker ?? row.lender_name} | ${row.period_end_date ?? "—"} | ${fmtUsd(row.amortized_cost_usd)} | ${fmtUsd(row.fair_value_usd)} | ${fmtPct(row.fv_to_cost_ratio)} | ${fmtUsd(row.unrealized_gain_loss_usd)} |`,
    );
  }
  return lines.join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.mode === "credibility") {
    const data = await callBeliefState("/v1/credit/credibility", {
      limit: args.limit,
      as_of: args.asOf,
    });
    console.log(renderCredibility(data));
    return;
  }

  if (args.mode === "dispersion") {
    const data = await callBeliefState("/v1/credit/dispersion", {
      min_lenders: 2,
      limit: args.limit,
      as_of: args.asOf,
    });
    console.log(renderDispersion(data));
    return;
  }

  if (args.mode === "markdowns") {
    const data = await callBeliefState("/v1/credit/markdowns", {
      sort_by: "largest_dollar_markdown",
      limit: args.limit,
      as_of: args.asOf,
    });
    console.log(renderMarkdowns(data));
    return;
  }

  if (!args.borrower && !args.ticker) {
    printUsage();
    console.error(
      "Tip: Pass --borrower <name>, --ticker <symbol>, or --mode credibility|dispersion|markdowns.",
    );
    process.exit(1);
  }

  const sections = [
    `# Investment Committee Memo: ${args.borrower || args.ticker}`,
    ``,
    `Generated via [BeliefState](https://beliefstate.ai/credit) deterministic SEC & structured thesis API.`,
    ``,
  ];

  if (args.borrower) {
    const marks = await callBeliefState("/v1/credit/marks", {
      borrower: args.borrower,
      limit: args.limit,
      as_of: args.asOf,
    });
    sections.push(`## SEC Cross-Lender Private-Credit Marks`, ``);
    sections.push(
      `| Lender | Tranche | Period | Cost / Par | Fair Value | FV / Cost | PIK | SEC Filing |`,
    );
    sections.push(`| --- | --- | --- | ---: | ---: | ---: | --- | --- |`);
    for (const m of marks.marks ?? marks.items ?? []) {
      sections.push(
        `| **${m.lender_ticker ?? m.lender_name}** | ${m.tranche_label ?? "—"} | ${m.period_end_date ?? "—"} | ${fmtUsd(m.amortized_cost_usd)} | ${fmtUsd(m.fair_value_usd)} | ${fmtPct(m.fv_to_cost_ratio)} | ${m.is_pik ? "Yes" : "No"} | ${m.source_url ? `[EDGAR](${m.source_url})` : "—"} |`,
      );
    }
    sections.push(``);
  }

  if (args.ticker) {
    const brief = await callBeliefState(
      `/v1/research/brief/${encodeURIComponent(args.ticker)}`,
      { as_of: args.asOf },
    );
    sections.push(`## Structured Analyst Debate & Risks (${args.ticker})`, ``);
    sections.push("```json");
    sections.push(JSON.stringify(brief, null, 2).slice(0, 6000));
    sections.push("```");
    sections.push(``);
  }

  console.log(sections.join("\n"));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
