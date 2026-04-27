import fs from 'fs';
import path from 'path';

const targetDirs = ['src'];
const extensions = ['.tsx', '.ts', '.jsx', '.js', '.css'];

function processFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');
    let changed = false;

    // Replace opacity-[0.XX] back to opacity-XX
    content = content.replace(/\bopacity-\[0\.([0-9]+)\]/g, (match, p1) => {
        changed = true;
        // if p1 is '5', we want 50. if '05', we want 5.
        let val = p1;
        if (p1.length === 1) val = p1 + '0';
        else if (p1.startsWith('0')) val = p1.substring(1);
        return `opacity-${val}`;
    });
    
    // Replace opacity-[1] or opacity-[1.0] -> opacity-100
    content = content.replace(/\bopacity-\[1(?:\.0+)?\]/g, () => {
        changed = true;
        return `opacity-100`;
    });
    
    // Replace opacity-[0] or opacity-[0.0] -> opacity-0
    content = content.replace(/\bopacity-\[0(?:\.0+)?\]/g, () => {
        changed = true;
        return `opacity-0`;
    });

    if (changed) {
        fs.writeFileSync(filePath, content);
        console.info(`Reverted: ${filePath}`);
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
