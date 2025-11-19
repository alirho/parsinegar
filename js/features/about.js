import { elements } from '../utils/dom.js';
import { uiManager } from '../ui/uiManager.js';

/**
 * ماژول مدیریت مودال «درباره»
 */

let aboutModalInitialized = false;

function closeAboutModal() {
    if (elements.aboutModal) {
        elements.aboutModal.classList.add('hidden');
    }
}

async function openAboutModal(e) {
    e.preventDefault();
    await uiManager.ensureComponentLoaded('aboutModal');
    elements.aboutModal.classList.remove('hidden');

    if (!aboutModalInitialized) {
        elements.closeAboutBtn.addEventListener('click', closeAboutModal);
        
        // بستن با کلیک بیرون از مودال
        elements.aboutModal.addEventListener('click', (ev) => {
            if (ev.target === elements.aboutModal) {
                closeAboutModal();
            }
        });

        aboutModalInitialized = true;
    }
}

export function init() {
    if (elements.menuLogoLink) {
        elements.menuLogoLink.addEventListener('click', openAboutModal);
    }
}
