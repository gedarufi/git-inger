import * as vscode from 'vscode';
import { GitService } from './services/gitService';
import { CommitInfo } from './models/types';
import { CommitDetailsProvider } from './providers/commit-details/commitDetailsProvider';
import { FileHistoryProvider } from './providers/file-history/fileHistoryProvider';

let decorationType: vscode.TextEditorDecorationType;
let debounceTimer: NodeJS.Timeout | undefined;

export function activate(context: vscode.ExtensionContext) {
    console.log('Git Inger extension is now active');

    const gitService = new GitService();

    decorationType = vscode.window.createTextEditorDecorationType({
        after: {
            margin: '0 0 0 1.2em',
            fontStyle: 'italic'
        },
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedOpen
    });

    context.subscriptions.push(decorationType);

    async function showLineAnnotation(editor: vscode.TextEditor) {
        const line = editor.selection.active.line + 1;
        const filePath = editor.document.uri.fsPath;
        const history = await gitService.getLineHistory(filePath, line);

        if (history.length === 0) {
            editor.setDecorations(decorationType, []);
            return;
        }

        const commit = history[0];
        const shortHash = commit.hash.substring(0, 7);
        const relativeTime = getRelativeTime(new Date(commit.date));
        const annotation = `${commit.author}, ${relativeTime} • ${commit.message} • ${shortHash}`;

        const lineIndex = editor.selection.active.line;
        const lineEnd = editor.document.lineAt(lineIndex).range.end;

        editor.setDecorations(decorationType, [{
            range: new vscode.Range(lineEnd, lineEnd),
            renderOptions: {
                after: {
                    contentText: annotation,
                    color: '#99999959'
                }
            }
        }]);
    }

    const commitDetailsProvider = new CommitDetailsProvider(gitService, context.extensionPath);
    const fileHistoryProvider = new FileHistoryProvider(gitService, context.extensionPath);
    context.subscriptions.push(
        vscode.commands.registerCommand('gitInger.showCommitDetails', async (commit?: CommitInfo) => {
            if (!commit) {
                const editor = vscode.window.activeTextEditor;
                if (!editor) {
                    return;
                }
                const line = editor.selection.active.line + 1;
                const history = await gitService.getLineHistory(editor.document.uri.fsPath, line);
                if (history.length === 0) {
                    vscode.window.showInformationMessage('No history found for this line');
                    return;
                }
                commit = history[0];
            }
            commitDetailsProvider.showCommitDetails(commit);
        })
    );
 
    context.subscriptions.push(
        vscode.commands.registerCommand('gitInger.showFileHistory', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showInformationMessage('No active editor');
                return;
            }
            fileHistoryProvider.showFileHistory(editor.document.uri.fsPath);
        })
    );

    // Show annotation on cursor movement (debounced)
    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorSelection(event => {
            if (debounceTimer) {
                clearTimeout(debounceTimer);
            }
            debounceTimer = setTimeout(() => {
                showLineAnnotation(event.textEditor);
            }, 10);
        })
    );

    // Show annotation when switching editors
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(editor => {
            if (editor) {
                showLineAnnotation(editor);
            }
        })
    );

    // Clear on text changes (file is dirty, blame is stale)
    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument(event => {
            const editor = vscode.window.activeTextEditor;
            if (editor && event.document === editor.document) {
                editor.setDecorations(decorationType, []);
            }
        })
    );

    // Show for current editor on activation
    if (vscode.window.activeTextEditor) {
        showLineAnnotation(vscode.window.activeTextEditor);
    }
}

function getRelativeTime(date: Date): string {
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

export function deactivate() {
    if (debounceTimer) {
        clearTimeout(debounceTimer);
    }
}
