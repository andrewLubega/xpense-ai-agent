# Xpense build guide
Xpense is a personal expense agent built in MindStudio. Every morning it pulls card transactions from Plaid (Sandbox), stops if nothing is new, has AI categorize new purchases, logs them to a Google Sheet, and emails a designed report (a donut chart plus budget bars) when a category nears or passes its budget. A second workflow emails the same design as a weekly report every Sunday. This guide matches the final, tested build.

## How it works

See the workflow diagram in the [README](../README.md#how-it-works). The diamonds are where the agent decides on its own.

## Before you start
All of these accounts are free for this project.

| Account | What it's for | Notes |
| :---- | :---- | :---- |
| [MindStudio](https://app.mindstudio.ai/) | Builds and runs the agent | |
| [Plaid Dashboard](https://dashboard.plaid.com/signup) | Gives the fake bank data | Developers → Keys: copy the client_id and the **Sandbox** secret |
| A shared Google account | Holds the sheet and receives emails | Use a dedicated Gmail, not a personal one |
| Python 3 on one laptop | Runs plaid_setup.py once | pip install requests |

Files for the build (each function has a code file and a _config file):

| File | Where it goes |
| :---- | :---- |
| plaid_setup.py | Run once in a terminal (Step 1) |
| expense_tracker_starter.xlsx | Google Drive, saved as a Google Sheet (Step 2) |
| block5_prepareNewTransactions.js + _config.js | Function prepareNewTransactions (Main.flow) |
| block7_buildRowsAndCheckBudget.js + _config.js | Function buildRowsAndCheckBudget (Main.flow) |
| weekly_block4_weeklyStats.js + _config.js | Function weeklyStats (Weekly Report) |
| render_email.js + render_email_config.js | Function renderEmail (both workflows) |

The older mindstudio_functions.js is replaced by these files; don't use it.

Never commit the Plaid secret or access token to GitHub or paste them anywhere public.

## Step 1: Plaid Sandbox setup
The goal is one **access token**, a key to a fake bank account at First Platypus Bank. The script skips Plaid's login pop-up, which MindStudio can't host.

1. Sign up for a Plaid account and copy your client_id and Sandbox secret.  
2. On one laptop, run:

In **Terminal** (Mac), from the folder that holds plaid_setup.py:

cd ~/Downloads  
pip3 install requests  
export PLAID_CLIENT_ID=your_client_id  
export PLAID_SECRET=your_sandbox_secret  
python3 plaid_setup.py token  
On Windows (Command Prompt), use pip, python and set PLAID_CLIENT_ID=... instead of pip3, python3 and export. No Python? Install it from python.org (on Windows, tick "Add Python to PATH"). Keep the terminal open: peek and demo need the same keys.

3. Copy the ACCESS_TOKEN it prints (it starts with access-sandbox-).  
4. Wait about a minute, then run python plaid_setup.py peek <ACCESS_TOKEN>. You should see a list of recent transactions. If it says data isn't ready, it retries on its own.

The script uses the Sandbox user user_transactions_dynamic, which has realistic transactions and lets you add your own for the demo (see Testing).

## Step 2: The Google Sheet
Upload expense_tracker_starter.xlsx to the team Google Drive, then choose **Open with → Google Sheets** and **File → Save as Google Sheets**. It has two tabs:

| Tab | Columns | Who writes it |
| :---- | :---- | :---- |
| Transactions | Transaction ID, Date, Merchant, Amount, Plaid Category, AI Category, AI Reason, Logged At | The agent only |
| Budgets | Category, Monthly Limit, Alert At % | Your team; change the limits here, not in MindStudio |

Starting budgets (monthly, edit to fit the user): Housing $2,000, Bills & Utilities $250, Groceries $500, Dining Out $200, Transportation $300, Shopping $300, Entertainment $150, Health & Personal Care $150, Travel $300, Education $100, Fees & Interest $25, Other $200. The AI may only use these 12 category names, so rename a row here and in the categorize prompt together. Dining Out stays at $200 so the demo purchases trigger the alert.

Keep **Alert At %** as a plain number (80). The code also accepts 0.8 in case Sheets reformats it. To reset the Budgets tab, delete its rows, click A1 and paste the 13 lines (header + 12 categories) as tab-separated text; Sheets splits them into three columns.

## Step 3: Main.flow (daily sync and alert)
Build these 13 blocks top to bottom. Keep Start on **On-Demand** while building and switch it to Scheduled last. Output names must match exactly, because the code reads them.

| # | Block | Settings | Output |
| :---- | :---- | :---- | :---- |
| 1 | Start | Run Mode **Scheduled**, "every day at 8 AM" (Pacific) | — |
| 2 | Fetch Google Sheet | Export **CSV**, range Transactions!A1:H5000 | sheetData |
| 3 | Fetch Google Sheet | Export **CSV**, range Budgets!A1:C20 | budgetData |
| 4 | HTTP Request | POST https\://sandbox.plaid.com/transactions/sync, content type application/JSON, body below | plaidResult |
| 5 | Run Function prepareNewTransactions | Fields {{plaidResult}}, {{sheetData}} | newTransactions, newCount |
| 6 | Logic (Haiku engine) | "{{newCount}} is 0" → End; "greater than 0" → block 7 | — |
| 7 | Generate Text | Categorize prompt, Output Schema **JSON** | categorized |
| 8 | Run Function buildRowsAndCheckBudget | Fields {{newTransactions}}, {{categorized}}, {{sheetData}}, {{budgetData}} | sheetRows, overBudget, budgetStatus, alertSummary |
| 9 | Update Google Sheet | **Add to Bottom**, range Transactions!A:H, content {{sheetRows}} | — |
| 10 | Logic (Haiku engine) | "{{overBudget}} is yes" → block 11; "is no" → End | — |
| 11 | Generate Text | Alert prompt, Output Schema **Text** | alertEmail |
| 12 | Run Function renderEmail | Fields daily, {{sheetData}}, {{budgetData}}, {{alertEmail}} | emailHtml |
| 13 | Send Gmail | Message type **HTML**, subject "Budget alert from your expense agent", body {{emailHtml}} | — |

**Run Function blocks.** Create each function with **New...**, not the dropdown. Paste the code file into its Code tab and the _config.js file into Configuration, then fill the block's fields: inputs as {{name}}, outputs as plain names. Block 5 sends at most 40 transactions per run, newest first; later runs pick up the rest and skip anything already in the sheet.

**Why block 6 matters.** With nothing new, sheetRows is empty and Update Google Sheet fails. The check also prevents a repeat alert every morning and skips the AI cost.

**Block 4 body.** Every line except the last ends with a comma.

{  
  "client_id": "YOUR_PLAID_CLIENT_ID",  
  "secret": "YOUR_PLAID_SANDBOX_SECRET",  
  "access_token": "access-sandbox-...",  
  "count": 500  
}  
**Block 7, categorize prompt.** Sample Output: {"transactions": [{"id": "abc123", "category": "Dining Out", "reason": "fast food restaurant"}]}

You are the categorization step of a personal expense-tracking agent.  
Assign every transaction below to exactly ONE of these categories:  
Housing, Bills & Utilities, Groceries, Dining Out, Transportation,  
Shopping, Entertainment, Health & Personal Care, Travel, Education,  
Fees & Interest, Other.

Use the merchant, description and Plaid's category as evidence.  
Plaid's category is a hint, not the answer: e.g. FOOD_AND_DRINK can be  
Groceries (supermarkets) or Dining Out (restaurants, cafes, fast food).  
Use Other only when nothing else fits.

Return one entry for EVERY transaction, using its exact "id".  
Keep each reason under 8 words.

Transactions:  
{{newTransactions}}  
**Block 11, alert prompt.** The email's charts show every number, so the AI writes only advice, in plain text.

You are a personal finance agent. Based on the budget alerts below, write  
2 to 4 short lines of advice. One line per over-budget category, most  
urgent first, each with one specific, realistic action for the rest of the  
month. Plain text only: no Markdown, no asterisks, no greeting, no sign-off.

Alerts:  
{{alertSummary}}  
Delete any Display Content block used for testing. In a scheduled run it pauses the workflow waiting for a click.

## Step 4: Weekly Report.flow
Add a second workflow named Weekly Report. It only reads the sheet, so it can't create duplicates.

| # | Block | Settings | Output |
| :---- | :---- | :---- | :---- |
| 1 | Start | Run Mode **Scheduled**, "every Sunday at 6 PM" (Pacific) | — |
| 2 | Fetch Google Sheet | Export **CSV**, range Transactions!A1:H5000 | sheetData |
| 3 | Fetch Google Sheet | Export **CSV**, range Budgets!A1:C20 | budgetData |
| 4 | Run Function weeklyStats | Fields {{sheetData}}, {{budgetData}} | weeklyStats |
| 5 | Generate Text | Weekly prompt, Output Schema **Text** | weeklyReport |
| 6 | Run Function renderEmail | Pick the existing function. Fields weekly, {{sheetData}}, {{budgetData}}, {{weeklyReport}} | emailHtml |
| 7 | Send Gmail | Message type **HTML**, subject "Your weekly spending report", body {{emailHtml}} | — |

weeklyStats does the arithmetic in code (this week's total, change from last week, spending by category, top merchants, month-to-date against each budget), so the AI can't get the math wrong.

**Block 5, weekly prompt.**

You are a personal finance agent writing the summary for a weekly spending  
email. Charts already show every number, so do not list categories.  
Write 3 short lines, plain text only (no Markdown, no asterisks):  
1. The headline: total this week and how it compares to last week.  
2. The single biggest driver of spending and why it matters.  
3. One concrete move for next week.

Data:  
{{weeklyStats}}

## The report email
renderEmail builds the same design for both workflows: a header card, the period's total, a donut chart of where the money went (top 5 categories plus "Everything else"), a budget bar per category sorted by urgency, and the AI's advice in a box at the bottom. Bars are red with "Over budget", yellow with "Near limit" or green with "On track", so status never relies on color alone.

* The donut is an image from QuickChart.io, because Gmail doesn't display charts drawn inside an email. The bars are plain HTML tables, which every email app shows.  
* Send Gmail must be set to **HTML**. Set to plain text, it shows the raw code.  
* If the donut shows as a broken image, click "Display images below" in Gmail once.

## Testing and the demo
Run these checks in order. Each one proves a claim you'll make in the presentation.

1. ☐ plaid_setup.py peek lists transactions (the Plaid connection works)  
2. ☐ Run Main.flow: up to 40 rows appear in the Transactions tab, each with an AI Category and reason  
3. ☐ Run it again: the next batch is added and nothing repeats; once everything is logged, the run stops at block 6 with no email  
4. ☐ Run plaid_setup.py demo <ACCESS_TOKEN>, wait a minute, run Main.flow: the designed alert email arrives  
5. ☐ Run Weekly Report: the report email arrives and its totals match the sheet  
6. ☐ Click **Publish**, turn on both schedules, and confirm the next scheduled run happens on its own

**Clean data for the recording.** Plaid's test account includes large charges (such as an $880 interest charge and a $744 IRS payment) that push several categories far over budget. Before recording, delete every row in the Transactions tab except the header, run demo, then run Main.flow. The demo adds $260.15 of Dining Out, which passes the $200 limit. If other categories still show as over, raise their limits in the Budgets tab. Plaid only accepts demo dates from the last 14 days, so run demo within two weeks of presenting.

**Live demo script (about 2.5 minutes)**

* Show the Budgets tab: "We set a $200 dining limit."  
* Show the Main.flow canvas and name the two decision points: anything new, and anything over budget.  
* Click Run. While it runs, point at the Plaid request and the AI's categories with reasons.  
* Switch to the sheet: the new rows.  
* Open the inbox: the designed alert with the donut chart and budget bars.  
* Show a weekly report email to prove the schedule works.

Record the whole run the day before and put the video in the deck, in case Wi-Fi or Plaid fails in class.

Known limit: the code uses UTC dates, so a purchase late on the last evening of a month can count toward the next month.

## Cost
Only the AI steps cost money; the Plaid call, functions, Sheets and email are free. From the Billing Events panels:

| Run | Approximate cost |
| :---- | :---- |
| Daily run, nothing new (stops at block 6) | under $0.001 |
| Daily run, a few new purchases, with alert | about $0.01 |
| First sync of 40 transactions | about $0.08 |
| Weekly report | about $0.006 |
| One month (30 daily + 4 weekly runs) | about $0.20 to $0.35 |

The Logic blocks run on the Haiku engine, the cheapest option. Check the Run Total of a normal run before quoting exact figures.

## Troubleshooting
Every issue we hit while building, with its fix.

| What you see | Cause | Fix |
| :---- | :---- | :---- |
| Plaid returns an error | Missing comma in the JSON body | Every line except the last ends with a comma |
| "Unable to parse range" | Trailing spaces in the Range field | Clear the field and type the range by hand |
| A function's outputs are undefined or missing from the variable list | Outputs not declared | Paste the _config.js file into Configuration and fill the block's fields |
| Run stops at "User Message Continuation" | A Display Content block is still in the flow | Delete it |
| "CSV parse error" in Update Google Sheet | No new transactions, so sheetRows is empty | The block 6 Logic check skips this case |
| Email shows raw HTML code | Send Gmail is set to plain text | Set its message type to HTML |
| ** symbols in emails | Old prompts that write Markdown | Use the plain-text prompts in Steps 3 and 4 |
| newCount is 0 right after demo | Plaid is still adding the purchases | Wait 1 to 2 minutes and run again |
| A budget bar shows $0 for a category you spent in | Category names don't match | Use identical names in the Budgets tab and the categorize prompt |

## Sources
* [MindStudio: HTTP Request block](https://university.mindstudio.ai/building-ai-agents/blocks-reference/http-request)  
* [MindStudio: Scheduled AI agents](https://university.mindstudio.ai/deployment-of-ai-agents/scheduled-ai-agents)  
* [MindStudio: Update Google Sheet block](https://university.mindstudio.ai/docs/building-ai-agents/blocks-reference/update-google-sheet)  
* [MindStudio: Logic block](https://university.mindstudio.ai/building-ai-agents/blocks-reference/logic-block)  
* [MindStudio: Variables](https://university.mindstudio.ai/building-ai-agents/variables)  
* [MindStudio: Custom workflow functions](https://university.mindstudio.ai/developers/custom-workflow-functions)  
* [MindStudio: Custom function templates (GitHub)](https://github.com/mindstudio-ai/mindstudio-custom-function-templates)  
* [MindStudio: Send Gmail Message](https://www.mindstudio.ai/capabilities/send-gmail-message)  
* [Plaid: Transactions API](https://plaid.com/docs/api/products/transactions/)  
* [Plaid: Sandbox test credentials](https://plaid.com/docs/sandbox/test-credentials/)  
* [Plaid: Sandbox API](https://plaid.com/docs/api/sandbox/)  
* [QuickChart: chart images](https://quickchart.io/)
