import * as vscode from 'vscode';
import * as path from 'path';
import { GitService } from '../../services/gitService';
import { CommitInfo, FileDiff } from '../../models/types';
import { WebviewTemplateRenderer } from '../../webview/templateRenderer';

export class CommitDetailsProvider {
    private panel: vscode.WebviewPanel | undefined;
    private readonly gitService: GitService;
    private readonly extensionRootPath: string;
    private readonly templateRenderer: WebviewTemplateRenderer;
    private readonly assetOutputPath = path.join('out', 'providers', 'commit-details');

    constructor(gitService: GitService, extensionRootPath: string) {
        this.gitService = gitService;
        this.extensionRootPath = extensionRootPath;
        this.templateRenderer = new WebviewTemplateRenderer(extensionRootPath, this.assetOutputPath);
    }

    async showCommitDetails(commit: CommitInfo): Promise<void> {
        if (this.panel) {
            this.panel.reveal();
        } else {
            this.panel = vscode.window.createWebviewPanel(
                'commitDetails',
                `${commit.hash.substring(0, 7)} - ${commit.message}`,
                vscode.ViewColumn.Beside,
                {
                    enableScripts: true,
                    retainContextWhenHidden: true,
                    localResourceRoots: [vscode.Uri.file(path.join(this.extensionRootPath, this.assetOutputPath))]
                }
            );
            this.panel.onDidDispose(() => { this.panel = undefined; });
        }

        this.panel.title = `${commit.hash.substring(0, 7)} - ${commit.message}`;
        this.panel.webview.html = this.getLoadingContent(commit, this.panel.webview);

        const files = await this.gitService.getCommitFiles(commit.hash);
        this.panel.webview.html = this.getWebviewContent(commit, files, this.panel.webview);
    }

    private getLoadingContent(commit: CommitInfo, webview: vscode.Webview): string {
        return this.templateRenderer.render('templates/loading', {
            styleUri: this.getWebviewStyleUri(webview, 'styles/loading.css'),
            shortHash: commit.hash.substring(0, 7)
        });
    }

    private getWebviewContent(commit: CommitInfo, files: FileDiff[], webview: vscode.Webview): string {
        const date = new Date(commit.date);
        const formattedDate = date.toLocaleDateString('en-US', {
            weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
        const relativeTime = this.getRelativeTime(date);
        const initials = this.getInitials(commit.author);
        const avatarColor = this.hashColor(commit.author);

        let totalAdded = 0;
        let totalRemoved = 0;
        const fileCards = files.map((file, i) => {
            const { added, removed } = this.countChanges(file.diff);
            totalAdded += added;
            totalRemoved += removed;
            return this.renderFileCard(file, i, added, removed);
        }).join('');

        return this.templateRenderer.render('templates/main', {
            styleUri: this.getWebviewStyleUri(webview, 'styles/main.css'),
            commitMessage: commit.message,
            shortHash: commit.hash.substring(0, 7),
            avatarColor,
            initials,
            author: commit.author,
            email: commit.email,
            relativeTime,
            formattedDate,
            fileCount: files.length,
            fileCountLabelSuffix: files.length !== 1 ? 's' : '',
            totalAdded,
            totalRemoved,
            fileCards
        });
    }

    private getWebviewStyleUri(webview: vscode.Webview, stylePath: string): string {
        const styleUri = vscode.Uri.file(
            path.join(this.extensionRootPath, this.assetOutputPath, stylePath)
        );
        return webview.asWebviewUri(styleUri).toString();
    }

    private renderFileCard(file: FileDiff, index: number, added: number, removed: number): string {
        const statusLabel: Record<string, string> = {
            added: 'A', modified: 'M', deleted: 'D', renamed: 'R'
        };
        const icon = statusLabel[file.status] || 'M';
        const pathParts = file.path.split('/');
        const fileName = pathParts.pop() || '';
        const dir = pathParts.length > 0 ? pathParts.join('/') + '/' : '';
        const renamedNote = file.status === 'renamed' && file.oldPath
            ? `<span class="dir"> &larr; ${this.esc(file.oldPath)}</span>` : '';

        return this.templateRenderer.render('templates/file-card', {
            openClass: index === 0 ? ' open' : '',
            status: file.status,
            icon,
            dir,
            fileName,
            renamedNoteHtml: renamedNote,
            addedHtml: added > 0 ? `<span class="fc-added">+${added}</span>` : '',
            removedHtml: removed > 0 ? `<span class="fc-removed">&minus;${removed}</span>` : '',
            diffRows: this.renderDiffRows(file.diff)
        });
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
