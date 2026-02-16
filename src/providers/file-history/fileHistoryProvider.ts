import * as vscode from 'vscode';
import * as path from 'path';
import * as crypto from 'crypto';
import { GitService } from '../../services/gitService';
import { FileHistoryResult } from '../../models/types';
import { WebviewTemplateRenderer } from '../../webview/templateRenderer';

export class FileHistoryProvider {
    private panel: vscode.WebviewPanel | undefined;
    private readonly gitService: GitService;
    private readonly extensionRootPath: string;
    private readonly templateRenderer: WebviewTemplateRenderer;
    private readonly assetOutputPath = path.join('out', 'providers', 'file-history');
    private currentFilePath: string | undefined;

    private readonly graphColors = [
        '#4ec9b0', '#569cd6', '#c586c0', '#dcdcaa',
        '#ce9178', '#d7ba7d', '#9cdcfe', '#f48771'
    ];

    constructor(gitService: GitService, extensionRootPath: string) {
        this.gitService = gitService;
        this.extensionRootPath = extensionRootPath;
        this.templateRenderer = new WebviewTemplateRenderer(extensionRootPath, this.assetOutputPath);
    }

    async showFileHistory(filePath: string): Promise<void> {
        this.currentFilePath = filePath;
        const fileName = path.basename(filePath);

        if (this.panel) {
            this.panel.reveal();
        } else {
            this.panel = vscode.window.createWebviewPanel(
                'fileHistory',
                `History: ${fileName}`,
                vscode.ViewColumn.Beside,
                {
                    enableScripts: true,
                    retainContextWhenHidden: true,
                    localResourceRoots: [vscode.Uri.file(path.join(this.extensionRootPath, this.assetOutputPath))]
                }
            );
            this.panel.onDidDispose(() => { this.panel = undefined; });
            this.panel.webview.onDidReceiveMessage(
                message => this.handleMessage(message)
            );
        }

        this.panel.title = `History: ${fileName}`;
        this.panel.webview.html = this.getLoadingContent(fileName, this.panel.webview);

        const result = await this.gitService.getFileHistory(filePath);
        this.panel.webview.html = this.getWebviewContent(fileName, result, this.panel.webview);
    }

    private async handleMessage(message: { command: string; hash: string }): Promise<void> {
        if (message.command === 'loadDiff' && this.currentFilePath && this.panel) {
            const hash = message.hash;
            const diff = await this.gitService.getFileDiff(hash, this.currentFilePath);
            const { added, removed } = this.countChanges(diff);
            const diffHtml = this.templateRenderer.render('templates/diff-content', {
                added,
                removed,
                diffRows: this.renderDiffRows(diff)
            });
            this.panel.webview.postMessage({
                command: 'showDiff',
                hash: hash,
                diff: diffHtml
            });
        }
    }

    private getLoadingContent(fileName: string, webview: vscode.Webview): string {
        return this.templateRenderer.render('templates/loading', {
            styleUri: this.getWebviewStyleUri(webview, 'styles/loading.css'),
            fileName
        });
    }

    private getWebviewContent(fileName: string, result: FileHistoryResult, webview: vscode.Webview): string {
        const commitCount = result.commits.length;

        if (commitCount === 0) {
            return this.templateRenderer.render('templates/empty', {
                styleUri: this.getWebviewStyleUri(webview, 'styles/empty.css'),
                fileName
            });
        }

        let maxLanes = 0;
        for (const line of result.rawLines) {
            const trimmed = line.graphChars.replace(/\s+$/, '');
            const lanes = Math.ceil(trimmed.length / 2);
            if (lanes > maxLanes) { maxLanes = lanes; }
        }

        return this.templateRenderer.render('templates/main', {
            styleUri: this.getWebviewStyleUri(webview, 'styles/main.css'),
            fileName,
            commitCount,
            commitCountLabelSuffix: commitCount !== 1 ? 's' : '',
            graphRows: this.renderGraphRows(result, maxLanes)
        });
    }

    private getWebviewStyleUri(webview: vscode.Webview, stylePath: string): string {
        const styleUri = vscode.Uri.file(
            path.join(this.extensionRootPath, this.assetOutputPath, stylePath)
        );
        return webview.asWebviewUri(styleUri).toString();
    }

    private renderGraphRows(result: FileHistoryResult, maxLanes: number): string {
        const laneWidth = 16;
        const commitRowHeight = 40;
        const svgWidth = Math.max(maxLanes * laneWidth + laneWidth, laneWidth * 2);
        const diffIndent = svgWidth + 12;
        let html = '';
        let isFirstCommit = true;

        // Start indicator — dashed arrow above the first commit
        const firstCommitLine = result.rawLines.find(l => l.commitIndex !== null);
        if (firstCommitLine) {
            const h = 24;
            let startSvg = `<svg width="${svgWidth}" height="${h}" class="graph-svg">`;
            for (let pos = 0; pos < firstCommitLine.graphChars.length; pos++) {
                if (pos % 2 !== 0) { continue; }
                const ch = firstCommitLine.graphChars[pos];
                if (ch === '*') {
                    const lane = pos / 2;
                    const cx = lane * laneWidth + laneWidth / 2;
                    const color = this.laneColor(lane);
                    startSvg += `<line x1="${cx}" y1="0" x2="${cx}" y2="${h - 7}" stroke="${color}" stroke-width="1.8" stroke-dasharray="3,3" />`;
                    startSvg += `<polygon points="${cx - 3.5},${h - 7} ${cx + 3.5},${h - 7} ${cx},${h - 1}" fill="${color}" />`;
                }
            }
            startSvg += '</svg>';
            html += this.templateRenderer.render('templates/indicator', {
                graphSvg: startSvg,
                label: 'Latest'
            });
        }

        for (const line of result.rawLines) {
            if (line.commitIndex !== null) {
                const commit = result.commits[line.commitIndex];
                const date = new Date(commit.date);
                const relativeTime = this.getRelativeTime(date);
                const initials = this.getInitials(commit.author);
                const avatarColor = this.hashColor(commit.author);
                const gravatarUrl = this.getGravatarUrl(commit.email, 64);
                const isFirst = isFirstCommit;
                isFirstCommit = false;

                html += this.templateRenderer.render('templates/history-item', {
                    commitHash: commit.hash,
                    graphSvg: this.renderGraphLine(line.graphChars, commitRowHeight, laneWidth, svgWidth, isFirst),
                    gravatarUrl,
                    avatarColor,
                    initials,
                    commitMessage: commit.message,
                    shortHash: commit.hash.substring(0, 7),
                    refsHtml: this.renderRefs(commit.refs),
                    author: commit.author,
                    relativeTime,
                    diffIndent
                });
            } else {
                // Skip non-commit graph rows to remove visual gaps between commit nodes.
                continue;
            }
        }

        // End indicator
        const lastCommitLine = [...result.rawLines].reverse().find(l => l.commitIndex !== null);
        if (lastCommitLine) {
            const h = 16;
            let endSvg = `<svg width="${svgWidth}" height="${h}" class="graph-svg">`;
            for (let pos = 0; pos < lastCommitLine.graphChars.length; pos++) {
                if (pos % 2 !== 0) { continue; }
                if (lastCommitLine.graphChars[pos] === '*') {
                    const lane = pos / 2;
                    const cx = lane * laneWidth + laneWidth / 2;
                    const color = this.laneColor(lane);
                    endSvg += `<circle cx="${cx}" cy="${h / 2}" r="2.5" fill="${color}" opacity="0.4" />`;
                }
            }
            endSvg += '</svg>';
            html += this.templateRenderer.render('templates/indicator', {
                graphSvg: endSvg,
                label: 'Initial commit'
            });
        }

        return html;
    }

    /**
     * Render a single graph line as SVG.
     *
     * Git's --graph output uses a column convention:
     *   even positions (0, 2, 4, …) → lane slots:  * (node) | (pass-through)
     *   odd  positions (1, 3, 5, …) → transitions:  \ (branch right)  / (merge left)
     *
     * Lane k lives at even position 2k.
     * A \ at odd position 2k+1 is a curve from lane k → lane k+1.
     * A / at odd position 2k+1 is a curve from lane k+1 → lane k.
     */
    private renderGraphLine(
        graphChars: string, rowHeight: number, laneWidth: number,
        svgWidth: number, isFirstCommit: boolean
    ): string {
        let svg = `<svg width="${svgWidth}" height="${rowHeight}" class="graph-svg">`;
        const cy = rowHeight / 2;
        const strokeWidth = 1.8;

        for (let pos = 0; pos < graphChars.length; pos++) {
            const ch = graphChars[pos];
            const isEven = pos % 2 === 0;

            if (isEven) {
                // Lane position
                const lane = pos / 2;
                const cx = lane * laneWidth + laneWidth / 2;
                const color = this.laneColor(lane);

                if (ch === '*') {
                    // Vertical line through full height
                    svg += `<line x1="${cx}" y1="0" x2="${cx}" y2="${rowHeight}" stroke="${color}" stroke-width="${strokeWidth}" />`;
                    // Commit node
                    if (isFirstCommit) {
                        svg += `<circle cx="${cx}" cy="${cy}" r="6.5" fill="${color}" opacity="0.16" />`;
                        svg += `<circle cx="${cx}" cy="${cy}" r="4.8" fill="var(--vscode-editor-background)" />`;
                        svg += `<circle cx="${cx}" cy="${cy}" r="3.8" fill="${color}" />`;
                    } else {
                        svg += `<circle cx="${cx}" cy="${cy}" r="3.8" fill="var(--vscode-editor-background)" />`;
                        svg += `<circle cx="${cx}" cy="${cy}" r="3" fill="${color}" />`;
                    }
                } else if (ch === '|') {
                    svg += `<line x1="${cx}" y1="0" x2="${cx}" y2="${rowHeight}" stroke="${color}" stroke-width="${strokeWidth}" />`;
                }
            } else {
                // Transition position between lane k and lane k+1
                const leftLane = (pos - 1) / 2;
                const rightLane = leftLane + 1;
                const lx = leftLane * laneWidth + laneWidth / 2;
                const rx = rightLane * laneWidth + laneWidth / 2;

                if (ch === '\\') {
                    // Branch: top-left → bottom-right (lane k above to lane k+1 below)
                    const color = this.laneColor(rightLane);
                    svg += `<path d="M ${lx} 0 C ${lx} ${rowHeight * 0.5}, ${rx} ${rowHeight * 0.5}, ${rx} ${rowHeight}" `
                         + `stroke="${color}" stroke-width="${strokeWidth}" fill="none" />`;
                } else if (ch === '/') {
                    // Merge: top-right → bottom-left (lane k+1 above to lane k below)
                    const color = this.laneColor(rightLane);
                    svg += `<path d="M ${rx} 0 C ${rx} ${rowHeight * 0.5}, ${lx} ${rowHeight * 0.5}, ${lx} ${rowHeight}" `
                         + `stroke="${color}" stroke-width="${strokeWidth}" fill="none" />`;
                } else if (ch === '_') {
                    const color = this.laneColor(rightLane);
                    svg += `<line x1="${lx}" y1="${cy}" x2="${rx}" y2="${cy}" stroke="${color}" stroke-width="${strokeWidth}" />`;
                }
            }
        }

        svg += '</svg>';
        return svg;
    }

    private laneColor(lane: number): string {
        return this.graphColors[lane % this.graphColors.length];
    }

    private getGravatarUrl(email: string, size: number): string {
        const hash = crypto.createHash('md5').update(email.trim().toLowerCase()).digest('hex');
        return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=404`;
    }

    private renderRefs(refs: string): string {
        if (!refs.trim()) { return ''; }

        return refs.split(',').map(ref => {
            const trimmed = ref.trim();
            let cssClass = 'branch';
            let label = trimmed;

            if (trimmed.startsWith('tag:')) {
                cssClass = 'tag';
                label = trimmed.replace('tag:', '').trim();
            } else if (trimmed.startsWith('HEAD')) {
                cssClass = 'head';
                label = trimmed.replace('HEAD -> ', '');
            } else if (trimmed.includes('/')) {
                cssClass = 'remote';
            }

            return this.templateRenderer.render('templates/ref-badge', {
                cssClass,
                label
            });
        }).join('');
    }

    private renderDiffRows(diff: string): string {
        const lines = diff.split('\n');
        let rows = '';
        let oldLine = 0;
        let newLine = 0;
        let inDiff = false;

        for (const raw of lines) {
            const line = this.esc(raw);

            if (raw.startsWith('diff --git') || raw.startsWith('index ') ||
                raw.startsWith('---') || raw.startsWith('+++') ||
                raw.startsWith('new file') || raw.startsWith('deleted file') ||
                raw.startsWith('similarity') || raw.startsWith('rename') ||
                raw.startsWith('old mode') || raw.startsWith('new mode')) {
                continue;
            }

            const hunkMatch = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/);
            if (hunkMatch) {
                inDiff = true;
                oldLine = parseInt(hunkMatch[1]);
                newLine = parseInt(hunkMatch[2]);
                const ctx = hunkMatch[3] ? this.esc(hunkMatch[3]) : '';
                rows += `<tr class="diff-line-hunk"><td colspan="3">@@ ${ctx}</td></tr>`;
                continue;
            }

            if (!inDiff) { continue; }

            if (raw.startsWith('+')) {
                rows += `<tr class="diff-line-add"><td class="ln"></td><td class="ln">${newLine}</td><td class="content">${line}</td></tr>`;
                newLine++;
            } else if (raw.startsWith('-')) {
                rows += `<tr class="diff-line-del"><td class="ln">${oldLine}</td><td class="ln"></td><td class="content">${line}</td></tr>`;
                oldLine++;
            } else {
                rows += `<tr><td class="ln">${oldLine}</td><td class="ln">${newLine}</td><td class="content">${line}</td></tr>`;
                oldLine++;
                newLine++;
            }
        }

        return rows;
    }

    private countChanges(diff: string): { added: number; removed: number } {
        let added = 0;
        let removed = 0;
        let inDiff = false;
        for (const line of diff.split('\n')) {
            if (line.startsWith('@@')) { inDiff = true; continue; }
            if (!inDiff) { continue; }
            if (line.startsWith('+') && !line.startsWith('+++')) { added++; }
            else if (line.startsWith('-') && !line.startsWith('---')) { removed++; }
        }
        return { added, removed };
    }

    private getInitials(name: string): string {
        const parts = name.trim().split(/\s+/);
        if (parts.length === 1) { return parts[0][0].toUpperCase(); }
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    private hashColor(str: string): string {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = str.charCodeAt(i) + ((hash << 5) - hash);
        }
        const h = Math.abs(hash) % 360;
        return `hsl(${h}, 55%, 45%)`;
    }

    private getRelativeTime(date: Date): string {
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMin = Math.floor(diffMs / 60000);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);
        const diffMonth = Math.floor(diffDay / 30);
        const diffYear = Math.floor(diffDay / 365);

        if (diffYear > 0) { return `${diffYear} year${diffYear > 1 ? 's' : ''} ago`; }
        if (diffMonth > 0) { return `${diffMonth} month${diffMonth > 1 ? 's' : ''} ago`; }
        if (diffDay > 0) { return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`; }
        if (diffHour > 0) { return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`; }
        if (diffMin > 0) { return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`; }
        return 'just now';
    }

    private esc(text: string): string {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
}
