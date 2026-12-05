# Pictures for videos — setup (D-061)

Every scene can show a picture behind the text, moving slowly with zoom and pan. There are two free sources:

| Source | Used for | Cost | Licence |
|---|---|---|---|
| **Pixabay** real photos | Real things, such as animals, places and objects, so facts look accurate | Free API key | Pixabay Content License: commercial use allowed, no credit needed. Do not use pictures of recognisable people or brands as if they endorse us. |
| **Cloudflare Workers AI** with FLUX.1-schnell | Ideas with no real photo, such as "a brain lifting weights" | Free plan: 10,000 "neurons" a day, which by our estimate is a few hundred pictures. It stops at the limit and **never charges** unless you upgrade yourself. | The model is Apache-2.0. The picture is ours. It is marked as AI in the rights manifest and in YouTube's "altered content" setting. |

## 1. Pixabay key (about 3 minutes)

1. Open https://pixabay.com/accounts/register/ and create a free account. You can use "Continue with Google".
2. After you sign in, open https://pixabay.com/api/docs/
3. Scroll to **Parameters**. Your key appears after `key (required)`, shown as a long code like `12345678-abc...`.
4. Open the project folder in VS Code and open the file `.env.local`.
5. Add this line, pasting your key after the `=` sign:
   `PIXABAY_API_KEY=`
6. Save the file.

## 2. Cloudflare AI (about 5 minutes)

1. Open https://dash.cloudflare.com/sign-up and create a free account. **Do not** add a payment card. It is not needed.
2. After you sign in, click **AI** in the left menu, then click **Workers AI**.
3. Click **Use REST API**.
4. Copy the **Account ID** (32 letters and numbers). In `.env.local` add:
   `CLOUDFLARE_ACCOUNT_ID=` followed by the ID.
5. On the same page, click **Create a Workers AI API Token**, then **Create API Token**. Copy the token. Cloudflare shows it only once.
6. In `.env.local` add:
   `CLOUDFLARE_API_TOKEN=` followed by the token.
7. Save the file.

## 3. Hugging Face (about 5 minutes): natural Hindi/Telugu voice and free AI video clips (D-066)

1. Open https://huggingface.co/join and create a free account. **Do not** add a payment card. Confirm your email (open the mail from Hugging Face and click the link).
2. Open https://huggingface.co/ai4bharat/indic-parler-tts and click **Agree and access repository** (the voice model; free, Apache-2.0 licence).
3. Open https://huggingface.co/settings/tokens, click **Create new token**, choose **Read**, name it `creator-laptop`, and click **Create token**. Copy it (it starts with `hf_`).
4. In `.env.local` add:
   `HF_TOKEN=` followed by the token.
5. Save the file.

Free limits: the voice runs on your laptop (no limit). AI video clips use Hugging Face's free "ZeroGPU" time, about 5 GPU-minutes a day (roughly 2–5 short clips); when it runs out, the pipeline uses moving AI pictures instead.

Never paste these keys into the chat, a screenshot or Git. `.env.local` is git-ignored.

Check that it worked (shows only "set (hidden)"):

```powershell
npm.cmd run creator -- doctor
```

## How a storyboard asks for a picture

In `storyboard.json`, add `image` to a scene:

```json
{ "id": "hook", "image": { "source": "pixabay", "query": "octopus", "pick": 0 } }
{ "id": "idea", "image": { "source": "ai", "prompt": "a red octopus swimming over a coral reef, underwater photo style" } }
```

- `pick` chooses another search result (0 = first) if the first photo is not good.
- `build-short` downloads each picture once into `images/<scene>.jpg` and records its source and licence:
  - in `images/images.json`;
  - as an `img-<scene>` asset in `rights-manifest.json`.
- To fetch a new picture, change the query, pick or prompt, or delete the `.jpg`.
- If a picture changes after the owner's review, the review is reset automatically. The new video must be reviewed again.
- The `.jpg` files are git-ignored. `images.json` (sources and licences) is committed.

AI pictures can get details wrong, such as an animal with the wrong number of arms. Check them by eye. For facts about real animals or objects, prefer real photos.
