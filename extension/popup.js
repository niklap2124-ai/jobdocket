document.addEventListener("DOMContentLoaded", () => {
  const statusBanner = document.getElementById("statusBanner");
  const statusText = document.getElementById("statusText");
  const spinner = document.getElementById("spinner");
  const form = document.getElementById("scrapedForm");

  // DOM fields
  const titleInput = document.getElementById("jobTitle");
  const companyInput = document.getElementById("jobCompany");
  const locationInput = document.getElementById("jobLocation");
  const salaryInput = document.getElementById("jobSalary");
  const linkInput = document.getElementById("jobLink");
  const descInput = document.getElementById("jobDesc");

  // Clean URL helper for comparison (keeps unique job IDs)
  function cleanUrlForCompare(url) {
    if (!url) return "";
    try {
      const u = new URL(url);
      let cleaned = u.hostname + u.pathname;
      
      // Preserve unique job ID for LinkedIn search view
      if (u.hostname.includes("linkedin.com")) {
        const jobId = u.searchParams.get("currentJobId");
        if (jobId) {
          cleaned += "?currentJobId=" + jobId;
        }
      }
      
      // Preserve unique job ID for Indeed
      if (u.hostname.includes("indeed.com")) {
        const jk = u.searchParams.get("jk") || u.searchParams.get("vjk");
        if (jk) {
          cleaned += "?jk=" + jk;
        }
      }
      
      return cleaned.toLowerCase().replace(/\/$/, "");
    } catch (e) {
      return url.toLowerCase().replace(/\/$/, "");
    }
  }

  // Query active tab and check cache
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || tabs.length === 0) {
      showError("No active browser window detected.");
      return;
    }

    const activeTab = tabs[0];
    const url = activeTab.url || "";

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      showError("Please open a job posting page on LinkedIn or Naukri to scrape.");
      return;
    }

    // Check if URL is already tracked in JobDocket
    chrome.storage.local.get(["jobdocket_tracked_jobs"], (result) => {
      const trackedJobs = result.jobdocket_tracked_jobs || [];
      const cleanActiveUrl = cleanUrlForCompare(url);

      const matchedJob = trackedJobs.find(job => {
        return job.url && cleanUrlForCompare(job.url) === cleanActiveUrl;
      });

      if (matchedJob) {
        // Job is already tracked! Show update overlay
        showSuccess("This application is already being tracked!");
        showUpdateUi(matchedJob);
      } else {
        // Under limit or premium. Scrape!
        runScraper(activeTab);
      }
    });
  });

  // Run scraper script on target page
  function runScraper(activeTab) {
    chrome.scripting.executeScript(
      {
        target: { tabId: activeTab.id },
        files: ["content-scraper.js"]
      },
      (results) => {
        if (chrome.runtime.lastError || !results || results.length === 0) {
          console.error("Scraper injection error:", chrome.runtime.lastError);
          showError("Failed to parse the page automatically. You can fill out details manually below.");
          showForm({
            title: "",
            company: "",
            location: "",
            salary: "",
            link: activeTab.url,
            description: ""
          });
          return;
        }

        // Successfully scraped
        const scrapedData = results[0].result;
        if (scrapedData && scrapedData.error) {
          showError(scrapedData.error);
          return;
        }

        showSuccess("Scraped successfully! Review and edit if needed.");
        showForm(scrapedData);
      }
    );
  }

  // Render the Update Pipeline Overlay
  function showUpdateUi(job) {
    const updateSection = document.getElementById("updateSection");
    const titleLabel = document.getElementById("trackedTitle");
    const companyLabel = document.getElementById("trackedCompany");
    const statusBadge = document.getElementById("trackedStatusBadge");
    const statusSelect = document.getElementById("updateStatus");
    const btnUpdate = document.getElementById("btnUpdateStatus");

    updateSection.classList.remove("hidden");
    titleLabel.textContent = job.title;
    companyLabel.textContent = job.company;
    statusBadge.textContent = job.status.toUpperCase();
    statusSelect.value = job.status;

    // Apply color styling to current status badge
    statusBadge.style.background = `var(--color-${job.status})`;
    statusBadge.style.borderColor = `var(--color-${job.status})`;
    statusBadge.style.color = "#ffffff";

    btnUpdate.addEventListener("click", () => {
      const newStatus = statusSelect.value;
      const updatePayload = {
        id: job.id,
        title: job.title,
        company: job.company,
        status: newStatus,
        updateOnly: true
      };

      chrome.storage.local.set({ pending_import_job: updatePayload }, () => {
        redirectToBoard();
      });
    });
  }

  // Redirect to Dashboard Tab
  function redirectToBoard() {
    // Check for production Pages tab first, then fall back to local (localhost or 127.0.0.1 on any port)
    chrome.tabs.query({ url: "https://niklap2124-ai.github.io/jobdocket/*" }, (pagesTabs) => {
      if (pagesTabs && pagesTabs.length > 0) {
        chrome.tabs.update(pagesTabs[0].id, { active: true }, () => {
          window.close();
        });
      } else {
        chrome.tabs.query({ url: "http://localhost/*" }, (localTabs) => {
          if (localTabs && localTabs.length > 0) {
            chrome.tabs.update(localTabs[0].id, { active: true }, () => {
              window.close();
            });
          } else {
            chrome.tabs.query({ url: "http://127.0.0.1/*" }, (ipTabs) => {
              if (ipTabs && ipTabs.length > 0) {
                chrome.tabs.update(ipTabs[0].id, { active: true }, () => {
                  window.close();
                });
              } else {
                // Default to opening the production GitHub Pages URL
                chrome.tabs.create({ url: "https://niklap2124-ai.github.io/jobdocket/" }, () => {
                  window.close();
                });
              }
            });
          }
        });
      }
    });
  }

  // Handle Form Submission for new applications
  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const jobToSave = {
      title: titleInput.value.trim(),
      company: companyInput.value.trim(),
      location: locationInput.value.trim(),
      salary: salaryInput.value.trim(),
      link: linkInput.value.trim(),
      description: descInput.value.trim()
    };

    chrome.storage.local.set({ pending_import_job: jobToSave }, () => {
      redirectToBoard();
    });
  });

  // Helper UI functions
  function showError(msg) {
    spinner.style.display = "none";
    statusBanner.style.background = "rgba(248, 113, 113, 0.15)";
    statusBanner.style.borderColor = "rgba(248, 113, 113, 0.3)";
    statusBanner.style.color = "#f87171";
    statusText.textContent = msg;
  }

  function showSuccess(msg) {
    spinner.style.display = "none";
    statusBanner.style.background = "rgba(52, 211, 153, 0.1)";
    statusBanner.style.borderColor = "rgba(52, 211, 153, 0.25)";
    statusBanner.style.color = "#34d399";
    statusText.textContent = msg;
  }

  // Populate data
  function showForm(data) {
    form.classList.remove("hidden");
    
    titleInput.value = data.title || "";
    companyInput.value = data.company || "";
    locationInput.value = data.location || "";
    salaryInput.value = data.salary || "";
    linkInput.value = data.link || "";
    descInput.value = data.description || "";
  }
});
