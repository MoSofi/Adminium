// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium template list`: the project's templates (its `templates/`
 * folders, and what the Designer published as templates), then the
 * catalog's, which a site can start from (`template new --from <key>`).
 */

import { designerTemplates, projectTemplates } from '../../../project/templates/template-folder.js';
import { findProject } from '../../../project/locate.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { EXIT_OK } from '../../exit.js';
import { catalogNotHere, type CatalogTemplateListing } from './seams.js';

const flags: FlagSpecs = {
  json: { type: 'boolean', describe: 'Print the list as JSON' },
};

export const templateListCommand: Command = {
  name: 'list',
  summary: "List this project's templates, and the catalog's",
  usage: 'adminium template list [--json]',
  describe:
    "Lists the template folders under the project's templates/, each with the\n" +
    'app it was made from; what the Designer published as a template; then the\n' +
    "catalog's templates, which a new site can start from with\n" +
    '  adminium template new --from <key>',
  flags,

  async run({ io, deps, argv }) {
    const { values } = parseFlags(argv, flags, 'template list');
    const project = findProject(deps.cwd, deps.env);
    const folders = project === null ? [] : projectTemplates(project.root);
    const designer = project === null ? [] : designerTemplates(project.root);
    let catalog: { open: boolean; templates: readonly CatalogTemplateListing[]; unread?: string; error?: string };
    try {
      catalog = await (deps.fetchTemplates ?? catalogNotHere)();
    } catch (error) {
      catalog = { open: false, templates: [], error: error instanceof Error ? error.message : String(error) };
    }
    if (values['json'] === true) {
      io.out(JSON.stringify({ project: project?.root ?? null, folders, designer, catalog }, null, 2));
      return EXIT_OK;
    }
    if (project === null) io.out('Not in a project: no templates of your own here.');
    else if (folders.length === 0 && designer.length === 0) io.out('No templates in this project yet. Make one from a site app with  adminium template new <app>.');
    if (folders.length > 0) {
      io.out('In this project:');
      for (const one of folders) io.out(`  ${one.folder}  ${one.key ?? '(no key)'} ${one.version ?? ''}${one.name === null ? '' : `  "${one.name}"`}${one.app === null ? '' : `, from the app ${one.app}`}`);
    }
    if (designer.length > 0) {
      io.out('Published as templates in the Designer:');
      for (const one of designer) io.out(`  ${one.app}  as ${one.template} ${one.version}`);
    }
    io.out('');
    if (catalog.error !== undefined) io.out(`The templates catalog did not answer: ${catalog.error}`);
    else if (!catalog.open) io.out('The templates catalog is not open on this server yet.');
    else if (catalog.templates.length === 0) io.out('The templates catalog lists none yet.');
    else {
      // The catalog could not be read: the templates that came with this Adminium stand in for it.
      io.out(catalog.unread === undefined ? 'In the catalog:' : `The templates catalog can't be read (${catalog.unread}). These came with this Adminium:`);
      for (const one of catalog.templates) io.out(`  ${one.key} ${one.version}  "${one.name}" by ${one.author}`);
      io.out('Start a site from one with  adminium template new --from <key>');
    }
    return EXIT_OK;
  },
};
