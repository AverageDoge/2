// -------------------- ROOGLE AI (Gemini Style) --------------------

// REPLACE THIS WITH YOUR ACTUAL CLOUDFLARE WORKER URL
const AI_ENDPOINT = "https://ai2.uraverageopdoge.workers.dev"; 

// State
let chatHistory = []; 
let chatEpoch = 0;          // bumps on "New Chat" so late replies can't leak into a new chat
let isSending = false;      // blocks double-sends
let currentAbort = null;    // lets "New Chat" cancel an in-flight request
const MAX_HISTORY_MESSAGES = 12; // matches what the Worker keeps

// Persistent anonymous ID so the Worker's daily per-user limits work (falls back to IP server-side)
function getAiUserId() {
    try {
        let id = localStorage.getItem("roogle_ai_uid");
        if (!id) {
            id = "u_" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
            localStorage.setItem("roogle_ai_uid", id);
        }
        return id;
    } catch (e) {
        return undefined;
    }
}

// Escape text so model output / web content can never inject HTML or scripts
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Safe basic formatting: escape FIRST, then add bold / inline code / line breaks
function formatAiText(text) {
    return escapeHtml(text)
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")   // Bold
        .replace(/`([^`\n]+)`/g, "<code>$1</code>")         // Inline code
        .replace(/\n/g, "<br>");                            // Newlines
}

// Pull readable error text out of a failed Worker response (e.g. 429 daily limit)
async function readAiError(response) {
    try {
        const data = await response.json();
        if (data && data.error) return data.error;
    } catch (e) {}
    return "AI Server Error";
}

function friendlyAiError(err) {
    if (!err || !err.message || err.message === "Failed to fetch") {
        return "Could not connect to Roogle AI.";
    }
    return err.message;
}

// Pull the text piece out of one streamed chunk (supports old + new Workers AI formats)
function extractChunkText(data) {
    if (typeof data.response === "string") return data.response;
    const choice = data.choices && data.choices[0];
    if (choice) {
        if (choice.delta && typeof choice.delta.content === "string") return choice.delta.content;
        if (choice.message && typeof choice.message.content === "string") return choice.message.content;
    }
    return "";
}

// -------------------- 1. INJECT MODAL & CSS --------------------
if (!document.getElementById("ai-modal")) {
    const aiModalDiv = document.createElement("div");
    aiModalDiv.innerHTML = `
    <div id="ai-modal" class="modal hidden">
        <style>
            /* --- AI MODAL LAYOUT --- */
            .ai-layout {
                display: flex;
                height: 500px;
                background: #fff;
                border-radius: 8px;
                overflow: hidden;
                font-family: 'Segoe UI', Roboto, sans-serif;
                box-shadow: 0 4px 20px rgba(0,0,0,0.2);
            }

            /* --- SIDEBAR (History) --- */
            .ai-sidebar {
                width: 200px;
                background: #f0f4f9;
                padding: 15px;
                border-right: 1px solid #e0e0e0;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .new-chat-btn {
                background: #dde3ea;
                color: #444746;
                border: none;
                padding: 10px;
                border-radius: 20px;
                cursor: pointer;
                text-align: left;
                font-size: 13px;
                font-weight: 500;
                display: flex;
                align-items: center;
                gap: 8px;
                transition: background 0.2s;
            }
            .new-chat-btn:hover { background: #cdd6e0; }

            /* --- MAIN CHAT AREA --- */
            .ai-main {
                flex: 1;
                display: flex;
                flex-direction: column;
                position: relative;
            }

            .chat-container {
                flex: 1;
                overflow-y: auto;
                padding: 20px;
                display: flex;
                flex-direction: column;
                gap: 20px;
                background: white;
            }

            /* --- BUBBLES --- */
            .msg-row { display: flex; width: 100%; }
            .msg-row.user { justify-content: flex-end; }
            .msg-row.ai { justify-content: flex-start; }

            .msg-bubble {
                max-width: 80%;
                padding: 10px 16px;
                border-radius: 18px;
                font-size: 14px;
                line-height: 1.5;
                word-wrap: break-word;
            }
            
            .msg-bubble.user {
                background: #007bff; /* Roogle Blue */
                color: white;
                border-bottom-right-radius: 4px;
            }

            .msg-bubble.ai {
                background: #f0f4f9; /* Google Grey */
                color: #1f1f1f;
                border-bottom-left-radius: 4px;
            }
            
            /* --- INPUT AREA --- */
            .input-area {
                padding: 15px;
                background: #fff;
                border-top: 1px solid #eee;
                display: flex;
                gap: 10px;
                align-items: center;
            }
            
            .ai-input {
                flex: 1;
                padding: 12px;
                border: 1px solid #ccc;
                border-radius: 24px;
                outline: none;
                font-size: 14px;
                resize: none;
                height: 46px; 
                overflow: hidden;
            }
            .ai-input:focus { border-color: #007bff; background: #fbfbfb; }

            .send-btn {
                background: #007bff;
                color: white;
                border: none;
                width: 40px;
                height: 40px;
                border-radius: 50%;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 18px;
            }
            .send-btn:hover { background: #0056b3; }
            .send-btn:disabled { background: #ccc; cursor: not-allowed; }

            /* --- SMALL SCREENS --- */
            @media (max-width: 640px) {
                .ai-layout { flex-direction: column; height: 75vh; }
                .ai-sidebar { width: auto; flex-direction: row; padding: 8px 10px; border-right: none; border-bottom: 1px solid #e0e0e0; }
                .ai-sidebar > div { display: none; }
                .msg-bubble { max-width: 90%; }
            }

            /* Markdown Styling */
            .msg-bubble.ai strong { font-weight: 700; color: #000; }
            .msg-bubble.ai code { background: #e0e0e0; padding: 2px 4px; border-radius: 4px; font-family: monospace; }
        </style>

        <div class="modal-content" style="width: 800px; max-width: 95vw; padding: 0; border: none; overflow: hidden;">
            <div style="padding: 10px 15px; border-bottom: 1px solid #eee; display:flex; justify-content:space-between; align-items:center;">
                <h2 style="margin:0; font-size: 18px; color: #5f6368;">✨ Roogle AI</h2>
                <span id="close-ai" class="close" style="font-size:24px;">&times;</span>
            </div>

            <div class="ai-layout">
                <div class="ai-sidebar">
                    <button id="ai-new-chat" class="new-chat-btn"><span>+</span> New Chat</button>
                    <div style="flex:1;"></div>
                    <div style="font-size:10px; color:#888; text-align:center;">
                        Powered by Gemma 4 <br> & Tavily Search
                    </div>
                </div>

                <div class="ai-main">
                    <div id="ai-chat-container" class="chat-container">
                        <div class="msg-row ai">
                            <div class="msg-bubble ai">Hello! I'm Roogle's AI helper. How can I help?</div>
                        </div>
                    </div>

                    <div class="input-area">
                        <input type="text" id="ai-user-input" class="ai-input" placeholder="Ask anything, or type /image a cat in space..." autocomplete="off" />
                        <button id="ai-send-btn" class="send-btn">➤</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
    `;
    document.body.appendChild(aiModalDiv);
}

// -------------------- 2. LOGIC & STREAMING --------------------
const aiModal = document.getElementById("ai-modal");
const closeAiBtn = document.getElementById("close-ai");
const chatContainer = document.getElementById("ai-chat-container");
const aiInput = document.getElementById("ai-user-input");
const aiSendBtn = document.getElementById("ai-send-btn");
const aiNewChatBtn = document.getElementById("ai-new-chat");

function openRoogleAI() {
    aiModal.classList.remove("hidden");
    aiInput.focus();
}

closeAiBtn.addEventListener("click", () => {
    aiModal.classList.add("hidden");
});

aiNewChatBtn.addEventListener("click", () => {
    chatHistory = [];
    chatEpoch++;
    if (currentAbort) currentAbort.abort();
    chatContainer.innerHTML = `
        <div class="msg-row ai">
            <div class="msg-bubble ai">Chat cleared. What's on your mind?</div>
        </div>
    `;
});

function appendMessage(role, text) {
    const row = document.createElement("div");
    row.className = `msg-row ${role}`;
    const bubble = document.createElement("div");
    bubble.className = `msg-bubble ${role}`;
    
    if (role === 'ai') {
        bubble.innerHTML = text; // Content set dynamically
    } else {
        bubble.textContent = text;
    }

    row.appendChild(bubble);
    chatContainer.appendChild(row);
    chatContainer.scrollTop = chatContainer.scrollHeight;
    return bubble; 
}

// --- IMAGE MODE: /image <prompt> ---
async function sendImage(text, signal) {
    const imgBubble = appendMessage("ai", "Generating image...");
    try {
        const response = await fetch(AI_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({
                mode: "image",
                userId: getAiUserId(),
                prompt: text.replace(/^\/image\s+/i, "")
            })
        });
        if (!response.ok) throw new Error(await readAiError(response));
        const data = await response.json();
        if (!data.image || !/^data:image\//.test(data.image)) throw new Error("No image returned.");
        imgBubble.textContent = "";
        const img = document.createElement("img");
        img.src = data.image;
        img.style.cssText = "max-width:100%; border-radius:10px; display:block;";
        imgBubble.appendChild(img);
        chatContainer.scrollTop = chatContainer.scrollHeight;
    } catch (err) {
        if (err && err.name === "AbortError") return;
        imgBubble.textContent = "Error: " + friendlyAiError(err);
        console.error(err);
    }
}

// --- CHAT MODE: streaming ---
async function sendChat(text, signal, epoch) {
    // The Worker adds the date, system prompt and web search itself,
    // so we only send the conversation (user/assistant messages).
    const messagesToSend = [...chatHistory, { role: "user", content: text }].slice(-MAX_HISTORY_MESSAGES);

    const aiBubble = appendMessage("ai", "...");
    let fullResponse = "";
    let buffer = ""; 

    // Handles one SSE line: "data: {...}"
    function handleLine(line) {
        const trimmed = line.trim();
        if (!trimmed || /^data:\s*\[DONE\]$/.test(trimmed)) return;
        if (!trimmed.startsWith("data:")) return;

        let data;
        try {
            data = JSON.parse(trimmed.substring(5).trim()); // Remove "data:"
        } catch (e) {
            console.error("Error parsing stream line:", trimmed);
            return;
        }
        if (data && data.error) {
            throw new Error(typeof data.error === "string" ? data.error : "AI stream error");
        }

        const piece = extractChunkText(data);
        if (piece) {
            fullResponse += piece;
            aiBubble.innerHTML = formatAiText(fullResponse); // Live render (escaped)
            chatContainer.scrollTop = chatContainer.scrollHeight;
        }
    }

    try {
        const response = await fetch(AI_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({ 
                mode: "chat",
                userId: getAiUserId(),
                messages: messagesToSend 
            })
        });

        if (!response.ok) throw new Error(await readAiError(response));

        aiBubble.innerHTML = ""; // Clear dots

        const ctype = response.headers.get("content-type") || "";
        if (ctype.includes("application/json")) {
            // Non-streamed reply (or a JSON error) - handle gracefully
            const data = await response.json();
            if (data && data.error) throw new Error(data.error);
            fullResponse = extractChunkText(data);
            aiBubble.innerHTML = formatAiText(fullResponse);
        } else {
            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                // Split by newlines for SSE format "data: {...}"
                const lines = buffer.split("\n");
                // Keep the last incomplete line in the buffer
                buffer = lines.pop();
                for (const line of lines) handleLine(line);
            }

            // Flush whatever is left (last line may have no trailing newline)
            buffer += decoder.decode();
            if (buffer.trim()) handleLine(buffer);
        }

        if (!fullResponse.trim()) {
            aiBubble.textContent = "Error: The AI sent an empty reply. Please try again.";
            return; // don't save a failed turn into the history
        }

        // Only save the turn once it fully succeeded, and only if the chat wasn't reset meanwhile
        if (epoch === chatEpoch) {
            chatHistory.push({ role: "user", content: text });
            chatHistory.push({ role: "assistant", content: fullResponse });
        }

    } catch (err) {
        if (err && err.name === "AbortError") return;
        console.error(err);
        if (fullResponse.trim()) {
            // Keep what we already got, and say the reply was cut off
            aiBubble.innerHTML = formatAiText(fullResponse) + "<br><em>(Reply was cut off: " + escapeHtml(friendlyAiError(err)) + ")</em>";
        } else {
            aiBubble.textContent = "Error: " + friendlyAiError(err);
        }
    }
}

async function handleSend() {
    if (isSending) return;
    const text = aiInput.value.trim();
    if (!text) return;

    isSending = true;
    const epoch = chatEpoch;
    currentAbort = new AbortController();
    const signal = currentAbort.signal;

    appendMessage("user", text);
    aiInput.value = "";
    aiInput.disabled = true;
    aiSendBtn.disabled = true;

    try {
        if (/^\/image\s+/i.test(text)) {
            await sendImage(text, signal);
        } else {
            await sendChat(text, signal, epoch);
        }
    } finally {
        isSending = false;
        currentAbort = null;
        aiInput.disabled = false;
        aiSendBtn.disabled = false;
        aiInput.focus();
    }
}

aiSendBtn.addEventListener("click", handleSend);
aiInput.addEventListener("keydown", (e) => {
    // isComposing: don't send while an IME (Japanese/Chinese/Korean keyboard) is still composing
    if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        handleSend();
    }
});

const btnAiSidebar = document.getElementById("btn-ai-sidebar");
if (btnAiSidebar) btnAiSidebar.addEventListener("click", openRoogleAI);
