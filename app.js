// --- STATE MANAGEMENT ---
let state = {
    jobs: [],
    activeJobId: null,
    resumes: [], // Array of { id, name, content, isActive }
    settings: {
        apiKey: "",
        useMock: true
    }
};

function getActiveResumeContent() {
    const active = state.resumes.find(r => r.isActive);
    return active ? active.content : '';
}

// --- DOM ELEMENTS ---
const columns = {
    applied: document.getElementById('column-applied'),
    interviewing: document.getElementById('column-interviewing'),
    offer: document.getElementById('column-offer'),
    closed: document.getElementById('column-closed')
};

const counts = {
    applied: document.getElementById('count-applied'),
    interviewing: document.getElementById('count-interviewing'),
    offer: document.getElementById('count-offer'),
    closed: document.getElementById('count-closed')
};

// Modals
const addJobModal = document.getElementById('addJobModal');
const settingsModal = document.getElementById('settingsModal');
const resumeModal = document.getElementById('resumeModal');

// Detail Panel
const detailPanel = document.getElementById('detailPanel');
const panelBody = document.getElementById('panelBody');

// --- INIT & LOCAL STORAGE ---
function init() {
    loadState();
    registerEventListeners();
    updateApiStatusUI();
    updatePremiumStatusUI();
    renderBoard();
    dispatchStateUpdate();
}

function loadState() {
    const savedJobs = localStorage.getItem('jobdocket_jobs');
    const savedResumes = localStorage.getItem('jobdocket_resumes');
    const savedResumeLegacy = localStorage.getItem('jobdocket_resume');
    const savedSettings = localStorage.getItem('jobdocket_settings');

    if (savedJobs) state.jobs = JSON.parse(savedJobs);
    
    if (savedResumes) {
        state.resumes = JSON.parse(savedResumes);
    } else if (savedResumeLegacy && savedResumeLegacy.trim()) {
        // Migrate legacy resume string to a profile array
        state.resumes = [{
            id: 'legacy-default',
            name: 'Default Resume',
            content: savedResumeLegacy.trim(),
            isActive: true
        }];
        localStorage.setItem('jobdocket_resumes', JSON.stringify(state.resumes));
    } else {
        state.resumes = [];
    }

    if (savedSettings) state.settings = JSON.parse(savedSettings);
}

function saveState() {
    localStorage.setItem('jobdocket_jobs', JSON.stringify(state.jobs));
    localStorage.setItem('jobdocket_resumes', JSON.stringify(state.resumes));
    // Mirror active resume to legacy key for extension integration
    localStorage.setItem('jobdocket_resume', getActiveResumeContent());
    localStorage.setItem('jobdocket_settings', JSON.stringify(state.settings));
    dispatchStateUpdate();
}

function dispatchStateUpdate() {
    window.dispatchEvent(new CustomEvent('jobdocket_state_updated', {
        detail: {
            jobs: state.jobs.map(j => ({
                id: j.id,
                url: j.link,
                company: j.company,
                title: j.title,
                status: j.status
            })),
            checkoutUrl: state.settings.checkoutUrl || "https://purohit552.gumroad.com/l/jobdocket-premium"
        }
    }));
}

function updateApiStatusUI() {
    const indicator = document.getElementById('apiStatusIndicator');
    const text = document.getElementById('apiStatusText');

    if (state.settings.apiKey) {
        indicator.className = 'status-indicator active';
        text.textContent = 'API Connected';
    } else if (state.settings.useMock) {
        indicator.className = 'status-indicator mock';
        text.textContent = 'Demo Mode Active';
    } else {
        indicator.className = 'status-indicator offline';
        text.textContent = 'No API Key Set';
    }
}

function updatePremiumStatusUI() {
    const isPremium = localStorage.getItem("jobdocket_is_premium") === "true";
    const premiumBadge = document.getElementById('premiumHeaderBadge');
    
    if (premiumBadge) {
        if (isPremium) {
            premiumBadge.classList.remove('hidden');
        } else {
            premiumBadge.classList.add('hidden');
        }
    }
}

async function verifyLicenseKey(email, licenseKey, secretSalt = "jobdocket_secret_2026_salt") {
    try {
      const msgUint8 = new TextEncoder().encode(email.trim().toLowerCase() + secretSalt);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      
      const part = hex.substring(0, 16).toUpperCase();
      const expectedKey = `JD-${part.substring(0, 4)}-${part.substring(4, 8)}-${part.substring(8, 12)}-${part.substring(12, 16)}`;
      
      return licenseKey.trim().toUpperCase() === expectedKey;
    } catch (e) {
      console.error("Key verification error:", e);
      return false;
    }
}

function checkPremiumLimit(featureName = "advanced AI tools") {
    const isPremium = localStorage.getItem("jobdocket_is_premium") === "true";
    const battleCardsCount = state.jobs.filter(j => j.battleCard).length;
    
    if (!isPremium && battleCardsCount >= 3) {
        alert(`You've reached the free limit of 3 AI Battle-Cards. To generate unlimited Battle-Cards, Outreach templates, and ATS reviews, please activate your JobDocket Premium key in the API Settings modal!`);
        
        // Open settings modal automatically
        const settingsModal = document.getElementById('settingsModal');
        if (settingsModal) {
            document.getElementById('geminiApiKey').value = state.settings.apiKey || "";
            document.getElementById('useMockFallback').checked = state.settings.useMock;
            openModal(settingsModal);
        }
        return false;
    }
    return true;
}

// --- EVENT LISTENERS ---
function registerEventListeners() {
    // Open/Close Add Modal
    document.getElementById('btnOpenAddModal').addEventListener('click', () => openModal(addJobModal));
    document.getElementById('btnCloseAddModal').addEventListener('click', () => closeModal(addJobModal));
    document.getElementById('btnCancelAddModal').addEventListener('click', () => closeModal(addJobModal));

    // Open/Close Settings Modal
    document.getElementById('btnOpenSettings').addEventListener('click', () => {
        document.getElementById('geminiApiKey').value = state.settings.apiKey || "";
        document.getElementById('useMockFallback').checked = state.settings.useMock;
        document.getElementById('checkoutUrl').value = state.settings.checkoutUrl || "https://purohit552.gumroad.com/l/jobdocket-premium";
        openModal(settingsModal);
    });
    document.getElementById('btnCloseSettingsModal').addEventListener('click', () => closeModal(settingsModal));

    // Open Resume Profile Manager
    document.getElementById('btnOpenResume').addEventListener('click', () => {
        renderResumeProfilesList();
        openModal(resumeModal);
    });
    document.getElementById('btnCloseResumeModal').addEventListener('click', () => closeModal(resumeModal));

    // Close Detail Panel
    document.getElementById('btnClosePanel').addEventListener('click', closeDetailPanel);

    // Save Forms
    document.getElementById('addJobForm').addEventListener('submit', handleAddJob);
    document.getElementById('btnSaveSettings').addEventListener('click', handleSaveSettings);
    document.getElementById('btnDeleteJob').addEventListener('click', handleDeleteJob);

    // Resume Profile Sub-Form listeners
    document.getElementById('btnOpenAddProfileForm').addEventListener('click', handleOpenAddProfileForm);
    document.getElementById('btnCancelProfileForm').addEventListener('click', handleCancelProfileForm);
    document.getElementById('resumeProfileForm').addEventListener('submit', handleSaveResumeProfile);

    // Backup import / export listeners
    document.getElementById('btnExportJson').addEventListener('click', handleExportJson);
    document.getElementById('btnExportCsv').addEventListener('click', handleExportCsv);
    document.getElementById('backupFileInput').addEventListener('change', handleImportJson);

    // Search input
    document.getElementById('searchJobs').addEventListener('input', renderBoard);

    // Listen for extension imports / updates
    window.addEventListener('jobdocket_import', (e) => {
        loadState();
        renderBoard();
        const details = e.detail || {};
        const company = details.company || 'Unknown Company';
        const title = details.title || 'Job';
        if (details.updated) {
            showToast(`Updated status of ${title} at ${company} to ${details.status.toUpperCase()}!`);
            if (state.activeJobId === details.id) {
                openDetailPanel(details.id);
            }
        } else {
            showToast(`Imported ${title} at ${company}!`);
        }
    });

    // Sidebar View Toggles (Kanban vs Analytics vs Calendar)
    const btnDashboard = document.getElementById('navDashboard');
    const btnAnalytics = document.getElementById('navAnalytics');
    const btnCalendar = document.getElementById('navCalendar');
    
    const kanbanSection = document.querySelector('.kanban-board-container');
    const analyticsSection = document.getElementById('analyticsSection');
    const calendarSection = document.getElementById('calendarSection');

    function showSection(activeBtn, showSec) {
        [btnDashboard, btnAnalytics, btnCalendar].forEach(btn => {
            if (btn) btn.classList.remove('active');
        });
        if (activeBtn) activeBtn.classList.add('active');

        [kanbanSection, analyticsSection, calendarSection].forEach(sec => {
            if (sec) sec.classList.add('hidden');
        });
        if (showSec) showSec.classList.remove('hidden');
    }

    if (btnDashboard) {
        btnDashboard.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(btnDashboard, kanbanSection);
        });
    }

    if (btnAnalytics) {
        btnAnalytics.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(btnAnalytics, analyticsSection);
            renderAnalytics();
        });
    }

    if (btnCalendar) {
        btnCalendar.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(btnCalendar, calendarSection);
            renderInterviewTimeline();
        });
    }

    // Listen for premium synchronization changes
    window.addEventListener('jobdocket_premium_sync', () => {
        updatePremiumStatusUI();
    });

    // Listen to sync events from content script when jobs are updated externally
    window.addEventListener("jobdocket_state_externally_updated", () => {
        loadState();
        renderBoard();
    });

    // Handle Premium Activation Form Submission
    const activationForm = document.getElementById('activationForm');
    if (activationForm) {
        activationForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const emailInput = document.getElementById('premiumEmail');
            const keyInput = document.getElementById('premiumKey');
            const errDiv = document.getElementById('activationError');
            const successDiv = document.getElementById('activationSuccess');
            
            errDiv.classList.add('hidden');
            successDiv.classList.add('hidden');
            
            const email = emailInput.value.trim();
            const key = keyInput.value.trim();
            
            if (!email || !key) {
                errDiv.textContent = "Please fill in all fields.";
                errDiv.classList.remove('hidden');
                return;
            }
            
            const isValid = await verifyLicenseKey(email, key);
            if (isValid) {
                localStorage.setItem("jobdocket_is_premium", "true");
                updatePremiumStatusUI();
                successDiv.classList.remove('hidden');
                
                // Dispatch event to sync with the extension
                window.dispatchEvent(new CustomEvent("jobdocket_premium_activated", {
                    detail: { email, key }
                }));
            } else {
                errDiv.textContent = "Invalid license key for this email. Check your credentials.";
                errDiv.classList.remove('hidden');
            }
        });
    }
}

// --- MODAL UTILS ---
function openModal(modal) {
    modal.classList.add('open');
}

function closeModal(modal) {
    modal.classList.remove('open');
}

// --- CRUD OPERATIONS ---
function handleAddJob(e) {
    e.preventDefault();
    const newJob = {
        id: Date.now().toString(),
        title: document.getElementById('jobTitle').value,
        company: document.getElementById('jobCompany').value,
        location: document.getElementById('jobLocation').value || 'Remote / Unspecified',
        salary: document.getElementById('jobSalary').value || 'Not Disclosed',
        link: document.getElementById('jobLink').value || '',
        description: document.getElementById('jobDesc').value,
        status: 'applied',
        resumeSnapshot: getActiveResumeContent(),
        battleCard: null,
        dateAdded: new Date().toLocaleDateString('en-IN')
    };

    state.jobs.push(newJob);
    saveState();
    renderBoard();
    closeModal(addJobModal);
    e.target.reset();
}

function handleSaveSettings() {
    state.settings.apiKey = document.getElementById('geminiApiKey').value.trim();
    state.settings.useMock = document.getElementById('useMockFallback').checked;
    state.settings.checkoutUrl = document.getElementById('checkoutUrl').value.trim() || "https://purohit552.gumroad.com/l/jobdocket-premium";
    saveState();
    updateApiStatusUI();
    closeModal(settingsModal);
}

function handleSaveResume() {
    state.resume = document.getElementById('resumeText').value.trim();
    saveState();
    closeModal(resumeModal);
}

function handleDeleteJob() {
    if (!state.activeJobId) return;
    if (confirm("Are you sure you want to delete this application? This action cannot be undone.")) {
        state.jobs = state.jobs.filter(j => j.id !== state.activeJobId);
        saveState();
        closeDetailPanel();
        renderBoard();
    }
}

// --- DRAG & DROP LOGIC ---
let draggedCardId = null;

function dragStart(e) {
    draggedCardId = e.target.getAttribute('data-id');
    e.dataTransfer.setData('text/plain', draggedCardId);
    e.target.style.opacity = '0.4';
}

function dragEnd(e) {
    e.target.style.opacity = '1';
    // Clear styles of columns
    Object.values(columns).forEach(col => col.parentElement.classList.remove('drag-over'));
}

window.allowDrop = function(e) {
    e.preventDefault();
    const col = e.target.closest('.kanban-column');
    if (col) {
        col.classList.add('drag-over');
    }
}

window.drop = function(e) {
    e.preventDefault();
    const col = e.target.closest('.kanban-column');
    if (!col) return;

    col.classList.remove('drag-over');
    const status = col.getAttribute('data-status');
    const jobId = e.dataTransfer.getData('text/plain');

    const job = state.jobs.find(j => j.id === jobId);
    if (job && job.status !== status) {
        job.status = status;
        saveState();
        renderBoard();
        
        // If detail panel is open for this card, refresh the status highlight in panel
        if (state.activeJobId === jobId) {
            openDetailPanel(jobId);
        }
    }
}

function getInterviewBadgeHtml(job) {
    if (!job.interviewDate) return '';
    
    const now = new Date();
    const interviewDate = new Date(job.interviewDate);
    const diffTime = interviewDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    let text = '';
    let className = '';
    const dateStr = interviewDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    
    const isToday = now.toDateString() === interviewDate.toDateString();
    const tomorrow = new Date();
    tomorrow.setDate(now.getDate() + 1);
    const isTomorrow = tomorrow.toDateString() === interviewDate.toDateString();
    
    if (isToday) {
        text = '⚡ Today';
        className = 'badge-today';
    } else if (isTomorrow) {
        text = '⚡ Tomorrow';
        className = 'badge-tomorrow';
    } else if (diffTime > 0 && diffDays <= 7) {
        text = `📅 In ${diffDays} days`;
        className = 'badge-soon';
    } else if (diffTime > 0) {
        text = `📅 ${dateStr}`;
        className = 'badge-future';
    } else {
        text = `Passed (${dateStr})`;
        className = 'badge-passed';
    }
    
    return `<span class="interview-badge ${className}">${text}</span>`;
}

// --- RENDERING KANBAN BOARD ---
function renderBoard() {
    // Clear all columns
    Object.values(columns).forEach(col => col.innerHTML = '');
    
    const searchQuery = document.getElementById('searchJobs').value.toLowerCase().trim();
    const columnLists = { applied: [], interviewing: [], offer: [], closed: [] };

    // Group jobs by status with filter
    state.jobs.forEach(job => {
        const matchesSearch = job.title.toLowerCase().includes(searchQuery) || 
                              job.company.toLowerCase().includes(searchQuery);
        if (matchesSearch) {
            columnLists[job.status].push(job);
        }
    });

    // Render columns
    Object.keys(columnLists).forEach(status => {
        const list = columnLists[status];
        counts[status].textContent = list.length;
        
        list.forEach(job => {
            const card = document.createElement('div');
            card.className = 'job-card';
            card.setAttribute('draggable', 'true');
            card.setAttribute('data-id', job.id);
            
            card.addEventListener('dragstart', dragStart);
            card.addEventListener('dragend', dragEnd);
            card.addEventListener('click', () => openDetailPanel(job.id));

            card.innerHTML = `
                <div class="job-card-header">
                    <div>
                        <div class="job-card-title">${escapeHTML(job.title)}</div>
                        <div class="job-card-company">${escapeHTML(job.company)}</div>
                    </div>
                    ${job.battleCard ? `
                        <div class="ai-prep-indicator" title="Interview Battle-Card Generated!">
                            <i data-lucide="zap"></i>
                        </div>
                    ` : ''}
                </div>
                ${job.interviewDate ? `
                    <div class="job-card-badge-row">
                        ${getInterviewBadgeHtml(job)}
                    </div>
                ` : ''}
                <div class="job-card-meta">
                    <span class="job-card-tag"><i data-lucide="map-pin"></i>${escapeHTML(job.location)}</span>
                    <span class="job-card-tag"><i data-lucide="dollar-sign"></i>${escapeHTML(job.salary)}</span>
                </div>
            `;
            columns[status].appendChild(card);
        });
    });

    // Re-initialize Lucide Icons
    lucide.createIcons();
}

// --- DETAIL PANEL DRAWER ---
function openDetailPanel(jobId) {
    const job = state.jobs.find(j => j.id === jobId);
    if (!job) return;

    state.activeJobId = jobId;
    detailPanel.classList.add('open');
    
    panelBody.innerHTML = `
        <div class="panel-title-section">
            <span class="panel-company"><i data-lucide="building"></i>${escapeHTML(job.company)}</span>
            <h2>${escapeHTML(job.title)}</h2>
        </div>

        <div class="panel-details-grid">
            <div class="grid-item">
                <span class="grid-label">Status</span>
                <span class="grid-val" style="color: var(--color-${job.status})">${job.status.toUpperCase()}</span>
            </div>
            <div class="grid-item">
                <span class="grid-label">Location</span>
                <span class="grid-val">${escapeHTML(job.location)}</span>
            </div>
            <div class="grid-item">
                <span class="grid-label">Salary Range</span>
                <span class="grid-val">${escapeHTML(job.salary)}</span>
            </div>
            <div class="grid-item">
                <span class="grid-label">Posting Link</span>
                <span class="grid-val">
                    ${job.link ? `<a href="${escapeHTML(job.link)}" target="_blank">View Listing <i data-lucide="external-link" style="width:12px"></i></a>` : 'No Link Provided'}
                </span>
            </div>
            <div class="grid-item" style="grid-column: span 2;">
                <span class="grid-label">Interview Schedule</span>
                <div class="interview-date-input-container" style="display:flex; align-items:center; gap:8px; margin-top:4px;">
                    <input type="datetime-local" id="interviewDatePicker" value="${job.interviewDate || ''}" style="background:rgba(255,255,255,0.03); border:1px solid var(--border-color); border-radius:var(--radius-sm); color:var(--text-primary); font-family:inherit; font-size:12px; padding:6px 10px; outline:none; width:100%; cursor:pointer;" onchange="handleUpdateInterviewDate(this.value)">
                </div>
            </div>
        </div>

        <!-- Detail Tabs -->
        <div class="tab-headers">
            <button class="tab-btn active" onclick="switchTab('tab-jd')">Job Description</button>
            <button class="tab-btn" onclick="switchTab('tab-resume')">Applied Resume</button>
            <button class="tab-btn" onclick="switchTab('tab-prep')">Battle-Card</button>
            <button class="tab-btn" onclick="switchTab('tab-outreach')">Outreach</button>
            <button class="tab-btn" onclick="switchTab('tab-ats')">Resume Optimizer</button>
            <button class="tab-btn" onclick="switchTab('tab-practice')">Mock Practice</button>
            <button class="tab-btn" onclick="switchTab('tab-notes')">Notes & Logs</button>
        </div>

        <!-- Job Description Tab -->
        <div class="tab-content active" id="tab-jd">
            <div class="raw-text-block">${escapeHTML(job.description)}</div>
        </div>

        <!-- Resume Snapshot Tab -->
        <div class="tab-content" id="tab-resume">
            ${job.resumeSnapshot ? 
                `<div class="raw-text-block">${escapeHTML(job.resumeSnapshot)}</div>` : 
                `<div class="help-text" style="text-align:center; padding: 20px;">
                    No resume snapshot was saved when you applied. Update your resume in "My Resume" and it will capture snapshots for future applications.
                 </div>`
            }
        </div>

        <!-- Prep Sheet Tab -->
        <div class="tab-content" id="tab-prep">
            <div id="battleCardArea">
                <!-- Loaded by loadBattleCardUI -->
            </div>
        </div>

        <!-- Outreach Tab -->
        <div class="tab-content" id="tab-outreach">
            <div id="outreachArea">
                <!-- Loaded by loadOutreachUI -->
            </div>
        </div>

        <!-- Resume Optimizer Tab -->
        <div class="tab-content" id="tab-ats">
            <div id="atsArea">
                <!-- Loaded by loadAtsUI -->
            </div>
        </div>

        <!-- Mock Practice Tab -->
        <div class="tab-content" id="tab-practice">
            <div id="practiceArea">
                <!-- Loaded by loadPracticeUI -->
            </div>
        </div>

        <!-- Notes & Logs Tab -->
        <div class="tab-content" id="tab-notes">
            <div class="contacts-section">
                <h4 class="notes-section-title"><i data-lucide="users" style="width:14px;height:14px;vertical-align:middle;margin-right:6px;"></i>Interviewer / Recruiter Contact</h4>
                <div class="contacts-grid" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:8px;">
                    <div class="form-group">
                        <label style="font-size:10px;">Name</label>
                        <input type="text" id="contactName" placeholder="e.g. Jane Doe" value="${job.contactName || ''}" onchange="handleUpdateContact('contactName', this.value)" style="padding:6px 10px; font-size:12px; background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-sm); color:var(--text-primary);">
                    </div>
                    <div class="form-group">
                        <label style="font-size:10px;">Role / Job Title</label>
                        <input type="text" id="contactRole" placeholder="e.g. Tech Recruiter" value="${job.contactRole || ''}" onchange="handleUpdateContact('contactRole', this.value)" style="padding:6px 10px; font-size:12px; background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-sm); color:var(--text-primary);">
                    </div>
                    <div class="form-group" style="grid-column: span 2;">
                        <label style="font-size:10px;">Email Address</label>
                        <input type="email" id="contactEmail" placeholder="e.g. jane.doe@company.com" value="${job.contactEmail || ''}" onchange="handleUpdateContact('contactEmail', this.value)" style="padding:6px 10px; font-size:12px; background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-sm); color:var(--text-primary);">
                    </div>
                </div>
            </div>

            <div class="notes-list-section" style="margin-top:20px; border-top: 1px solid var(--border-color); padding-top:16px;">
                <h4 class="notes-section-title"><i data-lucide="clipboard-list" style="width:14px;height:14px;vertical-align:middle;margin-right:6px;"></i>Application Timeline Logs</h4>
                <div class="note-timeline" id="noteTimelineContainer" style="margin-top:12px; display:flex; flex-direction:column; gap:10px;">
                    <!-- Rendered by note list helper -->
                </div>
                <div class="add-note-container" style="display:flex; gap:8px; margin-top:12px;">
                    <input type="text" id="newNoteInput" placeholder="Add update (e.g. Completed Screening...)" style="flex-grow:1; padding:8px 12px; font-size:12px; background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-sm); color:var(--text-primary); outline:none;">
                    <input type="hidden" id="dummyInput" value="">
                    <button class="btn btn-primary" onclick="handleAddTimelineNote()" style="padding:8px 14px; font-size:12px; flex-shrink:0;">Add</button>
                </div>
            </div>
        </div>
    `;

    loadBattleCardUI(job);
    loadOutreachUI(job);
    loadAtsUI(job);
    loadPracticeUI(job);
    renderNotesList(job);
    lucide.createIcons();
}

function closeDetailPanel() {
    detailPanel.classList.remove('open');
    state.activeJobId = null;
}

window.switchTab = function(tabId) {
    // Deactivate all tabs
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    // Find tab header index and activate
    const tabs = ['tab-jd', 'tab-resume', 'tab-prep', 'tab-outreach', 'tab-ats', 'tab-practice', 'tab-notes'];
    const idx = tabs.indexOf(tabId);
    if (idx !== -1) {
        const buttons = document.querySelectorAll('.tab-btn');
        if (buttons[idx]) {
            buttons[idx].classList.add('active');
        }
        const content = document.getElementById(tabId);
        if (content) {
            content.classList.add('active');
        }
    }
}

window.handleUpdateInterviewDate = function(val) {
    if (!state.activeJobId) return;
    const job = state.jobs.find(j => j.id === state.activeJobId);
    if (job) {
        job.interviewDate = val;
        saveState();
        renderBoard();
        if (val) {
            const formatted = new Date(val).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
            showToast(`Interview scheduled for ${formatted}`);
        } else {
            showToast(`Interview schedule removed.`);
        }
    }
}

window.handleUpdateContact = function(field, val) {
    if (!state.activeJobId) return;
    const job = state.jobs.find(j => j.id === state.activeJobId);
    if (job) {
        job[field] = val.trim();
        saveState();
    }
}

window.handleAddTimelineNote = function() {
    const input = document.getElementById('newNoteInput');
    if (!input || !input.value.trim() || !state.activeJobId) return;
    
    const text = input.value.trim();
    const job = state.jobs.find(j => j.id === state.activeJobId);
    if (job) {
        if (!job.notes) job.notes = [];
        const newNote = {
            date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
            text: text
        };
        job.notes.push(newNote);
        saveState();
        renderNotesList(job);
        input.value = '';
        showToast('Timeline log added!');
    }
}

function renderNotesList(job) {
    const container = document.getElementById('noteTimelineContainer');
    if (!container) return;
    
    let notesHtml = '';
    const notesList = job.notes || [];
    if (notesList.length === 0) {
        notesHtml = `<div class="help-text" style="text-align:center; padding: 10px 0; font-size:12px; color:var(--text-muted);">No timeline updates logged yet. Add your first note below!</div>`;
    } else {
        notesList.forEach(n => {
            notesHtml += `
                <div class="note-timeline-item" style="background:rgba(255,255,255,0.01); border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:10px 14px; position:relative; border-left:3px solid var(--accent-indigo);">
                    <span class="note-date" style="font-size:10px; color:var(--text-muted); display:block; margin-bottom:4px;">${escapeHTML(n.date)}</span>
                    <p class="note-text" style="font-size:12.5px; color:var(--text-secondary); margin:0;">${escapeHTML(n.text)}</p>
                </div>
            `;
        });
    }
    container.innerHTML = notesHtml;
}

// --- BATTLE-CARD ENGINE & GENERATION ---
function loadBattleCardUI(job) {
    const battleCardArea = document.getElementById('battleCardArea');
    if (!battleCardArea) return;

    if (!job.battleCard) {
        battleCardArea.innerHTML = `
            <div class="battle-card-container" style="text-align: center; padding: 20px 0;">
                <i data-lucide="sparkles" style="width: 40px; height: 40px; color: var(--color-interviewing); margin-bottom: 12px;"></i>
                <h3>Generate Interview Battle-Card</h3>
                <p class="help-text" style="margin: 8px 0 16px 0;">Compare your resume with the job description and generate optimized interview Q&As instantly using AI.</p>
                <button class="btn btn-primary btn-generate" id="btnTriggerAi">
                    <i data-lucide="zap"></i>
                    <span>Generate prep materials</span>
                </button>
            </div>
        `;

        document.getElementById('btnTriggerAi').addEventListener('click', () => generateBattleCard(job));
    } else {
        const bc = job.battleCard;
        
        let techHtml = '';
        bc.techQA.forEach(qa => {
            techHtml += `
                <div class="battle-qa-item">
                    <div class="battle-question">Q: ${escapeHTML(qa.q)}</div>
                    <div class="battle-answer">A: ${escapeHTML(qa.a)}</div>
                </div>
            `;
        });

        let behHtml = '';
        bc.behavioralQA.forEach(qa => {
            behHtml += `
                <div class="battle-qa-item">
                    <div class="battle-question">Q: ${escapeHTML(qa.q)}</div>
                    <div class="battle-answer">A: ${escapeHTML(qa.a)}</div>
                </div>
            `;
        });

        let smartQHtml = '';
        bc.smartQuestions.forEach(q => {
            smartQHtml += `<li>${escapeHTML(q)}</li>`;
        });

        battleCardArea.innerHTML = `
            <div class="battle-card-container">
                <div class="score-card">
                    <div class="score-num">${bc.score}%</div>
                    <div class="score-label">Resume-Job Match Score</div>
                </div>

                <div>
                    <h4 class="battle-section-title"><i data-lucide="user-check"></i>Custom Elevator Pitch</h4>
                    <p class="raw-text-block" style="font-size: 13px; line-height: 1.5;">${escapeHTML(bc.elevatorPitch)}</p>
                </div>

                <div>
                    <h4 class="battle-section-title"><i data-lucide="code"></i>Tailored Technical Questions</h4>
                    <div class="battle-qa-list">${techHtml}</div>
                </div>

                <div>
                    <h4 class="battle-section-title"><i data-lucide="heart"></i>Behavioral & Fit Questions</h4>
                    <div class="battle-qa-list">${behHtml}</div>
                </div>

                <div>
                    <h4 class="battle-section-title"><i data-lucide="help-circle"></i>Smart Questions to Ask Them</h4>
                    <ul style="padding-left: 20px; font-size: 13px; display: flex; flex-direction: column; gap: 8px;">
                        ${smartQHtml}
                    </ul>
                </div>
            </div>
        `;
    }
    lucide.createIcons();
}

async function generateBattleCard(job) {
    if (!checkPremiumLimit("Interview Battle-Cards")) return;

    const btn = document.getElementById('btnTriggerAi');
    if (!btn) return;

    btn.classList.add('loading');
    btn.innerHTML = `<i data-lucide="loader" class="spin"></i><span>Analyzing requirements...</span>`;
    lucide.createIcons();

    // Use Mock fallback if configured or API key is absent
    if (!state.settings.apiKey || state.settings.useMock) {
        // Wait 1.5s to simulate network latency
        await new Promise(resolve => setTimeout(resolve, 1500));
        job.battleCard = getMockBattleCard(job.title, job.company);
        saveState();
        renderBoard(); // Update indicators
        openDetailPanel(job.id); // Refresh detail view
        switchTab('tab-prep');
        return;
    }

    // Call Real Gemini API
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.settings.apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: constructPrompt(job.title, job.company, job.description, job.resumeSnapshot)
                    }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            throw new Error(`API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const jsonText = data.candidates[0].content.parts[0].text;
        job.battleCard = JSON.parse(jsonText);
        saveState();
        renderBoard();
        openDetailPanel(job.id);
        switchTab('tab-prep');
    } catch (err) {
        console.error("AI Generation failed:", err);
        alert(`Failed to connect to Gemini API. Error: ${err.message}. Falling back to demonstration card.`);
        
        job.battleCard = getMockBattleCard(job.title, job.company);
        saveState();
        renderBoard();
        openDetailPanel(job.id);
        switchTab('tab-prep');
    }
}

// --- AI OUTREACH MESSAGE GENERATOR ---
function loadOutreachUI(job) {
    const outreachArea = document.getElementById('outreachArea');
    if (!outreachArea) return;
    
    if (!job.outreachDraft) {
        outreachArea.innerHTML = `
            <div class="outreach-container" style="text-align: center; padding: 20px 0;">
                <i data-lucide="send" style="width: 40px; height: 40px; color: var(--color-applied); margin-bottom: 12px;"></i>
                <h3>Generate Recruiter Outreach Message</h3>
                <p class="help-text" style="margin: 8px 0 16px 0;">Generate a highly personalized cold message for LinkedIn or email based on the job requirements and your resume snapshot.</p>
                <button class="btn btn-primary" id="btnGenerateOutreach" style="width:100%">
                    <i data-lucide="zap"></i>
                    <span>Generate Outreach Note</span>
                </button>
            </div>
        `;
        document.getElementById('btnGenerateOutreach').addEventListener('click', () => generateOutreachDraft(job));
    } else {
        outreachArea.innerHTML = `
            <div class="outreach-container">
                <div class="outreach-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <h4 class="notes-section-title" style="margin:0;"><i data-lucide="file-text" style="width:14px;height:14px;vertical-align:middle;margin-right:6px;"></i>AI Outreach Draft</h4>
                    <button class="btn btn-outline" onclick="copyOutreachDraft()" style="padding:6px 12px; font-size:11px; display:inline-flex; gap:6px; align-items:center;">
                        <i data-lucide="copy" style="width:12px; height:12px;"></i>Copy Note
                    </button>
                </div>
                <div class="raw-text-block" id="outreachDraftText" style="font-size:12.5px; line-height:1.5; white-space:pre-wrap; max-height:300px; overflow-y:auto; background:rgba(0,0,0,0.2); padding:16px; border-radius:var(--radius-md); border:1px solid var(--border-color);">${escapeHTML(job.outreachDraft)}</div>
                <div class="help-text" style="margin-top:10px;">This draft is customized using your resume to show cultural fit and technical alignment. Edit it freely before sending.</div>
            </div>
        `;
    }
    lucide.createIcons();
}

async function generateOutreachDraft(job) {
    if (!checkPremiumLimit("Recruiter Outreach Messages")) return;

    const btn = document.getElementById('btnGenerateOutreach');
    if (!btn) return;
    
    btn.classList.add('loading');
    btn.innerHTML = `<i data-lucide="loader" class="spin"></i><span>Drafting message...</span>`;
    lucide.createIcons();
    
    if (!state.settings.apiKey || state.settings.useMock) {
        await new Promise(resolve => setTimeout(resolve, 1200));
        job.outreachDraft = getMockOutreachDraft(job.company, job.title);
        saveState();
        loadOutreachUI(job);
        return;
    }
    
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.settings.apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: `You are an expert career coach. Draft a highly personalized, natural, and non-generic LinkedIn cold message (maximum 150 words) to a recruiter or hiring manager at ${job.company} for the role of ${job.title}. Use the candidate's resume snapshot to highlight 1 key matching project or skill that directly aligns with the job description. Do NOT use clichéd opening lines like 'I hope this message finds you well' or 'I am thrilled to apply'. Start directly, sounding professional yet human and natural.
                        
                        JOB TITLE: ${job.title}
                        COMPANY: ${job.company}
                        JOB DESCRIPTION:
                        ${job.description}
                        
                        RESUME SNAPSHOT:
                        ${job.resumeSnapshot || "Entry-level developer seeking this role."}`
                    }]
                }]
            })
        });
        
        if (!response.ok) {
            throw new Error(`API error: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json();
        const text = data.candidates[0].content.parts[0].text.trim();
        job.outreachDraft = text;
        saveState();
        loadOutreachUI(job);
    } catch(err) {
        console.error("Outreach generation failed:", err);
        alert(`Outreach generation failed. Error: ${err.message}. Falling back to mock draft.`);
        job.outreachDraft = getMockOutreachDraft(job.company, job.title);
        saveState();
        loadOutreachUI(job);
    }
}

function getMockOutreachDraft(company, title) {
    return `Hi [Recruiter Name],\n\nI noticed you are hiring for the ${title} role at ${company}. Given my hands-on experience building local-first tools and optimizing DOM layouts, I wanted to reach out. \n\nI recently completed a project that matches your core stack requirements (implementing asynchronous rendering loops and caching local storage state) and would love to see if my background aligns with what you need. \n\nAre you open to a brief chat this week?\n\nBest,\n[Your Name]`;
}

window.copyOutreachDraft = function() {
    const draftText = document.getElementById('outreachDraftText');
    if (draftText) {
        navigator.clipboard.writeText(draftText.textContent).then(() => {
            showToast("Outreach draft copied to clipboard!");
        });
    }
}

// --- RESUME OPTIMIZER (ATS GAP ANALYSIS) ---
function loadAtsUI(job) {
    const atsArea = document.getElementById('atsArea');
    if (!atsArea) return;

    if (!job.atsAnalysis) {
        atsArea.innerHTML = `
            <div class="ats-container" style="text-align: center; padding: 20px 0;">
                <i data-lucide="shield-check" style="width: 40px; height: 40px; color: var(--color-offer); margin-bottom: 12px;"></i>
                <h3>ATS Resume Match & Gaps</h3>
                <p class="help-text" style="margin: 8px 0 16px 0;">Scan your applied resume snapshot against the job description to identify keyword gaps and suggest tailored bullet points to optimize your chances.</p>
                <button class="btn btn-primary" id="btnTriggerAts" style="width:100%">
                    <i data-lucide="search"></i>
                    <span>Analyze resume gaps</span>
                </button>
            </div>
        `;
        document.getElementById('btnTriggerAts').addEventListener('click', () => generateAtsAnalysis(job));
    } else {
        const analysis = job.atsAnalysis;
        
        let keywordTags = '';
        if (analysis.missingKeywords && analysis.missingKeywords.length > 0) {
            analysis.missingKeywords.forEach(kw => {
                keywordTags += `<span class="ats-kw-tag">${escapeHTML(kw)}</span>`;
            });
        } else {
            keywordTags = `<span class="help-text">No major keyword gaps found! Outstanding.</span>`;
        }

        let bulletsHtml = '';
        analysis.bulletSuggestions.forEach(bullet => {
            bulletsHtml += `
                <div class="ats-bullet-item" style="background:rgba(255,255,255,0.01); border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:10px 14px; border-left:3px solid var(--color-offer); margin-bottom:10px;">
                    <p style="font-size:12.5px; color:var(--text-secondary); margin:0;">${escapeHTML(bullet)}</p>
                </div>
            `;
        });

        atsArea.innerHTML = `
            <div class="ats-container" style="display:flex; flex-direction:column; gap:20px;">
                <div>
                    <h4 class="notes-section-title"><i data-lucide="alert-circle" style="width:14px;height:14px;vertical-align:middle;margin-right:6px;"></i>Identified Keyword Gaps (ATS)</h4>
                    <p class="help-text" style="margin-bottom:10px;">These crucial skills/tools are in the job requirements but missing or weak in your resume:</p>
                    <div class="ats-kw-list" style="display:flex; flex-wrap:wrap; gap:8px;">
                        ${keywordTags}
                    </div>
                </div>
                
                <div style="border-top:1px solid var(--border-color); padding-top:16px;">
                    <h4 class="notes-section-title"><i data-lucide="edit-3" style="width:14px;height:14px;vertical-align:middle;margin-right:6px;"></i>Suggested Resume Tailorings</h4>
                    <p class="help-text" style="margin-bottom:12px;">Add or adapt these customized bullet points in your experience section to directly match the role:</p>
                    <div class="ats-bullet-list">
                        ${bulletsHtml}
                    </div>
                </div>
            </div>
        `;
    }
    lucide.createIcons();
}

async function generateAtsAnalysis(job) {
    if (!checkPremiumLimit("Resume ATS Analysis")) return;

    const btn = document.getElementById('btnTriggerAts');
    if (!btn) return;

    btn.classList.add('loading');
    btn.innerHTML = `<i data-lucide="loader" class="spin"></i><span>Analyzing resume gaps...</span>`;
    lucide.createIcons();

    if (!state.settings.apiKey || state.settings.useMock) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        job.atsAnalysis = getMockAtsAnalysis(job.title, job.company);
        saveState();
        loadAtsUI(job);
        return;
    }

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.settings.apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: `You are an expert ATS (Applicant Tracking System) optimizer and professional resume writer. Compare the following Job Description (JD) against the Candidate's Resume to isolate keyword differences and write tailored experience bullets.
                        
                        JOB TITLE: ${job.title}
                        COMPANY: ${job.company}
                        JOB DESCRIPTION:
                        ${job.description}
                        
                        CANDIDATE RESUME:
                        ${job.resumeSnapshot || "No resume provided. Assume a developer seeking this entry-level role."}
                        
                        CRITICAL OUTPUT INSTRUCTIONS:
                        1. Provide 4-6 crucial keywords or technical terms that are present in the JD but missing or weak in the candidate's resume snapshot.
                        2. Draft 3 tailored experience bullet points (first person, action-verb starting, result-oriented) that the candidate can incorporate into their resume projects/work experience to prove they possess the core skills mentioned in the JD.
                        
                        You MUST output valid, pure JSON matching this exact typescript interface structure:
                        interface AtsAnalysis {
                          missingKeywords: Array<string>; // 4-6 key technical skills or keywords missing from the resume.
                          bulletSuggestions: Array<string>; // 3 premium, customized bullet points written for their experience section.
                        }
                        
                        Do not include markdown or backticks (e.g. do not wrap in \`\`\`json). Return only the raw JSON.`
                    }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            throw new Error(`API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const jsonText = data.candidates[0].content.parts[0].text;
        job.atsAnalysis = JSON.parse(jsonText);
        saveState();
        loadAtsUI(job);
    } catch (err) {
        console.error("ATS optimization failed:", err);
        alert(`ATS optimization failed. Error: ${err.message}. Falling back to mock details.`);
        job.atsAnalysis = getMockAtsAnalysis(job.title, job.company);
        saveState();
        loadAtsUI(job);
    }
}

function getMockAtsAnalysis(title, company) {
    return {
        missingKeywords: ["Asynchronous Events", "DOM Batching", "Storage Throttling", "HSTS Routing Rules", "Local-first Caching"],
        bulletSuggestions: [
            `Implemented local-first caching pipelines in HTML5 applications, optimizing load times and enabling 100% offline data persistency using localStorage.`,
            `Engineered dynamic client-side rendering views using pure Javascript DOM API, batching updates to minimize reflows and layout calculation overhead under heavy interactive loads.`,
            `Constructed custom web companion tools utilizing Manifest V3 frameworks to automate data extraction workflows, reducing manual copy overhead and ensuring data integrity.`
        ]
    };
}

// --- INTERACTIVE MOCK INTERVIEW TRAINER ---
function loadPracticeUI(job) {
    const practiceArea = document.getElementById('practiceArea');
    if (!practiceArea) return;

    if (!job.battleCard) {
        practiceArea.innerHTML = `
            <div class="practice-container" style="text-align: center; padding: 20px 0;">
                <i data-lucide="help-circle" style="width: 40px; height: 40px; color: var(--color-interviewing); margin-bottom: 12px;"></i>
                <h3>Practice Mock Interview</h3>
                <p class="help-text" style="margin: 8px 0 16px 0;">You need to generate the Battle-Card first to populate role-specific questions for practice.</p>
                <button class="btn btn-primary" onclick="switchTab('tab-prep')" style="width:100%">
                    <i data-lucide="zap"></i>
                    <span>Go to Battle-Card</span>
                </button>
            </div>
        `;
        return;
    }

    const bc = job.battleCard;
    const logs = job.practiceLogs || {};

    let questionsHtml = '';
    const allQuestions = [];
    
    bc.techQA.forEach((qa, idx) => allQuestions.push({ type: 'Technical', q: qa.q, id: `tech-${idx}` }));
    bc.behavioralQA.forEach((qa, idx) => allQuestions.push({ type: 'Behavioral', q: qa.q, id: `beh-${idx}` }));

    allQuestions.forEach(item => {
        const log = logs[item.q];
        const badge = log ? `<span class="score-badge" style="background:var(--color-offer); color:#fff; font-size:9.5px; font-weight:700; padding:2px 6px; border-radius:var(--radius-sm); margin-right:8px;">Graded: ${log.score}/10</span>` : '';
        
        questionsHtml += `
            <div class="practice-q-row" style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.015); border:1px solid var(--border-color); border-radius:var(--radius-md); padding:12px 16px; margin-bottom:8px; transition:var(--transition-fast);">
                <div style="flex-grow:1; padding-right:12px;">
                    <span style="font-size:10px; color:var(--text-muted); text-transform:uppercase; font-weight:600; display:block; margin-bottom:2px;">${item.type}</span>
                    <span style="font-size:12.5px; color:var(--text-primary); font-weight:500;">${escapeHTML(item.q)}</span>
                </div>
                <div style="display:flex; align-items:center; flex-shrink:0;">
                    ${badge}
                    <button class="btn btn-outline" data-question="${escapeHTML(item.q)}" onclick="startQuestionPractice(this.getAttribute('data-question'))" style="padding:6px 12px; font-size:11.5px; display:inline-flex; align-items:center; gap:4px; border-radius:var(--radius-md); cursor:pointer;">
                        <span>Practice</span><i data-lucide="chevron-right" style="width:12px;height:12px;"></i>
                    </button>
                </div>
            </div>
        `;
    });

    practiceArea.innerHTML = `
        <div class="practice-dashboard">
            <h4 class="notes-section-title" style="margin-bottom:12px;"><i data-lucide="award" style="width:14px;height:14px;vertical-align:middle;margin-right:6px;"></i>Select Interview Question to Practice</h4>
            <div class="practice-q-list">
                ${questionsHtml}
            </div>
        </div>
    `;
    lucide.createIcons();
}

window.startQuestionPractice = function(qText) {
    const practiceArea = document.getElementById('practiceArea');
    if (!practiceArea) return;

    const job = state.jobs.find(j => j.id === state.activeJobId);
    if (!job) return;

    const logs = job.practiceLogs || {};
    const log = logs[qText];

    let gradingHtml = '';
    if (log) {
        gradingHtml = `
            <div class="grading-result-box" style="margin-top:16px; border-top:1px solid var(--border-color); padding-top:16px;">
                <div style="display:flex; align-items:center; gap:16px; margin-bottom:12px;">
                    <div class="grading-score-circle" style="width:56px; height:56px; border-radius:50%; background:linear-gradient(135deg, rgba(52, 211, 153, 0.1) 0%, rgba(99, 102, 241, 0.1) 100%); border:2px solid var(--color-offer); display:flex; align-items:center; justify-content:center; font-size:18px; font-weight:800; font-family:'Outfit'; color:var(--color-offer);">
                        ${log.score}/10
                    </div>
                    <div>
                        <h4 style="font-size:14px; font-weight:600; color:var(--text-primary);">AI Practice Assessment</h4>
                        <p class="help-text">Your response has been graded locally.</p>
                    </div>
                </div>
                
                <div style="display:flex; flex-direction:column; gap:12px;">
                    <div style="background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:10px 14px; border-left:3px solid var(--color-offer);">
                        <strong style="font-size:11px; text-transform:uppercase; color:var(--text-secondary); display:block; margin-bottom:4px;">Evaluation & Feedback</strong>
                        <p style="font-size:12px; color:var(--text-secondary); margin:0; line-height:1.5;">${escapeHTML(log.feedback)}</p>
                    </div>
                    <div style="background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:10px 14px; border-left:3px solid var(--color-applied);">
                        <strong style="font-size:11px; text-transform:uppercase; color:var(--text-secondary); display:block; margin-bottom:4px;">How to Say It Better (Polished Answer)</strong>
                        <p style="font-size:12px; color:var(--text-secondary); margin:0; line-height:1.5;">${escapeHTML(log.improvedAnswer)}</p>
                    </div>
                </div>
            </div>
        `;
    }

    practiceArea.innerHTML = `
        <div class="active-practice-workspace">
            <button class="btn btn-outline" onclick="loadPracticeUI(state.jobs.find(j => j.id === state.activeJobId))" style="padding:6px 12px; font-size:11.5px; display:inline-flex; align-items:center; gap:4px; margin-bottom:14px; cursor:pointer;">
                <i data-lucide="arrow-left" style="width:12px;height:12px;"></i>Back to list
            </button>
            
            <div style="background:rgba(255,255,255,0.015); border:1px solid var(--border-color); border-radius:var(--radius-md); padding:16px; margin-bottom:16px;">
                <span style="font-size:10px; color:var(--text-muted); text-transform:uppercase; font-weight:600; display:block; margin-bottom:4px;">Active Question</span>
                <h3 style="font-size:14px; font-weight:600; line-height:1.4; color:var(--text-primary);" id="activePracticeQText">${escapeHTML(qText)}</h3>
            </div>

            <div class="form-group">
                <label style="font-size:10.5px;">Your Answer / Answer Draft</label>
                <textarea id="userAnswerText" rows="5" placeholder="Type your practice response as if you were talking to the interviewer..." style="background:rgba(0,0,0,0.15); border:1px solid var(--border-color); border-radius:var(--radius-md); color:var(--text-primary); padding:12px; font-size:13px; outline:none; resize:none; font-family:inherit; width:100%;">${log ? escapeHTML(log.userAnswer) : ''}</textarea>
            </div>

            <div style="display:flex; gap:10px; margin-top:12px;">
                <button class="btn btn-primary" id="btnSubmitPracticeAnswer" style="flex-grow:1;">
                    <i data-lucide="zap"></i>
                    <span>Grade Answer</span>
                </button>
                ${log ? `<button class="btn btn-outline" data-question="${escapeHTML(qText)}" onclick="resetPracticeAnswer(this.getAttribute('data-question'))" style="cursor:pointer;">Try Again</button>` : ''}
            </div>

            <div id="practiceAssessmentContainer">
                ${gradingHtml}
            </div>
        </div>
    `;

    document.getElementById('btnSubmitPracticeAnswer').addEventListener('click', () => submitPracticeAnswer(job, qText));
    lucide.createIcons();
}

window.resetPracticeAnswer = function(qText) {
    const job = state.jobs.find(j => j.id === state.activeJobId);
    if (job && job.practiceLogs && job.practiceLogs[qText]) {
        delete job.practiceLogs[qText];
        saveState();
        startQuestionPractice(qText);
    }
}

async function submitPracticeAnswer(job, qText) {
    const textarea = document.getElementById('userAnswerText');
    const btn = document.getElementById('btnSubmitPracticeAnswer');
    if (!textarea || !textarea.value.trim() || !btn) return;

    const answer = textarea.value.trim();
    btn.classList.add('loading');
    btn.innerHTML = `<i data-lucide="loader" class="spin"></i><span>Grading response...</span>`;
    lucide.createIcons();

    if (!state.settings.apiKey || state.settings.useMock) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        const grading = getMockGrading(qText, answer);
        
        job.practiceLogs = job.practiceLogs || {};
        job.practiceLogs[qText] = {
            userAnswer: answer,
            score: grading.score,
            feedback: grading.feedback,
            improvedAnswer: grading.improvedAnswer
        };
        saveState();
        startQuestionPractice(qText);
        return;
    }

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.settings.apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: `You are an expert tech recruiter and interview coach. Grade the Candidate's Answer to this specific Interview Question. Be constructive, helpful, and write in a natural tone.
                        
                        INTERVIEW QUESTION: ${qText}
                        CANDIDATE ANSWER:
                        ${answer}
                        
                        CRITICAL OUTPUT INSTRUCTIONS:
                        1. Provide an integer score between 0 and 10 based on depth, accuracy, structure, and communication.
                        2. Provide constructive feedback (under 120 words) detailing what they explained well and what gaps they could fill in.
                        3. Write a polished, "ideal" answer draft in the first person ("I do...", "My experience is...") representing a senior-level answer. Keep it natural, human, and developer-sounding.
                        
                        You MUST output valid, pure JSON matching this exact typescript interface structure:
                        interface Assessment {
                          score: number; // Integer between 0 and 10
                          feedback: string; // Recruiter feedback details.
                          improvedAnswer: string; // Senior-level polished answer draft.
                        }
                        
                        Do not include markdown or backticks (e.g. do not wrap in \`\`\`json). Return only the raw JSON.`
                    }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            throw new Error(`API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const jsonText = data.candidates[0].content.parts[0].text;
        const result = JSON.parse(jsonText);

        job.practiceLogs = job.practiceLogs || {};
        job.practiceLogs[qText] = {
            userAnswer: answer,
            score: result.score,
            feedback: result.feedback,
            improvedAnswer: result.improvedAnswer
        };
        
        saveState();
        startQuestionPractice(qText);
    } catch (err) {
        console.error("Grading failed:", err);
        alert(`Grading failed. Error: ${err.message}. Falling back to mock scorecard.`);
        const grading = getMockGrading(qText, answer);
        
        job.practiceLogs = job.practiceLogs || {};
        job.practiceLogs[qText] = {
            userAnswer: answer,
            score: grading.score,
            feedback: grading.feedback,
            improvedAnswer: grading.improvedAnswer
        };
        saveState();
        startQuestionPractice(qText);
    }
}

function getMockGrading(qText, answer) {
    const wordCount = answer.split(/\s+/).length;
    let score = 5;
    let feedback = "Your answer captures the basic concept, but lacks structured depth. You should explain the underlying mechanism (like browser rendering pipelines or standard lifecycles) rather than just stating outcomes. Focus on citing a concrete project or scenario next time.";
    
    if (wordCount > 60) {
        score = 8;
        feedback = "Great detail! You explained the concepts well and highlighted real-world trade-offs. To get a perfect score, mention how you handle edge cases (like storage corruption or thread-blocking processes) when discussing this topic in front of the interviewer.";
    } else if (wordCount < 15) {
        score = 3;
        feedback = "The answer is too brief. You need to expand on the core terms and give a solid explanation of the mechanics. Answer like you are talking to a peer developer.";
    }

    return {
        score: score,
        feedback: feedback,
        improvedAnswer: `My approach is to always batch my operations. For example, if I'm dealing with DOM render loops or storage updates, I throttle quick inputs so I don't flood the browser layout. In my past work, I wrapped storage calls in defensive try-catch blocks and batched state updates to guarantee that rendering runs smoothly at 60fps.`
    };
}

// --- SYSTEM PROMPT AND BUILDER ---
function constructPrompt(title, company, description, resume) {
    return `
You are an expert tech recruiter and interview coach. Your task is to analyze the following Job Description (JD) and a Candidate's Resume to output a comprehensive JSON-formatted "Interview Battle-Card".

JOB TITLE: ${title}
COMPANY: ${company}
JOB DESCRIPTION:
${description}

CANDIDATE RESUME:
${resume || "No resume provided. Assume a developer seeking this entry-level role."}

CRITICAL INSTRUCTION FOR TONE:
The elevator pitch, questions, and answers MUST sound 100% human, natural, and conversational. 
- AVOID robotic/clichéd phrases like "driven developer", "leverage my skills", "thrilled to apply", "delighted to...", or academic/textbook definitions.
- Write the elevator pitch and answers in the first person ("I did...", "My experience is...").
- Keep answers concise and direct. Answer like a real developer talking to a colleague—mention real-world experience, practical trade-offs, and common challenges.
- Mix core, important questions (e.g., about the core stack) with practical, day-to-day scenarios.

You MUST output valid, pure JSON matching this exact typescript interface structure:
interface BattleCard {
  score: number; // An integer percentage matching grade between 0 and 100 based on overlap.
  elevatorPitch: string; // A natural, 3-sentence elevator pitch introducing yourself, focusing on matching skills.
  techQA: Array<{q: string, a: string}>; // 5 practical technical questions (mix of core concepts and real-world scenarios) with natural, human-sounding answers.
  behavioralQA: Array<{q: string, a: string}>; // 3 common behavioral/situational questions with realistic, human answers.
  smartQuestions: Array<string>; // 3 highly intelligent, non-generic questions the candidate should ask the interviewer.
}

Do not include markdown or backticks (e.g. do not wrap in \`\`\`json). Return only the raw JSON.
`;
}

// --- MOCK DATA GENERATOR ---
function getMockBattleCard(title, company) {
    const roles = {
        developer: {
            score: 78,
            elevatorPitch: `Honestly, I've spent a lot of time recently building clean web frontends and working through local state management. I saw that ${company} is looking for a ${title} who understands client-side structures, and I think my hands-on practice with DOM optimization fits this perfectly. I'm excited to jump into your codebases and start helping the team ship features.`,
            techQA: [
                {
                    q: "What's the actual point of state management in single-page apps?",
                    a: "Instead of reloading the browser every time a user does something, you keep all your data in a single JavaScript object (the 'state'). When the user interacts—like adding a job card—we just update that JavaScript object and redraw only the parts of the page that changed. It makes the app feel instant and smooth, rather than clunky."
                },
                {
                    q: "How does drag-and-drop work under the hood in HTML5?",
                    a: "It's built on a set of native browser events. When you start dragging, we capture the card's ID and store it in the drag event's payload (using 'dataTransfer'). When you hover over a column, we highlight it, and when you drop it, we read the ID and update our array. It's surprisingly clean once you set up the drop zone events."
                },
                {
                    q: "Why use localStorage and what's the catch with it?",
                    a: "It's perfect for quick persistence because it saves data directly in the user's browser, so nothing gets lost when they hit refresh. The catch is that it only holds strings, it's limited to about 5MB, and it runs on the main thread (blocking), so you shouldn't use it for massive databases or sensitive user passwords."
                },
                {
                    q: "How do you keep rendering fast when updating a lot of elements?",
                    a: "The DOM is notoriously slow, so you want to avoid touching it as much as possible. I try to batch my updates together, use document fragments to build UI elements in memory before injecting them, or throttle quick inputs like searches so they don't trigger layout recalculations 60 times a second."
                },
                {
                    q: "In plain English, what's the difference between client-side and server-side rendering?",
                    a: "With client-side (CSR), the server just sends a blank HTML page and a big JS script, and your browser builds the UI on the fly. It's fast once loaded, but slow at first. With server-side (SSR), the server does the heavy lifting, pre-renders the full page, and sends complete HTML to the browser. It's much faster to load initially and better for SEO."
                }
            ],
            behavioralQA: [
                {
                    q: `Why do you want to join ${company} as a ${title}?`,
                    a: `I wanted to apply here because I see that you guys focus on tools that solve actual daily problems for users. I really enjoy building products that are clean, simple, and solve friction. It seems like a place where I can actually build things that get used, rather than getting lost in corporate bureaucracy.`
                },
                {
                    q: "Tell me about a time you got stuck on a code bug and how you handled it.",
                    a: "I was working on a local storage issue where job cards were getting corrupted on reload. Instead of just guessing, I used console logs and browser developer tools to inspect the raw storage. I realized I was saving malformed JSON strings without handling null checks. I added a try-catch parser wrapper, which fixed the crash. It taught me to always write defensive parsing logic."
                },
                {
                    q: "How do you handle feedback on your code that you don't agree with?",
                    a: "I don't take it personally. Code reviews are about the product, not my ego. I usually ask the reviewer to explain their logic—like if they are worried about edge cases or performance I missed. We talk it through, look at the trade-offs, and usually find a middle ground that works best for the codebase."
                }
            ],
            smartQuestions: [
                "What's the biggest bottleneck or challenge the frontend team is facing right now?",
                "How does the team balance shipping new features quickly versus taking time to clean up tech debt?",
                "If I join, what's the first project or codebase you'd want me to start working on during my first month?"
            ]
        }
    };

    return roles.developer;
}

// --- HELPER UTILS ---
function escapeHTML(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// --- TOAST NOTIFICATIONS ---
function showToast(message) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `
        <div class="toast-icon">
            <i data-lucide="check-circle"></i>
        </div>
        <div class="toast-message">${escapeHTML(message)}</div>
    `;
    container.appendChild(toast);
    
    // Initialize icons in toast
    if (window.lucide) {
        window.lucide.createIcons();
    }
    
    // Trigger animation
    setTimeout(() => toast.classList.add('show'), 50);
    
    // Remove after 4 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// --- ANALYTICS ENGINE ---
function renderAnalytics() {
    const totalJobs = state.jobs.length;
    
    const statusCounts = { applied: 0, interviewing: 0, offer: 0, closed: 0 };
    state.jobs.forEach(job => {
        if (statusCounts[job.status] !== undefined) {
            statusCounts[job.status]++;
        }
    });

    document.getElementById('statTotal').textContent = totalJobs;
    document.getElementById('statInterviews').textContent = statusCounts.interviewing;
    document.getElementById('statOffers').textContent = statusCounts.offer;
    
    const conversionRate = totalJobs > 0 ? Math.round(((statusCounts.interviewing + statusCounts.offer) / totalJobs) * 100) : 0;
    document.getElementById('statConversion').textContent = `${conversionRate}%`;

    const interviewingPercent = totalJobs > 0 ? Math.round((statusCounts.interviewing / totalJobs) * 100) : 0;
    const offerPercent = totalJobs > 0 ? Math.round((statusCounts.offer / totalJobs) * 100) : 0;

    document.getElementById('valApplied').textContent = totalJobs;
    document.getElementById('valInterviewing').textContent = statusCounts.interviewing;
    document.getElementById('valOffer').textContent = statusCounts.offer;

    document.getElementById('barApplied').style.width = totalJobs > 0 ? '100%' : '0%';
    document.getElementById('barInterviewing').style.width = `${interviewingPercent}%`;
    document.getElementById('barOffer').style.width = `${offerPercent}%`;

    const chartContainer = document.getElementById('barChartContainer');
    if (!chartContainer) return;
    
    chartContainer.innerHTML = '';
    const stages = [
        { label: 'Applied', count: statusCounts.applied, color: 'var(--color-applied)' },
        { label: 'Interviewing', count: statusCounts.interviewing, color: 'var(--color-interviewing)' },
        { label: 'Offer', count: statusCounts.offer, color: 'var(--color-offer)' },
        { label: 'Closed', count: statusCounts.closed, color: 'var(--color-closed)' }
    ];

    const maxCount = Math.max(...stages.map(s => s.count), 1);

    stages.forEach(stage => {
        const heightPercent = Math.round((stage.count / maxCount) * 100);
        const barItem = document.createElement('div');
        barItem.className = 'chart-bar-item';
        barItem.innerHTML = `
            <div class="chart-bar-wrapper">
                <div class="chart-bar-val">${stage.count}</div>
                <div class="chart-bar" style="height: ${heightPercent}%; background: ${stage.color}"></div>
            </div>
            <span class="chart-bar-label">${stage.label}</span>
        `;
        chartContainer.appendChild(barItem);
    });
}

// --- RESUME PROFILE MANAGER ENGINE ---
function renderResumeProfilesList() {
    const listContainer = document.getElementById('resumeProfilesList');
    if (!listContainer) return;

    listContainer.innerHTML = '';
    
    if (state.resumes.length === 0) {
        listContainer.innerHTML = `<div class="help-text" style="text-align:center; padding: 12px 0;">No resume profiles created yet. Create one below!</div>`;
        return;
    }

    state.resumes.forEach(profile => {
        const item = document.createElement('div');
        item.className = 'profile-list-item';
        item.style.cssText = `
            display: flex; 
            align-items: center; 
            justify-content: space-between; 
            background: rgba(255, 255, 255, 0.02); 
            border: 1px solid ${profile.isActive ? 'var(--accent-indigo)' : 'var(--border-color)'}; 
            border-radius: var(--radius-md); 
            padding: 12px 16px;
            transition: var(--transition-fast);
        `;

        const left = document.createElement('div');
        left.style.cssText = `display: flex; align-items: center; gap: 10px;`;
        
        // Active indicator checkbox
        const starIcon = document.createElement('i');
        starIcon.setAttribute('data-lucide', profile.isActive ? 'check-circle' : 'circle');
        starIcon.style.cssText = `width: 16px; height: 16px; cursor: pointer; color: ${profile.isActive ? 'var(--color-offer)' : 'var(--text-muted)'};`;
        starIcon.addEventListener('click', () => handleSetActiveProfile(profile.id));

        const info = document.createElement('div');
        info.innerHTML = `
            <strong style="font-size: 13px; color: var(--text-primary);">${escapeHTML(profile.name)}</strong>
            <span style="font-size: 10.5px; color: var(--text-muted); display: block; margin-top: 2px;">${profile.content.length} characters</span>
        `;
        
        left.appendChild(starIcon);
        left.appendChild(info);

        const right = document.createElement('div');
        right.style.cssText = `display: flex; gap: 8px;`;

        const btnEdit = document.createElement('button');
        btnEdit.className = 'btn btn-icon';
        btnEdit.style.cssText = `width: 28px; height: 28px; border-radius: var(--radius-sm); padding: 0;`;
        btnEdit.innerHTML = `<i data-lucide="edit-2" style="width: 12px; height: 12px;"></i>`;
        btnEdit.addEventListener('click', () => handleOpenEditProfileForm(profile));

        const btnDelete = document.createElement('button');
        btnDelete.className = 'btn btn-icon';
        btnDelete.style.cssText = `width: 28px; height: 28px; border-radius: var(--radius-sm); padding: 0; color: var(--color-closed); border-color: rgba(248,113,113,0.15); background: rgba(248,113,113,0.03);`;
        btnDelete.innerHTML = `<i data-lucide="trash-2" style="width: 12px; height: 12px;"></i>`;
        btnDelete.addEventListener('click', () => handleDeleteResumeProfile(profile.id));

        right.appendChild(btnEdit);
        right.appendChild(btnDelete);

        item.appendChild(left);
        item.appendChild(right);
        listContainer.appendChild(item);
    });

    if (window.lucide) {
        window.lucide.createIcons();
    }
}

function handleSetActiveProfile(id) {
    state.resumes.forEach(r => r.isActive = (r.id === id));
    saveState();
    renderResumeProfilesList();
    showToast("Active resume profile updated!");
}

function handleOpenAddProfileForm() {
    document.getElementById('resumeManagerListMode').classList.add('hidden');
    document.getElementById('resumeProfileForm').classList.remove('hidden');
    document.getElementById('editProfileId').value = '';
    document.getElementById('profileName').value = '';
    document.getElementById('profileText').value = '';
}

function handleOpenEditProfileForm(profile) {
    document.getElementById('resumeManagerListMode').classList.add('hidden');
    document.getElementById('resumeProfileForm').classList.remove('hidden');
    document.getElementById('editProfileId').value = profile.id;
    document.getElementById('profileName').value = profile.name;
    document.getElementById('profileText').value = profile.content;
}

function handleCancelProfileForm() {
    document.getElementById('resumeProfileForm').classList.add('hidden');
    document.getElementById('resumeManagerListMode').classList.remove('hidden');
    document.getElementById('resumeProfileForm').reset();
}

function handleSaveResumeProfile(e) {
    e.preventDefault();
    const id = document.getElementById('editProfileId').value;
    const name = document.getElementById('profileName').value.trim();
    const content = document.getElementById('profileText').value.trim();

    if (!name || !content) return;

    if (id) {
        const profile = state.resumes.find(r => r.id === id);
        if (profile) {
            profile.name = name;
            profile.content = content;
        }
    } else {
        const newProfile = {
            id: Date.now().toString(),
            name: name,
            content: content,
            isActive: state.resumes.length === 0
        };
        state.resumes.push(newProfile);
    }

    saveState();
    handleCancelProfileForm();
    renderResumeProfilesList();
    showToast("Resume profile saved successfully!");
}

function handleDeleteResumeProfile(id) {
    if (!confirm("Are you sure you want to delete this resume profile?")) return;
    
    const wasActive = state.resumes.find(r => r.id === id)?.isActive;
    state.resumes = state.resumes.filter(r => r.id !== id);

    if (wasActive && state.resumes.length > 0) {
        state.resumes[0].isActive = true;
    }

    saveState();
    renderResumeProfilesList();
    showToast("Resume profile deleted.");
}


// --- DATA BACKUP & RECOVERY ENGINE ---
function handleExportJson() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `jobdocket_backup_${Date.now()}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
    showToast("JSON backup exported!");
}

function handleExportCsv() {
    if (state.jobs.length === 0) {
        showToast("No applications to export!");
        return;
    }

    const headers = ["ID", "Role Title", "Company", "Location", "Salary", "Date Added", "Pipeline Stage", "Link"];
    const rows = state.jobs.map(j => [
        j.id,
        `"${j.title.replace(/"/g, '""')}"`,
        `"${j.company.replace(/"/g, '""')}"`,
        `"${j.location.replace(/"/g, '""')}"`,
        `"${j.salary.replace(/"/g, '""')}"`,
        `"${j.dateAdded}"`,
        `"${j.status.toUpperCase()}"`,
        `"${j.link || ''}"`
    ]);

    const csvContent = [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `jobdocket_pipeline_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast("CSV pipeline spreadsheet exported!");
}

function handleImportJson(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(evt) {
        try {
            const parsed = JSON.parse(evt.target.result);
            if (parsed && Array.isArray(parsed.jobs)) {
                if (confirm("This will overwrite your existing board data with the backup file. Do you want to proceed?")) {
                    state.jobs = parsed.jobs || [];
                    state.resumes = parsed.resumes || [];
                    state.settings = parsed.settings || { apiKey: "", useMock: true };
                    saveState();
                    showToast("Backup state restored successfully!");
                    setTimeout(() => window.location.reload(), 1000);
                }
            } else {
                alert("Invalid backup file. Could not find jobs array.");
            }
        } catch(err) {
            alert("Failed to parse JSON file. Error: " + err.message);
        }
    };
    reader.readAsText(file);
}


// --- INTERVIEW SCHEDULE TIMELINE ENGINE ---
function renderInterviewTimeline() {
    const timelineDeck = document.getElementById('timelineDeck');
    if (!timelineDeck) return;

    timelineDeck.innerHTML = '';
    const now = new Date();
    const scheduledJobs = state.jobs.filter(j => j.interviewDate);
    
    if (scheduledJobs.length === 0) {
        timelineDeck.innerHTML = `
            <div style="text-align: center; padding: 40px 0; background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); border-radius: var(--radius-lg); margin-top: 10px;">
                <i data-lucide="calendar" style="width: 48px; height: 48px; color: var(--text-muted); margin-bottom: 12px;"></i>
                <h3>No Interviews Scheduled</h3>
                <p class="help-text" style="margin: 8px 0 16px 0; max-width: 320px; margin-left: auto; margin-right: auto;">Open any job card on your board and select an Interview Schedule date to track it here.</p>
            </div>
        `;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    const upcoming = [];
    const past = [];

    scheduledJobs.forEach(job => {
        const iDate = new Date(job.interviewDate);
        if (iDate >= now) {
            upcoming.push({ job, date: iDate });
        } else {
            past.push({ job, date: iDate });
        }
    });

    upcoming.sort((a, b) => a.date - b.date);
    past.sort((a, b) => b.date - a.date);

    let html = '';

    if (upcoming.length > 0) {
        html += `<h3 style="font-size:12px; font-weight:600; text-transform:uppercase; color:var(--color-interviewing); letter-spacing:0.05em; margin-bottom:12px; margin-top: 10px;">Upcoming Schedule (${upcoming.length})</h3>`;
        upcoming.forEach(item => {
            html += getTimelineCardHtml(item.job, item.date, false);
        });
    }

    if (past.length > 0) {
        html += `<h3 style="font-size:12px; font-weight:600; text-transform:uppercase; color:var(--text-muted); letter-spacing:0.05em; margin-bottom:12px; margin-top:24px;">Past Interviews (${past.length})</h3>`;
        past.forEach(item => {
            html += getTimelineCardHtml(item.job, item.date, true);
        });
    }

    timelineDeck.innerHTML = html;
    if (window.lucide) window.lucide.createIcons();
}

function getTimelineCardHtml(job, dateObj, isPast) {
    const timeStr = dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const dayStr = dateObj.getDate();
    const monthStr = dateObj.toLocaleString('en-IN', { month: 'short' });
    const weekdayStr = dateObj.toLocaleString('en-IN', { weekday: 'short' });
    
    let badgeText = '';
    let badgeClass = '';
    if (isPast) {
        badgeText = 'Completed / Passed';
        badgeClass = 'badge-passed';
    } else {
        const diffDays = Math.ceil((dateObj - new Date()) / (1000 * 60 * 60 * 24));
        const isToday = new Date().toDateString() === dateObj.toDateString();
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const isTomorrow = tomorrow.toDateString() === dateObj.toDateString();
        
        if (isToday) {
            badgeText = '⚡ Today';
            badgeClass = 'badge-today';
        } else if (isTomorrow) {
            badgeText = '⚡ Tomorrow';
            badgeClass = 'badge-tomorrow';
        } else if (diffDays <= 7) {
            badgeText = `In ${diffDays} days`;
            badgeClass = 'badge-soon';
        } else {
            badgeText = `${weekdayStr}, ${dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
            badgeClass = 'badge-future';
        }
    }

    return `
        <div class="timeline-card" style="display: flex; align-items: center; gap: 20px; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 16px 20px; transition: var(--transition-fast);">
            <div class="timeline-date-block" style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 56px; height: 56px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: var(--radius-md); flex-shrink: 0; text-align: center;">
                <span style="font-size: 18px; font-weight: 800; font-family: 'Outfit'; color: var(--text-primary); line-height: 1;">${dayStr}</span>
                <span style="font-size: 9px; text-transform: uppercase; font-weight: 700; color: var(--accent-indigo); margin-top: 2px;">${monthStr}</span>
            </div>

            <div style="flex-grow: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 4px;">
                    <h3 style="font-size: 14.5px; font-weight: 600; color: var(--text-primary); margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 280px;">${escapeHTML(job.title)}</h3>
                    <span class="interview-badge ${badgeClass}" style="flex-shrink: 0;">${badgeText}</span>
                </div>
                <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; display: flex; align-items: center; gap: 12px;">
                    <span><i data-lucide="building" style="width: 12px; height: 12px; vertical-align: middle; margin-right: 4px; color: var(--text-muted);"></i>${escapeHTML(job.company)}</span>
                    <span><i data-lucide="clock" style="width: 12px; height: 12px; vertical-align: middle; margin-right: 4px; color: var(--text-muted);"></i>${timeStr}</span>
                </div>
                <div class="job-card-meta" style="margin: 0; font-size: 10.5px;">
                    <span class="job-card-tag"><i data-lucide="map-pin"></i>${escapeHTML(job.location)}</span>
                    <span class="job-card-tag"><i data-lucide="dollar-sign"></i>${escapeHTML(job.salary)}</span>
                </div>
            </div>

            <div style="display: flex; gap: 8px; flex-shrink: 0; align-items: center;">
                <button class="btn btn-outline" onclick="openDetailPanel('${job.id}'); switchTab('tab-prep');" style="padding: 6px 12px; font-size: 11px; display: flex; align-items: center; gap: 6px; height: 32px; border-radius: var(--radius-sm);">
                    <i data-lucide="zap" style="width: 12px; height: 12px; color: var(--color-interviewing);"></i><span>Prep Sheets</span>
                </button>
                <button class="btn btn-outline" onclick="openDetailPanel('${job.id}'); switchTab('tab-practice');" style="padding: 6px 12px; font-size: 11px; display: flex; align-items: center; gap: 6px; height: 32px; border-radius: var(--radius-sm);">
                    <i data-lucide="help-circle" style="width: 12px; height: 12px; color: var(--accent-indigo);"></i><span>Practice</span>
                </button>
                <button class="btn btn-icon" onclick="openDetailPanel('${job.id}')" style="width: 32px; height: 32px; border-radius: var(--radius-sm);">
                    <i data-lucide="arrow-right" style="width: 14px; height: 14px;"></i>
                </button>
            </div>
        </div>
    `;
}

// Start the Application
window.onload = init;
