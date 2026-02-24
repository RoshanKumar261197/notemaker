/**
 * Selector Utilities for notemaker
 * Generates CSS selectors and XPath for highlighting persistence
 */

const SelectorUtils = {
    /**
     * Generate a unique CSS selector for an element
     */
    getCssSelector(element) {
        if (!element || element.nodeType !== Node.ELEMENT_NODE) {
            return null;
        }

        // If element has an ID, use it
        if (element.id) {
            return `#${CSS.escape(element.id)}`;
        }

        const path = [];
        let current = element;

        while (current && current.nodeType === Node.ELEMENT_NODE) {
            let selector = current.tagName.toLowerCase();

            // Add class names (limit to avoid overly specific selectors)
            if (current.classList.length > 0) {
                const classes = Array.from(current.classList)
                    .slice(0, 2)
                    .map(c => `.${CSS.escape(c)}`)
                    .join('');
                selector += classes;
            }

            // Add nth-child if needed for uniqueness
            const parent = current.parentElement;
            if (parent) {
                const siblings = Array.from(parent.children).filter(
                    s => s.tagName === current.tagName
                );
                if (siblings.length > 1) {
                    const index = siblings.indexOf(current) + 1;
                    selector += `:nth-of-type(${index})`;
                }
            }

            path.unshift(selector);

            // Stop at body or when we have enough specificity
            if (current.tagName === 'BODY' || path.length > 5) {
                break;
            }

            current = parent;
        }

        return path.join(' > ');
    },

    /**
     * Generate XPath for an element
     */
    getXPath(element) {
        if (!element) return null;

        if (element.id) {
            return `//*[@id="${element.id}"]`;
        }

        const parts = [];
        let current = element;

        while (current && current.nodeType === Node.ELEMENT_NODE) {
            let index = 1;
            let sibling = current.previousElementSibling;

            while (sibling) {
                if (sibling.tagName === current.tagName) {
                    index++;
                }
                sibling = sibling.previousElementSibling;
            }

            const tagName = current.tagName.toLowerCase();
            parts.unshift(`${tagName}[${index}]`);

            if (current.tagName === 'BODY') break;
            current = current.parentElement;
        }

        return '/' + parts.join('/');
    },

    /**
     * Get the text offset within a container
     */
    getTextOffset(range, container) {
        const preRange = document.createRange();
        preRange.setStart(container, 0);
        preRange.setEnd(range.startContainer, range.startOffset);

        return {
            start: preRange.toString().length,
            end: preRange.toString().length + range.toString().length
        };
    },

    /**
     * Find text in document and create a range
     */
    findTextInDocument(text, containerSelector = null) {
        const searchRoot = containerSelector
            ? document.querySelector(containerSelector)
            : document.body;

        if (!searchRoot) return null;

        const walker = document.createTreeWalker(
            searchRoot,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );

        const normalizedSearch = text.trim().replace(/\s+/g, ' ');
        let accumulator = '';
        const textNodes = [];

        while (walker.nextNode()) {
            textNodes.push({
                node: walker.currentNode,
                start: accumulator.length,
                text: walker.currentNode.textContent
            });
            accumulator += walker.currentNode.textContent;
        }

        const normalizedContent = accumulator.replace(/\s+/g, ' ');
        const searchIndex = normalizedContent.indexOf(normalizedSearch);

        if (searchIndex === -1) return null;

        // Find the actual position accounting for whitespace normalization
        let charCount = 0;
        let normalizedCount = 0;
        let startInfo = null;
        let endInfo = null;

        for (const nodeInfo of textNodes) {
            for (let i = 0; i < nodeInfo.text.length; i++) {
                const char = nodeInfo.text[i];
                const isWhitespace = /\s/.test(char);

                if (!isWhitespace || (normalizedCount > 0 && !/\s/.test(normalizedContent[normalizedCount - 1]))) {
                    if (!isWhitespace) {
                        if (normalizedCount === searchIndex && !startInfo) {
                            startInfo = { node: nodeInfo.node, offset: i };
                        }
                        if (normalizedCount === searchIndex + normalizedSearch.length - 1) {
                            endInfo = { node: nodeInfo.node, offset: i + 1 };
                            break;
                        }
                        normalizedCount++;
                    } else {
                        normalizedCount++;
                    }
                }
                charCount++;
            }
            if (endInfo) break;
        }

        if (!startInfo || !endInfo) return null;

        const range = document.createRange();
        range.setStart(startInfo.node, startInfo.offset);
        range.setEnd(endInfo.node, endInfo.offset);

        return range;
    },

    /**
     * Get selection info including selector and offset
     */
    getSelectionInfo(selection) {
        if (!selection || selection.rangeCount === 0) return null;

        const range = selection.getRangeAt(0);
        const text = range.toString().trim();

        if (!text) return null;

        // Get the common ancestor container
        const container = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;

        return {
            selectedText: text,
            selector: this.getCssSelector(container),
            xpath: this.getXPath(container),
            textOffset: this.getTextOffset(range, container)
        };
    }
};

// Make available globally
if (typeof window !== 'undefined') {
    window.SelectorUtils = SelectorUtils;
}
