/**
 * Information about a commit
 */
export interface CommitInfo {
    hash: string;
    author: string;
    email: string;
    date: string;
    message: string;
}

/**
 * Diff information for a single file in a commit
 */
export interface FileDiff {
    path: string;
    status: 'added' | 'modified' | 'deleted' | 'renamed';
    oldPath?: string;
    diff: string;
}

/**
 * A commit in the file history graph
 */
export interface FileHistoryCommit {
    hash: string;
    author: string;
    email: string;
    date: string;
    message: string;
    refs: string;
    parents: string;
    graphChars: string;
}

/**
 * A single line from git log --graph output
 */
export interface GraphLine {
    graphChars: string;
    commitIndex: number | null;
}

/**
 * Full result of file history with graph data
 */
export interface FileHistoryResult {
    commits: FileHistoryCommit[];
    rawLines: GraphLine[];
}
