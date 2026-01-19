// Background service worker for AI Tab Organizer

// Listen for extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('AI Tab Organizer installed');

    // Set default backend URL
    chrome.storage.local.set({
      backendUrl: 'http://localhost:8000'
    });
  }
});

// Listen for messages from popup or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'organizeTabs') {
    handleOrganizeTabs(request.data)
      .then(result => sendResponse({ success: true, data: result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep channel open for async response
  }

  if (request.action === 'createTabGroup') {
    createTabGroup(request.category, request.tabIds, request.color)
      .then(result => sendResponse({ success: true, data: result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'getTabCount') {
    chrome.tabs.query({ currentWindow: true }, (tabs) => {
      sendResponse({ count: tabs.length });
    });
    return true;
  }
});

// Handle tab organization
async function handleOrganizeTabs(data) {
  try {
    // Get all tabs
    const tabs = await chrome.tabs.query({ currentWindow: true });

    // Get backend URL from storage
    const storage = await chrome.storage.local.get(['backendUrl']);
    const backendUrl = storage.backendUrl || 'http://localhost:8000';

    // Prepare tab data
    const tabData = tabs.map(tab => ({
      title: tab.title,
      url: tab.url
    }));

    // Call backend API
    const response = await fetch(`${backendUrl}/categorize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ tabs: tabData })
    });

    if (!response.ok) {
      throw new Error(`Backend error: ${response.status}`);
    }

    const result = await response.json();

    // Store categories
    await chrome.storage.local.set({
      lastCategories: result.categories,
      lastCategorizedAt: new Date().toISOString()
    });

    return result;

  } catch (error) {
    console.error('Error organizing tabs:', error);
    throw error;
  }
}

// Create a tab group
async function createTabGroup(category, tabIds, color) {
  try {
    if (!tabIds || tabIds.length === 0) {
      throw new Error('No tabs to group');
    }

    // Create the group
    const groupId = await chrome.tabs.group({ tabIds });

    // Update group properties
    await chrome.tabGroups.update(groupId, {
      title: category,
      color: color || 'blue',
      collapsed: false
    });

    return { groupId, tabCount: tabIds.length };

  } catch (error) {
    console.error('Error creating tab group:', error);
    throw error;
  }
}

// Listen for tab updates to potentially re-categorize
chrome.tabs.onCreated.addListener((tab) => {
  // Could implement auto-categorization here
  console.log('New tab created:', tab.title);
});

console.log('AI Tab Organizer background service worker loaded');
