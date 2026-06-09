import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'CNIAP - Campus Network Intelligence',
        short_name: 'CNIAP',
        description: 'Next-Gen Network Intelligence & Automation Platform for Campus Environments',
        start_url: '/cniap/',
        display: 'standalone',
        background_color: '#0f172a',
        theme_color: '#0f172a',
        orientation: 'portrait-primary',
        categories: ['productivity', 'utilities', 'finance'],
        icons: [
            {
                src: '/cniap/cniap_icon.png',
                sizes: '192x192',
                type: 'image/png',
            },
            {
                src: '/cniap/cniap_icon.png',
                sizes: '512x512',
                type: 'image/png',
            },
            {
                src: '/cniap/cniap_icon.png',
                sizes: 'any',
                type: 'image/png',
            },
            {
                src: '/cniap/cniap_icon.png',
                sizes: 'any',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
        screenshots: [
            {
                src: '/cniap/cniap_logo.png',
                sizes: '800x600',
                type: 'image/png',
                form_factor: 'wide',
                label: 'CNIAP Dashboard',
            },
            {
                src: '/cniap/cniap_logo.png',
                sizes: '800x600',
                type: 'image/png',
                label: 'CNIAP Dashboard Mobile',
            }
        ],
    };
}
