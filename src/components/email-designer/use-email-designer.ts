"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createBlock,
  createEmptyDocument,
  duplicateBlock,
  isEmailDocument,
  moveBlock,
} from "@/lib/email-designer/document";
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
} from "@/lib/email-designer/history";
import { importHtmlToDocument, isSingleHtmlBlockDocument, renderEmailHtml } from "@/lib/email-designer/render";
import { documentToPlainText } from "@/lib/email-designer/document";
import type { BlockType, EmailBlock, EmailDocument } from "@/lib/email-designer/types";

type SaveHandler = (payload: {
  editorJson: EmailDocument;
  htmlContent: string;
  textContent: string;
  subject?: string | null;
  previewText?: string | null;
}) => Promise<{ ok: boolean; message?: string }>;

export function useEmailDesigner(params: {
  initialDocument?: unknown;
  initialSubject?: string | null;
  initialPreviewText?: string | null;
  onSave: SaveHandler;
  autosaveMs?: number;
}) {
  const initialDoc = useMemo(() => {
    if (isEmailDocument(params.initialDocument)) return structuredClone(params.initialDocument);
    return createEmptyDocument();
  }, [params.initialDocument]);

  const [history, setHistory] = useState<HistoryState>(() => createHistory(initialDoc));
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    initialDoc.blocks[0]?.id ?? null,
  );
  const [subject, setSubject] = useState(params.initialSubject ?? "");
  const [previewText, setPreviewText] = useState(params.initialPreviewText ?? "");
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [showHtml, setShowHtml] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [dirty, setDirty] = useState(false);
  const skipAutosave = useRef(true);

  const document = history.present;

  const commit = useCallback((next: EmailDocument) => {
    setHistory((prev) => pushHistory(prev, next));
    setDirty(true);
  }, []);

  const htmlContent = useMemo(() => renderEmailHtml(document), [document]);
  const textContent = useMemo(() => documentToPlainText(document), [document]);
  const selectedBlock = document.blocks.find((block) => block.id === selectedBlockId) ?? null;

  const addBlock = useCallback(
    (type: BlockType, index?: number) => {
      const block = createBlock(type);
      const blocks = [...document.blocks];
      if (index === undefined || index < 0 || index > blocks.length) {
        blocks.push(block);
      } else {
        blocks.splice(index, 0, block);
      }
      commit({ ...document, blocks });
      setSelectedBlockId(block.id);
    },
    [commit, document],
  );

  const updateSelected = useCallback(
    (updater: (block: EmailBlock) => EmailBlock) => {
      if (!selectedBlockId) return;
      commit({
        ...document,
        blocks: document.blocks.map((block) =>
          block.id === selectedBlockId ? updater(block) : block,
        ),
      });
    },
    [commit, document, selectedBlockId],
  );

  const updateSettings = useCallback(
    (patch: Partial<EmailDocument["settings"]>) => {
      commit({
        ...document,
        settings: { ...document.settings, ...patch },
      });
    },
    [commit, document],
  );

  const removeSelected = useCallback(() => {
    if (!selectedBlockId) return;
    const blocks = document.blocks.filter((block) => block.id !== selectedBlockId);
    commit({ ...document, blocks });
    setSelectedBlockId(blocks[0]?.id ?? null);
  }, [commit, document, selectedBlockId]);

  const duplicateSelected = useCallback(() => {
    if (!selectedBlock) return;
    const copy = duplicateBlock(selectedBlock);
    const index = document.blocks.findIndex((block) => block.id === selectedBlock.id);
    const blocks = [...document.blocks];
    blocks.splice(index + 1, 0, copy);
    commit({ ...document, blocks });
    setSelectedBlockId(copy.id);
  }, [commit, document, selectedBlock]);

  const reorder = useCallback(
    (fromIndex: number, toIndex: number) => {
      commit({ ...document, blocks: moveBlock(document.blocks, fromIndex, toIndex) });
    },
    [commit, document],
  );

  const undo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
    setDirty(true);
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
    setDirty(true);
  }, []);

  const importHtml = useCallback(
    (html: string) => {
      const next = importHtmlToDocument(html);
      commit({
        ...next,
        settings: { ...next.settings, ...document.settings },
      });
      setSelectedBlockId(next.blocks[0]?.id ?? null);
    },
    [commit, document.settings],
  );

  const convertSingleHtmlBlockToVisual = useCallback(() => {
    const only = document.blocks[0];
    if (!only || only.type !== "html") return false;
    const next = importHtmlToDocument(only.content);
    // If conversion still left a single opaque HTML block, treat as failure.
    if (isSingleHtmlBlockDocument(next)) return false;
    commit({
      ...next,
      settings: document.settings,
    });
    setSelectedBlockId(next.blocks[0]?.id ?? null);
    return true;
  }, [commit, document]);

  const startFreshVisualDesign = useCallback(() => {
    const heading = createBlock("heading");
    const text = createBlock("text");
    const button = createBlock("button");
    const footer = createBlock("footer");
    const next = {
      ...createEmptyDocument(document.settings),
      settings: document.settings,
      blocks: [heading, text, button, footer],
    };
    commit(next);
    setSelectedBlockId(heading.id);
  }, [commit, document.settings]);

  // One-shot: when opening a legacy single-HTML design, try browser-side conversion.
  const didAutoConvert = useRef(false);
  useEffect(() => {
    if (didAutoConvert.current) return;
    if (!isSingleHtmlBlockDocument(document)) return;
    didAutoConvert.current = true;
    convertSingleHtmlBlockToVisual();
  }, [convertSingleHtmlBlockToVisual, document]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const result = await params.onSave({
        editorJson: document,
        htmlContent,
        textContent,
        subject,
        previewText,
      });
      if (result.ok) {
        setDirty(false);
        setLastSavedAt(new Date());
      }
      return result;
    } finally {
      setSaving(false);
    }
  }, [document, htmlContent, params, previewText, subject, textContent]);

  useEffect(() => {
    if (skipAutosave.current) {
      skipAutosave.current = false;
      return;
    }
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      void save();
    }, params.autosaveMs ?? 2500);
    return () => window.clearTimeout(timer);
  }, [dirty, document, subject, previewText, params.autosaveMs, save]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      }
      if (meta && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) {
        event.preventDefault();
        redo();
      }
      if (meta && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, save, undo]);

  const isSingleHtmlBlock =
    document.blocks.length === 1 && document.blocks[0]?.type === "html";

  return {
    document,
    htmlContent,
    textContent,
    isSingleHtmlBlock,
    selectedBlockId,
    selectedBlock,
    setSelectedBlockId,
    subject,
    setSubject,
    previewText,
    setPreviewText,
    previewMode,
    setPreviewMode,
    showHtml,
    setShowHtml,
    saving,
    dirty,
    lastSavedAt,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    addBlock,
    updateSelected,
    updateSettings,
    removeSelected,
    duplicateSelected,
    reorder,
    undo,
    redo,
    importHtml,
    convertSingleHtmlBlockToVisual,
    startFreshVisualDesign,
    save,
  };
}

