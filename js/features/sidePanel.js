import { elements } from '../utils/dom.js';
import { EventBus } from '../core/eventBus.js';
import { state } from '../core/state.js';
import * as storage from '../utils/storage.js';
import { removeFileExtension, slugifyHeading, debounce } from '../utils/helpers.js';
import { customConfirm, customPrompt, customAlert } from './modal.js';
import { Parser } from '../markdown/parser.js';

/**
 * ماژول پنل کناری
 * این ماژول فقط مسئولیت مدیریت پنل کناری (محتوا، باز/بسته شدن) را بر عهده دارد
 * و از طریق رویدادها با سایر بخش‌ها ارتباط برقرار می‌کند.
 */
let isSearchActive = false;

// --- مدیریت پنل ---

function openPanel(panelName) {
    if (state.activePanel === panelName && !elements.sidePanel.classList.contains('is-closed')) return;

    state.isSidePanelOpen = true;
    state.activePanel = panelName;

    const isFiles = panelName === 'files';
    elements.sidePanelTitle.textContent = isFiles ? 'پرونده‌ها' : 'فهرست مطالب';
    elements.filesPanel.classList.toggle('active', isFiles);
    elements.tocPanel.classList.toggle('active', !isFiles);

    elements.sidePanel.classList.remove('is-closed');
    EventBus.emit('sidePanel:opened', panelName);
    EventBus.emit('settings:save');

    if (isFiles) {
        populateFilesList();
    } else {
        updateToc();
        // فعال‌سازی هایلایت کردن خودکار در صورت باز شدن پنل TOC
        highlightActiveTocItem();
    }
}

function closePanel() {
    if (!state.isSidePanelOpen && elements.sidePanel.classList.contains('is-closed')) return;
    
    state.isSidePanelOpen = false;
    state.activePanel = null;

    elements.sidePanel.classList.add('is-closed');
    EventBus.emit('sidePanel:closed');
    EventBus.emit('settings:save');
}

function togglePanel(panelName) {
    if (state.activePanel === panelName && !elements.sidePanel.classList.contains('is-closed')) {
        closePanel();
    } else {
        openPanel(panelName);
    }
}


// --- منطق فهرست مطالب (TOC) ---

function extractHeadings() {
    const content = document.getElementById('editor').value;
    const headings = [];
    const tokens = Parser.getTokens(content);

    tokens.forEach((token, i) => {
        if (token.type === 'heading_open') { // ParsNeshan / markdown-it
            const textToken = tokens[i + 1];
            if (textToken && textToken.type === 'inline' && textToken.children) {
                const text = textToken.children
                    .filter(child => child.type === 'text')
                    .map(child => child.content)
                    .join('');
                headings.push({
                    level: parseInt(token.tag.substring(1), 10),
                    text: text,
                    id: slugifyHeading(text)
                });
            }
        } else if (token.type === 'heading') { // Marked
            const text = token.text;
            headings.push({
                level: token.depth,
                text: text,
                id: slugifyHeading(text)
            });
        }
    });
    return headings;
}

function buildTocStructure(headings) {
    const root = { children: [], level: 0 };
    const stack = [root];
    headings.forEach(heading => {
        const node = { ...heading, children: [] };
        while (stack.length > 1 && stack[stack.length - 1].level >= heading.level) {
            stack.pop();
        }
        // اطمینان از اینکه هیچ‌وقت روت اصلی pop نمی‌شود
        if(stack[stack.length - 1].level >= heading.level) {
            // این حالت نباید اتفاق بیفتد مگر اینکه سطح عنوان 0 یا کمتر باشد
        }
        
        stack[stack.length - 1].children.push(node);
        stack.push(node);
    });
    return root.children;
}

function createTocHtml(structure, level = 0) {
    if (!structure.length) return '';
    let html = '<ul class="toc-list-inner">';
    structure.forEach(item => {
        const hasChildren = item.children && item.children.length > 0;
        // آیکون پیش‌فرض برای حالت باز (expanded): fa-angle-down
        const iconClass = hasChildren ? 'fa-angle-down' : ''; 
        html += `
            <li class="toc-item" style="--level: ${level}">
                <div class="toc-link" data-target="${item.id}">
                    ${hasChildren ? `<span class="toc-toggle"><i class="fas ${iconClass}"></i></span>` : '<span style="width:1.2rem; display:inline-block;"></span>'}
                    <a href="#${item.id}">${item.text}</a>
                </div>
                ${hasChildren ? createTocHtml(item.children, level + 1) : ''}
            </li>`;
    });
    html += '</ul>';
    return html;
}

/**
 * یافتن و هایلایت کردن آیتم فعال در فهرست مطالب بر اساس اسکرول
 */
const highlightActiveTocItem = debounce(() => {
    if (state.activePanel !== 'toc') return;

    const preview = elements.preview;
    const headings = Array.from(preview.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]'));
    
    if (headings.length === 0) return;

    let activeId = null;
    // یک آفست برای اینکه کمی قبل از رسیدن عنوان به بالای صفحه هایلایت شود
    const offset = 50; 

    // پیدا کردن عنوانی که نزدیک‌ترین فاصله را به بالای اسکرول دارد
    for (let i = 0; i < headings.length; i++) {
        const heading = headings[i];
        if (heading.offsetTop - preview.offsetTop <= preview.scrollTop + offset) {
            activeId = heading.id;
        } else {
            break; // چون عنوان‌ها به ترتیب هستند، اگر از یکی رد شدیم بقیه هم پایین‌تر هستند
        }
    }

    // اگر هیچ عنوانی بالاتر از اسکرول نبود (ابتدای صفحه)، اولین عنوان را انتخاب نکن مگر اینکه اسکرول خیلی کم باشد
    if (!activeId && headings.length > 0 && preview.scrollTop < 100) {
       // activeId = headings[0].id; // اختیاری: فعال کردن اولین عنوان در بالای صفحه
    }

    // حذف کلاس فعال از همه
    elements.tocList.querySelectorAll('.toc-link').forEach(link => link.classList.remove('active'));

    if (activeId) {
        const activeLink = elements.tocList.querySelector(`.toc-link[data-target="${activeId}"]`);
        if (activeLink) {
            activeLink.classList.add('active');
            // اطمینان از اینکه آیتم فعال در دید کاربر در پنل کناری است
            // activeLink.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }
}, 50); // Debounce time

function updateToc() {
    if (state.activePanel !== 'toc') return;

    const headings = extractHeadings();
    const structure = buildTocStructure(headings);
    elements.tocList.innerHTML = createTocHtml(structure);
    
    // افزودن رویداد کلیک برای باز/بسته کردن زیرمجموعه‌ها
    elements.tocList.querySelectorAll('.toc-toggle').forEach(toggle => {
        toggle.addEventListener('click', (e) => {
            e.stopPropagation(); // جلوگیری از تریگر شدن کلیک روی لینک والد
            const item = e.target.closest('.toc-item');
            const icon = toggle.querySelector('i');
            
            item.classList.toggle('collapsed');
            
            // تغییر آیکون بر اساس وضعیت
            if (item.classList.contains('collapsed')) {
                icon.classList.replace('fa-angle-down', 'fa-angle-left'); // حالت بسته: ›
            } else {
                icon.classList.replace('fa-angle-left', 'fa-angle-down'); // حالت باز: فلش پایین
            }
        });
    });

    // افزودن رویداد کلیک روی لینک‌ها (برای اسکرول و هایلایت دستی)
    elements.tocList.querySelectorAll('.toc-link').forEach(linkDiv => {
        linkDiv.addEventListener('click', (e) => {
            // اگر روی دکمه toggle کلیک شده باشد، کاری نکن (توسط لیسنر بالا هندل می‌شود)
            if (e.target.closest('.toc-toggle')) return;

            e.preventDefault();
            const id = linkDiv.dataset.target;
            const element = elements.preview.querySelector(`[id="${id}"]`);
            
            if (element) {
                element.scrollIntoView({ behavior: 'smooth' });
                
                // هایلایت کردن دستی (قبل از اینکه اسکرول اسپای اجرا شود)
                elements.tocList.querySelectorAll('.toc-link').forEach(l => l.classList.remove('active'));
                linkDiv.classList.add('active');
            }
        });
    });
    
    // اجرای اولیه هایلایت
    highlightActiveTocItem();
}


// --- منطق لیست پرونده‌ها و جست‌وجو ---

function openSearch() {
    if (isSearchActive) return;
    isSearchActive = true;
    elements.filesControls.classList.add('searching');
    elements.fileSearchInput.focus();
}

function closeSearch() {
    if (!isSearchActive) return;
    isSearchActive = false;
    elements.filesControls.classList.remove('searching');
    elements.fileSearchInput.value = '';
    elements.clearFileSearchBtn.classList.remove('visible');
    populateFilesList(); // بازنشانی لیست
}

async function populateFilesList(searchTerm = '') {
    const files = await storage.getAllFilesFromDB();
    const activeSortItem = elements.fileSortMenu.querySelector('.sort-dropdown-item.active');
    const sortOrder = activeSortItem ? activeSortItem.dataset.value : 'modified-desc';

    const searchTermLower = searchTerm.trim().toLowerCase();
    const filteredFiles = searchTermLower
        ? files.filter(file => removeFileExtension(file.id).toLowerCase().includes(searchTermLower))
        : files;

    filteredFiles.sort((a, b) => {
        const aCreation = a.creationDate || a.lastModified;
        const bCreation = b.creationDate || b.lastModified;
        switch (sortOrder) {
            case 'name-asc':
                return a.id.localeCompare(b.id, 'fa');
            case 'name-desc':
                return b.id.localeCompare(a.id, 'fa');
            case 'modified-asc':
                return a.lastModified - b.lastModified;
            case 'created-desc':
                return bCreation - aCreation;
            case 'created-asc':
                return aCreation - bCreation;
            case 'modified-desc':
            default:
                return b.lastModified - a.lastModified;
        }
    });
    
    if (filteredFiles.length === 0) {
        const message = searchTermLower ? 'پرونده‌ای یافت نشد.' : 'پرونده‌ای یافت نشد.';
        elements.filesList.innerHTML = `<p class="empty-list-message">${message}</p>`;
        return;
    }

    elements.filesList.innerHTML = filteredFiles.map(file => `
        <div class="file-item ${file.id === state.currentFileId ? 'active' : ''}" data-id="${file.id}">
            <span class="file-name" title="آخرین تغییر: ${new Date(file.lastModified).toLocaleString('fa-IR')}">${removeFileExtension(file.id)}</span>
            <div class="file-actions-menu">
                <button class="file-actions-toggle" title="گزینه‌ها"><i class="fas fa-ellipsis-v"></i></button>
                <div class="file-actions-dropdown hidden">
                    <a href="#" class="rename-file-btn"><i class="fas fa-edit"></i> تغییر نام</a>
                    <a href="#" class="properties-file-btn"><i class="fas fa-info-circle"></i> ویژگی‌ها</a>
                    <a href="#" class="delete-file-btn danger-action"><i class="fas fa-trash"></i> حذف</a>
                </div>
            </div>
        </div>
    `).join('');
    
    // افزودن رویدادها به عناصر جدید لیست پرونده‌ها
    elements.filesList.querySelectorAll('.file-item').forEach(el => {
        el.querySelector('.file-name')?.addEventListener('click', handleLoadFile);
        el.querySelector('.file-actions-toggle')?.addEventListener('click', toggleFileActionsMenu);
        el.querySelector('.rename-file-btn')?.addEventListener('click', handleRenameFile);
        el.querySelector('.properties-file-btn')?.addEventListener('click', handleShowProperties);
        el.querySelector('.delete-file-btn')?.addEventListener('click', handleDeleteFile);
    });
}

function toggleFileActionsMenu(e) {
    e.stopPropagation();
    const currentDropdown = e.target.closest('.file-actions-menu').querySelector('.file-actions-dropdown');
    document.querySelectorAll('.file-actions-dropdown').forEach(dropdown => {
        if (dropdown !== currentDropdown) dropdown.classList.add('hidden');
    });
    currentDropdown.classList.toggle('hidden');
}

async function handleLoadFile(e) {
    const id = e.target.closest('.file-item').dataset.id;
    const file = await storage.getFileFromDB(id);
    if (file && state.currentFileId !== file.id) {
        EventBus.emit('file:load', file);
    }
}

async function handleRenameFile(e) {
    e.preventDefault();
    const oldId = e.target.closest('.file-item').dataset.id;
    const newName = await customPrompt('نام جدید پرونده را وارد کنید:', removeFileExtension(oldId), 'تغییر نام');
    if(newName && newName.trim() !== '' && newName !== removeFileExtension(oldId)) {
        const newId = newName.trim() + '.md';
        if (await storage.getFileFromDB(newId)) {
            return customAlert('پرونده‌ای با این نام وجود دارد.');
        }
        const file = await storage.getFileFromDB(oldId);
        await storage.saveFileToDB(newId, file.content, { creationDate: file.creationDate });
        await storage.deleteFileFromDB(oldId);
        if (state.currentFileId === oldId) {
            state.currentFileId = newId;
            elements.filename.value = removeFileExtension(newId);
            EventBus.emit('file:renamed', { oldId, newId });
        }
        populateFilesList();
    }
}

async function handleDeleteFile(e) {
    e.preventDefault();
    const id = e.target.closest('.file-item').dataset.id;
    const confirmed = await customConfirm(`آیا از حذف پرونده «${removeFileExtension(id)}» مطمئن هستید؟`);
    if (confirmed) {
        await storage.deleteFileFromDB(id);
        if (state.currentFileId === id) {
            EventBus.emit('file:new');
        }
        populateFilesList();
    }
}

async function handleShowProperties(e) {
    e.preventDefault();
    const id = e.target.closest('.file-item').dataset.id;
    const file = await storage.getFileFromDB(id);
    if (file) {
        EventBus.emit('file:showProperties', file);
    }
}

function handleSortChange(e) {
    e.preventDefault();
    const targetItem = e.target.closest('.sort-dropdown-item');
    if (!targetItem) return;

    elements.fileSortMenu.querySelectorAll('.sort-dropdown-item').forEach(item => item.classList.remove('active'));
    targetItem.classList.add('active');
    elements.fileSortMenu.classList.add('hidden');

    populateFilesList();
    EventBus.emit('settings:save');
}


// --- مقداردهی اولیه ---

export function init() {
    // گوش دادن به رویدادها از ماژول‌های دیگر (مانند نوار فعالیت)
    EventBus.on('sidePanel:toggle', togglePanel);
    EventBus.on('sidePanel:close', closePanel);
    EventBus.on('sidePanel:restore', (savedState) => {
        if (savedState && savedState.isSidePanelOpen && savedState.activePanel) {
            openPanel(savedState.activePanel);
        } else {
            closePanel();
        }
    });

    // رویدادهای مربوط به کنترل‌های داخلی پنل
    elements.closeSidePanelBtn.addEventListener('click', closePanel);
    elements.newFileSideBtn.addEventListener('click', () => EventBus.emit('file:new'));
    elements.fileSortToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        elements.fileSortMenu.classList.toggle('hidden');
    });
    elements.fileSortMenu.addEventListener('click', handleSortChange);
    elements.openFileSearchBtn.addEventListener('click', openSearch);
    elements.fileSearchInput.addEventListener('input', () => {
        const term = elements.fileSearchInput.value;
        populateFilesList(term);
        elements.clearFileSearchBtn.classList.toggle('visible', term.length > 0);
    });
    elements.clearFileSearchBtn.addEventListener('click', () => {
        elements.fileSearchInput.value = '';
        elements.fileSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
        elements.fileSearchInput.focus();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isSearchActive) {
            e.preventDefault();
            closeSearch();
        }
    });
    document.addEventListener('click', (e) => {
        if (isSearchActive && !elements.filesControls.contains(e.target)) {
            closeSearch();
        }
    });
    
    // رویدادهای مربوط به به‌روزرسانی محتوای پنل
    EventBus.on('toc:update', updateToc);
    EventBus.on('file:listChanged', () => {
        if (state.activePanel === 'files') {
            populateFilesList(elements.fileSearchInput.value);
        }
    });
    EventBus.on('file:load', () => {
        if (state.activePanel === 'files') {
            populateFilesList(elements.fileSearchInput.value);
        }
    });

    // افزودن شنونده اسکرول برای Scrollspy
    elements.preview.addEventListener('scroll', highlightActiveTocItem);
}