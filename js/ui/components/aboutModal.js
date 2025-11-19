/**
 * کامپوننت مودال درباره
 */
export const html = `
  <div id="aboutModal" class="modal hidden">
    <div class="modal-content">
      <div class="modal-header">
        <h2>درباره پارسی‌نگار</h2>
        <button id="closeAboutBtn"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div class="about-branding">
            <div class="about-logo" title="لوگوی پارسی‌نگار"></div>
            <h3>پارسی‌نگار</h3>
            <p>ویرایشگر مارک‌داون آنلاین با تمرکز بر تجربه کاربری مناسب برای زبان فارسی.</p>
        </div>
        <div class="about-footer">
            <a href="https://github.com/barnevis/parsiNegar" target="_blank" class="github-link" title="گیت‌هاب">
              <i class="fab fa-github"></i> گیت‌هاب پروژه
            </a>
            <a href="https://github.com/barnevis/parsiNegar/releases" target="_blank" class="version-link">نسخه ۲.۱۹.۰</a>
        </div>
      </div>
    </div>
  </div>
`;