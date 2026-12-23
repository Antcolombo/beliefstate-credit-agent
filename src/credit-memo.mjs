#!/usr/bin/env node

const BASE_URL = process.env.BELIEFSTATE_BASE_URL || "https://beliefstate.ai";
const API_KEY = process.env.BELIEFSTATE_API_KEY?.trim();
const X402_SIG = process.env.BELIEFSTATE_X402_SIGNATURE?.trim();

function parseArgs(argv) {
  const args = { mode: "memo", limit: 15 };
  const seen = new Set();
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1]?.trim();
    if (
      !["--mode", "--ticker", "--borrower", "--limit", "--as-of"].includes(
        flag,
      ) ||
      !value ||
      value.startsWith("--")
    ) {
      throw new Error(`Invalid argument ${flag}. See --help.`);
    }
    if (seen.has(flag)) throw new Error(`Duplicate argument ${flag}.`);
    seen.add(flag);
    args[flag.slice(2)] = value;
  }
  args.limit = Number(args.limit);
  if (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 100) {
    throw new Error("--limit must be an integer from 1 to 100.");
  }
  if (args.ticker) {
    args.ticker = args.ticker.toUpperCase();
    if (args.ticker.length > 32)
      throw new Error("--ticker allows up to 32 characters.");
    if (args.ticker.includes(":"))
      throw new Error(
        "Venue-qualified tickers require a free company snapshot. This command requests a research brief.",
      );
  }
  if (
    args.borrower &&
    (args.borrower.length < 2 || args.borrower.length > 160)
  ) {
    throw new Error("--borrower must have 2–160 characters.");
  }
  const cutoff = args["as-of"];
  if (cutoff) {
    const timestamp = Date.parse(cutoff);
    // Date.parse can roll an impossible day into the next month.
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(cutoff) ||
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 19) !== cutoff.slice(0, 19)
    ) {
      throw new Error(
        "--as-of requires a UTC timestamp such as 2026-11-01T00:00:00Z.",
      );
    }
    if (!API_KEY && timestamp > Date.now()) {
      throw new Error("Wallet requests cannot use a future --as-of.");
    }
  }
  if (!["memo", "credibility", "dispersion", "markdowns"].includes(args.mode)) {
    throw new Error("Unknown mode. See --help.");
  }
  if (args.mode !== "memo" && (args.borrower || args.ticker)) {
    throw new Error("Use --borrower and --ticker only in memo mode.");
  }
  if (API_KEY && X402_SIG) {
    throw new Error("Use an API key or an x402 signature, never both.");
  }
  if (!API_KEY && args.borrower && args.ticker) {
    throw new Error("Request each wallet operation separately.");
  }
  return args;
}

function printUsage() {
  console.log(`BeliefState private credit and equity memo

  node src/credit-memo.mjs --borrower "Pluralsight"
  node src/credit-memo.mjs --ticker ARCC
  node src/credit-memo.mjs --mode credibility|dispersion|markdowns

Use --as-of with a UTC timestamp and --limit 1–100 for credit rows (default 15).
Combining --borrower and --ticker makes two account requests.

  BELIEFSTATE_API_KEY          Account GET requests with a Bearer API key
  BELIEFSTATE_X402_SIGNATURE   Signed PAYMENT-SIGNATURE for one exact wallet POST
  BELIEFSTATE_BASE_URL         Defaults to https://beliefstate.ai

Without either credential, request an x402 quote only.`);
}

function fmtUsd(value) {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function fmtPct(ratio) {
  return Number.isFinite(ratio) ? `${(ratio * 100).toFixed(1)}%` : "—";
}

async function callBeliefState(path, tool, params) {
  const url = new URL(API_KEY ? path : `/v1/research/${tool}`, BASE_URL);
  if (
    (API_KEY || X402_SIG) &&
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
  ) {
    throw new Error("Use HTTPS for credentials outside localhost.");
  }
  const headers = { Accept: "application/json" };
  const options = {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  };
  if (API_KEY) {
    headers.Authorization = `Bearer ${API_KEY}`;
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, value);
    }
  } else {
    options.method = "POST";
    options.body = JSON.stringify(params);
    headers["Content-Type"] = "application/json";
    if (X402_SIG) headers["PAYMENT-SIGNATURE"] = X402_SIG;
  }

  const paymentGuidance =
    "Keep the exact request and original signature. Do not sign or pay again while payment is unresolved.";
  let response;
  try {
    response = await fetch(url, options);
    if (response.ok) {
      const data = await response.json();
      const rows = {
        get_credit_marks: "marks",
        get_credit_markdowns: "rankings",
        get_credit_dispersion: "items",
        get_lender_credibility: "lenders",
      }[tool];
      if (
        typeof data?.as_of !== "string" ||
        (rows ? !Array.isArray(data[rows]) : typeof data.view !== "string")
      ) {
        throw new Error("Expected a research report.");
      }
      return data;
    }
  } catch (error) {
    if (!X402_SIG) throw error;
    throw new Error(`Could not read the wallet response. ${paymentGuidance}`);
  }
  if (!API_KEY && !X402_SIG && response.status === 402) {
    console.error(`Unsigned quote for POST ${url}\n${options.body}`);
    console.error(
      "Verify the quote before signing. See https://docs.beliefstate.ai/guides/x402",
    );
    console.log(JSON.stringify(await response.json(), null, 2));
    process.exitCode = 1;
    return;
  }
  if (X402_SIG && response.status === 410) {
    throw new Error(
      `HTTP 410 from ${url.pathname}. Access or replay may have ended. Verify refund status with your wallet client. HTTP 410 alone does not confirm a refund. ${paymentGuidance}`,
    );
  }
  const guidance = X402_SIG
    ? paymentGuidance
    : API_KEY && [401, 402].includes(response.status)
      ? "Check your API key and available requests at /v1/status."
      : "Check your arguments and access.";
  throw new Error(`HTTP ${response.status} from ${url.pathname}. ${guidance}`);
}

function filing(mark) {
  return `[${mark.filed_at}](${mark.source_url})`;
}

function report(title, data, headings, rows) {
  return [
    `## ${title}`,
    "",
    `As of ${data.as_of}`,
    "",
    ...(rows.length
      ? [headings, headings.map(() => "---"), ...rows].map(
          (row) =>
            `| ${row
              .map((cell) =>
                String(cell ?? "—")
                  .replaceAll("|", "\\|")
                  .replace(/\s+/g, " "),
              )
              .join(" | ")} |`,
        )
      : ["No matching rows for this request."]),
    "",
    ...(data.limitations ?? []).map((note) => `- ${note}`),
  ].join("\n");
}

function renderCredibility(data) {
  return report(
    "BDC lender credibility",
    data,
    [
      "Lender",
      "Vehicle",
      "Period",
      "SEC filing",
      "Shared borrowers",
      "Median peer spread (bps)",
      "Stance",
    ],
    data.lenders.map((row) => [
      row.lender_ticker ?? row.lender_name,
      row.vehicle_type,
      row.latest_period_end,
      `[${row.latest_filed_at}](${row.source_url})`,
      row.shared_borrower_count,
      row.median_peer_spread_bps,
      row.credibility_stance,
    ]),
  );
}

function renderDispersion(data) {
  return report(
    "Cross-lender mark dispersion",
    data,
    [
      "Borrower",
      "Private issuer evidence",
      "Period",
      "Lenders",
      "Min FV/cost",
      "Max FV/cost",
      "Spread (bps)",
      "Total cost",
      "SEC filings",
    ],
    data.items.map((row) => [
      row.borrower_name,
      `[${row.private_issuer_evidence.footnote_id}](${row.private_issuer_evidence.source_url})`,
      row.private_issuer_evidence.period_end_date,
      row.lender_count,
      fmtPct(row.min_fv_to_cost),
      fmtPct(row.max_fv_to_cost),
      row.dispersion_bps,
      fmtUsd(row.total_amortized_cost_usd),
      row.lender_marks
        .map(
          (mark) => `${mark.lender_ticker ?? mark.lender_name} ${filing(mark)}`,
        )
        .join(", "),
    ]),
  );
}

function renderMarks(data, markdowns = false) {
  const rows = markdowns ? data.rankings : data.marks;
  return report(
    markdowns ? "Largest BDC dollar markdowns" : "SEC-reported BDC marks",
    data,
    [
      "Borrower",
      "Lender",
      "Tranche",
      "Period",
      "Cost",
      "Fair value",
      "FV/cost",
      "Unrealized gain/loss",
      "PIK",
      "SEC filing",
    ],
    rows.map((row) => [
      row.borrower_name,
      row.lender_ticker ?? row.lender_name,
      row.tranche_label,
      row.period_end_date,
      fmtUsd(row.amortized_cost),
      fmtUsd(row.fair_value),
      fmtPct(row.fv_to_cost_ratio),
      fmtUsd(row.unrealized_gain_loss),
      row.is_pik ? "Yes" : "No",
      filing(row),
    ]),
  );
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) return printUsage();
  const args = parseArgs(argv);
  const as_of = args["as-of"];
  const query = { limit: args.limit, as_of };

  if (args.mode === "credibility") {
    const data = await callBeliefState(
      "/v1/credit/credibility",
      "get_lender_credibility",
      query,
    );
    if (data) console.log(renderCredibility(data));
    return;
  }
  if (args.mode === "dispersion") {
    const data = await callBeliefState(
      "/v1/credit/dispersion",
      "get_credit_dispersion",
      {
        ...query,
        min_lenders: 2,
      },
    );
    if (data) console.log(renderDispersion(data));
    return;
  }
  if (args.mode === "markdowns") {
    const data = await callBeliefState(
      "/v1/credit/markdowns",
      "get_credit_markdowns",
      {
        ...query,
        sort_by: "largest_dollar_markdown",
      },
    );
    if (data) console.log(renderMarks(data, true));
    return;
  }
  if (!args.borrower && !args.ticker) {
    printUsage();
    throw new Error("Choose a borrower, ticker or report mode.");
  }

  if (args.borrower) {
    const marks = await callBeliefState(
      "/v1/credit/marks",
      "get_credit_marks",
      {
        ...query,
        borrower: args.borrower,
      },
    );
    if (marks) console.log(renderMarks(marks));
  }
  if (args.ticker) {
    const brief = await callBeliefState("/v1/brief", "get_brief", {
      ticker: args.ticker,
      as_of,
    });
    if (brief) {
      console.log(`## Research brief for ${args.ticker}\n`);
      console.log("```json");
      console.log(JSON.stringify(brief, null, 2));
      console.log("```");
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
