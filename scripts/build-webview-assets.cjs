const fs = require('fs');
const path = require('path');
const sass = require('sass');

const repoRoot = path.resolve(__dirname, '..');
const srcFileHistoryDir = path.join(repoRoot, 'src', 'providers', 'file-history');
const outFileHistoryDir = path.join(repoRoot, 'out', 'providers', 'file-history');
const outFileHistoryTemplatesDir = path.join(outFileHistoryDir, 'templates');
const outFileHistoryStylesDir = path.join(outFileHistoryDir, 'styles');
const srcCommitDetailsDir = path.join(repoRoot, 'src', 'providers', 'commit-details');
const outCommitDetailsDir = path.join(repoRoot, 'out', 'providers', 'commit-details');
const outCommitDetailsTemplatesDir = path.join(outCommitDetailsDir, 'templates');
const outCommitDetailsStylesDir = path.join(outCommitDetailsDir, 'styles');
const legacyOutFileHistoryDir = path.join(repoRoot, 'out', 'webview', 'file-history');
const legacyOutCommitDetailsDir = path.join(repoRoot, 'out', 'webview', 'commit-details');

function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

function listFilesRecursive(rootDir) {
    const results = [];
    if (!fs.existsSync(rootDir)) {
        return results;
    }

    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(rootDir, entry.name);
        if (entry.isDirectory()) {
            results.push(...listFilesRecursive(fullPath));
        } else {
            results.push(fullPath);
        }
    }
    return results;
}

function buildAssetGroup(srcDir, outDir) {
    const files = listFilesRecursive(srcDir);

    const templateFiles = files.filter(filePath => filePath.endsWith('.hbs'));
    for (const filePath of templateFiles) {
        const relativePath = path.relative(srcDir, filePath);
        const outPath = path.join(outDir, relativePath);
        ensureDir(path.dirname(outPath));
        fs.copyFileSync(filePath, outPath);
    }

    const styleFiles = files.filter(filePath => filePath.endsWith('.scss'));
    for (const filePath of styleFiles) {
        const relativePath = path.relative(srcDir, filePath);
        const outRelativePath = relativePath.replace(/\.scss$/, '.css');
        const outPath = path.join(outDir, outRelativePath);

        ensureDir(path.dirname(outPath));
        const result = sass.compile(filePath, {
            style: 'expanded',
            sourceMap: false
        });
        fs.writeFileSync(outPath, result.css, 'utf8');
    }
}

function buildWebviewAssets() {
    ensureDir(path.join(repoRoot, 'out', 'webview'));
    ensureDir(path.join(repoRoot, 'out', 'providers'));

    // Clean generated asset folders while preserving compiled TypeScript provider output.
    fs.rmSync(outFileHistoryTemplatesDir, { recursive: true, force: true });
    fs.rmSync(outFileHistoryStylesDir, { recursive: true, force: true });
    fs.rmSync(outCommitDetailsTemplatesDir, { recursive: true, force: true });
    fs.rmSync(outCommitDetailsStylesDir, { recursive: true, force: true });
    fs.rmSync(legacyOutFileHistoryDir, { recursive: true, force: true });
    fs.rmSync(legacyOutCommitDetailsDir, { recursive: true, force: true });

    buildAssetGroup(srcFileHistoryDir, outFileHistoryDir);
    buildAssetGroup(srcCommitDetailsDir, outCommitDetailsDir);
}

buildWebviewAssets();
