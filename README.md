# Xpense AI Agent

An agentic expense tracker that runs on its own schedule. Every morning it pulls new card transactions from Plaid, decides whether anything is new, uses AI to categorize each purchase, logs it to Google Sheets, and emails a designed budget alert only when spending needs attention. Every Sunday it emails a weekly spending report.

Built in MindStudio with custom JavaScript functions, Claude models, the Plaid Transactions API (Sandbox), Google Sheets, and Gmail.

> **Status:** Built, tested end to end, scheduled and published (September 2026). It runs on Plaid Sandbox test data, so no real accounts or money are involved.

## The problem

Most people find out they overspent at the end of the month, when it's too late to adjust. Budgeting apps show the data but leave the tracking, sorting, and judging to the user. Bank labels like "Food and drink" don't say whether a purchase was groceries or a night out.

Xpense does that work without being asked. It only contacts the user when something needs action, and it includes specific advice.

## How it works

```mermaid
flowchart TD
    subgraph D["Main.flow · daily, 8 AM"]
        A[Plaid /transactions/sync] --> B[prepareNewTransactions<br/>filter new spending]
        B --> C{Anything new?}
        C -- no --> X[End quietly]
        C -- yes --> E[AI categorizes<br/>up to 40 transactions]
        E --> F[buildRowsAndCheckBudget<br/>rows + month-to-date totals]
        F --> G[Append rows to Google Sheet]
        G --> H{Over or near budget?}
        H -- no --> X2[End quietly]
        H -- yes --> I[AI writes advice] --> J[renderEmail] --> K[Send budget alert]
    end
    subgraph W["Weekly Report.flow · Sundays, 6 PM"]
        L[Read sheet + budgets] --> M[weeklyStats] --> N[AI writes summary] --> O[renderEmail] --> P[Send weekly report]
    end
```

The diamonds are where the agent decides on its own. If nothing is new or nothing is over budget, the run ends without sending the same email every day.

**Design principle: AI handles judgment, code handles arithmetic.** The AI categorizes purchases and writes advice. Plain JavaScript computes every total and percentage, so the numbers are exact and cost nothing.

## What's in this repo

| Path | What it is |
| --- | --- |
| [`functions/`](functions/) | The four custom JavaScript functions that run inside MindStudio's Run Function blocks, each with its `_config.js` file |
| [`scripts/plaid_setup.py`](scripts/plaid_setup.py) | One-time script that creates a Plaid Sandbox bank connection, adds demo purchases, and previews transactions |
| [`template/expense_tracker_starter.xlsx`](template/expense_tracker_starter.xlsx) | Empty Google Sheet template with the Transactions and Budgets tabs |
| [`sample-data/`](sample-data/) | 222 transactions the agent categorized from Plaid Sandbox data, plus the budget limits used in testing |
| [`docs/BUILD.md`](docs/BUILD.md) | Step-by-step guide to rebuilding the agent: every block, prompt, and fix |

### The four functions

| Function | Workflow | What it does |
| --- | --- | --- |
| `prepareNewTransactions` | Daily | Keeps only new, posted spending. Drops pending charges, income, transfers, card payments, and anything already in the sheet. |
| `buildRowsAndCheckBudget` | Daily | Turns the AI's categories into sheet rows, adds them to month-to-date totals, and flags any category at its warning level or over its limit. |
| `weeklyStats` | Weekly | Computes this week vs. last week, spending by category, top merchants, and month-to-date budget use. |
| `renderEmail` | Both | Builds the HTML email: a total, a donut chart (via QuickChart), color-coded budget bars, and the AI's advice. |

## Results

Every test ran in MindStudio against the Plaid Sandbox and was checked in the run log, the sheet, or the inbox.

| Test | Result |
| --- | --- |
| First Plaid sync | 153 new spending transactions returned |
| Filtering | Pending charges, income, transfers, and card payments excluded; batch capped at 40, newest first |
| AI categorization | 40 of 40 transactions categorized into 12 categories with a reason, in about 31 seconds |
| Duplicate check | Re-running added only the next batch; no transaction was logged twice |
| Nothing-new path | Run ended at the first decision point with no error and no email |
| Over-budget alert | Demo purchases pushed Dining Out to $260.15 of a $200 limit; the alert email arrived |
| Weekly report | Report arrived with totals matching the sheet |
| Schedules | Both workflows published and running on their own |

**Cost:** about $0.20 to $0.35 a month (30 daily runs and 4 weekly runs), measured in MindStudio's billing panel. Only the AI steps cost anything, and the yes/no decision checks run on the cheapest model.

## Challenges and fixes

| Challenge | Fix |
| --- | --- |
| Function outputs came back undefined | MindStudio only registers outputs declared in a function's configuration, so every function got a `_config.js` file |
| 153 transactions on the first sync | Too many for one AI call; capped each run at 40, newest first, and let later runs catch up |
| Sheet update failed on quiet days | An empty batch can't be written; the "anything new?" check fixed it and also stopped repeat alerts |
| Emails showed raw code, then `**` symbols | Switched Gmail to the HTML message type and stripped Markdown from the AI's text |
| Report showed $0 right after clearing the sheet | The sheet was read before the new rows were written; the email step now also reads the rows logged in the same run |
| Categories were too student-specific | Widened to 12 general categories so the tracker fits anyone |

## Limitations and next steps

- **Sandbox only.** Real bank accounts need Plaid production approval, a paid plan, and a secure backend for access tokens.
- **Dates are in UTC,** so a purchase late on the last evening of a month can count toward the next month.
- **The decision checks are AI-evaluated.** They've been reliable for these simple yes/no conditions, but they aren't strict code comparisons.

Next steps:
1. Payment-due alerts using Plaid's Liabilities endpoint
2. Receipt upload for cash purchases, using image analysis
3. Reply to the email to adjust a budget

## Running it yourself

See [`docs/BUILD.md`](docs/BUILD.md). In short:

1. Create free MindStudio and Plaid accounts, and copy your Plaid client ID and Sandbox secret.
2. Set `PLAID_CLIENT_ID` and `PLAID_SECRET` as environment variables, then run `python scripts/plaid_setup.py token` to get a Sandbox access token.
3. Upload the template to Google Drive as a Google Sheet.
4. Build the two workflows in MindStudio and paste each file in `functions/` into its Run Function block.

Never commit your Plaid secret or access token.

## Built with

MindStudio · JavaScript · Python · Claude Sonnet and Haiku · Plaid Transactions API · Google Sheets · Gmail · QuickChart

## Credits

I designed and built the agent: both workflows, the Plaid integration, the four JavaScript functions, the Google Sheet, and the email design. Built for an Agentic AI class project at San Francisco State University with Nawah Bakhtani, Sara Freire Carrión, and Suleman Syed, who co-presented the project.
