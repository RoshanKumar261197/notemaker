# notemaker - Browser Extension

A beautiful Manifest V3 browser extension for Chrome, Edge, and Brave that lets you highlight and annotate text on any webpage, organize notes into subjects and topics, with persistent storage.

## ✨ Features

### Core Functionality
- **Right-click context menu**: Select text on any page → Right-click → "Add to notemaker"
- **Beautiful modal interface**: Modern dark-mode popup with gradient styling
- **Hierarchical organization**: Subjects (Notebooks) → Topics → Notes
- **Custom highlights**: Choose background color, text color, bold, italic
- **10 preset color swatches**: Including dark-mode friendly options
- **Tags support**: Add comma-separated tags to any highlight
- **Notes/Comments**: Add optional notes to your highlights
- **YouTube links**: Attach video references to any highlight
- **Persistent highlights**: Highlights are automatically re-applied when you revisit a page

### Popup
- Quick tree view of all Subjects → Topics → Notes
- Global search across all notes
- Stats showing total subjects, topics, and notes
- Quick access to full Notebook view

### Notebook (Options Page)
- 3-column layout: Subjects | Topics | Notes
- Full note management with delete options
- Video References section with YouTube thumbnails
- **Export**: Download all data as JSON backup
- **Import**: Restore from JSON (replace or merge modes)

### Technical Features
- **Manifest V3** compliant (service worker background)
- **IndexedDB** storage via Dexie.js for reliable persistence
- **MutationObserver** for SPA compatibility (React, Vue, etc.)
- **CSS selector + text matching** for reliable re-highlighting
- **Dark/Light mode** support via `prefers-color-scheme`

## 📁 Folder Structure

```
notemaker/
├── manifest.json           # Extension manifest (V3)
├── background.js           # Service worker for context menu
├── content.js              # Content script for highlighting
├── content.css             # Styles for modal and highlights
├── db.js                   # Dexie.js database layer
├── popup/
│   ├── popup.html          # Extension popup
│   ├── popup.js            # Popup logic
│   └── popup.css           # Popup styles
├── notebook/
│   ├── notebook.html       # Options/Notebook page
│   ├── notebook.js         # Notebook logic
│   └── notebook.css        # Notebook styles
├── icons/
│   ├── icon16.png          # 16x16 icon
│   ├── icon32.png          # 32x32 icon
│   ├── icon48.png          # 48x48 icon
│   └── icon128.png         # 128x128 icon
├── lib/
│   └── dexie.min.js        # Dexie.js library
└── utils/
    └── selector.js         # CSS/XPath selector utilities
```

## 🚀 Installation

### Step 1: Load the Extension

1. Open your browser:
   - **Chrome**: Navigate to `chrome://extensions`
   - **Edge**: Navigate to `edge://extensions`
   - **Brave**: Navigate to `brave://extensions`

2. Enable **Developer mode** (toggle in top-right corner)

3. Click **"Load unpacked"**

4. Select the `notemaker` folder

5. The notemaker extension icon should appear in your toolbar!

### Step 2: Pin the Extension (Optional)
Click the puzzle piece icon in your toolbar and pin notemaker for easy access.

## 📖 How to Use

### Creating a Highlight

1. **Select text** on any webpage
2. **Right-click** to open context menu
3. Click **"Add to notemaker"**
4. In the modal:
   - Select or create a **Subject** (e.g., "Web Development")
   - Select or create a **Topic** (e.g., "JavaScript Basics")
   - Optionally add **tags** (comma-separated)
   - Choose **highlight colors** using swatches or color picker
   - Toggle **bold** or **italic** formatting
   - Add an optional **note/comment**
   - Add an optional **YouTube link**
5. Click **"Save"**

The selected text is now highlighted and will persist when you revisit the page!

### Viewing Your Notes

**Popup View:**
- Click the notemaker icon in your toolbar
- Browse your subjects and topics in the tree view
- Click notes to open their source pages

**Notebook View (Full Page):**
- Click "Open Notebook" in the popup, OR
- Right-click notemaker icon → Options
- Full 3-column interface for managing all notes

### Export/Import Data

**Export:**
1. Open Notebook (Options page)
2. Click "Export" button in header
3. JSON file downloads automatically

**Import:**
1. Open Notebook
2. Click "Import" button
3. Select your JSON backup file
4. Choose "Replace" (clear existing) or "Merge" (add to existing)

## 🔧 Development & Debugging

### View Console Logs
- **Content script logs**: Open DevTools on any page (F12) → Console
- **Background script logs**: Go to extensions page → Click "Service Worker" link
- **Popup logs**: Right-click popup → Inspect → Console

### Common Issues

**Highlights not appearing:**
- Make sure the page is fully loaded
- Check console for errors
- Try refreshing the page

**Context menu not appearing:**
- Make sure the extension is enabled
- Try reloading the extension
- Restart the browser

**Database issues:**
- Open DevTools → Application → IndexedDB → notemakerDB
- You can inspect/delete data here for debugging

## 🛠️ Technology Stack

- **Manifest V3**: Modern Chrome extension format
- **Dexie.js 3.2.4**: IndexedDB wrapper for reliable storage
- **Vanilla JavaScript**: No framework dependencies
- **Modern CSS**: Flexbox, Grid, CSS Variables, Gradients
- **Dark Mode**: Automatic via `prefers-color-scheme`

## 📊 Database Schema

```javascript
// Subjects (Notebooks)
subjects: {
  id: autoincrement,
  name: string,
  color: string (hex),
  createdAt: timestamp
}

// Topics (within subjects)
topics: {
  id: autoincrement,
  subjectId: number (FK),
  name: string,
  createdAt: timestamp
}

// Highlights (notes)
highlights: {
  id: autoincrement,
  subjectId: number (FK),
  topicId: number (FK),
  tags: string[],
  url: string,
  pageTitle: string,
  selectedText: string,
  selector: string (CSS),
  xpath: string,
  textOffset: object,
  styles: {
    bgColor: string,
    textColor: string,
    bold: boolean,
    italic: boolean
  },
  note: string,
  youtubeLinks: string[],
  timestamp: number
}
```

## 🎨 Color Presets

| Color | Hex | Use Case |
|-------|-----|----------|
| Yellow | #ffff99 | Default highlight |
| Pink | #ffcccb | Important |
| Green | #aaffaa | Completed/Good |
| Light Blue | #add8e6 | Information |
| Plum | #dda0dd | Creative |
| Gold | #ffd700 | Special |
| Pale Green | #98fb98 | Nature/Eco |
| Light Salmon | #ffa07a | Warning/Note |
| Dark Gray | #2d2d2d | Dark mode |
| Navy Dark | #1a1a2e | Dark mode alt |

## 📝 License

MIT License - Feel free to modify and distribute.

## 🤝 Contributing

Contributions are welcome! Feel free to submit issues or pull requests.

---

**Happy Note-taking! 📝✨**
