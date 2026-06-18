# JobDocket // AI-Powered Job Search Command Center

**JobDocket** is a premium, local-first dashboard designed to organize your job search, manage multiple resume profiles, schedule interviews, and auto-generate AI preparation sheets. It comes with a companion **Chrome Scraper Extension** to import job details from popular platforms (LinkedIn, Naukri, Indeed, Apna, etc.) with a single click.

---

## 🚀 Key Features

* **Kanban Board Workspace**: Drag-and-drop applications across stages (*Applied*, *Interviewing*, *Offer*, *Closed*).
* **Multiple Resume Profiles**: Create and switch between tailored resumes (e.g. *Frontend Developer*, *Data Analyst*). Active profile snapshots are automatically attached to new job applications.
* **Chronological Interview Timeline**: Track upcoming and past interviews with auto-calculated relative countdowns (e.g., *⚡ Today*, *In 2 days*).
* **AI Interview Prep & Mock Practice**: Integrates with the Gemini API to generate tailored interview prep battle-cards and practice questions based on the job description and your active resume.
* **Data Portability**: Full data export (CSV for spreadsheets, JSON for backups) and recovery (JSON restoration).
* **One-Click Browser Scraper**: A robust Chrome extension that extracts job titles, companies, locations, salary packages, and descriptions from major job boards automatically.

---

## 🛠️ Architecture

* **Local-First & Private**: No servers or accounts needed. All application state is stored locally inside your browser's `localStorage` for 100% data ownership.
* **Tech Stack**: Built using premium vanilla CSS, HTML, and modular Javascript, featuring high-contrast themes and glassmorphism styling.
* **Icons**: Powered dynamically by Lucide Icons.

---

## 📥 How to Run Locally

### 1. Launch the Application Server
Run a local web server inside the directory (e.g., using Python):
```bash
python -m http.server 8080
```
Open **[http://localhost:8080](http://localhost:8080)** in your browser.

### 2. Load the Chrome Scraper Extension
1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (toggle switch in the top-right corner).
3. Click **Load unpacked** in the top-left corner.
4. Select the `extension` folder located inside the `jobdocket` project directory.
5. The **JobDocket Scraper** logo will appear in your extensions toolbar!

---

## ⚙️ API Configuration

1. Click **API settings** in the left sidebar navigation of the dashboard.
2. Enter your **Gemini API Key** to enable AI Battle-Cards and Mock Interview generators.
3. If you do not have an API Key, toggle **Mock Mode** on to test the application features using simulated local AI responses.

---

*Built with Antigravity AI.*
