# Quick Start Guide

## Getting Started in 5 Minutes

### Step 1: Install Dependencies
```bash
cd git-lens-extension
npm install
```

### Step 2: Compile the Extension
```bash
npm run compile
```

### Step 3: Run the Extension
1. Open the project in VS Code
2. Press `F5` to launch the Extension Development Host
3. A new VS Code window will open with your extension loaded

### Step 4: Test the Features

#### Test Blame Annotations
1. In the Extension Development Host window, open a Git repository
2. Open any file that's tracked by Git
3. You should see blame annotations at the end of each line
4. Hover over an annotation to see full commit details

#### Test Repository History
1. Open the Source Control view (Ctrl+Shift+G)
2. Look for "Repository History" panel
3. Click on any commit to see its details

#### Test Commands
1. Open Command Palette (Ctrl+Shift+P)
2. Type "Git Blame" to see all available commands:
   - Toggle Blame Annotations
   - Show File History
   - Show Repository History
   - Show Line History

## Common Issues

### Issue: "Command not found: npm"
**Solution:** Install Node.js from https://nodejs.org/

### Issue: "Cannot find module 'vscode'"
**Solution:** Run `npm install` in the project directory

### Issue: Blame annotations not showing
**Solution:** 
- Make sure you're in a Git repository
- Check that the file is tracked by Git
- Verify Git is installed: `git --version`

### Issue: TypeScript errors
**Solution:** Run `npm run compile` to compile TypeScript

## Next Steps

### Customize the Extension
Edit these files to customize behavior:
- `src/extension.ts` - Main activation logic
- `src/providers/blameProvider.ts` - Blame annotations
- `src/providers/historyProvider.ts` - Repository history
- `package.json` - Commands and configuration

### Add Your Own Features
1. Add a new command in `package.json`
2. Register it in `src/extension.ts`
3. Implement the logic in the appropriate provider/service
4. Recompile with `npm run compile`
5. Reload the Extension Development Host (Ctrl+R)

### Package for Distribution
```bash
npm install -g @vscode/vsce
vsce package
```

This creates a `.vsix` file you can install or share.

## Development Workflow

1. Make changes to TypeScript files
2. Run `npm run compile` (or use watch mode: `npm run watch`)
3. Reload Extension Development Host (Ctrl+R in the host window)
4. Test your changes

## Debugging

- Set breakpoints in `.ts` files
- Use the Debug Console to inspect variables
- Check the Output panel → "Extension Host" for logs
- Use `console.log()` for quick debugging

## Resources

- [VS Code Extension API](https://code.visualstudio.com/api)
- [Git Documentation](https://git-scm.com/doc)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
