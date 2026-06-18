// This script runs on the active tab of LinkedIn, Naukri, Indeed, or any general webpage.
// It scrapes metadata and the job description, returning a structured object.

function scrapeJobDetails() {
    const url = window.location.href;

    function getQuerySelectorTarget() {
        const iframe = document.querySelector("iframe[name='vjs-container-iframe'], iframe#vjs-container-iframe, iframe[src*='viewjob']");
        try {
            if (iframe && iframe.contentDocument) {
                return iframe.contentDocument;
            }
        } catch (e) {
            console.warn("Iframe access blocked by CORS or not loaded:", e);
        }
        return document;
    }
    const doc = getQuerySelectorTarget();

    // Check if user is on a search results page or list page instead of job details
    if (url.includes("naukri.com") && !url.includes("/job-listings-")) {
        return {
            error: "You are on a Naukri search list page. Please click on a specific job to open its detail page before scraping."
        };
    }

    if (url.includes("linkedin.com") && url.includes("/jobs/search") && !doc.querySelector(".jobs-search__job-details, .jobs-description-content, #job-details, [class*='job-details']")) {
        return {
            error: "Please select a specific job from the list to load its details pane before scraping."
        };
    }

    if (url.includes("indeed.com") && !url.includes("/viewjob") && !url.includes("/rc/clk") && !doc.querySelector("#jobDescriptionText, [class*='jobDescriptionText']")) {
        return {
            error: "Please click on a specific job to open its details before scraping."
        };
    }

    // Validation helper to filter out dates, applicant counts, employee counts, or job modes from locations
    function isValidLocation(loc) {
        if (!loc) return false;
        const clean = loc.toLowerCase().trim();
        
        // Exclude terms that represent timestamps, counts, seniority, job types, or salary
        const blacklistedKeywords = [
            "ago", "posted", "applicant", "applicants", "view", "views", 
            "employee", "employees", "active", "hour", "hours", "day", "days", 
            "week", "weeks", "month", "months", "repost", "reposted", "re-posted", 
            "level", "full-time", "part-time", "contract", "internship", "temporary", 
            "volunteer", "salary", "lpa", "p.a.", "pa", "lakh", "connections", 
            "alumni", "school", "skills", "match", "matched",
            "apply", "save", "share", "report", "send", "message", "contact", 
            "recruit", "recruiter", "hiring", "careers", "career", "about", 
            "description", "details", "overview", "benefits", "reviews", "rating", 
            "ratings", "jobs", "job", "search", "find", "similar", "alert", "alerts",
            "bookmark", "close", "cancel", "submit", "login", "register", "signup"
        ];

        for (const word of blacklistedKeywords) {
            if (new RegExp("\\b" + word + "\\b", "i").test(clean)) {
                return false;
            }
        }
        
        // Exclude purely numbers
        if (/^\d+$/.test(clean)) return false;
        
        return true;
    }

    function isCompanyMatch(text, company) {
        if (!text || !company) return false;
        const t = text.toLowerCase().trim();
        const c = company.toLowerCase().trim();
        
        // Remove common suffixes to match base names
        const cleanT = t.replace(/\b(inc|corp|co|ltd|gmbh|llc|limited|corporation|solutions|technologies|tech|india|global)\b/gi, "").trim();
        const cleanC = c.replace(/\b(inc|corp|co|ltd|gmbh|llc|limited|corporation|solutions|technologies|tech|india|global)\b/gi, "").trim();
        
        if (cleanT === cleanC) return true;
        if (cleanT.length > 2 && cleanC.includes(cleanT)) return true;
        if (cleanC.length > 2 && cleanT.includes(cleanC)) return true;
        return false;
    }

    function cleanCompanyName(comp) {
        if (!comp) return "";
        let c = comp;
        if (c.includes("·")) c = c.split("·")[0].trim();
        if (c.includes("\n")) c = c.split("\n")[0].trim();
        c = c.replace(/\s+/g, " ").trim();
        c = c.replace(/\s*\d\.\d\s*$/g, "").trim();
        c = c.replace(/\s*\(\d+\s*Reviews\)/gi, "").trim();
        c = c.replace(/\s*\d+\s*Reviews/gi, "").trim();
        return c;
    }

    function scrapeLocationByIcon() {
        const icons = doc.querySelectorAll("svg, i, span, img");
        for (const icon of icons) {
            const iconStr = (icon.className + " " + icon.id + " " + (icon.innerHTML || "")).toLowerCase();
            if (iconStr.includes("map-pin") || iconStr.includes("marker") || iconStr.includes("location-pin") || iconStr.includes("pin-icon") || (icon.tagName === "svg" && icon.innerHTML.includes("M12 2C8.13 2 5 5.13 5 9"))) {
                let parent = icon.parentElement;
                for (let depth = 0; depth < 3; depth++) {
                    if (!parent) break;
                    const text = (parent.innerText || parent.textContent || "").trim();
                    const cleaned = text.replace(/\s+/g, " ").trim();
                    if (cleaned && cleaned.length > 2 && cleaned.length < 80 && isValidLocation(cleaned)) {
                        return cleaned;
                    }
                    parent = parent.parentElement;
                }
            }
        }
        return "";
    }

    function scanForLocation(company) {
        const iconLoc = scrapeLocationByIcon();
        if (iconLoc && (!company || !isCompanyMatch(iconLoc, company))) {
            return iconLoc;
        }

        const wildcardSelectors = [
            "[class*='location']",
            "[class*='Location']",
            "[class*='locDesignation']",
            "[class*='companyLocation']",
            "[data-testid*='location']",
            "[data-testid*='Location']",
            ".jobs-details-top-card__bullet",
            ".topcard__flavor--metadata"
        ];
        
        for (const sel of wildcardSelectors) {
            const elements = doc.querySelectorAll(sel);
            for (const el of elements) {
                if (el.tagName === "BODY" || el.tagName === "HTML" || el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
                let text = (el.innerText || el.textContent || "").trim();
                if (!text || text.length > 100) continue;
                
                text = text.replace(/\s+/g, " ").trim();
                
                if (text.includes("·") || text.includes("•") || text.includes("▪") || text.includes("|")) {
                    const parts = text.split(/[\u00b7\u2022\u25aa|•]/);
                    for (const part of parts) {
                        const trimmed = part.trim();
                        if (trimmed && trimmed.length > 2 && isValidLocation(trimmed) && (!company || !isCompanyMatch(trimmed, company))) {
                            return trimmed;
                        }
                    }
                } else {
                    if (text.length > 2 && isValidLocation(text) && (!company || !isCompanyMatch(text, company))) {
                        return text;
                    }
                }
            }
        }
        return "";
    }

    // Helper to get text from selectors or class keywords
    function getElementText(selectors, classKeywords = []) {
        for (const selector of selectors) {
            const el = doc.querySelector(selector);
            if (el) {
                const text = (el.innerText || el.textContent || "").trim();
                if (text) return text;
            }
        }
        
        for (const keyword of classKeywords) {
            const el = doc.querySelector(`[class*="${keyword}"]`);
            if (el) {
                const text = (el.innerText || el.textContent || "").trim();
                if (text) return text;
            }
        }
        
        return "";
    }

    function cleanText(text) {
        if (!text) return "";
        return text
            .replace(/\r\n/g, "\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
    }

    // --- 1. LINKEDIN SCRAPER ---
    function scrapeLinkedIn() {
        let title = "";
        let company = "";
        let location = "";
        let salary = "Not Disclosed";
        let description = "";

        // Title
        const titleEl = doc.querySelector(
            ".job-details-jobs-unified-top-card__job-title, .jobs-details-top-card__job-title, .jobs-details__main-title, h1.top-card-layout__title, h1"
        );
        if (titleEl) title = titleEl.innerText || titleEl.textContent || "";

        // Company
        const companyEl = doc.querySelector(
            ".job-details-jobs-unified-top-card__company-name a, .job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name a, .jobs-unified-top-card__company-name, .topcard__org-name-link, .jobs-details-top-card__company-url"
        );
        if (companyEl) company = companyEl.innerText || companyEl.textContent || "";
        company = cleanCompanyName(company);
        if (!company || company === "Unknown Company") {
            const generic = scrapeGeneric();
            company = cleanCompanyName(generic.company);
        }

        // Location - Query and select the first valid text item
        const locSelectors = [
            ".job-details-jobs-unified-top-card__location",
            "[class*='unified-top-card__location']",
            "[class*='primary-description']",
            ".topcard__flavor--metadata",
            ".jobs-details-top-card__bullet",
            ".top-card-layout__first-subline span"
        ];
        
        for (const selector of locSelectors) {
            const elements = doc.querySelectorAll(selector);
            for (const el of elements) {
                let text = (el.innerText || el.textContent || "").trim();
                if (!text) continue;
                
                // Split by common separators (bullets, newlines, pipes) if present
                if (text.includes("·") || text.includes("•") || text.includes("▪") || text.includes("|") || text.includes("\n")) {
                    const parts = text.split(/[\u00b7\u2022\u25aa|•\n]/);
                    for (const part of parts) {
                        const trimmedPart = part.trim();
                        if (isValidLocation(trimmedPart) && !isCompanyMatch(trimmedPart, company) && trimmedPart.length > 2) {
                            location = trimmedPart;
                            break;
                        }
                    }
                } else {
                    if (isValidLocation(text) && !isCompanyMatch(text, company) && text.length > 2) {
                        location = text;
                        break;
                    }
                }
            }
            if (location) break;
        }

        // Salary (Check insight items containing currency or pay details)
        const insights = doc.querySelectorAll(".job-details-jobs-unified-top-card__job-insight, .jobs-details-top-card__job-insight");
        insights.forEach(el => {
            const text = (el.innerText || el.textContent || "").trim();
            if (/(\$|₹|LPA|salary|pay|compensation)/i.test(text)) {
                salary = text;
            }
        });

        // Description
        const descEl = doc.querySelector(
            "#job-details, .show-more-less-html__markup, .jobs-description__content, .jobs-box__html-content, .jobs-description-content__text"
        );
        if (descEl) description = descEl.innerText || descEl.textContent || "";

        return { title, company, location, salary, description };
    }

    // --- 2. NAUKRI SCRAPER ---
    function scrapeNaukri() {
        let title = "";
        let company = "";
        let location = "";
        let salary = "Not Disclosed";
        let description = "";

        // Title
        const titleEl = doc.querySelector(".jd-header-title, [class*='jd-header-title'], h1");
        if (titleEl) title = titleEl.innerText || titleEl.textContent || "";

        // Company
        const companyEl = doc.querySelector(".jd-header-comp-name a, .jd-header-comp-name, [class*='jd-header-comp-name'], .comp-name-yop, [class*='comp-name']");
        if (companyEl) company = companyEl.innerText || companyEl.textContent || "";
        company = cleanCompanyName(company);
        if (!company || company === "Unknown Company") {
            const generic = scrapeGeneric();
            company = cleanCompanyName(generic.company);
        }

        // Metadata elements check
        const statElements = doc.querySelectorAll(
            ".jd-header-comp-meta span, .jd-stats span, .expDesignation, .salaryDesignation, .locDesignation, .exp, .salary, .loc"
        );
        statElements.forEach(el => {
            const text = (el.innerText || el.textContent || "").trim();
            if (!text || text.length > 80) return;

            const isExp = /(\d+-\d+|\d+\+?)\s*(yrs|yr|years|year|experience|exp)/i.test(text);
            const isSalary = /(\bNot\s*Disclosed\b|\bNotDisclosed\b|₹|\$|Rs\.?|LPA|P\.A\.?|lakh|thousand|salary)/i.test(text);
            const isLoc = !isExp && !isSalary && isValidLocation(text) && text.length > 2;

            if (isSalary) {
                let cleanSal = text;
                if (/(\d+-\d+|\d+\+?)\s*(yrs|yr|years|year)/i.test(cleanSal)) {
                    cleanSal = cleanSal.replace(/(\d+-\d+|\d+\+?)\s*(yrs|yr|years|year|experience|exp)/gi, "").trim();
                }
                if (cleanSal.length > 2) salary = cleanSal;
            } else if (isLoc && !location) {
                location = text;
            }
        });

        // Description
        const descEl = doc.querySelector(".job-desc, .jd-desc, section.job-desc, [class*='job-desc'], [class*='jd-desc'], .job-description");
        if (descEl) description = descEl.innerText || descEl.textContent || "";

        return { title, company, location, salary, description };
    }

    // --- 3. INDEED SCRAPER ---
    function scrapeIndeed() {
        let title = "";
        let company = "";
        let location = "";
        let salary = "Not Disclosed";
        let description = "";

        // Title
        const titleEl = doc.querySelector("h1.jobsearch-JobInfoHeader-title, h1");
        if (titleEl) title = titleEl.innerText || titleEl.textContent || "";

        // Company
        const companyEl = doc.querySelector("[data-testid='inlineHeader-companyName'], a[href*='/cmp/'], [data-company-name='true'], .jobsearch-CompanyReview--heading a, .jobsearch-InlineCompanyRating a, .jobsearch-InlineCompanyRating, [class*='InlineCompanyRating'], [class*='companyName']");
        if (companyEl) company = companyEl.innerText || companyEl.textContent || "";
        company = cleanCompanyName(company);
        if (!company || company === "Unknown Company") {
            const generic = scrapeGeneric();
            company = cleanCompanyName(generic.company);
        }

        // Location
        const indeedLocSelectors = [
            "[data-testid='inlineHeader-companyLocation']",
            "[data-testid='inline-header-location']",
            "#jobLocationSection",
            ".jobsearch-JobInfoHeader-companyLocation",
            "[class*='companyLocation']"
        ];
        for (const sel of indeedLocSelectors) {
            const el = doc.querySelector(sel);
            if (el) {
                let text = (el.innerText || el.textContent || "").trim();
                if (text) {
                    if (text.includes("\n") || text.includes("•") || text.includes("·") || text.includes("|")) {
                        const parts = text.split(/[\n•·|]/);
                        for (const part of parts) {
                            const trimmedPart = part.trim();
                            if (isValidLocation(trimmedPart) && !isCompanyMatch(trimmedPart, company) && trimmedPart.length > 2) {
                                location = trimmedPart;
                                break;
                            }
                        }
                    } else {
                        if (isValidLocation(text) && !isCompanyMatch(text, company) && text.length > 2) {
                            location = text;
                            break;
                        }
                    }
                }
            }
            if (location) break;
        }

        // Salary
        const salEl = doc.querySelector("#salaryInfoAndJobType, .jobsearch-JobMetadataHeader-item");
        if (salEl) salary = salEl.innerText || salEl.textContent || "";

        // Description
        const descEl = doc.querySelector("#jobDescriptionText");
        if (descEl) description = descEl.innerText || descEl.textContent || "";

        return { title, company, location, salary, description };
    }

    // --- 4. GENERIC FALLBACK SCRAPER ---
    function scrapeGeneric() {
        let title = "";
        let company = "";
        let location = "";
        let salary = "Not Disclosed";
        let description = "";

        // Title fallback
        const titleSelectors = ["h1.job-title", "h1.title", "h1"];
        for (const sel of titleSelectors) {
            const el = doc.querySelector(sel);
            if (el) {
                const text = (el.innerText || el.textContent || "").trim();
                if (text) {
                    title = text;
                    break;
                }
            }
        }
        if (!title && document.title) {
            title = document.title.split("-")[0].split("|")[0].trim();
        }

        // Company fallback
        const companySelectors = [
            ".company-name", 
            ".company", 
            ".org",
            "span.companyName",
            "[class*='company-name']",
            "[class*='companyName']",
            "[class*='employer']",
            "[class*='Employer']",
            "[class*='company']",
            "[class*='Company']",
            "[class*='brand']"
        ];
        for (const sel of companySelectors) {
            const el = doc.querySelector(sel);
            if (el) {
                const text = (el.innerText || el.textContent || "").trim();
                if (text && el.tagName !== "BODY" && el.tagName !== "HTML") {
                    company = text;
                    break;
                }
            }
        }
        if (!company) {
            const ogSiteName = doc.querySelector("meta[property='og:site_name']");
            if (ogSiteName && ogSiteName.content) {
                company = ogSiteName.content.trim();
            }
        }

        // Location fallback
        const locSelectors = [
            ".location", 
            ".job-location", 
            ".job-location-details",
            "span.location",
            "[class*='job-location']",
            "[class*='jobLocation']",
            "[class*='Location']",
            "[class*='location']",
            "[class*='locDesignation']",
            "[class*='companyLocation']",
            "[data-testid*='location']",
            "[data-testid*='Location']",
            "[class*='address']",
            "[class*='Address']",
            "[class*='city']",
            "[class*='City']"
        ];
        for (const sel of locSelectors) {
            const el = doc.querySelector(sel);
            if (el) {
                let text = (el.innerText || el.textContent || "").trim();
                if (text && el.tagName !== "BODY" && el.tagName !== "HTML" && text.length < 100) {
                    if (text.includes("\n") || text.includes("•") || text.includes("·") || text.includes("|")) {
                        const parts = text.split(/[\n•·|]/);
                        for (const part of parts) {
                            const trimmedPart = part.trim();
                            if (isValidLocation(trimmedPart) && trimmedPart.length > 2) {
                                location = trimmedPart;
                                break;
                            }
                        }
                    } else {
                        if (isValidLocation(text) && text.length > 2) {
                            location = text;
                            break;
                        }
                    }
                }
            }
            if (location) break;
        }

        // Salary fallback
        const salarySelectors = [
            ".salary",
            ".job-salary",
            "[class*='salary']",
            "[class*='Salary']",
            "[class*='compensation']",
            "[class*='Compensation']",
            "[class*='package']",
            "[class*='Package']",
            "[class*='ctc']",
            "[class*='CTC']"
        ];
        for (const sel of salarySelectors) {
            const el = doc.querySelector(sel);
            if (el) {
                const text = (el.innerText || el.textContent || "").trim();
                if (text && el.tagName !== "BODY" && el.tagName !== "HTML" && text.length < 60) {
                    if (/(\d|₹|\$|lpa|ctc|disclosed|salary|pay|negotiable|unpaid|lakh|thousand)/i.test(text)) {
                        salary = text;
                        break;
                    }
                }
            }
        }

        // Description fallback
        const descSelectors = [
            ".job-description", 
            ".description", 
            "#description", 
            ".job-desc", 
            ".jd-desc", 
            "article", 
            "main"
        ];
        for (const sel of descSelectors) {
            const el = doc.querySelector(sel);
            if (el) {
                const text = (el.innerText || el.textContent || "").trim();
                if (text && text.length > 80) {
                    description = text;
                    break;
                }
            }
        }

        return { title, company, location, salary, description };
    }

    // --- 5. APNA CO SCRAPER ---
    function scrapeApna() {
        let title = "";
        let company = "";
        let location = "";
        let salary = "Not Disclosed";
        let description = "";

        // Title
        const titleEl = doc.querySelector("h1");
        if (titleEl) title = titleEl.innerText || titleEl.textContent || "";

        // Spans search
        const metaSpans = Array.from(doc.querySelectorAll("span, p"));
        for (const el of metaSpans) {
            const text = (el.innerText || el.textContent || "").trim();
            if (!text || text.length > 100) continue;

            // Salary check
            if (/(\d|₹|\$|monthly|yearly|weekly)/i.test(text) && (salary === "Not Disclosed" || !salary)) {
                if (text.includes("₹") || text.includes("monthly") || text.includes("Salary")) {
                    salary = text.replace(/Fixed/i, "").trim();
                    continue;
                }
            }

            // Location check
            const isLoc = (text.includes("Region") || text.includes("Chennai") || text.includes("Bengaluru") || text.includes("Mumbai") || text.includes("Delhi") || text.includes("India") || text.includes("Tamil Nadu")) || isValidLocation(text);
            if (isLoc && !location && text.length > 2) {
                if (!/(\d|₹|\$|monthly|weekly)/i.test(text)) {
                    location = text;
                    continue;
                }
            }

            // Company check
            if (!company || company === "Unknown Company") {
                if (!location && !salary && text.length > 2 && isValidLocation(text) && text !== title) {
                    if (!/(\d|₹|\$|monthly|weekly)/i.test(text)) {
                        company = text;
                    }
                }
            }
        }

        // Fallbacks
        if (!company || company === "Unknown Company") {
            const postedByEl = Array.from(doc.querySelectorAll("span, p, div")).find(el => {
                const text = el.innerText || el.textContent || "";
                return text.includes("Job posted by");
            });
            if (postedByEl) {
                company = postedByEl.innerText.replace("Job posted by", "").trim();
            }
        }

        if (!company || company === "Unknown Company") {
            const nameLabelEl = Array.from(doc.querySelectorAll("span, p")).find(el => el.innerText.trim() === "Name");
            if (nameLabelEl && nameLabelEl.nextElementSibling) {
                company = nameLabelEl.nextElementSibling.innerText.trim();
            } else if (nameLabelEl && nameLabelEl.parentElement) {
                const text = nameLabelEl.parentElement.innerText.replace("Name", "").trim();
                if (text) company = text;
            }
        }

        if (!location || location === "Remote / Unspecified") {
            const addressLabelEl = Array.from(doc.querySelectorAll("span, p")).find(el => el.innerText.trim() === "Address");
            if (addressLabelEl && addressLabelEl.nextElementSibling) {
                location = addressLabelEl.nextElementSibling.innerText.trim();
            } else if (addressLabelEl && addressLabelEl.parentElement) {
                const text = addressLabelEl.parentElement.innerText.replace("Address", "").trim();
                if (text) location = text;
            }
        }

        // Description
        const descEl = doc.querySelector(".job-description, [class*='job-description'], .description, main, article, .job-desc");
        if (descEl) description = descEl.innerText || descEl.textContent || "";

        return { title, company, location, salary, description };
    }

    // --- MAIN ROUTER ---
    let data;
    if (url.includes("linkedin.com")) {
        data = scrapeLinkedIn();
    } else if (url.includes("naukri.com")) {
        data = scrapeNaukri();
    } else if (url.includes("indeed.com")) {
        data = scrapeIndeed();
    } else if (url.includes("apna.co")) {
        data = scrapeApna();
    } else {
        data = scrapeGeneric();
    }

    // If a validation error is returned from the step above, pass it through directly
    if (data && data.error) {
        return data;
    }

    // Specific-to-Generic fallback merging
    if (!data.title || data.title === "Job Listing" || !data.description || data.description.includes("No description could be automatically parsed")) {
        const generic = scrapeGeneric();
        if (!data.title || data.title === "Job Listing") data.title = generic.title;
        if (!data.company || data.company === "Unknown Company") data.company = generic.company;
        if (!data.location || data.location === "Remote / Unspecified") data.location = generic.location;
        if (!data.description || data.description.includes("No description could be automatically parsed")) data.description = generic.description;
    }

    // Final fallback scanning if location is still empty
    if (!data.location || data.location === "Remote / Unspecified") {
        data.location = scanForLocation(data.company);
    }

    let { title, company, location, salary, description } = data;

    // --- CLEANUP & SANITIZATION ---

    // Clean Company
    if (company) {
        if (company.includes("·")) company = company.split("·")[0].trim();
        if (company.includes("\n")) company = company.split("\n")[0].trim();
        company = company.replace(/\s+/g, " ").trim();
        company = company.replace(/\s*\d\.\d\s*$/g, "").trim();
        company = company.replace(/\s*\(\d+\s*Reviews\)/gi, "").trim();
        company = company.replace(/\s*\d+\s*Reviews/gi, "").trim();
    }

    // Clean Location
    if (location) {
        if (location.includes("·") || location.includes("•") || location.includes("▪") || location.includes("|")) {
            const parts = location.split(/[\u00b7\u2022\u25aa|•]/);
            let found = false;
            for (const part of parts) {
                const trimmed = part.trim();
                if (trimmed && !isCompanyMatch(trimmed, company) && isValidLocation(trimmed) && trimmed.length > 2) {
                    location = trimmed;
                    found = true;
                    break;
                }
            }
            if (!found) location = parts[0].trim();
        }
        if (location.includes("\n")) location = location.split("\n")[0].trim();
        location = location.replace(/\s+/g, " ").trim();
        location = location.replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
    }

    // Fallbacks
    title = (title || "").trim() || "Job Listing";
    company = (company || "").trim() || "Unknown Company";
    location = (location || "").trim() || "Remote / Unspecified";
    salary = (salary || "").trim() || "Not Disclosed";
    description = (description || "").trim();

    if (!description || description.length < 50) {
        description = "No description could be automatically parsed. Please paste it manually here.";
    }

    // Cross-leak protection
    if (company.toLowerCase() === location.toLowerCase()) {
        location = "Remote / Unspecified";
    }

    return {
        title,
        company,
        location,
        salary,
        link: url,
        description
    };
}

scrapeJobDetails();
