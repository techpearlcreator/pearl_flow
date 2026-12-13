# Pearlflow v1.1.0 — Complete User Guide

Pearlflow is a free, **100% offline** desktop voice dictation and note-taking studio for Windows 10/11 powered by local quantized (`q8`) ONNX Whisper models—no API keys, subscriptions, or cloud audio uploads required.

---

## 1. First-Time Setup (2 Minutes)

1. **Install Pearlflow**
   - Download `Pearlflow-Setup-1.1.0.exe` (~241 MB NSIS installer with Start Menu & Desktop shortcuts) or `Pearlflow-1.1.0.exe` (~933 MB standalone portable) from the [Pearlflow Website](https://techpearlcreator.github.io/pearl_flow/#download) or GitHub Releases.
   - Launch Pearlflow after installation.
2. **Download an Offline Whisper Model (One-Time)**
   - Open **Settings → Offline Whisper Engine** inside Pearlflow.
   - Click **Download Model** for the default **Whisper Base (English, ~75 MB)**, or choose **Whisper Small (English, ~245 MB)** for best accuracy.
   - If you plan to use **Tamil / Tanglish → English**, choose `Tamil / Tanglish → English (Offline)` in **Language**—Pearlflow automatically switches to a multilingual model (`Whisper Small Multilingual, ~250 MB` recommended).
   - Once downloaded into `%APPDATA%\Pearlflow\models`, Pearlflow runs completely offline.
3. **Dictate Anywhere**
   - Click inside any Windows app (Antigravity, VS Code, Gmail, Slack, WhatsApp Desktop, Word, Chrome, Terminal).
   - **Hold `Right Alt`**, speak naturally, and **release `Right Alt`**.
   - Pearlflow formats your speech and **auto-pastes** cleanly into your cursor, then restores your previous clipboard.

---

## 2. Shortcuts, Trigger Modes & Floating Capsule

### Global Hotkeys (`Settings → Keyboard Shortcut & Trigger`)
- **`Right Alt` (Default, Recommended)**: Never conflicts with typing Spacebar or IDE shortcuts.
- **`Ctrl / Cmd + Shift + D`**, **`F8`**, **`Ctrl + Space`**, **`Ctrl / Cmd + Shift + Space`**, **`Alt + Space`**, **`Spacebar`**, or **Record Custom Shortcut**.

### Trigger Modes
| Mode | How It Works | Best For |
| :--- | :--- | :--- |
| **Hold + 2×Tap** *(Default)* | Hold key to dictate a short reply & release to paste; **double-tap** rapidly to lock hands-free recording (`Esc` cancels, tap once to stop). | Quick chat messages + long paragraphs |
| **Hold Only** | Records only while the hotkey is physically held down. | Rapid push-to-talk bursts |
| **Toggle** | Press once to start, press again to stop and paste. | Hands-free dictation without holding keys |

### Non-Stealing Floating Capsule & System Tray
- **Top-Center 3-Icon Capsule**: Stays visible without stealing keyboard focus from your editor or browser (`Dictate`, `Cycle Tone`, `Note Taker`).
- **Right-Click Capsule / Tray**: Hide or show the capsule anytime, open Studio, or quit Pearlflow. Toggle **Keep floating pill always on top** in Settings if you only want it visible while recording.
- **Exact Live Stream Bubble**: Multi-line pill expands while you talk to display exact live heard words (`committed` + live words) before pasting.

---

## 3. Active-App Auto-Tone & Smart Formatting

When **Auto-detect active app & smart tone** is enabled, Pearlflow reads the active window title/process name and switches tone automatically:
- **Email (`Gmail`, `Outlook`)**: Clean greeting/sign-off paragraph spacing and email structure.
- **Chat (`Slack`, `Discord`, `WhatsApp`, `Teams`)**: Casual crisp sentences without stiff punctuation.
- **Code (`Windows Terminal`, `PowerShell`, `VS Code`, `Cursor`)**: Developer casing support (`camel case`, `snake case`, punctuation symbols).
- **Clean (`Antigravity`, Docs, Browsers)**: Balanced, natural prose with filler removal and smart self-correction rewrites.

### Automation Toggles
- **Remove verbal fillers**: Locally strips hesitation fillers (`um`, `uh`, `you know`).
- **Smart offline self-correction rewrite**: Automatically resolves spoken corrections (e.g., *"Tuesday, actually Thursday"*, *"wait no"*, *"scratch that"*).
- **Auto-paste into focused external app**: Backs up your existing clipboard, injects dictated text cleanly via paste, then restores your previous clipboard.

---

## 4. Offline Whisper Models & Live Preview Modes

| Model ID | Size | Speed & Accuracy | Best Use |
| :--- | :--- | :--- | :--- |
| `Whisper Tiny (.en)` | ~40 MB | Fastest | Older laptops & quick notes |
| `Whisper Base (.en)` | ~75 MB | **Balanced (Default)** | Everyday English dictation |
| `Whisper Small (.en)` | ~245 MB | **Best Accuracy** | Technical vocabulary & varied accents |
| `Whisper Tiny / Base / Small (Multilingual)` | ~42–250 MB | 90+ Languages | Tamil / Tanglish → English & non-English speech |

- **Exact Live (Default, `Dual-Engine Off`)**: Uses your selected model for live preview so the words in the capsule match the final pasted output.
- **Ultra-Fast Tiny Live Preview (`Dual-Engine On`)**: Streams faster Tiny drafts while speaking, then refines on pause/stop using your primary model.

---

## 5. Tamil / Tanglish → English (Offline)

Designed especially for Tamil and Tanglish speakers writing notes, assignments, messages, or prompts in English:
1. Open **Settings → Transcription Language** and select **`Tamil / Tanglish → English (Offline)`** (`ta-IN`).
2. Pearlflow automatically ensures a multilingual ONNX model is selected (`Whisper Small Multilingual` recommended for best accuracy).
3. Hold **`Right Alt`** and speak naturally in Tamil or mixed Tanglish—Whisper translates speech directly to English offline, and `normalizeTanglishArtifacts` tidies common phrasing.
4. **Bilingual Notes**: In **Note Taker** (or Settings), enable **Bilingual: On** (`bilingualNotes`) to save the clean English translation **together with your original spoken Tamil/Tanglish line** underneath each segment.

---

## 6. Offline Note Taker (`You / Other` Speaker Split)

- Open **Note Taker** in the sidebar (or click the **Note** icon on the floating capsule).
- Choose **Mic** (solo study/voice notes) or **Mic + System** (captures both meeting audio from speakers and your microphone—completely **bot-free**).
- Live clauses stream with timestamps (`[00:12]`) and **You / Other** speaker labels.
- On stop, Pearlflow automatically generates a local summary (**Key Points**, **Action Items**, **Decisions**) and lets you export clean **Markdown (`.md`)**.

---

## 7. Spoken Commands, Custom Dictionary & Snippets

Say these commands naturally inline while dictating:

| Say Out Loud | Result |
| :--- | :--- |
| `"next line"` / `"move to next line"` | Moves text onto a new line |
| `"new paragraph"` / `"next paragraph"` | Inserts a blank-line paragraph break |
| `"comma"` | Inserts `,` |
| `"period"` / `"full stop"` | Inserts `.` |
| `"question mark"` | Inserts `?` |
| `"exclamation mark"` | Inserts `!` |
| `"colon"` / `"semicolon"` | Inserts `:` or `;` |
| `"bullet point"` | Starts a `•` bullet line |
| `"scratch that"` / `"undo last"` | Removes the last spoken phrase |

- **Custom Dictionary**: Add domain names, project terms, or acronyms (`Pearlflow`, `PostgreSQL`, `FastAPI`, `Next.js`). Pearlflow both biases Whisper decoding (`initialPrompt`) and applies phonetic matching.
- **Voice Snippets**: Say a short trigger phrase (e.g., `"insert availability"`) to expand a full multi-line template instantly.
- **Backup & Restore**: Export or import your preferences, dictionary, snippets, and history anytime via **Settings** JSON backup.

---

## 8. Troubleshooting & Privacy

- **Hold hotkey doesn't paste into an admin app**: Run Pearlflow at the same privilege level as elevated apps, or enable **Auto-copy formatted text on stop** to paste manually with `Ctrl + V`.
- **Voice starts clipping at the beginning**: Keep **Warm Mic** enabled in Settings so your audio buffer stays active with zero cold-start delay.
- **Background fan/room noise**: Enable **Noise Suppression** in Settings, and keep **Whisper Base** or **Small** selected rather than Tiny.
- **Need to verify privacy?** Once your chosen Whisper ONNX model is cached locally, turn off Wi-Fi—Pearlflow continues dictating, translating Tamil/Tanglish, and summarizing notes offline.
