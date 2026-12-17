# LinkedIn Developer App Setup Guide

## 1. Create a LinkedIn App

1. Go to the [LinkedIn Developer Portal](https://developer.linkedin.com/) and click **Create app**.
2. Provide your **App name** (e.g., `LinkedIn Autopilot`), associate it with your LinkedIn Company Page (**Hawkative Solutions**), upload an app logo, and verify the page association if prompted.

## 2. Enable Self-Serve Personal Publishing Products

Under the **Products** tab of your app, request/add:
1. **Share on LinkedIn** (grants `w_member_social`).
2. **Sign In with LinkedIn using OpenID Connect** (grants `openid`, `profile`, `email` so `/v2/userinfo` returns your `sub` member ID).

## 3. Configure OAuth 2.0 Redirect URLs

Under the **Auth** tab -> **OAuth 2.0 settings**:
- Add your local callback URL:
  `http://localhost:5000/api/linkedin/callback`
- Add your Render production callback URL:
  `https://<your-render-service>.onrender.com/api/linkedin/callback`

Copy your **Client ID** and **Primary Client Secret** into `backend/.env` (locally) and Render Environment Variables (production):
- `LINKEDIN_CLIENT_ID`
- `LINKEDIN_CLIENT_SECRET`
- `LINKEDIN_REDIRECT_URI` (matching the environment)

## 4. Connect Your Personal LinkedIn Account

1. Open the dashboard -> **Social Accounts**.
2. Click **Connect LinkedIn** on the **Personal Profile** card.
3. Authorize the requested permissions on LinkedIn.
4. You will be redirected back to `/accounts?oauth=success&accountType=PERSONAL` with `Direct API Publishing: Enabled`.

> **Note on Token Expiry:** Standard self-serve LinkedIn access tokens expire after **60 days** and typically do not include refresh tokens. The platform monitors expiry via `/api/jobs/check-tokens` and alerts you 7 days beforehand so you can click **Reconnect** cleanly.

## 5. Hawkative Solutions (Company Page) Eligibility

Publishing to a LinkedIn Organization Page (`urn:li:organization:{id}`) requires LinkedIn's gated **Community Management API** product (`w_organization_social`, `r_organization_social`) plus an approved page role (`ADMINISTRATOR`, `CONTENT_ADMIN`, or `DIRECT_SPONSORED_CONTENT_POSTER`).

### Until Organization API Approval Is Granted
- Keep `LINKEDIN_ORG_SCOPES=` empty.
- Hawkative Solutions continues to run full AI research, 3-post/week generation, and Tue/Thu/Sat scheduling.
- Due company posts automatically move to `PENDING_MANUAL` in **Publishing Queue** with a **Copy Ready Post** button and **Mark as Published** action.

### After Organization API Approval
1. Update `LINKEDIN_ORG_SCOPES=w_organization_social,r_organization_social` in Render/`backend/.env`.
2. Click **Connect LinkedIn** on the **Organization / Company Page** card in **Social Accounts**.
3. The backend automatically verifies your `organizationAcls` role before enabling automated company publishing.
