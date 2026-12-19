# BeliefState Private-Credit, BDC & Equity Research Agent

[![Live Private-Credit Explorer](https://img.shields.io/badge/Live_Explorer-beliefstate.ai%2Fcredit-0b132b)](https://beliefstate.ai/credit)
[![MCP Endpoint](https://img.shields.io/badge/MCP-beliefstate.ai%2Fmcp-1c2541)](https://beliefstate.ai/agent-kits)
[![Pricing](https://img.shields.io/badge/Pricing-%240.02%2Fcall_or_x402-3a506b)](https://beliefstate.ai/pricing)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

Open-source starter agent, MCP kit, and Investment Committee (IC) prompt playbooks for auditing **private-credit loan marks across 57 SEC-reporting BDCs, non-traded mega-BDCs, interval funds, and CLO funds** alongside **dated, cited equity & BDC analyst theses** in seconds.

Powered by [BeliefState](https://beliefstate.ai) — deterministic, point-in-time (`as_of`) financial intelligence for **ChatGPT, Claude, Gemini, Perplexity, Cursor, Codex, and autonomous x402 agents**.

---

## Why This Exists

Private-credit funds routinely hold the **same private borrower** at materially different fair values in the exact same quarter:

- **57 covered SEC-reporting credit vehicles**: 30 public BDCs (`ARCC`, `OBDC`, `BXSL`, `MAIN`, `FSK`, `GBDC`, ...), 5 non-traded perpetual mega-BDCs (`BCRED`, `OCIC`, `ASIF`, `ADSF`, `HLEND`), 6 mega interval credit funds (`CCLFX`, `CELFX`, `CRDTX`, `CADEX`, `PFLEX`, `KCOPX`), and 16 closed-end credit/CLO funds (`FSCO`, `OXLC`, `ECC`, `PDI`, ...).
- **276,394+ loan-level SEC marks** parsed deterministically from Form 10-Q/10-K Schedules of Investments and Form N-PORT XML across **53,846 private borrowers** and **249,931 QoQ mark revisions**.
- **Cross-vehicle valuation gap**: Across shared borrowers, non-traded mega-BDCs mark an average of **+78 bps** above peer median, public BDCs **+60 bps**, and N-PORT interval/CLO funds **-107 bps** — a **185 bps structural spread**.
- **Point-in-time (`as_of`) safety**: Every call enforces `filed_at <= as_of` and returns exact SEC EDGAR links, CIKs, and filing dates.
- **Transparent unit pricing**: **$0.02 per standard call** (prepaid account, subscription unit, or accountless **x402 USDC on Base**). **$0 charged on errors or empty results.**

Explore live public leaderboards without signing in:
- Live 57-vehicle credit explorer: **[beliefstate.ai/credit](https://beliefstate.ai/credit)**
- Drop-in MCP configs & playbooks: **[beliefstate.ai/agent-kits](https://beliefstate.ai/agent-kits)**
- Reproducible MCP vs. raw web search benchmarks: **[beliefstate.ai/benchmarks](https://beliefstate.ai/benchmarks)**
- Agent capability manifest: **[beliefstate.ai/skill.md](https://beliefstate.ai/skill.md)**

---

## Option 1: One-Click MCP Setup (Cursor, Claude, ChatGPT, Codex, Gemini)

Drop `.cursor/mcp.json` (included in this repo) into your workspace or add the remote MCP endpoint directly:

```json
{
  "mcpServers": {
    "beliefstate": {
      "url": "https://beliefstate.ai/mcp"
    }
  }
}
```

Then paste either playbook in [`prompts/`](./prompts):
- [`prompts/private-credit-auditor.md`](./prompts/private-credit-auditor.md) — Cross-lender valuation dispersion, lender credibility spread, PIK/non-accrual signals, and BDC/parent-manager narrative cross-check.
- [`prompts/equity-ic-memo.md`](./prompts/equity-ic-memo.md) — Bull vs. bear analyst thesis map, explicit catalysts, downside risks, invalidation criteria, and revision history.

---

## Option 2: Run the Zero-Dependency CLI Starter (Node 20+ / Bun)

```bash
git clone https://github.com/Antcolombo/beliefstate-credit-agent.git
cd beliefstate-credit-agent

# Authenticate with a BeliefState API key (https://beliefstate.ai/connect)
export BELIEFSTATE_API_KEY="bsk_your_key_here"

# 1. Rank all 57 BDCs, non-traded mega-BDCs, and N-PORT funds by peer-median valuation bias
node src/credit-memo.mjs --mode credibility --limit 25

# 2. Find shared private borrowers with the widest cross-lender mark disagreements
node src/credit-memo.mjs --mode dispersion --limit 20

# 3. Rank the largest dollar loan markdowns across all covered SEC filings
node src/credit-memo.mjs --mode markdowns --limit 20

# 4. Generate a cited Markdown IC Memo for a private borrower or public ticker
node src/credit-memo.mjs --borrower "Pluralsight"
node src/credit-memo.mjs --ticker ARCC
```

### Accountless x402 Pay-Per-Call ($0.02 USDC on Base)

No account or monthly subscription required for autonomous agents. Calling any `/v1/research/*` or `/v1/credit/*` endpoint without a Bearer token returns the standard **HTTP 402 / x402** pricing metadata (`x-beliefstate-request-cost-cents: 2`, `x-beliefstate-failure-chargeable: false`). Sign the Base USDC payment header and pass `BELIEFSTATE_X402_SIGNATURE` — full x402 agent snippets are available at **[beliefstate.ai/agent-kits](https://beliefstate.ai/agent-kits)**.

---

## Key MCP & REST Tools Exposed by BeliefState

| Tool / Endpoint | What It Answers | Unit Cost |
| --- | --- | --- |
| `get_lender_credibility` (`/v1/credit/credibility`) | Which BDCs & N-PORT funds consistently mark aggressively vs. conservatively on shared borrowers? | `$0.02` |
| `get_credit_dispersion` (`/v1/credit/dispersion`) | Which private companies have the widest fair-value mark spread across lenders? | `$0.02` |
| `get_credit_markdowns` (`/v1/credit/markdowns`) | Which loans took the largest dollar or percentage markdowns, or flipped to PIK / non-accrual? | `$0.02` |
| `get_credit_marks` (`/v1/credit/marks`) | Full loan-level 8-quarter mark history, tranche details, and EDGAR filing provenance. | `$0.02` |
| `get_brief` & `get_cases` (`/v1/research/*`) | Dated bull/bear analyst theses, risks, catalysts, invalidation conditions, and revision history. | `$0.02` |

---

## Repository Structure

```text
.
├── .cursor/mcp.json                  # Ready-to-use remote MCP server config
├── prompts/
│   ├── private-credit-auditor.md     # Cross-lender BDC & private-credit IC audit prompt
│   └── equity-ic-memo.md             # Cited equity thesis & invalidation IC memo prompt
├── src/
│   └── credit-memo.mjs               # Zero-dependency Node 20+ / Bun CLI starter
├── package.json
└── LICENSE                           # MIT
```

## License

MIT — see [LICENSE](./LICENSE). Data returned by BeliefState APIs is subject to [beliefstate.ai/terms](https://beliefstate.ai/terms).
