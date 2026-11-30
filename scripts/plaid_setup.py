"""
Plaid Sandbox setup for the Agentic Expense Tracker (run once, on your laptop).

  pip install requests
  export PLAID_CLIENT_ID=your_client_id
  export PLAID_SECRET=your_sandbox_secret

  python plaid_setup.py token          # creates a fake bank connection, prints ACCESS_TOKEN
  python plaid_setup.py demo <TOKEN>   # adds demo purchases (for the live over-budget demo)
  python plaid_setup.py peek <TOKEN>   # shows the first few transactions Plaid returns

Sandbox only: fake bank (First Platypus Bank), fake money. Never commit your secret or token.
"""
import os, sys, json, time, datetime as dt
import requests

BASE = "https://sandbox.plaid.com"
CID, SECRET = os.environ.get("PLAID_CLIENT_ID"), os.environ.get("PLAID_SECRET")


def call(path, body):
    body = {"client_id": CID, "secret": SECRET, **body}
    r = requests.post(BASE + path, json=body, timeout=60)
    data = r.json()
    if r.status_code != 200:
        sys.exit(f"{path} failed: {json.dumps(data, indent=2)}")
    return data


def token():
    pub = call("/sandbox/public_token/create", {
        "institution_id": "ins_109508",              # First Platypus Bank (test bank)
        "initial_products": ["transactions"],
        "options": {"override_username": "user_transactions_dynamic",
                    "override_password": "any-password"},
    })["public_token"]
    access = call("/item/public_token/exchange", {"public_token": pub})["access_token"]
    print("\nACCESS_TOKEN =", access)
    print("Paste this into MindStudio (never into slides). Wait ~1 minute before the first sync.\n")


def demo(access):
    today = dt.date.today()
    d = lambda n: (today - dt.timedelta(days=n)).isoformat()   # must be within the last 14 days
    purchases = [
        (d(6), 18.75, "CHIPOTLE MEXICAN GRILL"),
        (d(5), 64.20, "TRADER JOE'S"),
        (d(4), 24.50, "UBER TRIP"),
        (d(3), 42.00, "AMC THEATRES"),
        (d(2), 96.40, "NOBU RESTAURANT"),
        (d(1), 129.99, "AMAZON MARKETPLACE"),
        (d(0), 145.00, "STEAKHOUSE DINNER"),   # the one that should push Dining Out over budget
    ]
    call("/sandbox/transactions/create", {
        "access_token": access,
        "transactions": [{"date_transacted": a, "date_posted": a, "amount": amt, "description": desc}
                         for a, amt, desc in purchases],
    })
    call("/transactions/refresh", {"access_token": access})
    print(f"Added {len(purchases)} demo purchases. Give Plaid ~30-60 seconds, then run the agent.")


def peek(access):
    for _ in range(5):
        data = call("/transactions/sync", {"access_token": access, "count": 500})
        if data.get("added"):
            break
        print("Plaid still preparing data (", data.get("transactions_update_status"), ") - retrying in 15s")
        time.sleep(15)
    added = data.get("added", [])
    print(f"{len(added)} transactions returned (has_more={data.get('has_more')}). Most recent:")
    for t in sorted(added, key=lambda t: t["date"], reverse=True)[:8]:
        pfc = (t.get("personal_finance_category") or {}).get("primary", "")
        print(f"  {t['date']}  {t['amount']:>9.2f}  {(t.get('merchant_name') or t['name'])[:30]:30}  {pfc}")


if __name__ == "__main__":
    if not CID or not SECRET:
        sys.exit("Set PLAID_CLIENT_ID and PLAID_SECRET first (Plaid Dashboard -> Developers -> Keys).")
    cmd = sys.argv[1] if len(sys.argv) > 1 else "token"
    if cmd == "token":
        token()
    elif cmd in ("demo", "peek") and len(sys.argv) > 2:
        (demo if cmd == "demo" else peek)(sys.argv[2])
    else:
        sys.exit(__doc__)
