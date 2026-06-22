// This content script runs on http://localhost:8080/*
// It handles checking the chrome.storage queue for a job to import/update and caching the list of active jobs in Chrome storage.

function checkAndImportJob() {
    chrome.storage.local.get(["pending_import_job"], function (result) {
        const rawJob = result.pending_import_job;
        if (!rawJob) return; // Nothing to import/update

        console.log("[JobDocket Extension] Pending action detected:", rawJob);

        try {
            // Get existing jobs
            let jobs = [];
            const savedJobs = localStorage.getItem("jobdocket_jobs");
            if (savedJobs) {
                jobs = JSON.parse(savedJobs);
            }

            // 1. HANDLE STATUS UPDATE ONLY
            if (rawJob.updateOnly) {
                const matchedIdx = jobs.findIndex(j => j.id === rawJob.id);
                if (matchedIdx !== -1) {
                    jobs[matchedIdx].status = rawJob.status;
                    
                    // Save back
                    localStorage.setItem("jobdocket_jobs", JSON.stringify(jobs));
                    
                    // Sync to extension cache
                    syncTrackedJobsToExtension(jobs);

                    // Clear queue from chrome storage
                    chrome.storage.local.remove("pending_import_job", function () {
                        console.log("[JobDocket Extension] Update completed. Queue cleared.");
                    });

                    // Dispatch event
                    setTimeout(() => {
                        window.dispatchEvent(
                            new CustomEvent("jobdocket_import", {
                                detail: {
                                    id: rawJob.id,
                                    title: rawJob.title,
                                    company: rawJob.company,
                                    status: rawJob.status,
                                    updated: true
                                }
                            })
                        );
                    }, 300);
                }
                return;
            }

            // 2. HANDLE NEW APPLICATION IMPORT
            const resumeSnapshot = localStorage.getItem("jobdocket_resume") || "";

            const newJob = {
                id: Date.now().toString(),
                title: rawJob.title,
                company: rawJob.company,
                location: rawJob.location || "Remote / Unspecified",
                salary: rawJob.salary || "Not Disclosed",
                link: rawJob.link || "",
                description: rawJob.description || "",
                status: "applied",
                resumeSnapshot: resumeSnapshot,
                battleCard: null,
                dateAdded: new Date().toLocaleDateString("en-IN")
            };

            // Add to jobs array
            jobs.push(newJob);

            // Write back to localStorage
            localStorage.setItem("jobdocket_jobs", JSON.stringify(jobs));

            // Sync to extension cache
            syncTrackedJobsToExtension(jobs);

            // Clear queue from chrome storage
            chrome.storage.local.remove("pending_import_job", function () {
                console.log("[JobDocket Extension] Import completed successfully. Queue cleared.");
            });

            // Dispatch event to app.js
            setTimeout(() => {
                window.dispatchEvent(
                    new CustomEvent("jobdocket_import", {
                        detail: {
                            id: newJob.id,
                            title: newJob.title,
                            company: newJob.company,
                            updated: false
                        }
                    })
                );
            }, 300);

        } catch (e) {
            console.error("[JobDocket Extension] Import/Update failed:", e);
        }
    });
}

// Sync jobs helper to write to extension storage
function syncTrackedJobsToExtension(jobs) {
    const listToCache = (jobs || []).map(j => ({
        id: j.id,
        url: j.link,
        company: j.company,
        title: j.title,
        status: j.status
    }));
    chrome.storage.local.set({ jobdocket_tracked_jobs: listToCache }, () => {
        console.log("[JobDocket Extension] Sync complete. Tracked jobs in extension:", listToCache.length);
    });
}

// Sync premium status helper to write to webpage localStorage
function syncPremiumStatus() {
    chrome.storage.local.get(["is_premium"], function (result) {
        if (result.is_premium === true) {
            localStorage.setItem("jobdocket_is_premium", "true");
            console.log("[JobDocket Extension] Premium activated on dashboard.");
        } else {
            localStorage.removeItem("jobdocket_is_premium");
        }
        // Dispatch custom event to notify app.js
        window.dispatchEvent(new CustomEvent("jobdocket_premium_sync"));
    });
}

// Listen to chrome storage changes to sync in real-time
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") {
        if (changes.is_premium) {
            syncPremiumStatus();
        }
        // Sync tracked jobs back to web page if changed from extension popup (e.g. on clean load)
        if (changes.jobdocket_tracked_jobs) {
            window.dispatchEvent(new CustomEvent("jobdocket_state_externally_updated"));
        }
        if (changes.pending_import_job && changes.pending_import_job.newValue) {
            checkAndImportJob();
        }
    }
});

// Cache on page load immediately
function cacheOnLoad() {
    try {
        const savedJobs = localStorage.getItem("jobdocket_jobs");
        if (savedJobs) {
            syncTrackedJobsToExtension(JSON.parse(savedJobs));
        } else {
            syncTrackedJobsToExtension([]);
        }
        syncPremiumStatus();
    } catch (e) {
        console.error("[JobDocket Extension] Pre-caching failed:", e);
    }
}

// Listen to events from app.js when board is modified (e.g. card moved, deleted)
window.addEventListener("jobdocket_state_updated", (e) => {
    console.log("[JobDocket Extension] State update event caught. Syncing to extension storage...");
    const jobs = (e.detail && e.detail.jobs) ? e.detail.jobs : (e.detail || []);
    chrome.storage.local.set({ jobdocket_tracked_jobs: jobs });
});

// Listen for premium activation event from dashboard page
window.addEventListener("jobdocket_premium_activated", (e) => {
    chrome.storage.local.set({ 
        is_premium: true, 
        premium_email: e.detail.email, 
        premium_key: e.detail.key 
    }, () => {
        console.log("[JobDocket Extension] Premium status synchronized from dashboard page.");
    });
});

// Run checks on load
cacheOnLoad();
checkAndImportJob();
