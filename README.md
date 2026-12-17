# ApplyMate

Fill recurring job application questions from a profile you keep in desktop Chrome. Open the application, click **Fill this page**, and review the results beside the form. You choose when to attach your résumé, continue to the next page, and submit.

**0.4.0 beta · Chrome 120+ · Local by default · Optional shared Gemini**

[Download ApplyMate for Chrome](https://github.com/Mithil-Adepu/ApplyMate/archive/refs/heads/main.zip) · [Install](#install-in-chrome) · [Features](#features) · [Troubleshooting](#troubleshooting)

## Shared Gemini for friends

One owner can [deploy the Cloudflare Worker and generate private invites](server/README.md). Each friend installs ApplyMate, chooses **My profile → Answer intelligence → Shared Gemini**, pastes their invite, accepts the data sharing notice, clicks **Connect invite** and saves their profile. No personal Gemini keys are needed for members.

Local matching runs first. Up to eight eligible unanswered questions are grouped per request. The panel labels Gemini drafts for review. A failed request or rate limit switches the remaining drafts to the bundled local model. Use **Disconnect** to return to local mode.

## Install in Chrome

1. Click **Download ApplyMate for Chrome** above, or choose **Code → Download ZIP** on GitHub.
2. Extract the ZIP into a folder you can keep. Chrome loads the extension from that folder.
3. Enter `chrome://extensions` in Chrome’s address bar. Turn on **Developer mode** in the top right.
4. Click **Load unpacked**. Inside the extracted `ApplyMate-main` folder, select **`extension`**. You should see [manifest.json](extension/manifest.json) directly inside the folder you select.
5. Click Chrome’s puzzle-piece icon and pin **ApplyMate**. Click its toolbar icon to open the side panel.

The repository includes the built extension. You can share this README with friends. Each person installs their own copy and creates their own profile.

## Set up your profile

1. In the side panel, click **My profile**.
2. Optionally choose a text-based PDF résumé up to 5 MB. Check any suggested email, phone, GitHub and LinkedIn details. Scanned images may have no extractable text.
3. Enter your contact details, address, education, most recent job, skills, projects and a short introduction. Use `YYYY-MM` for employment dates. Leave fields blank if you prefer to answer manually.
4. Under **Saved answers**, optionally add questions you see often and your approved answers. Only save answers that apply across employers.
5. Click **Save profile**. Reopen **My profile** any time to edit your details, change your PDF or delete an answer. Save again after editing.

## Enable automatic answers

**Semantic search is included in the download.** It works offline after extraction. Saved questions and a set of common profile questions are embedded by MiniLM inside the side panel. The extension compares each unknown question with those vectors. It suggests a match when cosine similarity reaches 0.65 and beats the nearest different answer by more than 0.045. The displayed percentage measures similarity only. Check meaning, negation, currencies and units before using any answer.

**A local language model is included.** New profiles use SmolLM2 automatically, with no API key, account, separate model download or Ollama installation. The full extension takes about 168 MiB on disk. To change writers, open **My profile → Answer intelligence**. Fill out your skills, projects, experience and achievements first.

- **Built in · SmolLM2** runs a compact 135M-parameter model in a browser worker on your CPU. For best results, write short first-person project and achievement examples. The writer can reuse a relevant sentence and generate a continuation. Weak or unsupported output can be discarded. This small model can give generic answers or make mistakes. Always review drafts.
- **Chrome built-in AI** uses Chrome’s on-device model. Click **Connect or download model** and save. When Chrome reports that its model is unavailable, ApplyMate uses the bundled writer. Chrome may need several GB and compatible hardware. [Check Chrome requirements](https://developer.chrome.com/docs/ai/prompt-api).
- **Ollama** works with a separately installed local model. Install [Ollama](https://ollama.com/download), start it and run `ollama pull qwen2.5:3b` in a terminal. Choose Ollama, enter the installed model name, click **Connect or download model**, allow access to 127.0.0.1 and save. The button checks installed Ollama models. If you see a 403, set `OLLAMA_ORIGINS` to your exact `chrome-extension://<extension-id>` origin from `chrome://extensions` and restart Ollama. Keep the service bound to loopback and use a local model.
- **Off** keeps rule matching and MiniLM enabled and disables generation. Both continue working if the configured writer is unavailable.

No chat prompts are required. Each eligible unanswered question gets a draft automatically when a writer is ready. The writer receives the question, job title and detected job description excerpt, plus selected profile facts such as projects, skills, degrees and responsibilities. It may make mistakes. It can also decline when information is missing. Drafts over detected length limits are discarded.

## Fill an application

Open the employer’s HTTPS application directly and sign in if needed. Only use ApplyMate on trusted sites. **A website can collect entries or upload files before you click Submit.**

1. Click the ApplyMate toolbar icon on the application tab, then **Fill this page**. If you are registering, supported forms can receive your name, email and phone. Use the browser password manager and approve account creation yourself. Complete any captcha, OTP, email verification or other identity checks in the site. **Resume after I verify** watches for supported password, OTP or challenge widgets to disappear and the next form to stabilize. It only runs while the panel is open on the same active tab and origin for up to ten minutes. If verification changes domains or tabs, return to the form and click the icon again.
2. Check the side panel. **Filled** means the field accepted the value during the scan. **Existing** means the extension detected a previous entry. Use **Locate** to jump to a field and check it on the page.
3. Review selections and complete any unanswered questions. For example, if a form asks “Why this role?”, write a tailored response in the panel and click **Use once**. For a reusable answer, **Save answer** stores it for future matches. Saving alone does not insert the answer. Review the suggested answers in the panel, then click **Insert all reviewed answers** to insert every nonempty suggestion together. Clear any you want to skip first.
4. Click **Attach résumé** separately. Check the filename and destination in the confirmation, then verify that the website received the PDF.
5. Click the site’s **Next** button yourself. Enable **Fill new steps on this site** to rescan automatically when the form changes on the same origin and active tab, or repeat **Fill this page** on each step. Wait for drafts before navigating. Review the whole application before submitting it yourself.

6. Click **Track this application** on a job page to record its title, date and a fingerprint of the job URL locally. Under **Applications**, change Draft to Applied, Interview, Offer, Rejected or Withdrawn. Tracking is manual. A repeat visit to a tracked URL shows a warning when scanned. Shared form URLs and changing job URLs can cause false or missed duplicates.

## Workday · Fill to review

1. Open the employer’s application on a `myworkdayjobs.com` site, complete sign-in, and reach **My Information** or another supported application step.
2. In **My profile**, save your work and education history in the order you want it entered. Include employment dates, whether each job is current, and years of attendance. Check any existing rows imported by the employer first.
3. Click **Workday · Fill to review** if you want ApplyMate to click **Save and Continue** on completed pages. This can save draft data to the employer immediately. Use **Fill this page** for a single page without navigation.
4. The guided flow recognizes English information, experience, application questions and disclosure steps. On supported layouts it adds missing job and school rows, fills indexed records, and checks for incomplete fields and validation errors before moving on. It pauses on unfamiliar pages, ambiguous controls, requested uploads, manual questions and drafts. Make corrections, approve answers or attach your résumé, then click **Workday · Fill to review** again.
5. At Review, inspect the employer’s summary and submit yourself. **Stop Workday** ends the sequence after the current operation.

The automated test uses a local Workday-style form with multiple employers and schools, a validation failure, resumption and a Review step. Employer layouts, button labels, question sets and sign-in methods vary. Live employer flows have not been verified.

## Features

| Feature | How it works |
| --- | --- |
| Profile matching | Reads labels, accessible names, placeholders and other hints. Common variants like “Given name” and “First name” map to the same profile entry. |
| Saved answers | Matches the question after normalizing case, spacing and punctuation. Saved answers take priority over profile matches. Similar wording can produce a MiniLM suggestion for review. |
| Form controls | Supports common text, email, phone, URL, number, month and multiline inputs. Tries to match dropdowns, some searchable lists and radio options by their visible text. For Skills, Technical skills, Programming languages, Frameworks and Preferred locations checkbox groups, save a comma-separated answer with the exact group heading and option labels. Check every selection. |
| Review panel | Lists results and flags missing values, repeated fields, ambiguous choices and validation problems. Corrections made directly on the website do not update your profile. |
| Workday support | Recognizes some Workday field identifiers, custom list options and separate month/year employment controls. Use **Additional history** to add employers and schools in display order. Expand all matching rows first when using single-page fill. The extension recognizes indexed groups on some forms. Check dates and complete any unsupported widgets. |
| PDF import and attachment | Uses bundled PDF.js to read contact suggestions locally. The saved PDF is only offered for attachment through a separate action. |
| Local drafting | Shared Gemini, bundled SmolLM2, Chrome AI or Ollama drafts suggestions for review. Only exact matches are filled without reviewing the suggestion first. |
| Application preferences | Store notice period, availability, preferred location, relocation, years of experience, school percentages and backlogs. |

### Current limits

- Designed for English labels. The extension scans the current page. Embedded forms, custom widgets and conditional sections may be missed.
- Google Forms, Microsoft Forms, Greenhouse and other sites may work through standard controls. Live compatibility across these platforms and Workday is unverified.
- Passwords, approving account creation, sign-in challenges, CAPTCHA, OTP, legal consent and final submission remain manual. ApplyMate tries to skip sensitive questions and declarations. Review every field because label detection can make mistakes.

## Privacy and permissions

Profile details, tracker entries, saved answers and the PDF are stored in the current Chrome profile using local extension storage without added encryption. Use separate Chrome profiles on shared computers. Never save passwords, verification codes or government IDs. To erase saved data, open **My profile → Clear profile** and confirm. This cannot remove information already sent to a website.

| Chrome permission | Purpose |
| --- | --- |
| `activeTab` | Get temporary access when you click the extension on a tab. |
| `scripting` | Read and fill the current form when requested. |
| `storage` | Keep your profile, PDF and answers locally. |
| `sidePanel` | Show controls and review results next to the application. |

The optional Ollama permission allows HTTP access to 127.0.0.1. ApplyMate targets port 11434. Local mode works without a server. Shared Gemini requests optional HTTPS access to the specific workers.dev hostname in your invite. The code is saved in local Chrome storage. Only connect to a trusted host. Selected professional profile fields, unanswered questions and a job excerpt go to the Worker and Google. The PDF, saved answers, tracker and dedicated contact fields stay out of this request. Free text may still contain personal details. Google may use free-tier requests to improve products. See the [privacy and deployment notes](server/README.md). The extension bundles ONNX Runtime and enables local WebAssembly for inference.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| Chrome says the manifest is missing | Extract the ZIP first. Select the inner `extension` folder that contains `manifest.json`. |
| No Load unpacked button | Enable Developer mode. Managed browsers may restrict extension installation. |
| No fields found or access denied | Open the form directly in an HTTPS tab. Close the side panel, click the toolbar icon on that tab and try again. |
| The page changed or a selection disappeared | Wait for the page to finish loading, rescan and check the site’s actual values. Complete unsupported controls manually. |
| No résumé button | Choose a PDF, save your profile and reopen the panel. If the site uses a custom upload widget, upload manually. |
| No local draft option | Choose Built in · SmolLM2 under My profile and save. Check your project details and allow time for local inference. You can still type or reuse an answer. |

### Update an unpacked installation

Updates are manual. Extract a fresh download, replace the files in the **same** installed `extension` directory, then click **Reload** on ApplyMate at `chrome://extensions`. Refresh open application tabs after saving any unfinished work. Uninstalling the extension can erase your profile.

## Development

Use Node.js 24 and npm. The test harness expects Chromium at `/usr/bin/chromium` on Linux.

```sh
git clone https://github.com/Mithil-Adepu/ApplyMate.git
cd ApplyMate
npm ci
npm run build
npm test
```

- [profile.ts](profile.ts) manages profile editing, local PDF extraction and answer storage.
- [panel.ts](panel.ts) handles the side panel, tab access, review and optional drafts.
- [semantic.ts](semantic.ts) implements WordPiece tokenization, normalized mean pooling and cosine retrieval. [ai.ts](ai.ts) manages local generation. [tracker.ts](tracker.ts) handles application history.
- [engine.ts](engine.ts) matches labels and interacts with form controls.
- [extension/](extension/) contains the manifest, browser UI, service worker and built scripts. Run the build after source changes and commit the updated output so the GitHub download stays installable.

The [test harness](test.mjs) exercises the compiled UI against local mock forms with simulated Chrome extension APIs. It covers profile persistence, PDF contact extraction, filling, selections, date controls, file selection and password-page handling. Real extension permissions, live sites and the optional Chrome AI provider need separate checks.

When reporting an issue, include the platform, field label, expected behavior and actual result. Remove personal data, private application links and résumés from public reports.


The test suite also runs the bundled MiniLM model, checks a simulated Ollama endpoint, verifies repeated job fields and checks registration, verification pauses, resumption and batch insertion.

### Model and runtime credits

The distribution includes [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2), a quantized ONNX conversion of [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), and its vocabulary under [Apache 2.0](extension/PDFJS-LICENSE.txt). The model is stored as `extension/minilm.onnx` (SHA-256 `afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1`). See [ONNX Runtime license](extension/ORT-LICENSE.txt), [third-party notices](extension/ORT-NOTICES.txt) and [PDF.js license](extension/PDFJS-LICENSE.txt).


[writer.ts](writer.ts) runs the [HuggingFaceTB SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) INT8 ONNX model using the bundled tokenizer and ONNX Runtime. The three binary chunks writer-aa through writer-ac together reproduce the original model (SHA-256 `a7c33f9ef85d06734cc9d1f943f7e2ba57c77e769df727f4d3e217d9f672b0cc`). Model weights and Hugging Face tokenizers use [Apache 2.0](extension/TOKENIZERS-LICENSE.txt). The browser tests run actual local model inference with synthetic profile details. [workday.ts](workday.ts) handles step detection, history expansion, validation checks and navigation.
