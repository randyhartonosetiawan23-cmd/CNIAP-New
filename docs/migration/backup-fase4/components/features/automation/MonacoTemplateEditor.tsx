'use client';

/**
 * Monaco Template Editor Component
 * 
 * VS Code-like editor for network configuration templates.
 * Supports Jinja2 syntax and vendor-specific highlighting.
 */

import React, { useRef, useCallback, useMemo, useState } from 'react';
import type { OnMount, Monaco } from '@monaco-editor/react';
import Editor from '@monaco-editor/react';
import type { editor, IPosition } from 'monaco-editor';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
    Save,
    Copy,
    Download,
    Eye,
    Code,
    FileText,
    Braces,
    CheckCircle,
    AlertTriangle,
} from 'lucide-react';

// Types
export interface TemplateVariable {
    name: string;
    type: 'string' | 'number' | 'boolean' | 'list';
    description?: string;
    default?: string;
}

interface MonacoTemplateEditorProps {
    initialValue?: string;
    variables?: TemplateVariable[];
    language?: 'jinja2' | 'cisco' | 'juniper' | 'mikrotik' | 'yaml';
    readOnly?: boolean;
    height?: string | number;
    onSave?: (content: string) => void;
    onValidate?: (content: string) => Promise<{ valid: boolean; errors?: string[] }>;
    onRender?: (content: string, vars: Record<string, unknown>) => Promise<string>;
}

// Jinja2 language definition for Monaco
const registerJinja2Language = (monaco: Monaco) => {
    // Register the language
    monaco.languages.register({ id: 'jinja2' });

    // Define tokens
    monaco.languages.setMonarchTokensProvider('jinja2', {
        tokenizer: {
            root: [
                // Jinja2 comments
                [/\{#/, 'comment', '@comment'],
                // Jinja2 blocks
                [/\{%[-]?/, 'keyword', '@block'],
                // Jinja2 expressions
                [/\{\{[-]?/, 'variable', '@expression'],
                // Everything else is plain text
                [/./, 'string'],
            ],
            comment: [
                [/#\}/, 'comment', '@pop'],
                [/./, 'comment'],
            ],
            block: [
                [/[-]?%\}/, 'keyword', '@pop'],
                [/\b(if|else|elif|endif|for|endfor|block|endblock|extends|include|macro|endmacro|set|with|endwith|raw|endraw)\b/, 'keyword.control'],
                [/\b(and|or|not|in|is)\b/, 'keyword.operator'],
                [/"[^"]*"/, 'string'],
                [/'[^']*'/, 'string'],
                [/\d+/, 'number'],
                [/[a-zA-Z_]\w*/, 'identifier'],
                [/./, 'text'],
            ],
            expression: [
                [/[-]?\}\}/, 'variable', '@pop'],
                [/\|/, 'operator'],
                [/\b(default|length|upper|lower|title|trim|safe|join|first|last|sort|reverse)\b/, 'function'],
                [/"[^"]*"/, 'string'],
                [/'[^']*'/, 'string'],
                [/\d+/, 'number'],
                [/[a-zA-Z_][\w.]*/, 'variable.name'],
                [/./, 'text'],
            ],
        },
    });

    // Define theme colors
    monaco.editor.defineTheme('jinja2-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
            { token: 'keyword', foreground: 'C586C0' },
            { token: 'keyword.control', foreground: 'C586C0', fontStyle: 'bold' },
            { token: 'keyword.operator', foreground: 'D4D4D4' },
            { token: 'variable', foreground: '9CDCFE' },
            { token: 'variable.name', foreground: '9CDCFE' },
            { token: 'string', foreground: 'CE9178' },
            { token: 'number', foreground: 'B5CEA8' },
            { token: 'function', foreground: 'DCDCAA' },
            { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
            { token: 'operator', foreground: 'D4D4D4' },
        ],
        colors: {
            'editor.background': '#0d1117',
            'editor.foreground': '#e6edf3',
            'editor.lineHighlightBackground': '#161b22',
            'editorLineNumber.foreground': '#484f58',
            'editorCursor.foreground': '#58a6ff',
        },
    });
};

// Snippets for network config
const getSnippets = (language: string) => {
    const baseSnippets = [
        { label: 'for loop', insertText: '{% for ${1:item} in ${2:items} %}\n$0\n{% endfor %}' },
        { label: 'if condition', insertText: '{% if ${1:condition} %}\n$0\n{% endif %}' },
        { label: 'if-else', insertText: '{% if ${1:condition} %}\n$2\n{% else %}\n$0\n{% endif %}' },
        { label: 'variable', insertText: '{{ ${1:variable} }}' },
        { label: 'filter', insertText: '{{ ${1:variable} | ${2:filter} }}' },
        { label: 'comment', insertText: '{# ${1:comment} #}' },
    ];

    const vendorSnippets: Record<string, Array<{ label: string; insertText: string }>> = {
        cisco: [
            { label: 'interface', insertText: 'interface ${1:GigabitEthernet0/1}\n description ${2:desc}\n switchport mode ${3|access,trunk|}\n!' },
            { label: 'vlan', insertText: 'vlan ${1:100}\n name ${2:VLAN_NAME}' },
            { label: 'acl', insertText: 'ip access-list extended ${1:ACL_NAME}\n ${2:permit} ip ${3:any} ${4:any}' },
        ],
        juniper: [
            { label: 'interface', insertText: 'set interfaces ${1:ge-0/0/0} description "${2:desc}"' },
            { label: 'vlan', insertText: 'set vlans ${1:VLAN_NAME} vlan-id ${2:100}' },
            { label: 'firewall', insertText: 'set firewall family inet filter ${1:FILTER_NAME} term ${2:TERM} then ${3|accept,discard|}' },
        ],
        mikrotik: [
            { label: 'interface', insertText: '/interface ethernet set [ find default-name=${1:ether1} ] comment="${2:desc}"' },
            { label: 'vlan', insertText: '/interface vlan add interface=${1:ether1} name=${2:vlan100} vlan-id=${3:100}' },
            { label: 'firewall', insertText: '/ip firewall filter add chain=${1:forward} action=${2|accept,drop|} comment="${3:rule}"' },
        ],
    };

    return [...baseSnippets, ...(vendorSnippets[language] || [])];
};

export default function MonacoTemplateEditor({
    initialValue = '',
    variables = [],
    language = 'jinja2',
    readOnly = false,
    height = '500px',
    onSave,
    onValidate,
    onRender,
}: MonacoTemplateEditorProps) {
    const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
    const monacoRef = useRef<Monaco | null>(null);
    const [content, setContent] = useState(initialValue);
    const [preview, setPreview] = useState<string>('');
    const [showPreview, setShowPreview] = useState(false);
    const [validationResult, setValidationResult] = useState<{ valid: boolean; errors?: string[] } | null>(null);
    const [varValues, setVarValues] = useState<Record<string, unknown>>(() => {
        const defaults: Record<string, unknown> = {};
        variables.forEach((v) => {
            defaults[v.name] = v.default || '';
        });
        return defaults;
    });

    const effectiveVarValues = useMemo(() => {
        const merged: Record<string, unknown> = {};
        variables.forEach((v) => {
            merged[v.name] = varValues[v.name] ?? v.default ?? '';
        });
        return merged;
    }, [variables, varValues]);

    // Save content - defined before useCallback that uses it
    const handleSave = useCallback(() => {
        if (onSave) {
            onSave(content);
        }
    }, [onSave, content]);

    // Handle editor mount
    const handleEditorMount: OnMount = useCallback((editor, monaco) => {
        editorRef.current = editor;
        monacoRef.current = monaco;

        // Register Jinja2 language
        registerJinja2Language(monaco);

        // Apply theme
        monaco.editor.setTheme('jinja2-dark');

        // Register completion provider
        monaco.languages.registerCompletionItemProvider('jinja2', {
            provideCompletionItems: (model: editor.ITextModel, position: IPosition) => {
                const word = model.getWordUntilPosition(position);
                const range = {
                    startLineNumber: position.lineNumber,
                    endLineNumber: position.lineNumber,
                    startColumn: word.startColumn,
                    endColumn: word.endColumn,
                };

                const suggestions = [
                    // Variables from props
                    ...variables.map((v) => ({
                        label: v.name,
                        kind: monaco.languages.CompletionItemKind.Variable,
                        insertText: `{{ ${v.name} }}`,
                        detail: v.description || v.type,
                        range,
                    })),
                    // Snippets
                    ...getSnippets(language).map((s) => ({
                        label: s.label,
                        kind: monaco.languages.CompletionItemKind.Snippet,
                        insertText: s.insertText,
                        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                        range,
                    })),
                ];

                return { suggestions };
            },
        });

        // Keyboard shortcuts
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
            handleSave();
        });
    }, [variables, language, handleSave]);

    // Handle content change
    const handleChange = (value: string | undefined) => {
        setContent(value || '');
        setValidationResult(null);
    };

    // Note: handleSave is defined above inside useCallback

    // Validate template
    const handleValidate = async () => {
        if (onValidate) {
            const result = await onValidate(content);
            setValidationResult(result);
        }
    };

    // Render preview
    const handlePreview = async () => {
        if (onRender) {
            try {
                const rendered = await onRender(content, effectiveVarValues);
                setPreview(rendered);
                setShowPreview(true);
            } catch (err) {
                setPreview(`Error: ${(err as Error).message}`);
                setShowPreview(true);
            }
        }
    };

    // Copy to clipboard
    const handleCopy = () => {
        navigator.clipboard.writeText(content);
    };

    // Download as file
    const handleDownload = () => {
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'template.j2';
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={handleSave} disabled={readOnly}>
                        <Save className="w-4 h-4 mr-1" />
                        Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={handleValidate}>
                        <CheckCircle className="w-4 h-4 mr-1" />
                        Validate
                    </Button>
                    <Button size="sm" variant="ghost" onClick={handlePreview}>
                        <Eye className="w-4 h-4 mr-1" />
                        Preview
                    </Button>
                </div>
                <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={handleCopy}>
                        <Copy className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={handleDownload}>
                        <Download className="w-4 h-4" />
                    </Button>
                </div>
            </div>

            {/* Validation Result */}
            {validationResult && (
                <div className={`p-3 rounded-lg border ${validationResult.valid
                    ? 'bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.3)] text-emerald-400'
                    : 'bg-[rgba(244,63,94,0.1)] border-[rgba(244,63,94,0.3)] text-rose-400'
                    }`}>
                    <div className="flex items-center gap-2">
                        {validationResult.valid ? (
                            <CheckCircle className="w-4 h-4" />
                        ) : (
                            <AlertTriangle className="w-4 h-4" />
                        )}
                        <span className="font-medium">
                            {validationResult.valid ? 'Template valid' : 'Validation errors'}
                        </span>
                    </div>
                    {validationResult.errors && (
                        <ul className="mt-2 text-sm list-disc list-inside">
                            {validationResult.errors.map((err, i) => (
                                <li key={i}>{err}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {/* Editor + Preview Split */}
            <div className={`grid gap-4 ${showPreview ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {/* Editor */}
                <Card className="overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2 border-b border-[rgba(255,255,255,0.1)] bg-[rgba(0,0,0,0.3)]">
                        <div className="flex items-center gap-2 text-sm text-gray-400">
                            <Code className="w-4 h-4" />
                            <span>Template Editor</span>
                        </div>
                        <span className="text-xs text-gray-500">{language.toUpperCase()}</span>
                    </div>
                    <Editor
                        height={height}
                        defaultLanguage="jinja2"
                        defaultValue={initialValue}
                        value={content}
                        onChange={handleChange}
                        onMount={handleEditorMount}
                        options={{
                            minimap: { enabled: false },
                            fontSize: 14,
                            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                            lineNumbers: 'on',
                            scrollBeyondLastLine: false,
                            readOnly,
                            automaticLayout: true,
                            tabSize: 2,
                            wordWrap: 'on',
                            suggestOnTriggerCharacters: true,
                            quickSuggestions: true,
                        }}
                        theme="vs-dark"
                    />
                </Card>

                {/* Preview Panel */}
                {showPreview && (
                    <Card className="overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2 border-b border-[rgba(255,255,255,0.1)] bg-[rgba(0,0,0,0.3)]">
                            <div className="flex items-center gap-2 text-sm text-gray-400">
                                <FileText className="w-4 h-4" />
                                <span>Rendered Preview</span>
                            </div>
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setShowPreview(false)}
                            >
                                Close
                            </Button>
                        </div>
                        <pre className="p-4 overflow-auto text-sm text-gray-300 whitespace-pre-wrap" style={{ height }}>
                            {preview}
                        </pre>
                    </Card>
                )}
            </div>

            {/* Variables Panel */}
            {variables.length > 0 && (
                <Card className="p-4">
                    <div className="flex items-center gap-2 mb-4 text-sm text-gray-400">
                        <Braces className="w-4 h-4" />
                        <span>Template Variables</span>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {variables.map((v) => (
                            <div key={v.name}>
                                <label className="block mb-1 text-sm font-medium text-gray-300">
                                    {v.name}
                                    <span className="ml-2 text-xs text-gray-500">({v.type})</span>
                                </label>
                                <input
                                    type={v.type === 'number' ? 'number' : 'text'}
                                    value={String(effectiveVarValues[v.name] || '')}
                                    onChange={(e) => setVarValues((prev) => ({ ...prev, [v.name]: e.target.value }))}
                                    placeholder={v.description}
                                    className="w-full px-3 py-2 text-sm bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg text-white placeholder-gray-500 focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                        ))}
                    </div>
                </Card>
            )}
        </div>
    );
}
