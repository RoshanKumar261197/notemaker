/**
 * notemaker Background Service Worker
 * Handles context menu, messaging, and DATABASE OPERATIONS
 * (Content scripts communicate via messages since they can't access extension's IndexedDB)
 */

// Import database wrapper
importScripts('db.js');

console.log('[notemaker BG] Background script loaded');

// Create context menu
function createContextMenu() {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: 'notemaker-add',
            title: 'Add to notemaker',
            contexts: ['selection']
        });
        console.log('[notemaker BG] Context menu created');
    });
}

// Create context menu on extension install
chrome.runtime.onInstalled.addListener(() => {
    createContextMenu();
    console.log('[notemaker BG] Extension installed successfully');
});

// Also create on service worker startup (in case of reload)
createContextMenu();

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'notemaker-add' && info.selectionText) {
        chrome.tabs.sendMessage(tab.id, {
            action: 'showModal',
            selectedText: info.selectionText
        }).catch(err => {
            console.error('[notemaker BG] Failed to send message to content script:', err);
        });
    }
});

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[notemaker BG] Received message:', message.action);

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
            notemakerDB.subjects.getAll()
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.subjects.getById':
            notemakerDB.subjects.getById(message.id)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.subjects.create':
            notemakerDB.subjects.create(message.name, message.color)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.getAll':
            notemakerDB.topics.getAll()
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.getById':
            notemakerDB.topics.getById(message.id)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.getBySubject':
            notemakerDB.topics.getBySubject(message.subjectId)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.topics.create':
            notemakerDB.topics.create(message.subjectId, message.name)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getAll':
            notemakerDB.highlights.getAll()
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getById':
            notemakerDB.highlights.getById(message.id)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getByUrl':
            console.log('[notemaker BG] Getting highlights for URL:', message.url);
            notemakerDB.highlights.getByUrl(message.url)
                .then(data => {
                    console.log('[notemaker BG] Found highlights:', data.length);
                    sendResponse({ success: true, data });
                })
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getBySubject':
            notemakerDB.highlights.getBySubject(message.subjectId)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.getByTopic':
            notemakerDB.highlights.getByTopic(message.topicId)
                .then(data => sendResponse({ success: true, data }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.create':
            console.log('[notemaker BG] Creating highlight:', message.data);
            notemakerDB.highlights.create(message.data)
                .then(data => {
                    console.log('[notemaker BG] Highlight created:', data);
                    sendResponse({ success: true, data });
                })
                .catch(err => {
                    console.error('[notemaker BG] Error creating highlight:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;

        case 'db.highlights.delete':
            notemakerDB.highlights.delete(message.id)
                .then(() => sendResponse({ success: true }))
                .catch(err => sendResponse({ success: false, error: err.message }));
            return true;

        case 'db.highlights.update':
            console.log('[notemaker BG] Updating highlight:', message.id, message.data);
            notemakerDB.highlights.update(message.id, message.data)
                .then(data => {
                    console.log('[notemaker BG] Highlight updated:', data);
                    sendResponse({ success: true, data });
                })
                .catch(err => {
                    console.error('[notemaker BG] Error updating highlight:', err);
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
