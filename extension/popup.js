// DOM Elements
const organizeBtn = document.getElementById('organizeBtn');
const btnText = document.getElementById('btnText');
const btnLoader = document.getElementById('btnLoader');
const backendUrlInput = document.getElementById('backendUrl');
const tabCountDiv = document.getElementById('tabCount');
const tabCountNumber = document.getElementById('tabCountNumber');
const statusMessage = document.getElementById('statusMessage');
const categoriesContainer = document.getElementById('categoriesContainer');
const categoriesList = document.getElementById('categoriesList');
const autoModeBtn = document.getElementById('autoModeBtn');
const manualModeBtn = document.getElementById('manualModeBtn');
const manualSection = document.getElementById('manualSection');
const customCategoriesInput = document.getElementById('customCategories');

// Current mode (auto or manual)
let currentMode = 'auto';

// Store categories and tab data globally for manipulation
let currentCategories = [];
let currentTabData = [];
let uncertainTabs = [];
let categoryColors = {};

// Load saved settings
chrome.storage.local.get(['backendUrl', 'customCategories', 'mode'], (result) => {
  if (result.backendUrl) {
    backendUrlInput.value = result.backendUrl;
  }
  if (result.customCategories) {
    customCategoriesInput.value = result.customCategories;
  }
  if (result.mode === 'manual') {
    setMode('manual');
  }
});

// Save backend URL on change
backendUrlInput.addEventListener('change', () => {
  chrome.storage.local.set({ backendUrl: backendUrlInput.value });
});

// Save custom categories on change
customCategoriesInput.addEventListener('change', () => {
  chrome.storage.local.set({ customCategories: customCategoriesInput.value });
});

// Mode toggle handlers
autoModeBtn.addEventListener('click', () => setMode('auto'));
manualModeBtn.addEventListener('click', () => setMode('manual'));

function setMode(mode) {
  currentMode = mode;
  chrome.storage.local.set({ mode });

  if (mode === 'auto') {
    autoModeBtn.classList.add('active');
    manualModeBtn.classList.remove('active');
    manualSection.classList.add('hidden');
  } else {
    autoModeBtn.classList.remove('active');
    manualModeBtn.classList.add('active');
    manualSection.classList.remove('hidden');
  }
}

// Main organize button handler
organizeBtn.addEventListener('click', async () => {
  try {
    // Disable button and show loader
    setLoading(true);
    hideMessage();
    categoriesContainer.classList.add('hidden');

    // Get all tabs in current window
    const tabs = await chrome.tabs.query({ currentWindow: true });

    // Show tab count
    tabCountNumber.textContent = tabs.length;
    tabCountDiv.classList.remove('hidden');

    // Prepare tab data for API
    currentTabData = tabs.map(tab => ({
      title: tab.title,
      url: tab.url,
      id: tab.id
    }));

    // Get backend URL
    const backendUrl = backendUrlInput.value.trim();
    if (!backendUrl) {
      throw new Error('Please enter a backend URL');
    }

    // Prepare request body
    const requestBody = {
      tabs: currentTabData.map(t => ({ title: t.title, url: t.url }))
    };

    // Add custom categories if in manual mode
    if (currentMode === 'manual') {
      const customCategories = customCategoriesInput.value.trim();
      if (!customCategories) {
        throw new Error('Please enter at least one category');
      }
      requestBody.custom_categories = customCategories.split(',').map(c => c.trim()).filter(c => c);
      if (requestBody.custom_categories.length === 0) {
        throw new Error('Please enter valid categories');
      }
    }

    // Call backend API
    showMessage('Sending tabs to AI for categorization...', 'info');
    const response = await fetch(`${backendUrl}/categorize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Backend error: ${response.status}`);
    }

    const result = await response.json();

    // Store categories globally
    currentCategories = result.categories;
    uncertainTabs = result.uncertain_tabs || [];

    // Initialize colors for each category
    currentCategories.forEach((cat, index) => {
      if (!categoryColors[cat.category]) {
        categoryColors[cat.category] = getCategoryColor(index);
      }
    });

    // Display categories
    displayCategories();

    // Save categories to storage
    chrome.storage.local.set({
      lastCategories: result.categories,
      lastCategorizedAt: new Date().toISOString()
    });

    showMessage('Tabs categorized! Hover over tabs to move or remove them.', 'success');

  } catch (error) {
    console.error('Error:', error);
    showMessage(`Error: ${error.message}`, 'error');
  } finally {
    setLoading(false);
  }
});

// Display categorized results
function displayCategories() {
  categoriesList.innerHTML = '';

  if ((!currentCategories || currentCategories.length === 0) && uncertainTabs.length === 0) {
    categoriesList.innerHTML = '<p style="text-align: center; color: #6b7280;">No categories found</p>';
    categoriesContainer.classList.remove('hidden');
    return;
  }

  // Create tab lookup map
  const tabMap = new Map(currentTabData.map(tab => [tab.url, tab]));

  // Display uncertain tabs first if any
  if (uncertainTabs.length > 0) {
    const uncertainSection = document.createElement('div');
    uncertainSection.className = 'uncertain-section';

    const uncertainHeader = document.createElement('div');
    uncertainHeader.className = 'uncertain-header';
    uncertainHeader.innerHTML = '<span class="uncertain-icon">?</span> Needs Your Input';
    uncertainSection.appendChild(uncertainHeader);

    uncertainTabs.forEach(uncertain => {
      const uncertainTab = document.createElement('div');
      uncertainTab.className = 'uncertain-tab';

      const title = document.createElement('div');
      title.className = 'uncertain-tab-title';
      title.textContent = uncertain.tab.title;
      uncertainTab.appendChild(title);

      const options = document.createElement('div');
      options.className = 'uncertain-options';

      uncertain.suggested_categories.forEach(cat => {
        const option = document.createElement('button');
        option.className = 'uncertain-option';
        option.textContent = cat;
        option.addEventListener('click', () => {
          assignUncertainTab(uncertain.tab, cat);
        });
        options.appendChild(option);
      });

      uncertainTab.appendChild(options);
      uncertainSection.appendChild(uncertainTab);
    });

    categoriesList.appendChild(uncertainSection);
  }

  // Display categories
  currentCategories.forEach((category, index) => {
    if (category.tabs.length === 0) return; // Skip empty categories

    const card = document.createElement('div');
    card.className = 'category-card';
    card.style.borderLeftColor = categoryColors[category.category] || getCategoryColor(index);

    const header = document.createElement('div');
    header.className = 'category-header';

    const name = document.createElement('div');
    name.className = 'category-name';
    name.textContent = category.category;

    const controls = document.createElement('div');
    controls.className = 'category-controls';

    const count = document.createElement('div');
    count.className = 'category-count';
    count.textContent = category.tabs.length;

    // Color picker
    const colorPicker = document.createElement('input');
    colorPicker.type = 'color';
    colorPicker.className = 'color-picker';
    colorPicker.value = categoryColors[category.category] || getCategoryColor(index);
    colorPicker.addEventListener('change', (e) => {
      categoryColors[category.category] = e.target.value;
      card.style.borderLeftColor = e.target.value;
    });

    controls.appendChild(count);
    controls.appendChild(colorPicker);
    header.appendChild(name);
    header.appendChild(controls);
    card.appendChild(header);

    // Add tabs
    category.tabs.forEach(tab => {
      const tabItem = document.createElement('div');
      tabItem.className = 'tab-item';

      const tabInfo = document.createElement('div');
      tabInfo.className = 'tab-info';

      const title = document.createElement('div');
      title.className = 'tab-title';
      title.textContent = tab.title;

      const url = document.createElement('div');
      url.className = 'tab-url';
      url.textContent = tab.url;

      tabInfo.appendChild(title);
      tabInfo.appendChild(url);
      tabItem.appendChild(tabInfo);

      // Tab actions
      const tabActions = document.createElement('div');
      tabActions.className = 'tab-actions';

      // Move button
      const moveBtn = document.createElement('button');
      moveBtn.className = 'tab-action-btn move';
      moveBtn.innerHTML = '↔';
      moveBtn.title = 'Move to another group';
      moveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showMoveMenu(moveBtn, tab, category.category);
      });

      // Remove button
      const removeBtn = document.createElement('button');
      removeBtn.className = 'tab-action-btn remove';
      removeBtn.innerHTML = '×';
      removeBtn.title = 'Remove from group';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeTabFromCategory(tab, category.category);
      });

      tabActions.appendChild(moveBtn);
      tabActions.appendChild(removeBtn);
      tabItem.appendChild(tabActions);

      card.appendChild(tabItem);
    });

    // Add group button
    const groupBtn = document.createElement('button');
    groupBtn.className = 'group-btn';
    groupBtn.textContent = `Create "${category.category}" Group`;

    groupBtn.addEventListener('click', () => {
      createTabGroup(category, categoryColors[category.category] || getCategoryColor(index), tabMap);
    });

    card.appendChild(groupBtn);
    categoriesList.appendChild(card);
  });

  categoriesContainer.classList.remove('hidden');
}

// Show move menu
function showMoveMenu(button, tab, currentCategory) {
  // Remove any existing menu
  const existingMenu = document.querySelector('.move-menu');
  if (existingMenu) existingMenu.remove();

  const menu = document.createElement('div');
  menu.className = 'move-menu';

  // Get other categories
  const otherCategories = currentCategories.filter(c => c.category !== currentCategory);

  if (otherCategories.length === 0) {
    const noOptions = document.createElement('div');
    noOptions.className = 'move-menu-item';
    noOptions.style.color = '#6b7280';
    noOptions.textContent = 'No other groups';
    menu.appendChild(noOptions);
  } else {
    otherCategories.forEach(cat => {
      const option = document.createElement('button');
      option.className = 'move-menu-item';
      option.textContent = cat.category;
      option.addEventListener('click', () => {
        moveTabToCategory(tab, currentCategory, cat.category);
        menu.remove();
      });
      menu.appendChild(option);
    });
  }

  // Position the menu
  const rect = button.getBoundingClientRect();
  menu.style.position = 'fixed';
  menu.style.top = `${rect.bottom + 5}px`;
  menu.style.left = `${rect.left - 60}px`;

  document.body.appendChild(menu);

  // Close menu when clicking outside
  const closeMenu = (e) => {
    if (!menu.contains(e.target) && e.target !== button) {
      menu.remove();
      document.removeEventListener('click', closeMenu);
    }
  };
  setTimeout(() => document.addEventListener('click', closeMenu), 0);
}

// Move tab to another category
function moveTabToCategory(tab, fromCategory, toCategory) {
  // Find and remove from source
  const sourceIndex = currentCategories.findIndex(c => c.category === fromCategory);
  if (sourceIndex !== -1) {
    currentCategories[sourceIndex].tabs = currentCategories[sourceIndex].tabs.filter(
      t => t.url !== tab.url
    );
  }

  // Add to destination
  const destIndex = currentCategories.findIndex(c => c.category === toCategory);
  if (destIndex !== -1) {
    currentCategories[destIndex].tabs.push(tab);
  }

  // Re-render
  displayCategories();
  showMessage(`Moved "${tab.title.substring(0, 30)}..." to ${toCategory}`, 'success');
}

// Remove tab from category
function removeTabFromCategory(tab, categoryName) {
  const catIndex = currentCategories.findIndex(c => c.category === categoryName);
  if (catIndex !== -1) {
    currentCategories[catIndex].tabs = currentCategories[catIndex].tabs.filter(
      t => t.url !== tab.url
    );
  }

  // Re-render
  displayCategories();
  showMessage(`Removed "${tab.title.substring(0, 30)}..." from ${categoryName}`, 'info');
}

// Assign uncertain tab to a category
function assignUncertainTab(tab, categoryName) {
  // Find or create category
  let catIndex = currentCategories.findIndex(c => c.category === categoryName);
  if (catIndex === -1) {
    currentCategories.push({ category: categoryName, tabs: [] });
    catIndex = currentCategories.length - 1;
  }

  // Add tab to category
  currentCategories[catIndex].tabs.push(tab);

  // Remove from uncertain
  uncertainTabs = uncertainTabs.filter(u => u.tab.url !== tab.url);

  // Re-render
  displayCategories();
  showMessage(`Added "${tab.title.substring(0, 30)}..." to ${categoryName}`, 'success');
}

// Create a tab group
async function createTabGroup(category, color, tabMap) {
  try {
    // Get tab IDs from the category
    const tabIds = category.tabs
      .map(tab => tabMap.get(tab.url))
      .filter(tab => tab && tab.id)
      .map(tab => tab.id);

    if (tabIds.length === 0) {
      showMessage('No matching tabs found to group', 'error');
      return;
    }

    // Create the group
    const groupId = await chrome.tabs.group({ tabIds });

    // Update group properties
    await chrome.tabGroups.update(groupId, {
      title: category.category,
      color: convertColorToChromeColor(color),
      collapsed: false
    });

    showMessage(`Created "${category.category}" group with ${tabIds.length} tabs`, 'success');

  } catch (error) {
    console.error('Error creating group:', error);
    showMessage(`Error creating group: ${error.message}`, 'error');
  }
}

// Utility functions
function setLoading(isLoading) {
  organizeBtn.disabled = isLoading;
  if (isLoading) {
    btnText.classList.add('hidden');
    btnLoader.classList.remove('hidden');
  } else {
    btnText.classList.remove('hidden');
    btnLoader.classList.add('hidden');
  }
}

function showMessage(text, type = 'info') {
  statusMessage.textContent = text;
  statusMessage.className = `status-message ${type}`;
  statusMessage.classList.remove('hidden');
}

function hideMessage() {
  statusMessage.classList.add('hidden');
}

function getCategoryColor(index) {
  const colors = [
    '#22c55e', // Green
    '#3b82f6', // Blue
    '#f59e0b', // Amber
    '#ef4444', // Red
    '#8b5cf6', // Purple
    '#06b6d4', // Cyan
    '#ec4899', // Pink
    '#f97316'  // Orange
  ];
  return colors[index % colors.length];
}

function convertColorToChromeColor(hexColor) {
  // Map hex colors to Chrome's supported colors
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);

  // Determine closest Chrome color based on RGB
  if (g > r && g > b) return 'green';
  if (b > r && b > g) return 'blue';
  if (r > g && r > b) {
    if (g > 100) return 'orange';
    if (b > 100) return 'pink';
    return 'red';
  }
  if (r > 200 && g > 200) return 'yellow';
  if (b > 150 && r > 100) return 'purple';
  if (g > 150 && b > 150) return 'cyan';
  return 'grey';
}

// Load last categories on popup open
chrome.storage.local.get(['lastCategories', 'lastCategorizedAt'], (result) => {
  if (result.lastCategories && result.lastCategorizedAt) {
    const lastTime = new Date(result.lastCategorizedAt);
    const now = new Date();
    const minutesAgo = Math.floor((now - lastTime) / 1000 / 60);

    if (minutesAgo < 30) {
      // Show cached results if less than 30 minutes old
      chrome.tabs.query({ currentWindow: true }, (tabs) => {
        currentTabData = tabs.map(tab => ({
          title: tab.title,
          url: tab.url,
          id: tab.id
        }));
        currentCategories = result.lastCategories;

        // Initialize colors
        currentCategories.forEach((cat, index) => {
          if (!categoryColors[cat.category]) {
            categoryColors[cat.category] = getCategoryColor(index);
          }
        });

        displayCategories();
        showMessage(`Showing cached results (${minutesAgo} min ago)`, 'info');
      });
    }
  }
});
