/**
 * Politala Hotspot - Text Content Module
 * Centralized text content management for easy localization and updates
 * Supports Mikrotik RouterOS 7.22.1+
 */

const textContent = {
    id: {
        pageTitle: "Portal Login Hotspot Politala",
        politeknikName: "Politeknik Negeri Tanah Laut",
        loginPrimarySubtitle: "Selamat datang! Masuk dengan Akun Resmi (NIM/NIP) atau lanjutkan sebagai Tamu.",
        usernamePlaceholder: "Username (NIM/NIP)",
        passwordPlaceholder: "Password",
        forgotPassword: "Lupa password?",
        loginWithOfficialAccount: "Login dengan Akun Resmi",
        guestLoginBtn: "Lanjutkan sebagai Tamu",
        guestInfoBox: "Akses Tamu: Kecepatan terbatas, sesi dibatasi waktu, dan aktivitas tetap dicatat untuk keamanan jaringan.",
        agreementText1: "Dengan melanjutkan, Anda menyetujui",
        termsAndConditions: "Syarat & Ketentuan",
        agreementText2: "dan",
        loginGuide: "Panduan Pengguna",
        technicalDetails: "Lihat Detail Teknis",
        footerText: "© {year} ICT Politeknik Negeri Tanah Laut",
        langIndonesianTitle: "Ganti ke Bahasa Indonesia",
        langEnglishTitle: "Switch to English",
        closeModalTitle: "Tutup Modal",
        closeButton: "Tutup"
    },
    en: {
        pageTitle: "Politala Hotspot Login Portal",
        politeknikName: "Politeknik Negeri Tanah Laut",
        loginPrimarySubtitle: "Welcome! Login with your Official Account (NIM/NIP) or continue as Guest.",
        usernamePlaceholder: "Username (NIM/NIP)",
        passwordPlaceholder: "Password",
        forgotPassword: "Forgot password?",
        loginWithOfficialAccount: "Login with Official Account",
        guestLoginBtn: "Continue as Guest",
        guestInfoBox: "Guest Access: Limited speed, time-limited sessions, and activity logged for network security.",
        agreementText1: "By continuing, you agree to our",
        termsAndConditions: "Terms & Conditions",
        agreementText2: "and",
        loginGuide: "User Guide",
        technicalDetails: "View Technical Details",
        footerText: "© {year} ICT Politeknik Negeri Tanah Laut",
        langIndonesianTitle: "Switch to Indonesian",
        langEnglishTitle: "Switch to English",
        closeModalTitle: "Close Modal",
        closeButton: "Close"
    }
};

// Modal content for terms and conditions
const modalContent = {
    terms: {
        id: {
            title: "Syarat & Ketentuan",
            sections: [
                {
                    title: "Penggunaan Jaringan",
                    content: "Jaringan hotspot Politala disediakan untuk keperluan akademik dan administratif. Penggunaan untuk kegiatan ilegal dilarang keras."
                },
                {
                    title: "Keamanan & Privasi",
                    content: "Aktivitas jaringan dipantau untuk keamanan. Jangan mengakses konten yang melanggar hukum atau etika."
                },
                {
                    title: "Batasan Akses",
                    content: "Kecepatan dan kuota data dapat dibatasi sesuai kebijakan institusi. Tamu memiliki akses terbatas."
                },
                {
                    title: "Tanggung Jawab",
                    content: "Pengguna bertanggung jawab penuh atas aktivitas di jaringan. Pelanggaran dapat dikenai sanksi."
                }
            ]
        },
        en: {
            title: "Terms & Conditions",
            sections: [
                {
                    title: "Network Usage",
                    content: "Politala hotspot network is provided for academic and administrative purposes. Illegal activities are strictly prohibited."
                },
                {
                    title: "Security & Privacy",
                    content: "Network activity is monitored for security. Do not access content that violates laws or ethics."
                },
                {
                    title: "Access Limits",
                    content: "Speed and data quota may be limited according to institutional policy. Guests have limited access."
                },
                {
                    title: "Responsibility",
                    content: "Users are fully responsible for their network activities. Violations may result in sanctions."
                }
            ]
        }
    },
    guide: {
        id: {
            title: "Panduan Pengguna",
            sections: [
                {
                    title: "Cara Login",
                    content: "Gunakan NIM/NIP untuk username dan  password akun institusi Anda. Jika lupa password, hubungi Tim ICT."
                },
                {
                    title: "Akses Tamu",
                    content: "Pilih 'Lanjutkan sebagai Tamu' untuk akses terbatas tanpa login. Cocok untuk pengunjung singkat."
                },
                {
                    title: "Ganti Password",
                    content: "Jika diminta sistem, ganti password segera untuk keamanan akun Anda."
                },
                {
                    title: "Bantuan",
                    content: "Hubungi Tim ICT melalui tombol WhatsApp di pojok kanan bawah jika mengalami masalah."
                }
            ]
        },
        en: {
            title: "User Guide",
            sections: [
                {
                    title: "How to Login",
                    content: "Use your institutional NIM/NIP and password. Contact ICT Team if you forgot your password."
                },
                {
                    title: "Guest Access",
                    content: "Select 'Continue as Guest' for limited access without login. Suitable for short-term visitors."
                },
                {
                    title: "Change Password",
                    content: "If required by the system, change your password immediately for account security."
                },
                {
                    title: "Help",
                    content: "Contact ICT Team via WhatsApp button in the bottom right corner if you experience issues."
                }
            ]
        }
    }
};

// Initialize text content
function initTextContent() {
    const lang = localStorage.getItem('preferredLanguage') || 'id';
    const currentText = textContent[lang] || textContent.id;
    
    // Update all elements with data-translate attribute
    document.querySelectorAll('[data-translate]').forEach(element => {
        const key = element.getAttribute('data-translate');
        if (currentText[key]) {
            element.textContent = currentText[key];
        }
    });
    
    // Update placeholders
    document.querySelectorAll('[data-translate-placeholder]').forEach(element => {
        const key = element.getAttribute('data-translate-placeholder');
        if (currentText[key]) {
            element.placeholder = currentText[key];
        }
    });
    
    // Update titles
    document.querySelectorAll('[data-translate-title]').forEach(element => {
        const key = element.getAttribute('data-translate-title');
        if (currentText[key]) {
            element.title = currentText[key];
        }
    });
    
    // Update footer with current year
    const footerElement = document.querySelector('[data-translate="footerText"]');
    if (footerElement) {
        const year = new Date().getFullYear();
        footerElement.textContent = currentText.footerText.replace('{year}', year);
    }
    
    // Update page title
    const titleElement = document.querySelector('[data-translate="pageTitle"]');
    if (titleElement) {
        document.title = currentText.pageTitle;
    }
}

// Switch language
function switchLanguage(lang) {
    localStorage.setItem('preferredLanguage', lang);
    
    // Update language switcher buttons
    document.querySelectorAll('.language-switcher button').forEach(btn => {
        btn.classList.remove('active-lang');
        btn.setAttribute('aria-pressed', 'false');
    });
    
    const activeBtn = document.getElementById(`lang-${lang}`);
    if (activeBtn) {
        activeBtn.classList.add('active-lang');
        activeBtn.setAttribute('aria-pressed', 'true');
    }
    
    // Reinitialize text content
    initTextContent();
    
    // Reinitialize modal content if open
    const modalOverlay = document.getElementById('modalOverlay');
    if (modalOverlay && modalOverlay.classList.contains('active')) {
        const modalType = modalOverlay.dataset.modalType;
        if (modalType) {
            openModal(modalType);
        }
    }
}

// Open modal with content
function openModal(type) {
    const lang = localStorage.getItem('preferredLanguage') || 'id';
    const modalOverlay = document.getElementById('modalOverlay');
    const modalTitle = document.getElementById('modalTitle');
    const modalListContainer = document.getElementById('modalListContainer');
    
    if (!modalOverlay || !modalTitle || !modalListContainer) return;
    
    let content;
    if (type === 'terms') {
        content = modalContent.terms[lang] || modalContent.terms.id;
    } else if (type === 'guide') {
        content = modalContent.guide[lang] || modalContent.guide.id;
    } else {
        return;
    }
    
    modalOverlay.dataset.modalType = type;
    modalTitle.textContent = content.title;
    
    // Build accordion content
    let accordionHTML = '';
    content.sections.forEach((section, index) => {
        accordionHTML += `
            <details class="modal-accordion-item">
                <summary class="modal-accordion-summary">${section.title}</summary>
                <div class="modal-accordion-content">
                    <p>${section.content}</p>
                </div>
            </details>
        `;
    });
    
    modalListContainer.innerHTML = accordionHTML;
    modalOverlay.classList.add('active');
    
    // Focus management
    setTimeout(() => {
        modalListContainer.focus();
    }, 100);
}

// Close modal
function closeModal() {
    const modalOverlay = document.getElementById('modalOverlay');
    if (modalOverlay) {
        modalOverlay.classList.remove('active');
        delete modalOverlay.dataset.modalType;
    }
}

// Initialize on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initTextContent();
    });
} else {
    initTextContent();
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { textContent, modalContent, initTextContent, switchLanguage, openModal, closeModal };
}
