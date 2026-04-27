import fs from 'fs';
import path from 'path';

const targetDirs = ['src'];
const extensions = ['.tsx', '.ts', '.jsx', '.js', '.css'];

function processFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');
    let changed = false;

    // Replace opacity-XX with opacity-[0.XX] or opacity-[0.0X]
    // Special cases: opacity-0 -> opacity-0, opacity-100 -> opacity-100
    
    // Replace opacity-5 -> opacity-[0.05]
    content = content.replace(/\bopacity-5\b/g, () => { changed = true; return 'opacity-[0.05]'; });
    
    // Replace opacity-10, 20, ..., 90
    const tens = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 95];
    tens.forEach(t => {
        const regex = new RegExp(`\\bopacity-${t}\\b`, 'g');
        content = content.replace(regex, () => { changed = true; return `opacity-[${t / 100}]`; });
    });

    if (changed) {
        fs.writeFileSync(filePath, content);
        console.info(`Updated: ${filePath}`);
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
