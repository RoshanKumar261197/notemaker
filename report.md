# notemaker — Comprehensive Project Report

> **Version:** 1.0.0  
> **Date:** February 24, 2026  
> **Author:** Roshan Kumar  
> **Technology:** Chrome Extension (Manifest V3) · Vanilla JavaScript · chrome.storage.local

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Chrome Extension Basics](#2-chrome-extension-basics)
3. [Project Architecture](#3-project-architecture)
4. [File Structure & Responsibilities](#4-file-structure--responsibilities)
5. [Database — In Depth](#5-database--in-depth)
6. [Data Flow & Messaging Architecture](#6-data-flow--messaging-architecture)
7. [How Highlighting Works — From Selection to Color on Screen](#7-how-highlighting-works--from-selection-to-color-on-screen)
8. [Multi-Node Highlighting](#8-multi-node-highlighting)
9. [Text Search & Re-application Algorithm](#9-text-search--re-application-algorithm)
10. [User Interface Components](#10-user-interface-components)
11. [Challenges Faced & Solutions](#11-challenges-faced--solutions)
12. [Basic Workflow of the Project](#12-basic-workflow-of-the-project)
13. [Database Schema](#13-database-schema)
14. [Future Improvements](#14-future-improvements)

---

## 1. Introduction

**notemaker** is a Google Chrome Browser Extension that allows users to **highlight text** on any webpage, attach **comments, tags, and YouTube links** to those highlights, and organize them into a hierarchical structure of **Subjects → Topics → Notes**. All data persists across browser sessions. When the user revisits a page, previously created highlights are automatically restored with their original styling.

### Key Features

| Feature | Description |
|---|---|
| **Persistent Highlighting** | Highlighted text reappears on page reload with styles (color, bold, italic). |
| **Hierarchical Organization** | Notes organized into Subjects > Topics. |
| **Rich Annotation** | Comments, comma-separated tags, and YouTube links per note. |
| **Style Customization** | Background color, text color, bold, italic with live preview. |
| **Multi-Node Selection** | Highlights work even when the selected text spans across multiple HTML elements. |
| **Edit & Delete** | Click a highlight to view its info, edit it, or delete it. |
| **Duplicate Prevention** | Cannot highlight already-highlighted text; shows existing note instead. |
| **Notebook Dashboard** | Full-page dashboard for browsing, searching, and managing all notes. |
| **Export / Import** | Full JSON export/import of all data for portability. |
| **Context Menu Integration** | Right-click selected text → "Add to notemaker" to create a note. |

---

## 2. Chrome Extension Basics

Before diving into the project, here are the fundamental concepts of Chrome Extension development that notemaker relies on:

### 2.1 Manifest V3

Chrome extensions are configured through a `manifest.json` file. **Manifest V3** is the latest version, replacing V2. Key differences include:

- **Service Workers** instead of persistent background pages. Service workers are event-driven and can be terminated by Chrome when idle.
- **`chrome.storage`** API for data persistence (instead of localStorage, which is not available in service workers).
- **`chrome.scripting`** API for programmatic content injection.

```json
{
    "manifest_version": 3,
    "name": "notemaker",
    "version": "1.0.0",
    "permissions": ["contextMenus", "storage", "activeTab", "scripting"],
    "host_permissions": ["<all_urls>"]
}
```

### 2.2 Permission Model

| Permission | Purpose in notemaker |
|---|---|
| `contextMenus` | Creates the "Add to notemaker" right-click option. |
| `storage` | Access to `chrome.storage.local` for database operations. |
| `activeTab` | Access to the currently active tab's URL and title. |
| `scripting` | Programmatic injection of scripts (used for sending messages). |
| `<all_urls>` (host) | The content script must run on every website to enable highlighting. |

### 2.3 The Three Execution Contexts

A Chrome extension runs code in **three completely isolated contexts**. Understanding this is critical to understanding notemaker's architecture:

| Context | Script | Access | Lifecycle |
|---|---|---|---|
| **Background (Service Worker)** | `background.js` | Full extension APIs, `chrome.storage`, `chrome.tabs` | Event-driven; Chrome can terminate it when idle. |
| **Content Script** | `content.js` | Injected into every webpage. Can read/modify the page DOM. **Cannot** directly access `chrome.storage` in a reliable way. | Runs as long as the page is open. |
| **Popup / Options Page** | `popup.js`, `notebook.js` | Separate HTML pages; have access to `chrome.storage` via `importScripts('db.js')`. | Ephemeral (popup closes when dismissed). |

**Critical limitation:** Content scripts live in the **webpage's context** and cannot import extension scripts like `db.js` directly. This is why notemaker uses **message passing** — the content script sends a message to the background script, which performs the database operation and sends the result back.

### 2.4 Content Script Injection

```json
"content_scripts": [{
    "matches": ["<all_urls>"],
    "js": ["content.js"],
    "css": ["content.css"],
    "run_at": "document_end"
}]
```

- `"matches": ["<all_urls>"]` — Inject into every page.
- `"run_at": "document_end"` — Wait until the page DOM is fully parsed before running.
- `content.css` — Our styles for the modal, popup, highlights, and notifications. Injected as a separate CSS file to avoid inline style conflicts.

### 2.5 Context Menu

```javascript
chrome.contextMenus.create({
    id: 'notemaker-add',
    title: 'Add to notemaker',
    contexts: ['selection']  // Only appears when text is selected
});
```

When clicked, Chrome fires `chrome.contextMenus.onClicked`, which sends a message to the active tab's content script.

---

## 3. Project Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        USER'S BROWSER                            │
│                                                                  │
│  ┌─────────────────────┐   ┌──────────────────────────────────┐ │
│  │  Extension Popup     │   │        Any Webpage                │ │
│  │  (popup.html/js)     │   │  ┌──────────────────────────┐    │ │
│  │  - Stats display     │   │  │  Content Script           │    │ │
│  │  - Tree view         │   │  │  (content.js + content.css)│    │ │
│  │  - Quick search      │   │  │  - Injects Modal          │    │ │
│  └──────────┬───────────┘   │  │  - Applies <mark> tags     │    │ │
│             │ import        │  │  - Info Popup on click     │    │ │
│             │ Scripts       │  │  - Duplicate prevention    │    │ │
│             │ ('db.js')     │  └───────────┬────────────────┘    │ │
│             │               │              │ chrome.runtime      │ │
│  ┌──────────▼───────────┐   │              │ .sendMessage()      │ │
│  │  Notebook Page        │   │              │                     │ │
│  │  (notebook.html/js)   │   └──────────────┼──────────────────── │ │
│  │  - Full dashboard     │                  │                     │ │
│  │  - Search             │                  │                     │ │
│  │  - Export/Import      │   ┌──────────────▼──────────────────┐ │
│  │  - YouTube embeds     │   │  Background Service Worker      │ │
│  └──────────┬───────────┘   │  (background.js)                 │ │
│             │               │  - importScripts('db.js')         │ │
│             │               │  - Context Menu handler           │ │
│             │               │  - Message Router (switch/case)   │ │
│             ▼               │  - All DB operations              │ │
│  ┌──────────────────────┐   └──────────────┬──────────────────┘ │
│  │  db.js                │                  │                     │
│  │  (Shared Database     │◄─────────────────┘                     │
│  │   Abstraction Layer)  │                                        │
│  │  - getTable/setTable  │                                        │
│  │  - SubjectModel       │         ┌─────────────────────┐       │
│  │  - TopicModel         │────────►│ chrome.storage.local │       │
│  │  - HighlightModel     │         │  (Key-Value Store)   │       │
│  │  - Export/Import      │         └─────────────────────┘       │
│  └──────────────────────┘                                        │
└──────────────────────────────────────────────────────────────────┘
```

---

## 4. File Structure & Responsibilities

```
notemaker/
├── manifest.json              # Extension configuration (V3)
├── db.js                      # Database abstraction layer (chrome.storage.local)
├── background.js              # Service worker — message router & DB handler
├── content.js                 # Content script — highlighting engine & UI injection
├── content.css                # Styles for in-page UI (modal, popup, highlights)
├── popup/
│   ├── popup.html             # Extension popup UI
│   ├── popup.js               # Popup logic (stats, tree view, search)
│   └── popup.css              # Popup styles
├── notebook/
│   ├── notebook.html          # Full-page dashboard
│   ├── notebook.js            # Dashboard logic (CRUD, search, export/import)
│   └── notebook.css           # Dashboard styles
├── icons/
│   ├── icon16.png             # Toolbar icon (16x16)
│   ├── icon32.png             # Toolbar icon (32x32)
│   ├── icon48.png             # Extension page icon (48x48)
│   ├── icon128.png            # Chrome Web Store icon (128x128)
│   ├── create-icons.js        # Script to generate icons
│   └── generate-icons.html    # HTML tool to generate icons
├── utils/
│   └── selector.js            # (Utility for CSS selectors — currently unused)
├── lib/                       # Third-party libraries (empty after migration)
├── PROJECT_HANDOFF.md         # Handoff prompt for AI/developer onboarding
└── README.md                  # User-facing documentation
```

### Detailed File Breakdown

| File | Lines | Purpose |
|---|---|---|
| `manifest.json` | 61 | Declares permissions, scripts, icons, popup, options page. |
| `db.js` | 246 | Custom ORM over `chrome.storage.local`. Contains `SubjectModel`, `TopicModel`, `HighlightModel`. Handles `getTable`/`setTable`, ID generation, cascade delete, export/import. |
| `background.js` | 196 | Service worker. Creates context menu. Routes all `chrome.runtime.onMessage` calls to the correct `notemakerDB` method using a `switch` statement. |
| `content.js` | ~1157 | The largest and most complex file. Contains: DB message wrapper, Modal HTML/JS, highlight application (`applyHighlightToRange`), multi-node highlighting, highlight info popup, edit modal, text search algorithms (`findExactMatch`, `findAcrossNodes`), and page-load re-application. |
| `content.css` | ~400 | All styles for in-page elements: overlay, modal, form inputs, color swatches, highlight marks, info popup, edit/delete buttons, notifications. Dark mode with light mode override via `@media (prefers-color-scheme)`. |
| `popup/popup.js` | 212 | Loads all subjects/topics/highlights, displays stats (counts), builds a collapsible tree view. Has search/filter. |
| `notebook/notebook.js` | 486 | Full dashboard: subject/topic/note CRUD, expand/collapse notes, YouTube embed rendering, global search, JSON export/import with merge option. |

---

## 5. Database — In Depth

### 5.1 What Database Was Used Before

The project originally used **IndexedDB** via the **Dexie.js** library. Dexie.js is a popular wrapper that provides a clean Promise-based API for IndexedDB.

**Configuration (old `db.js`):**
```javascript
const db = new Dexie("notemakerDB");
db.version(1).stores({
    subjects: "++id, name",
    topics: "++id, subjectId, name",
    highlights: "++id, subjectId, topicId, url"
});
```

### 5.2 Why We Changed the Database

IndexedDB with Dexie.js caused several critical issues:

| Problem | Explanation |
|---|---|
| **Context Isolation** | In Manifest V3, the Service Worker, Popup, and Content Script each have their own execution context. IndexedDB databases are tied to the **origin** of the context that creates them. The Service Worker's IndexedDB was a different instance from the Popup's, leading to data that was invisible across contexts. |
| **`undefined` Database Variable** | Dexie.js would sometimes fail to initialize in certain contexts (especially the popup), resulting in `notemakerDB is undefined` errors and white screens. |
| **Service Worker Termination** | Manifest V3 service workers can be terminated by Chrome at any time. IndexedDB connections need to be re-established after termination, but Dexie.js does not handle this gracefully in a service worker. |
| **Debugging Difficulty** | Errors were silent — data would appear to save but then be invisible in another context. |

### 5.3 What Database Is Used Now

**`chrome.storage.local`** — a native Chrome Extension API.

| Feature | `chrome.storage.local` | IndexedDB (Dexie.js) |
|---|---|---|
| Context sharing | ✅ Shared across all extension contexts | ❌ Scoped to each context's origin |
| Service worker safe | ✅ Fully compatible | ⚠️ Connection issues after termination |
| Data model | Key-value (JSON) | Structured (tables, indexes, cursors) |
| Query capability | Manual filtering (`.filter()`) | Built-in indexes and ranges |
| Storage limit | ~5MB (local), ~100KB (sync) | Practically unlimited |
| API complexity | Very simple | Complex |

**Trade-off:** We lost IndexedDB's query power (indexes, cursors) but gained **rock-solid reliability** across all extension contexts.

### 5.4 How the Database Works Internally

The database is implemented in `db.js` using two foundational helper functions:

#### `getTable(tableName)` — Read

```javascript
function getTable(table) {
    return new Promise(function (resolve, reject) {
        chrome.storage.local.get([table], function (result) {
            if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
            else resolve(result[table] || []);
        });
    });
}
```

This reads a JSON array from `chrome.storage.local` using the table name as the key. If the key doesn't exist, it returns an empty array `[]`.

#### `setTable(tableName, data)` — Write

```javascript
function setTable(table, data) {
    return new Promise(function (resolve, reject) {
        var obj = {};
        obj[table] = data;
        chrome.storage.local.set(obj, function () {
            if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
            else resolve();
        });
    });
}
```

This writes (overwrites) the entire array to a single key in `chrome.storage.local`.

#### Physical Storage Layout

In `chrome.storage.local`, the data looks like this:

```json
{
  "subjects": [
    { "id": 1770341900000, "name": "JavaScript", "color": "#4a9eff", "createdAt": 1770341900000 },
    { "id": 1770341911111, "name": "CSS", "color": "#ff6b6b", "createdAt": 1770341911111 }
  ],
  "topics": [
    { "id": 1770341920000, "subjectId": 1770341900000, "name": "Statements", "createdAt": 1770341920000 }
  ],
  "highlights": [
    {
      "id": 1770341951449,
      "subjectId": 1770341900000,
      "topicId": 1770341920000,
      "tags": ["syntax", "basics"],
      "url": "https://www.w3schools.com/js/js_statements.asp",
      "pageTitle": "JavaScript Statements",
      "selectedText": "These programming instructions are called statements.",
      "styles": {
        "bgColor": "#ffff99",
        "textColor": "#000000",
        "bold": false,
        "italic": false
      },
      "comment": "Important definition",
      "youtubeLinks": [],
      "timestamp": 1770341951449
    }
  ]
}
```

#### ID Generation

IDs are **timestamp-based integers** (not UUIDs), generated by `generateId()`:

```javascript
function generateId() {
    var id = Date.now();
    if (id <= (generateId.lastId || 0)) {
        id = (generateId.lastId || 0) + 1;
    }
    generateId.lastId = id;
    return id;
}
```

This ensures monotonically increasing IDs even if two items are created in the same millisecond.

### 5.5 What Is Stored

| Table | Key Fields | Description |
|---|---|---|
| **subjects** | `id`, `name`, `color`, `createdAt` | Top-level categories (e.g., "JavaScript", "CSS"). |
| **topics** | `id`, `subjectId`, `name`, `createdAt` | Sub-categories within a subject (e.g., "Variables", "Selectors"). |
| **highlights** | `id`, `subjectId`, `topicId`, `tags[]`, `url`, `pageTitle`, `selectedText`, `styles{}`, `comment`, `youtubeLinks[]`, `timestamp` | The actual notes — each one is a highlighted text on a specific webpage. |

### 5.6 Cascade Deletion

When a Subject is deleted, all its Topics and Highlights are also deleted:

```javascript
SubjectModel.delete = function (id) {
    return Promise.all([
        getTable('subjects').then(items => setTable('subjects', items.filter(i => i.id != id))),
        getTable('topics').then(items => setTable('topics', items.filter(i => i.subjectId != id))),
        getTable('highlights').then(items => setTable('highlights', items.filter(i => i.subjectId != id)))
    ]);
};
```

When a Topic is deleted, all its Highlights are also deleted:

```javascript
TopicModel.delete = function (id) {
    return Promise.all([
        getTable('topics').then(items => setTable('topics', items.filter(i => i.id != id))),
        getTable('highlights').then(items => setTable('highlights', items.filter(i => i.topicId != id)))
    ]);
};
```

---

## 6. Data Flow & Messaging Architecture

Since the content script **cannot** access `chrome.storage.local` directly (it runs in the webpage's isolated world), all database operations are proxied through the **background service worker** using Chrome's messaging API.

### The Message Pattern

```
Content Script                    Background Service Worker
    │                                      │
    │  chrome.runtime.sendMessage({        │
    │    action: 'db.highlights.create',   │
    │    data: { ... }                     │
    │  }, callback)                        │
    │ ────────────────────────────────────► │
    │                                      │  switch (message.action) {
    │                                      │    case 'db.highlights.create':
    │                                      │      notemakerDB.highlights.create(data)
    │                                      │        .then(result => sendResponse({
    │                                      │          success: true, data: result
    │                                      │        }))
    │                                      │  }
    │ ◄──────────────────────────────────── │
    │  callback({ success: true,           │
    │             data: savedHighlight })   │
    │                                      │
```

### The Content Script's DB Wrapper

The content script has its own `DB` object that mirrors the real `notemakerDB` API but sends messages instead of accessing storage directly:

```javascript
var DB = {
    highlights: {
        getByUrl: function (url) {
            return new Promise(function (resolve, reject) {
                chrome.runtime.sendMessage(
                    { action: 'db.highlights.getByUrl', url: url },
                    function (response) {
                        if (response && response.success) resolve(response.data);
                        else reject(new Error(response ? response.error : 'No response'));
                    }
                );
            });
        },
        // create, update, delete, getById, etc. follow same pattern
    }
};
```

### Why `return true` Is Critical

In `background.js`, every asynchronous message handler **must** `return true`:

```javascript
case 'db.highlights.create':
    notemakerDB.highlights.create(message.data)
        .then(data => sendResponse({ success: true, data }));
    return true;  // ← CRITICAL: tells Chrome to keep the message channel open
```

Without `return true`, Chrome closes the message channel immediately, and the content script receives `undefined` instead of the response.

---

## 7. How Highlighting Works — From Selection to Color on Screen

This is the core feature of notemaker. Here is the complete flow from the moment a user selects text to seeing it appear colored on the page:

### Step 1: User Selects Text & Triggers Context Menu

The user selects text on a webpage, right-clicks, and selects **"Add to notemaker"**.

```
background.js receives the click:
  chrome.contextMenus.onClicked → sends message to content script:
    { action: 'showModal', selectedText: info.selectionText }
```

### Step 2: Content Script Shows the Modal

`content.js` receives the message and calls `showModal(text)`. Before opening:

1. **Duplicate check**: `findExistingHighlightInRange(range)` walks up the DOM from the selection to check if any parent has a `data-notemaker-id` attribute (meaning it's already highlighted). If found, it shows the existing note's info popup instead.

2. **Modal injection**: `createModal()` injects the modal HTML directly into the page DOM (not a shadow DOM). The modal includes:
   - Selected text preview
   - Subject dropdown (+ create new)
   - Topic dropdown (+ create new)
   - Tags input (comma-separated)
   - Comment textarea
   - YouTube link input
   - Color picker (background + text) with preset swatches
   - Bold/Italic toggles
   - Live highlight preview
   - Save/Cancel buttons

### Step 3: User Fills Form & Clicks Save

`saveHighlight()` collects all form values into a data object:

```javascript
var data = {
    subjectId: parseInt(subj),
    topicId: parseInt(topic),
    tags: ["syntax", "basics"],
    url: window.location.href,
    pageTitle: document.title,
    selectedText: "These programming instructions are called statements.",
    styles: {
        bgColor: "#ffff99",     // Yellow background
        textColor: "#000000",   // Black text
        bold: false,
        italic: false
    },
    comment: "Important definition",
    youtubeLinks: []
};
```

### Step 4: Data Saved to Database

```
content.js → DB.highlights.create(data)
           → chrome.runtime.sendMessage({ action: 'db.highlights.create', data })
           → background.js receives → notemakerDB.highlights.create(data)
           → getTable('highlights') → push new item → setTable('highlights', items)
           → sendResponse({ success: true, data: savedHighlight })
```

### Step 5: Highlight Applied to DOM — How Color Appears

This is where the **visual magic** happens. After saving, `applyHighlightToRange(currentRange, data.styles, saved.id)` wraps the selected text in `<mark>` tags:

**Before highlighting:**
```html
<p>These programming instructions are called statements.</p>
```

**After highlighting:**
```html
<p><mark class="notemaker-highlight"
         data-notemaker-id="1770341951449"
         style="background-color: #ffff99;
                color: #000000;
                font-weight: normal;
                font-style: normal;
                padding: 2px 4px;
                border-radius: 3px;
                cursor: pointer;">
    These programming instructions are called statements.
</mark></p>
```

The `<mark>` element:
- Has class `notemaker-highlight` for hover effects (blue glow via CSS).
- Has `data-notemaker-id` attribute linking it to the database record.
- Has **inline styles** for the user's chosen colors, bold, and italic.
- Has an `onclick` handler that calls `showHighlightInfo(id)` for the info popup.

### Step 6: The Style Translation

The user picks colors from the modal's color swatches or color pickers. These are stored as simple CSS color values in the `styles` object:

```
User picks "Yellow" swatch → styles.bgColor = "#ffff99"
User picks "Black" text   → styles.textColor = "#000000"
User toggles Bold ON      → styles.bold = true
User toggles Italic ON    → styles.italic = true
```

These values are then applied as inline styles on the `<mark>` element:

```javascript
m.style.backgroundColor = styles.bgColor;    // #ffff99
m.style.color = styles.textColor;             // #000000
m.style.fontWeight = styles.bold ? 'bold' : 'normal';
m.style.fontStyle = styles.italic ? 'italic' : 'normal';
```

The CSS also adds interactive effects:

```css
.notemaker-highlight {
    transition: box-shadow 0.2s;
}
.notemaker-highlight:hover {
    box-shadow: 0 0 0 2px rgba(74, 158, 255, 0.5);  /* Blue glow */
}
```

---

## 8. Multi-Node Highlighting

### The Problem

When a user selects text that spans across multiple HTML elements, the browser's `range.surroundContents()` throws an error because it can only wrap content within a **single** parent node.

**Example:** Selecting "Hello World and Welcome" in:
```html
<p>Hello <strong>World</strong> and Welcome</p>
```

The selection crosses the `<p>` → `<strong>` → `<p>` boundary. `surroundContents()` cannot handle this.

### The Solution: Per-Node Wrapping

`applyMultiNodeHighlight()` breaks the selection into individual text nodes and wraps each one separately:

1. **Detect**: Check if `range.startContainer !== range.endContainer`.
2. **Collect**: Use `getTextNodesInRange()` with a `TreeWalker` to find all text nodes between start and end.
3. **Wrap individually**: Create a separate `<mark>` for each text node, but give them all the **same `data-notemaker-id`**.

**Result:**
```html
<p><mark data-notemaker-id="123" style="background:#ffff99">Hello </mark>
<strong><mark data-notemaker-id="123" style="background:#ffff99">World</mark></strong>
<mark data-notemaker-id="123" style="background:#ffff99"> and Welcome</mark></p>
```

All three `<mark>` elements share ID `123`, so clicking any of them opens the same info popup.

---

## 9. Text Search & Re-application Algorithm

When the user revisits a page, notemaker must **find the original text** in the DOM and re-apply the highlight. This is one of the most challenging aspects of the project.

### The Re-application Flow

```
Page loads → content.js runs → reapplyHighlights()
  → DB.highlights.getByUrl(window.location.href)
  → For each highlight:
      → Skip if already applied (document.querySelector('[data-notemaker-id="ID"]'))
      → findTextRange(highlight.selectedText)
      → applyHighlightToRange(range, styles, id)
```

### `findTextRange()` — Dual Strategy

```javascript
function findTextRange(text) {
    // Strategy 1: Fast exact match (single text node)
    var result = findExactMatch(searchText);
    if (result) return result;

    // Strategy 2: Cross-node search (text spanning multiple elements)
    return findAcrossNodes(searchText);
}
```

### Strategy 1: `findExactMatch()`

Walks all text nodes using `TreeWalker` and checks if any single node contains the exact text:

```javascript
var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
var node;
while (node = walker.nextNode()) {
    var index = node.textContent.indexOf(searchText);
    if (index !== -1) {
        var range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + searchText.length);
        return range;
    }
}
```

### Strategy 2: `findAcrossNodes()` — The Complex One

When text spans multiple elements, it won't be found in any single text node. This function:

1. **Collects ALL text nodes** (including whitespace) using a `TreeWalker`.
2. **Concatenates** their content into one long string, tracking each node's position boundaries.
3. **Normalizes whitespace** (collapses `\n\t  ` into single spaces).
4. **Searches** the normalized string using three sub-strategies:
   - Exact normalized match
   - Case-insensitive match
   - Fuzzy match (find first and last significant words)
5. **Maps back** from the normalized match position to the original text nodes using `mapNormPosToOriginal()`.
6. **Creates a Range** spanning from the start node/offset to the end node/offset.

This Range is then passed to `applyHighlightToRange()`, which handles the multi-node wrapping.

---

## 10. User Interface Components

### 10.1 In-Page Modal (content.js + content.css)

- Injected directly into the webpage's DOM.
- Dark theme with glassmorphism (`backdrop-filter: blur`).
- Animated entry (`@keyframes notemakerSlideIn`).
- Contains: text preview, subject/topic selectors, tag input, comment, YouTube link, color pickers with 10 preset swatches, bold/italic toggles, live preview.

### 10.2 Highlight Info Popup (content.js + content.css)

- Appears when clicking a highlighted text.
- Fixed-position popup near the clicked element.
- Shows: subject, topic, tags (as badges), comment, metadata.
- Buttons: ✏️ Edit, 🗑️ Delete.
- Edit opens the modal pre-filled with existing data.

### 10.3 Extension Popup (popup/)

- Opens when clicking the extension icon in the toolbar.
- **Stats bar**: Subject count, Topic count, Note count.
- **Tree view**: Subjects → Topics → Notes (expandable/collapsible).
- **Search**: Real-time filtering of the tree.
- **Notebook button**: Opens the full dashboard.

### 10.4 Notebook Dashboard (notebook/)

- Full-page dashboard (options page).
- Three-panel layout: Subjects | Topics | Notes.
- Subject/topic CRUD with color selection.
- Note cards with expand/collapse for long content.
- YouTube video embedding (extracts video ID, renders `<iframe>`).
- Global search across all notes.
- Export/Import with merge option.

---

## 11. Challenges Faced & Solutions

### Challenge A: Database Instability (IndexedDB → chrome.storage.local)

**Severity:** 🔴 Critical — Prevented the extension from functioning.

**Problem:** Dexie.js (IndexedDB) would work in one context but fail in another. The Popup would show a white screen because `notemakerDB` was `undefined`. The service worker would lose its database connection after Chrome terminated and restarted it.

**Root Cause:** IndexedDB databases are scoped to the execution context's origin. The service worker, popup, and content script each have different origins, creating separate database instances.

**Solution:** Replaced Dexie.js entirely with a custom wrapper over `chrome.storage.local`, which is natively shared across all extension contexts. Wrote `getTable`/`setTable` helpers and `SubjectModel`, `TopicModel`, `HighlightModel` with full CRUD operations.

---

### Challenge B: The "Split Brain" Database

**Severity:** 🟡 Medium — Caused data inconsistency.

**Problem:** During migration, if the user created a Subject while the old code was running, then reloaded the extension and created a Topic, the Subject would be in IndexedDB while the Topic would be in `chrome.storage.local`. The popup would show "Subject 0, Topic 1, Notes 1" — an impossible state in a relational model.

**Root Cause:** The old background script (IndexedDB) and new content script (chrome.storage.local) were running simultaneously during the transition.

**Solution:** Guided the user to clear all extension data (`chrome.storage.local.clear()`) and restart fresh. Added proper reload instructions for future updates.

---

### Challenge C: "Text Not Found" on Page Reload

**Severity:** 🔴 Critical — Core feature broken.

**Problem:** Highlights would save correctly but disappear on page reload. The `findTextRange()` function couldn't locate the saved text.

**Root Cause (Iteration 1):** The initial implementation only searched within single text nodes. Text spanning `<strong>`, `<em>`, `<a>` tags would never be found in a single node.

**Root Cause (Iteration 2):** We added `window.find()` as a fallback, but it was **unreliable** — it failed silently, didn't work during page load timing, and caused visual side-effects (scrolling, selection changes).

**Root Cause (Iteration 3):** Our first manual cross-node search skipped whitespace-only text nodes, which broke the position mapping. The concatenated text would have missing spaces between elements, shifting all match positions.

**Solution (Final):** Rewrote `findAcrossNodes()` from scratch:
- Collect **ALL** text nodes (including whitespace-only ones).
- Normalize both stored text and page text (collapse whitespace).
- Use 3 search strategies (exact, case-insensitive, fuzzy).
- Map normalized positions back to original positions using `mapNormPosToOriginal()`.
- This took **three iterations** to get right.

---

### Challenge D: Duplicate Highlighting

**Severity:** 🟡 Medium — Caused DOM corruption.

**Problem:** Users could select text that was already highlighted, creating nested `<mark>` elements. This broke the `surroundContents()` call and created visual glitches.

**Solution:** Added `findExistingHighlightInRange(range)` that checks:
1. If the selection start/end is inside an existing highlight.
2. If any `[data-notemaker-id]` elements exist within the selection range using `range.intersectsNode()`.
If found, the creation is blocked and the existing note's info popup is shown instead.

---

### Challenge E: Multi-Element Selection

**Severity:** 🟡 Medium — Limited functionality.

**Problem:** Users couldn't highlight text spanning across HTML elements (e.g., selecting a sentence that includes a bold word).

**Solution:** Implemented `applyMultiNodeHighlight()` which uses a `TreeWalker` to find individual text nodes, wraps each one in its own `<mark>`, and gives them all the same `data-notemaker-id`.

---

### Challenge F: User Interface Polish & Field Name Bug

**Severity:** 🟢 Low — Cosmetic issues and minor data display bugs.

**Problem 1 — `h.note` vs `h.comment`:** The info popup and notebook dashboard originally referenced `h.note` to display user comments, but the database schema stores this field as `h.comment`. This caused comments to appear blank even when they existed in the database.

**Solution:** Fixed all references from `h.note` to `h.comment` across `content.js` and `notebook.js`.

**Problem 2 — Static Notes Layout:** Long notes in the Notebook dashboard would stretch the page and make it difficult to scan through multiple notes.

**Solution:** Added **expand/collapse** functionality to note cards. Notes are truncated by default and expand when clicked. This made the dashboard significantly more usable.

**Problem 3 — Edit Workflow:** Users had to delete a highlight and re-create it to change colors, comments, or tags.

**Solution:** Added an **Edit button** to the highlight info popup. Clicking Edit opens the modal pre-filled with all existing data (subject, topic, tags, colors, comment, YouTube links). The Save button changes to "Update Note" and calls `DB.highlights.update(id, data)` instead of `create`.

---

## 12. Basic Workflow of the Project

### Creating a Note

```
1. User selects text on any webpage
2. Right-click → "Add to notemaker"
3. background.js sends 'showModal' message to content.js
4. content.js checks for duplicate highlights
5. If clean → shows modal overlay
6. User selects/creates Subject → stored in DB
7. User selects/creates Topic → stored in DB
8. User adds optional: tags, comment, YouTube link, colors
9. User clicks "Save Note"
10. content.js sends 'db.highlights.create' message to background.js
11. background.js calls notemakerDB.highlights.create(data)
12. Data saved to chrome.storage.local under "highlights" key
13. content.js wraps selected text in <mark> with inline styles
14. Notification: "Saved!"
```

### Viewing a Note (Click on Highlight)

```
1. User clicks on highlighted text
2. <mark> onclick fires → showHighlightInfo(id)
3. content.js sends 'db.highlights.getById' message
4. background.js fetches highlight, subject, topic
5. content.js creates info popup positioned near the click
6. Popup shows: Subject, Topic, Tags, Comment
7. User can Edit or Delete from popup
```

### Page Reload (Re-application)

```
1. Page loads → content.js runs at document_end
2. reapplyHighlights() fetches all highlights for current URL
3. For each saved highlight:
   a. Check if already applied (skip if yes)
   b. findTextRange(savedText) → tries exact match, then cross-node
   c. If found → applyHighlightToRange(range, styles, id)
   d. If not found → log warning
4. All highlights restored with original colors/styles
```

### Editing a Note

```
1. User clicks highlight → info popup appears
2. User clicks "✏️ Edit"
3. Modal opens pre-filled with existing data
4. "Save Note" button changes to "Update Note"
5. User modifies fields → clicks "Update Note"
6. content.js sends 'db.highlights.update' message
7. background.js calls notemakerDB.highlights.update(id, data)
8. Visual styles updated on all <mark> elements with matching ID
9. Notification: "Updated!"
```

---

## 13. Database Schema

### Entity Relationship Diagram

```
┌─────────────────┐       ┌─────────────────┐       ┌─────────────────────────┐
│    SUBJECTS      │       │     TOPICS       │       │       HIGHLIGHTS         │
├─────────────────┤       ├─────────────────┤       ├─────────────────────────┤
│ id        (PK)  │◄──┐   │ id        (PK)  │◄──┐   │ id             (PK)     │
│ name      (str) │   │   │ subjectId (FK)──┼───┘   │ subjectId      (FK)───► │
│ color     (hex) │   │   │ name      (str) │       │ topicId        (FK)───► │
│ createdAt (int) │   └───┼─subjectId (FK)  │       │ tags           (arr)    │
└─────────────────┘       └─────────────────┘       │ url            (str)    │
                                                     │ pageTitle      (str)    │
                           1 Subject has              │ selectedText   (str)    │
                           many Topics                │ styles         (obj)    │
                                                     │  ├ bgColor     (hex)    │
                           1 Topic has                │  ├ textColor   (hex)    │
                           many Highlights            │  ├ bold        (bool)   │
                                                     │  └ italic      (bool)   │
                                                     │ comment        (str)    │
                                                     │ youtubeLinks   (arr)    │
                                                     │ timestamp      (int)    │
                                                     └─────────────────────────┘
```

### Field Specifications

#### Subjects Table

| Field | Type | Example | Description |
|---|---|---|---|
| `id` | Number (PK) | `1770341900000` | Timestamp-based unique ID |
| `name` | String | `"JavaScript"` | Subject name (trimmed) |
| `color` | String (hex) | `"#4a9eff"` | Color for UI display |
| `createdAt` | Number | `1770341900000` | Unix timestamp in ms |

#### Topics Table

| Field | Type | Example | Description |
|---|---|---|---|
| `id` | Number (PK) | `1770341920000` | Timestamp-based unique ID |
| `subjectId` | Number (FK) | `1770341900000` | References parent Subject |
| `name` | String | `"Statements"` | Topic name (trimmed) |
| `createdAt` | Number | `1770341920000` | Unix timestamp in ms |

#### Highlights Table

| Field | Type | Example | Description |
|---|---|---|---|
| `id` | Number (PK) | `1770341951449` | Timestamp-based unique ID |
| `subjectId` | Number (FK) | `1770341900000` | References parent Subject |
| `topicId` | Number (FK) | `1770341920000` | References parent Topic |
| `tags` | Array\<String\> | `["syntax", "basics"]` | User-defined tags |
| `url` | String | `"https://w3schools.com/..."` | Page URL (hash stripped) |
| `pageTitle` | String | `"JS Statements"` | Page title at time of save |
| `selectedText` | String | `"These programming..."` | The raw text that was highlighted |
| `styles` | Object | `{ bgColor, textColor, bold, italic }` | Visual styling |
| `styles.bgColor` | String (hex) | `"#ffff99"` | Background color |
| `styles.textColor` | String (hex) | `"#000000"` | Text color |
| `styles.bold` | Boolean | `false` | Bold toggle |
| `styles.italic` | Boolean | `false` | Italic toggle |
| `comment` | String | `"Important definition"` | User comment/annotation |
| `youtubeLinks` | Array\<String\> | `["https://youtu.be/..."]` | Attached YouTube URLs |
| `timestamp` | Number | `1770341951449` | Creation timestamp in ms |

---

## 14. Future Improvements

### High Priority

| Improvement | Description |
|---|---|
| **Sync Storage** | Use `chrome.storage.sync` to sync notes across devices. Requires handling the 100KB limit. |
| **Partial Text Matching** | If a website updates its content slightly, the saved text may no longer match. Implement fuzzy matching with a confidence score. |
| **Undo/Redo** | Allow undoing the last highlight or delete action. |

### Medium Priority

| Improvement | Description |
|---|---|
| **Rich Text Comments** | Support Markdown or basic formatting in comments. |
| **Highlight Color Palette Per Subject** | Auto-assign highlight colors based on subject for easy visual categorization. |
| **Keyboard Shortcuts** | Add configurable shortcuts (e.g., `Ctrl+Shift+H` to highlight selected text). |
| **Batch Operations** | Delete multiple notes at once. Move notes between topics. |
| **PDF Support** | Extend highlighting to work on PDFs viewed in the browser. |

### Low Priority / Nice-to-Have

| Improvement | Description |
|---|---|
| **Cloud Sync** | Optional cloud backup via Google Drive or Firebase. |
| **Collaboration** | Share highlighted pages with other users. |
| **Analytics** | Show stats like "most highlighted domains", "notes per week". |
| **Dark/Light Mode Toggle** | Currently auto-detects via `prefers-color-scheme`. Add a manual toggle. |
| **Shadow DOM** | Move all injected UI into Shadow DOM to prevent CSS conflicts with host pages. |
| **Offline PWA Notebook** | Make the notebook page work offline as a PWA. |
| **Performance Optimization** | For pages with 100+ highlights, batch DOM operations and use `requestAnimationFrame`. |

---

*This report was generated as part of the notemaker browser extension project documentation. Last updated: February 24, 2026.*
