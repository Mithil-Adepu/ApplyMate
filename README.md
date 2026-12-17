# ApplyMate

Fill recurring job application questions from a profile you keep in desktop Chrome. Open the application, click **Fill this page**, and review the results beside the form. You choose when to attach your résumé, continue to the next page, and submit.

**Beta · Chrome 120+ · No server, subscription, or API key required**

[Download ApplyMate for Chrome](https://github.com/Mithil-Adepu/ApplyMate/archive/refs/heads/main.zip) · [Install](#install-in-chrome) · [Features](#features) · [Troubleshooting](#troubleshooting)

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

## Fill an application

Open the employer’s HTTPS application directly and sign in if needed. Only use ApplyMate on trusted sites. **A website can collect entries or upload files before you click Submit.**

1. Click the ApplyMate toolbar icon on the application tab, then **Fill this page**.
2. Check the side panel. **Filled** means the field accepted the value during the scan. **Existing** means the extension detected a previous entry. Use **Locate** to jump to a field and check it on the page.
3. Review selections and complete any unanswered questions. For example, if a form asks “Why this role?”, write a tailored response in the panel and click **Use once**. For a reusable answer, **Save answer** stores it for future matches. Saving alone does not insert the answer.
4. Click **Attach résumé** separately. Check the filename and destination in the confirmation, then verify that the website received the PDF.
5. Click the site’s **Next** button yourself. Repeat **Fill this page** on each new step or after new fields appear. Review the whole application before submitting it yourself.

## Features

| Feature | How it works |
| --- | --- |
| Profile matching | Reads labels, accessible names, placeholders and other hints. Common variants like “Given name” and “First name” map to the same profile entry. |
| Saved answers | Matches the question after normalizing case, spacing and punctuation. Saved answers take priority over profile matches. Different wording may require another entry. |
| Form controls | Supports common text, email, phone, URL, number, month and multiline inputs. Tries to match dropdowns, some searchable lists and radio options by their visible text. Check every selection. |
| Review panel | Lists results and flags missing values, repeated fields, ambiguous choices and validation problems. Corrections made directly on the website do not update your profile. |
| Workday support | Recognizes some Workday field identifiers, custom list options and separate month/year employment controls. Additional jobs, schools and complex widgets may need manual entry. |
| PDF import and attachment | Uses bundled PDF.js to read contact suggestions locally. The saved PDF is only offered for attachment through a separate action. |
| Optional local drafting | On compatible Chrome installations, **Draft locally** can suggest a response for some unanswered text questions using the question and selected education, experience, skills, project and bio fields. Review facts and wording before clicking **Use once**. |

Chrome’s built-in LanguageModel API depends on browser version, hardware and model availability. Chrome may request a model download of several GB. Ordinary autofill and saved answers work without AI.

### Current limits

- Designed for English labels and one education and employment record. The extension scans the current page. Embedded forms, custom widgets and conditional sections may be missed.
- Google Forms, Microsoft Forms, Greenhouse and other sites may work through standard controls. Live compatibility across these platforms and Workday is unverified.
- Account creation, sign-in, CAPTCHA, OTP, checkboxes, navigation and submission are manual. ApplyMate tries to skip sensitive questions and declarations. Review every field because label detection can make mistakes.

## Privacy and permissions

Profile details, saved answers and the PDF are stored in the current Chrome profile using local extension storage without added encryption. Use separate Chrome profiles on shared computers. Never save passwords, verification codes or government IDs. To erase saved data, open **My profile → Clear profile** and confirm. This cannot remove information already sent to a website.

| Chrome permission | Purpose |
| --- | --- |
| `activeTab` | Get temporary access when you click the extension on a tab. |
| `scripting` | Read and fill the current form when requested. |
| `storage` | Keep your profile, PDF and answers locally. |
| `sidePanel` | Show controls and review results next to the application. |

## Troubleshooting

| Problem | What to try |
| --- | --- |
| Chrome says the manifest is missing | Extract the ZIP first. Select the inner `extension` folder that contains `manifest.json`. |
| No Load unpacked button | Enable Developer mode. Managed browsers may restrict extension installation. |
| No fields found or access denied | Open the form directly in an HTTPS tab. Close the side panel, click the toolbar icon on that tab and try again. |
| The page changed or a selection disappeared | Wait for the page to finish loading, rescan and check the site’s actual values. Complete unsupported controls manually. |
| No résumé button | Choose a PDF, save your profile and reopen the panel. If the site uses a custom upload widget, upload manually. |
| No local draft option | Check [Chrome’s Prompt API requirements](https://developer.chrome.com/docs/ai/prompt-api). You can still type or reuse an answer. |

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
- [engine.ts](engine.ts) matches labels and interacts with form controls.
- [extension/](extension/) contains the manifest, browser UI, service worker and built scripts. Run the build after source changes and commit the updated output so the GitHub download stays installable.

The [test harness](test.mjs) exercises the compiled UI against local mock forms with simulated Chrome extension APIs. It covers profile persistence, PDF contact extraction, filling, selections, date controls, file selection and password-page handling. Real extension permissions, live sites and on-device AI require separate browser checks.

When reporting an issue, include the platform, field label, expected behavior and actual result. Remove personal data, private application links and résumés from public reports.
