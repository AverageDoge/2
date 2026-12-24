// -------------------- FORUM --------------------

// -------------------- 1. INJECT MODAL & CSS --------------------
if (!document.getElementById("forum-modal")) {
    const forumModalDiv = document.createElement("div");
    forumModalDiv.innerHTML = `
    <div id="forum-modal" class="modal hidden">
        <style>
            /* --- FORUM MODAL WRAPPER --- */
            #forum-modal .forum-shell {
                display: flex;
                flex-direction: column;
                width: 1380px;
                max-width: 96vw;
                height: 930px;
                max-height: 90vh;
                background: #f1f3f4;
                border-radius: 10px;
                overflow: hidden;
                box-shadow: 0 6px 28px rgba(0,0,0,0.28);
                font-family: 'Segoe UI', Roboto, Arial, sans-serif;
                position: relative;
            }

            /* --- TOP BAR --- */
            #forum-modal .fm-topbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                background: #202124;
                padding: 0 16px;
                height: 52px;
                flex-shrink: 0;
            }
            #forum-modal .fm-logo {
                display: flex;
                align-items: center;
                gap: 9px;
                color: #fff;
                font-size: 20px;
                font-weight: 700;
                letter-spacing: -0.3px;
                user-select: none;
            }
            #forum-modal .fm-logo span.fm-icon {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                background: #1a73e8;
                border-radius: 6px;
                width: 30px;
                height: 22px;
                font-size: 13px;
            }
            #forum-modal .fm-actions {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            #forum-modal .fm-newtab {
                color: #bdc1c6;
                font-size: 13px;
                text-decoration: none;
                padding: 5px 9px;
                border-radius: 4px;
                transition: color 0.15s, background 0.15s;
            }
            #forum-modal .fm-newtab:hover {
                color: #fff;
                background: rgba(255,255,255,0.1);
            }

            /* --- IFRAME AREA --- */
            #forum-modal .fm-content {
                flex: 1;
                position: relative;
                background: #fff;
                overflow: hidden;
            }
            #forum-modal .fm-content iframe {
                width: 100%;
                height: 100%;
                border: none;
                display: block;
            }

            /* --- LOADING OVERLAY --- */
            #forum-modal .fm-loading {
                position: absolute;
                inset: 0;
                background: #f8f9fa;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 14px;
                color: #5f6368;
                font-size: 14px;
                z-index: 2;
                transition: opacity 0.4s;
            }
            #forum-modal .fm-loading.hidden { opacity: 0; pointer-events: none; }
            #forum-modal .fm-spinner {
                width: 36px;
                height: 36px;
                border: 3px solid #dadce0;
                border-top-color: #1a73e8;
                border-radius: 50%;
                animation: fm-spin 0.8s linear infinite;
            }
            @keyframes fm-spin { to { transform: rotate(360deg); } }

            /* --- CLOSE BUTTON --- */
            #forum-modal .fm-close {
                background: none;
                border: none;
                color: #bdc1c6;
                font-size: 22px;
                cursor: pointer;
                line-height: 1;
                padding: 4px 6px;
                border-radius: 4px;
                transition: color 0.15s, background 0.15s;
            }
            #forum-modal .fm-close:hover {
                color: #fff;
                background: rgba(255,255,255,0.1);
            }
        </style>

        <div class="forum-shell">

            <!-- Top bar -->
            <div class="fm-topbar">
                <div class="fm-logo">
                    <span class="fm-icon">💬</span>
                    <span>Roogle Forum</span>
                </div>
                <div class="fm-actions">
                    <a class="fm-newtab" id="forum-newtab-link" href="https://averagedoge.github.io/Forum-V1/" target="_blank" rel="noopener" title="Open the forum in its own tab">Open in new tab ↗</a>
                    <button class="fm-close" id="forum-close-btn" title="Close">&times;</button>
                </div>
            </div>

            <!-- Content: iframe -->
            <div class="fm-content">
                <div class="fm-loading" id="forum-loading">
                    <div class="fm-spinner"></div>
                    <span>Loading Forum...</span>
                </div>
                <!-- allow-modals is needed: the forum uses a password prompt, alerts and delete confirmations.
                     allow-same-origin keeps the forum on its own web address so its server accepts it. -->
                <iframe
                    id="forum-iframe"
                    src="about:blank"
                    sandbox="allow-scripts allow-forms allow-popups allow-same-origin allow-modals"
                    title="Roogle Forum"
                ></iframe>
            </div>

        </div>
    </div>
    `;
    document.body.appendChild(forumModalDiv);
}

// -------------------- 2. OPEN / CLOSE LOGIC --------------------
const FORUM_URL = "https://averagedoge.github.io/Forum-V1/";

function openForum() {
    const modal    = document.getElementById("forum-modal");
    const iframe   = document.getElementById("forum-iframe");
    const loading  = document.getElementById("forum-loading");

    if (!modal) return;

    // Lazy-load the iframe only when opened
    if (iframe.src === "about:blank" || iframe.src === "") {
        loading.classList.remove("hidden");
        iframe.onload = () => loading.classList.add("hidden");
        iframe.src = FORUM_URL;
    }

    modal.classList.remove("hidden");

    // Close sidebar on mobile
    const sidebar = document.getElementById("sidebar");
    if (window.innerWidth < 800 && sidebar) sidebar.classList.remove("open");
}

function closeForum() {
    const modal = document.getElementById("forum-modal");
    if (modal) modal.classList.add("hidden");
}

// Close button
const forumCloseBtn = document.getElementById("forum-close-btn");
if (forumCloseBtn) forumCloseBtn.addEventListener("click", closeForum);

// Click backdrop to close
const forumModalEl = document.getElementById("forum-modal");
if (forumModalEl) {
    forumModalEl.addEventListener("click", (e) => {
        if (e.target === forumModalEl) closeForum();
    });
}

// Escape key closes it too
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && forumModalEl && !forumModalEl.classList.contains("hidden")) closeForum();
});

// -------------------- 3. WIRE SIDEBAR BUTTON --------------------
const btnForumSidebar = document.getElementById("btn-forum-sidebar");
if (btnForumSidebar) btnForumSidebar.addEventListener("click", openForum);
