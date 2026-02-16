import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import { CommitInfo, FileDiff, FileHistoryCommit, FileHistoryResult, GraphLine } from '../models/types';

export class GitService {
    private workspaceRoot: string | undefined;

    constructor() {
        this.workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    }

    /**
     * Execute a git command
     */
    private async exec(command: string, cwd?: string): Promise<string> {
        return new Promise((resolve, reject) => {
            const workingDir = cwd || this.workspaceRoot;

            if (!workingDir) {
                reject(new Error('No workspace folder found'));
                return;
            }

            cp.exec(`git ${command}`, { cwd: workingDir, maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
                if (error) {
                    reject(error);
                } else {
                    resolve(stdout.trim());
                }
            });
        });
    }

    /**
     * Get line history
     */
    async getLineHistory(filePath: string, line: number): Promise<CommitInfo[]> {
        try {
            const relativePath = this.getRelativePath(filePath);
            const output = await this.exec(
                `log --pretty=format:"%H|%an|%ae|%aI|%s" -L ${line},${line}:"${relativePath}"`
            );

            return this.parseCommits(output);
        } catch (error) {
            console.error('Error getting line history:', error);
            return [];
        }
    }

    /**
     * Parse commit output
     */
    private parseCommits(output: string): CommitInfo[] {
        if (!output) {
            return [];
        }

        return output.split('\n').map(line => {
            const [hash, author, email, date, ...messageParts] = line.split('|');
            return {
                hash,
                author,
                email,
                date,
                message: messageParts.join('|')
            };
        });
    }

    /**
     * Get commit diff
     */
    async getCommitDiff(hash: string): Promise<string> {
        try {
            return await this.exec(`show ${hash}`);
        } catch (error) {
            console.error('Error getting commit diff:', error);
            return '';
        }
    }

    /**
     * Get list of changed files in a commit with per-file diffs
     */
    async getCommitFiles(hash: string): Promise<FileDiff[]> {
        try {
            const nameStatus = await this.exec(`diff-tree --no-commit-id -r --name-status ${hash}`);
            const files: FileDiff[] = [];

            for (const line of nameStatus.split('\n')) {
                if (!line.trim()) { continue; }
                const parts = line.split('\t');
                const statusCode = parts[0][0];
                let status: FileDiff['status'];
                let filePath: string;
                let oldPath: string | undefined;

                switch (statusCode) {
                    case 'A': status = 'added'; filePath = parts[1]; break;
                    case 'D': status = 'deleted'; filePath = parts[1]; break;
                    case 'R': status = 'renamed'; oldPath = parts[1]; filePath = parts[2]; break;
                    default:  status = 'modified'; filePath = parts[1]; break;
                }

                let diff = '';
                try {
                    diff = await this.exec(`show ${hash} -- "${filePath}"`);
                } catch { /* empty */ }

                files.push({ path: filePath, status, oldPath, diff });
            }

            return files;
        } catch (error) {
            console.error('Error getting commit files:', error);
            return [];
        }
    }

    /**
     * Get full commit history for a file with graph information
     */
    async getFileHistory(filePath: string): Promise<FileHistoryResult> {
        try {
            const relativePath = this.getRelativePath(filePath);
            const delimiter = '<<GI_SEP>>';
            const format = `${delimiter}%H${delimiter}%an${delimiter}%ae${delimiter}%aI${delimiter}%s${delimiter}%D${delimiter}%P`;
            const output = await this.exec(
                `log --all --graph --pretty=format:"${format}" -- "${relativePath}"`
            );
            return this.parseGraphCommits(output, delimiter);
        } catch (error) {
            console.error('Error getting file history:', error);
            return { commits: [], rawLines: [] };
        }
    }

    /**
     * Parse git log --graph output into structured data
     */
    private parseGraphCommits(output: string, delimiter: string): FileHistoryResult {
        if (!output) {
            return { commits: [], rawLines: [] };
        }

        const commits: FileHistoryCommit[] = [];
        const rawLines: GraphLine[] = [];
        const lines = output.split('\n');

        for (const line of lines) {
            const delimIndex = line.indexOf(delimiter);
            if (delimIndex === -1) {
                rawLines.push({ graphChars: line, commitIndex: null });
                continue;
            }

            const graphChars = line.substring(0, delimIndex);
            const dataStr = line.substring(delimIndex);
            const parts = dataStr.split(delimiter).filter(p => p !== '');

            if (parts.length >= 5) {
                const commitIndex = commits.length;
                commits.push({
                    hash: parts[0],
                    author: parts[1],
                    email: parts[2],
                    date: parts[3],
                    message: parts[4],
                    refs: parts[5] || '',
                    parents: parts[6] || '',
                    graphChars: graphChars
                });
                rawLines.push({ graphChars, commitIndex });
            }
        }

        return { commits, rawLines };
    }

    /**
     * Get diff for a specific file in a specific commit
     */
    async getFileDiff(hash: string, filePath: string): Promise<string> {
        try {
            const relativePath = this.getRelativePath(filePath);
            return await this.exec(`show ${hash} -- "${relativePath}"`);
        } catch (error) {
            console.error('Error getting file diff:', error);
            return '';
        }
    }

    /**
     * Get relative path from workspace root
     */
    private getRelativePath(filePath: string): string {
        if (!this.workspaceRoot) {
            return filePath;
        }
        return path.relative(this.workspaceRoot, filePath);
    }
}
