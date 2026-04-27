import fs from 'fs';
import path from 'path';

const targetDirs = ['src'];
const extensions = ['.tsx', '.ts', '.jsx', '.js', '.css'];

const replacements = [
    // cyan
    { from: /cyan-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(6,182,212,${p2 / 100})]` },
    // emerald
    { from: /emerald-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(16,185,129,${p2 / 100})]` },
    // white
    { from: /white\/([0-9]+)/g, to: (match, p1) => `[rgba(255,255,255,${p1 / 100})]` },
    // black
    { from: /black\/([0-9]+)/g, to: (match, p1) => `[rgba(0,0,0,${p1 / 100})]` },
    // slate
    { from: /slate-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(2,6,23,${p2 / 100})]` }, // Approx for slate-950 base
    // indigo
    { from: /indigo-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(79,70,229,${p2 / 100})]` },
    // sky
    { from: /sky-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(14,165,233,${p2 / 100})]` },
    // rose
    { from: /rose-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(244,63,94,${p2 / 100})]` },
    // gray
    { from: /gray-([0-9]+)\/([0-9]+)/g, to: (match, p1, p2) => `[rgba(107,114,128,${p2 / 100})]` },
    // primary
    { from: /primary\/([0-9]+)/g, to: (match, p1) => `[rgba(6,182,212,${p1 / 100})]` },
];

function processFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');
    let changed = false;

    replacements.forEach(r => {
        content = content.replace(r.from, (...args) => {
            changed = true;
            return r.to(...args);
        });
    });

    if (changed) {
        fs.writeFileSync(filePath, content);
        console.info(`Cleaned: ${filePath}`);
    }
}

function walk(dir) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            walk(fullPath);
        } else if (extensions.includes(path.extname(fullPath))) {
            processFile(fullPath);
        }
    }
}

targetDirs.forEach(dir => {
    const fullPath = path.resolve(process.cwd(), dir);
    if (fs.existsSync(fullPath)) {
        walk(fullPath);
    }
});
