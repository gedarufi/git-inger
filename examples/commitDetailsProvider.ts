/**
 * EXAMPLE: How to add a "Show Commit Details" command
 * 
 * This file demonstrates how to extend the extension with a new feature
 * that shows detailed information about a commit in a webview panel.
 * 
 * To integrate this:
 * 1. Copy the CommitDetailsProvider class to src/providers/
 * 2. Add the command to package.json
 * 3. Register the command in extension.ts
 */

import * as vscode from 'vscode';
import { GitService } from '../services/gitService';
import { CommitInfo } from '../models/types';

export class CommitDetailsProvider {
    private panel: vscode.WebviewPanel | undefined;
    private gitService: GitService;

    constructor(gitService: GitService) {
        this.gitService = gitService;
    }

    /**
     * Show commit details in a webview panel
     */
    async showCommitDetails(commit: CommitInfo): Promise<void> {
        // Create or reveal panel
        if (this.panel) {
            this.panel.reveal();
        } else {
            this.panel = vscode.window.createWebviewPanel(
                'commitDetails',
                `Commit ${commit.hash.substring(0, 7)}`,
                vscode.ViewColumn.Beside,
                {
                    enableScripts: true,
                    retainContextWhenHidden: true
                }
            );

            this.panel.onDidDispose(() => {
                this.panel = undefined;
            });
        }

        // Get commit diff
        const diff = await this.gitService.getCommitDiff(commit.hash);

        // Update panel content
        this.panel.webview.html = this.getWebviewContent(commit, diff);
    }

    /**
     * Generate HTML content for the webview
     */
    private getWebviewContent(commit: CommitInfo, diff: string): string {
        const date = new Date(commit.date);
        const formattedDate = date.toLocaleString();

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Commit Details</title>
    <style>
        body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
            padding: 20px;
            line-height: 1.6;
        }
        .header {
            border-bottom: 1px solid var(--vscode-panel-border);
            padding-bottom: 20px;
            margin-bottom: 20px;
        }
        .commit-hash {
            font-family: monospace;
            background: var(--vscode-textBlockQuote-background);
            padding: 2px 6px;
            border-radius: 3px;
        }
        .metadata {
            display: grid;
            grid-template-columns: auto 1fr;
            gap: 10px 20px;
            margin: 20px 0;
        }
        .label {
            font-weight: bold;
            color: var(--vscode-textPreformat-foreground);
        }
        .diff-container {
            background: var(--vscode-textBlockQuote-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            padding: 15px;
            overflow-x: auto;
        }
        pre {
            margin: 0;
            font-family: var(--vscode-editor-font-family);
            font-size: var(--vscode-editor-font-size);
            white-space: pre;
        }
        .diff-add {
            color: #4ec9b0;
        }
        .diff-remove {
            color: #f48771;
        }
        .diff-header {
            color: #569cd6;
            font-weight: bold;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>${this.escapeHtml(commit.message)}</h1>
        <span class="commit-hash">${commit.hash}</span>
    </div>

    <div class="metadata">
        <span class="label">Author:</span>
        <span>${this.escapeHtml(commit.author)} &lt;${this.escapeHtml(commit.email)}&gt;</span>
        
        <span class="label">Date:</span>
        <span>${formattedDate}</span>
    </div>

    <h2>Changes</h2>
    <div class="diff-container">
        <pre>${this.formatDiff(diff)}</pre>
    </div>
</body>
</html>`;
    }

    /**
     * Format diff output with syntax highlighting
     */
    private formatDiff(diff: string): string {
        const lines = this.escapeHtml(diff).split('\n');
        return lines.map(line => {
            if (line.startsWith('+')) {
                return `<span class="diff-add">${line}</span>`;
            } else if (line.startsWith('-')) {
                return `<span class="diff-remove">${line}</span>`;
            } else if (line.startsWith('@@') || line.startsWith('diff')) {
                return `<span class="diff-header">${line}</span>`;
            }
            return line;
        }).join('\n');
    }

    /**
     * Escape HTML special characters
     */
    private escapeHtml(text: string): string {
        const map: { [key: string]: string } = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }
}

/**
 * TO INTEGRATE THIS FEATURE:
 * 
 * 1. Add to package.json "contributes.commands":
 * {
 *   "command": "gitBlameLens.showCommitDetails",
 *   "title": "Git Blame: Show Commit Details"
 * }
 * 
 * 2. In extension.ts activate():
 * const commitDetailsProvider = new CommitDetailsProvider(gitService);
 * context.subscriptions.push(
 *   vscode.commands.registerCommand('gitBlameLens.showCommitDetails', 
 *     (commit: CommitInfo) => {
 *       commitDetailsProvider.showCommitDetails(commit);
 *     }
 *   )
 * );
 * 
 * 3. Update historyProvider.ts to use this command in HistoryItem constructor
 */
