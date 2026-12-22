"""Print DiagnosticPro traffic and AI referral visits for complete UTC-6 calendar days."""
import argparse
from datetime import datetime, timedelta, timezone
import json
import os
from urllib.parse import urlencode
from urllib.request import Request, urlopen

API = "https://analytics.intentsolutions.io/api"
SITE = "52a9058c-e734-4276-a188-8e30c87941f6"
ASSISTANTS = ("chatgpt.com", "claude.ai", "perplexity.ai", "gemini.google.com", "copilot.microsoft.com")


def get_json(request):
    with urlopen(request, timeout=20) as res:
        return json.load(res)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--end", help="exclusive local calendar date (YYYY-MM-DD)")
    args = parser.parse_args()
    if args.days < 1:
        parser.error("--days must be positive")
    zone = timezone(timedelta(hours=-6))
    end = datetime.strptime(args.end, "%Y-%m-%d").replace(tzinfo=zone) if args.end else datetime.now(zone).replace(hour=0, minute=0, second=0, microsecond=0)
    token = os.getenv("UMAMI_TOKEN")
    if not token:
        login = {"username": os.getenv("UMAMI_USERNAME", "admin"), "password": os.environ["UMAMI_PASSWORD"]}
        token = get_json(Request(API + "/auth/login", data=json.dumps(login).encode(), headers={"Content-Type": "application/json"}))["token"]
    start = end - timedelta(days=args.days)
    def stats(**filters):
        query = urlencode(dict(hostname="diagnosticpro.io", startAt=int(start.timestamp()*1000),
                               endAt=int(end.timestamp()*1000)-1, **filters))
        return get_json(Request(f"{API}/websites/{SITE}/stats?{query}", headers={"Authorization": "Bearer " + token}))
    total = stats()
    result = {"start": start.isoformat(), "end_exclusive": end.isoformat(),
              **{key: total[key] for key in ("visits", "visitors", "pageviews")},
              "ai_referrer_visits": {host: stats(referrer=host)["visits"] for host in ASSISTANTS}}
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
