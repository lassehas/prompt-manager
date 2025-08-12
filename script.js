// Prompt Manager - Local Storage Application
class PromptManager {
    constructor() {
        this.db = null;
        this.dbName = 'PromptManagerDB';
        this.dbVersion = 1;
        this.currentCategory = 'all';
        this.selectedPrompt = null;
        this.contextMenu = null;
        this.draggedElement = null;
        this.draggedPromptId = null;
        this.dragTimeout = null;
        
        this.init();
    }

    async init() {
        try {
            await this.initDB();
            this.initEventListeners();
            this.initTheme();
            await this.loadData();
            this.updateStorageInfo();
        } catch (error) {
            console.error('Failed to initialize application:', error);
            this.showError('Failed to initialize the application. Please refresh the page.');
        }
    }

    // Database Operations
    async initDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                resolve();
            };
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Create prompts store
                if (!db.objectStoreNames.contains('prompts')) {
                    const promptStore = db.createObjectStore('prompts', { keyPath: 'id' });
                    promptStore.createIndex('category', 'category', { unique: false });
                    promptStore.createIndex('title', 'title', { unique: false });
                    promptStore.createIndex('favorite', 'favorite', { unique: false });
                    promptStore.createIndex('updated', 'updatedAt', { unique: false });
                }
                
                // Create categories store
                if (!db.objectStoreNames.contains('categories')) {
                    const categoryStore = db.createObjectStore('categories', { keyPath: 'id' });
                    
                    // Add default categories
                    const transaction = event.target.transaction;
                    const store = transaction.objectStore('categories');
                    
                    const defaultCategories = [
                        { id: 'general', name: 'General', color: '#3b82f6', description: 'General purpose prompts' },
                        { id: 'writing', name: 'Writing', color: '#10b981', description: 'Writing and content creation' },
                        { id: 'coding', name: 'Coding', color: '#8b5cf6', description: 'Programming and development' },
                        { id: 'research', name: 'Research', color: '#f59e0b', description: 'Research and analysis' }
                    ];
                    
                    defaultCategories.forEach(cat => store.add(cat));
                }
            };
        });
    }

    async getAllPrompts() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['prompts'], 'readonly');
            const store = transaction.objectStore('prompts');
            const request = store.getAll();
            
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAllCategories() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['categories'], 'readonly');
            const store = transaction.objectStore('categories');
            const request = store.getAll();
            
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async savePrompt(prompt) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['prompts'], 'readwrite');
            const store = transaction.objectStore('prompts');
            
            // Generate ID if new prompt
            if (!prompt.id) {
                prompt.id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
                prompt.createdAt = new Date().toISOString();
            }
            prompt.updatedAt = new Date().toISOString();
            
            const request = store.put(prompt);
            request.onsuccess = () => resolve(prompt);
            request.onerror = () => reject(request.error);
        });
    }

    async deletePrompt(id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['prompts'], 'readwrite');
            const store = transaction.objectStore('prompts');
            const request = store.delete(id);
            
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async saveCategory(category) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['categories'], 'readwrite');
            const store = transaction.objectStore('categories');
            
            if (!category.id) {
                category.id = Date.now().toString();
            }
            
            const request = store.put(category);
            request.onsuccess = () => resolve(category);
            request.onerror = () => reject(request.error);
        });
    }

    // UI Event Listeners
    initEventListeners() {
        // Header buttons
        document.getElementById('newPromptBtn').addEventListener('click', () => this.showPromptModal());
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());
        document.getElementById('settingsBtn').addEventListener('click', () => this.showSettingsModal());
        
        // Search functionality
        document.getElementById('searchInput').addEventListener('input', (e) => this.handleSearch(e.target.value));
        
        // Sort functionality
        document.getElementById('sortBy').addEventListener('change', (e) => this.handleSort(e.target.value));
        
        // Category navigation
        document.getElementById('categoryNav').addEventListener('click', (e) => this.handleCategoryClick(e));
        document.getElementById('newCategoryBtn').addEventListener('click', () => this.showNewCategoryDialog());
        
        // Modal event listeners
        this.initModalListeners();
        
        // Context menu
        document.addEventListener('click', () => this.hideContextMenu());
        document.addEventListener('contextmenu', (e) => this.handleContextMenu(e));
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));
        
        // Drag and drop functionality
        this.initDragAndDrop();
    }

    initModalListeners() {
        // Prompt modal
        const promptModal = document.getElementById('promptModal');
        const closeModal = document.getElementById('closeModal');
        const cancelBtn = document.getElementById('cancelBtn');
        const promptForm = document.getElementById('promptForm');
        const promptContent = document.getElementById('promptContent');
        const expandTextarea = document.getElementById('expandTextarea');
        
        [closeModal, cancelBtn].forEach(btn => {
            btn.addEventListener('click', () => this.hidePromptModal());
        });
        
        promptModal.addEventListener('click', (e) => {
            if (e.target === promptModal) this.hidePromptModal();
        });
        
        promptForm.addEventListener('submit', (e) => this.handlePromptSubmit(e));
        
        promptContent.addEventListener('input', () => this.updateCharCount());
        expandTextarea.addEventListener('click', () => this.toggleTextareaExpand());
        
        // Settings modal
        const settingsModal = document.getElementById('settingsModal');
        const closeSettingsModal = document.getElementById('closeSettingsModal');
        
        closeSettingsModal.addEventListener('click', () => this.hideSettingsModal());
        settingsModal.addEventListener('click', (e) => {
            if (e.target === settingsModal) this.hideSettingsModal();
        });
        
        // Settings buttons
        document.getElementById('exportBtn').addEventListener('click', () => this.exportData());
        document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
        document.getElementById('importFile').addEventListener('change', (e) => this.importData(e));
        document.getElementById('clearDataBtn').addEventListener('click', () => this.confirmClearData());
    }

    // Theme Management
    initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        this.setTheme(savedTheme);
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        this.setTheme(newTheme);
    }

    setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        
        const themeIcon = document.querySelector('.theme-icon');
        themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
    }

    // Data Loading and Display
    async loadData() {
        try {
            const [prompts, categories] = await Promise.all([
                this.getAllPrompts(),
                this.getAllCategories()
            ]);
            
            this.renderCategories(categories);
            this.renderPrompts(prompts);
            this.updateCategoryCounts(prompts);
            
        } catch (error) {
            console.error('Failed to load data:', error);
            this.showError('Failed to load your prompts. Please refresh the page.');
        }
    }

    renderCategories(categories) {
        const categoryNav = document.getElementById('categoryNav');
        const promptCategory = document.getElementById('promptCategory');
        
        // Clear existing custom categories
        const customCategories = categoryNav.querySelectorAll('.category-item:not([data-category="all"]):not([data-category="favorites"])');
        customCategories.forEach(cat => cat.remove());
        
        // Clear category select options
        const selectOptions = promptCategory.querySelectorAll('option:not([value=""])');
        selectOptions.forEach(option => option.remove());
        
        // Add categories to navigation and form select
        categories.forEach(category => {
            // Add to navigation
            const navItem = document.createElement('div');
            navItem.className = 'category-item';
            navItem.setAttribute('data-category', category.id);
            navItem.innerHTML = `
                <span class="category-icon" style="color: ${category.color}">📂</span>
                <span class="category-name">${category.name}</span>
                <span class="category-count">0</span>
            `;
            categoryNav.appendChild(navItem);
            
            // Add to form select
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            promptCategory.appendChild(option);
        });
    }

    renderPrompts(prompts, searchQuery = '') {
        const promptsGrid = document.getElementById('promptsGrid');
        const emptyState = document.getElementById('emptyState');
        
        // Filter prompts based on current category and search
        let filteredPrompts = this.filterPrompts(prompts, this.currentCategory, searchQuery);
        
        // Sort prompts
        const sortBy = document.getElementById('sortBy').value;
        filteredPrompts = this.sortPrompts(filteredPrompts, sortBy);
        
        // Clear grid
        promptsGrid.innerHTML = '';
        
        if (filteredPrompts.length === 0) {
            promptsGrid.appendChild(emptyState);
            return;
        }
        
        // Render prompt cards
        filteredPrompts.forEach(prompt => {
            const card = this.createPromptCard(prompt);
            promptsGrid.appendChild(card);
        });
    }

    createPromptCard(prompt) {
        const card = document.createElement('div');
        card.className = 'prompt-card';
        card.setAttribute('data-prompt-id', prompt.id);
        card.setAttribute('tabindex', '0');
        
        const tags = prompt.tags ? prompt.tags.split(',').map(tag => tag.trim()).filter(tag => tag) : [];
        const tagsHtml = tags.map(tag => `<span class="tag">${tag}</span>`).join('');
        
        const updatedDate = new Date(prompt.updatedAt).toLocaleDateString();
        
        card.innerHTML = `
            <div class="card-header">
                <h3 class="card-title">${this.escapeHtml(prompt.title)}</h3>
                <div class="card-actions">
                    <button class="card-copy-btn" title="Copy prompt content" data-prompt-id="${prompt.id}">📋</button>
                    <div class="card-favorite ${prompt.favorite ? 'active' : ''}">⭐</div>
                </div>
            </div>
            <div class="card-content">${this.escapeHtml(prompt.content)}</div>
            <div class="card-footer">
                <div class="card-meta">Updated ${updatedDate}</div>
            </div>
            ${tags.length > 0 ? `<div class="card-tags">${tagsHtml}</div>` : ''}
        `;
        
        card.addEventListener('click', (e) => {
            // Don't open editor if copy button was clicked
            if (e.target.closest('.card-copy-btn')) {
                e.stopPropagation();
                return;
            }
            this.editPrompt(prompt.id);
        });
        
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.editPrompt(prompt.id);
            } else if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
                e.preventDefault();
                this.copyPromptContent(prompt.id);
            }
        });
        
        // Clean up drag state when card loses focus
        card.addEventListener('blur', () => {
            if (this.draggedElement === card) {
                this.cleanupDragState();
            }
        });
        
        // Add copy button event listener
        const copyBtn = card.querySelector('.card-copy-btn');
        copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.copyPromptContent(prompt.id);
        });
        
        return card;
    }

    filterPrompts(prompts, category, searchQuery) {
        return prompts.filter(prompt => {
            // Category filter
            let categoryMatch = true;
            if (category === 'all') {
                categoryMatch = true;
            } else if (category === 'favorites') {
                categoryMatch = prompt.favorite;
            } else {
                categoryMatch = prompt.category === category;
            }
            
            // Search filter
            let searchMatch = true;
            if (searchQuery) {
                const query = searchQuery.toLowerCase();
                searchMatch = prompt.title.toLowerCase().includes(query) ||
                           prompt.content.toLowerCase().includes(query) ||
                           (prompt.tags && prompt.tags.toLowerCase().includes(query));
            }
            
            return categoryMatch && searchMatch;
        });
    }

    sortPrompts(prompts, sortBy) {
        return prompts.sort((a, b) => {
            switch (sortBy) {
                case 'title':
                    return a.title.localeCompare(b.title);
                case 'created':
                    return new Date(b.createdAt) - new Date(a.createdAt);
                case 'category':
                    return (a.category || '').localeCompare(b.category || '');
                case 'updated':
                default:
                    return new Date(b.updatedAt) - new Date(a.updatedAt);
            }
        });
    }

    updateCategoryCounts(prompts) {
        const counts = {
            all: prompts.length,
            favorites: prompts.filter(p => p.favorite).length
        };
        
        // Count prompts by category
        prompts.forEach(prompt => {
            if (prompt.category) {
                counts[prompt.category] = (counts[prompt.category] || 0) + 1;
            }
        });
        
        // Update UI
        Object.entries(counts).forEach(([category, count]) => {
            const countElement = document.getElementById(category === 'all' ? 'allCount' : 
                                                       category === 'favorites' ? 'favCount' : null);
            if (countElement) {
                countElement.textContent = count;
            } else {
                const categoryElement = document.querySelector(`[data-category="${category}"] .category-count`);
                if (categoryElement) {
                    categoryElement.textContent = count;
                }
            }
        });
    }

    // Event Handlers
    handleSearch(query) {
        this.loadData().then(() => {
            this.getAllPrompts().then(prompts => {
                this.renderPrompts(prompts, query);
            });
        });
    }

    handleSort(sortBy) {
        this.getAllPrompts().then(prompts => {
            this.renderPrompts(prompts, document.getElementById('searchInput').value);
        });
    }

    handleCategoryClick(e) {
        const categoryItem = e.target.closest('.category-item');
        if (!categoryItem) return;
        
        const category = categoryItem.getAttribute('data-category');
        if (!category) return;
        
        // Update active category
        document.querySelectorAll('.category-item').forEach(item => item.classList.remove('active'));
        categoryItem.classList.add('active');
        
        // Update current category and display
        this.currentCategory = category;
        document.getElementById('currentCategory').textContent = categoryItem.querySelector('.category-name').textContent;
        
        // Reload prompts
        this.getAllPrompts().then(prompts => {
            this.renderPrompts(prompts, document.getElementById('searchInput').value);
        });
    }

    handleContextMenu(e) {
        const promptCard = e.target.closest('.prompt-card');
        if (!promptCard) return;
        
        e.preventDefault();
        this.showContextMenu(e, promptCard.getAttribute('data-prompt-id'));
    }

    handleKeyboardShortcuts(e) {
        // Ctrl/Cmd + N: New prompt
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
            e.preventDefault();
            this.showPromptModal();
        }
        
        // Ctrl/Cmd + F: Focus search
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            document.getElementById('searchInput').focus();
        }
        
        // Escape: Close modals
        if (e.key === 'Escape') {
            this.hideAllModals();
            this.hideContextMenu();
        }
    }

    // Modal Management
    showPromptModal(promptId = null) {
        const modal = document.getElementById('promptModal');
        const modalTitle = document.getElementById('modalTitle');
        const form = document.getElementById('promptForm');
        
        // Reset form
        form.reset();
        this.updateCharCount();
        
        if (promptId) {
            modalTitle.textContent = 'Edit Prompt';
            this.loadPromptIntoForm(promptId);
        } else {
            modalTitle.textContent = 'New Prompt';
            // Set default category
            if (this.currentCategory !== 'all' && this.currentCategory !== 'favorites') {
                document.getElementById('promptCategory').value = this.currentCategory;
            }
        }
        
        modal.classList.add('show');
        document.getElementById('promptTitle').focus();
    }

    hidePromptModal() {
        document.getElementById('promptModal').classList.remove('show');
        this.selectedPrompt = null;
    }

    showSettingsModal() {
        this.updateSettingsStats();
        document.getElementById('settingsModal').classList.add('show');
    }

    hideSettingsModal() {
        document.getElementById('settingsModal').classList.remove('show');
    }

    hideAllModals() {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.remove('show');
        });
    }

    async loadPromptIntoForm(promptId) {
        try {
            const prompts = await this.getAllPrompts();
            const prompt = prompts.find(p => p.id === promptId);
            
            if (prompt) {
                this.selectedPrompt = prompt;
                document.getElementById('promptTitle').value = prompt.title;
                document.getElementById('promptCategory').value = prompt.category || '';
                document.getElementById('promptTags').value = prompt.tags || '';
                document.getElementById('promptContent').value = prompt.content;
                document.getElementById('promptFavorite').checked = prompt.favorite || false;
                this.updateCharCount();
            }
        } catch (error) {
            console.error('Failed to load prompt:', error);
            this.showError('Failed to load prompt details.');
        }
    }

    async handlePromptSubmit(e) {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const promptData = {
            title: document.getElementById('promptTitle').value.trim(),
            content: document.getElementById('promptContent').value.trim(),
            category: document.getElementById('promptCategory').value,
            tags: document.getElementById('promptTags').value.trim(),
            favorite: document.getElementById('promptFavorite').checked
        };
        
        // Validation
        if (!promptData.title || !promptData.content) {
            this.showError('Title and content are required.');
            return;
        }
        
        try {
            // Add ID for existing prompt
            if (this.selectedPrompt) {
                promptData.id = this.selectedPrompt.id;
                promptData.createdAt = this.selectedPrompt.createdAt;
            }
            
            await this.savePrompt(promptData);
            this.hidePromptModal();
            await this.loadData();
            this.showSuccess(this.selectedPrompt ? 'Prompt updated!' : 'Prompt created!');
            
        } catch (error) {
            console.error('Failed to save prompt:', error);
            this.showError('Failed to save prompt. Please try again.');
        }
    }

    // Context Menu
    showContextMenu(e, promptId) {
        this.hideContextMenu();
        
        const contextMenu = document.getElementById('contextMenu');
        contextMenu.classList.add('show');
        contextMenu.style.left = e.pageX + 'px';
        contextMenu.style.top = e.pageY + 'px';
        
        // Update context menu for favorite status
        this.getAllPrompts().then(prompts => {
            const prompt = prompts.find(p => p.id === promptId);
            const favoriteText = document.getElementById('favoriteText');
            favoriteText.textContent = prompt?.favorite ? 'Remove from Favorites' : 'Add to Favorites';
        });
        
        // Add event listeners
        this.contextMenu = {
            promptId,
            element: contextMenu
        };
        
        document.getElementById('editPrompt').onclick = () => {
            this.editPrompt(promptId);
            this.hideContextMenu();
        };
        
        document.getElementById('duplicatePrompt').onclick = () => {
            this.duplicatePrompt(promptId);
            this.hideContextMenu();
        };
        
        document.getElementById('copyPromptContent').onclick = () => {
            this.copyPromptContent(promptId);
            this.hideContextMenu();
        };
        
        document.getElementById('toggleFavorite').onclick = () => {
            this.togglePromptFavorite(promptId);
            this.hideContextMenu();
        };
        
        document.getElementById('deletePrompt').onclick = () => {
            this.confirmDeletePrompt(promptId);
            this.hideContextMenu();
        };
    }

    hideContextMenu() {
        const contextMenu = document.getElementById('contextMenu');
        contextMenu.classList.remove('show');
        this.contextMenu = null;
    }

    // Prompt Operations
    editPrompt(promptId) {
        this.showPromptModal(promptId);
    }

    async duplicatePrompt(promptId) {
        try {
            const prompts = await this.getAllPrompts();
            const originalPrompt = prompts.find(p => p.id === promptId);
            
            if (originalPrompt) {
                const duplicateData = {
                    ...originalPrompt,
                    title: originalPrompt.title + ' (Copy)',
                    id: null,
                    createdAt: null,
                    updatedAt: null
                };
                
                await this.savePrompt(duplicateData);
                await this.loadData();
                this.showSuccess('Prompt duplicated!');
            }
        } catch (error) {
            console.error('Failed to duplicate prompt:', error);
            this.showError('Failed to duplicate prompt.');
        }
    }

    async togglePromptFavorite(promptId) {
        try {
            const prompts = await this.getAllPrompts();
            const prompt = prompts.find(p => p.id === promptId);
            
            if (prompt) {
                prompt.favorite = !prompt.favorite;
                await this.savePrompt(prompt);
                await this.loadData();
                this.showSuccess(prompt.favorite ? 'Added to favorites!' : 'Removed from favorites!');
            }
        } catch (error) {
            console.error('Failed to update favorite:', error);
            this.showError('Failed to update favorite status.');
        }
    }

    confirmDeletePrompt(promptId) {
        if (confirm('Are you sure you want to delete this prompt? This action cannot be undone.')) {
            this.deletePromptById(promptId);
        }
    }

    async deletePromptById(promptId) {
        try {
            await this.deletePrompt(promptId);
            await this.loadData();
            this.showSuccess('Prompt deleted!');
        } catch (error) {
            console.error('Failed to delete prompt:', error);
            this.showError('Failed to delete prompt.');
        }
    }

    // Utility Functions
    updateCharCount() {
        const textarea = document.getElementById('promptContent');
        const charCount = document.getElementById('charCount');
        charCount.textContent = `${textarea.value.length} characters`;
    }

    toggleTextareaExpand() {
        const textarea = document.getElementById('promptContent');
        const button = document.getElementById('expandTextarea');
        
        textarea.classList.toggle('expanded');
        button.textContent = textarea.classList.contains('expanded') ? 'Collapse' : 'Expand';
    }

    updateStorageInfo() {
        // Estimate storage usage
        let totalSize = 0;
        for (let key in localStorage) {
            if (localStorage.hasOwnProperty(key)) {
                totalSize += localStorage[key].length;
            }
        }
        
        // Rough estimate for IndexedDB (not precise)
        this.getAllPrompts().then(prompts => {
            const promptsSize = JSON.stringify(prompts).length;
            const totalKB = Math.round((totalSize + promptsSize) / 1024);
            document.getElementById('storageInfo').textContent = `Storage used: ~${totalKB}KB`;
        });
    }

    async updateSettingsStats() {
        try {
            const [prompts, categories] = await Promise.all([
                this.getAllPrompts(),
                this.getAllCategories()
            ]);
            
            document.getElementById('totalPrompts').textContent = prompts.length;
            document.getElementById('totalCategories').textContent = categories.length;
            
            const dataSize = JSON.stringify({ prompts, categories }).length;
            const sizeKB = Math.round(dataSize / 1024);
            document.getElementById('storageUsed').textContent = `${sizeKB}KB`;
            
        } catch (error) {
            console.error('Failed to update stats:', error);
        }
    }

    // Data Management
    async exportData() {
        try {
            const [prompts, categories] = await Promise.all([
                this.getAllPrompts(),
                this.getAllCategories()
            ]);
            
            const exportData = {
                version: '1.0',
                exportDate: new Date().toISOString(),
                prompts,
                categories
            };
            
            const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            a.href = url;
            a.download = `prompt-manager-export-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            this.showSuccess('Data exported successfully!');
            
        } catch (error) {
            console.error('Failed to export data:', error);
            this.showError('Failed to export data.');
        }
    }

    async importData(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        try {
            const text = await file.text();
            const data = JSON.parse(text);
            
            // Validate data structure
            if (!data.prompts || !data.categories) {
                throw new Error('Invalid file format');
            }
            
            // Import categories first
            for (const category of data.categories) {
                await this.saveCategory(category);
            }
            
            // Import prompts
            for (const prompt of data.prompts) {
                await this.savePrompt(prompt);
            }
            
            await this.loadData();
            this.showSuccess(`Imported ${data.prompts.length} prompts and ${data.categories.length} categories!`);
            this.hideSettingsModal();
            
        } catch (error) {
            console.error('Failed to import data:', error);
            this.showError('Failed to import data. Please check the file format.');
        } finally {
            // Reset file input
            e.target.value = '';
        }
    }

    confirmClearData() {
        if (confirm('Are you sure you want to delete ALL data? This will permanently remove all prompts and custom categories. This action cannot be undone.')) {
            this.clearAllData();
        }
    }

    async clearAllData() {
        try {
            // Clear prompts
            const promptsTransaction = this.db.transaction(['prompts'], 'readwrite');
            const promptsStore = promptsTransaction.objectStore('prompts');
            await new Promise((resolve, reject) => {
                const request = promptsStore.clear();
                request.onsuccess = () => resolve();
                request.onerror = () => reject(request.error);
            });
            
            // Clear custom categories (keep defaults)
            const categoriesTransaction = this.db.transaction(['categories'], 'readwrite');
            const categoriesStore = categoriesTransaction.objectStore('categories');
            await new Promise((resolve, reject) => {
                const request = categoriesStore.clear();
                request.onsuccess = () => resolve();
                request.onerror = () => reject(request.error);
            });
            
            // Re-add default categories
            const defaultCategories = [
                { id: 'general', name: 'General', color: '#3b82f6', description: 'General purpose prompts' },
                { id: 'writing', name: 'Writing', color: '#10b981', description: 'Writing and content creation' },
                { id: 'coding', name: 'Coding', color: '#8b5cf6', description: 'Programming and development' },
                { id: 'research', name: 'Research', color: '#f59e0b', description: 'Research and analysis' }
            ];
            
            for (const category of defaultCategories) {
                await this.saveCategory(category);
            }
            
            await this.loadData();
            this.showSuccess('All data cleared successfully!');
            this.hideSettingsModal();
            
        } catch (error) {
            console.error('Failed to clear data:', error);
            this.showError('Failed to clear data.');
        }
    }

    showNewCategoryDialog() {
        const name = prompt('Enter category name:');
        if (name && name.trim()) {
            const colors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#06b6d4', '#84cc16'];
            const color = colors[Math.floor(Math.random() * colors.length)];
            
            this.saveCategory({
                name: name.trim(),
                color,
                description: ''
            }).then(() => {
                this.loadData();
                this.showSuccess('Category created!');
            }).catch(error => {
                console.error('Failed to create category:', error);
                this.showError('Failed to create category.');
            });
        }
    }

    // Utility Methods
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showSuccess(message) {
        this.showNotification(message, 'success');
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    // Drag and Drop functionality
    initDragAndDrop() {
        // Make prompt cards draggable
        document.addEventListener('mousedown', (e) => {
            const promptCard = e.target.closest('.prompt-card');
            if (promptCard && e.button === 0) { // Left mouse button
                // Don't start drag if clicking on copy button
                if (e.target.closest('.card-copy-btn')) {
                    return;
                }
                
                this.draggedElement = promptCard;
                this.draggedPromptId = promptCard.getAttribute('data-prompt-id');
                
                // Add visual feedback with a slight delay to distinguish click from drag
                this.dragTimeout = setTimeout(() => {
                    if (this.draggedElement) {
                        this.draggedElement.style.opacity = '0.5';
                        this.draggedElement.style.transform = 'rotate(5deg)';
                    }
                }, 100);
            }
        });
        
        // Handle drag over categories
        document.getElementById('categoryNav').addEventListener('dragover', (e) => {
            e.preventDefault();
            const categoryItem = e.target.closest('.category-item');
            if (categoryItem && this.draggedPromptId) {
                // Add visual feedback to category
                document.querySelectorAll('.category-item').forEach(item => {
                    item.classList.remove('drag-hover');
                });
                categoryItem.classList.add('drag-hover');
            }
        });
        
        document.getElementById('categoryNav').addEventListener('dragleave', (e) => {
            const categoryNav = document.getElementById('categoryNav');
            if (!categoryNav.contains(e.relatedTarget)) {
                document.querySelectorAll('.category-item').forEach(item => {
                    item.classList.remove('drag-hover');
                });
            }
        });
        
        // Handle drop on categories
        document.getElementById('categoryNav').addEventListener('drop', async (e) => {
            e.preventDefault();
            const categoryItem = e.target.closest('.category-item');
            
            if (categoryItem && this.draggedPromptId) {
                const newCategory = categoryItem.getAttribute('data-category');
                
                // Don't allow dropping on special categories
                if (newCategory === 'all' || newCategory === 'favorites') {
                    this.showError('Cannot move prompts to this category');
                    this.cleanupDragState();
                    return;
                }
                
                try {
                    // Update prompt category
                    const prompts = await this.getAllPrompts();
                    const prompt = prompts.find(p => p.id === this.draggedPromptId);
                    
                    if (prompt) {
                        const oldCategory = prompt.category;
                        prompt.category = newCategory;
                        await this.savePrompt(prompt);
                        await this.loadData();
                        
                        const categoryName = categoryItem.querySelector('.category-name').textContent;
                        this.showSuccess(`Moved prompt to ${categoryName}`);
                    }
                } catch (error) {
                    console.error('Failed to move prompt:', error);
                    this.showError('Failed to move prompt');
                }
            }
            
            // Clean up
            this.cleanupDragState();
        });
        
        // Clean up on mouse up anywhere - handles clicks that don't result in drag
        document.addEventListener('mouseup', (e) => {
            // Small delay to allow for drag operations to complete
            setTimeout(() => {
                this.cleanupDragState();
            }, 150);
        });
        
        // Clean up on mouse leave to handle edge cases
        document.addEventListener('mouseleave', () => {
            this.cleanupDragState();
        });
        
        // Enable draggable attribute on prompt cards
        this.enableDraggableCards();
    }
    
    enableDraggableCards() {
        // This will be called after rendering prompt cards
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        const promptCards = node.classList?.contains('prompt-card') ? [node] : 
                                          node.querySelectorAll ? node.querySelectorAll('.prompt-card') : [];
                        
                        promptCards.forEach(card => {
                            if (card && !card.hasAttribute('draggable')) {
                                card.setAttribute('draggable', 'true');
                                card.addEventListener('dragstart', this.handleDragStart.bind(this));
                                card.addEventListener('dragend', this.handleDragEnd.bind(this));
                            }
                        });
                    }
                });
            });
        });
        
        observer.observe(document.getElementById('promptsGrid'), {
            childList: true,
            subtree: true
        });
        
        // Enable existing cards
        document.querySelectorAll('.prompt-card').forEach(card => {
            card.setAttribute('draggable', 'true');
            card.addEventListener('dragstart', this.handleDragStart.bind(this));
            card.addEventListener('dragend', this.handleDragEnd.bind(this));
        });
    }
    
    handleDragStart(e) {
        const card = e.target.closest('.prompt-card');
        if (card) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/html', card.outerHTML);
            card.classList.add('dragging');
        }
    }
    
    handleDragEnd(e) {
        const card = e.target.closest('.prompt-card');
        if (card) {
            card.classList.remove('dragging');
        }
        this.cleanupDragState();
    }
    
    cleanupDragState() {
        // Clear any pending timeout first
        if (this.dragTimeout) {
            clearTimeout(this.dragTimeout);
            this.dragTimeout = null;
        }
        
        // Remove visual feedback from dragged element
        if (this.draggedElement) {
            this.draggedElement.style.opacity = '';
            this.draggedElement.style.transform = '';
            this.draggedElement.classList.remove('dragging');
        }
        
        // Remove hover states from categories
        document.querySelectorAll('.category-item').forEach(item => {
            item.classList.remove('drag-hover');
        });
        
        // Remove dragging class from all prompt cards
        document.querySelectorAll('.prompt-card').forEach(card => {
            card.classList.remove('dragging');
            // Also reset any inline styles that might have been applied
            if (card.style.opacity === '0.5') {
                card.style.opacity = '';
            }
            if (card.style.transform && card.style.transform.includes('rotate')) {
                card.style.transform = '';
            }
        });
        
        // Reset instance variables
        this.draggedElement = null;
        this.draggedPromptId = null;
    }

    // Copy functionality
    async copyPromptContent(promptId) {
        try {
            const prompts = await this.getAllPrompts();
            const prompt = prompts.find(p => p.id === promptId);
            
            if (!prompt) {
                this.showError('Prompt not found');
                return;
            }
            
            // Try modern clipboard API first
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(prompt.content);
                this.showSuccess('Prompt copied to clipboard!');
            } else {
                // Fallback for older browsers or non-secure contexts
                this.fallbackCopyTextToClipboard(prompt.content);
            }
            
        } catch (error) {
            console.error('Failed to copy prompt:', error);
            this.showError('Failed to copy prompt to clipboard');
        }
    }
    
    fallbackCopyTextToClipboard(text) {
        // Create a temporary textarea element
        const textArea = document.createElement('textarea');
        textArea.value = text;
        
        // Avoid scrolling to bottom
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        
        try {
            const successful = document.execCommand('copy');
            if (successful) {
                this.showSuccess('Prompt copied to clipboard!');
            } else {
                this.showError('Failed to copy prompt to clipboard');
            }
        } catch (err) {
            console.error('Fallback copy failed:', err);
            this.showError('Failed to copy prompt to clipboard');
        } finally {
            document.body.removeChild(textArea);
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <span>${message}</span>
            <button class="notification-close">&times;</button>
        `;
        
        // Add styles
        Object.assign(notification.style, {
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '1rem 1.5rem',
            borderRadius: '8px',
            color: 'white',
            fontWeight: '500',
            zIndex: '9999',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            minWidth: '300px',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            backgroundColor: type === 'success' ? '#10b981' : 
                           type === 'error' ? '#ef4444' : '#3b82f6'
        });
        
        // Add close functionality
        const closeBtn = notification.querySelector('.notification-close');
        closeBtn.style.cssText = 'background: none; border: none; color: white; font-size: 1.5rem; cursor: pointer; padding: 0;';
        closeBtn.addEventListener('click', () => {
            notification.remove();
        });
        
        document.body.appendChild(notification);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 5000);
        
        // Slide-in animation
        notification.style.transform = 'translateX(100%)';
        notification.style.transition = 'transform 0.3s ease-out';
        
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 10);
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.promptManager = new PromptManager();
});