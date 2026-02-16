# Architecture Overview

## Component Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        VS Code Extension                     │
└─────────────────────────────────────────────────────────────┘
                              │
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  extension.ts│    │   Commands   │    │ Configuration│
│              │    │              │    │              │
│ • activate() │    │ • toggle     │    │ • settings   │
│ • deactivate()    │ • show hist  │    │ • colors     │
│              │    │ • show line  │    │ • formats    │
└──────┬───────┘    └──────────────┘    └──────────────┘
       │
       │ initializes
       │
       ▼
┌─────────────────────────────────────────────────────────────┐
│                         Providers                            │
├─────────────────────────────┬───────────────────────────────┤
│                             │                               │
│  ┌───────────────────┐     │  ┌─────────────────────┐     │
│  │  BlameProvider    │     │  │  HistoryProvider    │     │
│  │                   │     │  │                     │     │
│  │ • updateBlame()   │     │  │ • getTreeItem()     │     │
│  │ • renderBlame()   │     │  │ • getChildren()     │     │
│  │ • toggle()        │     │  │ • refresh()         │     │
│  │ • clearBlame()    │     │  │                     │     │
│  └─────────┬─────────┘     │  └──────────┬──────────┘     │
│            │               │             │                │
└────────────┼───────────────┴─────────────┼────────────────┘
             │                             │
             │ uses                        │ uses
             │                             │
             ▼                             ▼
    ┌────────────────────────────────────────────────┐
    │              GitService                         │
    │                                                 │
    │  • exec(command)          - Execute git cmd    │
    │  • isGitRepository()      - Check if git repo  │
    │  • getBlame(file)         - Get blame info     │
    │  • getFileHistory(file)   - Get file commits   │
    │  • getRepositoryHistory() - Get all commits    │
    │  • getLineHistory(line)   - Get line commits   │
    │  • getCommitDiff(hash)    - Get commit diff    │
    │                                                 │
    └─────────────────┬───────────────────────────────┘
                      │
                      │ executes
                      │
                      ▼
              ┌──────────────┐
              │  Git CLI     │
              │              │
              │ • git blame  │
              │ • git log    │
              │ • git show   │
              └──────────────┘
```

## Data Flow

### 1. Blame Annotations Flow

```
User opens file
      │
      ▼
extension.ts detects editor change
      │
      ▼
BlameProvider.updateBlame()
      │
      ▼
GitService.getBlame(filePath)
      │
      ▼
exec("git blame --line-porcelain")
      │
      ▼
Parse blame output
      │
      ▼
BlameProvider.renderBlame()
      │
      ▼
Create decorations for each line
      │
      ▼
editor.setDecorations()
      │
      ▼
User sees annotations
```

### 2. Repository History Flow

```
User opens Repository History view
      │
      ▼
HistoryProvider.getChildren()
      │
      ▼
GitService.getRepositoryHistory()
      │
      ▼
exec("git log --pretty=format:...")
      │
      ▼
Parse commit list
      │
      ▼
HistoryProvider returns HistoryItem[]
      │
      ▼
VS Code renders tree view
      │
      ▼
User sees commit list
```

## Key Design Decisions

### 1. **Separation of Concerns**
- **Providers**: Handle UI logic and VS Code integration
- **Services**: Handle business logic and Git operations
- **Models**: Define data structures and types

### 2. **Git CLI vs libgit2**
We use Git CLI because:
- Simpler implementation
- No native dependencies
- Uses user's configured Git
- Easier to debug

Future: Could add libgit2 support for better performance

### 3. **Decoration API for Blame**
Using VS Code's decoration API because:
- Native VS Code feature
- Performant
- Follows VS Code conventions
- Easy to customize

### 4. **Tree Data Provider for History**
Implements `vscode.TreeDataProvider` for:
- Native VS Code tree view
- Automatic refresh support
- Consistent UX with other extensions

## Extension Points

### Adding New Features

1. **New Git Operation**
   - Add method to `GitService`
   - Parse Git output
   - Return typed data

2. **New UI Component**
   - Create provider in `src/providers/`
   - Register in `extension.ts`
   - Add commands if needed

3. **New Command**
   - Add to `package.json` contributes
   - Register in `extension.ts`
   - Implement handler

## Performance Considerations

### Current Optimizations
- Lazy loading of blame data
- Caching of Git operations (map in BlameProvider)
- Limited history results (configurable)

### Future Optimizations
- Debounce blame updates on document changes
- Background processing for large files
- Incremental blame updates
- Virtual scrolling for history view

## Error Handling

### Strategy
1. **Git errors**: Caught and logged, graceful fallback
2. **Missing repository**: Silent fail, don't show annotations
3. **Invalid paths**: Handled by Git service
4. **User feedback**: Only for critical errors

## Testing Strategy

### Unit Tests (Future)
- GitService parse methods
- BlameProvider decoration creation
- Date formatting utilities

### Integration Tests (Future)
- Full blame flow in test repository
- History provider data loading
- Command execution

### Manual Testing
- Test in various Git repositories
- Test with different Git versions
- Test performance on large files
