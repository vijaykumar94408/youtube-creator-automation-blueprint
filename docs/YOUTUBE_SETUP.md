# YouTube API setup (owner steps)

This connects the local `creator-publisher` tools to **your** YouTube channel through Google's official YouTube Data API v3.
It costs nothing: the API is free within its daily quota, and no billing account is needed.

You do every step yourself in your own browser. **Never paste the client secret, tokens or passwords into chat.**
Claude only ever sees masked values.

Time needed: about 15 minutes.

---

## 1. Create a Google Cloud project

1. Open <https://console.cloud.google.com/> and sign in with the Google account that owns (or manages) the YouTube channel.
2. Top bar → project picker → **New project**. Name it, for example, `creator-publisher`. No organisation is needed. **Create**.
3. Make sure the new project is selected in the top bar.

## 2. Enable the YouTube Data API v3

1. Go to **APIs & Services → Library**.
2. Search for **YouTube Data API v3** → open it → **Enable**.

## 3. Configure the OAuth consent screen ("Google Auth Platform")

1. Go to **APIs & Services → OAuth consent screen**. (Newer consoles call this area **Google Auth Platform**, with tabs **Branding**, **Audience**, **Clients** and **Data Access**.)
2. **Branding / App information:** app name `creator-publisher`, your email as support and developer contact. Save.
3. **Audience:** user type **External**.
4. **Test users:** add the Google account you will sign in with.
5. **Data Access / Scopes:** you can add these, or leave them; the app requests them at sign-in anyway:
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube.force-ssl` (needed for caption upload)

### Testing vs. In production — read this

- While the publishing status is **Testing**, Google **expires your login after 7 days**. `youtube-login` then needs to be run again. Nothing breaks; the tools will say so.
- To avoid that, on the **Audience** tab choose **Publish app** (status becomes **In production**). For a personal app used only by you, Google shows an "unverified app" warning at sign-in; you can continue past it for your own account. Verification is only needed if other people will use the app.
- After switching to production, run `youtube-logout` and `youtube-login` once to get a long-lived login.

## 4. Create the Desktop OAuth client

1. Go to **APIs & Services → Credentials** (or **Google Auth Platform → Clients**).
2. **Create credentials → OAuth client ID**.
3. Application type: **Desktop app**. Name: `creator-publisher desktop`. **Create**.
4. A dialog shows the **Client ID** and **Client secret**. Keep this window open for the next step. (You do not need to download the JSON. If you do, keep it outside the repository.)

Desktop clients accept a loopback redirect on `http://127.0.0.1:<any port>` automatically, so no redirect URI needs to be registered.

## 5. Put the values in `.env.local` (locally, never in chat)

In PowerShell, from the repository folder:

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
notepad .env.local
```

Find the lines `YOUTUBE_CLIENT_ID=` and `YOUTUBE_CLIENT_SECRET=` and paste each value directly after its `=` sign (no quotes, no spaces).

Optional:

- `YOUTUBE_CHANNEL_ID=UC...` locks uploads to one channel. Recommended if your Google account has several channels. Find it in YouTube Studio → **Settings → Channel → Advanced settings**.
- `YOUTUBE_REDIRECT_URI=http://127.0.0.1:8085/oauth2callback` fixes the sign-in port (normally leave it empty; a free port is chosen).

Save and close. `.env.local` is ignored by Git. Check that it is recognised (values are masked):

```powershell
npm run creator -- doctor
```

## 6. Sign in

```powershell
npm run build
npm run creator -- youtube-login
```

Your browser opens Google's sign-in page.
- Choose the account that owns the channel. If it asks, pick the **channel/brand account**.
- If you see "Google hasn't verified this app", choose **Advanced → Go to creator-publisher (unsafe)**. This is your own app.
- Tick **both** permissions and continue.

The terminal then prints the channel name and ID. The login is stored encrypted for your Windows user at
`%LOCALAPPDATA%\creator-publisher\youtube-oauth.bin` (Windows DPAPI). It is not in the repository.

Check at any time:

```powershell
npm run creator -- youtube-channels
```

## 7. Upload (only after review and approval)

```powershell
npm run creator -- youtube-preview <content-id>
```

This prints the exact upload and an **approval code**. Nothing is uploaded. If everything is correct:

```powershell
npm run creator -- youtube-upload <content-id> --approve <code>
npm run creator -- youtube-status <content-id>
```

The approval code changes if the video, captions, title/description/tags, privacy, disclosure or channel change. A package can be uploaded only once: `content/projects/<id>/publish/youtube.json` records the upload. Commit that file.

## Making videos Public or scheduling them

At upload time, set `privacyStatus` in the package's `metadata.json` to `public`, `unlisted` or `private`. To schedule, use `private` plus `publishAt` with a time zone, e.g. `"publishAt": "2026-12-05T18:00:00+05:30"` (6 pm India time). The preview shows it clearly, and the approval code covers it.

For a video that is already uploaded:

```powershell
npm.cmd run creator -- youtube-visibility <content-id> --privacy public
npm.cmd run creator -- youtube-visibility <content-id> --publish-at 2026-12-05T18:00:00+05:30
```

Each command first shows a preview and an approval code. Nothing changes until you run it again with `--approve <code>`. A video that is already public cannot be scheduled.

If PowerShell says "running scripts is disabled", use `npm.cmd` instead of `npm`.

## Important: uploads may be locked to Private

YouTube locks every video uploaded by an **unaudited** API project (created after 28 July 2020) to **Private**, even when Unlisted is requested.
The upload itself works; only the privacy is restricted. `youtube-upload` and `youtube-status` will say so.

To lift it, apply for an API compliance audit:
<https://support.google.com/youtube/contact/yt_api_form>

Until the audit passes you can still watch the private video in YouTube Studio, check the captions and disclosure, and share it privately with specific accounts.
Do **not** try to work around the lock by changing privacy in YouTube Studio for many videos: that defeats the review purpose and risks the project.

## Quota (free)

Default quota per project (Google's quota calculator and API revision history, checked 2026-12-05, D-060):

- **videos.insert (upload):** its own bucket, **100 uploads per day**, 1 per call (changed June 2026; before that an upload cost about 1,600 units).
- **search.list:** its own bucket, 100 calls per day.
- **Everything else** shares **10,000 units per day**:

| Call | Cost (units) |
| --- | --- |
| captions.insert | 400 |
| thumbnails.set | 50 |
| videos.update | 50 |
| videos.list / channels.list | 1 each |
| captions.list | 50 |

So captions (400 each) are now the limit: about 20–24 uploads with an SRT track per day, or many more if the SRT upload is skipped. Since 2026-11-02, uploads from unaudited projects are no longer locked to private, so the audit section above applies only to older uploads. Check usage in **APIs & Services → YouTube Data API v3 → Quotas**.

## Revoking access

```powershell
npm run creator -- youtube-logout
```

Then remove `creator-publisher` at <https://myaccount.google.com/permissions>. To retire the client completely, delete it under **Credentials**.

## Troubleshooting

| Message | Meaning / fix |
| --- | --- |
| `YouTube OAuth client is not configured` | Step 5 not done, or `.env.local` not saved. |
| `Not signed in` | Run `youtube-login`. |
| `login has expired or was revoked` | Testing mode 7-day expiry, or access removed. Run `youtube-login`. |
| `access_denied` / `Error 403: access_denied` | Your account is not listed as a test user (step 3.4). |
| `Sign-in did not grant ...` | You unticked a permission. Run `youtube-login` again and allow both. |
| `quotaExceeded` | Daily quota used. Wait until midnight Pacific Time. |
| `uploadLimitExceeded` | Channel's daily upload limit. Try tomorrow. |
| Requested unlisted, got private | Unaudited project lock, see above. |
