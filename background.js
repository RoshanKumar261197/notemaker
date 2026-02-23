/**
 * WebNote Background Service Worker
 * Handles context menu, messaging, and DATABASE OPERATIONS
 * (Content scripts communicate via messages since they can't access extension's IndexedDB)
 */

// Import database wrapper
importScripts('db.js');

console.log('[WebNote BG] Background script loaded');

// Create context menu
function createContextMenu() {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: 'webnote-add',
            title: 'Add to WebNote',
            contexts: ['selection']
        });
        console.log('[WebNote BG] Context menu created');
    });
}

// Create context menu on extension install
chrome.runtime.onInstalled.addListener(() => {
    createContextMenu();
    console.log('[WebNote BG] Extension installed successfully');
});

// Also create on service worker startup (in case of reload)
createContextMenu();

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'webnote-add' && info.selectionText) {
        chrome.tabs.sendMessage(tab.id, {
            action: 'showModal',
            selectedText: info.selectionText
        }).catch(err => {
            console.error('[WebNote BG] Failed to send message to content script:', err);
        });
    }
});

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[WebNote BG] Received message:', message.action);

    switch (message.action) {
        case 'getTabInfo':
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs[0]) {
                    sendResponse({ url: tabs[0].url, title: tabs[0].title });
                } else {
                    sendResponse({ error: 'No active tab found' });
                }
            });
            return true;

        case 'openNotebook':
            chrome.runtime.openOptionsPage();
            sendResponse({ success: true });
            break;

        case 'refreshHighlights':
            chrome.tabs.query({}, (tabs) => {
                tabs.forEach(tab => {
                    chrome.tabs.sendMessage(tab.id, { action: 'reapplyHighlights' })
                        .catch(() => { });
                });
            });
            sendResponse({ success: true });
            break;

        // ========== DATABASE OPERATIONS ==========

        case 'db.subjects.getAll':
            WebNoteDB.subjects.getAll()
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.subjects.getById':
            WebNoteDB.subjects.getById(message.id)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.subjects.create':
            WebNoteDB.subjects.create(message.name, message.color)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.getAll':
            WebNoteDB.topics.getAll()
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.getById':
            WebNoteDB.topics.getById(message.id)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.getBySubject':
            WebNoteDB.topics.getBySubject(message.subjectId)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.create':
            WebNoteDB.topics.create(message.subjectId, message.name)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getAll':
            WebNoteDB.highlights.getAll()
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getById':
            WebNoteDB.highlights.getById(message.id)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getByUrl':
            console.log('[WebNote BG] Getting highlights for URL:', message.url);
            WebNoteDB.highlights.getByUrl(message.url)
                .then(data => {
                    console.log('[WebNote BG] Found highlights:', data.length);
                    sendResponse({ success: true, data });
                })
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getBySubject':
            WebNoteDB.highlights.getBySubject(message.subjectId)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getByTopic':
            WebNoteDB.highlights.getByTopic(message.topicId)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.create':
            console.log('[WebNote BG] Creating highlight:', message.data);
            WebNoteDB.highlights.create(message.data)
                .then(data => {
                    console.log('[WebNote BG] Highlight created:', data);
                    sendResponse({ success: true, data });
                })
                .catch(err => {
                    console.error('[WebNote BG] Error creating highlight:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;

        case 'db.highlights.delete':
            WebNoteDB.highlights.delete(message.id)
                .then(() => sendResponse({ success: true }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.update':
            console.log('[WebNote BG] Updating highlight:', message.id, message.data);
            WebNoteDB.highlights.update(message.id, message.data)
                .then(data => {
                    console.log('[WebNote BG] Highlight updated:', data);
                    sendResponse({ success: true, data });
                })
                .catch(err => {
                    console.error('[WebNote BG] Error updating highlight:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;

        default:
            sendResponse({ error: 'Unknown action' });
    }

    return false;
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
    // This only fires if there's no default_popup
});
