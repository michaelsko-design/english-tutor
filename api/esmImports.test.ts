import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const API_DIR = path.resolve(process.cwd(), 'api');

function hasRuntimeSymbol(checker: ts.TypeChecker, node: ts.Node): boolean {
  const sym = checker.getSymbolAtLocation(node);
  if (!sym) return true;
  const resolved = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
  return (resolved.flags & ts.SymbolFlags.Value) !== 0;
}

function hasRuntimeImportBinding(checker: ts.TypeChecker, node: ts.ImportDeclaration): boolean {
  const clause = node.importClause;
  if (!clause) return true;
  if (clause.isTypeOnly) return false;
  if (clause.name && hasRuntimeSymbol(checker, clause.name)) return true;
  if (!clause.namedBindings) return !clause.name;
  if (ts.isNamespaceImport(clause.namedBindings)) return true;
  return clause.namedBindings.elements.some((el) => !el.isTypeOnly && hasRuntimeSymbol(checker, el.name));
}

function hasRuntimeExportBinding(checker: ts.TypeChecker, node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return false;
  if (!node.exportClause) return true;
  if (ts.isNamespaceExport(node.exportClause)) return true;
  return node.exportClause.elements.some((el) => !el.isTypeOnly && hasRuntimeSymbol(checker, el.name));
}

function getRuntimeRelativeSpecifiers(checker: ts.TypeChecker, sourceFile: ts.SourceFile): string[] {
  const specifiers: string[] = [];

  for (const stmt of sourceFile.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      if (hasRuntimeImportBinding(checker, stmt)) {
        const spec = stmt.moduleSpecifier.text;
        if (spec.startsWith('.')) specifiers.push(spec);
      }
    } else if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      if (hasRuntimeExportBinding(checker, stmt)) {
        const spec = stmt.moduleSpecifier.text;
        if (spec.startsWith('.')) specifiers.push(spec);
      }
    }
  }

  return specifiers;
}

function resolveTsFile(fromFile: string, specifier: string): string | null {
  const baseDir = path.dirname(fromFile);
  const stripped = specifier.replace(/\.js$/, '');
  const candidates = [
    path.resolve(baseDir, `${stripped}.ts`),
    path.resolve(baseDir, `${stripped}.tsx`),
    path.resolve(baseDir, stripped, 'index.ts'),
    path.resolve(baseDir, stripped, 'index.tsx'),
    path.resolve(baseDir, specifier),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

describe('api ESM relative imports', () => {
  it('uses explicit .js extensions for all runtime relative imports reachable from api/*.ts', () => {
    const entrypoints = fs
      .readdirSync(API_DIR)
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
      .map((name) => path.join(API_DIR, name));

    const program = ts.createProgram(entrypoints, {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      allowImportingTsExtensions: true,
      skipLibCheck: true,
      noEmit: true,
    });
    const checker = program.getTypeChecker();

    const visited = new Set<string>();
    const missingJsExt: string[] = [];

    function walk(filePath: string) {
      const normalized = path.resolve(filePath);
      if (visited.has(normalized)) return;
      visited.add(normalized);

      const sourceFile = program.getSourceFile(normalized);
      if (!sourceFile) return;

      for (const spec of getRuntimeRelativeSpecifiers(checker, sourceFile)) {
        if (!spec.endsWith('.js')) {
          missingJsExt.push(`${path.relative(process.cwd(), normalized)} -> ${spec}`);
        }
        const resolved = resolveTsFile(normalized, spec);
        if (resolved) walk(resolved);
      }
    }

    for (const entry of entrypoints) walk(entry);

    expect(entrypoints.length).toBeGreaterThan(0);
    expect(missingJsExt).toEqual([]);
  });
});
