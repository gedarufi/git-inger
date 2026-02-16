import * as fs from 'fs';
import * as path from 'path';
import * as Handlebars from 'handlebars';

export class WebviewTemplateRenderer {
    private readonly templateCache = new Map<string, Handlebars.TemplateDelegate>();
    private readonly webviewRoot: string;

    constructor(extensionRootPath: string, outputRelativePath: string = path.join('out', 'webview')) {
        this.webviewRoot = path.join(extensionRootPath, outputRelativePath);
    }

    render(templateName: string, data: Record<string, unknown>): string {
        let template = this.templateCache.get(templateName);
        if (!template) {
            const templatePath = path.join(this.webviewRoot, `${templateName}.hbs`);
            const templateSource = fs.readFileSync(templatePath, 'utf8');
            template = Handlebars.compile(templateSource, { noEscape: false });
            this.templateCache.set(templateName, template);
        }

        return template(data);
    }
}
