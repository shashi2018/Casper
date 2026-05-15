"""
OAuth diagnostic + credential injector. Bypasses workspace_mcp's broken OAuth.

Uses the Web OAuth client in google_oauth.json with a fixed-port loopback
redirect (http://localhost:9876/), which Google accepts cleanly. After the
flow, saves the credentials into workspace_mcp's credential store at:

    ~/.google_workspace_mcp/credentials/<email>.json

with the exact schema workspace_mcp's LocalDirectoryCredentialStore expects:
{token, refresh_token, token_uri, client_id, client_secret, scopes, expiry}.

Run: python oauth_diag.py
"""
import json
import os
import sys
from pathlib import Path
from urllib.parse import quote

from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

CLIENT_SECRET = Path(__file__).parent / "google_oauth.json"
USER_EMAIL = "shashivardhanreddy.t@gmail.com"
LOOPBACK_PORT = 9876

# Same 12 scopes workspace_mcp requests, so the cached token has full coverage.
SCOPES = [
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.compose",
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/gmail.modify",
    "https://www.googleapis.com/auth/gmail.labels",
    "https://www.googleapis.com/auth/gmail.settings.basic",
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.events",
    "openid",
]

CREDS_DIR = Path.home() / ".google_workspace_mcp" / "credentials"


def main():
    print(f"Using client config: {CLIENT_SECRET}")
    print(f"Loopback redirect:  http://localhost:{LOOPBACK_PORT}/")
    print(f"Scopes:             {len(SCOPES)} entries\n")

    os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"

    flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT_SECRET), SCOPES)
    creds = flow.run_local_server(
        port=LOOPBACK_PORT,
        prompt="consent",
        access_type="offline",
        open_browser=True,
        timeout_seconds=300,
    )

    print("\n=== OAuth result ===")
    print(f"Granted scopes:     {len(creds.scopes or [])}")
    print(f"Has refresh token:  {bool(creds.refresh_token)}")
    print(f"Token valid:        {creds.valid}")

    # Sanity: a Gmail API call
    print("\n=== Gmail users.getProfile ===")
    profile = build("gmail", "v1", credentials=creds).users().getProfile(userId="me").execute()
    print(json.dumps(profile, indent=2))

    # Save to workspace_mcp's credential store
    CREDS_DIR.mkdir(parents=True, exist_ok=True)
    safe = quote(USER_EMAIL, safe="@._-")
    target = CREDS_DIR / f"{safe}.json"
    payload = {
        "token": creds.token,
        "refresh_token": creds.refresh_token,
        "token_uri": creds.token_uri,
        "client_id": creds.client_id,
        "client_secret": creds.client_secret,
        "scopes": creds.scopes,
        "expiry": creds.expiry.isoformat() if creds.expiry else None,
    }
    target.write_text(json.dumps(payload, indent=2))
    print(f"\n[OK] Wrote workspace_mcp credentials to: {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
