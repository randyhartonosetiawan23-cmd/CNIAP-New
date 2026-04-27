import fs from 'fs';

const filePath = 'src/app/login/page.tsx';
let content = fs.readFileSync(filePath, 'utf8');

const replacements = [
    // cyan-500
    { from: /cyan-500\/([0-9]+)/g, to: (match, p1) => `[rgba(6,182,212,${p1 / 100})]` },
    // emerald-500
    { from: /emerald-500\/([0-9]+)/g, to: (match, p1) => `[rgba(16,185,129,${p1 / 100})]` },
    // white
    { from: /white\/([0-9]+)/g, to: (match, p1) => `[rgba(255,255,255,${p1 / 100})]` },
    // slate-950
    { from: /slate-950\/([0-9]+)/g, to: (match, p1) => `[rgba(2,6,23,${p1 / 100})]` },
    // slate-400
    { from: /slate-400\/([0-9]+)/g, to: (match, p1) => `[rgba(148,163,184,${p1 / 100})]` },
    // indigo-600
    { from: /indigo-600\/([0-9]+)/g, to: (match, p1) => `[rgba(79,70,229,${p1 / 100})]` },
    // cyan-600
    { from: /cyan-600\/([0-9]+)/g, to: (match, p1) => `[rgba(8,145,178,${p1 / 100})]` },
    // rose-500
    { from: /rose-500\/([0-9]+)/g, to: (match, p1) => `[rgba(244,63,94,${p1 / 100})]` },
    // rose-400
    { from: /rose-400\/([0-9]+)/g, to: (match, p1) => `[rgba(251,113,133,${p1 / 100})]` },
    // sky-500
    { from: /sky-500\/([0-9]+)/g, to: (match, p1) => `[rgba(14,165,233,${p1 / 100})]` },
    // slate-700
    { from: /slate-700\/([0-9]+)/g, to: (match, p1) => `[rgba(51,65,85,${p1 / 100})]` },
    // cyan-400
    { from: /cyan-400\/([0-9]+)/g, to: (match, p1) => `[rgba(34,211,238,${p1 / 100})]` },
    // cyan-300
    { from: /cyan-300\/([0-9]+)/g, to: (match, p1) => `[rgba(103,232,249,${p1 / 100})]` },
];

replacements.forEach(r => {
    content = content.replace(r.from, r.to);
});

// Fix specific Tailwind v4 shorthands
content = content.replace(/#000_55%/g, '#000');

fs.writeFileSync(filePath, content);
console.info("Cleaned up color-mix in page.tsx");
